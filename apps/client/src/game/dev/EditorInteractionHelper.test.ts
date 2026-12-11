import { describe, expect, it } from 'vitest';
import {
  ALLOWED_ACTION_IDS,
  ALLOWED_PLAYBOOK_IDS,
  validateInteraction,
  computeApproachAnchor,
  createDefaultInteraction,
} from './EditorInteractionHelper';

describe('EditorInteractionHelper (Milestone M3 / Paket P4)', () => {
  it('contains expected allowed actions and playbooks', () => {
    expect(ALLOWED_ACTION_IDS).toContain('hotel-wardrobe-open');
    expect(ALLOWED_ACTION_IDS).toContain('hotel-bed-use');
    expect(ALLOWED_ACTION_IDS).toContain('hotel-bath-wash');
    expect(ALLOWED_ACTION_IDS).toContain('hotel-whirlpool-use');
    expect(ALLOWED_ACTION_IDS).toContain('hotel-trophy-inspect');
    expect(ALLOWED_ACTION_IDS).toContain('hotel-herbs-inspect');
    expect(ALLOWED_PLAYBOOK_IDS).toContain('open_container');
    expect(ALLOWED_PLAYBOOK_IDS).toContain('rest_bed');
    expect(ALLOWED_PLAYBOOK_IDS).toContain('inspect_prop');
  });

  it('validates a schema-compliant interaction with allowed action and playbook', () => {
    const interaction = createDefaultInteraction(
      'deluxe-wardrobe',
      'hotel-wardrobe-open',
      'Kleiderschrank öffnen',
      { x: 5, y: 118.4, z: 4.8 },
      { x: 1.6, y: 2.2, z: 0.8 },
      0,
      118.4,
      'open_container',
    );

    const validation = validateInteraction(interaction);
    expect(validation.valid).toBe(true);
    expect(validation.errors).toHaveLength(0);
  });

  it('rejects unallowed action IDs and playbooks', () => {
    const invalidAction = createDefaultInteraction(
      'obj-1',
      // @ts-expect-error test unallowed action
      'forbidden-teleport-hack',
      'Teleport',
      { x: 0, y: 0, z: 0 },
      { x: 1, y: 1, z: 1 },
    );
    const result1 = validateInteraction(invalidAction);
    expect(result1.valid).toBe(false);
    expect(result1.errors.some((e) => e.includes('nicht in der Allowlist'))).toBe(true);

    const invalidPlaybook = createDefaultInteraction(
      'obj-2',
      'hotel-wardrobe-open',
      'Schrank',
      { x: 0, y: 0, z: 0 },
      { x: 1, y: 1, z: 1 },
      0,
      0,
      // @ts-expect-error test unallowed playbook
      'arbitrary_code_exec',
    );
    const result2 = validateInteraction(invalidPlaybook);
    expect(result2.valid).toBe(false);
    expect(result2.errors.some((e) => e.includes('nicht in der Allowlist zulässiger Playbooks'))).toBe(true);
  });

  it('strictly blocks dangerous script injections (eval, script, Function)', () => {
    const malicious1 = {
      id: 'i-hack',
      actionId: 'hotel-wardrobe-open',
      label: '<script>alert("pwned")</script>',
      triggerGeometry: { type: 'radius', position: { x: 0, y: 0, z: 0 }, radius: 1, height: 2 },
      entryArea: { footprint: [[0, 0], [1, 0], [1, 1], [0, 1]], floorY: 0 },
      approachAnchor: { position: { x: 0, y: 0, z: 1 }, yaw: 0, tolerance: 0.35 },
      parameters: {},
    };
    const res1 = validateInteraction(malicious1);
    expect(res1.valid).toBe(false);
    expect(res1.errors.some((e) => e.includes('Sicherheits-Gate'))).toBe(true);

    const malicious2 = {
      id: 'i-eval',
      actionId: 'hotel-wardrobe-open',
      label: 'Harmless Label',
      triggerGeometry: { type: 'radius', position: { x: 0, y: 0, z: 0 }, radius: 1, height: 2 },
      entryArea: { footprint: [[0, 0], [1, 0], [1, 1], [0, 1]], floorY: 0 },
      approachAnchor: { position: { x: 0, y: 0, z: 1 }, yaw: 0, tolerance: 0.35 },
      parameters: { hook: 'javascript:eval(localStorage.getItem("token"))' },
    };
    const res2 = validateInteraction(malicious2);
    expect(res2.valid).toBe(false);
    expect(res2.errors.some((e) => e.includes('Sicherheits-Gate'))).toBe(true);
  });

  it('computes approachAnchor strictly separated from object center at floor height with frontal yaw', () => {
    const position = { x: 10, y: 120, z: 20 };
    const size = { x: 2, y: 1.5, z: 1 }; // depth = 1
    const yaw = 0; // facing +Z

    const anchor = computeApproachAnchor({
      position,
      size,
      yaw,
      floorY: 119.5,
      distanceOffset: 0.6,
      tolerance: 0.25,
    });

    // In local +Z, forward distance = 1/2 + 0.6 = 1.1
    // X = 10, Z = 20 + 1.1 = 21.1
    expect(anchor.position.x).toBeCloseTo(10);
    expect(anchor.position.z).toBeCloseTo(21.1);
    // Height must be floorY
    expect(anchor.position.y).toBe(119.5);
    // Facing yaw towards object: opposite to object yaw
    expect(anchor.yaw).toBeCloseTo(Math.PI);
    expect(anchor.tolerance).toBe(0.25);

    // Distance between object center and approach anchor must be strictly > 0
    const dist = Math.hypot(anchor.position.x - position.x, anchor.position.z - position.z);
    expect(dist).toBeGreaterThan(1.0);
  });
});
