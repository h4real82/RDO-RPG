// Minimaler statischer Server NUR fuer die lokale Validierung der Preview-Seite.
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

const root = resolve(process.cwd());
const port = Number(process.argv[2] || 8137);
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.bin': 'application/octet-stream'
};

createServer((request, response) => {
  const url = decodeURIComponent((request.url || '/').split('?')[0]);
  const relative = normalize(url === '/' ? '/scratch/model_walker_preview.html' : url).replace(/^([/\\])+/, '');

  const file = join(root, relative);
  if (!file.startsWith(root)) {
    response.writeHead(403).end('forbidden');
    return;
  }
  try {
    const info = statSync(file);
    if (!info.isFile()) throw new Error('not a file');
    response.writeHead(200, {
      'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
      'content-length': info.size,
      'cache-control': 'no-store'
    });
    createReadStream(file).pipe(response);
  } catch (error) {
    response.writeHead(404).end('not found: ' + relative);
  }
}).listen(port, '127.0.0.1', () => {
  console.log('preview server: http://127.0.0.1:' + port + '/model_walker_preview.html');
});
