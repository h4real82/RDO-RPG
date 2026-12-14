import type { RequireSession } from '../accounts/AccountHttp';
import { AccountError, type Database } from '../accounts/AccountStore';

const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
const fields = { set_ban: 'is_banned', set_mute: 'is_muted', set_owner: 'is_owner', set_role: 'role' } as const;

export async function applyAccountAction(
  db: Database,
  actor: Awaited<ReturnType<RequireSession>>,
  id: string,
  body: { action?: string; value?: unknown } | null,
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
  } else if (!field && action !== 'force_logout') {
    throw new AccountError('invalid_action', 400);
  }

  await db.transaction(async tx => {
    const { rows } = await tx.query(`select account_id, role, is_owner, is_banned, is_muted from public.player_profiles
      where account_id in ($1, $2) order by account_id for update`, [actor.account_id, targetId]);
    const currentActor = rows.find(row => row.account_id === actor.account_id);
    const target = rows.find(row => row.account_id === targetId);
    if (!currentActor?.is_owner || currentActor.is_banned) throw new AccountError('owner_required', 403);
    const session = await tx.query(`select token_hash from public.app_sessions
      where token_hash=$1 and account_id=$2 and not recovery
      and expires_at>now() and absolute_expires_at>now() for update`, [actor.hash, actor.account_id]);
    if (!session.rows.length) throw new AccountError('sign_in_required', 401);
    if (!target) throw new AccountError('account_not_found', 404);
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
      values ($1, 'live_ops', $2, $3, $4::jsonb, $5::jsonb)`,
    [actor.account_id, 'user_moderation:' + action, targetId, before ? JSON.stringify(before) : null, JSON.stringify(after)]);
  });
}
