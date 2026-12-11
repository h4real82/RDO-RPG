import { randomUUID } from 'node:crypto';
import { tacticalAnchorId, type TacticalEvent, type TacticalOfferRef, type TacticalPatch } from '@rdo-rpg/shared';

export interface TacticalRoundSource {
  start(durationMs: number): void;
  finish(status?: 'available' | 'unavailable'): void;
  dispose(): void;
}

interface Binding {
  offer: TacticalOfferRef;
  round?: TacticalEvent;
}

export class TacticalActivityProjection {
  private readonly bindings = new Map<string, Binding>();
  private closed = false;

  constructor(private readonly publish: (patch: TacticalPatch) => void, private readonly now = Date.now) {}

  bind(offer: TacticalOfferRef): TacticalRoundSource | undefined {
    if (this.closed || offer.id !== tacticalAnchorId(offer.anchorRef) || this.bindings.has(offer.id)) return;
    const binding: Binding = { offer };
    this.bindings.set(offer.id, binding);
    this.status(offer, 'available');
    const bound = () => this.bindings.get(offer.id) === binding;
    return {
      start: durationMs => {
        if (!bound() || binding.round || !Number.isSafeInteger(durationMs) || durationMs <= 0) return;
        const startsAtMs = this.now(), expiresAtMs = startsAtMs + durationMs;
        binding.round = { kind: 'event', id: `round:${randomUUID()}`, eventKind: 'minigame-round',
          anchorRef: offer.anchorRef, startsAtMs, expiresAtMs, visibility: 'room' };
        this.publish({ op: 'upsert', entry: { ...offer, kind: 'activity', status: 'inProgress', updatedAtMs: startsAtMs, expiresAtMs } });
        this.publish({ op: 'upsert', entry: binding.round });
      },
      finish: (status = 'available') => { if (bound()) this.finish(binding, status); },
      dispose: () => { if (bound()) this.remove(binding); },
    };
  }

  expire(): void {
    const now = this.now();
    for (const binding of this.bindings.values()) {
      if (binding.round && binding.round.expiresAtMs <= now) this.finish(binding, 'available');
    }
  }

  dispose(): void {
    this.closed = true;
    for (const binding of this.bindings.values()) this.remove(binding);
  }

  private status(offer: TacticalOfferRef, status: 'available' | 'unavailable'): void {
    this.publish({ op: 'upsert', entry: { ...offer, kind: 'activity', status, updatedAtMs: this.now() } });
  }

  private finish(binding: Binding, status: 'available' | 'unavailable'): void {
    if (!binding.round) return;
    this.publish({ op: 'remove', id: binding.round.id });
    binding.round = undefined;
    this.status(binding.offer, status);
  }

  private remove(binding: Binding): void {
    this.bindings.delete(binding.offer.id);
    if (binding.round) this.publish({ op: 'remove', id: binding.round.id });
    this.publish({ op: 'remove', id: binding.offer.id });
  }
}
