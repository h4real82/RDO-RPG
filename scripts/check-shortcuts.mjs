import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const sharedDist = path.join(repoRoot, 'packages', 'shared', 'dist', 'index.js');

if (!fs.existsSync(sharedDist)) {
  console.error('[shortcuts:check] packages/shared/dist/index.js fehlt. Bitte zuerst `pnpm --filter @rdo-rpg/shared build` ausführen.');
  process.exit(1);
}

const {
  SHORTCUT_GROUPS,
  SHORTCUT_DEFINITIONS,
  detectRegistryConflicts,
  formatShortcutLabel,
} = await import(pathToFileURL(sharedDist).href);

const args = new Set(process.argv.slice(2));
const conflicts = detectRegistryConflicts(SHORTCUT_DEFINITIONS);

if (args.has('--markdown')) {
  console.log('# Zentrale Shortcut-Übersicht (`@rdo-rpg/shared`)');
  console.log('');
  for (const group of [...SHORTCUT_GROUPS].sort((a, b) => a.order - b.order)) {
    console.log(`## ${group.label} (\`${group.scope}\`${group.editable ? ' · umbelegbar' : ' · nur Lesen'})`);
    console.log('');
    console.log('| ID | Aktion | Taste | Quelle |');
    console.log('| --- | --- | --- | --- |');
    for (const def of SHORTCUT_DEFINITIONS.filter(d => d.groupId === group.id)) {
      const label = def.badge ? `[${def.badge}] ${def.label}` : def.label;
      console.log(`| \`${def.id}\` | ${label} | \`${formatShortcutLabel(def.defaultBinding)}\` | ${def.source} |`);
    }
    console.log('');
  }
}

if (conflicts.length > 0) {
  console.error(`[shortcuts:check] FEHLER: ${conflicts.length} Doppelbelegung(en) im zentralen Register gefunden:`);
  for (const conflict of conflicts) {
    console.error(`  - ${conflict.reason}`);
  }
  process.exit(1);
}

console.log(`[shortcuts:check] OK: ${SHORTCUT_DEFINITIONS.length} Shortcuts in ${SHORTCUT_GROUPS.length} Gruppen geprüft — 0 überlappende Konflikte.`);
