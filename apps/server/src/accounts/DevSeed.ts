import type { Database } from './AccountStore';
import type { EditorRole } from '@rdo-rpg/world-contracts';
import { hashPassword } from './ScryptAuth';

export interface DevSeedUser {
  email: string;
  password: string;
  displayName: string;
  accountId: string;
  authUserId: string;
  role: EditorRole;
  targetIds: (string | null)[];
}

export const DEV_SEED_USERS: DevSeedUser[] = [
  {
    email: 'admin@valentine.local',
    password: 'SecretAdmin123!',
    displayName: 'Town Admin',
    accountId: 'a0000000-0000-4000-8000-000000000001',
    authUserId: 'b0000000-0000-4000-8000-000000000001',
    role: 'server_admin',
    targetIds: [null],
  },
  {
    email: 'owner@valentine.local',
    password: 'SecretOwner123!',
    displayName: 'Estate Owner',
    accountId: 'a0000000-0000-4000-8000-000000000002',
    authUserId: 'b0000000-0000-4000-8000-000000000002',
    role: 'owner',
    targetIds: ['valentine:hotel:upper', 'valentine:saloon:ground', 'valentine:bank:ground', 'valentine:hotel:veranda'],
  },
  {
    email: 'modeler@valentine.local',
    password: 'SecretModeler123!',
    displayName: 'Master Architect',
    accountId: 'a0000000-0000-4000-8000-000000000003',
    authUserId: 'b0000000-0000-4000-8000-000000000003',
    role: 'modeler',
    targetIds: ['valentine:hotel:upper', 'valentine:hotel:veranda'],
  },
  {
    email: 'decorator@valentine.local',
    password: 'SecretDecorator123!',
    displayName: 'Interior Decorator',
    accountId: 'a0000000-0000-4000-8000-000000000004',
    authUserId: 'b0000000-0000-4000-8000-000000000004',
    role: 'decorator',
    targetIds: ['valentine:hotel:upper', 'valentine:hotel:veranda'],
  },
  {
    email: 'appadmin@valentine.local',
    password: 'SecretAppAdmin123!',
    displayName: 'Guild Registrar',
    accountId: 'a0000000-0000-4000-8000-000000000005',
    authUserId: 'b0000000-0000-4000-8000-000000000005',
    role: 'application_admin',
    targetIds: [null],
  },
  {
    email: 'guest@valentine.local',
    password: 'SecretGuest123!',
    displayName: 'Passing Traveler',
    accountId: 'a0000000-0000-4000-8000-000000000006',
    authUserId: 'b0000000-0000-4000-8000-000000000006',
    role: 'guest',
    targetIds: [],
  },
];

export async function seedDevUsers(db: Database): Promise<void> {
  for (const user of DEV_SEED_USERS) {
    await db.transaction(async tx => {
      const created = await tx.query(
        `insert into public.player_profiles (account_id, auth_user_id, display_name, role, is_owner)
         values ($1, $2, $3, $4, $5) on conflict (account_id) do nothing returning account_id`,
        [user.accountId, user.authUserId, user.displayName, user.role === 'server_admin' ? 'admin' : 'user', user.role === 'owner']
      );
      const profile = (await tx.query(
        'select auth_user_id from public.player_profiles where account_id = $1 for update', [user.accountId]
      )).rows[0];
      if (profile.auth_user_id !== user.authUserId) throw new Error('Development fixture account identifier already in use.');

      const credentials = await tx.query('select 1 from public.user_credentials where account_id = $1', [user.accountId]);
      if (!credentials.rows.length) {
        await tx.query(
          `insert into public.user_credentials (account_id, email, email_normalized, password_hash, email_confirmed_at)
           values ($1, $2, lower($2), $3, now())`,
          [user.accountId, user.email, await hashPassword(user.password)]
        );
      }
      await tx.query(
        'insert into public.characters (account_id, username) values ($1, $2) on conflict (account_id) do nothing',
        [user.accountId, user.displayName]
      );
      await tx.query(
        'insert into public.coin_accounts (account_id, balance) values ($1, 5000) on conflict (account_id) do nothing',
        [user.accountId]
      );
      if (!created.rows.length) return;
      for (const target of user.targetIds.length ? user.targetIds : [null]) {
        await tx.query(
          'insert into public.editor_assignments (account_id, role, target_id) values ($1, $2, $3)',
          [user.accountId, user.role, target]
        );
      }
    });
  }
}
