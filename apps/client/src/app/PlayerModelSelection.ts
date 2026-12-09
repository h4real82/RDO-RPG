import { findPlayerModel, resolvePlayerPair, type PlayerModelKind, type PlayerPairSelection } from '@rdo-rpg/shared';

const key = (scope: string, kind: PlayerModelKind) => `rdo-rpg:model-preview:${scope}:${kind}`;

export function readPlayerModelSelection(
  storage: Pick<Storage, 'getItem'> | undefined, scope: string, profileCharacter?: string,
): PlayerPairSelection {
  const read = (name: string) => {
    try { return storage?.getItem(name); } catch { return undefined; }
  };
  const characterId = findPlayerModel('characters', read(key(scope, 'characters')))?.id
    ?? findPlayerModel('characters', profileCharacter)?.id;
  const horseId = findPlayerModel('horses', read(key(scope, 'horses')))?.id
    ?? (scope === 'guest' ? findPlayerModel('horses', read('rdo-rpg:horse-id'))?.id : undefined);
  const { character, mount } = resolvePlayerPair({ characterId, horseId });
  return { characterId: character.id, horseId: mount.id };
}

export function storePlayerModelSelection(
  storage: Pick<Storage, 'setItem'> | undefined, scope: string, model: { kind: PlayerModelKind; id: string },
): void {
  try { storage?.setItem(key(scope, model.kind), model.id); } catch { /* Storage can be unavailable. */ }
}
