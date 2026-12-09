import { CanvasTexture, MathUtils, Sprite, SpriteMaterial, Vector3, type Group, type Object3D } from 'three';
import { disposeObjectResources } from '../world/ResourceDisposer';

export const SMOKING_PROPS_ASSET = '/runtime/player-models/props/smoking.glb';
const up = new Vector3(0, 1, 0);

export class SmokingProps {
  private readonly cigarette: Object3D;
  private readonly match: Object3D;
  private readonly tip: Object3D;
  private readonly flame: Object3D;
  private readonly smoke: Sprite[];
  private readonly texture?: CanvasTexture;
  private readonly position = new Vector3();
  private readonly direction = new Vector3();

  constructor(readonly root: Group) {
    const required = (name: string) => {
      const node = root.getObjectByName(name);
      if (!node) throw new Error(`Rauchrequisit ${name} fehlt.`);
      return node;
    };
    this.cigarette = required('cigarette');
    this.match = required('match');
    this.tip = required('ember');
    this.flame = required('flame');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const context = canvas.getContext('2d');
    if (context) {
      const gradient = context.createRadialGradient(16, 16, 1, 16, 16, 15);
      gradient.addColorStop(0, 'rgba(228,222,206,.8)');
      gradient.addColorStop(.5, 'rgba(228,222,206,.3)');
      gradient.addColorStop(1, 'rgba(228,222,206,0)');
      context.fillStyle = gradient;
      context.fillRect(0, 0, 32, 32);
      this.texture = new CanvasTexture(canvas);
    }
    this.smoke = Array.from({ length: 5 }, () => {
      const sprite = new Sprite(new SpriteMaterial({ map: this.texture, transparent: true, depthWrite: false }));
      root.add(sprite);
      return sprite;
    });
    this.hide();
  }

  update(progress: number | undefined, cigarette: Vector3, match: Vector3, facing: number): void {
    if (progress === undefined || progress < .08 || progress > .94) {
      this.hide();
      return;
    }
    this.root.visible = true;
    this.cigarette.position.copy(cigarette);
    this.direction.set(Math.sin(facing), .1, Math.cos(facing)).normalize();
    this.cigarette.quaternion.setFromUnitVectors(up, this.direction);
    this.tip.visible = progress >= .34;
    this.match.visible = progress >= .19 && progress < .39;
    this.flame.visible = progress >= .27 && progress < .36;
    this.match.position.copy(match);
    this.direction.set(Math.sin(facing) * -.32, 1, Math.cos(facing) * -.32).normalize();
    this.match.quaternion.setFromUnitVectors(up, this.direction);
    this.tip.getWorldPosition(this.position);
    for (const [index, sprite] of this.smoke.entries()) {
      sprite.visible = Boolean(this.texture && this.tip.visible && progress < .88);
      if (!sprite.visible) continue;
      const age = ((progress - .34) * 6.8 + index / this.smoke.length) % 1;
      const size = MathUtils.lerp(.035, .22, age);
      sprite.position.copy(this.position);
      sprite.position.x += age * .14;
      sprite.position.y += age * .48;
      sprite.position.z += Math.sin(age * 3 + index) * age * .06;
      sprite.scale.set(size, size, 1);
      sprite.material.opacity = Math.sin(age * Math.PI) * .38;
    }
  }

  hide(): void { this.root.visible = false; }

  dispose(): void {
    this.root.removeFromParent();
    disposeObjectResources(this.root);
  }
}
