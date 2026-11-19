import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Script, createContext } from 'node:vm';
import ts from 'typescript';
import { guardScriptEvents, safetyBootstrap, sha256, transformImportedHtml } from './prepare-gemini-minigames.mjs';

test('source bytes remain intact and runtime copies are exactly reproducible', async () => {
  const manifests = await Promise.all([
    '../apps/client/src/minigames/imported/four-export-provenance.json',
    '../apps/client/src/minigames/color-cards/import-provenance.json'
  ].map(async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'))));
  assert.equal(manifests[0].games.length, 4);
  assert.equal(manifests[1].games.length, 1);
  assert.ok(manifests.every(manifest => manifest.originalFilesModified === false));
  for (const game of manifests.flatMap(manifest => manifest.games)) {
    const runtime = await readFile(new URL(`../${game.output}`, import.meta.url));
    assert.equal(sha256(runtime), game.runtimeSha256, `${game.id} generated hash`);
    // Intake is local user data, absent on fresh CI checkouts. Runtime integrity is always checked.
    let source;
    try { source = await readFile(game.sourcePath); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (source) {
      assert.equal(sha256(source), game.sourceSha256, `${game.id} original source hash`);
      assert.equal(runtime.toString('utf8'), transformImportedHtml(source.toString('utf8'), { id: game.id }));
    }
    const html = runtime.toString('utf8');
    assert.doesNotMatch(html, /(?:src|href)="https?:\/\//);
    assert.doesNotMatch(html, /WalletService|parent\.Wallet|parent\.localStorage/);
    for (const [, attributes, script] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      if (!/\bsrc\s*=/.test(attributes)) new Script(script, { filename: `${game.id}.js` });
    }
  }
});

test('guarded imported controls tolerate null targets and thrown callbacks', () => {
  const window = new EventTarget();
  window.parent = window;
  const errors = [];
  const context = createContext({ window, EventTarget, console: { error: (...args) => errors.push(args) } });
  new Script(safetyBootstrap).runInContext(context);
  new Script(guardScriptEvents(`
    const missing = null;
    missing.addEventListener('click', () => { throw new Error('unreachable'); });
    window.addEventListener('click', () => { throw new Error('handled'); });
    window.onload = function () { throw new Error('load handled'); };
  `)).runInContext(context);
  assert.doesNotThrow(() => window.dispatchEvent(new Event('click')));
  assert.doesNotThrow(() => window.dispatchEvent(new Event('load')));
  assert.equal(errors.length, 2);
});

test('Escape is isolated and asks the parent to close this realm', () => {
  const window = new EventTarget();
  const messages = [];
  window.parent = { postMessage: (...args) => messages.push(args) };
  const context = createContext({ window, EventTarget, console });
  new Script(safetyBootstrap).runInContext(context);
  const event = new Event('keydown', { cancelable: true });
  Object.defineProperty(event, 'key', { value: 'Escape' });
  window.dispatchEvent(event);
  assert.equal(event.defaultPrevented, true);
  assert.equal(messages[0][0].type, 'rdo-imported-minigame:close');
});

test('Archery actual cone tip leads the feathers along updated player and enemy flight velocity', async () => {
  const html = await readFile(new URL('../apps/client/public/minigames/gemini/archery.html', import.meta.url), 'utf8');
  const script = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .find(([, , body]) => body.includes('function createArrowMesh('))?.[2];
  assert.ok(script, 'actual generated Archery game script');
  const parsed = ts.createSourceFile('archery.js', script, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const extract = name => {
    const node = parsed.statements.find(statement => ts.isFunctionDeclaration(statement) && statement.name?.text === name);
    assert.ok(node, `actual runtime function ${name}`);
    return node.getText(parsed);
  };
  const context = createContext({ console });
  // Use the exact r128 implementation shipped with this iframe, without a renderer/browser.
  new Script(await readFile(new URL('../apps/client/public/minigames/gemini/vendor/three-r128.min.js', import.meta.url), 'utf8')).runInContext(context);
  new Script(extract('createArrowMesh') + '\n' + extract('updateFlyingArrow')).runInContext(context);
  const THREE = context.THREE;
  const arrowDef = { id: 'stone', gravMult: 1, tipColor: 0x777777, trailColor: 0xeeeeee };
  Object.assign(context, { GRAVITY_3D: 9.81, MAX_TRAIL_PTS: 40, PLAYER_Z: 10, ENEMY_Z: -35,
    playerCowboy: {}, enemyCowboy: {}, updateTrailRibbon() {} });
  for (const { velocity, isFromPlayer } of [
    { velocity: [0, 6, -30], isFromPlayer: true },
    { velocity: [0, 6, 30], isFromPlayer: false },
    { velocity: [9, -5, -30], isFromPlayer: true },
    { velocity: [-8, -5, 30], isFromPlayer: false }
  ]) {
    const mesh = context.createArrowMesh(arrowDef);
    const tip = mesh.children.find(child => child.geometry.type === 'ConeGeometry');
    const feathers = mesh.children.find(child => child.geometry.type === 'BoxGeometry');
    assert.ok(tip && feathers, 'original cone tip and feather geometry');
    tip.geometry.computeBoundingBox();
    assert.ok(tip.position.z < 0 && feathers.position.z > 0 && tip.geometry.boundingBox.min.z < -0.10,
      'actual cone apex and tip are local -Z; feathers are local +Z');
    const fa = { mesh, pos: new THREE.Vector3(4, 10, -15), vel: new THREE.Vector3(...velocity),
      arrowDef, isFromPlayer, trailPoints: [] };
    context.state = { flyingArrow: fa, windMph: 4,
      camPos: new THREE.Vector3(), camLook: new THREE.Vector3(), targetCamPos: new THREE.Vector3(), targetCamLook: new THREE.Vector3() };
    context.updateFlyingArrow(0.03);
    mesh.updateMatrixWorld(true);
    const nose = tip.localToWorld(new THREE.Vector3(0, 0, tip.geometry.boundingBox.min.z));
    const tail = feathers.getWorldPosition(new THREE.Vector3());
    const alignment = nose.sub(tail).normalize().dot(fa.vel.clone().normalize());
    assert.ok(alignment > 1 - 1e-10, `tip must lead flight ${velocity}: dot=${alignment}`);
    mesh.traverse(child => { child.geometry?.dispose(); child.material?.dispose(); });
  }
});
