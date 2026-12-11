// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, request, type Server } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { createLocalRuntimeMiddleware } from '../local-runtime';

let directory: string;
let server: Server;
let port: number;
const modelFixture = 'geometry fixture '.repeat(4096);

beforeAll(async () => {
  directory = mkdtempSync(join(tmpdir(), 'rdo-runtime-test-'));
  const root = join(directory, 'runtime');
  mkdirSync(root);
  writeFileSync(join(root, 'manifest.json'), '{"world":"valentine"}');
  writeFileSync(join(root, 'clip.MP4'), 'video fixture');
  writeFileSync(join(root, 'model.glb'), modelFixture);
  writeFileSync(join(root, 'license.txt'), 'text fixture');
  writeFileSync(join(root, 'config.env'), 'unsupported fixture');
  writeFileSync(join(directory, 'private.json'), '{"private":true}');
  symlinkSync(directory, join(root, 'outside'), process.platform === 'win32' ? 'junction' : 'dir');

  const assets = createLocalRuntimeMiddleware(root);
  const preview = createLocalRuntimeMiddleware(root, undefined, true);
  const fixed = createLocalRuntimeMiddleware(root, 'manifest.json');
  const linked = createLocalRuntimeMiddleware(root, 'outside/private.json');
  server = createServer((req, res) => {
    if (req.url?.startsWith('/fixed/')) {
      req.url = req.url.slice('/fixed'.length);
      fixed(req, res);
    } else if (req.url?.startsWith('/preview/')) {
      req.url = req.url.slice('/preview'.length);
      preview(req, res);
    } else if (req.url === '/linked/') {
      req.url = '/';
      linked(req, res);
    } else {
      assets(req, res);
    }
  });
  await new Promise<void>((done, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', done);
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No test port');
  port = address.port;
});

afterAll(async () => {
  if (server?.listening) await new Promise<void>((done, reject) => server.close(error => error ? reject(error) : done()));
  if (directory) {
    if (!resolve(directory).startsWith(resolve(tmpdir()) + sep)) throw new Error('Unsafe test cleanup');
    rmSync(directory, { recursive: true, force: true });
  }
});

function get(path: string, method = 'GET', headers: Record<string, string> = {}) {
  return new Promise<{ status: number; headers: Record<string, unknown>; body: string }>((done, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method, headers }, response => {
      const chunks: Buffer[] = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('error', reject);
      response.on('end', () => {
        const bytes = Buffer.concat(chunks);
        const body = bytes.length && response.headers['content-encoding'] === 'gzip' ? gunzipSync(bytes) : bytes;
        done({ status: response.statusCode ?? 0, headers: response.headers, body: body.toString() });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

describe('explicit local runtime serving', () => {
  it('serves JSON and retains the existing video and text MIME types', async () => {
    const response = await get('/manifest.json');
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('application/json');
    expect(JSON.parse(response.body)).toEqual({ world: 'valentine' });
    expect((await get('/clip.MP4')).headers['content-type']).toBe('video/mp4');
    expect((await get('/license.txt')).headers['content-type']).toBe('text/plain');
  });

  it('returns 404 for missing files, directory requests and unsupported extensions', async () => {
    for (const path of ['/missing.json', '/', '/config.env']) expect((await get(path)).status).toBe(404);
  });

  it('rejects encoded traversal and links escaping the selected directory', async () => {
    expect((await get('/..%2fprivate.json')).status).toBe(403);
    expect((await get('/outside/private.json')).status).toBe(403);
  });

  it('rejects malformed escapes and write methods', async () => {
    expect((await get('/%ZZ')).status).toBe(400);
    const post = await get('/manifest.json', 'POST');
    expect(post.status).toBe(405);
    expect(post.headers.allow).toBe('GET, HEAD');
    expect(post.body).toBe('');
  });

  it('supports HEAD with the same length and no response body', async () => {
    const full = await get('/manifest.json');
    const head = await get('/manifest.json', 'HEAD');
    expect(head.status).toBe(200);
    expect(head.headers['content-length']).toBe(full.headers['content-length']);
    expect(head.body).toBe('');
  });

  it('compresses large preview GLBs only when the client accepts gzip', async () => {
    const gzip = { 'Accept-Encoding': 'br, gzip;q=0.8' };
    const response = await get('/preview/model.glb', 'GET', gzip);
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('model/gltf-binary');
    expect(response.headers['content-encoding']).toBe('gzip');
    expect(response.headers['content-length']).toBeUndefined();
    expect(response.headers.vary).toBe('Accept-Encoding');
    expect(response.body).toBe(modelFixture);
    const head = await get('/preview/model.glb', 'HEAD', gzip);
    expect(head.headers['content-encoding']).toBe('gzip');
    expect(head.body).toBe('');
    const identity = await get('/preview/model.glb', 'GET', { 'Accept-Encoding': 'gzip;q=0, *;q=1' });
    expect(identity.headers['content-encoding']).toBeUndefined();
    expect(identity.headers['content-length']).toBe(String(modelFixture.length));
    expect(identity.body).toBe(modelFixture);
    expect((await get('/preview/clip.MP4', 'GET', gzip)).headers['content-encoding']).toBeUndefined();
  });

  it('revalidates preview runtime assets and invalidates the validator after a file change', async () => {
    const initial = await get('/preview/manifest.json');
    expect(initial.headers['cache-control']).toBe('public, max-age=0, must-revalidate');
    const validator = { 'If-None-Match': String(initial.headers.etag) };
    const unchanged = await get('/preview/manifest.json', 'GET', validator);
    expect(unchanged.status).toBe(304);
    expect(unchanged.body).toBe('');
    const file = join(directory, 'runtime/manifest.json');
    writeFileSync(file, '{"world":"valentine-updated"}');
    try {
      const changed = await get('/preview/manifest.json', 'GET', validator);
      expect(changed.status).toBe(200);
      expect(changed.headers.etag).not.toBe(initial.headers.etag);
      expect(changed.body).toBe('{"world":"valentine-updated"}');
    } finally { writeFileSync(file, '{"world":"valentine"}'); }
  });

  it('serves only the configured file from a fixed route', async () => {
    expect((await get('/fixed/?revision=1')).body).toBe('{"world":"valentine"}');
    expect((await get('/fixed/clip.MP4')).status).toBe(404);
    expect((await get('/fixed/', 'POST')).status).toBe(405);
    expect((await get('/linked/')).status).toBe(403);
  });
});
