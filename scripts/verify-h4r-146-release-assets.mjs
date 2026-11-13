import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const manifestPath = path.join(root, 'docs/issue-tracking/H4R-146-public-assets-manifest-2026-11-13.json');
const distPath = path.join(root, 'apps/client/dist');
const reportPath = path.join(root, 'docs/issue-tracking/H4R-146-build-asset-audit-2026-11-13.json');

async function filesUnder(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await filesUnder(absolute));
    else if (entry.isFile()) files.push(absolute);
  }
  return files;
}

const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
const manifestEntries = new Map(manifest.entries.map((entry) => [entry.path, entry]));
const builtFiles = (await filesUnder(distPath)).sort();
const violations = [];

for (const absolute of builtFiles) {
  const relative = path.relative(distPath, absolute).split(path.sep).join('/');
  const bytes = await readFile(absolute);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const entry = manifestEntries.get(relative);
  if (!entry) {
    violations.push({ path: relative, reason: 'missing-from-manifest', sha256 });
  } else if (entry.decision !== 'include') {
    violations.push({ path: relative, reason: 'not-approved-for-release', decision: entry.decision, sha256 });
  } else if (entry.sha256 !== sha256) {
    violations.push({ path: relative, reason: 'sha256-mismatch', expected: entry.sha256, actual: sha256 });
  }
}

const report = {
  schemaVersion: 1,
  auditedAt: new Date().toISOString(),
  manifest: path.relative(root, manifestPath).split(path.sep).join('/'),
  buildDirectory: path.relative(root, distPath).split(path.sep).join('/'),
  builtFileCount: builtFiles.length,
  violationCount: violations.length,
  releaseReady: violations.length === 0,
  violations,
};

await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(`Audited ${builtFiles.length} built files; ${violations.length} release violations.`);
console.log(`Report: ${path.relative(root, reportPath)}`);
if (!report.releaseReady) process.exitCode = 1;
