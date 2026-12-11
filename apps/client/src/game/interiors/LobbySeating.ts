import { toWorld } from '../buildings/RoomTransform';
import type { Position, RoomLayout } from '../buildings/BuildingTypes';
import type { BedSeatPose } from '../player/CowboyAvatar';

type SeatOffset = { x: number; y: number; z: number; yaw?: number };

export class LobbySeating {
  private seat?: { pose: BedSeatPose; approach: Position; arriving: boolean };
  private leaving = false;

  get active(): boolean { return Boolean(this.seat); }
  get pose(): BedSeatPose | undefined { return this.seat?.pose; }

  start(layout: RoomLayout, id: string, stand: Position, offset?: SeatOffset): boolean {
    const fixture = layout.fixtures?.find(item => item.id === id);
    if (!fixture || this.seat) return false;
    const angle = fixture.yaw ?? 0;
    const side = offset?.x ?? (id === 'lobby-sofa' ? -fixture.size.x * .22 : 0);
    const depth = offset?.z ?? 0;
    const pose = toWorld(layout, {
      x: fixture.position.x + side * Math.cos(angle) + depth * Math.sin(angle),
      y: layout.floorY + (offset?.y ?? (id === 'lobby-sofa' ? .15 : .09)),
      z: fixture.position.z - side * Math.sin(angle) + depth * Math.cos(angle),
    });
    this.seat = {
      approach: toWorld(layout, stand),
      arriving: true,
      pose: { position: pose, yaw: (offset?.yaw ?? angle) + (layout.yaw ?? 0), weight: 0, recline: 0 },
    };
    this.leaving = false;
    return true;
  }

  stand(): void {
    if (!this.seat?.pose.weight) this.clear();
    else this.leaving = true;
  }

  clear(): void {
    this.seat = undefined;
    this.leaving = false;
  }

  tick(player: Position, delta: number, movingToSeat: boolean, inLobby: boolean): void {
    const seat = this.seat;
    if (!seat) return;
    if (!inLobby || Math.abs(player.y - seat.approach.y) > .35) {
      this.clear();
      return;
    }
    const distance = Math.hypot(player.x - seat.approach.x, player.z - seat.approach.z);
    if (seat.arriving) {
      if (distance < .25) seat.arriving = false;
      else if (!movingToSeat) this.clear();
      return;
    }
    if (distance > .5) {
      this.clear();
      return;
    }
    const target = this.leaving ? 0 : 1;
    seat.pose.weight += (target - seat.pose.weight) * (1 - Math.exp(-7 * delta));
    if (this.leaving && seat.pose.weight < .012) this.clear();
  }
}
