// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
import { FOOT_KEYS, footControlGuide } from './FootControls';
import { InteractionRuntime } from '../interaction/InteractionRuntime';
import { Hud } from '../presentation/Hud';

it('uses a changed interaction binding for input, HUD and the guide', () => {
  const original = FOOT_KEYS.interact;
  Reflect.set(FOOT_KEYS, 'interact', 'j');
  const root = document.createElement('div');
  const hud = new Hud(root, false);
  try {
    const poi = { id: 'test-table', category: 'game' };
    const onInteract = vi.fn();
    const runtime = new InteractionRuntime({ getActivePoi: () => poi, menu: undefined, onInteract });
    runtime.handleKey(new KeyboardEvent('keydown', { key: original }));
    expect(onInteract).not.toHaveBeenCalled();
    runtime.handleKey(new KeyboardEvent('keydown', { key: 'J' }));
    expect(onInteract.mock.calls).toEqual([[poi]]);

    hud.update({ x: 0, y: 0, z: 0 }, 'Spieltisch');
    expect(root.querySelector('aside')?.textContent).toContain('J: Interagieren');
    expect(footControlGuide()).toContainEqual({
      keys: 'J',
      description: 'Mit Figuren, Gegenständen und Spielorten interagieren. Am eigenen Pferd auf- oder absteigen.',
    });
  } finally {
    hud.dispose();
    Reflect.set(FOOT_KEYS, 'interact', original);
  }
});
