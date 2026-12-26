import { findPlayerModel, resolvePlayerPair, type PlayerModelKind, type PlayerPairSelection } from '@rdo-rpg/shared';

const key = (scope: string, kind: PlayerModelKind) => `rdo-rpg:model-preview:${scope}:${kind}`;
const temporaryChoices = new Map<string, string>();

export function readPlayerModelSelection(
  storage: Pick<Storage, 'getItem'> | undefined, scope: string, profileCharacter?: string,
): PlayerPairSelection {
  const read = (name: string) => {
    if (temporaryChoices.has(name)) return temporaryChoices.get(name);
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
): boolean {
  const name = key(scope, model.kind);
  if (storage) {
    try {
      storage.setItem(name, model.id);
      temporaryChoices.delete(name);
      return true;
    } catch { /* Keep this selection for the current page. */ }
  }
  temporaryChoices.set(name, model.id);
  return false;
}
