import * as THREE from 'three';
import { formatCard } from './PokerRules';
import type { PokerView } from './PokerView';

/** Live cards/chips over an authored, fixed-camera saloon plate. No rules in meshes. */
export class PokerScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-7, 7, 3.9375, -3.9375, .1, 60);
  private pieces = new THREE.Group();
  private textures = new Map<string, THREE.CanvasTexture>();
  private observer: ResizeObserver;
  private events = new AbortController();
  private frame = 0;
  private disposed = false;
  private previous = new Set<string>();
  private motion = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private chipGeometry = new THREE.CylinderGeometry(.17, .17, .055, 40);
  private chipMaterials = new Map<number, THREE.Material[]>();

  constructor(private host: HTMLElement, private unavailable: () => void) {
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    host.prepend(this.renderer.domElement);
    this.camera.position.set(0, 10, 7.4);
    this.camera.lookAt(0, 0, 0);
    this.scene.add(new THREE.HemisphereLight(0xfff2da, 0x3b3020, 2.6));
    const key = new THREE.DirectionalLight(0xffe8ba, 3.1);
    key.position.set(-3, 10, -1);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: .1, far: 25 });
    key.shadow.bias = -.0004;
    key.shadow.normalBias = .015;
    key.shadow.radius = 4;
    this.scene.add(key);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: .35 }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.receiveShadow = true;
    this.scene.add(shadow, this.pieces);
    this.renderer.domElement.addEventListener('webglcontextlost', event => {
      try {
        if (!event || this.disposed) return;
        event.preventDefault();
        this.unavailable();
      } catch (error) { console.error('Poker context fallback failed', error); }
    }, { signal: this.events.signal });
    this.observer = new ResizeObserver(() => {
      try { if (!this.disposed && host.isConnected) this.resize(); }
      catch (error) { console.error('Poker resize failed', error); }
    });
    this.observer.observe(host);
    this.resize();
  }

  private resize() {
    const width = this.host.clientWidth, height = this.host.clientHeight;
    if (width < 1 || height < 1) return;
    this.renderer.setSize(width, height, false);
    // Plate and projected geometry share a fixed 16:9 composition, even on portrait displays.
    this.draw();
  }

  private texture(key: string, draw: (c: CanvasRenderingContext2D) => void, width = 300, height = 420) {
    const cached = this.textures.get(key);
    if (cached) return cached;
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Kartenoberfläche nicht verfügbar');
    draw(context);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.textures.set(key, texture);
    return texture;
  }

  private cardTexture(card: string) {
    return this.texture('card:' + card, c => {
      c.fillStyle = '#f1e7cb'; c.fillRect(0, 0, 300, 420);
      const paper = c.createLinearGradient(0, 0, 300, 420);
      paper.addColorStop(0, '#fff9e9'); paper.addColorStop(1, '#ddd0ac');
      c.fillStyle = paper; c.fillRect(3, 3, 294, 414);
      c.strokeStyle = '#b6a77f'; c.lineWidth = 2; c.strokeRect(8, 8, 284, 404);
      if (card === '??') {
        c.fillStyle = '#58372d'; c.fillRect(14, 14, 272, 392);
        c.strokeStyle = '#ba9760'; c.lineWidth = 2;
        for (let x = -400; x < 700; x += 20) {
          c.beginPath(); c.moveTo(x, 14); c.lineTo(x + 392, 406); c.stroke();
          c.beginPath(); c.moveTo(x, 406); c.lineTo(x + 392, 14); c.stroke();
        }
        c.fillStyle = '#58372d'; c.beginPath(); c.ellipse(150, 210, 75, 94, 0, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#d4b378'; c.lineWidth = 4; c.stroke();
        c.fillStyle = '#d4b378'; c.textAlign = 'center'; c.font = '68px Georgia'; c.fillText('♠', 150, 230);
        return;
      }
      const formatted = formatCard(card), rank = card[0] === 'T' ? '10' : card[0];
      c.fillStyle = formatted.red ? '#9a2923' : '#1c2522';
      for (let side = 0; side < 2; side++) {
        c.save(); if (side) { c.translate(300, 420); c.rotate(Math.PI); }
        c.textAlign = 'center'; c.font = 'bold 46px Georgia'; c.fillText(rank, 36, 57);
        c.font = '39px Georgia'; c.fillText(formatted.suit, 36, 98); c.restore();
      }
      c.textAlign = 'center';
      const value = Number(rank);
      if (Number.isFinite(value)) {
        const rows = value <= 3 ? value : Math.ceil(value / 2);
        c.font = `${value > 6 ? 49 : 62}px Georgia`;
        for (let i = 0; i < value; i++) {
          const x = value <= 3 || (value % 2 && i === value - 1) ? 150 : i % 2 ? 206 : 94;
          const row = value <= 3 ? i : Math.floor(i / 2);
          const y = 132 + row * (190 / Math.max(1, rows - 1));
          c.fillText(formatted.suit, x, y);
        }
      } else if (rank === 'A') {
        c.font = '144px Georgia'; c.fillText(formatted.suit, 150, 255);
        c.font = '12px Georgia'; c.fillText('V A L E N T I N E', 150, 304);
      } else {
        // Original two-ended engraved court design, rather than a flat rank label.
        c.strokeStyle = '#92703b'; c.lineWidth = 3; c.strokeRect(66, 74, 168, 272);
        for (let side = 0; side < 2; side++) {
          c.save(); c.translate(150, 210); if (side) c.rotate(Math.PI);
          c.fillStyle = '#c4a154'; c.beginPath();
          c.moveTo(-62, -35); c.lineTo(-66, -75); c.lineTo(-35, -59); c.lineTo(0, -95);
          c.lineTo(35, -59); c.lineTo(66, -75); c.lineTo(62, -35); c.closePath(); c.fill();
          c.strokeStyle = '#5c492a'; c.stroke();
          c.fillStyle = '#d8bf86'; c.beginPath(); c.ellipse(0, -5, 27, 37, 0, 0, Math.PI); c.fill();
          c.fillStyle = formatted.red ? '#8d2f28' : '#243b40';
          c.beginPath(); c.moveTo(-65, 0); c.lineTo(-32, -15); c.lineTo(0, 23); c.lineTo(32, -15); c.lineTo(65, 0); c.closePath(); c.fill();
          c.fillStyle = '#5d4226'; c.font = 'bold 42px Georgia'; c.fillText(rank, 0, -40); c.restore();
        }
      }
    });
  }

  private card(card: string, x: number, z: number, angle: number, scale: number, key: string) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(.86 * scale, .018, 1.23 * scale),
      new THREE.MeshStandardMaterial({ color: 0xe6d9bb, roughness: .83 }));
    body.position.y = .012; body.castShadow = true; group.add(body);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(.855 * scale, 1.225 * scale),
      new THREE.MeshStandardMaterial({ map: this.cardTexture(card), roughness: .82 }));
    face.rotation.x = -Math.PI / 2; face.position.y = .023; group.add(face);
    group.position.set(x, .016, z); group.rotation.y = angle;
    group.userData = { x, z, angle, start: performance.now(), animate: this.motion && !this.previous.has(key), key };
    this.pieces.add(group);
  }

  private chips(amount: number, x: number, z: number) {
    let rest = amount;
    for (const [index, denomination] of [100, 25, 5, 1].entries()) {
      const count = Math.floor(rest / denomination); rest %= denomination;
      if (!count) continue;
      const color = ({100:'#232a29',25:'#2d6452',5:'#8f3230',1:'#c6b58d'})[denomination]!;
      let materials = this.chipMaterials.get(denomination);
      if (!materials) {
        const top = this.texture('chip:' + denomination, c => {
          c.fillStyle = color; c.fillRect(0,0,128,128);
          c.strokeStyle = '#eee2c8'; c.lineWidth = 10;
          c.setLineDash([10, 12]); c.beginPath(); c.arc(64,64,52,0,Math.PI*2); c.stroke(); c.setLineDash([]);
          c.fillStyle = '#e8d9b9'; c.beginPath(); c.arc(64,64,34,0,Math.PI*2); c.fill();
          c.strokeStyle = '#9a793f'; c.lineWidth = 2; c.stroke();
          c.fillStyle = '#342b21'; c.font = 'bold 30px Georgia'; c.textAlign = 'center'; c.fillText(String(denomination),64,74);
        },128,128);
        const edge = this.texture('edge:' + denomination, c => {
          c.fillStyle = color; c.fillRect(0,0,128,32);
          c.fillStyle = '#ede1c4'; for(let i=0;i<8;i++) c.fillRect(i*16,5,5,22);
          c.fillStyle = '#ffffff30'; c.fillRect(0,0,128,3);
        },128,32);
        materials = [new THREE.MeshStandardMaterial({map:edge,roughness:.65}),
          new THREE.MeshStandardMaterial({map:top,roughness:.7}), new THREE.MeshStandardMaterial({color})];
        this.chipMaterials.set(denomination,materials);
      }
      // Each visible cylinder represents one chip. Very large stacks split into piles.
      for(let i=0;i<Math.min(count,40);i++) {
        const chip = new THREE.Mesh(this.chipGeometry, materials);
        chip.position.set(x + index * .39 + Math.floor(i/10)*.12, .05 + (i%10)*.058, z + Math.floor(i/10)*.36);
        chip.rotation.y = i * .51; chip.castShadow = true; this.pieces.add(chip);
      }
    }
  }

  setView(view: PokerView, fresh = false) {
    if (this.disposed) return;
    if (fresh) this.previous.clear();
    this.clearPieces();
    view.opponent.forEach((card,i) => this.card(card, (i-.5)*.92, -2.85, (i-.5)*.08, .83, 'opp:'+i+card));
    view.board.forEach((card,i) => this.card(card,(i-2)*1.02,-.55,(i-2)*-.015,.98,'board:'+i+card));
    view.player.forEach((card,i) => this.card(card,(i-.5)*.92,2.65,(i-.5)*-.16,1.13,'player:'+i+card));
    this.chips(view.stacks[1], 1.8, -3.1);
    this.chips(view.stacks[0], 2.2, 2.7);
    this.chips(view.pot, -.6, 1.05);
    const dealer = new THREE.Mesh(new THREE.CylinderGeometry(.18,.18,.05,32),
      new THREE.MeshStandardMaterial({color:0xd6bc77,metalness:.6,roughness:.35}));
    dealer.position.set(-1.8,.045,2.65); dealer.castShadow = true; this.pieces.add(dealer);
    const keys = this.pieces.children.map(piece => piece.userData.key as string | undefined).filter((key):key is string => !!key);
    this.previous = new Set(keys);
    this.draw();
  }

  private draw = () => {
    if (this.disposed || !this.host.isConnected) return;
    cancelAnimationFrame(this.frame);
    let active = false;
    for (const piece of this.pieces.children) {
      const data = piece.userData;
      if (!data.animate) continue;
      const progress = Math.min(1,(performance.now()-data.start)/520);
      const eased = 1-Math.pow(1-progress,3);
      piece.position.x = THREE.MathUtils.lerp(4.6,data.x,eased);
      piece.position.z = THREE.MathUtils.lerp(-3.4,data.z,eased);
      piece.position.y = .016 + Math.sin(progress*Math.PI)*.65;
      piece.rotation.y = data.angle + (1-eased)*.5;
      if (progress < 1) active = true; else data.animate = false;
    }
    try { this.renderer.render(this.scene,this.camera); }
    catch (error) { console.error('Poker rendering failed',error); this.unavailable(); return; }
    if (active) this.frame=requestAnimationFrame(this.draw);
  };

  private clearPieces() {
    this.pieces.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      if (object.geometry !== this.chipGeometry) object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (![...this.chipMaterials.values()].some(list => list.includes(material))) material.dispose();
      }
    });
    this.pieces.clear();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true; this.events.abort(); this.observer.disconnect(); cancelAnimationFrame(this.frame);
    this.clearPieces(); this.chipGeometry.dispose();
    this.chipMaterials.forEach(materials => materials.forEach(material => material.dispose()));
    this.textures.forEach(texture => texture.dispose());
    this.scene.traverse(object => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach(material => material.dispose());
      }
      if (object instanceof THREE.DirectionalLight) object.shadow.dispose();
    });
    this.renderer.dispose(); this.renderer.domElement.remove();
  }
}
