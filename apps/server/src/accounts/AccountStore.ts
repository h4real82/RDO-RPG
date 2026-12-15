import { randomUUID } from 'node:crypto';
import type { GameMode } from '@rdo-rpg/shared';
import {BANK_CATALOG_VERSION,saleQuote} from './BankCatalog';
export interface QueryResult {rows:any[]}
export interface Db {query(text:string,values?:unknown[]):Promise<QueryResult>}
export interface Database extends Db {transaction<T>(run:(db:Db)=>Promise<T>):Promise<T>}
export interface AccountProfile {
 id:string; displayName:string; characterId:string; coins:string;
 role?:'user'|'admin'|'gamemaster'; isOwner?:boolean; isBanned?:boolean; isMuted?:boolean;
 inventory:{id:string;itemId:string;quantity:number;slot:number}[];
 discord:{id:string;name:string;avatar:string|null}|null;
}
export class AccountError extends Error {constructor(public code:string,public status=409){super(code);}}
export class AccountStore {
 constructor(public db:Database){}
 async ensureAccount(identity:{id:string;displayName:string}):Promise<AccountProfile>{
  const id=await this.db.transaction(async db=>{
   const row=(await db.query(`insert into public.player_profiles(auth_user_id,display_name) values($1,$2)
    on conflict(auth_user_id) do update set auth_user_id=excluded.auth_user_id returning account_id`,[identity.id,identity.displayName])).rows[0];
   const accountId=row.account_id;
   const character=(await db.query(`insert into public.characters(account_id,username) values($1,$2)
    on conflict(account_id) do nothing returning id`,[accountId,identity.displayName])).rows[0];
   if(character) await db.query(`insert into public.inventory_items(character_id,item_id,quantity,slot_index)
    values($1,'potion_red',3,0)`,[character.id]);
   const wallet=await db.query('insert into public.coin_accounts(account_id) values($1) on conflict do nothing returning account_id',[accountId]);
   if(wallet.rows.length) await this.bookIn(db,accountId,'start-bonus',5000,'Einmaliger Startbonus');
   return accountId;
  });return this.profile(id);
 }
 async profile(accountId:string,mode:GameMode='singleplayer'):Promise<AccountProfile>{
  const p=(await this.db.query(`select p.account_id,p.display_name,p.discord_id,p.discord_name,p.discord_avatar,
    coalesce(p.role,'user') as role, coalesce(p.is_owner,false) as is_owner,
    coalesce(p.is_banned,false) as is_banned, coalesce(p.is_muted,false) as is_muted,
    c.id as character_id,
    case when $2='singleplayer' then w.balance::text else coalesce(m.balance,0)::text end as balance
    from public.player_profiles p join public.characters c on c.account_id=p.account_id
    join public.coin_accounts w on w.account_id=p.account_id
    left join public.mode_coin_accounts m on m.account_id=p.account_id and m.mode=$2
    where p.account_id=$1`,[accountId,mode])).rows[0];
  if(!p)throw new AccountError('profile_unavailable',503);
  const items=(await this.db.query('select id,item_id,quantity,slot_index from public.inventory_items where character_id=$1 and game_mode=$2 order by slot_index,id',[p.character_id,mode])).rows;
  return {id:p.account_id,displayName:p.display_name,characterId:p.character_id,coins:p.balance,
   role:p.role,isOwner:Boolean(p.is_owner),isBanned:Boolean(p.is_banned),isMuted:Boolean(p.is_muted),
   inventory:items.map(i=>({id:i.id,itemId:i.item_id,quantity:i.quantity,slot:i.slot_index})),
   discord:p.discord_id?{id:p.discord_id,name:p.discord_name??p.display_name,avatar:p.discord_avatar}:null};
 }
 async rename(accountId:string,name:string){await this.db.query('update public.player_profiles set display_name=$2,updated_at=now() where account_id=$1',[accountId,name]);return this.profile(accountId);}
 private async bookIn(db:Db,id:string,event:string,amount:number,reason:string,mode:GameMode='singleplayer'){
  if (mode !== 'singleplayer') {
   await this.bookOtherMode(db,id,event,amount,reason,mode);
   return;
  }
  if(!Number.isSafeInteger(amount))throw new AccountError('invalid_amount',400);
  await db.query('select account_id from public.coin_accounts where account_id=$1 for update',[id]);
  const old=(await db.query('select amount::text,reason from public.coin_entries where account_id=$1 and event_id=$2',[id,event])).rows[0];
  if(old){if(old.amount!==String(amount)||old.reason!==reason)throw new AccountError('event_conflict');return;}
  const updated=await db.query('update public.coin_accounts set balance=balance+$2::bigint where account_id=$1 and balance+$2::bigint>=0 returning account_id',[id,amount]);
  if(!updated.rows.length)throw new AccountError('insufficient_coins');
  await db.query('insert into public.coin_entries(account_id,event_id,amount,reason) values($1,$2,$3,$4)',[id,event,amount,reason]);
 }
 private async bookOtherMode(db:Db,id:string,event:string,amount:number,reason:string,mode:GameMode){
  if(!Number.isSafeInteger(amount))throw new AccountError('invalid_amount',400);
  await db.query('insert into public.mode_coin_accounts(account_id,mode) values($1,$2) on conflict do nothing',[id,mode]);
  await db.query('select account_id from public.mode_coin_accounts where account_id=$1 and mode=$2 for update',[id,mode]);
  const old=(await db.query('select amount::text,reason from public.mode_coin_entries where account_id=$1 and mode=$2 and event_id=$3',[id,mode,event])).rows[0];
  if(old){if(old.amount!==String(amount)||old.reason!==reason)throw new AccountError('event_conflict');return;}
  const updated=await db.query(`update public.mode_coin_accounts set balance=balance+$3::bigint
    where account_id=$1 and mode=$2 and balance+$3::bigint>=0 returning account_id`,[id,mode,amount]);
  if(!updated.rows.length)throw new AccountError('insufficient_coins');
  await db.query('insert into public.mode_coin_entries(account_id,mode,event_id,amount,reason) values($1,$2,$3,$4,$5)',[id,mode,event,amount,reason]);
 }
 async book(id:string,event:string,amount:number,reason:string,mode:GameMode='singleplayer'){
  await this.db.transaction(db=>this.bookIn(db,id,event,amount,reason,mode));
 }
 async entries(id:string,mode:GameMode='singleplayer'){
  return (mode==='singleplayer'
   ? await this.db.query('select event_id,amount::text,reason,created_at from public.coin_entries where account_id=$1 order by created_at desc,event_id limit 50',[id])
   : await this.db.query('select event_id,amount::text,reason,created_at from public.mode_coin_entries where account_id=$1 and mode=$2 order by created_at desc,event_id limit 50',[id,mode])).rows;
 }
 private async getItemEvent(db:Db,id:string,event:string,mode:GameMode){
  return (mode==='singleplayer'
   ? await db.query('select payload from public.account_events where account_id=$1 and event_id=$2',[id,event])
   : await db.query('select payload from public.mode_account_events where account_id=$1 and event_id=$2 and mode=$3',[id,event,mode])).rows[0];
 }
 private async storeItemEvent(db:Db,id:string,event:string,payload:string,mode:GameMode){
  if(mode==='singleplayer') await db.query('insert into public.account_events(account_id,event_id,payload) values($1,$2,$3::jsonb)',[id,event,payload]);
  else await db.query('insert into public.mode_account_events(account_id,event_id,payload,mode) values($1,$2,$3::jsonb,$4)',[id,event,payload,mode]);
 }
 async consumeItem(id:string,itemId:string,event:string,mode:GameMode='singleplayer'){
  await this.db.transaction(async db=>{
   await db.query('select account_id from public.player_profiles where account_id=$1 for update',[id]);
   const payload=JSON.stringify({itemId});
   const old=await this.getItemEvent(db,id,event,mode);
   if(old){if(old.payload.kind || old.payload.itemId!==itemId)throw new AccountError('event_conflict');return;}
   const update=await db.query(`update public.inventory_items i set quantity=quantity-1 from public.characters c
    where i.id=$2 and c.id=i.character_id and c.account_id=$1 and i.game_mode=$3 and i.quantity>0 returning i.id`,[id,itemId,mode]);
   if(!update.rows.length)throw new AccountError('item_unavailable');
   await this.storeItemEvent(db,id,event,payload,mode);
  });
 }
 async sellItem(id:string,itemId:string,event:string,mode:GameMode='singleplayer'){
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(itemId) || !/^[a-zA-Z0-9_-]{8,100}$/.test(event))throw new AccountError('invalid_sale',400);
  await this.db.transaction(async db=>{
   await db.query('select account_id from public.player_profiles where account_id=$1 for update',[id]);
   const old=await this.getItemEvent(db,id,event,mode);
   if(old){if(old.payload.kind!=='bank-sale' || old.payload.itemId!==itemId)throw new AccountError('event_conflict');return;}
   const item=(await db.query(`select i.item_id,i.quantity from public.inventory_items i join public.characters c on c.id=i.character_id
    where i.id=$2 and c.account_id=$1 and i.game_mode=$3 for update of i`,[id,itemId,mode])).rows[0];
   if(!item || item.quantity<1)throw new AccountError('item_unavailable');
   const quote=saleQuote(item.item_id);if(!quote)throw new AccountError('item_not_sellable');
   await db.query('update public.inventory_items set quantity=quantity-1 where id=$1',[itemId]);
   await this.bookIn(db,id,'bank-sale:'+event,quote.coins,'Bankverkauf '+item.item_id+' / '+BANK_CATALOG_VERSION,mode);
   await this.storeItemEvent(db,id,event,JSON.stringify({kind:'bank-sale',itemId,catalog:BANK_CATALOG_VERSION,coins:quote.coins}),mode);
  });return this.profile(id,mode);
 }
 async createSession(hash: string, accountId: string, cipher: string, persistent: boolean, recovery = false, previousHash?: string, expectedPasswordHash?: string) {
  await this.db.transaction(async tx => {
   if (expectedPasswordHash) {
    const row = (await tx.query(
     'select password_hash from public.user_credentials where account_id=$1 for update', [accountId])).rows[0];
    if (row?.password_hash !== expectedPasswordHash) throw new AccountError('invalid_credentials', 401);
   }
   await tx.query(`insert into public.app_sessions(token_hash,account_id,provider_cipher,persistent,expires_at,absolute_expires_at,recovery)
    values($1,$2,$3,$4,now()+case when $4 then interval '30 days' else interval '12 hours' end,
     now()+case when $4 then interval '90 days' else interval '12 hours' end,$5)`, [hash, accountId, cipher, persistent, recovery]);
   if (previousHash) await tx.query('delete from public.app_sessions where token_hash=$1', [previousHash]);
  });
 }
 async session(hash:string){
  return (await this.db.query(`update public.app_sessions set last_seen_at=now(),
   expires_at=least(absolute_expires_at,now()+case when persistent then interval '30 days' else interval '12 hours' end)
   where token_hash=$1 and expires_at>now() and absolute_expires_at>now() returning *`,[hash])).rows[0]??null;
 }
 async revoke(hash:string,all=false){if(all)await this.db.query('delete from public.app_sessions where account_id=(select account_id from public.app_sessions where token_hash=$1)',[hash]);else await this.db.query('delete from public.app_sessions where token_hash=$1',[hash]);}
 async linkDiscord(id:string,discord:{id:string;name:string;avatar:string|null}){
  try{await this.db.query('update public.player_profiles set discord_id=$2,discord_name=$3,discord_avatar=$4 where account_id=$1',[id,discord.id,discord.name,discord.avatar]);}
  catch(e){if((e as any).code==='23505')throw new AccountError('discord_already_linked');throw e;}
 }
 async unlinkDiscord(id:string){await this.db.query('update public.player_profiles set discord_id=null,discord_name=null,discord_avatar=null where account_id=$1 and auth_user_id is not null',[id]);}
 async acquireLease(id:string,session:string):Promise<number>{
  const r=await this.db.query(`insert into public.gameplay_leases(account_id,session_id,expires_at) values($1,$2,now()+interval '30 seconds')
   on conflict(account_id) do update set session_id=excluded.session_id,fence=gameplay_leases.fence+1,expires_at=excluded.expires_at
   where gameplay_leases.expires_at<=now() returning fence`,[id,session]);
  if(!r.rows.length)throw new AccountError('character_already_playing');return Number(r.rows[0].fence);
 }
 async checkpoint(id:string,session:string,fence:number,point:{x:number;y:number;z:number;mapVersion:string}){
  if(![point.x,point.y,point.z].every(Number.isFinite)||!point.mapVersion)throw new AccountError('invalid_checkpoint',400);
  const r=await this.db.query(`update public.gameplay_leases set checkpoint=$4::jsonb,expires_at=now()+interval '30 seconds'
   where account_id=$1 and session_id=$2 and fence=$3 and expires_at>now() returning account_id`,[id,session,fence,JSON.stringify(point)]);
  if(!r.rows.length)throw new AccountError('lease_expired');
 }
 async findCredentials(identifier: string) {
  const norm = identifier.trim().toLowerCase();
  const result = await this.db.query(
   `select c.account_id, c.password_hash, c.email, p.display_name, c.email_normalized = $1 as exact_email
    from public.user_credentials c
    join public.player_profiles p on p.account_id = c.account_id
    left join public.characters ch on ch.account_id = c.account_id
    where c.email_normalized = $1 or lower(p.display_name) = $1 or lower(ch.username) = $1
    order by exact_email desc
    limit 2`, [norm]
  );
  if (result.rows.length === 1 || result.rows[0]?.exact_email) return result.rows[0];
  return null;
 }

 async updatePassword(accountId: string, passwordHash: string) {
  await this.db.transaction(tx => this.replacePassword(tx, accountId, passwordHash));
 }
 private async replacePassword(db: Db, accountId: string, passwordHash: string) {
  await db.query('update public.user_credentials set password_hash=$1, updated_at=now() where account_id=$2', [passwordHash, accountId]);
  await db.query("delete from public.auth_tokens where account_id=$1 and kind='reset'", [accountId]);
  await db.query('delete from public.app_sessions where account_id=$1', [accountId]);
 }
 async queuePasswordReset(email: string, hash: string): Promise<string | null> {
  return this.db.transaction(async db => {
   const credential = (await db.query(
    `select c.account_id, c.email from public.user_credentials c
     join public.player_profiles p on p.account_id=c.account_id
     where c.email_normalized=$1 and c.email_confirmed_at is not null and not p.is_banned
     for update of c`, [email.toLowerCase()])).rows[0];
   if (!credential) return null;
   const id = credential.account_id;
   const recent = await db.query(
    "select 1 from public.auth_tokens where account_id=$1 and kind='reset' and created_at>now()-interval '2 minutes'", [id]);
   if (recent.rows.length) return null;
   await db.query("delete from public.auth_tokens where account_id=$1 and kind='reset'", [id]);
   await db.query(
    "insert into public.auth_tokens(token_hash,account_id,kind,expires_at) values($1,$2,'reset',now()+interval '30 minutes')",
    [hash, id]);
   return credential.email;
  });
 }
 async confirmPasswordReset(hash: string, passwordHash: string): Promise<boolean> {
  return this.db.transaction(async db => {
   const row = (await db.query(
    `select c.account_id from public.user_credentials c
     join public.auth_tokens t on t.account_id=c.account_id join public.player_profiles p on p.account_id=c.account_id
     where t.token_hash=$1 and t.kind='reset' and t.expires_at>now()
      and c.email_confirmed_at is not null and not p.is_banned
     for update of c`, [hash])).rows[0];
   if (!row) return false;
   const consumed = await db.query(
    "delete from public.auth_tokens where token_hash=$1 and kind='reset' and expires_at>now() returning token_hash", [hash]);
   if (!consumed.rows.length) return false;
   await this.replacePassword(db, row.account_id, passwordHash);
   return true;
  });
 }

 private async provisionNative(db: Db, input: { email: string; displayName: string; passwordHash: string }): Promise<string> {
  const email = input.email.trim();
  const norm = email.toLowerCase();
   const authUserId = randomUUID();
   const row = (await db.query(
    `insert into public.player_profiles(auth_user_id, display_name) values($1, $2) returning account_id`,
    [authUserId, input.displayName]
   )).rows[0];
   const accountId = row.account_id;
   const character = (await db.query(
    `insert into public.characters(account_id, username) values($1, $2) returning id`,
    [accountId, input.displayName]
   )).rows[0];
   await db.query(
    `insert into public.inventory_items(character_id, item_id, quantity, slot_index) values($1, 'potion_red', 3, 0)`,
    [character.id]
   );
   await db.query(`insert into public.coin_accounts(account_id) values($1)`, [accountId]);
   await this.bookIn(db, accountId, 'start-bonus', 5000, 'Einmaliger Startbonus');
   const credential = await db.query(
    `insert into public.user_credentials(account_id, email, email_normalized, password_hash, email_confirmed_at)
     values($1, $2, $3, $4, now())
     on conflict (email_normalized) do nothing returning account_id`,
    [accountId, email, norm, input.passwordHash]
   );
   if (!credential.rows.length) throw new AccountError('registration_failed', 400);
   return accountId;
 }
 async registerNative(input: { email: string; displayName: string; passwordHash: string }): Promise<AccountProfile> {
  const id = await this.db.transaction(db => this.provisionNative(db, input));
  return this.profile(id);
 }
 async queueRegistration(email: string, name: string | null, hash: string): Promise<string | null> {
  const norm = email.toLowerCase();
  const row = name === null
   ? await this.db.query(
    `update public.pending_registrations set token_hash=$2, token_expires_at=now()+interval '1 hour', sent_at=now()
     where email_normalized=$1 and expires_at>now() and sent_at<=now()-interval '2 minutes'
      and not exists (select 1 from public.user_credentials where email_normalized=$1)
     returning email`, [norm, hash])
   : await this.db.query(
    `insert into public.pending_registrations(email_normalized,email,display_name,token_hash,token_expires_at)
     select $1,$2,$3,$4,now()+interval '1 hour'
     where not exists (select 1 from public.user_credentials where email_normalized=$1)
     on conflict(email_normalized) do update set
      email=excluded.email, display_name=excluded.display_name, token_hash=excluded.token_hash,
      token_expires_at=excluded.token_expires_at, sent_at=now(), expires_at=now()+interval '24 hours'
     where pending_registrations.expires_at<=now()
     returning email`, [norm, email, name, hash]);
  return row.rows[0]?.email ?? null;
 }
 async confirmRegistration(hash: string, passwordHash: string): Promise<boolean> {
  return this.db.transaction(async db => {
   const pending = (await db.query(
    `delete from public.pending_registrations
     where token_hash=$1 and token_expires_at>now() and expires_at>now()
     returning email, display_name`, [hash])).rows[0];
   if (!pending) return false;
   await this.provisionNative(db, { email: pending.email, displayName: pending.display_name, passwordHash });
   return true;
  });
 }
 async cleanExpiredAuth(): Promise<void> {
  await this.db.query("delete from public.pending_registrations where expires_at<=now()");
  await this.db.query("delete from public.auth_tokens where expires_at<=now()");
 }
 async createAuthToken(email: string, kind: 'verify' | 'reset', tokenHash: string): Promise<string | null> {
  const norm = email.trim().toLowerCase();
  const cred = (await this.db.query(`select account_id from public.user_credentials where email_normalized = $1 limit 1`, [norm])).rows[0];
  if (!cred) return null;
  await this.db.query(`delete from public.auth_tokens where account_id = $1 and kind = $2`, [cred.account_id, kind]);
  await this.db.query(
   `insert into public.auth_tokens(token_hash, account_id, kind, expires_at) values($1, $2, $3, now() + interval '1 hour')`,
   [tokenHash, cred.account_id, kind]
  );
  return cred.account_id;
 }
 async consumeAuthToken(tokenHash: string, kind: 'verify' | 'reset'): Promise<{ accountId: string; email: string } | null> {
  return this.db.transaction(async db => {
   const row = (await db.query(
    `delete from public.auth_tokens where token_hash = $1 and kind = $2 and expires_at > now() returning account_id`,
    [tokenHash, kind]
   )).rows[0];
   if (!row) return null;
   if (kind === 'verify') {
    await db.query(`update public.user_credentials set email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now() where account_id = $1`, [row.account_id]);
   }
   const cred = (await db.query(`select email from public.user_credentials where account_id = $1 limit 1`, [row.account_id])).rows[0];
   return { accountId: row.account_id, email: cred?.email ?? '' };
  });
 }
}
