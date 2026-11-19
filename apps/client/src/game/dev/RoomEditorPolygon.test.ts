import { describe, expect, it } from 'vitest';
import {
  createFloorGeometry,
  isPointInPolygon,
  isPointInPolygonWithHoles,
  splitWallSegment,
  generateWallCollisionBoxes,
} from './EditorPolygonHelper';

describe('Editor Polygon & Wall Helper (M2)', () => {
  it('creates ShapeGeometry with holes and valid UV coordinates', () => {
    const footprint: [number, number][] = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ];
    const hole: [number, number][] = [
      [2, 2],
      [4, 2],
      [4, 4],
      [2, 4],
    ];

    const geom = createFloorGeometry(footprint, [hole]);
    expect(geom).toBeDefined();

    const uv = geom.getAttribute('uv');
    expect(uv).toBeDefined();
    expect(uv.count).toBeGreaterThan(0);

    // Alle UVs müssen im Intervall [0, 1] liegen
    for (let i = 0; i < uv.count; i++) {
      expect(uv.getX(i)).toBeGreaterThanOrEqual(-0.01);
      expect(uv.getX(i)).toBeLessThanOrEqual(1.01);
      expect(uv.getY(i)).toBeGreaterThanOrEqual(-0.01);
      expect(uv.getY(i)).toBeLessThanOrEqual(1.01);
    }
  });

  it('determines point containment with staircase hole exclusion', () => {
    const floor: [number, number][] = [
      [-330, -780],
      [-310, -780],
      [-310, -750],
      [-330, -750],
    ];
    // Treppenloch
    const stairHole: [number, number][] = [
      [-318, -772],
      [-315, -772],
      [-315, -764],
      [-318, -764],
    ];

    // Punkt mitten im Flur (begehbar)
    const walkablePoint: [number, number] = [-322, -768];
    expect(isPointInPolygonWithHoles(walkablePoint, floor, [stairHole])).toBe(true);

    // Punkt genau im Treppenloch (nicht begehbar!)
    const holePoint: [number, number] = [-316.5, -768];
    expect(isPointInPolygon(holePoint, floor)).toBe(true);
    expect(isPointInPolygon(holePoint, stairHole)).toBe(true);
    expect(isPointInPolygonWithHoles(holePoint, floor, [stairHole])).toBe(false);

    // Punkt außerhalb des Raums
    const outsidePoint: [number, number] = [-340, -790];
    expect(isPointInPolygonWithHoles(outsidePoint, floor, [stairHole])).toBe(false);
  });

  it('splits wall segment at arbitrary intersection cleanly', () => {
    const wall = {
      id: 'hotel-hall-wall',
      start: [0, 0] as [number, number],
      end: [10, 0] as [number, number],
      thickness: 0.15,
      height: 2.65,
      openings: [
        {
          id: 'door-1',
          type: 'door' as const,
          offset: 2,
          width: 1.2,
          sill: 0,
          height: 2.1,
        },
      ],
    };

    const [part1, part2] = splitWallSegment(wall, [6, 0]);
    expect(part1.id).toBe('hotel-hall-wall-part1');
    expect(part2.id).toBe('hotel-hall-wall-part2');

    expect(part1.start).toEqual([0, 0]);
    expect(part1.end).toEqual([6, 0]);
    expect(part2.start).toEqual([6, 0]);
    expect(part2.end).toEqual([10, 0]);

    // Die Tür bei Offset 2 gehört zu Teil 1
    expect(part1.openings).toHaveLength(1);
    expect(part2.openings).toHaveLength(0);
  });

  it('omits collision at door openings to ensure barrier-free passage', () => {
    const wallWithDoor = {
      id: 'bedroom-door-wall',
      start: [0, 0] as [number, number],
      end: [6, 0] as [number, number],
      thickness: 0.15,
      height: 2.65,
      openings: [
        {
          id: 'doorway',
          type: 'door' as const,
          offset: 2.0,
          width: 1.2,
          sill: 0,
          height: 2.1,
        },
      ],
    };

    const floorY = 118.0;
    const boxes = generateWallCollisionBoxes(wallWithDoor, floorY);

    // Es muss Wandquader vor und nach der Tür geben, sowie evtl. einen Quader über dem Türsturz,
    // aber KEINEN Quader auf Spielerhöhe an der Türöffnung (x: 2.0 bis 3.2, y: 118.0 bis 120.1)
    expect(boxes.length).toBeGreaterThanOrEqual(2);

    for (const box of boxes) {
      // Wenn eine Box im Türbereich (Zentrum x ~ 2.6) liegt, muss sie über dem Sturz (y > 118 + 2.1) sein!
      if (box.center.x > 2.0 && box.center.x < 3.2) {
        expect(box.center.y - box.size.y / 2).toBeGreaterThanOrEqual(floorY + 2.0);
      }
    }
  });
});
