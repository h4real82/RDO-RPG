import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const lists = ['infra/valentine-runtime.sha256'];
if (process.argv.includes('--pilot')) lists.push('infra/valentine-pilot-assets.sha256');

for (const list of lists) {
  const manifest = await readFile(new URL(list, root), 'utf8');
  let checked = 0;
  let failures = 0;
  for (const entry of manifest.trimEnd().split(/\r?\n/)) {
    const row = /^([a-f0-9]{64})  (data\/runtime\/.+)$/.exec(entry);
    if (!row) throw new Error(`Invalid entry in ${list}: ${entry}`);
    const [, expected, path] = row;
    if (path.split('/').some(segment => segment === '..' || segment === '' || segment.includes(String.fromCharCode(92)))) {
      throw new Error('Invalid runtime path in ' + list);
    }
    const hash = createHash('sha256');
    try {
      for await (const chunk of createReadStream(new URL(path.split('/').map(encodeURIComponent).join('/'), root))) {
        hash.update(chunk);
      }
      if (hash.digest('hex') !== expected) throw new Error('SHA-256 mismatch');
      checked++;
    } catch (error) {
      console.error(`${path}: ${error.message}`);
      failures++;
    }
  }
  console.log(`${list}: ${checked} verified, ${failures} failed`);
  if (failures) process.exitCode = 1;
}
