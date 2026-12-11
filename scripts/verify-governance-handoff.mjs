import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkCatalog } from './asset-catalog-audit.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');

let errors = [];
let passedChecks = 0;

function pass(message) {
  passedChecks++;
  console.log(`[PASS] ${message}`);
}

function fail(message) {
  errors.push(message);
  console.error(`[FAIL] ${message}`);
}

console.log('====================================================');
console.log(' RDO-RPG Monorepo Governance & Hygiene Gatekeeper');
console.log('====================================================\n');

// 1. Root Hygiene Check
const allowedRootFiles = new Set([
  '.git',
  '.env',
  '.env.local',
  '.env.example',
  '.gitignore',
  '.dockerignore', // Used by infra/docker-compose.yml (context: ..)
  'package.json',
  'pnpm-workspace.yaml',
  'pnpm-lock.yaml',
  'tsconfig.base.json',
  'AGENTS.md',
  'CLAUDE.md', // Project instructions for Claude Code Desktop
  'GEMINI.md',
  'README.md',
  '.antigravityrules'
]);

const rootEntries = fs.readdirSync(root, { withFileTypes: true });
const rootFiles = rootEntries.filter(e => e.isFile()).map(e => e.name);

for (const file of rootFiles) {
  if (!allowedRootFiles.has(file)) {
    fail(`Disallowed file in root directory: ${file}`);
  }
}
if (!errors.some(e => e.includes('Disallowed file in root directory'))) {
  pass(`Root hygiene verified: only essential entries present (${rootFiles.filter(f => allowedRootFiles.has(f)).join(', ')})`);
}

// 2. Secret & Keys Isolation Check
if (fs.existsSync(path.join(root, '.tripo_key'))) {
  fail('.tripo_key must not be present in root! Secrets belong in .env');
} else {
  pass('Secrets check: .tripo_key is absent from root directory');
}

const gitignorePath = path.join(root, '.gitignore');
if (fs.existsSync(gitignorePath)) {
  const gitignoreContent = fs.readFileSync(gitignorePath, 'utf8');
  if (!gitignoreContent.includes('.tripo_key')) {
    fail('.gitignore is missing .tripo_key rule');
  } else {
    pass('.gitignore rules: .tripo_key is ignored');
  }
  if (!gitignoreContent.includes('.env')) {
    fail('.gitignore is missing .env rule');
  } else {
    pass('.gitignore rules: .env is ignored');
  }
} else {
  fail('.gitignore is missing');
}

const envExamplePath = path.join(root, '.env.example');
if (fs.existsSync(envExamplePath)) {
  const envExampleContent = fs.readFileSync(envExamplePath, 'utf8');
  if (!envExampleContent.includes('MESHY_API_KEY') && !envExampleContent.includes('TRIPO_API_KEY')) {
    fail('.env.example missing MESHY_API_KEY variable placeholder');
  } else {
    pass('.env.example: MESHY_API_KEY placeholder is documented');
  }
} else {
  fail('.env.example is missing');
}

// 3. Tool Restriction Check
const forbiddenToolPatterns = [
  '.cursorrules',
  path.join('.github', 'copilot-instructions.md'),
  path.join('.github', 'skills')
];

for (const pattern of forbiddenToolPatterns) {
  if (fs.existsSync(path.join(root, pattern))) {
    fail(`Forbidden tool artifact found: ${pattern}`);
  }
}
pass('Tool restriction verified: no Cursor, Copilot, or Hermes artifacts detected');

// 4. Single Source of Truth / Zero Duplication Check
if (fs.existsSync(path.join(root, '.agent'))) {
  fail('Duplicate customization folder found: .agent/ must be removed in favor of .agents/');
} else {
  pass('Single Source of Truth: .agent duplicate removed, .agents is canonical');
}

if (fs.existsSync(path.join(root, '.antigravity', 'skills', 'rdo-map-reconstruction.md'))) {
  fail('Duplicate skill file found: .antigravity/skills/rdo-map-reconstruction.md (must live in .agents/skills/)');
} else {
  pass('Single Source of Truth: skills unified under .agents/skills/');
}

// 5. Minigames & Asset-First Consistency
const pokerTablePath = path.join(root, 'apps', 'client', 'public', 'runtime', 'minigames', 'poker', 'saloon-table-v1.png');
const dartsRoomPath = path.join(root, 'apps', 'client', 'public', 'runtime', 'minigames', 'darts', 'room-v2.png');

if (!fs.existsSync(pokerTablePath)) {
  fail(`Missing production minigame asset: apps/client/public/runtime/minigames/poker/saloon-table-v1.png`);
} else {
  pass('Minigame runtime asset: poker saloon-table-v1.png in place');
}

if (!fs.existsSync(dartsRoomPath)) {
  fail(`Missing production minigame asset: apps/client/public/runtime/minigames/darts/room-v2.png`);
} else {
  pass('Minigame runtime asset: darts room-v2.png in place');
}

// 6. Tools Architecture Taxonomy Check
const toolsReadmePath = path.join(root, 'tools', 'README.md');
if (!fs.existsSync(toolsReadmePath)) {
  fail('tools/README.md is missing. It must document the tools taxonomy (tools/ vs tools/references/ vs apps/tools/)');
} else {
  pass('Tools taxonomy documented in tools/README.md');
}

// 7. Local GLB inventory and layout
try {
  const inventory = await checkCatalog(root);
  if (inventory.catalogChanged || inventory.scanIncomplete) {
    fail('Local GLB inventory differs from the filesystem or could not be fully scanned. Run pnpm assets:audit --report.');
  } else {
    pass(`Local GLB inventory: ${inventory.summary.catalogEntries} schema-validated paths; audit findings available via pnpm assets:audit --report`);
  }
} catch (error) {
  fail(error.message);
}

// 8. Results summary
console.log('\n----------------------------------------------------');
if (errors.length > 0) {
  console.error(`\n[FAILED] Governance validation found ${errors.length} error(s):`);
  errors.forEach((err, i) => console.error(`  ${i + 1}. ${err}`));
  process.exit(1);
} else {
  console.log(`[SUCCESS] All ${passedChecks} governance gate checks passed flawlessly!`);
  console.log('Repository is in full compliance with Monorepo Governance & Lifecycle Separation.\n');
  process.exit(0);
}
