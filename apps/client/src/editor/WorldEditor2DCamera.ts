/**
 * Orthographic 2D pan/zoom camera for the World-Editor interior view (Screens 05–12).
 * - WASD or Middle-Mouse drag pans cleanly.
 * - Mouse wheel zooms anchored to the cursor world point.
 * - No rotation.
 */
export class WorldEditor2DCamera {
  centerX = 0;
  centerZ = 0;
  zoom = 1; // pixels per world unit multiplier relative to base fit
  minZoom = 0.5;
  maxZoom = 8;

  private readonly pressed = new Set<string>();
  private panDragging = false;
  private lastClientX = 0;
  private lastClientY = 0;

  get isPanning(): boolean {
    return this.panDragging;
  }

  reset(centerX: number, centerZ: number, zoom = 1): void {
    this.centerX = centerX;
    this.centerZ = centerZ;
    this.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, zoom));
  }

  keyDown(key: string, editableTarget: boolean): void {
    const normalized = key.toLowerCase();
    if (!editableTarget && ['w', 'a', 's', 'd'].includes(normalized)) {
      this.pressed.add(normalized);
    }
  }

  keyUp(key: string): void {
    this.pressed.delete(key.toLowerCase());
  }

  clearInput(): void {
    this.pressed.clear();
    this.panDragging = false;
  }

  startPan(clientX: number, clientY: number): void {
    this.panDragging = true;
    this.lastClientX = clientX;
    this.lastClientY = clientY;
  }

  movePan(clientX: number, clientY: number, baseScalePxPerUnit: number): boolean {
    if (!this.panDragging) return false;
    const dx = clientX - this.lastClientX;
    const dy = clientY - this.lastClientY;
    this.lastClientX = clientX;
    this.lastClientY = clientY;
    const scale = Math.max(1e-4, baseScalePxPerUnit * this.zoom);
    this.centerX -= dx / scale;
    this.centerZ -= dy / scale;
    return true;
  }

  endPan(): void {
    this.panDragging = false;
  }

  updateKeys(deltaSeconds: number, baseSpeedUnitsPerSec = 10): boolean {
    const dt = Math.max(0, Math.min(0.05, deltaSeconds));
    let dx = 0;
    let dz = 0;
    if (this.pressed.has('a')) dx -= 1;
    if (this.pressed.has('d')) dx += 1;
    if (this.pressed.has('w')) dz -= 1;
    if (this.pressed.has('s')) dz += 1;
    if (dx === 0 && dz === 0) return false;
    const len = Math.hypot(dx, dz);
    const speed = baseSpeedUnitsPerSec / Math.max(0.5, this.zoom);
    this.centerX += (dx / len) * speed * dt;
    this.centerZ += (dz / len) * speed * dt;
    return true;
  }

  /**
   * Zooms anchored at a screen offset relative to the viewport center so the
   * world point under the cursor stays stationary.
   */
  zoomAtOffset(offsetXPx: number, offsetYPx: number, deltaY: number, baseScalePxPerUnit: number): void {
    const prevScale = Math.max(1e-4, baseScalePxPerUnit * this.zoom);
    const worldX = this.centerX + offsetXPx / prevScale;
    const worldZ = this.centerZ + offsetYPx / prevScale;

    const factor = Math.exp(-deltaY * 0.0014);
    this.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, this.zoom * factor));

    const nextScale = Math.max(1e-4, baseScalePxPerUnit * this.zoom);
    this.centerX = worldX - offsetXPx / nextScale;
    this.centerZ = worldZ - offsetYPx / nextScale;
  }

  /** Returns the SVG viewBox covering the given viewport dimensions in world units. */
  computeViewBox(viewportWidthPx: number, viewportHeightPx: number, baseScalePxPerUnit: number): {
    minX: number;
    minZ: number;
    width: number;
    height: number;
  } {
    const scale = Math.max(1e-4, baseScalePxPerUnit * this.zoom);
    const width = viewportWidthPx / scale;
    const height = viewportHeightPx / scale;
    return {
      minX: this.centerX - width / 2,
      minZ: this.centerZ - height / 2,
      width,
      height,
    };
  }
}
