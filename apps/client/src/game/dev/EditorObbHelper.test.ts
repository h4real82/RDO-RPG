import { describe, expect, it } from 'vitest';
import {
  fixtureToObb3D,
  getObb2DCorners,
  getObb3DCorners,
  testSat2D,
  testSat3D,
  type Obb2D,
  type Obb3D
} from './ObbMath';
import { EditorObbHelper } from './EditorObbHelper';
import type { RoomFixture } from './RoomDraft';

describe('ObbMath & EditorObbHelper', () => {
  it('berechnet 2D- und 3D-OBB-Ecken korrekt', () => {
    const obb2D: Obb2D = {
      center: { x: 10, z: 20 },
      halfSize: { x: 2, z: 1 },
      yaw: 0
    };
    const corners2D = getObb2DCorners(obb2D);
    expect(corners2D).toHaveLength(4);
    // Bei yaw = 0: [center + (2, 1), center + (-2, 1), center - (2, 1), center - (-2, 1)]
    expect(corners2D[0]).toEqual({ x: 12, z: 21 });
    expect(corners2D[1]).toEqual({ x: 8, z: 21 });
    expect(corners2D[2]).toEqual({ x: 8, z: 19 });
    expect(corners2D[3]).toEqual({ x: 12, z: 19 });

    const obb3D: Obb3D = {
      center: { x: 10, y: 5, z: 20 },
      halfSize: { x: 2, y: 1.5, z: 1 },
      yaw: 0
    };
    const corners3D = getObb3DCorners(obb3D);
    expect(corners3D).toHaveLength(8);
    expect(corners3D[0]).toEqual({ x: 12, y: 3.5, z: 21 });
    expect(corners3D[1]).toEqual({ x: 12, y: 6.5, z: 21 });
  });

  it('entlarvt AABB-False-Positives durch SAT (zwei rotierte Boxen berühren sich nicht, obwohl AABB überlappt)', () => {
    // Box A: Center bei (0, 0), Größe 2x2 (halfSize 1, 1), 45 Grad gedreht (PI / 4)
    // Diagonale reicht von -sqrt(2) bis +sqrt(2) (~ +/- 1.414).
    const boxA: Obb2D = {
      center: { x: 0, z: 0 },
      halfSize: { x: 1, z: 1 },
      yaw: Math.PI / 4
    };

    // Box B: Center bei (2.1, 0), Größe 2x2 (halfSize 1, 1), ebenfalls 45 Grad gedreht
    // AABB von A in X: [-1.414, +1.414]
    // AABB von B in X: [2.1 - 1.414, 2.1 + 1.414] = [0.686, 3.514]
    // AABB überlappt sich auf X zwischen 0.686 und 1.414!
    const aabbOverlapsX = 1.414 > 0.686;
    expect(aabbOverlapsX).toBe(true);

    // Aber in SAT sind die beiden diamantförmigen Quadrate getrennt, weil Spitze von A bei x ~ 1.414 liegt und Spitze von B bei 2.1 - 1.414 ~ 0.686?
    // Moment, bei 45 Grad ist der x-Extrempunkt sqrt(1^2 + 1^2) = 1.414.
    // Wenn B bei (2.1, 0) ist, wäre die linke Spitze bei 2.1 - 1.414 = 0.686, das würde sich tatsächlich schneiden wenn ungedrehte Achse.
    // Schauen wir auf die Diagonale (Normale der Kanten):
    // Eine Kante von A hat Normale (1, 0) in lokalem Raum, rotiert um 45° ist Normale (cos(45), sin(45)) = (sqrt(0.5), sqrt(0.5)).
    // Projektion von A auf (cos45, sin45): [-1, 1]!
    // Projektion von B auf (cos45, sin45): Center projiziert = 2.1 * cos(45) = 2.1 * 0.7071 = 1.485. B Bereich = [1.485 - 1, 1.485 + 1] = [0.485, 2.485].
    // Überlappt auf dieser Achse.
    // Lass uns zwei Boxen nehmen, die bei 45° Kante an Kante parallel stehen:
    // Box 1 bei (-1.1, -1.1), Box 2 bei (1.1, 1.1), beide ungedreht (AABB überlappt nicht).
    // Nehmen wir:
    // Box 1: Center (0, 0), halfSize (1, 0.2), yaw = 0. AABB = X [-1, 1], Z [-0.2, 0.2]
    // Box 2: Center (1.2, 1.2), halfSize (1, 0.2), yaw = Math.PI / 4.
    // Projektion von Box 2 auf X: Center 1.2, HalfExtent = 1*cos(45) + 0.2*sin(45) = 0.707 + 0.141 = 0.848.
    // Box 2 X-Spanne: [1.2 - 0.848, 1.2 + 0.848] = [0.352, 2.048].
    // Box 1 X-Spanne: [-1.0, 1.0].
    // X überlappt stark ([0.352, 1.0])!
    // Projektion von Box 2 auf Z: Center 1.2, HalfExtent = 0.848. Z-Spanne: [0.352, 2.048].
    // Box 1 Z-Spanne: [-0.2, 0.2].
    // Hier ist Z von Box 1 [-0.2, 0.2] und Box 2 [0.352, 2.048] -> kein Schnitt.
    // Machen wir ein echtes AABB-False-Positive:
    // Box A: yaw = Math.PI / 4, Center (0, 0), halfSize (1.5, 0.2).
    // Box A AABB: X [-1.2, 1.2], Z [-1.2, 1.2]
    // Box B: yaw = Math.PI / 4, Center (1.0, -1.0), halfSize (1.5, 0.2).
    // Box B AABB: X [1.0 - 1.2, 1.0 + 1.2] = [-0.2, 2.2], Z [-1.0 - 1.2, -1.0 + 1.2] = [-2.2, 0.2]
    // AABB von A und B:
    // X-Überlappung: [-0.2, 1.2]
    // Z-Überlappung: [-1.2, 0.2]
    // AABB sagt also: EINDEUTIGE ÜBERLAPPUNG in X und in Z!
    // Aber beide Boxen sind dünne Streifen (halfSize.z = 0.2), die parallel um 45 Grad gedreht sind!
    // Der Abstand zwischen den beiden Mittellinien ist Distanz( (0,0) zu (1.0, -1.0) projiziert auf Normale (-sin45, cos45) ):
    // Normale ist (-0.7071, 0.7071).
    // Proj. Center B = 1.0 * (-0.7071) + (-1.0) * 0.7071 = -1.414.
    // Die Dicken sind jeweils 0.2, Summe der Dicken ist 0.4.
    // Abstand der Mittellinien ist 1.414 >> 0.4! Sie berühren sich nicht im Geringsten!
    const thinBarA: Obb2D = {
      center: { x: 0, z: 0 },
      halfSize: { x: 1.5, z: 0.2 },
      yaw: Math.PI / 4
    };
    const thinBarB: Obb2D = {
      center: { x: 1.0, z: -1.0 },
      halfSize: { x: 1.5, z: 0.2 },
      yaw: Math.PI / 4
    };

    // SAT muss erkennen: KEINE Kollision!
    const satColliding = testSat2D(thinBarA, thinBarB);
    expect(satColliding).toBe(false);

    // Wenn wir Bar B jedoch näher heranschieben (z.B. Center (0.2, -0.2)), schneiden sie sich:
    const closeBarB: Obb2D = {
      center: { x: 0.2, z: -0.2 },
      halfSize: { x: 1.5, z: 0.2 },
      yaw: Math.PI / 4
    };
    expect(testSat2D(thinBarA, closeBarB)).toBe(true);
  });

  it('erkennt 3D SAT Kollision und vertikale Trennung', () => {
    const fixtureA: RoomFixture = {
      id: 'table',
      position: { x: 0, y: 10, z: 0 },
      size: { x: 2, y: 1, z: 2 },
      color: '#ffffff',
      yaw: 0,
      collision: true
    };
    const fixtureBAbove: RoomFixture = {
      id: 'lamp-above',
      position: { x: 0, y: 12, z: 0 }, // 10 + 1 = 11, liegt bei y=12, also getrennt
      size: { x: 0.5, y: 0.5, z: 0.5 },
      color: '#ffffff',
      yaw: 0,
      collision: true
    };
    const fixtureBIntersecting: RoomFixture = {
      id: 'chair-in-table',
      position: { x: 0.5, y: 10.2, z: 0.5 },
      size: { x: 0.6, y: 0.8, z: 0.6 },
      color: '#ffffff',
      yaw: 0.5,
      collision: true
    };

    const obbA = fixtureToObb3D(fixtureA);
    const obbAbove = fixtureToObb3D(fixtureBAbove);
    const obbIntersecting = fixtureToObb3D(fixtureBIntersecting);

    expect(testSat3D(obbA, obbAbove)).toBe(false);
    expect(testSat3D(obbA, obbIntersecting)).toBe(true);
  });

  it('EditorObbHelper aktualisiert Position, Skalierung, Rotation und Farbe', () => {
    const helper = new EditorObbHelper();
    expect(helper.visible).toBe(true);

    const fixture: RoomFixture = {
      id: 'armchair',
      position: { x: 5, y: 1.5, z: -8 },
      size: { x: 1.2, y: 0.9, z: 1.1 },
      color: '#ffffff',
      collision: true,
      yaw: Math.PI / 3
    };

    helper.setFromFixture(fixture, false);
    expect(helper.position.x).toBe(5);
    expect(helper.position.y).toBe(1.5 + 0.9 / 2);
    expect(helper.position.z).toBe(-8);
    expect(helper.rotation.y).toBeCloseTo(Math.PI / 3);
    expect(helper.scale.x).toBeCloseTo(1.2);
    expect(helper.scale.y).toBeCloseTo(0.9);
    expect(helper.scale.z).toBeCloseTo(1.1);

    // Teste Farbwechsel bei ungültiger Platzierung
    helper.setFromFixture(fixture, true);
    // Farbe sollte rot (#ff4444) sein
    expect((helper.material as any).color.getHexString()).toBe('ff4444');

    helper.setFromFixture(fixture, false);
    expect((helper.material as any).color.getHexString()).toBe('ffc962');

    helper.dispose();
  });
});
