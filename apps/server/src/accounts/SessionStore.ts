import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { GAME_MODES } from '@rdo-rpg/shared';
import { worldManifestSchema } from '@rdo-rpg/world-contracts';
import type {
  CreateGameSaveRequest, GameMode, GameSave, SessionProfile, SessionProfileContent,
  SessionProfileDefaults, SessionProfileListResponse, SessionProfileRevision, SessionPublication, UpdateGameSaveRequest,
} from '@rdo-rpg/shared';
import { AccountError, type Database, type Db } from './AccountStore';
import { ensureMountWasteSchema, MountWasteStore } from './MountWasteStore';

const INITIAL_PROFILE_ID = '00000000-0000-4000-8000-0000000000a1';
const MANIFEST_URL = '/runtime/valentine/verified-scene/rdo_world_manifest.json';
const BASE_MANIFEST = resolve(__dirname, '../../../..', 'data', MANIFEST_URL.slice(1));
const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');

function usableManifest(manifest: unknown): manifest is string {
  if (typeof manifest !== 'string') return false;
  try {
    const parsed = worldManifestSchema.safeParse(JSON.parse(manifest));
    return parsed.success && parsed.data.placements.some(placement => placement.layer === 'terrain');
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return false;
  }
}

async function readManifest(path: string): Promise<string | null> {
  try {
    const bytes = await readFile(path);
    const manifest = bytes.toString('utf8');
    return Buffer.from(manifest, 'utf8').equals(bytes) && usableManifest(manifest) ? manifest : null;
  } catch (error) {
    if (!(error as NodeJS.ErrnoException).code) throw error;
    return null;
  }
}

function archivedManifest(row: { manifest: unknown; sha256: unknown } | undefined): string | null {
  if (!usableManifest(row?.manifest) || hash(row.manifest) !== row.sha256) return null;
  return row.manifest;
}

export async function ensureSessionSchema(db: Db): Promise<void> {
  const migration = await readFile(resolve(__dirname, '../../migrations/20261125223000_session_foundation.sql'), 'utf8');
  await db.query(migration);
  await ensureMountWasteSchema(db);
}

function revisionFrom(row: any): SessionProfileRevision {
  return {
    id: row.revision_id,
    profileId: row.profile_id,
    number: row.revision_number,
    baseRevision: row.base_revision,
    configRevision: row.config_revision,
    content: row.content,
    createdAt: new Date(row.revision_created_at).toISOString(),
  };
}

function profileFrom(row: any): SessionProfile {
  return { id: row.profile_id, name: row.name, revision: revisionFrom(row) };
}

function saveFrom(row: any): GameSave {
  return {
    id: row.id,
    mode: row.mode,
    name: row.name,
    pose: row.pose,
    activeTimeMs: Number(row.active_time_ms),
    createdAt: new Date(row.created_at).toISOString(),
    savedAt: new Date(row.saved_at).toISOString(),
    version: row.version,
    revision: revisionFrom(row),
  };
}

const revisionColumns = `r.id as revision_id, r.profile_id, r.revision_number, r.base_revision,
  r.config_revision, r.content, r.created_at as revision_created_at`;
const latestProfile = `select p.name, ${revisionColumns} from public.session_profiles p
  join lateral (select * from public.session_profile_revisions where profile_id=p.id
    order by revision_number desc limit 1) r on true`;
const selectSaves = `select s.*, ${revisionColumns} from public.game_saves s
  join public.session_profile_revisions r on r.id=s.profile_revision_id`;

async function insertRevision(tx: Db, profileId: string, number: number, kind: SessionProfileContent['kind'],
  manifest: string, publishedRevisions: Record<string, string> = {}) {
  const manifestSha256 = hash(manifest);
  await tx.query('insert into public.session_base_manifests(sha256,manifest) values($1,$2) on conflict do nothing',
    [manifestSha256, manifest]);
  const content: SessionProfileContent = { kind, manifestUrl: MANIFEST_URL, manifestSha256, publishedRevisions };
  const baseRevision = `sha256:${manifestSha256}`;
  const configRevision = `sha256:${hash(JSON.stringify(content))}`;
  const result = await tx.query(
    `insert into public.session_profile_revisions(profile_id,revision_number,base_revision,manifest_sha256,config_revision,content)
     values($1,$2,$3,$4,$5,$6::jsonb) returning id`,
    [profileId, number, baseRevision, manifestSha256, configRevision, JSON.stringify(content)]);
  return result.rows[0].id as string;
}

async function loadSave(db: Db, accountId: string, mode: GameMode, saveId: string): Promise<GameSave> {
  const { rows } = await db.query(`${selectSaves} where s.account_id=$1 and s.mode=$2 and s.id=$3`, [accountId, mode, saveId]);
  if (!rows[0]) throw new AccountError('save_not_found', 404);
  return saveFrom(rows[0]);
}

export class SessionStore {
  constructor(private readonly db: Database, private readonly manifestPath = BASE_MANIFEST) {}

  async seedInitialProfile(): Promise<void> {
    await this.db.transaction(async tx => {
      await tx.query('select pg_advisory_xact_lock(295423632)');
      const previous = (await tx.query(`select r.revision_number,m.manifest,m.sha256 from public.session_profile_revisions r
        left join public.session_base_manifests m on m.sha256=r.manifest_sha256 where r.profile_id=$1
        order by r.revision_number desc limit 1`, [INITIAL_PROFILE_ID])).rows[0];
      if (!archivedManifest(previous)) {
        const manifest = await readManifest(this.manifestPath);
        if (!manifest) return;
        await tx.query(`insert into public.session_profiles(id,name) values($1,'Session_Profil_Random')
          on conflict(id) do nothing`, [INITIAL_PROFILE_ID]);
        const publications = await tx.query(`select p.target_id,p.active_revision_id
          from public.editor_target_publications p join public.editor_draft_revisions r
          on r.id=p.active_revision_id and r.target_id=p.target_id
          where r.status='published' and p.target_id like 'valentine:%' order by p.target_id`);
        const refs = Object.fromEntries(publications.rows.map(row => [row.target_id, row.active_revision_id]));
        const id = await insertRevision(tx, INITIAL_PROFILE_ID, (previous?.revision_number ?? 0) + 1,
          'configured-valentine', manifest, refs);
        for (const [target, revision] of Object.entries(refs)) {
          await tx.query(`insert into public.session_profile_publications(profile_revision_id,target_id,editor_revision_id)
            values($1,$2,$3)`, [id, target, revision]);
        }
      }
      for (const mode of GAME_MODES) {
        await tx.query(`insert into public.session_profile_defaults(mode,profile_id) values($1,$2)
          on conflict(mode) do nothing`, [mode, INITIAL_PROFILE_ID]);
        const current = (await tx.query(`${latestProfile} join public.session_profile_defaults d
          on d.profile_id=p.id where d.mode=$1`, [mode])).rows[0];
        await this.allowRevisionForMode(tx, mode, current.revision_id);
      }
    });
  }

  async getDefault(mode: GameMode): Promise<SessionProfile> {
    const row = (await this.db.query(`${latestProfile} join public.session_profile_defaults d
      on d.profile_id=p.id where d.mode=$1`, [mode])).rows[0];
    if (!row) throw new AccountError('manifest_unavailable', 503);
    await this.loadManifest(row.revision_id);
    return profileFrom(row);
  }

  async listProfiles(): Promise<SessionProfileListResponse> {
    const rows = (await this.db.query(`select listing.*, array(select mode from public.session_profile_defaults
      where profile_id=listing.profile_id) as modes from (${latestProfile}) listing order by name,profile_id`)).rows;
    const defaults = Object.fromEntries(rows.flatMap(row => (row.modes as GameMode[])
      .map(mode => [mode, row.profile_id]))) as Partial<SessionProfileDefaults>;
    if (!GAME_MODES.every(mode => typeof defaults[mode] === 'string')) {
      throw new AccountError('manifest_unavailable', 503);
    }
    return { profiles: rows.map(profileFrom), defaults: defaults as SessionProfileDefaults };
  }

  getProfile(id: string): Promise<SessionProfile> {
    return this.requireProfile(this.db, id);
  }

  async createProfile(name: string): Promise<SessionProfile> {
    const manifest = await readManifest(this.manifestPath);
    if (!manifest) throw new AccountError('manifest_unavailable', 503);
    return this.db.transaction(async tx => {
      const { rows } = await tx.query('insert into public.session_profiles(name) values($1) returning id', [name]);
      const id = rows[0].id;
      await insertRevision(tx, id, 1, 'base-only', manifest);
      return this.requireProfile(tx, id);
    });
  }

  async renameProfile(id: string, name: string): Promise<SessionProfile> {
    return this.db.transaction(async tx => {
      await tx.query('update public.session_profiles set name=$2 where id=$1', [id, name]);
      return this.requireProfile(tx, id);
    });
  }

  async assignDefault(mode: GameMode, id: string): Promise<SessionProfile> {
    return this.db.transaction(async tx => {
      const profile = await this.requireProfile(tx, id);
      await this.requireRevisionManifest(tx, profile.revision.id);
      await tx.query(`insert into public.session_profile_defaults(mode,profile_id) values($1,$2)
        on conflict(mode) do update set profile_id=excluded.profile_id`, [mode, id]);
      await this.allowRevisionForMode(tx, mode, profile.revision.id);
      return profile;
    });
  }

  async loadPublication(revisionId: string, targetId: string): Promise<SessionPublication> {
    const row = (await this.db.query(`select r.id,r.target_id,r.changes from public.session_profile_publications p
      join public.editor_draft_revisions r on r.id=p.editor_revision_id and r.target_id=p.target_id
      where p.profile_revision_id=$1 and p.target_id=$2`, [revisionId, targetId])).rows[0];
    if (!row) throw new AccountError('publication_not_found', 404);
    return { id: row.id, targetId: row.target_id, changes: row.changes };
  }

  async loadManifest(revisionId: string): Promise<string> {
    return this.requireRevisionManifest(this.db, revisionId);
  }

  async listSaves(accountId: string, mode: GameMode): Promise<GameSave[]> {
    return (await this.db.query(`${selectSaves} where s.account_id=$1 and s.mode=$2 order by s.saved_at desc,s.id`,
      [accountId, mode])).rows.map(saveFrom);
  }

  getSave(accountId: string, mode: GameMode, saveId: string): Promise<GameSave> {
    return loadSave(this.db, accountId, mode, saveId);
  }

  withSoloWaste<T>(accountId: string, saveId: string, operation: (waste: MountWasteStore, scope: string) => Promise<T>): Promise<T> {
    return this.db.transaction(async tx => {
      const row = (await tx.query(
        `select id from public.game_saves where account_id=$1 and mode='singleplayer' and id=$2 for share`,
        [accountId, saveId],
      )).rows[0];
      if (!row) throw new AccountError('save_not_found', 404);
      return operation(new MountWasteStore(tx), `save:${saveId}`);
    });
  }

  createSave(accountId: string, mode: GameMode, request: CreateGameSaveRequest): Promise<GameSave> {
    return this.writeSave(accountId, mode, request.requestId, ['create', request], async tx => {
      const revision = (await tx.query(`select revision_id from public.session_profile_mode_revisions
        where mode=$1 and revision_id=$2`, [mode, request.profileRevisionId])).rows[0];
      if (!revision) throw new AccountError('profile_revision_not_found', 404);
      await this.requireRevisionManifest(tx, request.profileRevisionId);
      const { rows } = await tx.query(`insert into public.game_saves(account_id,mode,profile_revision_id,name,pose,active_time_ms)
        values($1,$2,$3,$4,$5::jsonb,$6) returning id`,
        [accountId, mode, request.profileRevisionId, request.name, JSON.stringify(request.pose), request.activeTimeMs]);
      return loadSave(tx, accountId, mode, rows[0].id);
    });
  }

  updateSave(accountId: string, mode: GameMode, saveId: string, request: UpdateGameSaveRequest): Promise<GameSave> {
    return this.writeSave(accountId, mode, request.requestId, ['update', saveId, request], async tx => {
      const existing = await loadSave(tx, accountId, mode, saveId);
      await this.requireRevisionManifest(tx, existing.revision.id);
      if (existing.version !== request.expectedVersion) throw new AccountError('save_version_conflict');
      if (request.activeTimeMs < existing.activeTimeMs) throw new AccountError('invalid_active_time', 400);
      await tx.query(`update public.game_saves set name=$4,pose=$5::jsonb,active_time_ms=$6,
        version=version+1,saved_at=clock_timestamp() where id=$1 and account_id=$2 and mode=$3`,
        [saveId, accountId, mode, request.name, JSON.stringify(request.pose), request.activeTimeMs]);
      return loadSave(tx, accountId, mode, saveId);
    });
  }

  async deleteSave(accountId: string, mode: GameMode, saveId: string): Promise<void> {
    await this.db.transaction(async tx => {
      const res = await tx.query(
        `delete from public.game_saves where id=$1 and account_id=$2 and mode=$3 returning id`,
        [saveId, accountId, mode],
      );
      if (!res.rows.length) throw new AccountError('save_not_found', 404);
      await tx.query('delete from public.mount_waste where world_scope=$1', [`save:${saveId}`]);
    });
  }

  private async requireProfile(tx: Db, id: string): Promise<SessionProfile> {
    const row = (await tx.query(`${latestProfile} where p.id=$1`, [id])).rows[0];
    if (!row) throw new AccountError('profile_not_found', 404);
    return profileFrom(row);
  }

  private async requireRevisionManifest(db: Db, revisionId: string): Promise<string> {
    const row = (await db.query(`select m.manifest,m.sha256 from public.session_profile_revisions r
      left join public.session_base_manifests m on m.sha256=r.manifest_sha256 where r.id=$1`, [revisionId])).rows[0];
    if (!row) throw new AccountError('manifest_not_found', 404);
    const manifest = archivedManifest(row);
    if (!manifest) throw new AccountError('manifest_unavailable', 503);
    return manifest;
  }

  private async allowRevisionForMode(tx: Db, mode: GameMode, revisionId: string): Promise<void> {
    await tx.query(`insert into public.session_profile_mode_revisions(mode,revision_id)
      values($1,$2) on conflict do nothing`, [mode, revisionId]);
  }

  private async writeSave(accountId: string, mode: GameMode, requestId: string, payload: unknown,
    write: (tx: Db) => Promise<GameSave>): Promise<GameSave> {
    const fingerprint = hash(JSON.stringify(payload));
    return this.db.transaction(async tx => {
      await tx.query('select account_id from public.player_profiles where account_id=$1 for update', [accountId]);
      const previous = (await tx.query(`select fingerprint,result from public.game_save_requests
        where account_id=$1 and mode=$2 and request_id=$3`, [accountId, mode, requestId])).rows[0];
      if (previous) {
        if (previous.fingerprint !== fingerprint) throw new AccountError('request_conflict');
        return previous.result as GameSave;
      }
      const result = await write(tx);
      await tx.query(`insert into public.game_save_requests(account_id,mode,request_id,fingerprint,save_id,result)
        values($1,$2,$3,$4,$5,$6::jsonb)`, [accountId, mode, requestId, fingerprint, result.id, JSON.stringify(result)]);
      return result;
    });
  }
}
