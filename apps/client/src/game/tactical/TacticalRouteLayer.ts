import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, RingGeometry,
} from 'three';
import type { Position } from '../buildings/BuildingTypes';
import type { RouteView } from './RouteState';

export class TacticalRouteLayer {
  readonly group = new Group();
  private readonly material = new MeshBasicMaterial({ color: 0x72ffe2, side: DoubleSide, depthWrite: false });
  private readonly line = new Mesh(new BufferGeometry(), this.material);
  private readonly waypoint = new Mesh(new RingGeometry(2.2, 3.8, 4).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: 0xe9fff7, side: DoubleSide, depthWrite: false }));
  private readonly goal = new Mesh(new RingGeometry(2.6, 3.5, 24).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: 0xffd989, side: DoubleSide, depthWrite: false }));
  private legs?: RouteView['legs'];

  constructor() {
    this.group.add(this.line, this.goal, this.waypoint);
    this.group.visible = false;
    this.group.renderOrder = 2;
  }

  update(route: RouteView): void {
    this.group.visible = route.status === 'active';
    if (!this.group.visible || this.legs === route.legs) return;
    this.legs = route.legs;
    const vertices: number[] = [];
    const distances: number[] = [];
    let distance = 0;
    for (const leg of route.legs) {
      for (let i = 1; i < leg.length; i++) {
        const a = leg[i - 1], b = leg[i];
        const span = Math.hypot(b.x - a.x, b.z - a.z);
        if (span < 1e-5) continue;
        const x = (a.z - b.z) * .85 / span, z = (b.x - a.x) * .85 / span;
        const vertex = (p: Position, side: number) => [p.x + side * x, p.y + .68, p.z + side * z];
        vertices.push(...vertex(a, -1), ...vertex(b, -1), ...vertex(a, 1),
          ...vertex(a, 1), ...vertex(b, -1), ...vertex(b, 1));
        const end = distance + Math.hypot(span, b.y - a.y);
        distances.push(distance, end, distance, distance, end, end);
        // Show direction with wider arrowheads at intervals along the strip.
        if (Math.floor(end / 11) > Math.floor(distance / 11)) {
          const back = { x: b.x - (b.x - a.x) * 2 / span, z: b.z - (b.z - a.z) * 2 / span, y: b.y };
          vertices.push(...vertex(back, -2.35), ...vertex(b, 0), ...vertex(back, 2.35));
          distances.push(distance, end, distance);
        }
        distance = end;
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('routeDistance', new Float32BufferAttribute(distances, 1));
    this.line.geometry.dispose();
    this.line.geometry = geometry;
    const goal = route.legs.at(-1)?.at(-1);
    if (goal) this.goal.position.set(goal.x, goal.y + .85, goal.z);
    const next = route.waypoint;
    if (next) this.waypoint.position.set(next.x, next.y + .9, next.z);
  }
}
