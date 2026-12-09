import test from 'node:test';
import assert from 'node:assert/strict';
import { projectNpcTrack, TACTICAL_NPC_PATROLS, type NpcTrack } from '@rdo-rpg/shared';
import { TacticalNpcProjection } from './TacticalNpcProjection';

const route = TACTICAL_NPC_PATROLS[0];

test('room tracks move, rest, pause, despawn and expire using room time', () => {
  let now = 1_000;
  const projection = new TacticalNpcProjection([route], () => now);
  const initial = projection.tick()[0];
  assert.equal(initial.op, 'upsert');
  now += 1_000;
  assert.deepEqual(projection.tick(), []);
  const moving = projectNpcTrack(initial.entry as NpcTrack, route, now);
  assert.equal(moving?.action, 'patrol');
  assert.notDeepEqual(moving?.pose, (initial.entry as NpcTrack).pose);
  now += 9_000;
  const rest = projection.tick()[0];
  assert.equal(rest.op, 'upsert');
  assert.equal((rest.entry as NpcTrack).action, 'idle');
  assert.equal((rest.entry as NpcTrack).segmentIndex, undefined);
  assert.equal(projectNpcTrack(rest.entry as NpcTrack, route, (rest.entry as NpcTrack).expiresAtMs), undefined);
  assert.deepEqual(projection.tick(() => false), [{ op: 'remove', id: route.npcId }]);
  assert.deepEqual(projection.tick(() => false), []);
  now += 1_000;
  const restarted = projection.tick()[0];
  assert.equal(restarted.op, 'upsert');
  assert.deepEqual((restarted.entry as NpcTrack).pose, (initial.entry as NpcTrack).pose);
  assert.deepEqual(projection.tick(() => false), [{ op: 'remove', id: route.npcId }]);
});

test('late join and reconnect read the running track; another room has its own epoch', () => {
  let timeA = 10_000;
  let timeB = 85_000;
  const a = new TacticalNpcProjection([route], () => timeA);
  const b = new TacticalNpcProjection([route], () => timeB);
  a.tick();
  b.tick();
  timeA += 4_000;
  timeB += 1_000;
  const lateJoin = a.snapshot()[0];
  const reconnect = a.snapshot()[0];
  assert.deepEqual(lateJoin, reconnect);
  assert.notDeepEqual(lateJoin.pose, b.snapshot()[0].pose);
  assert.equal(lateJoin.serverTimeMs, timeA);
  assert.equal(b.snapshot()[0].serverTimeMs, timeB);
  timeA = lateJoin.expiresAtMs;
  assert.deepEqual(a.snapshot(), []);
});
