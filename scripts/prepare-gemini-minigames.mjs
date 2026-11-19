import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const intake = 'D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Mini Game';
export const exportSources = {
  archery: 'Valentine Archery/red_dead_archery_outlaw_duel.html',
  blackjack: 'Valentine Blackjack/red_dead_blackjack_1899_valentine_saloon_edition.html',
  boxing: 'Valentine Boxing/outlaw_brawlers_rdr2_edition.html',
  duel: 'Valentine Duell/red_dead_duel_1899_artillery_outlaws.html',
  golf: 'Valentine Golf/valentine_outlaw_tour_rdr2_cross_golf.html',
  kart: 'Valentine Kart/red_dead_kart_valentine_drift.html',
  uno: 'Valentine UNO/outlaw_uno_3d_rdr2_western_edition.html'
};
const publicRoot = resolve(root, 'apps/client/public/minigames/gemini');
const vendorRoot = resolve(publicRoot, 'vendor');
export const sha256 = value => createHash('sha256').update(value).digest('hex');

// Kept outside original gameplay scripts: listener errors cannot escape into input dispatch.
export const safetyBootstrap = `
(() => {
  const listen = EventTarget.prototype.addEventListener;
  const report = (error) => {
    try { console.error('[RDO imported game]', error); } catch (_) {}
  };
  window.__rdoImportedError = report;
  window.__rdoImportedListen = (target, type, callback, options) => {
    if (!target || typeof target.addEventListener !== 'function' || !callback) return;
    const guarded = function(event) {
      try {
        if (!event || !event.currentTarget) return;
        const result = typeof callback === 'function'
          ? callback.call(this, event)
          : typeof callback.handleEvent === 'function' ? callback.handleEvent(event) : undefined;
        if (result && typeof result.catch === 'function') result.catch(report);
      } catch (error) { report(error); }
    };
    try { listen.call(target, type, guarded, options); } catch (error) { report(error); }
  };
  listen.call(window, 'keydown', (event) => {
    try {
      if (!event || event.key !== 'Escape') return;
      event.preventDefault(); event.stopImmediatePropagation();
      if (window.parent !== window) window.parent.postMessage({type:'rdo-imported-minigame:close'}, '*');
    } catch (error) { report(error); }
  }, true);
})();`;

export function guardScriptEvents(script) {
  const parsed = ts.createSourceFile('export.js', script, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const replacements = [];
  const visit = node => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
      && node.expression.name.text === 'addEventListener') {
      const target = node.expression.expression.getText(parsed);
      replacements.push({ start: node.expression.getStart(parsed), end: node.expression.end,
        text: `window.__rdoImportedListen.bind(null, ${target})` });
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken
      && ts.isPropertyAccessExpression(node.left) && node.left.getText(parsed) === 'window.onload') {
      replacements.push({ start: node.getStart(parsed), end: node.right.getStart(parsed),
        text: "window.__rdoImportedListen(window, 'load', " });
      replacements.push({ start: node.right.end, end: node.right.end, text: ')' });
    }
    ts.forEachChild(node, visit);
  };
  visit(parsed);
  for (const replacement of replacements.sort((a, b) => b.start - a.start)) {
    script = script.slice(0, replacement.start) + replacement.text + script.slice(replacement.end);
  }
  return script;
}

/** Root-owned Kart/Golf may replace their Three script before calling this function. */
export function transformImportedHtml(html, { id, vendorThree = true } = {}) {
  if (!/^[a-z0-9-]+$/.test(id ?? '')) throw new Error('A local export id is required.');
  if (id === 'archery') {
    const backwards = 'const lookTarget = fa.pos.clone().add(fa.vel);';
    if (html.split(backwards).length !== 2) throw new Error('Archery flight orientation source changed; review the local -Z arrow axis.');
    // The original cone apex is -Z, while Object3D.lookAt points +Z at its target.
    // Looking opposite velocity therefore aligns the original tip with flight.
    html = html.replace(backwards, 'const lookTarget = fa.pos.clone().sub(fa.vel);');
  }
  html = html.replace(/<script\b[^>]*src="https:\/\/cdn\.tailwindcss\.com"[^>]*><\/script>/gi,
    `<link rel="stylesheet" href="/minigames/gemini/vendor/${id === 'uno' ? 'tailwind-uno.css' : 'tailwind.css'}">`);
  if (vendorThree) html = html.replaceAll('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',
    '/minigames/gemini/vendor/three-r128.min.js');
  html = html.replace(/<link\b[^>]*href="https:\/\/fonts\.googleapis\.com\/css2\?[^"\n]+"[^>]*>/gi,
    `<link rel="stylesheet" href="/minigames/gemini/vendor/fonts-${id}.css">`);
  html = html.replace(/<link\b[^>]*rel="preconnect"[^>]*>/gi, '');
  html = html.replaceAll('https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
    '/minigames/gemini/vendor/fontawesome-6.4.0.css');
  html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (tag, attributes, script) => {
    if (/\bsrc\s*=/.test(attributes) || !script.trim()) return tag;
    return `<script${attributes}>${guardScriptEvents(script)}</script>`;
  });
  // Source inline controls stay inline, including the exact user-authored action.
  html = html.replace(/\bon([a-z]+)="([^"]*)"/gi, (_tag, name, action) =>
    `on${name}="if (!event || !event.currentTarget) return; try { ${action} } catch (error) { window.__rdoImportedError(error); }"`);
  html = html.replace(/<head([^>]*)>/i, `<head$1>\n<!-- RDO wrapper: isolated practice; original intake retained unchanged. -->\n<script>${safetyBootstrap}</script>`);
  return html;
}

async function fetchBytes(url) {
  const response = await fetch(url, { headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'
  } });
  if (!response.ok) throw new Error(`Dependency download failed: ${response.status} ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

/** Inline font bytes avoid cross-origin font failures in opaque sandboxed frames. */
async function vendorFontCss(url, output, assets) {
  let css = (await fetchBytes(url)).toString('utf8');
  // Every supported WebGL browser supports WOFF2; retain that exact face without duplicate TTF bytes.
  css = css.replace(/,\s*url\([^)]*\.ttf[^)]*\)\s*format\(["']truetype["']\)/g, '');
  const urls = [...new Set([...css.matchAll(/url\((?:['"]?)([^)'"\s]+)(?:['"]?)\)/g)].map(match => match[1]))];
  const replacements = await Promise.all(urls.map(async raw => {
    const assetUrl = new URL(raw, url).href;
    const bytes = await fetchBytes(assetUrl);
    assets.push({ url: assetUrl, sha256: sha256(bytes), bytes: bytes.length, embeddedIn: output });
    const mime = assetUrl.includes('.woff2') ? 'font/woff2' : assetUrl.includes('.woff') ? 'font/woff' : 'font/ttf';
    return [raw, `data:${mime};base64,${bytes.toString('base64')}`];
  }));
  for (const [from, to] of replacements) css = css.split(from).join(to);
  await writeFile(resolve(vendorRoot, output), css);
  assets.push({ url, output, sha256: sha256(css), bytes: Buffer.byteLength(css) });
}

export async function prepareDependencies() {
  await mkdir(vendorRoot, { recursive: true });
  const assets = [];
  const threeUrl = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
  const three = await fetchBytes(threeUrl);
  await writeFile(resolve(vendorRoot, 'three-r128.min.js'), three);
  assets.push({ url: threeUrl, output: 'three-r128.min.js', sha256: sha256(three), bytes: three.length, license: 'MIT' });
  for (const [id, file] of Object.entries(exportSources)) {
    const html = await readFile(resolve(intake, file), 'utf8');
    const fontUrl = html.match(/https:\/\/fonts\.googleapis\.com\/css2\?[^"\n]+/)?.[0];
    if (fontUrl) await vendorFontCss(fontUrl, `fonts-${id}.css`, assets);
  }
  await vendorFontCss('https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css', 'fontawesome-6.4.0.css', assets);
  await writeFile(resolve(vendorRoot, 'dependencies.json'), JSON.stringify({ generatedAt: '2026-10-28',
    note: 'Original CSS and font assets downloaded from source URLs; font bytes embedded to support opaque iframe origins.',
    tailwind: { version: '3.4.17', license: 'MIT', content: Object.values(exportSources),
      command: 'npx --yes tailwindcss@3.4.17 --input apps/client/src/minigames/imported/tailwind-input.css --content "D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Mini Game/**/*.html" --output apps/client/public/minigames/gemini/vendor/tailwind.css --minify' }, assets }, null, 2) + '\n');
}

async function prepareImports(ids, manifestPath) {
  const manifest = [];
  await mkdir(publicRoot, { recursive: true });
  for (const id of ids) {
    const sourcePath = resolve(intake, exportSources[id]);
    const bytes = await readFile(sourcePath);
    const html = transformImportedHtml(bytes.toString('utf8'), { id });
    const output = `apps/client/public/minigames/gemini/${id}.html`;
    await writeFile(resolve(root, output), html);
    manifest.push({ id, sourcePath, sourceSha256: sha256(bytes), sourceBytes: bytes.length, output,
      runtimeSha256: sha256(html), runtimeBytes: Buffer.byteLength(html),
      retained: 'Original game content, procedural scenes, physics, rules, UI, menus and audio synthesis.',
      integrationChanges: ['Local dependencies', 'Guarded event dispatch and null targets', 'Iframe Escape close protocol',
        ...(id === 'archery' ? ['Arrow orientation fix: original -Z cone tip aligned with flight velocity by reversing the +Z lookAt target'] : [])],
      economy: 'Standalone export practice currency and progression; no project wallet or multiplayer authority.' });
  }
  const destination = resolve(root, manifestPath);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, JSON.stringify({ schemaVersion: 1, sourceOwner: 'User supplied Gemini HTML exports',
    originalFilesModified: false, generatedBy: 'scripts/prepare-gemini-minigames.mjs', games: manifest }, null, 2) + '\n');
}

export async function prepareFourImports() {
  await prepareImports(['archery', 'blackjack', 'boxing', 'duel'], 'apps/client/src/minigames/imported/four-export-provenance.json');
}

export async function prepareUnoImport({ dependencies = false } = {}) {
  if (dependencies) {
    await mkdir(vendorRoot, { recursive: true });
    const assets = [];
    // Exact requested faces already ship with Duel (Cinzel 600/800/900, Rye)
    // and Blackjack (Playfair Display 600/800 and italic 600).
    const faces = new Set();
    for (const file of ['fonts-duel.css', 'fonts-blackjack.css']) {
      const css = await readFile(resolve(vendorRoot, file), 'utf8');
      for (const [face] of css.matchAll(/@font-face\s*\{[^}]*\}/g)) {
        if (/font-family:\s*'(?:Cinzel|Rye|Playfair Display)'/.test(face)) faces.add(face);
      }
      assets.push({ reusedFrom: `vendor/${file}`, sha256: sha256(css) });
    }
    const css = [...faces].join('\n') + '\n';
    for (const family of ['Cinzel', 'Rye', 'Playfair Display']) {
      if (!css.includes(`font-family: '${family}'`)) throw new Error(`Missing UNO font: ${family}`);
    }
    await writeFile(resolve(vendorRoot, 'fonts-uno.css'), css);
    assets.push({ output: 'vendor/fonts-uno.css', sha256: sha256(css), bytes: Buffer.byteLength(css) });
    await writeFile(resolve(root, 'apps/client/src/minigames/color-cards/dependencies.json'), JSON.stringify({
      generatedAt: '2026-10-29', assets,
      three: 'Existing local vendor/three-r128.min.js; unchanged',
      tailwind: { version: '3.4.17', output: 'vendor/tailwind-uno.css',
        command: 'npx --yes tailwindcss@3.4.17 --input apps/client/src/minigames/imported/tailwind-input.css --content "D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Mini Game/Valentine UNO/*.html" --output apps/client/public/minigames/gemini/vendor/tailwind-uno.css --minify' }
    }, null, 2) + '\n');
  }
  await prepareImports(['uno'], 'apps/client/src/minigames/color-cards/import-provenance.json');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv.includes('--uno')) await prepareUnoImport({ dependencies: process.argv.includes('--dependencies') });
  else if (process.argv.includes('--dependencies')) await prepareDependencies();
  else await prepareFourImports();
}
