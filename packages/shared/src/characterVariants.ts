export interface CharacterVariant {
  readonly baseModelId: string;
  readonly variantId: string;
  readonly baseUrl: string;
  readonly url: string;
  readonly thumbnailUrl: string;
  readonly sha256: string;
  readonly kind: 'player' | 'npc';
}

export interface CharacterVariantOccupancy {
  entityId: string;
  kind: CharacterVariant['kind'];
  variant: CharacterVariant;
}

export const CHARACTER_VARIANT_BASE = '/runtime/valentine/character-variants/';

export function isCharacterVariantUrl(value: unknown): value is string {
  return typeof value === 'string' && /^\/runtime\/valentine\/character-variants\/[a-z0-9-]+\/[a-z0-9-]+_var_\d{2,}\.glb$/.test(value);
}

/** One registry belongs to one loaded map instance. Allocation and release are synchronous. */
export class CharacterVariantRegistry {
  private readonly active = new Map<string, CharacterVariant>();
  private readonly choices: CharacterVariant[];

  constructor(variants: readonly CharacterVariant[]) {
    this.choices = [];
    this.addVariants(variants);
  }

  addVariants(variants: readonly CharacterVariant[]): void {
    const known = new Set(this.choices.map(item => item.url));
    this.choices.push(...variants.filter(item => isCharacterVariantUrl(item.url) && !known.has(item.url)));
    this.choices.sort((a, b) => a.baseModelId.localeCompare(b.baseModelId) || a.variantId.localeCompare(b.variantId));
  }

  supports(baseUrl: string, kind: CharacterVariant['kind']): boolean {
    return this.choices.some(item => item.baseUrl === baseUrl && item.kind === kind);
  }

  reserve(entityId: string, baseUrl: string, kind: CharacterVariant['kind'], allowFallback = kind === 'player'): CharacterVariant | undefined {
    const current = this.active.get(entityId);
    if (current?.baseUrl === baseUrl && current.kind === kind) return current;
    const occupied = [...this.active.entries()].filter(([id]) => id !== entityId).map(([, variant]) => variant);
    const free = (candidate: CharacterVariant) => candidate.kind === kind && !occupied.some(variant =>
      variant.sha256 === candidate.sha256 ||
      (variant.baseModelId === candidate.baseModelId && variant.variantId === candidate.variantId));
    const selected = this.choices.find(candidate => candidate.baseUrl === baseUrl && free(candidate))
      ?? (allowFallback ? this.choices.find(free) : undefined);
    if (selected) this.active.set(entityId, selected);
    return selected;
  }

  release(entityId: string): void {
    this.active.delete(entityId);
  }

  snapshot(): CharacterVariantOccupancy[] {
    return [...this.active].map(([entityId, variant]) => ({ entityId, kind: variant.kind, variant }));
  }
}
