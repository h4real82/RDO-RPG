// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Vector3 } from 'three';
import { VendorVengeanceRuntime } from './VendorVengeanceRuntime';
import { CryingCatDeathScreen } from '../presentation/CryingCatDeathScreen';

describe('VendorVengeanceRuntime & CryingCatDeathScreen', () => {
  let root: HTMLElement;

  beforeEach(() => {
    root = document.createElement('div');
    document.body.appendChild(root);
  });

  it('stalker advances towards player when assassination is pending and triggers assassination when in range', () => {
    const onAssassinated = vi.fn();
    const runtime = new VendorVengeanceRuntime(root, { onAssassinated });

    // Register general store clerk vendetta
    runtime.registerGrudge('general_store_clerk', 'Krämer McAllister', 100, true);

    const grudge = runtime.getGrudge('general_store_clerk')!;
    expect(grudge.assassinationPending).toBe(true);
    expect(grudge.stalkerActive).toBe(true);

    // Initial position is (440, 0, 320)
    // Place player at (441, 0, 320) -> distance ~ 1.0m
    const playerPos = { x: 441, y: 0, z: 320 };

    // Player stationary / in minigame
    runtime.update(playerPos, true, 0.1);

    expect(grudge.assassinationPending).toBe(false);
    expect(grudge.stalkerActive).toBe(false);

    // Verify death screen exists in DOM
    const deathScreen = root.querySelector('.rdo-death-screen');
    expect(deathScreen).not.toBeNull();
    expect(deathScreen?.textContent).toContain('DU WURDEST VOM BETROGENEN KRÄMER GERICHTET');
    expect(deathScreen?.textContent).toContain('Krämer McAllister');

    runtime.dispose();
  });

  it('CryingCatDeathScreen triggers onRespawn with graveyard/church coordinates', () => {
    const onRespawn = vi.fn();
    const screen = new CryingCatDeathScreen(root, {
      vendorName: 'Butcher Bob',
      weapon: 'switchblade',
      onRespawn
    });

    expect(screen.isOpen).toBe(true);

    // Call respawn directly
    screen.respawn();
    expect(screen.isOpen).toBe(false);
    expect(onRespawn).toHaveBeenCalled();

    const spawnArg = onRespawn.mock.calls[0][0];
    expect(spawnArg).toHaveProperty('x');
    expect(spawnArg).toHaveProperty('y');
    expect(spawnArg).toHaveProperty('z');
  });
});
