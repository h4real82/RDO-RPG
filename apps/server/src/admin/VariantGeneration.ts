import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Request } from 'express';
import { readValentineVariants, refreshValentineAppearanceRooms, variantRepositoryRoot } from '../rooms/ValentineAppearanceRuntime';

export interface VariantGenerationJob {
  modelId: string;
  state: 'running' | 'done' | 'failed';
  progress: string;
}

const script = resolve(variantRepositoryRoot, 'scripts/generate-character-variants.mjs');
const loopback = new Set(['localhost', '127.0.0.1', '::1', '[::1]', '::ffff:127.0.0.1']);
let latest: VariantGenerationJob | undefined;

export function localVariantGenerationAvailable(req: Request, mutation = false): boolean {
  if (process.platform !== 'win32' || process.env.NODE_ENV === 'production' || !existsSync(script)
    || !loopback.has(req.socket.remoteAddress ?? '') || !loopback.has(req.hostname)) return false;
  const origin = req.get('origin') ?? req.get('referer');
  if (!origin) return !mutation;
  try {
    const url = new URL(origin);
    return loopback.has(url.hostname) && (url.protocol === 'http:' || url.protocol === 'https:');
  } catch {
    return false;
  }
}

export function variantGenerationStatus(): VariantGenerationJob | undefined {
  return latest;
}

export function startVariantGeneration(modelId: string, count: number): VariantGenerationJob {
  const job: VariantGenerationJob = { modelId, state: 'running', progress: 'Asset-Pipeline gestartet' };
  const child = spawn(process.execPath, [script, '--model', modelId, '--count', String(count), '--add'], {
    cwd: variantRepositoryRoot, shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  });
  latest = job;
  child.stdout.on('data', (chunk: Buffer) => {
    try {
      const progress = chunk.toString('utf8').trim().split(/\r?\n/).at(-1);
      if (progress) job.progress = progress.slice(0, 150);
    } catch (error) { console.error('[Variants] Could not decode progress', error); }
  });
  child.stderr.on('data', (chunk: Buffer) => console.error('[Variants]', chunk.toString('utf8').trim()));
  child.once('error', (error) => {
    console.error('[Variants] Could not start generation', error);
    job.state = 'failed';
    job.progress = 'Asset-Pipeline konnte nicht gestartet werden';
  });
  child.once('exit', (code) => {
    if (job.state !== 'running') return;
    if (code === 0) {
      refreshValentineAppearanceRooms(readValentineVariants());
      job.state = 'done';
      job.progress = 'Neue Varianten sind verfügbar';
    } else {
      job.state = 'failed';
      job.progress = 'Asset-Pipeline fehlgeschlagen';
    }
  });
  return job;
}
