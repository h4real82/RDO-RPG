import { mkdir, writeFile } from 'node:fs/promises';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { worldManifestSchema } from '../dist/manifest.js';
import { draftRevisionSchema } from '../dist/editor/drafts.js';

const output = new URL('../schema/', import.meta.url);
await mkdir(output, { recursive: true });
for (const [file, name, zodSchema] of [
  ['world-manifest.schema.json', 'WorldManifest', worldManifestSchema],
  ['draft-revision.schema.json', 'DraftRevision', draftRevisionSchema],
]) {
  const schema = zodToJsonSchema(zodSchema, { name, $refStrategy: 'none' });
  await writeFile(new URL(file, output), `${JSON.stringify(schema, null, 2)}\n`, 'utf8');
}
