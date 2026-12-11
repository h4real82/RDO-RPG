import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { walkKeys } from './lib/wasd-input-driver.mjs';

const screenshotDir = process.argv[2];
const baseUrl = process.argv[3] ?? 'http://127.0.0.1:4178';
const requestedIds = process.argv.slice(4);
const buildingIds = requestedIds.length ? requestedIds : ['bank', 'val-01-aucbarns-barn2'];
if (!screenshotDir) throw new Error('Usage: node scripts/e2e-rdo6-batch.mjs <screenshot-directory> [client-url] [building-id ...]');

await mkdir(screenshotDir, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/editor/targets/*/published', route => route.fulfill({ json: { published: false } }));
  await page.goto(new URL('/map-preview.html', baseUrl).href);
  await page.locator('[data-game-ready=true]').waitFor({ timeout: 90000 });

  const exit = page.getByRole('button', { name: 'Gebäude verlassen' });
  for (const id of buildingIds) {
    console.log(`Checking ${id}`);
    const useWasd = id === 'val-07-resf-ext';
    const room = await page.evaluate(async ({ id, useWasd }) => {
      const api = window.__rdoPreview;
      const building = api.getBuildingLayouts().find(candidate => candidate.id === id);
      const ground = building?.floors.find(floor => floor.id === 'ground');
      if (!ground) throw new Error(`${id} has no registered ground floor`);
      const { layout } = ground;
      const { x, z, width, floorY, front, frontDirection, doorX, rampLow, rampStart, yaw = 0 } = layout;
      const world = (px, y, pz) => ({
        x: x + (px - x) * Math.cos(yaw) + (pz - z) * Math.sin(yaw),
        y,
        z: z - (px - x) * Math.sin(yaw) + (pz - z) * Math.cos(yaw),
      });
      // Start on the porch or ramp within reach of the doorway.
      const start = useWasd
        ? world(doorX, rampLow, rampStart + frontDirection * 0.6)
        : world(doorX, floorY, front + frontDirection * 0.85);
      const door = world(doorX, floorY + 1, front);
      const inside = world(doorX, floorY, front - frontDirection * 0.85);
      api.teleport(start);
      await api.waitForChunks();
      // Open barns have no perimeter walls. Test an upright fixture that cannot
      // be stepped over, accounting for its orientation within the room.
      const fixture = layout.openPerimeter && layout.fixtures.find(item => item.collision && item.size.y >= 0.5);
      if (layout.openPerimeter && !fixture) throw new Error(`${id} has no upright collision fixture`);
      const fixtureHalfWidth = fixture
        ? (fixture.size.x * Math.abs(Math.cos(fixture.yaw ?? 0)) + fixture.size.z * Math.abs(Math.sin(fixture.yaw ?? 0))) / 2
        : 0;
      const wall = fixture
        ? api.probeMove(
          world(fixture.position.x - fixtureHalfWidth - 0.6, floorY, fixture.position.z),
          world(fixture.position.x, floorY, fixture.position.z),
        )
        : api.probeMove(world(x - width / 2 + 0.6, floorY, z), world(x - width / 2 - 0.6, floorY, z));
      const landings = layout.porch
        ? layout.porch.stairs.filter(stair => !stair.role).map(({ from, to }) => {
          const dx = from.x - to.x;
          const dz = from.z - to.z;
          const length = Math.hypot(dx, dz);
          return world(from.x + dx / length * 0.6, from.y, from.z + dz / length * 0.6);
        })
        : [world(doorX, rampLow, rampStart + frontDirection * 0.6)];
      assertLandings(landings);
      return { start, door, inside, wall, landings, yaw, frontDirection, openPerimeter: layout.openPerimeter };

      function assertLandings(points) {
        if (!points.length || points.some(point => !Number.isFinite(point.x) || !Number.isFinite(point.z))) {
          throw new Error(`${id} has no valid terrain landing`);
        }
      }
    }, { id, useWasd });
    assert.equal(room.wall.allowed, false, `${id} ${room.openPerimeter ? 'solid fixture' : 'side wall'} blocks movement`);
    await page.waitForFunction(point => {
      const { player } = window.__rdoPreview.getState();
      return Math.hypot(player.x - point.x, player.z - point.z) < 0.3;
    }, room.start, { timeout: 10000 });
    if (id === 'doctor-yard-map-shed') {
      const doorway = async () => page.evaluate(({ start, inside }) => {
        const api = window.__rdoPreview;
        return api.probeMove({ ...start, y: api.getState().player.y }, inside);
      }, room);
      assert.equal((await doorway()).allowed, false, `${id} closed roller door blocks movement`);
      await page.keyboard.press('f');
      assert.equal((await doorway()).allowed, true, `${id} F opens the roller door`);
    }
    if (useWasd) {
      await walkKeys(page, { ...room.inside, lookAhead: 0.16 });
    } else {
      await clickEntrance();
    }

    async function clickEntrance() {
      // The default camera looks along Z. Orbit to the outside of an edge-on doorway
      // using the same input a player would use to expose the entrance.
      if (Math.abs(Math.cos(room.yaw)) < 0.35) {
        const doorNormalX = Math.sin(room.yaw) * room.frontDirection;
        const orbitKey = doorNormalX > 0 ? 'e' : 'q';
        await page.keyboard.down(orbitKey);
        try {
          await page.waitForFunction(({ start, doorNormalX }) => {
            const { cameraPosition } = window.__rdoPreview.getState();
            const dx = cameraPosition.x - start.x;
            const dz = cameraPosition.z - start.z;
            return dx * doorNormalX > Math.hypot(dx, dz) * 0.5;
          }, { start: room.start, doorNormalX }, { timeout: 20000 });
        } finally {
          await page.keyboard.up(orbitKey);
        }
      }
      const projection = await page.evaluateHandle(() => ({ stableFrames: 0 }));
      const door = await (await page.waitForFunction(({ door, inside, projection }) => {
        const api = window.__rdoPreview;
        const screen = api.project(door);
        // The approach camera can still be moving after the player reaches the porch.
        const previous = projection.previous;
        const stable = previous && Math.hypot(previous.x - screen.x, previous.y - screen.y) <= 0.5;
        projection.previous = { x: screen.x, y: screen.y };
        projection.stableFrames = stable ? projection.stableFrames + 1 : 0;
        if (projection.stableFrames < 3) return false;
        if (document.elementFromPoint(screen.x, screen.y)?.tagName !== 'CANVAS') return false;
        const { point } = api.probeClick(screen.x, screen.y);
        return point && Math.hypot(point.x - inside.x, point.z - inside.z) < 0.05
          ? { x: screen.x, y: screen.y }
          : false;
      }, { door: room.door, inside: room.inside, projection }, { timeout: 60000 })).jsonValue();
      await projection.dispose();
      await page.mouse.click(door.x, door.y);
    }
    try {
      await page.waitForFunction(({ id, inside }) => {
        const { context, player, moveTarget } = window.__rdoPreview.getState();
        return context.mode === 'indoor' && context.buildingId === id && context.floorId === 'ground'
          && !moveTarget && Math.hypot(player.x - inside.x, player.z - inside.z) < 0.3
          && Math.abs(player.y - inside.y) < 0.08;
      }, { id, inside: room.inside }, { timeout: 20000 });
    } catch (error) {
      const observed = await page.evaluate(() => {
        const api = window.__rdoPreview;
        const { context, player, moveTarget } = api.getState();
        return { context, player, moveTarget, collision: api.getCollisionHit() };
      });
      throw new Error(`${id} entrance had target ${JSON.stringify(room.inside)} and observed ${JSON.stringify(observed)}`, { cause: error });
    }

    console.log(`${id}: reached the interior`);
    await exit.waitFor({ timeout: 10000 });
    assert.match(await exit.textContent(), /· F$/);
    const visuals = await (await page.waitForFunction(id => {
      const room = window.__rdoPreview.getInteriorVisuals().find(room => room.room === `${id}/ground`);
      return room?.texturedMeshes ? room : false;
    }, id, { timeout: 20000 })).jsonValue();
    assert.deepEqual(visuals.missing, []);
    await page.screenshot({ path: join(screenshotDir, `${id}-door-exit-hud.png`) });

    await page.keyboard.press('f');
    try {
      await page.waitForFunction(landings => {
        const { context, player, moveTarget } = window.__rdoPreview.getState();
        return context.mode !== 'indoor' && !moveTarget
          && landings.some(point => Math.hypot(player.x - point.x, player.z - point.z) < 0.4);
      }, room.landings, { timeout: 20000 });
    } catch (error) {
      const observed = await page.evaluate(() => {
        const { context, player, moveTarget } = window.__rdoPreview.getState();
        return { context, player, moveTarget, collision: window.__rdoPreview.getCollisionHit() };
      });
      throw new Error(`${id} exit expected a landing at ${JSON.stringify(room.landings)} and observed ${JSON.stringify(observed)}`, { cause: error });
    }
    const stairs = await page.evaluate(id => {
      const building = window.__rdoPreview.getBuildingLayouts().find(candidate => candidate.id === id);
      const { layout } = building.floors.find(floor => floor.id === 'ground');
      const yaw = layout.yaw ?? 0;
      const toWorld = ({ x, y, z }) => ({
        x: layout.x + (x - layout.x) * Math.cos(yaw) + (z - layout.z) * Math.sin(yaw),
        y,
        z: layout.z - (x - layout.x) * Math.sin(yaw) + (z - layout.z) * Math.cos(yaw),
      });
      return (layout.stairs ?? []).filter(stair => stair.toFloorId).map(stair => ({
        from: toWorld(stair.from),
        to: toWorld(stair.to),
        floorId: stair.toFloorId,
      }));
    }, id);
    for (const { from, to, floorId } of stairs) {
      const length = Math.hypot(to.x - from.x, to.z - from.z);
      const dx = (to.x - from.x) / length;
      const dz = (to.z - from.z) / length;
      const approach = { x: from.x - dx * 0.6, y: from.y, z: from.z - dz * 0.6 };
      const landing = { x: to.x + dx * 0.35, y: to.y, z: to.z + dz * 0.35 };
      // Isolate the stair from lobby furniture. Both floor transitions use WASD.
      await page.evaluate(async approach => {
        const api = window.__rdoPreview;
        api.teleport(approach);
        await api.waitForChunks();
      }, approach);
      await walkKeys(page, { ...landing, lookAhead: 0.16 });
      await expectFloor(floorId, to.y);
      const upperVisuals = await (await page.waitForFunction(roomId => {
        const room = window.__rdoPreview.getInteriorVisuals().find(room => room.room === roomId);
        return room?.texturedMeshes ? room : false;
      }, `${id}/${floorId}`, { timeout: 20000 })).jsonValue();
      assert.deepEqual(upperVisuals.missing, []);
      await page.screenshot({ path: join(screenshotDir, `${id}-${floorId}.png`) });
      await walkKeys(page, { ...approach, lookAhead: 0.16 });
      await expectFloor('ground', from.y);
      console.log(`${id}: WASD stairs to ${floorId} and back passed.`);
    }

    async function expectFloor(floorId, y) {
      await page.waitForFunction(({ id, floorId, y }) => {
        const { context, player } = window.__rdoPreview.getState();
        return context.buildingId === id && context.floorId === floorId && Math.abs(player.y - y) < 0.1;
      }, { id, floorId, y }, { timeout: 5000 });
    }
    console.log(`${id}: ${useWasd ? 'WASD' : 'click'} entrance, collision, floor and F exit passed (${visuals.texturedMeshes} textured meshes).`);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
