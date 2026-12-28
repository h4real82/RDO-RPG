import type { Position } from '../buildings/BuildingTypes';
import { legLength, metres, type RouteFailure, type RouteLeg, type RoutePlan } from './RoutePlanner';

export type RouteTarget =
  | { kind: 'building'; referenceId: string; label: string }
  | { kind: 'terrain'; point: Position; label: string }
  | { kind: 'unavailable'; label: string };
export interface RouteScope {
  room: string;
  generation: number;
  profile: string;
  geometry: string;
  ready: boolean;
  /** Increments when world chunk streaming completes/unloads so 'missing' routes replan cleanly. */
  streamingRevision?: number;
}
export interface RouteView {
  target?: RouteTarget;
  waypoint?: Position;
  remaining?: number;
  status: 'idle' | 'waiting' | 'active' | 'arrived' | RouteFailure;
  legs: readonly RouteLeg[];
}

const REPLAN_MS = 1200;
const ARRIVAL = .7;
const OFF_ROUTE = 2;

function progressOnLeg(position: Position, leg: RouteLeg) {
  let nearest = Infinity, along = 0, length = 0;
  for (let i = 1; i < leg.length; i++) {
    const a = leg[i - 1], b = leg[i];
    const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z;
    const span = Math.hypot(x, y, z);
    if (!span) continue;
    const fraction = Math.max(0, Math.min(1, ((position.x - a.x) * x + (position.y - a.y) * y + (position.z - a.z) * z) / (span * span)));
    const distance = metres(position, { x: a.x + x * fraction, y: a.y + y * fraction, z: a.z + z * fraction });
    if (distance < nearest) {
      nearest = distance;
      along = length + span * fraction;
    }
    length += span;
  }
  return { nearest, along, length };
}

export class RouteState {
  private scope?: RouteScope;
  private planAfter = 0;
  private retries = 0;
  private value: RouteView = { status: 'idle', legs: [] };
  private lengths: number[] = [];
  private startIndex = 0;
  private validationIndex = 0;
  private validateAfter = 0;

  constructor(private readonly plan: (position: Position, target: RouteTarget) => RoutePlan) {}

  read(): RouteView { return this.value; }

  clear(): void { this.value = { status: 'idle', legs: [] }; }

  select(target: RouteTarget, position: Position, now: number): void {
    this.value = { target, status: 'waiting', legs: [] };
    this.retries = 0;
    this.planAfter = now;
    if (this.scope?.ready) this.replan(position, now);
  }

  update(scope: RouteScope | undefined, position: Position, now: number,
    recheck?: (leg: RouteLeg) => boolean): void {
    const previous = this.scope;
    this.scope = scope;
    if (!scope || (previous && scope.room !== previous.room)) { this.clear(); return; }
    const target = this.value.target;
    if (!target) return;
    if (!scope.ready) {
      this.value = { target, status: 'waiting', legs: [] };
      return;
    }
    if (!previous?.ready || scope.generation !== previous.generation
      || scope.profile !== previous.profile || scope.geometry !== previous.geometry) {
      this.retries = 0;
      this.replan(position, now);
    } else if (this.value.status === 'missing'
      && scope.streamingRevision !== undefined
      && scope.streamingRevision !== previous?.streamingRevision) {
      this.retries = 0;
      this.replan(position, now);
    } else if (['missing', 'waiting'].includes(this.value.status) && this.retries < 3 && now >= this.planAfter) {
      this.retries++;
      this.replan(position, now);
    }

    if (this.value.status !== 'active') return;
    let legs = this.value.legs;
    while (legs.length && metres(position, legs[0].at(-1)!) <= (legs.length === 1 ? ARRIVAL : 1)) {
      legs = legs.slice(1);
      this.startIndex++;
      this.retries = 0;
    }
    if (!legs.length) {
      this.value = { target, status: 'arrived', remaining: 0, legs };
      return;
    }
    const progress = progressOnLeg(position, legs[0]);
    const waypoint = legs[0].at(-1)!;
    let invalid = progress.nearest > OFF_ROUTE;
    if (!invalid && recheck && now >= this.validateAfter) {
      this.validationIndex = (this.validationIndex + 1) % legs.length;
      invalid = !recheck(legs[this.validationIndex]);
      this.validateAfter = now + 100;
    }
    if (invalid) {
      this.value = { target, status: 'waiting', legs: [] };
      if (this.retries < 3 && now >= this.planAfter) {
        this.retries++;
        this.replan(position, now);
      } else if (this.retries >= 3) {
        this.value = { target, status: 'unreachable', legs: [] };
      }
      return;
    }
    const remaining = this.lengths[this.startIndex] - progress.along;
    this.value = { target, status: 'active', waypoint, remaining, legs };
  }

  private replan(position: Position, now: number): void {
    const target = this.value.target;
    if (!target) return;
    this.planAfter = now + REPLAN_MS;
    const plan = this.plan(position, target);
    if ('reason' in plan) {
      this.value = { target, status: plan.reason, legs: [] };
      return;
    }
    const legs = plan.legs.filter(leg => legLength(leg) > .001);
    this.startIndex = 0;
    this.validationIndex = -1;
    this.validateAfter = now + 100;
    this.lengths = [];
    let total = 0;
    for (let i = legs.length - 1; i >= 0; i--) {
      total += legLength(legs[i]);
      this.lengths[i] = total;
    }
    this.value = legs.length
      ? { target, status: 'active', legs, waypoint: legs[0].at(-1), remaining: total }
      : { target, status: 'arrived', legs, remaining: 0 };
  }
}

export function routeLabel(route: RouteView): string {
  const name = route.target?.label ?? 'Ziel';
  switch (route.status) {
    case 'idle': return '';
    case 'waiting': return name + ' · Route wird geprüft';
    case 'foot': return name + ' · Für die Fußroute bitte absteigen';
    case 'floor': return name + ' · Kein geprüfter Fußweg von diesem Stockwerk';
    case 'missing': return name + ' · Wegdaten noch nicht verfügbar';
    case 'incompatible': return name + ' · Keine kompatiblen Wegdaten für diese Sitzung';
    case 'unreachable': return name + ' · Zu Fuß nicht erreichbar';
    case 'arrived': return name + ' · Angekommen';
    case 'active': return name + ' · ' + Math.round(route.remaining ?? 0) + ' m · Wegpunkt '
      + (route.waypoint ? [route.waypoint.x, route.waypoint.z].map(value => value.toFixed(1)).join(' / ') : '–');
  }
}
