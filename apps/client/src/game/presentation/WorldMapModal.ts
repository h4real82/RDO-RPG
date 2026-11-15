import { pois } from '@rdo-rpg/content';
import './WorldMapModal.css';

export interface WorldMapWaypoint {
  x: number;
  z: number;
  label: string;
}

export interface WorldMapModalOptions {
  getPlayerPosition: () => { x: number; y: number; z: number };
  getPlayerHeading: () => number;
  onWaypointChange: (waypoint: WorldMapWaypoint | null) => void;
  onClose?: () => void;
}

export class WorldMapModal {
  private modalEl: HTMLDivElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private isOpen: boolean = false;
  private activeWaypoint: WorldMapWaypoint | null = null;
  private waypointInfoEl: HTMLDivElement | null = null;
  private waypointTextEl: HTMLSpanElement | null = null;

  // Pan and Zoom
  private zoomLevelMeters: number = 250.0;
  private panOffsetX: number = 0.0;
  private panOffsetZ: number = 0.0;
  private isDragging: boolean = false;
  private dragStartX: number = 0;
  private dragStartY: number = 0;
  private animationFrameId: number | null = null;

  constructor(
    private parent: HTMLElement,
    private options: WorldMapModalOptions
  ) {}

  get open(): boolean {
    return this.isOpen;
  }

  get waypoint(): WorldMapWaypoint | null {
    return this.activeWaypoint;
  }

  public toggle(): void {
    if (this.isOpen) {
      this.close();
    } else {
      this.show();
    }
  }

  public show(): void {
    if (this.isOpen) return;
    this.isOpen = true;

    // Reset pan offset to center on player
    this.panOffsetX = 0;
    this.panOffsetZ = 0;

    this.modalEl = document.createElement('div');
    this.modalEl.className = 'rdo-world-map-modal';

    const frame = document.createElement('div');
    frame.className = 'rdo-world-map-modal__frame';

    // Header
    const header = document.createElement('div');
    header.className = 'rdo-world-map-modal__header';

    const title = document.createElement('div');
    title.className = 'rdo-world-map-modal__title';
    title.textContent = '🗺️ WELTKARTE · VALENTINE';

    const actions = document.createElement('div');
    actions.className = 'rdo-world-map-modal__header-actions';

    const clearWaypointBtn = document.createElement('button');
    clearWaypointBtn.type = 'button';
    clearWaypointBtn.className = 'rdo-world-map-modal__btn';
    clearWaypointBtn.textContent = 'Wegpunkt löschen';
    clearWaypointBtn.addEventListener('click', () => this.clearWaypoint());

    const centerPlayerBtn = document.createElement('button');
    centerPlayerBtn.type = 'button';
    centerPlayerBtn.className = 'rdo-world-map-modal__btn';
    centerPlayerBtn.textContent = 'Auf Spieler zentrieren';
    centerPlayerBtn.addEventListener('click', () => {
      this.panOffsetX = 0;
      this.panOffsetZ = 0;
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'rdo-world-map-modal__close-btn';
    closeBtn.innerHTML = '&times;';
    closeBtn.addEventListener('click', () => this.close());

    actions.append(clearWaypointBtn, centerPlayerBtn, closeBtn);
    header.append(title, actions);

    // Body
    const body = document.createElement('div');
    body.className = 'rdo-world-map-modal__body';

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'rdo-world-map-modal__canvas';
    this.ctx = this.canvas.getContext('2d');

    // Zoom Overlay Controls
    const controls = document.createElement('div');
    controls.className = 'rdo-world-map-modal__overlay-controls';

    const zoomInBtn = document.createElement('button');
    zoomInBtn.type = 'button';
    zoomInBtn.className = 'rdo-world-map-modal__zoom-btn';
    zoomInBtn.textContent = '+';
    zoomInBtn.addEventListener('click', () => {
      this.zoomLevelMeters = Math.max(40, this.zoomLevelMeters * 0.75);
    });

    const zoomOutBtn = document.createElement('button');
    zoomOutBtn.type = 'button';
    zoomOutBtn.className = 'rdo-world-map-modal__zoom-btn';
    zoomOutBtn.textContent = '−';
    zoomOutBtn.addEventListener('click', () => {
      this.zoomLevelMeters = Math.min(1200, this.zoomLevelMeters * 1.33);
    });

    controls.append(zoomInBtn, zoomOutBtn);

    // Legend
    const legend = document.createElement('div');
    legend.className = 'rdo-world-map-modal__legend';
    legend.innerHTML = `
      <div><span style="color:#e04040;">▲</span> Eigener Standort</div>
      <div><span style="color:#d4af37;">●</span> Gebäude & POIs</div>
      <div><span style="color:#ff3333;">★</span> Aktiver Wegpunkt</div>
    `;

    // Waypoint HUD indicator inside modal
    this.waypointInfoEl = document.createElement('div');
    this.waypointInfoEl.className = 'rdo-world-map-modal__waypoint-info';
    this.waypointInfoEl.style.display = this.activeWaypoint ? 'flex' : 'none';

    this.waypointTextEl = document.createElement('span');
    this.waypointTextEl.className = 'rdo-world-map-modal__waypoint-text';
    this.updateWaypointText();

    const deletePinBtn = document.createElement('button');
    deletePinBtn.type = 'button';
    deletePinBtn.className = 'rdo-world-map-modal__btn';
    deletePinBtn.textContent = 'Entfernen';
    deletePinBtn.addEventListener('click', () => this.clearWaypoint());

    this.waypointInfoEl.append(this.waypointTextEl, deletePinBtn);

    body.append(this.canvas, controls, legend, this.waypointInfoEl);
    frame.append(header, body);
    this.modalEl.append(frame);
    this.parent.append(this.modalEl);

    this.setupInteractions();
    this.startRenderLoop();
  }

  public close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    this.modalEl?.remove();
    this.modalEl = null;
    this.canvas = null;
    this.ctx = null;
    this.options.onClose?.();
  }

  public setWaypoint(x: number, z: number, label: string = 'Wegpunkt'): void {
    this.activeWaypoint = { x, z, label };
    this.updateWaypointText();
    if (this.waypointInfoEl) {
      this.waypointInfoEl.style.display = 'flex';
    }
    this.options.onWaypointChange(this.activeWaypoint);
  }

  public clearWaypoint(): void {
    this.activeWaypoint = null;
    if (this.waypointInfoEl) {
      this.waypointInfoEl.style.display = 'none';
    }
    this.options.onWaypointChange(null);
  }

  private updateWaypointText(): void {
    if (!this.waypointTextEl) return;
    if (!this.activeWaypoint) {
      this.waypointTextEl.textContent = 'Kein Wegpunkt aktiv';
      return;
    }
    const playerPos = this.options.getPlayerPosition();
    const dist = Math.round(Math.hypot(playerPos.x - this.activeWaypoint.x, playerPos.z - this.activeWaypoint.z));
    this.waypointTextEl.textContent = `Ziel: ${this.activeWaypoint.label} (${dist}m)`;
  }

  private setupInteractions(): void {
    if (!this.canvas) return;

    // Wheel Zoom
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const zoomFactor = e.deltaY > 0 ? 1.15 : 0.85;
      this.zoomLevelMeters = Math.max(40, Math.min(1200, this.zoomLevelMeters * zoomFactor));
    }, { passive: false });

    // Drag to Pan
    this.canvas.addEventListener('mousedown', (e) => {
      this.isDragging = true;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isDragging || !this.canvas) return;
      const dx = e.clientX - this.dragStartX;
      const dy = e.clientY - this.dragStartY;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;

      const pixelsPerMeter = this.canvas.width / this.zoomLevelMeters;
      this.panOffsetX -= dx / pixelsPerMeter;
      this.panOffsetZ -= dy / pixelsPerMeter;
    });

    window.addEventListener('mouseup', () => {
      this.isDragging = false;
    });

    // Click to Place Waypoint
    this.canvas.addEventListener('click', (e) => {
      try {
        if (!this.canvas) return;
        const rect = this.canvas.getBoundingClientRect();
        const clickScreenX = e.clientX - rect.left;
        const clickScreenY = e.clientY - rect.top;

        const pixelsPerMeter = this.canvas.width / this.zoomLevelMeters;
        const cx = this.canvas.width / 2;
        const cy = this.canvas.height / 2;

        const playerPos = this.options.getPlayerPosition();
        const centerWorldX = playerPos.x + this.panOffsetX;
        const centerWorldZ = playerPos.z + this.panOffsetZ;

        const targetWorldX = centerWorldX + (clickScreenX - cx) / pixelsPerMeter;
        const targetWorldZ = centerWorldZ + (clickScreenY - cy) / pixelsPerMeter;

        // Check if clicked close to a known POI
        let targetLabel = 'Benutzer-Wegpunkt';
        for (const poi of pois) {
          const poiDist = Math.hypot(targetWorldX - poi.x, targetWorldZ - poi.y);
          if (poiDist < 18) {
            targetLabel = poi.name;
            break;
          }
        }

        this.setWaypoint(targetWorldX, targetWorldZ, targetLabel);
      } catch (err) {
        console.error('[WorldMapModal] Error handling map click:', err);
      }
    });
  }

  private startRenderLoop(): void {
    const loop = () => {
      if (!this.isOpen) return;
      this.render();
      this.updateWaypointText();
      this.animationFrameId = requestAnimationFrame(loop);
    };
    this.animationFrameId = requestAnimationFrame(loop);
  }

  private render(): void {
    if (!this.canvas || !this.ctx) return;

    // Handle high DPI / resizing
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }

    const ctx = this.ctx;
    ctx.clearRect(0, 0, width, height);

    // Background terrain map tint
    ctx.fillStyle = '#2b2216';
    ctx.fillRect(0, 0, width, height);

    const playerPos = this.options.getPlayerPosition();
    const playerHeading = this.options.getPlayerHeading();
    const pixelsPerMeter = width / this.zoomLevelMeters;

    const cx = width / 2;
    const cy = height / 2;
    const centerWorldX = playerPos.x + this.panOffsetX;
    const centerWorldZ = playerPos.z + this.panOffsetZ;

    // 1. Grid lines (25m spacing)
    ctx.strokeStyle = 'rgba(196, 154, 76, 0.15)';
    ctx.lineWidth = 1;
    const gridSize = 25 * pixelsPerMeter;
    const gridOffsetX = ((-centerWorldX * pixelsPerMeter) % gridSize + gridSize) % gridSize;
    const gridOffsetZ = ((-centerWorldZ * pixelsPerMeter) % gridSize + gridSize) % gridSize;

    for (let x = gridOffsetX; x < width; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = gridOffsetZ; y < height; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // 2. Road Network & Outlines
    ctx.strokeStyle = 'rgba(160, 120, 60, 0.35)';
    ctx.lineWidth = Math.max(3, 8 * pixelsPerMeter);
    // Main street approximate spine: from (-380, 750) down through town
    const streetStartX = cx + (-380 - centerWorldX) * pixelsPerMeter;
    const streetStartZ = cy + (650 - centerWorldZ) * pixelsPerMeter;
    const streetEndX = cx + (-220 - centerWorldX) * pixelsPerMeter;
    const streetEndZ = cy + (850 - centerWorldZ) * pixelsPerMeter;
    ctx.beginPath();
    ctx.moveTo(streetStartX, streetStartZ);
    ctx.lineTo(streetEndX, streetEndZ);
    ctx.stroke();

    // 3. POIs
    ctx.font = 'bold 11px "Cinzel", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    for (const poi of pois) {
      const screenX = cx + (poi.x - centerWorldX) * pixelsPerMeter;
      const screenY = cy + (poi.y - centerWorldZ) * pixelsPerMeter;

      if (screenX >= -50 && screenX <= width + 50 && screenY >= -50 && screenY <= height + 50) {
        // POI Marker Dot
        ctx.fillStyle = '#d4af37';
        ctx.beginPath();
        ctx.arc(screenX, screenY, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // POI Label
        ctx.fillStyle = '#faedcd';
        ctx.shadowColor = 'rgba(0,0,0,0.9)';
        ctx.shadowBlur = 4;
        ctx.fillText(poi.name, screenX, screenY - 7);
        ctx.shadowBlur = 0;
      }
    }

    // 4. Active Waypoint Line & Pin
    if (this.activeWaypoint) {
      const pinScreenX = cx + (this.activeWaypoint.x - centerWorldX) * pixelsPerMeter;
      const pinScreenY = cy + (this.activeWaypoint.z - centerWorldZ) * pixelsPerMeter;
      const playerScreenX = cx + (playerPos.x - centerWorldX) * pixelsPerMeter;
      const playerScreenY = cy + (playerPos.z - centerWorldZ) * pixelsPerMeter;

      // Dashed guidance line
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = 'rgba(255, 60, 60, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(playerScreenX, playerScreenY);
      ctx.lineTo(pinScreenX, pinScreenY);
      ctx.stroke();
      ctx.restore();

      // Glowing Pin
      ctx.save();
      ctx.fillStyle = '#ff2222';
      ctx.shadowColor = '#ff5555';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(pinScreenX, pinScreenY, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#ff9999';
      ctx.font = 'bold 12px "Cinzel", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(this.activeWaypoint.label, pinScreenX, pinScreenY - 12);
      ctx.restore();
    }

    // 5. Player Marker (Red/White Arrow)
    const playerScreenX = cx + (playerPos.x - centerWorldX) * pixelsPerMeter;
    const playerScreenY = cy + (playerPos.z - centerWorldZ) * pixelsPerMeter;

    ctx.save();
    ctx.translate(playerScreenX, playerScreenY);
    ctx.rotate(-(playerHeading - Math.PI));

    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 5;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(7, 7);
    ctx.lineTo(0, 3);
    ctx.lineTo(-7, 7);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#bf2a2a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
}
