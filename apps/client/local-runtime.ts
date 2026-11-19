import { createReadStream, realpathSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, resolve, sep } from 'node:path';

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

/** Serve read-only assets from an explicit runtime directory or a single file within it. */
export function createLocalRuntimeMiddleware(directory: string, relativeFile?: string) {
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

      response.setHeader('Content-Type', type);
      response.setHeader('Content-Length', info.size);
      if (request.method === 'HEAD') {
        response.end();
        return;
      }
      const stream = createReadStream(file);
      stream.on('error', () => {
        if (response.headersSent) response.destroy();
        else {
          response.removeHeader('Content-Length');
          response.statusCode = 500;
          response.end();
        }
      });
      response.on('close', () => stream.destroy());
      stream.pipe(response);
    } catch {
      if (next) return next();
      response.statusCode = 404;
      response.end();
    }
  };
}
