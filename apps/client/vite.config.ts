import { defineConfig, type ViteDevServer } from 'vite';
import { resolve } from 'node:path';
import { createLocalRuntimeMiddleware } from './local-runtime';
import { isActivityPreviewApiPath } from './src/preview-api-access';

const apiTarget = process.env.RDO_API_TARGET ?? 'http://127.0.0.1:2567';
const wsTarget = apiTarget.replace(/^http/, 'ws');
const previewHost = process.env.RDO_PREVIEW_ALLOWED_HOST?.trim();
const allowedHosts = previewHost && /^[a-z0-9][a-z0-9.-]*$/i.test(previewHost) ? [previewHost] : [];
const activityHeaders = {
  'Content-Security-Policy': "frame-ancestors 'self' https://discord.com https://*.discord.com https://discordapp.com https://*.discordapp.com;",
};
const proxy = {
  '/api': { target: apiTarget, changeOrigin: true },
  '/colyseus': { target: wsTarget, changeOrigin: true, ws: true },
};

/** Only the explicit local preview directories are exposed; raw inputs stay private. */
function installLocalRuntime(server: Pick<ViteDevServer, 'middlewares'>, preview = false): void {
  const mount = (url: string, directory: string): void => {
    server.middlewares.use(url, createLocalRuntimeMiddleware(resolve(__dirname, directory), undefined, preview));
  };
  mount('/runtime/valentine/verified-scene','../../data/runtime/valentine/verified-scene');
  mount('/runtime/valentine/local-preview','../../data/runtime/valentine/local-preview');
  mount('/runtime/valentine/frontier-ui','../../data/runtime/valentine/frontier-ui');
  mount('/runtime/valentine/placement-recovery','../../data/runtime/valentine/placement-recovery');
  mount('/runtime/player-models','../../data/runtime/player-models');
  mount('/runtime/tripo','../../data/runtime/tripo');
  mount('/runtime/interiors','../../data/runtime/interiors');
  mount('/runtime/NPC','../../data/runtime/NPC');
  mount('/runtime/vehicles','../../data/runtime/vehicles');
  mount('/runtime/animals','../../data/runtime/Animals');
  mount('/runtime/minigames/darts','../../data/runtime/minigames/darts');
  mount('/runtime/minigames/poker','../../data/runtime/minigames/poker');
  const valentineRuntime = resolve(__dirname, '../../data/runtime/valentine');
  const verifiedScene = resolve(valentineRuntime, 'verified-scene');
  const file = (url: string, directory: string, relativePath: string): void => {
    server.middlewares.use(url, createLocalRuntimeMiddleware(directory, relativePath, preview));
  };
  file('/runtime/valentine/pois.json', valentineRuntime, 'pois.json');
  file('/runtime/valentine/rdo_world_manifest.json', verifiedScene, 'rdo_world_manifest.json');
}

export default defineConfig({
  optimizeDeps: {
    include: ['colyseus.js', 'three', 'three-mesh-bvh'],
  },
  plugins: [{
    name: 'local-valentine-runtime-preview',
    configureServer(server) { installLocalRuntime(server); },
    configurePreviewServer(server) {
      if (process.env.RDO_DISCORD_PREVIEW === '1') {
        server.middlewares.use((req, res, next) => {
          const path = new URL(req.url ?? '/', 'http://localhost').pathname;
          if (!path.startsWith('/api/') || isActivityPreviewApiPath(path)) return next();
          res.statusCode = 404;
          res.end();
        });
      }
      installLocalRuntime(server, true);
    },
  }],
  server: {
    port: 3000,
    strictPort: true,
    proxy,
  },
  build: {
    target: 'esnext',
    rollupOptions: {
      input: {
        app: resolve(__dirname, 'index.html'),
        map: resolve(__dirname, 'map-preview.html'),
        assets: resolve(__dirname, 'assets.html'),
        worldEditor: resolve(__dirname, 'world-editor.html'),
      }
    }
  },
  preview: {
    proxy,
    allowedHosts,
    headers: activityHeaders,
  },
});
