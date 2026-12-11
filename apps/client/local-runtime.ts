import { createReadStream, realpathSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { createGzip, constants } from 'node:zlib';

const contentTypes: Readonly<Record<string, string>> = {
  '.json': 'application/json',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain',
  '.mp4': 'video/mp4',
};

function acceptsGzip(header = ''): boolean {
  const encodings = new Map(header.toLowerCase().split(',').map(value => {
    const [encoding, ...parameters] = value.trim().split(';');
    const quality = parameters.map(parameter => parameter.trim()).find(parameter => parameter.startsWith('q='));
    return [encoding.trim(), quality === undefined ? 1 : Number(quality.slice(2))] as const;
  }));
  return (encodings.get('gzip') ?? encodings.get('*') ?? 0) > 0;
}

/** Serve read-only assets from an explicit runtime directory or a single file within it. */
export function createLocalRuntimeMiddleware(directory: string, relativeFile?: string, preview = false) {
  return (request: IncomingMessage, response: ServerResponse, next?: () => void): void => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      if (next) return next();
      response.statusCode = 405;
      response.setHeader('Allow', 'GET, HEAD');
      response.end();
      return;
    }

    let pathname: string;
    try {
      pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    } catch {
      if (next) return next();
      response.statusCode = 400;
      response.end();
      return;
    }
    const fileOnly = relativeFile !== undefined;
    if (fileOnly ? pathname !== '/' : pathname === '/') {
      if (next) return next();
      response.statusCode = 404;
      response.end();
      return;
    }

    try {
      const root = realpathSync(directory);
      const candidate = resolve(root, relativeFile ?? `.${pathname}`);
      if (!candidate.startsWith(root + sep)) {
        response.statusCode = 403;
        response.end();
        return;
      }
      const file = realpathSync(candidate);
      if (!file.startsWith(root + sep)) {
        response.statusCode = 403;
        response.end();
        return;
      }
      const info = statSync(file);
      const type = contentTypes[extname(file).toLowerCase()];
      if (!info.isFile() || !type) {
        if (next) return next();
        response.statusCode = 404;
        response.end();
        return;
      }

      const compressible = preview && info.size >= 4096 && (type === 'model/gltf-binary' || type === 'application/json');
      if (compressible) response.setHeader('Vary', 'Accept-Encoding');
      if (preview) {
        const tag = `"${info.size}-${info.mtimeMs}"`;
        response.setHeader('ETag', 'W/' + tag);
        response.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
        const matchingTag = request.headers['if-none-match']?.split(',').some(value => {
          const candidate = value.trim();
          return candidate === '*' || candidate.replace(/^W\//, '') === tag;
        });
        if (matchingTag) {
          response.statusCode = 304;
          response.end();
          return;
        }
      }

      const gzip = compressible && acceptsGzip(request.headers['accept-encoding']);
      response.setHeader('Content-Type', type);
      if (gzip) response.setHeader('Content-Encoding', 'gzip');
      else response.setHeader('Content-Length', info.size);
      if (request.method === 'HEAD') {
        response.end();
        return;
      }
      const stream = createReadStream(file);
      const fail = (): void => {
        if (response.headersSent) response.destroy();
        else {
          response.removeHeader('Content-Length');
          response.removeHeader('Content-Encoding');
          response.statusCode = 500;
          response.end();
        }
      };
      stream.on('error', fail);
      response.on('close', () => stream.destroy());
      if (gzip) {
        const encoder = createGzip({ level: constants.Z_BEST_SPEED });
        encoder.on('error', fail);
        response.on('close', () => encoder.destroy());
        stream.pipe(encoder).pipe(response);
      } else {
        stream.pipe(response);
      }
    } catch {
      if (next) return next();
      response.statusCode = 404;
      response.end();
    }
  };
}
