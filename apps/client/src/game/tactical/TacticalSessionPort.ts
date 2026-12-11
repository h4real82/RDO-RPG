import { TACTICAL_DELTA, TACTICAL_MAP_ID, TACTICAL_REQUEST, TACTICAL_SNAPSHOT } from '@rdo-rpg/shared';
import type { TacticalDelta, TacticalSnapshot } from '@rdo-rpg/shared';
import type { PlayerPairConnection } from '../sessions/PlayerPairConnection';
import { TacticalSessionStore, type TacticalSessionView } from './TacticalSessionStore';

export interface TacticalSessionPort {
  read(): TacticalSessionView;
  geometryKey(): Promise<string>;
}

interface TacticalSessionOptions {
  store: TacticalSessionStore;
  profileRevisionId: string;
  geometryKey: () => Promise<string>;
  connection?: Pick<PlayerPairConnection, 'observeAdmittedRoom'>;
  signal?: AbortSignal;
}

let nextLocalSession = 0;

export function bindTacticalSession({ store, profileRevisionId, geometryKey, connection, signal }: TacticalSessionOptions) {
  let removeHandlers: (() => void) | undefined;
  const scope = (roomId: string) => ({ mapId: TACTICAL_MAP_ID, roomId, profileRevisionId });
  const stop = connection?.observeAdmittedRoom((room, reconnecting) => {
    removeHandlers?.();
    removeHandlers = undefined;
    if (!room || signal?.aborted) {
      if (reconnecting && !signal?.aborted) store.suspend();
      else store.leave();
      return;
    }

    const request = () => {
      try { room.send(TACTICAL_REQUEST); }
      catch (error) { console.error('Der Karten-Snapshot konnte nicht angefordert werden.', error); }
    };
    const generation = store.begin(scope(room.id), request);
    const offSnapshot = room.onMessage<TacticalSnapshot>(TACTICAL_SNAPSHOT, message => {
      try { if (!signal?.aborted && message) store.snapshot(generation, message); }
      catch (error) { console.error('Der Karten-Snapshot konnte nicht angewendet werden.', error); }
    });
    const offDelta = room.onMessage<TacticalDelta>(TACTICAL_DELTA, message => {
      try { if (!signal?.aborted && message) store.delta(generation, message); }
      catch (error) { console.error('Das Karten-Update konnte nicht angewendet werden.', error); }
    });
    removeHandlers = () => { offSnapshot(); offDelta(); };
    request();
  });
  const dispose = () => {
    signal?.removeEventListener('abort', dispose);
    stop?.();
    removeHandlers?.();
    removeHandlers = undefined;
    store.leave();
  };
  signal?.addEventListener('abort', dispose, { once: true });
  if (signal?.aborted) dispose();
  else if (!connection) store.begin(scope('local:' + ++nextLocalSession), undefined);

  const port: TacticalSessionPort = { read: () => store.read(), geometryKey };
  return { port, dispose };
}
