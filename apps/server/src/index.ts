import http from 'http';
import express, { Request, Response } from 'express';
import cors from 'cors';
import { Server } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { WorldRoom } from './rooms/WorldRoom';
import { SourceBoundaryRoom } from './rooms/SourceBoundaryRoom';
import { PrivateSessionRoom } from './rooms/PrivateSessionRoom';
import { HorseRaceRoom } from './rooms/HorseRaceRoom';
import { config } from './config';
import { accountRuntime } from './accounts/AccountRuntime';
import { createAdminRouter } from './admin/AdminHttp';
import { seedInitialOwner, INITIAL_OWNER_CONFIG } from './accounts/InitialOwnerSeed';
import { EditorStore } from './editor/EditorStore';
import { createEditorRouter } from './editor/EditorHttp';

// Defensive process event handlers to prevent unhandled errors from terminating dev server
process.on('unhandledRejection', (reason) => {
  console.error('[RDO-RPG Server] Unhandled Promise Rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[RDO-RPG Server] Uncaught Exception:', err);
});

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '16kb' }));

const accounts = accountRuntime();
app.use('/api', accounts.router);
if (accounts.store) {
  app.use('/api/admin', createAdminRouter({ accountStore: accounts.store }));
}
if (accounts.db) {
  const editorStore = new EditorStore(accounts.db);
  app.use('/api/editor', createEditorRouter({
    store: editorStore,
    requireSession: accounts.requireSession,
    origin: process.env.PUBLIC_ORIGIN ?? 'http://127.0.0.1:4180',
    config,
  }));
}

// Health check endpoint
app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Discord Activity OAuth Token Exchange endpoint
app.post('/api/token', async (req: Request, res: Response) => {
  try {
    const { code } = req.body;
    if (!code) {
      return res.status(400).json({ error: 'Code is required for token exchange' });
    }

    if (!config.discordClientId || !config.discordClientSecret) {
      return res.status(503).json({ error: 'Discord authentication is not configured' });
    }

    const response = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({
        client_id: config.discordClientId,
        client_secret: config.discordClientSecret,
        grant_type: 'authorization_code',
        code: code
      })
    });

    const data = await response.json();
    return res.json(data);
  } catch (error) {
    console.error('Error exchanging Discord token:', error);
    return res.status(500).json({ error: 'Failed to exchange token' });
  }
});

const server = http.createServer(app);

server.on('error', (err: any) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`[RDO-RPG Server] Port ${config.port} is already in use. Please free port ${config.port} or terminate the conflicting process.`);
  } else {
    console.error('[RDO-RPG Server] Server listener error:', err);
  }
});

// Colyseus Game Server Setup
const gameServer = new Server({
  transport: new WebSocketTransport({
    server
  })
});

// Define Rooms
gameServer.define('world_room', WorldRoom);
gameServer.define('valentine_source', SourceBoundaryRoom);
gameServer.define('private_session', PrivateSessionRoom);
gameServer.define('horse_race', HorseRaceRoom);

// Start server
void accounts.ready
  .then(async () => {
    if (accounts.store) {
      const res = await seedInitialOwner(accounts.store.db);
      if (res.seeded) {
        console.log(`[RDO-RPG Server] Initial owner account seeded: ${INITIAL_OWNER_CONFIG.email} (${res.accountId})`);
      } else {
        console.log(`[RDO-RPG Server] Initial owner verified: ${INITIAL_OWNER_CONFIG.email}`);
      }
    }
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(config.port, () => {
        server.off('error', reject);
        console.log(`[RDO-RPG Server] Listening on http://localhost:${config.port}`);
        console.log(`[Colyseus] Room 'world_room' registered and ready.`);
        resolve();
      });
    });
  })
  .catch((err) => {
    console.error('[RDO-RPG Server] Failed to initialize account database:', err);
    process.exitCode = 1;
  });
