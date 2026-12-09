import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [origin, output] = process.argv.slice(2);
assert.ok(origin && output, 'Usage: node scripts/rigging/check-shire-valentine.mjs <local app URL> <evidence directory>');
await mkdir(output, { recursive: true });
const assetPath = '/runtime/player-models/horses/horse-04/model.glb';
const expected = await readFile(new URL(`../../data${assetPath}`, import.meta.url));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const clips = ['Idle', 'Walk', 'Trot', 'Canter', 'Gallop', 'Mount', 'Dismount', 'Paw', 'Tail', 'Waste'];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });

try {
  const page = await browser.newPage({ viewport: { width: 960, height: 620 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem('rdo-rpg:model-preview:guest:characters', 'cowboy-04');
    localStorage.setItem('rdo-rpg:model-preview:guest:horses', 'horse-04');
    // Keep the software renderer from competing with simulation timing between screenshot captures.
    window.drawShire = false;
    for (const method of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const draw = WebGL2RenderingContext.prototype[method];
      WebGL2RenderingContext.prototype[method] = function (...args) {
        if (window.drawShire) draw.apply(this, args);
      };
    }
  });
  const capture = async name => {
    await page.evaluate(async () => {
      window.drawShire = true;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    try { await page.screenshot({ path: join(output, `${name}.png`), timeout: 45_000 }); }
    finally { await page.evaluate(() => { window.drawShire = false; }); }
  };
  const state = (name, animation) => page.waitForFunction(({ name, animation }) => {
    const mount = window.__rdoPreview?.getMountPilot();
    return mount?.state === name && (!animation || mount.animation === animation);
  }, { name, animation }, { timeout: 35_000 });
  const read = () => page.evaluate(() => window.__rdoPreview.getMountPilot());

  await page.goto(origin);
  await page.getByRole('button', { name: 'Start Solo Lobby' }).or(page.locator('[data-action=start]')).click();
  await page.locator('[data-action=spawn-station-road]').click();
  const assetResponse = page.waitForResponse(response => new URL(response.url()).pathname === assetPath);
  await page.locator('[data-action=launch-solo]').click();
  await page.locator('[data-game-ready=true]').waitFor({ state: 'attached', timeout: 90_000 });
  assert.equal(await page.locator('[data-player-mount]').getAttribute('data-player-mount'), 'horse-04');
  const response = await assetResponse;
  assert.equal(response.status(), 200);
  const asset = await response.body();
  assert.equal(sha256(asset), sha256(expected), 'Playwright must receive the installed runtime asset');
  const gltf = JSON.parse(asset.subarray(20, 20 + asset.readUInt32LE(12)));
  assert.deepEqual(gltf.animations.map(clip => clip.name).sort(), clips.toSorted());
  assert.equal(gltf.skins.length, 1);

  const idle = await read();
  assert.equal(idle.animation, 'Idle');
  assert.ok(idle.saddle.y - idle.position.y > 1.4 && idle.saddle.y - idle.position.y < 1.9);
  assert.ok(Math.hypot(idle.reins.left.x - idle.reins.right.x, idle.reins.left.z - idle.reins.right.z) > .25);
  await capture('shire-idle');
  await page.keyboard.press('f');
  await state('mounting', 'Mount');
  await state('riding');
  console.log('PASS Shire Rigify asset, idle, sockets and first-F mount');

  await page.evaluate(() => window.__rdoPreview.waitForChunks());
  const obstacle = await page.evaluate(() => {
    const api = window.__rdoPreview;
    const { position, yaw } = api.getMountPilot();
    for (const distance of [4, 8, 12, 16, 20]) {
      for (let direction = 0; direction < 12; direction++) {
        const heading = direction * Math.PI / 6;
        const to = { x: position.x + Math.sin(heading) * distance, z: position.z + Math.cos(heading) * distance, y: position.y };
        api.probeMountMove(position, position, yaw);
        if (api.probeMountMove(position, to, heading)) continue;
        const hit = api.getCollisionHit();
        if (hit?.asset && hit.mesh) return { to, hit };
      }
    }
  });
  assert.ok(obstacle, 'A physical mesh near the station must stop the mounted body');
  await page.evaluate(() => {
    window.shireGaits = {};
    const sample = () => {
      const api = window.__rdoPreview;
      const mount = api?.getMountPilot();
      if (mount?.state === 'riding' && mount.speed > 0) {
        const key = mount.animation;
        const point = mount.position;
        const ground = api.sampleGround(point.x, point.z, point.y);
        const item = window.shireGaits[key] ?? { samples: 0, speed: 0, heightError: 0, firstPhase: mount.phase };
        item.samples++;
        item.speed = Math.max(item.speed, mount.speed);
        item.heightError = Math.max(item.heightError, ground === undefined ? Infinity : Math.abs(point.y - ground));
        item.lastPhase = mount.phase;
        window.shireGaits[key] = item;
      }
      window.shireSampler = requestAnimationFrame(sample);
    };
    sample();
  });
  await page.keyboard.down('Shift');
  await page.keyboard.down('s');
  let gallop;
  try {
    await page.waitForFunction(() => {
      const mount = window.__rdoPreview.getMountPilot();
      return mount.animation === 'Gallop' && mount.stamina < .97 && window.shireGaits.Gallop?.samples >= 6;
    }, null, { timeout: 35_000 });
    gallop = await read();
  } catch (error) {
    throw new Error(JSON.stringify({ mount: await read(), gaits: await page.evaluate(() => window.shireGaits) }), { cause: error });
  } finally {
    await page.keyboard.up('s');
    await page.keyboard.up('Shift');
  }
  await capture('shire-mounted');
  await page.waitForFunction(() => window.__rdoPreview.getMountPilot().speed < .08);
  await page.evaluate(() => {
    const api = window.__rdoPreview;
    const { position: { x, y, z } } = api.getMountPilot();
    api.setReferenceCamera({ x: x - 7, y: y + 3, z: z + 4 }, { x, y: y + 1.4, z }, 4.4);
  });
  await capture('shire-mounted-detail');
  await page.keyboard.press('f');
  await state('dismounting', 'Dismount');
  await state('standing');
  await capture('shire-dismounted');

  const evidence = await page.evaluate(() => {
    cancelAnimationFrame(window.shireSampler);
    const api = window.__rdoPreview;
    const mount = api.getMountPilot();
    const player = api.getState().player;
    const ground = api.sampleGround(player.x, player.z, player.y);
    const boundary = api.getSceneState().boundary;
    const probes = {
      standing: Boolean(api.probeMountMove(mount.position, mount.position, mount.yaw)),
      rejectsMissingSupport: !api.probeMountMove({ ...mount.position, y: mount.position.y + 20 }, mount.position, mount.yaw),
      rejectsBoundary: !api.probeMountMove(mount.position, { x: 10000, y: mount.position.y, z: 10000 }, mount.yaw),
    };
    return { mount, player, ground, boundary, probes, gaits: window.shireGaits };
  });
  const report = { sha256: sha256(asset), clips: clips.toSorted(), idle, gallop, obstacle, ...evidence };
  await writeFile(join(output, 'shire-smoke.json'), JSON.stringify(report, null, 2) + '\n');
  assert.ok(Math.hypot(gallop.position.x - idle.position.x, gallop.position.z - idle.position.z) > 5);
  assert.ok(Math.abs(evidence.player.y - evidence.ground) < .05);
  for (const name of ['Walk', 'Trot', 'Canter', 'Gallop']) {
    const gait = evidence.gaits[name];
    assert.ok(gait?.samples > 1 && gait.firstPhase !== gait.lastPhase, `Missing live samples for ${name}`);
    assert.ok(gait.heightError <= .05, `${name} root left ground support`);
  }
  assert.deepEqual(evidence.probes, { standing: true, rejectsMissingSupport: true, rejectsBoundary: true });
  assert.deepEqual(errors, []);
  console.log('PASS walk, trot, canter, gallop, terrain support, boundary and dismount');
} finally {
  await browser.close();
}
