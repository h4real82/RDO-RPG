import { hashPassword } from './ScryptAuth';
import type { Database } from './AccountStore';

export const INITIAL_OWNER_CONFIG = {
  email: 'h4real82@gmail.com',
  username: 'h4real82',
  password: '1234',
} as const;

const ownerAuthId = '00000000-0000-4000-8000-000000000001';

export interface SeedResult {
  seeded: boolean;
  accountId: string;
}

export async function seedInitialOwner(db: Database, password: string = INITIAL_OWNER_CONFIG.password): Promise<SeedResult> {
  const { email, username } = INITIAL_OWNER_CONFIG;
  return db.transaction(async tx => {
    await tx.query('select pg_advisory_xact_lock(295423632)');
    const credential = (await tx.query(
      `select c.account_id, p.auth_user_id, p.is_owner
       from public.user_credentials c join public.player_profiles p using (account_id)
       where c.email_normalized = $1`, [email]
    )).rows[0];
    if (credential) {
      if (!credential.is_owner && credential.auth_user_id !== ownerAuthId) {
        throw new Error('Initial owner email belongs to an existing account. Resolve ownership before bootstrap.');
      }
      return { seeded: false, accountId: credential.account_id };
    }

    const profile = (await tx.query(
      `insert into public.player_profiles (display_name, role, is_owner, auth_user_id)
       values ($1, 'admin', true, $2)
       on conflict (auth_user_id) do nothing returning account_id`, [username, ownerAuthId]
    )).rows[0];
    if (!profile) throw new Error('Initial owner identity already exists without the configured credentials.');

    const accountId: string = profile.account_id;
    const character = (await tx.query(
      'insert into public.characters (account_id, username) values ($1, $2) returning id', [accountId, username]
    )).rows[0];
    await tx.query(
      "insert into public.inventory_items (character_id, item_id, quantity, slot_index) values ($1, 'potion_red', 3, 0)",
      [character.id]
    );
    await tx.query('insert into public.coin_accounts (account_id, balance) values ($1, 5000)', [accountId]);
    await tx.query(
      `insert into public.user_credentials (account_id, email, email_normalized, password_hash, email_confirmed_at)
       values ($1, $2, $2, $3, now())`, [accountId, email, await hashPassword(password)]
    );
    await tx.query(
      `insert into public.editor_assignments (account_id, role, target_id)
       values ($1, 'server_admin', null), ($1, 'owner', null)`, [accountId]
    );
    return { seeded: true, accountId };
  });
}
