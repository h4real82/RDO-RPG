import { Vector3, type Group } from 'three';
import type { Position } from '../buildings/BuildingTypes';
import { updatePatrolProgress, type PatrolProgress } from '../simulation/SceneMotion';
import { WalkingPedestrian } from './WalkingPedestrian';

// Authored routes in the front aisle, in Smithfield's ground-floor local coordinates.
const PATRONS = [
  { name: 'Clara', start: { x: -1.8, z: 7.6 }, end: { x: -1.8, z: 4.7 }, pause: 7, dress: '#615a76',
    line: 'Nach der Arbeit ist es hier ein guter Platz für einen ruhigen Abend.' },
  { name: 'Martha', start: { x: 2.8, z: 7.5 }, end: { x: 2.8, z: 5.2 }, pause: 10, dress: '#6b5b43',
    line: 'Wenn du eine Runde spielen willst, frag drinnen nach einem freien Tisch.' },
  { name: 'Eliza', start: { x: 4.1, z: 5.6 }, end: { x: 4.1, z: 8.1 }, pause: 14, dress: '#75474d',
    line: 'Am Tresen hört man meistens zuerst, was in Valentine los ist.' },
] as const;

export class SaloonPatrons {
  private readonly patrons = PATRONS.map(definition => ({
    ...definition,
    model: new WalkingPedestrian({ palette: { dress: definition.dress } }),
    progress: { segment: 0, distance: 0, idleSeconds: 0 } as PatrolProgress,
    route: [definition.start, definition.end],
  }));
  private readonly from = new Vector3();
  private readonly to = new Vector3();

  constructor(private readonly room: Group, private readonly floorY: number) {
    for (const patron of this.patrons) {
      const { root } = patron.model;
      root.name = `saloon-patron-${patron.name.toLowerCase()}`;
      root.position.set(patron.start.x, floorY, patron.start.z);
      root.visible = false;
      room.add(root);
    }
  }

  update(count: number, delta: number, blocked: (from: Vector3, to: Vector3) => boolean): void {
    if (!this.room.visible) return;
    for (const [index, patron] of this.patrons.entries()) {
      const { root } = patron.model;
      root.visible = index < count;
      if (!root.visible || delta <= 0) continue;

      const progress = { ...patron.progress };
      const next = updatePatrolProgress(patron.route, progress, delta * .95, patron.pause, delta);
      root.getWorldPosition(this.from);
      this.room.localToWorld(this.to.set(next.x, this.floorY, next.z));
      const changed = next.x !== root.position.x || next.z !== root.position.z;
      const moving = changed && !blocked(this.from, this.to);
      if (moving || !changed) {
        patron.progress = progress;
        root.position.set(next.x, this.floorY, next.z);
        if (next.heading !== undefined) root.rotation.y = next.heading;
      }
      patron.model.setPose(moving ? 'walk' : 'stand');
      patron.model.update(delta);
    }
  }

  nearby(position: Position, blocked: (from: Position, to: Position) => boolean) {
    if (!this.room.visible) return;
    let nearest: { actor: Group; name: string; line: string } | undefined;
    let radius = 2;
    for (const { model, name, line } of this.patrons) {
      if (!model.root.visible) continue;
      model.root.getWorldPosition(this.to);
      if (Math.abs(this.to.y - position.y) > .75) continue;
      const distance = Math.hypot(this.to.x - position.x, this.to.z - position.z);
      if (distance > radius || blocked(position, this.to)) continue;
      radius = distance;
      nearest = { actor: model.root, name, line };
    }
    return nearest;
  }

  dispose(): void {
    for (const patron of this.patrons) patron.model.dispose();
  }
}
