import {
  ACESFilmicToneMapping, Box3, BoxGeometry, Color, CylinderGeometry, DirectionalLight, Group,
  HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, PointLight, RepeatWrapping,
  Scene, SRGBColorSpace, TextureLoader, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { activePlayerModels } from '../../game/player/ActivePlayerModels';
import { applyPlayerClothingColor } from '../../game/player/PlayerClothingColor';
import { disposeObjectResources } from '../../game/world/ResourceDisposer';
import { sceneAssetUrl } from '../../game/world/SceneSource';
import { DuelActor } from './DuelActor';
import { BARTENDER_ASSET, prepareBartenderSkin } from '../../game/interiors/BartenderSkin';
import type { DrinkType, DrunkardState } from './WettsaufenRules';

type Outcome = 'perfect' | 'good' | 'miss';
const props: Record<DrinkType, { file: string; height: number; radius: number }> = {
  beer: { file: 'bottle_luebzer.glb', height: .23, radius: .032 },
  whiskey: { file: 'glass_whiskey_tumbler.glb', height: .116, radius: .050 },
  moonshine: { file: 'glass_shot_kurze.glb', height: .086, radius: .034 },
  mezcal: { file: 'glass_shot_kurze.glb', height: .086, radius: .034 },
};
const shelfStock = [
  [
    ['wikueler', -1.44, .23], ['luebzer', -1.28, .25], ['heineken', -1.09, .22],
    ['jim_beam', -.70, .23], ['jaegermeister', -.52, .18],
    ['mezcal', -.07, .24], ['schnaps', .04, .23], ['paulaner', .31, .24],
    ['jack_daniels', .80, .21], ['absinth', 1.00, .24], ['luebzer', 1.24, .21], ['wikueler', 1.40, .24],
  ],
  [
    ['absinth', -1.37, .22], ['schnaps', -1.22, .20], ['jim_beam', -.91, .19],
    ['paulaner', -.59, .23], ['luebzer', -.48, .20], ['heineken', -.17, .22],
    ['jack_daniels', .23, .20], ['jaegermeister', .40, .18], ['mezcal', .71, .19],
    ['wikueler', 1.10, .24], ['paulaner', 1.24, .23], ['schnaps', 1.45, .20],
  ],
].map((row, shelf) => row.map(([name, x, height], index) => ({
  file: `bottle_${name}.glb`, x: Number(x), height: Number(height),
  yaw: Math.sin(index * 4.3 + shelf) * .82, depth: Math.cos(index * 2.4 + shelf) * .042,
})));

export class WettsaufenStage {
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(32, 1, .05, 35);
  private readonly renderer: WebGLRenderer;
  private readonly contestants: [DuelActor, DuelActor];
  private readonly library = new Group();
  private readonly fallback: Group;
  private readonly models = new Map<string, Group>();
  private readonly loader = new GLTFLoader();
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private drink: DrinkType = 'beer';
  private frame = 0;
  private previous = 0;
  private width = 0;
  private height = 0;
  private disposed = false;

  constructor(private readonly host: HTMLElement, bartender = false) {
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.domElement.setAttribute('aria-label', '3D-Szene mit deinem Cowboy und ' + (bartender ? 'der Barkeeperin' : 'Onkel Bill') + ' am Tresen');
    this.host.append(this.renderer.domElement);
    this.library.visible = false;
    this.scene.background = new Color('#21120e');
    this.scene.add(this.library);
    this.buildRoom();

    this.contestants = [
      new DuelActor(this.loader, this.selectedPlayerModel(), -.72, .25, { prepare: model => {
        const color = activePlayerModels().clothingColor.hex;
        if (color) applyPlayerClothingColor(model, color);
      } }),
      new DuelActor(this.loader, bartender ? sceneAssetUrl(BARTENDER_ASSET) : '/runtime/player-models/characters/cowboy-05/model.glb', .72, -.27,
        bartender ? { prepare: prepareBartenderSkin, mouthHeight: -.025 } : undefined),
    ];
    for (const { avatar, vessel } of this.contestants) this.scene.add(avatar.root, vessel);
    void Promise.all(this.contestants.map(actor => actor.avatar.ready)).then(() => {
      if (!this.disposed) this.host.dataset.models = this.contestants.every(actor => actor.hasRig) ? 'ready' : 'fallback';
    });

    this.fallback = new Group();
    const cup = new Mesh(new CylinderGeometry(.038, .033, 1, 16),
      new MeshStandardMaterial({ color: '#a46331', roughness: .24, metalness: .35 }));
    cup.position.y = .5;
    this.fallback.add(cup);
    this.library.add(this.fallback);
    this.showVessels();
    for (const file of new Set([...Object.values(props).map(prop => prop.file), ...shelfStock.flatMap(row => row.map(item => item.file))])) void this.loadProp(file);
    this.frame = requestAnimationFrame(this.draw);
  }

  private selectedPlayerModel(): string {
    return activePlayerModels().character.url;
  }

  setScores(player: DrunkardState, opponent: DrunkardState): void {
    this.contestants[0].setState(player);
    this.contestants[1].setState(opponent);
    if (player.drinksConsumed === 0) this.setDrink('beer');
  }

  playRound(drink: DrinkType, player: Outcome, opponent: Outcome): void {
    this.setDrink(drink);
    const now = performance.now() / 1000;
    this.contestants[0].sip(now, player);
    this.contestants[1].sip(now + .13, opponent);
  }

  private setDrink(drink: DrinkType): void {
    if (this.drink === drink) return;
    this.drink = drink;
    this.showVessels();
  }

  private async loadProp(file: string): Promise<void> {
    try {
      const model = (await this.loader.loadAsync(sceneAssetUrl('interiors/smithfields-saloon/shelf-props/' + file))).scene;
      if (this.disposed) { disposeObjectResources(model); return; }
      const box = new Box3().setFromObject(model), center = box.getCenter(new Vector3());
      const height = box.max.y - box.min.y;
      if (!Number.isFinite(height) || height < .001) { disposeObjectResources(model); return; }
      const normalized = new Group();
      model.position.sub(new Vector3(center.x, box.min.y, center.z));
      normalized.scale.setScalar(1 / height);
      normalized.add(model);
      this.library.add(normalized);
      this.models.set(file, normalized);
      if (props[this.drink].file === file) this.showVessels();
      for (const [row, stock] of shelfStock.entries()) for (const item of stock) {
        if (item.file !== file) continue;
        const bottle = normalized.clone(true);
        bottle.scale.multiplyScalar(item.height);
        bottle.rotation.y = item.yaw;
        bottle.position.set(item.x, row ? 1.848 : 1.425, -1.28 + item.depth);
        this.scene.add(bottle);
      }
    } catch {
      // The sculpted cup remains available when a drink asset is missing.
    }
  }

  private showVessels(): void {
    const { file, height } = props[this.drink];
    const source = this.models.get(file);
    for (const { vessel } of this.contestants) {
      const prop = (source ?? this.fallback).clone(true);
      prop.scale.multiplyScalar(height);
      if (!source) prop.scale.set(1, height, 1);
      vessel.clear();
      vessel.add(prop);
    }
  }

  private buildRoom(): void {
    const wood = new MeshStandardMaterial({ color: '#946046', roughness: .8 });
    const counter = new MeshStandardMaterial({ color: '#a57759', roughness: .52 });
    const wall = new MeshStandardMaterial({ color: '#946b58', roughness: 1 });
    const trim = new MeshStandardMaterial({ color: '#412619', roughness: .75 });
    const brass = new MeshStandardMaterial({ color: '#bf8b44', metalness: .65, roughness: .34 });
    const lamp = new MeshStandardMaterial({ color: '#ffd28e', emissive: '#ff8b32', emissiveIntensity: .95 });
    const textureLoader = new TextureLoader();
    const texture = (material: MeshStandardMaterial, url: string, repeatX: number, repeatY: number) => {
      void textureLoader.loadAsync(sceneAssetUrl(url)).then(map => {
        if (this.disposed) { map.dispose(); return; }
        map.colorSpace = SRGBColorSpace;
        map.wrapS = map.wrapT = RepeatWrapping;
        map.repeat.set(repeatX, repeatY);
        material.map = map;
        material.needsUpdate = true;
      }).catch(() => undefined);
    };
    texture(wood, 'interiors/authored-reference/textures/val_sal2_woodplank03_ab.png', 2, 1);
    texture(counter, 'interiors/warm-palette/textures/val_warm_pine_floor_albedo.jpg', 2, 1);
    texture(wall, 'interiors/warm-palette/textures/val_victorian_damask_wallpaper.jpg', 4, 2);
    const box = (x: number, y: number, z: number, w: number, h: number, d: number, material: MeshStandardMaterial) => {
      const mesh = new Mesh(new BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
    };
    box(0, .5, .7, 5.6, .92, .48, wood);
    box(0, .94, .69, 5.74, .10, .64, counter);
    box(0, .84, .98, 5.74, .055, .05, brass);
    box(0, 1.7, -1.57, 12, 4, .13, wall);
    box(0, .43, -1.48, 12, .86, .07, wood);
    box(0, 2.25, -1.42, 3.2, .10, .15, trim);
    box(0, 1.38, -1.34, 3.2, .09, .32, wood);
    box(0, 1.81, -1.34, 3.2, .075, .32, wood);
    for (const side of [-1, 1]) {
      box(side * 1.6, 1.81, -1.35, .10, .88, .22, trim);
      box(side * 2.13, 2.07, -1.38, .18, .26, .18, lamp);
      box(side * 2.13, 1.9, -1.37, .27, .055, .22, brass);
      const glow = new PointLight('#ffc17b', 2.8, 3);
      glow.position.set(side * 2.11, 2.06, -1.12);
      this.scene.add(glow);
    }
    this.scene.add(new HemisphereLight('#ffe8c9', '#633d35', 1.85));
    const key = new DirectionalLight('#ffc78d', 2.55);
    key.position.set(-2, 4, 2.5);
    const fill = new DirectionalLight('#c5d3e1', 1.15);
    fill.position.set(3, 2, 2);
    this.scene.add(key, fill);
  }

  private readonly draw = (now: number): void => {
    if (this.disposed) return;
    const delta = this.previous ? Math.min(.15, (now - this.previous) / 1000) : 0;
    this.previous = now;
    const width = Math.max(1, this.host.clientWidth), height = Math.max(1, this.host.clientHeight);
    if (width !== this.width || height !== this.height) {
      this.width = width;
      this.height = height;
      this.renderer.setSize(width, height);
      this.camera.aspect = width / height;
      this.camera.position.set(0, 1.59, Math.max(3.25, 3.35 / this.camera.aspect));
      this.camera.lookAt(0, 1.32, 0);
      this.camera.updateProjectionMatrix();
    }
    try {
      const { height: vesselHeight, radius } = props[this.drink];
      for (const actor of this.contestants) actor.update(now / 1000, delta, vesselHeight, radius, this.reducedMotion);
      this.renderer.render(this.scene, this.camera);
      this.frame = requestAnimationFrame(this.draw);
    } catch (error) {
      console.error('Could not render the counter duel.', error);
      this.host.dataset.models = 'fallback';
      this.dispose();
    }
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    for (const actor of this.contestants) actor.avatar.dispose();
    disposeObjectResources(this.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
