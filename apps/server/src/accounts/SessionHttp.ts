import type { Request, Response, NextFunction, Router } from 'express';
import { GAME_MODES } from '@rdo-rpg/shared';
import type { CreateGameSaveRequest, GameMode, GameSavePose, SaveGameState, UpdateGameSaveRequest } from '@rdo-rpg/shared';
import { AccountError, type AccountStore } from './AccountStore';
import { SessionStore } from './SessionStore';
import { isMountWasteId, parseMountWasteMarker } from './MountWasteStore';

export function gameMode(value: unknown): GameMode {
  const mode = GAME_MODES.find(candidate => candidate === value);
  if (mode) return mode;
  throw new AccountError('invalid_mode', 400);
}

export function economyMode(req: Request): GameMode {
  return req.query.mode === undefined ? 'singleplayer' : gameMode(req.query.mode);
}

function invalid(): never {
  throw new AccountError('invalid_input', 400);
}

function fields(value: unknown, names: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length !== names.length || !keys.every(key => names.includes(key))) invalid();
  return record;
}

function name(value: unknown): string {
  if (typeof value !== 'string' || value.length > 80 || !value.trim() || /[\u0000-\u001f\u007f]/.test(value)) invalid();
  return value.trim();
}

function uuid(value: unknown): string {
  if (typeof value !== 'string' || !/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(value)) invalid();
  return value.toLowerCase();
}

function key(value: unknown): string {
  if (typeof value !== 'string' || !/^[\da-zA-Z][\da-zA-Z:_.-]{0,119}$/.test(value)) invalid();
  return value;
}

function requestId(value: unknown): string {
  if (typeof value !== 'string' || !/^[\da-zA-Z_-]{8,100}$/.test(value)) invalid();
  return value;
}

function numeric(value: unknown, min: number, max: number, integer = false): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max ||
    (integer && !Number.isSafeInteger(value))) invalid();
  return value;
}

function pose(value: unknown): GameSavePose {
  const input = fields(value, ['x', 'y', 'z', 'facing', 'buildingId', 'floorId']);
  const buildingId = input.buildingId === null ? null : key(input.buildingId);
  const floorId = input.floorId === null ? null : key(input.floorId);
  if ((buildingId === null) !== (floorId === null)) invalid();
  return {
    x: numeric(input.x, -100_000, 100_000),
    y: numeric(input.y, -100_000, 100_000),
    z: numeric(input.z, -100_000, 100_000),
    facing: numeric(input.facing, -2 * Math.PI, 2 * Math.PI),
    buildingId,
    floorId,
  };
}

function state(input: Record<string, unknown>): SaveGameState {
  return { name: name(input.name), pose: pose(input.pose), activeTimeMs: numeric(input.activeTimeMs, 0, 3_153_600_000_000, true) };
}

function createRequest(value: unknown): CreateGameSaveRequest {
  const input = fields(value, ['name', 'pose', 'activeTimeMs', 'requestId', 'profileRevisionId']);
  return { ...state(input), requestId: requestId(input.requestId), profileRevisionId: uuid(input.profileRevisionId) };
}

function updateRequest(value: unknown): UpdateGameSaveRequest {
  const input = fields(value, ['name', 'pose', 'activeTimeMs', 'requestId', 'expectedVersion']);
  return { ...state(input), requestId: requestId(input.requestId), expectedVersion: numeric(input.expectedVersion, 1, 2_147_483_646, true) };
}

type Route = (handler: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => void;

export function registerSessionRoutes(router: Router, accountStore: AccountStore, route: Route,
  requireSession: (req: Request) => Promise<{ account_id: string }>, manifestPath?: string): void {
  const store = new SessionStore(accountStore.db, manifestPath);
  const playable = async (req: Request) => {
    const session = await requireSession(req);
    const profile = await accountStore.profile(session.account_id);
    if (profile.isBanned) throw new AccountError('access_denied', 403);
    return profile;
  };
  const privileged = async (req: Request) => {
    const profile = await playable(req);
    if (!profile.isOwner && profile.role !== 'admin' && profile.role !== 'gamemaster') {
      throw new AccountError('admin_required', 403);
    }
  };

  router.get('/session-profiles/default/:mode', route(async (req, res) => {
    res.json({ profile: await store.getDefault(gameMode(req.params.mode)) });
  }));
  router.get('/session-profiles/revisions/:revisionId/publications/:targetId', route(async (req, res) => {
    res.json({ publication: await store.loadPublication(uuid(req.params.revisionId), key(req.params.targetId)) });
  }));
  router.get('/session-profiles/revisions/:revisionId/manifest', route(async (req, res) => {
    res.type('application/json').send(await store.loadManifest(uuid(req.params.revisionId)));
  }));
  router.get('/session-profiles', route(async (req, res) => {
    await privileged(req);
    res.json(await store.listProfiles());
  }));
  router.post('/session-profiles', route(async (req, res) => {
    await privileged(req);
    res.status(201).json({ profile: await store.createProfile(name(fields(req.body, ['name']).name)) });
  }));
  router.get('/session-profiles/:profileId', route(async (req, res) => {
    await privileged(req);
    res.json({ profile: await store.getProfile(uuid(req.params.profileId)) });
  }));
  router.patch('/session-profiles/:profileId', route(async (req, res) => {
    await privileged(req);
    res.json({ profile: await store.renameProfile(uuid(req.params.profileId), name(fields(req.body, ['name']).name)) });
  }));
  router.put('/session-profiles/default/:mode', route(async (req, res) => {
    await privileged(req);
    res.json({ profile: await store.assignDefault(gameMode(req.params.mode), uuid(fields(req.body, ['profileId']).profileId)) });
  }));
  router.get('/game-saves/:mode', route(async (req, res) => {
    const profile = await playable(req);
    res.json({ saves: await store.listSaves(profile.id, gameMode(req.params.mode)) });
  }));
  router.post('/game-saves/:mode', route(async (req, res) => {
    const profile = await playable(req);
    res.status(201).json({ save: await store.createSave(profile.id, gameMode(req.params.mode), createRequest(req.body)) });
  }));
  router.get('/game-saves/:mode/:saveId', route(async (req, res) => {
    const profile = await playable(req);
    res.json({ save: await store.getSave(profile.id, gameMode(req.params.mode), uuid(req.params.saveId)) });
  }));
  router.put('/game-saves/:mode/:saveId', route(async (req, res) => {
    const profile = await playable(req);
    res.json({ save: await store.updateSave(profile.id, gameMode(req.params.mode), uuid(req.params.saveId), updateRequest(req.body)) });
  }));
  router.delete('/game-saves/:mode/:saveId', route(async (req, res) => {
    const profile = await playable(req);
    await store.deleteSave(profile.id, gameMode(req.params.mode), uuid(req.params.saveId));
    res.json({ deleted: true });
  }));
  const wasteScope = async (req: Request) => {
    const profile = await playable(req);
    const mode = gameMode(req.params.mode);
    if (mode !== 'singleplayer') throw new AccountError('invalid_mode', 400);
    return { saveId: uuid(req.params.saveId), ownerId: profile.id };
  };
  router.get('/game-saves/:mode/:saveId/mount-waste', route(async (req, res) => {
    const { saveId, ownerId } = await wasteScope(req);
    res.json(await store.withSoloWaste(ownerId, saveId, async (waste, scope) => ({ objects: await waste.list(scope) })));
  }));
  router.post('/game-saves/:mode/:saveId/mount-waste', route(async (req, res) => {
    const { saveId, ownerId } = await wasteScope(req);
    const marker = parseMountWasteMarker(req.body, ownerId);
    if (!marker) return invalid();
    res.json(await store.withSoloWaste(ownerId, saveId, async (waste, scope) => ({
      changed: await waste.add(scope, marker), objects: await waste.list(scope),
    })));
  }));
  router.delete('/game-saves/:mode/:saveId/mount-waste/:id', route(async (req, res) => {
    const { saveId, ownerId } = await wasteScope(req);
    if (!isMountWasteId(req.params.id)) return invalid();
    res.json(await store.withSoloWaste(ownerId, saveId, async (waste, scope) => ({
      changed: await waste.clean(scope, req.params.id), objects: await waste.list(scope),
    })));
  }));
}
