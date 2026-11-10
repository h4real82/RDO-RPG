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
  mount('/runtime/player-models','../../data/runtime/player-models');
  mount('/runtime/tripo','../../data/runtime/tripo');
  mount('/runtime/interiors','../../data/runtime/interiors');
  mount('/runtime/minigames/darts','../../data/runtime/minigames/darts');
  mount('/runtime/minigames/poker','../../data/runtime/minigames/poker');
  const valentineRuntime = resolve(__dirname, '../../data/runtime/valentine');
  const file = (url: string, relativePath: string): void => {
    server.middlewares.use(url, createLocalRuntimeMiddleware(valentineRuntime, relativePath));
  };
  file('/runtime/valentine/placement-recovery/landmark-source-recovery.json', 'placement-recovery/landmark-source-recovery.json');
  file('/runtime/valentine/pois.json', 'pois.json');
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
        target: 'http://localhost:2567',
        changeOrigin: true
      },
      '/colyseus': {
        target: 'ws://localhost:2567',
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
