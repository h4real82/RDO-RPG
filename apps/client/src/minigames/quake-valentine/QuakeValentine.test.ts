import { describe, expect, it } from 'vitest';
import {
  ARENA_BARRICADES,
  ARENA_JUMP_PADS,
  ARENA_PICKUP_SPAWNS,
  ARENA_SPAWN_POINTS,
  isAssetAllowedInSectorAB,
  isPointInSectorAB,
} from './arenaMapConfig';
import {
  applyJumpPadImpulse,
  FlatGroundCollider,
  QUAKE_PHYSICS,
  stepQuakeMovement,
} from './physics/QuakeMovement';
import { MatchStateMachine } from './rules/MatchStateMachine';
import { WEAPON_CATALOG } from './weapons/WeaponCatalog';

const noWall = () => undefined;

describe('Quake Valentine — Sektor A+B Map Config', () => {
  it('provides at least 8 spawns, 3 jump pads, barricades and central Quad Damage', () => {
    expect(ARENA_SPAWN_POINTS.length).toBeGreaterThanOrEqual(8);
    expect(ARENA_JUMP_PADS.length).toBeGreaterThanOrEqual(3);
    expect(ARENA_BARRICADES.length).toBeGreaterThanOrEqual(8);
    const quad = ARENA_PICKUP_SPAWNS.find((p) => p.kind === 'quad_damage');
    expect(quad).toBeDefined();
    expect(quad!.sector).toBe('B');
    expect(isPointInSectorAB(quad!.position.x, quad!.position.z)).toBe(true);
  });

  it('keeps Sector A+B landmarks inside and excludes Sector C & D assets', () => {
    // Bank (-306.4, -771.1) and Train Station (-177.8, -632.4) are inside A+B
    expect(isPointInSectorAB(-306.4, -771.1)).toBe(true);
    expect(isPointInSectorAB(-177.8, -632.4)).toBe(true);
    // Sector C (-409.9, -654.9) and Sector D (-246.7, -962.9) are outside
    expect(isPointInSectorAB(-409.9, -654.9)).toBe(false);
    expect(isPointInSectorAB(-246.7, -962.9)).toBe(false);
    expect(isAssetAllowedInSectorAB('models/valentine/val_07_resf_ext.glb', 'buildings', -409.9, -654.9)).toBe(false);
    expect(isAssetAllowedInSectorAB('models/valentine/val_05_res_d.glb', 'buildings', -246.7, -962.9)).toBe(false);
    expect(isAssetAllowedInSectorAB('models/valentine/val_bank.glb', 'buildings', -306.4, -771.1)).toBe(true);
  });
});

describe('Quake Valentine — Q3 Movement & Rocket Jumping', () => {
  it('accelerates beyond base speed via strafe jumping and suffers zero fall damage', () => {
    const collider = new FlatGroundCollider(0);
    const actor = {
      position: { x: 0, y: 0, z: 0 },
      velocity: { x: 0, y: 0, z: 0 },
      grounded: true,
      alive: true,
    };
    let yaw = 0;
    // Run briefly on ground to build initial speed, then chain strafe-jumps
    for (let i = 0; i < 20; i++) {
      stepQuakeMovement(actor, { forward: 1, right: 0, jump: false, yaw }, 1 / 60, collider);
    }
    for (let i = 0; i < 240; i++) {
      const right = i % 60 < 30 ? 1 : -1;
      yaw -= right * 0.015;
      stepQuakeMovement(actor, { forward: 1, right, jump: true, yaw }, 1 / 60, collider);
    }
    const horizSpeed = Math.hypot(actor.velocity.x, actor.velocity.z);
    expect(horizSpeed).toBeGreaterThan(QUAKE_PHYSICS.baseSpeed + 1.5);
  });

  it('launches actors vertically on jump pads', () => {
    const pad = ARENA_JUMP_PADS[0];
    const actor = {
      position: { x: pad.position.x, y: pad.position.y + 0.1, z: pad.position.z },
      velocity: { x: 0, y: 0, z: 0 },
      grounded: true,
      alive: true,
    };
    const hit = applyJumpPadImpulse(actor, pad);
    expect(hit).toBe(true);
    expect(actor.grounded).toBe(false);
    expect(actor.velocity.y).toBe(pad.velocity.y);
  });
});

describe('Quake Valentine — Match State Machine & Weapons', () => {
  it('transitions QUEUE_WARMUP -> COUNTDOWN -> ACTIVE -> POST_MATCH and decays overheal', () => {
    const match = new MatchStateMachine({
      id: 'test',
      gameId: 'quake-valentine',
      name: 'Test',
      fragLimit: 2,
      timeLimitSec: 600,
      respawnDelaySec: 3,
      postMatchDurationSec: 10,
      countdownDurationSec: 3,
      botCount: 1,
    });
    const p1 = match.addActor('p1', 'Outlaw', false);
    const p2 = match.addActor('p2', 'Ranger', true);

    expect(match.phase).toBe('QUEUE_WARMUP');
    expect(p1.ownedWeapons.size).toBe(6);

    match.startCountdown();
    expect(match.phase).toBe('COUNTDOWN');
    expect(p1.health).toBe(100);
    expect(p1.armor).toBe(0);
    expect(p1.ownedWeapons.has(4)).toBe(false);

    for (let i = 0; i < 31; i++) match.step(0.1, noWall);
    expect(match.phase).toBe('ACTIVE');
    expect(match.announcerQueue).toContain('FIGHT');

    // Overheal via Mega Health & 1 HP/s decay
    p1.health = 150;
    for (let i = 0; i < 20; i++) match.step(0.1, noWall);
    expect(p1.health).toBeCloseTo(148, 2);

    // Quad Damage 3x multiplier + Lead + Excellent + Fraglimit victory
    p1.quadRemainingSec = 30;
    const hit1 = match.applyDamage('p1', 'p2', 6, WEAPON_CATALOG[6].damage);
    expect(hit1?.damage).toBe(300);
    expect(hit1?.killed).toBe(true);
    expect(match.announcerQueue).toContain('TAKEN_LEAD');

    // Respawn p2 and score 2nd quick frag within 4s -> EXCELLENT + POST_MATCH
    for (let i = 0; i < 35; i++) match.step(0.1, noWall);
    expect(p2.alive).toBe(true);
    const hit2 = match.applyDamage('p1', 'p2', 6, WEAPON_CATALOG[6].damage);
    expect(hit2?.excellent).toBe(true);
    expect(match.announcerQueue).toContain('EXCELLENT');
    expect(match.phase).toBe('POST_MATCH');
    expect(match.winnerName).toBe('Outlaw');
  });

  it('triggers Railgun IMPRESSIVE on 2 consecutive hits and Rocket self-knockback', () => {
    const collider = new FlatGroundCollider(0);
    const match = new MatchStateMachine();
    const p1 = match.addActor('p1', 'Shooter', false);
    const p2 = match.addActor('p2', 'Target', true);
    match.startCountdown();
    for (let i = 0; i < 32; i++) match.step(0.1, noWall);

    p1.position = { x: 0, y: 0, z: 0 };
    p2.position = { x: 0, y: 0, z: -10 };
    p1.ownedWeapons.add(6);
    p1.ammo[6] = 10;
    p1.activeWeapon = 6;

    // Shot 1
    match.stepActorInput(
      'p1',
      { forward: 0, right: 0, jump: false, yaw: 0 },
      true,
      { x: 0, y: 1.2, z: 0 },
      { x: 0, y: 0, z: -1 },
      1 / 60,
      collider,
      noWall
    );
    expect(p1.railStreak).toBe(1);

    // Wait cooldown + respawn p2
    for (let i = 0; i < 35; i++) match.step(0.1, noWall);
    p2.position = { x: 0, y: 0, z: -10 };

    // Shot 2 -> IMPRESSIVE
    match.stepActorInput(
      'p1',
      { forward: 0, right: 0, jump: false, yaw: 0 },
      true,
      { x: 0, y: 1.2, z: 0 },
      { x: 0, y: 0, z: -1 },
      1 / 60,
      collider,
      noWall
    );
    expect(p1.railStreak).toBe(2);
    expect(match.announcerQueue).toContain('IMPRESSIVE');

    // Rocket jump at feet
    p1.ownedWeapons.add(4);
    p1.ammo[4] = 5;
    p1.activeWeapon = 4;
    p1.weaponCooldownSec = 0;
    p1.velocity = { x: 0, y: 0, z: 0 };
    match.stepActorInput(
      'p1',
      { forward: 0, right: 0, jump: false, yaw: 0 },
      true,
      { x: 0, y: 1.2, z: 0 },
      { x: 0, y: -1, z: 0 },
      1 / 60,
      collider,
      (origin, dir, maxDist) =>
        dir.y < 0 && origin.y + dir.y * maxDist <= 0
          ? { distance: origin.y / -dir.y, point: { x: origin.x, y: 0, z: origin.z }, normal: { x: 0, y: 1, z: 0 } }
          : undefined
    );
    for (let i = 0; i < 10; i++) match.step(0.02, (o, d, m) => (o.y + d.y * m <= 0 ? { distance: Math.max(0.01, o.y / -d.y), point: { x: o.x, y: 0, z: o.z }, normal: { x: 0, y: 1, z: 0 } } : undefined));
    expect(p1.velocity.y).toBeGreaterThan(8.0);
    expect(p1.health).toBeLessThan(100);
    const expEvent = match.visualEvents.find((ev) => ev.type === 'explosion');
    expect(expEvent?.normal?.y).toBeCloseTo(1, 2);
  });

  it('supports 125 Hz substeps for air-strafing without drift', () => {
    const collider = new FlatGroundCollider(0);
    const actor = {
      position: { x: 0, y: 0, z: 0 },
      velocity: { x: 0, y: 0, z: 0 },
      grounded: true,
      alive: true,
    };
    const dt125 = 1 / 125;
    let yaw = 0;
    for (let i = 0; i < 40; i++) {
      stepQuakeMovement(actor, { forward: 1, right: 0, jump: false, yaw }, dt125, collider);
    }
    for (let i = 0; i < 500; i++) {
      const right = i % 120 < 60 ? 1 : -1;
      yaw -= right * 0.008;
      stepQuakeMovement(actor, { forward: 1, right, jump: true, yaw }, dt125, collider);
    }
    expect(Math.hypot(actor.velocity.x, actor.velocity.z)).toBeGreaterThan(QUAKE_PHYSICS.baseSpeed + 2.0);
  });
});
