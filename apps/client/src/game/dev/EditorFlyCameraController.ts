import { Euler, MathUtils, Vector3 } from 'three';

export interface EditorFlyCameraInput {
  key: string;
  shiftKey: boolean;
  editableTarget: boolean;
}

export interface EditorFlyCameraMotion {
  position: Vector3;
  yaw: number;
  pitch: number;
}

export class EditorFlyCameraController {
  readonly position = new Vector3(0, 12, 24);
  yaw = 0;
  pitch = -0.35;
  private readonly pressed = new Set<string>();
  private rightDragging = false;

  get isRightDragging(): boolean { return this.rightDragging; }

  keyDown(key: string, editableTarget: boolean): void {
    const normalized = key.toLowerCase();
    if (!editableTarget && ['w', 'a', 's', 'd', 'q', 'e'].includes(normalized)) this.pressed.add(normalized);
  }

  keyUp(key: string): void { this.pressed.delete(key.toLowerCase()); }
  setRightDragging(active: boolean): void { this.rightDragging = active; }
  rotate(deltaX: number, deltaY: number, sensitivity = 0.003): void {
    this.yaw -= deltaX * sensitivity;
    this.pitch = MathUtils.clamp(this.pitch - deltaY * sensitivity, -Math.PI / 2 + 0.01, Math.PI / 2 - 0.01);
  }
  clearInput(): void { this.pressed.clear(); this.rightDragging = false; }

  update(deltaSeconds: number, speed = 12): EditorFlyCameraMotion {
    const delta = MathUtils.clamp(deltaSeconds, 0, 0.05);
    const forward = new Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const direction = new Vector3();
    if (this.pressed.has('w')) direction.add(forward);
    if (this.pressed.has('s')) direction.sub(forward);
    if (this.pressed.has('d')) direction.add(right);
    if (this.pressed.has('a')) direction.sub(right);
    if (direction.lengthSq() > 0) this.position.addScaledVector(direction.normalize(), speed * delta);
    if (this.pressed.has('e')) this.position.y += speed * delta;
    if (this.pressed.has('q')) this.position.y -= speed * delta;
    return { position: this.position, yaw: this.yaw, pitch: this.pitch };
  }

  applyRotation(rotation: Euler): void { rotation.set(this.pitch, this.yaw, 0, 'YXZ'); }
}
