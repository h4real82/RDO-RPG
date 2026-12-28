import { randomBytes } from 'node:crypto';
import type { RequireSession } from '../accounts/AccountHttp';
import { AccountError, type Database } from '../accounts/AccountStore';
import { hashPassword } from '../accounts/ScryptAuth';

const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
const fields = { set_ban: 'is_banned', set_mute: 'is_muted', set_owner: 'is_owner', set_role: 'role' } as const;

export async function applyAccountAction(
  db: Database,
  actor: Awaited<ReturnType<RequireSession>>,
  id: string,
  body: Record<string, unknown> | null,
): Promise<void> {
  if (typeof body?.action !== 'string') throw new AccountError('invalid_action', 400);
  const action = body.action;
  const value = body?.value;
  const field = Object.hasOwn(fields, action) ? fields[action as keyof typeof fields] : undefined;
  if (!uuid.test(id)) throw new AccountError('invalid_account_id', 400);
  const targetId = id.toLowerCase();
  if (targetId === actor.account_id) throw new AccountError('self_action_not_allowed', 409);

  if (action === 'set_role') {
    if (value !== 'user' && value !== 'admin' && value !== 'gamemaster') throw new AccountError('invalid_role', 400);
  } else if (field && typeof value !== 'boolean') {
    throw new AccountError('invalid_status', 400);
  } else if (!field && action !== 'force_logout' && action !== 'update_profile' && action !== 'delete_account') {
    throw new AccountError('invalid_action', 400);
  }

  await db.transaction(async tx => {
    const { rows } = await tx.query(`select account_id, display_name, role, is_owner, is_banned, is_muted from public.player_profiles
      where account_id in ($1, $2) order by account_id for update`, [actor.account_id, targetId]);
    const currentActor = rows.find(row => row.account_id === actor.account_id);
    const target = rows.find(row => row.account_id === targetId);
    if (!currentActor?.is_owner || currentActor.is_banned) throw new AccountError('owner_required', 403);
    const session = await tx.query(`select token_hash from public.app_sessions
      where token_hash=$1 and account_id=$2 and not recovery
      and expires_at>now() and absolute_expires_at>now() for update`, [actor.hash, actor.account_id]);
    if (!session.rows.length) throw new AccountError('sign_in_required', 401);
    if (!target) throw new AccountError('account_not_found', 404);

    if (action === 'delete_account') {
      const confirmName = typeof body?.confirmName === 'string' ? body.confirmName.trim() : '';
      if (!confirmName || confirmName !== String(target.display_name)) {
        throw new AccountError('confirmation_mismatch', 400);
      }
      await tx.query(`insert into public.admin_audit_logs
        (actor_id, tool_source, action, target_id, before_state, after_state)
        values ($1, 'dashboard', 'user_moderation:delete_account', $2, $3::jsonb, $4::jsonb)`,
      [actor.account_id, targetId, JSON.stringify({
        display_name: target.display_name, role: target.role, is_owner: target.is_owner,
      }), JSON.stringify({ deleted: true })]);
      await tx.query('delete from public.player_profiles where account_id=$1', [targetId]);
      return;
    }

    if (action === 'update_profile') {
      const before: Record<string, unknown> = { display_name: target.display_name };
      const after: Record<string, unknown> = {};
      if (typeof body?.displayName === 'string') {
        const cleanName = body.displayName.trim();
        if (!cleanName || cleanName.length > 64) throw new AccountError('invalid_display_name', 400);
        if (cleanName !== target.display_name) {
          await tx.query('update public.player_profiles set display_name=$1, updated_at=now() where account_id=$2', [cleanName, targetId]);
          after.display_name = cleanName;
        }
      }
      if (typeof body?.email === 'string' && body.email.trim()) {
        const cleanEmail = body.email.trim();
        const normalized = cleanEmail.toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 254) {
          throw new AccountError('invalid_email', 400);
        }
        const conflict = await tx.query(
          'select account_id from public.user_credentials where email_normalized=$1 and account_id<>$2',
          [normalized, targetId]
        );
        if (conflict.rows.length) throw new AccountError('email_in_use', 409);
        const updated = await tx.query(
          'update public.user_credentials set email=$1, email_normalized=$2, updated_at=now() where account_id=$3 returning email',
          [cleanEmail, normalized, targetId]
        );
        if (updated.rows.length) after.email = cleanEmail;
      }
      if (body?.confirmEmail === true) {
        const updated = await tx.query(
          'update public.user_credentials set email_confirmed_at=coalesce(email_confirmed_at, now()), updated_at=now() where account_id=$1 returning email_confirmed_at',
          [targetId]
        );
        if (updated.rows.length) after.email_confirmed = true;
      }
      if (typeof body?.coins === 'number' && Number.isSafeInteger(body.coins) && body.coins >= 0) {
        await tx.query(
          `insert into public.coin_accounts (account_id, balance) values ($1, $2)
           on conflict (account_id) do update set balance = excluded.balance`,
          [targetId, body.coins]
        );
        after.coins = body.coins;
      }
      if (Object.keys(after).length === 0) return;
      await tx.query(`insert into public.admin_audit_logs
        (actor_id, tool_source, action, target_id, before_state, after_state)
        values ($1, 'dashboard', 'user_moderation:update_profile', $2, $3::jsonb, $4::jsonb)`,
      [actor.account_id, targetId, JSON.stringify(before), JSON.stringify(after)]);
      return;
    }

    if (field) {
      if (target[field] === value) return;
      await tx.query(`update public.player_profiles set ${field}=$1, updated_at=now() where account_id=$2`, [value, targetId]);
    }
    const before = field ? { [field]: target[field] } : null;
    const after = field ? { [field]: value } : {
      revokedSessions: (await tx.query('delete from public.app_sessions where account_id=$1 returning account_id',
        [targetId])).rows.length,
    };
    if ('revokedSessions' in after && after.revokedSessions === 0) return;
    await tx.query(`insert into public.admin_audit_logs
      (actor_id, tool_source, action, target_id, before_state, after_state)
      values ($1, 'dashboard', $2, $3, $4::jsonb, $5::jsonb)`,
    [actor.account_id, 'user_moderation:' + action, targetId, before ? JSON.stringify(before) : null, JSON.stringify(after)]);
  });
}

export async function activatePendingRegistration(
  db: Database,
  actor: Awaited<ReturnType<RequireSession>>,
  emailNormalized: string,
): Promise<{ accountId: string; email: string; displayName: string; temporaryPassword: string }> {
  const normalized = emailNormalized.trim().toLowerCase();
  if (!normalized) throw new AccountError('invalid_email', 400);
  const temporaryPassword = randomBytes(18).toString('base64url');
  const passwordHash = await hashPassword(temporaryPassword);

  return db.transaction(async tx => {
    const { rows: actorRows } = await tx.query(
      'select is_owner, is_banned from public.player_profiles where account_id=$1 for update',
      [actor.account_id]
    );
    if (!actorRows[0]?.is_owner || actorRows[0].is_banned) throw new AccountError('owner_required', 403);

    const { rows: pendingRows } = await tx.query(
      'select email_normalized, email, display_name from public.pending_registrations where email_normalized=$1 for update',
      [normalized]
    );
    const pending = pendingRows[0];
    if (!pending) throw new AccountError('registration_not_found', 404);

    const existing = await tx.query('select account_id from public.user_credentials where email_normalized=$1', [normalized]);
    if (existing.rows.length) throw new AccountError('email_in_use', 409);

    const { rows: created } = await tx.query(
      `insert into public.player_profiles (display_name, role, is_owner)
       values ($1, 'user', false) returning account_id`,
      [pending.display_name]
    );
    const accountId = String(created[0].account_id);
    const { rows: charRows } = await tx.query(
      `insert into public.characters (account_id, username)
       values ($1, $2) on conflict (account_id) do nothing returning id`,
      [accountId, pending.display_name]
    );
    if (charRows[0]?.id) {
      await tx.query(
        `insert into public.inventory_items (character_id, item_id, quantity, slot_index)
         values ($1, 'potion_red', 3, 0)`,
        [charRows[0].id]
      );
    }
    await tx.query(
      `insert into public.user_credentials (account_id, email, email_normalized, password_hash, email_confirmed_at)
       values ($1, $2, $3, $4, now())`,
      [accountId, pending.email, pending.email_normalized, passwordHash]
    );
    await tx.query('insert into public.coin_accounts (account_id, balance) values ($1, 0) on conflict do nothing', [accountId]);
    await tx.query('delete from public.pending_registrations where email_normalized=$1', [normalized]);
    await tx.query(
      `insert into public.admin_audit_logs (actor_id, tool_source, action, target_id, before_state, after_state)
       values ($1, 'dashboard', 'registration:activate', $2, $3::jsonb, $4::jsonb)`,
      [actor.account_id, accountId, JSON.stringify({ email: pending.email }), JSON.stringify({ activated: true })]
    );
    return { accountId, email: String(pending.email), displayName: String(pending.display_name), temporaryPassword };
  });
}

export async function deletePendingRegistration(
  db: Database,
  actor: Awaited<ReturnType<RequireSession>>,
  emailNormalized: string,
): Promise<void> {
  const normalized = emailNormalized.trim().toLowerCase();
  if (!normalized) throw new AccountError('invalid_email', 400);
  await db.transaction(async tx => {
    const { rows: actorRows } = await tx.query(
      'select is_owner, is_banned from public.player_profiles where account_id=$1 for update',
      [actor.account_id]
    );
    if (!actorRows[0]?.is_owner || actorRows[0].is_banned) throw new AccountError('owner_required', 403);
    const { rows } = await tx.query(
      'delete from public.pending_registrations where email_normalized=$1 returning email',
      [normalized]
    );
    if (!rows.length) throw new AccountError('registration_not_found', 404);
    await tx.query(
      `insert into public.admin_audit_logs (actor_id, tool_source, action, before_state, after_state)
       values ($1, 'dashboard', 'registration:delete', $2::jsonb, $3::jsonb)`,
      [actor.account_id, JSON.stringify({ email: rows[0].email }), JSON.stringify({ deleted: true })]
    );
  });
}
