import { SESSION_CONSENTED_CLOSE_CODE, SESSION_DUPLICATE_CLOSE_CODE } from '@rdo-rpg/shared';
import { Client, ErrorCode, MatchMakeError, type Room } from 'colyseus.js';
import type {
  JoinedPlayerPair, MountWasteResult, PlayerPairJoinResult, PlayerPairPose, PlayerPairPoseUpdate,
  PlayerPairSelection, PlayerPairSpawn, SessionProfileRevision,
} from '@rdo-rpg/shared';
import type { MountWastePort } from './MountWastePort';

export type PairConnectionOptions =
  | { mode: 'multiplayer'; invite?: string; worldKey?: string }
  | { mode: 'discord'; activityId: string; sessionTicket: string };

const isTerminalClose = (code: number) =>
  code === SESSION_CONSENTED_CLOSE_CODE || code === SESSION_DUPLICATE_CLOSE_CODE;
const abortError = () => new DOMException('Sessionbeitritt abgebrochen.', 'AbortError');
const close = (room: Room) => { void room.leave().catch(() => {}); };
type AdmittedRoomListener = (room: Room | undefined, reconnecting: boolean) => void;

export class PlayerPairConnection {
  static async connect(options: PairConnectionOptions, signal: AbortSignal): Promise<PlayerPairConnection> {
    const endpoint = new URL('/colyseus', location.href);
    endpoint.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const client = new Client(endpoint.href);
    const settings = { pairedJoin: true };
    let opening: Promise<Room>;
    if (options.mode === 'discord') {
      opening = client.joinOrCreate('discord_valentine', { ...settings, activityId: options.activityId, sessionTicket: options.sessionTicket });
    } else if (options.invite) {
      const [roomId, inviteCode, extra] = options.invite.split('.');
      if (!roomId || !/^[a-f0-9]{32}$/i.test(inviteCode ?? '') || extra !== undefined) throw new Error('Der Einladungscode ist ungültig.');
      opening = client.joinById(roomId, { ...settings, inviteCode: inviteCode.toUpperCase() });
    } else {
      opening = client.create('private_session', { ...settings, worldKey: options.worldKey });
    }
    const room = await opening;
    if (signal.aborted) { close(room); throw abortError(); }
    return new PlayerPairConnection(client, room, signal);
  }

  private joined = false;
  private listeners = new Set<(pairs: readonly JoinedPlayerPair[]) => void>();
  private pairs: readonly JoinedPlayerPair[] = [];
  private connectionListeners = new Set<(status: 'connected' | 'reconnecting' | 'disconnected') => void>();
  private admittedRoomListeners = new Set<AdmittedRoomListener>();
  private admittedRoom?: Room;
  private reconnecting = false;
  private stopped = false;
  private recoveryRoom?: { room: Room; disconnected: (code: number) => void };
  private recovery?: AbortController;
  private wasteListeners = new Set<(snapshot: MountWasteResult) => void>();
  readonly mountWaste: MountWastePort = {
    list: () => this.requestWaste('request_mount_waste', 'mount_waste_snapshot'),
    add: marker => this.requestWaste('add_mount_waste', 'mount_waste_result', marker),
    clean: action => this.requestWaste('clean_mount_waste', 'mount_waste_result', action),
    canAssignCleaner: () => this.room.state?.hostSessionId === this.localId,
    observe: listener => {
      this.wasteListeners.add(listener);
      return () => { this.wasteListeners.delete(listener); };
    },
  };

  private constructor(private readonly client: Client, private room: Room, private readonly signal: AbortSignal) {
    this.attach(room);
  }

  get localId(): string { return this.room.sessionId; }
  get occupied(): readonly JoinedPlayerPair[] { return this.pairs.filter(pair => pair.ownerId !== this.localId); }

  async invite(): Promise<string> {
    return this.room.id + '.' + await this.request<string>('request_pair_invite', 'pair_invite');
  }

  async profile(): Promise<SessionProfileRevision> {
    const revision = await this.request<SessionProfileRevision>('request_pair_profile', 'pair_profile');
    if (!revision?.id) throw new Error('Das Weltprofil der Sitzung ist nicht verfügbar.');
    return revision;
  }

  sendPose(pose: PlayerPairPose): void {
    if (this.joined && !this.stopped && !this.recovery && this.room.connection?.isOpen)
      this.room.send('update_player_pair_pose', pose);
  }

  async reserve(model: PlayerPairSelection): Promise<PlayerPairJoinResult> {
    const reply = await this.request<PlayerPairJoinResult>('reserve_player_pair', 'player_pair_result', model);
    if (reply.status === 'reserved') this.receivePairs(reply.occupied);
    return reply;
  }

  async commit(spawn: PlayerPairSpawn): Promise<PlayerPairJoinResult> {
    const reply = await this.request<PlayerPairJoinResult>('commit_player_pair', 'player_pair_result', spawn);
    if (reply.status === 'joined' && !this.stopped && !this.joined) {
      this.joined = true;
      this.publishAdmittedRoom(this.room, false);
    }
    return reply;
  }

  reserveNpcAppearances(requests: readonly { id: string; baseUrl: string }[]): Promise<Record<string, string | null>> {
    return this.request('reserve_npc_appearances', 'npc_appearances', requests);
  }

  async refresh(): Promise<void> {
    const pairs = await this.request<JoinedPlayerPair[]>('request_player_pairs', 'player_pair_snapshot');
    this.receivePairs(pairs);
  }

  observe(listener: (pairs: readonly JoinedPlayerPair[]) => void): () => void {
    this.listeners.add(listener);
    listener(this.occupied);
    return () => { this.listeners.delete(listener); };
  }

  observeConnection(listener: (status: 'connected' | 'reconnecting' | 'disconnected') => void): () => void {
    this.connectionListeners.add(listener);
    return () => { this.connectionListeners.delete(listener); };
  }

  observeAdmittedRoom(listener: AdmittedRoomListener): () => void {
    if (this.stopped) {
      listener(undefined, false);
      return () => {};
    }
    this.admittedRoomListeners.add(listener);
    listener(this.admittedRoom, this.reconnecting);
    return () => { this.admittedRoomListeners.delete(listener); };
  }

  dispose(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.publishAdmittedRoom(undefined, false);
    this.admittedRoomListeners.clear();
    this.recovery?.abort();
    this.listeners.clear();
    this.connectionListeners.clear();
    this.wasteListeners.clear();
    close(this.room);
  }

  private receivePairs(pairs: readonly JoinedPlayerPair[]): void {
    this.pairs = pairs;
    for (const listener of this.listeners) listener(this.occupied);
  }

  private attach(room: Room): void {
    room.onMessage<JoinedPlayerPair[]>('player_pairs', pairs => {
      try { if (!this.stopped && this.room === room && Array.isArray(pairs)) this.receivePairs(pairs); }
      catch (error) { console.error('Die Spielerpaare konnten nicht angewendet werden.', error); }
    });
    room.onMessage<PlayerPairPoseUpdate>('player_pair_pose', update => {
      try {
        if (this.stopped || this.room !== room || !update?.pose || update.ownerId === this.localId) return;
        if (!this.pairs.some(pair => pair.ownerId === update.ownerId)) return;
        this.receivePairs(this.pairs.map(pair => pair.ownerId === update.ownerId
          ? { ...pair, player: update.pose.player, mount: update.pose.mount, pose: update.pose }
          : pair));
      } catch (error) { console.error('Die Spielerpose konnte nicht angewendet werden.', error); }
    });
    room.onMessage<MountWasteResult>('mount_waste_changed', snapshot => {
      try {
        if (this.stopped || this.room !== room || !Array.isArray(snapshot?.objects)) return;
        for (const listener of this.wasteListeners) listener(snapshot);
      } catch (error) { console.error('Weltobjekte konnten nicht aktualisiert werden.', error); }
    });
    room.onLeave(code => {
      try {
        if (this.stopped || this.signal.aborted || this.room !== room || !this.joined) return;
        if (this.recovery) {
          if (this.recoveryRoom?.room === room) this.recoveryRoom.disconnected(code);
        } else if (isTerminalClose(code)) {
          this.publishConnection('disconnected');
        } else {
          void this.reconnect(room.reconnectionToken);
        }
      } catch (error) { console.error('Die Wiederverbindung konnte nicht gestartet werden.', error); }
    });
  }

  private publishConnection(status: 'connected' | 'reconnecting' | 'disconnected'): void {
    if (this.stopped || this.signal.aborted) return;
    this.publishAdmittedRoom(status === 'connected' ? this.room : undefined, status === 'reconnecting');
    for (const listener of this.connectionListeners) {
      try { listener(status); }
      catch (error) { console.error('Der Verbindungsstatus konnte nicht aktualisiert werden.', error); }
    }
  }

  private publishAdmittedRoom(room: Room | undefined, reconnecting: boolean): void {
    this.admittedRoom = room;
    this.reconnecting = reconnecting;
    for (const listener of this.admittedRoomListeners) {
      try { listener(room, reconnecting); }
      catch (error) { console.error('Die Kartenbindung konnte nicht aktualisiert werden.', error); }
    }
  }

  private async reconnect(token: string): Promise<void> {
    const controller = new AbortController();
    this.recovery = controller;
    const signal = AbortSignal.any([controller.signal, this.signal]);
    const deadline = performance.now() + 25_000;
    const timeout = setTimeout(() => controller.abort(), 25_000);
    const expired = () => signal.aborted || performance.now() >= deadline;
    let adopted: Room | undefined;
    try {
      this.publishConnection('reconnecting');
      while (!expired()) {
        let room: Room;
        try {
          room = await new Promise<Room>((resolve, reject) => {
            const abort = () => reject(abortError());
            signal.addEventListener('abort', abort, { once: true });
            this.client.reconnect(token).then(next => {
              signal.removeEventListener('abort', abort);
              if (expired()) { close(next); reject(abortError()); }
              else resolve(next);
            }, error => {
              signal.removeEventListener('abort', abort);
              reject(error);
            });
          });
        } catch (error) {
          if (expired() || error instanceof MatchMakeError && error.code === ErrorCode.MATCHMAKE_INVALID_ROOM_ID) break;
          await new Promise<void>(resolve => {
            const finish = () => {
              clearTimeout(retry);
              signal.removeEventListener('abort', finish);
              resolve();
            };
            const retry = setTimeout(finish, 750);
            signal.addEventListener('abort', finish, { once: true });
          });
          continue;
        }
        adopted = room;
        if (expired()) break;
        const interrupted = new AbortController();
        const syncSignal = AbortSignal.any([signal, interrupted.signal]);
        let retryToken: string | undefined;
        this.recoveryRoom = {
          room,
          disconnected: code => {
            adopted = undefined;
            if (!isTerminalClose(code)) retryToken = room.reconnectionToken;
            interrupted.abort();
          },
        };
        this.room = room;
        this.attach(room);
        try {
          const pairs = await this.request<JoinedPlayerPair[]>('request_player_pairs', 'player_pair_snapshot', undefined, syncSignal);
          if (expired()) break;
          syncSignal.throwIfAborted();
          if (!Array.isArray(pairs)) throw new Error('Spielerpaare sind nicht verfügbar.');
          this.receivePairs(pairs);
          const waste = this.wasteListeners.size
            ? await this.requestWaste('request_mount_waste', 'mount_waste_snapshot', undefined, syncSignal)
            : undefined;
          if (expired()) break;
          syncSignal.throwIfAborted();
          if (waste) for (const listener of this.wasteListeners) listener(waste);
        } catch (error) {
          if (!retryToken || expired()) throw error;
          token = retryToken;
          continue;
        } finally {
          this.recoveryRoom = undefined;
        }
        adopted = undefined;
        this.publishConnection('connected');
        return;
      }
    } catch (error) {
      if (!signal.aborted) console.error('Die Wiederverbindung konnte nicht abgeschlossen werden.', error);
    } finally {
      clearTimeout(timeout);
      if (adopted) close(adopted);
      this.recovery = undefined;
      this.recoveryRoom = undefined;
    }
    this.publishConnection('disconnected');
  }

  private async requestWaste(name: string, response: string, payload?: unknown, signal = this.signal): Promise<MountWasteResult> {
    const snapshot = await this.request<MountWasteResult & { error?: string }>(name, response, payload, signal);
    if (!Array.isArray(snapshot?.objects)) throw new Error(snapshot?.error ?? 'Weltobjekte sind nicht verfügbar.');
    return snapshot;
  }

  private request<T>(name: string, response: string, payload?: unknown, signal = this.signal): Promise<T> {
    return new Promise((resolve, reject) => {
      signal.throwIfAborted();
      const room = this.room;
      const cleanup = () => {
        clearTimeout(timeout);
        unbind();
        room.onLeave.remove(onClose);
        signal.removeEventListener('abort', onAbort);
      };
      const onAbort = () => {
        try { cleanup(); reject(abortError()); } catch (error) { reject(error); }
      };
      const onClose = () => {
        try { cleanup(); reject(new Error('Die Verbindung zur Session wurde unterbrochen.')); }
        catch (error) { reject(error); }
      };
      const unbind = room.onMessage<T>(response, value => {
        try { cleanup(); resolve(value); } catch (error) { reject(error); }
      }) as () => void;
      const timeout = setTimeout(onClose, 7500);
      room.onLeave(onClose);
      signal.addEventListener('abort', onAbort, { once: true });
      try { room.send(name, payload); } catch (error) { cleanup(); reject(error); }
    });
  }
}
