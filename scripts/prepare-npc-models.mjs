/**
 * Installs the three NPC character models as runtime variants.
 *
 * Blender is not available in this project, and the Tripo exports under
 * `data/runtime/NPC` are static statues (no skins, no animations). They are
 * therefore only reduced and re-encoded here; the "not a statue" animation is
 * applied in-engine by `InteriorActors` (breathing, sway, proximity head turn).
 *
 * Usage:
 *   node scripts/prepare-npc-models.mjs [sourceDir]
 *
 * Default sourceDir: D:/Projects/RDO-RPG/data/runtime/NPC (main checkout).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { processGlb } from './prepare-tripo-runtime.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const sourceDir = process.argv[2] ?? 'D:/Projects/RDO-RPG/data/runtime/NPC';
const outDir = resolve(root, 'data/runtime/valentine/verified-scene/interiors/npcs');

/** source file in the NPC drop folder -> runtime file name */
const MODELS = [
  { source: 'female character 3d model.glb', target: 'female-character.glb', role: 'Saloon barkeeper',
    simplifyRatio: 0.12, simplifyError: 0.004 },
  { source: 'steampunk masked figure 3d model.glb', target: 'steampunk-masked-figure.glb', role: 'Sheriff office',
    simplifyRatio: 0.6, simplifyError: 0.002 },
  { source: 'female character 3d model (1).glb', target: 'female-character-clerk.glb', role: 'Bank counter',
    simplifyRatio: 0.02, simplifyError: 0.05 }
];

async function main() {
  if (!existsSync(sourceDir)) {
    throw new Error(`NPC source folder not found: ${sourceDir}`);
  }
  await mkdir(outDir, { recursive: true });

  const provenance = [];
  for (const model of MODELS) {
    const src = join(sourceDir, model.source);
    const dest = join(outDir, model.target);
    if (!existsSync(src)) {
      console.error(`missing source: ${src}`);
      process.exitCode = 1;
      continue;
    }
    // Characters keep their silhouette: moderate decimation, 1024 px maps.
    await processGlb(src, dest, {
      maxTexSize: 1024,
      simplifyRatio: model.simplifyRatio,
      simplifyError: model.simplifyError
    });
    const bytes = await readFile(dest);
    provenance.push({
      runtime: `interiors/npcs/${model.target}`,
      role: model.role,
      sourceName: model.source,
      runtimeBytes: bytes.byteLength,
      processing: { maxTextureSize: 1024, simplifyRatio: model.simplifyRatio, simplifyError: model.simplifyError },
      animation: 'no animation clips in source; idle motion (breathing, sway, proximity turn) is procedural in-engine via InteriorActors'
    });
  }

  const manifest = resolve(outDir, 'provenance.json');
  await writeFile(manifest, `${JSON.stringify({ schemaVersion: 1, models: provenance }, null, 2)}\n`, 'utf8');
  console.log(`Wrote ${provenance.length} NPC runtime models to ${outDir}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
