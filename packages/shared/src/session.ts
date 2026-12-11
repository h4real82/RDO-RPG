import type { DraftRevision } from '@rdo-rpg/world-contracts';

export const GAME_MODES = ['singleplayer', 'multiplayer', 'discord'] as const;
export type GameMode = typeof GAME_MODES[number];

export interface SessionProfileContent {
  kind: 'base-only' | 'configured-valentine';
  manifestUrl: string;
  manifestSha256: string | null;
  publishedRevisions: Record<string, string>;
}

export interface SessionProfileRevision {
  id: string;
  profileId: string;
  number: number;
  baseRevision: string;
  configRevision: string;
  content: SessionProfileContent;
  createdAt: string;
}

export interface SessionProfile {
  id: string;
  name: string;
  revision: SessionProfileRevision;
}

export type SessionProfileDefaults = Record<GameMode, string>;
export type SessionPublication = Pick<DraftRevision, 'id' | 'targetId' | 'changes'>;

export interface SessionProfileListResponse {
  profiles: SessionProfile[];
  defaults: SessionProfileDefaults;
}

export interface SessionProfileResponse {
  profile: SessionProfile;
}

export interface SessionPublicationResponse {
  publication: SessionPublication;
}

export interface GameSavePose {
  x: number;
  y: number;
  z: number;
  facing: number;
  buildingId: string | null;
  floorId: string | null;
}

export interface SaveGameState {
  name: string;
  pose: GameSavePose;
  activeTimeMs: number;
}

export interface CreateGameSaveRequest extends SaveGameState {
  requestId: string;
  profileRevisionId: string;
}

export interface UpdateGameSaveRequest extends SaveGameState {
  requestId: string;
  expectedVersion: number;
}

export interface GameSave extends SaveGameState {
  id: string;
  mode: GameMode;
  revision: SessionProfileRevision;
  createdAt: string;
  savedAt: string;
  version: number;
}

export interface GameSaveResponse {
  save: GameSave;
}

export interface GameSaveListResponse {
  saves: GameSave[];
}
