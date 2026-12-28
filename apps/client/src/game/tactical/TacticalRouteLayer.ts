import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  ShaderMaterial,
} from 'three';
import type { Position } from '../buildings/BuildingTypes';
import type { RouteView } from './RouteState';
import { routeFragment, routeVertex } from './shaders/TacticalShaders';

export class TacticalRouteLayer {
  readonly group = new Group();
  private readonly flowOffset = { value: 0 };
  private readonly material = new ShaderMaterial({
    vertexShader: routeVertex,
    fragmentShader: routeFragment,
    uniforms: {
      color: { value: new Color(0x52ffe6) },
      flowOffset: this.flowOffset,
    },
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
  });
  private readonly line = new Mesh(new BufferGeometry(), this.material);
  private readonly waypoint = new Mesh(
    new RingGeometry(2.2, 3.8, 4).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: 0xe9fff7, side: DoubleSide, depthWrite: false }),
  );
  private readonly goal = new Mesh(
    new RingGeometry(2.8, 4.1, 28).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: 0xffd073, side: DoubleSide, depthWrite: false }),
  );
  private readonly goalBeacon = new Mesh(
    new CylinderGeometry(0.45, 1.35, 34, 10, 1, true).translate(0, 17, 0),
    new MeshBasicMaterial({ color: 0xffd073, transparent: true, opacity: 0.28, side: DoubleSide, depthWrite: false }),
  );
  private legs?: RouteView['legs'];

  constructor() {
    this.group.add(this.line, this.goal, this.goalBeacon, this.waypoint);
    this.group.visible = false;
    this.group.renderOrder = 3;
  }

  animate(nowMs: number, reducedMotion: boolean): void {
    if (!this.group.visible) return;
    if (reducedMotion) {
      this.flowOffset.value = 0;
      this.goal.scale.setScalar(1);
      this.goalBeacon.visible = true;
      return;
    }
    this.flowOffset.value = (nowMs * 0.006) % (Math.PI * 2);
    const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.004);
    this.goal.scale.setScalar(0.95 + pulse * 0.25);
    this.goalBeacon.visible = true;
    (this.goalBeacon.material as MeshBasicMaterial).opacity = 0.18 + pulse * 0.16;
  }

  update(route: RouteView): void {
    this.group.visible = route.status === 'active';
    if (!this.group.visible) return;
    const next = route.waypoint;
    if (next) this.waypoint.position.set(next.x, next.y + 0.9, next.z);
    if (this.legs === route.legs) return;
    this.legs = route.legs;
    const vertices: number[] = [];
    const distances: number[] = [];
    let distance = 0;
    for (const leg of route.legs) {
      for (let i = 1; i < leg.length; i++) {
        const a = leg[i - 1], b = leg[i];
        const span = Math.hypot(b.x - a.x, b.z - a.z);
        if (span < 1e-5) continue;
        const x = (a.z - b.z) * 0.95 / span, z = (b.x - a.x) * 0.95 / span;
        const vertex = (p: Position, side: number) => [p.x + side * x, p.y + 0.72, p.z + side * z];
        vertices.push(...vertex(a, -1), ...vertex(b, -1), ...vertex(a, 1),
          ...vertex(a, 1), ...vertex(b, -1), ...vertex(b, 1));
        const end = distance + Math.hypot(span, b.y - a.y);
        distances.push(distance, end, distance, distance, end, end);
        if (Math.floor(end / 11) > Math.floor(distance / 11)) {
          const back = { x: b.x - (b.x - a.x) * 2 / span, z: b.z - (b.z - a.z) * 2 / span, y: b.y };
          vertices.push(...vertex(back, -2.5), ...vertex(b, 0), ...vertex(back, 2.5));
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
    if (goal) {
      this.goal.position.set(goal.x, goal.y + 0.9, goal.z);
      this.goalBeacon.position.set(goal.x, goal.y + 0.9, goal.z);
    }
  }
}
