import { resolvePlayerPair, type PlayerPairSelection } from '@rdo-rpg/shared';

let active: PlayerPairSelection | undefined;

export function activePlayerModels() {
  return resolvePlayerPair(active ?? {});
}

export function bindActivePlayerModels(selection: PlayerPairSelection): () => void {
  const current = { ...selection };
  active = current;
  return () => { if (active === current) active = undefined; };
}
