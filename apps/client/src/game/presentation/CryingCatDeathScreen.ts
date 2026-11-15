import './CryingCatDeathScreen.css';

export interface CryingCatDeathOptions {
  vendorName?: string;
  weapon?: 'switchblade' | 'shotgun';
  onRespawn: (spawnPoint: { x: number; y: number; z: number }) => void;
}

interface BloodDrip {
  x: number;
  y: number;
  radius: number;
  speed: number;
  length: number;
  maxDropY: number;
}

export class CryingCatDeathScreen {
  private container = document.createElement('div');
  private canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D | null = null;
  private animId: number = 0;
  private drips: BloodDrip[] = [];
  private closed = false;
  private abortCtrl = new AbortController();

  constructor(
    private parent: HTMLElement,
    private options: CryingCatDeathOptions
  ) {
    this.container.className = 'rdo-death-screen';
    this.container.setAttribute('role', 'alertdialog');
    this.container.setAttribute('aria-modal', 'true');
    this.container.setAttribute('aria-label', 'Du wurdest gerichtet');

    this.render();
    this.initBloodDrips();
    this.parent.appendChild(this.container);

    // Auto-respawn timer (4 seconds)
    const timer = setTimeout(() => {
      this.respawn();
    }, 4000);

    this.abortCtrl.signal.addEventListener('abort', () => clearTimeout(timer));

    // Keyboard trap & fast respawn on Space/Enter
    window.addEventListener(
      'keydown',
      event => {
        try {
          if (this.closed || !this.container.isConnected) return;
          if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault();
            this.respawn();
          }
        } catch (err) {
          console.error('[CryingCatDeathScreen] Keyboard error:', err);
        }
      },
      { capture: true, signal: this.abortCtrl.signal }
    );
  }

  private render(): void {
    const box = document.createElement('div');
    box.className = 'rdo-death-screen__box';

    const title = document.createElement('h1');
    title.className = 'rdo-death-screen__title';
    title.textContent = 'DU WURDEST VOM BETROGENEN KRÄMER GERICHTET';
    box.appendChild(title);

    const vendor = this.options.vendorName || 'General Store Krämer';
    const weaponText = this.options.weapon === 'shotgun' ? 'Doppelflinte' : 'Springmesser';
    const sub = document.createElement('p');
    sub.className = 'rdo-death-screen__subtitle';
    sub.textContent = `${vendor} schlich sich von hinten an (${weaponText} im Nacken).`;
    box.appendChild(sub);

    // SVG: Crying Cat with animated waving paw and falling tears
    const catContainer = document.createElement('div');
    catContainer.className = 'rdo-death-screen__cat-container';
    catContainer.innerHTML = `
      <svg class="rdo-death-screen__cat-svg" viewBox="0 0 140 140" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- Cat Ears -->
        <polygon points="30,55 18,15 50,35" fill="#d97724" stroke="#8a430a" stroke-width="2"/>
        <polygon points="28,48 24,24 44,36" fill="#f4a261"/>
        <polygon points="110,55 122,15 90,35" fill="#d97724" stroke="#8a430a" stroke-width="2"/>
        <polygon points="112,48 116,24 96,36" fill="#f4a261"/>
        
        <!-- Cat Head -->
        <ellipse cx="70" cy="72" rx="46" ry="40" fill="#e76f51" stroke="#8a430a" stroke-width="2"/>
        
        <!-- Tabby Stripes -->
        <path d="M70,36 L70,48 M62,38 L65,46 M78,38 L75,46" stroke="#6e2d09" stroke-width="2" stroke-linecap="round"/>
        <path d="M34,68 L44,70 M32,76 L42,76 M106,68 L96,70 M108,76 L98,76" stroke="#6e2d09" stroke-width="2" stroke-linecap="round"/>

        <!-- Weeping Eyes -->
        <ellipse cx="52" cy="68" rx="8" ry="10" fill="#264653"/>
        <circle cx="50" cy="65" r="3" fill="#ffffff"/>
        <ellipse cx="88" cy="68" rx="8" ry="10" fill="#264653"/>
        <circle cx="86" cy="65" r="3" fill="#ffffff"/>

        <!-- Animated Tears -->
        <ellipse class="rdo-death-screen__tear-l" cx="52" cy="80" rx="3" ry="5" fill="#48cae4"/>
        <ellipse class="rdo-death-screen__tear-r" cx="88" cy="80" rx="3" ry="5" fill="#48cae4"/>

        <!-- Snout & Whiskers -->
        <polygon points="70,78 65,74 75,74" fill="#ffb4a2"/>
        <path d="M70,78 L70,86 M70,86 Q64,90 60,86 M70,86 Q76,90 80,86" stroke="#333" stroke-width="1.8" fill="none"/>
        <line x1="60" y1="84" x2="35" y2="82" stroke="#444" stroke-width="1.2"/>
        <line x1="60" y1="87" x2="36" y2="90" stroke="#444" stroke-width="1.2"/>
        <line x1="80" y1="84" x2="105" y2="82" stroke="#444" stroke-width="1.2"/>
        <line x1="80" y1="87" x2="104" y2="90" stroke="#444" stroke-width="1.2"/>

        <!-- Waving Farewell Paw -->
        <g class="rdo-death-screen__paw">
          <ellipse cx="26" cy="95" rx="10" ry="14" fill="#e76f51" stroke="#8a430a" stroke-width="1.5"/>
          <circle cx="21" cy="90" r="3" fill="#ffb4a2"/>
          <circle cx="26" cy="87" r="3" fill="#ffb4a2"/>
          <circle cx="31" cy="90" r="3" fill="#ffb4a2"/>
          <ellipse cx="26" cy="98" rx="5" ry="4" fill="#ffb4a2"/>
        </g>
      </svg>
    `;
    box.appendChild(catContainer);

    const quote = document.createElement('div');
    quote.className = 'rdo-death-screen__quote';
    quote.textContent = '„Farewell, Partner... Miau.“';
    box.appendChild(quote);

    const respawnMsg = document.createElement('div');
    respawnMsg.className = 'rdo-death-screen__respawn-msg';
    respawnMsg.textContent = 'Respawn am Valentine Friedhof in Kürze (Leertaste zum Überspringen)';
    box.appendChild(respawnMsg);

    // Canvas for dripping blood
    this.canvas.className = 'rdo-death-screen__drip-canvas';
    this.canvas.width = 520;
    this.canvas.height = 44;
    box.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');

    this.container.appendChild(box);
  }

  private initBloodDrips(): void {
    const numDrips = 18;
    for (let i = 0; i < numDrips; i++) {
      this.drips.push({
        x: 15 + i * 28 + (Math.random() - 0.5) * 10,
        y: 0,
        radius: 2.2 + Math.random() * 2.5,
        speed: 18 + Math.random() * 25,
        length: 8 + Math.random() * 20,
        maxDropY: 38 + Math.random() * 4
      });
    }

    const start = performance.now();
    let prev = start;

    const renderDrips = (now: number) => {
      if (this.closed) return;
      const dt = Math.min((now - prev) / 1000, 0.05);
      prev = now;

      if (this.ctx) {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.ctx.fillStyle = '#8b0000'; // Dark crimson blood

        for (const drip of this.drips) {
          drip.y += drip.speed * dt;
          if (drip.y > drip.maxDropY) {
            drip.y = 0;
            drip.speed = 18 + Math.random() * 25;
          }

          // Drip trail
          this.ctx.beginPath();
          this.ctx.moveTo(drip.x - drip.radius * 0.4, 0);
          this.ctx.lineTo(drip.x + drip.radius * 0.4, 0);
          this.ctx.lineTo(drip.x + drip.radius, drip.y);
          this.ctx.arc(drip.x, drip.y, drip.radius, 0, Math.PI);
          this.ctx.closePath();
          this.ctx.fill();
        }
      }

      this.animId = requestAnimationFrame(renderDrips);
    };

    this.animId = requestAnimationFrame(renderDrips);
  }

  public respawn(): void {
    if (this.closed) return;
    this.close();

    // Random Valentine Respawn Location: Churchyard or Graveyard
    const locations = [
      { x: 800, y: 0, z: 150 }, // Graveyard near gravestones
      { x: 620, y: 0, z: 120 }, // Church garden
      { x: 740, y: 0, z: 200 }  // South church gate
    ];
    const pick = locations[Math.floor(Math.random() * locations.length)];
    this.options.onRespawn(pick);
  }

  public close(): void {
    if (this.closed) return;
    this.closed = true;
    cancelAnimationFrame(this.animId);
    this.abortCtrl.abort();
    this.container.remove();
  }

  public get isOpen(): boolean {
    return !this.closed && this.container.isConnected;
  }
}
