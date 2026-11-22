import { defineConfig, type ViteDevServer } from 'vite';
import { resolve } from 'node:path';
import { createLocalRuntimeMiddleware } from './local-runtime';

/** Only the explicit local preview directories are exposed; raw inputs stay private. */
function installLocalRuntime(server: Pick<ViteDevServer, 'middlewares'>): void {
  const mount = (url: string, directory: string): void => {
    server.middlewares.use(url, createLocalRuntimeMiddleware(resolve(__dirname, directory)));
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
  mount('/runtime/minigames/darts','../../data/runtime/minigames/darts');
  mount('/runtime/minigames/poker','../../data/runtime/minigames/poker');
  const valentineRuntime = resolve(__dirname, '../../data/runtime/valentine');
  const verifiedScene = resolve(valentineRuntime, 'verified-scene');
  const file = (url: string, directory: string, relativePath: string): void => {
    server.middlewares.use(url, createLocalRuntimeMiddleware(directory, relativePath));
  };
  file('/runtime/valentine/pois.json', valentineRuntime, 'pois.json');
  file('/runtime/valentine/reference-camera-poses.json', valentineRuntime, 'reference-camera-poses.json');
  file('/runtime/valentine/rdo_world_manifest.json', verifiedScene, 'rdo_world_manifest.json');
}

export default defineConfig({
  plugins: [{
    name: 'local-valentine-runtime-preview',
    configureServer: installLocalRuntime,
    configurePreviewServer: installLocalRuntime,
  }],
  server: {
    port: 3000,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:2567',
        changeOrigin: true
      },
      '/colyseus': {
        target: 'ws://127.0.0.1:2567',
        ws: true
      }
    }
  },
  build: {
    target: 'esnext',
    rollupOptions:{input:{app:resolve(__dirname,'index.html'),map:resolve(__dirname,'map-preview.html')}}
  }
  ,preview:{proxy:{'/api':{target:'http://127.0.0.1:2567',changeOrigin:true}}}
});
