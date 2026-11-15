import { Vector3 } from 'three';
import { CryingCatDeathScreen } from '../presentation/CryingCatDeathScreen';

export interface VendorGrudgeRecord {
  vendorId: string;
  vendorName: string;
  grudgeLevel: number; // 0..100
  assassinationPending: boolean;
  stalkerActive: boolean;
  stalkerPosition: Vector3;
}

export interface VendorVengeanceCallbacks {
  onAssassinated?: (vendorId: string, respawnPoint: { x: number; y: number; z: number }) => void;
  onStalkerSpotted?: (vendorId: string, position: Vector3) => void;
}

/**
 * Client-Side Runtime for Vendor Grudges & Stalker Assassinations
 */
export class VendorVengeanceRuntime {
  private grudges = new Map<string, VendorGrudgeRecord>();
  private activeDeathScreen?: CryingCatDeathScreen;

  constructor(
    private uiParent: HTMLElement,
    private callbacks: VendorVengeanceCallbacks = {}
  ) {}

  public registerGrudge(
    vendorId: string,
    vendorName: string,
    grudgeLevel: number,
    assassinationPending = false
  ): void {
    try {
      this.grudges.set(vendorId, {
        vendorId,
        vendorName,
        grudgeLevel,
        assassinationPending,
        stalkerActive: assassinationPending,
        stalkerPosition: new Vector3(440, 0, 320) // Spawns near general store by default
      });
    } catch (err) {
      console.error('[VendorVengeanceRuntime] Error registering grudge:', err);
    }
  }

  public getGrudge(vendorId: string): VendorGrudgeRecord | undefined {
    return this.grudges.get(vendorId);
  }

  /**
   * Evaluates stalker ambush opportunities during game loop
   */
  public update(
    playerPosition: { x: number; y: number; z: number },
    isPlayerStationaryOrInMenu: boolean,
    delta: number
  ): void {
    if (this.activeDeathScreen?.isOpen) return;

    try {
      const pVec = new Vector3(playerPosition.x, playerPosition.y, playerPosition.z);

      for (const grudge of this.grudges.values()) {
        if (!grudge.assassinationPending || !grudge.stalkerActive) continue;

        // Advance stalker towards player
        const dist = grudge.stalkerPosition.distanceTo(pVec);
        if (dist > 1.1) {
          const moveDir = new Vector3().subVectors(pVec, grudge.stalkerPosition).normalize();
          const stalkerSpeed = 3.2; // Quick, quiet stalking step
          grudge.stalkerPosition.addScaledVector(moveDir, stalkerSpeed * delta);

          if (dist < 15.0 && Math.random() < 0.01) {
            this.callbacks.onStalkerSpotted?.(grudge.vendorId, grudge.stalkerPosition.clone());
          }
        } else if (isPlayerStationaryOrInMenu && dist <= 1.2) {
          // Instant Assassination Ambush!
          this.executeAssassination(grudge);
          break;
        }
      }
    } catch (err) {
      console.error('[VendorVengeanceRuntime] Error updating stalker logic:', err);
    }
  }

  /**
   * Execute assassination and trigger Crying Cat death screen
   */
  public executeAssassination(grudge: VendorGrudgeRecord): void {
    try {
      grudge.assassinationPending = false;
      grudge.stalkerActive = false;

      this.activeDeathScreen = new CryingCatDeathScreen(this.uiParent, {
        vendorName: grudge.vendorName,
        weapon: 'switchblade',
        onRespawn: spawnPoint => {
          this.activeDeathScreen = undefined;
          this.callbacks.onAssassinated?.(grudge.vendorId, spawnPoint);
        }
      });
    } catch (err) {
      console.error('[VendorVengeanceRuntime] Error executing assassination:', err);
    }
  }

  public dispose(): void {
    try {
      this.activeDeathScreen?.close();
      this.activeDeathScreen = undefined;
      this.grudges.clear();
    } catch (err) {
      console.error('[VendorVengeanceRuntime] Error disposing:', err);
    }
  }
}
