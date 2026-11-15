// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { WorldMapModal } from './WorldMapModal';

describe('WorldMapModal', () => {
  it('initializes in closed state and toggles open/close', () => {
    const parent = document.createElement('div');
    const modal = new WorldMapModal(parent, {
      getPlayerPosition: () => ({ x: 0, y: 0, z: 0 }),
      getPlayerHeading: () => 0,
      onWaypointChange: () => {}
    });

    expect(modal.open).toBe(false);
    modal.show();
    expect(modal.open).toBe(true);
    expect(parent.querySelector('.rdo-world-map-modal')).not.toBeNull();

    modal.close();
    expect(modal.open).toBe(false);
    expect(parent.querySelector('.rdo-world-map-modal')).toBeNull();
  });

  it('sets, updates, and clears custom waypoints', () => {
    const parent = document.createElement('div');
    let emittedWaypoint: any = null;
    const modal = new WorldMapModal(parent, {
      getPlayerPosition: () => ({ x: 100, y: 0, z: 200 }),
      getPlayerHeading: () => 0,
      onWaypointChange: (wp) => {
        emittedWaypoint = wp;
      }
    });

    modal.show();
    modal.setWaypoint(350, 450, 'Saloon Test');
    expect(modal.waypoint).toEqual({ x: 350, z: 450, label: 'Saloon Test' });
    expect(emittedWaypoint).toEqual({ x: 350, z: 450, label: 'Saloon Test' });

    modal.clearWaypoint();
    expect(modal.waypoint).toBeNull();
    expect(emittedWaypoint).toBeNull();
    modal.close();
  });
});
