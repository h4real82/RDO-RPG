import type { Database } from './AccountStore';
import type { EditorRole } from '@rdo-rpg/world-contracts';
import { ensureDatabaseSchema } from './InitialOwnerSeed';
import { hashPassword } from './ScryptAuth';
import { SessionStore } from './SessionStore';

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
  await ensureDatabaseSchema(db);
  await new SessionStore(db).seedInitialProfile();
  for (const user of DEV_SEED_USERS) {
    const isOwner = user.role === 'owner' || user.role === 'server_admin';
    const profileRole = user.role === 'server_admin' ? 'admin' : 'user';

    // 1. Player profile
    await db.query(
      `INSERT INTO public.player_profiles (account_id, auth_user_id, display_name, role, is_owner)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (account_id) DO UPDATE SET display_name = EXCLUDED.display_name, role = EXCLUDED.role, is_owner = EXCLUDED.is_owner`,
      [user.accountId, user.authUserId, user.displayName, profileRole, isOwner]
    );

    // 2. User credentials (only seed password on first creation)
    const passHash = await hashPassword(user.password);
    await db.query(
      `INSERT INTO public.user_credentials (account_id, email, email_normalized, password_hash, email_confirmed_at)
       VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (account_id) DO NOTHING`,
      [user.accountId, user.email, user.email.toLowerCase().trim(), passHash]
    );

    // 3. Character
    await db.query(
      `INSERT INTO public.characters (account_id, username)
       VALUES ($1, $2)
       ON CONFLICT (account_id) DO NOTHING`,
      [user.accountId, user.displayName]
    );

    // 4. Coin account
    await db.query(
      `INSERT INTO public.coin_accounts (account_id, balance)
       VALUES ($1, 5000)
       ON CONFLICT (account_id) DO NOTHING`,
      [user.accountId]
    );

    // 5. Editor assignments
    if (user.targetIds.length > 0) {
      for (const targetId of user.targetIds) {
        await db.query(
          `INSERT INTO public.editor_assignments (account_id, role, target_id)
           VALUES ($1, $2, $3)
           ON CONFLICT (account_id, role, target_id) DO NOTHING`,
          [user.accountId, user.role, targetId]
        );
      }
    } else {
      await db.query(
        `INSERT INTO public.editor_assignments (account_id, role, target_id)
         VALUES ($1, $2, $3)
         ON CONFLICT (account_id, role, target_id) DO NOTHING`,
        [user.accountId, user.role, null]
      );
    }
  }
}
