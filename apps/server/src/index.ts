import http from 'http';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { Server, matchMaker } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { WorldRoom } from './rooms/WorldRoom';
import { SourceBoundaryRoom } from './rooms/SourceBoundaryRoom';
import { PrivateSessionRoom } from './rooms/PrivateSessionRoom';
import { HorseRaceRoom } from './rooms/HorseRaceRoom';
import { QuakeValentineRoom } from './rooms/QuakeValentineRoom';
import { config } from './config';
import { accountRuntime } from './accounts/AccountRuntime';
import { createAdminRouter } from './admin/AdminHttp';
import { startDashboardListener } from './admin/DashboardHttp';
import { serverTelemetry } from './admin/ServerTelemetry';
import { EditorStore } from './editor/EditorStore';
import { createEditorRouter } from './editor/EditorHttp';
import { discordActivityAdmission, isDiscordActivityId } from './accounts/DiscordActivityAdmission';
import { MountWasteStore } from './accounts/MountWasteStore';
import { SessionStore } from './accounts/SessionStore';
import { readValentineVariants } from './rooms/ValentineAppearanceRuntime';
import { createStagingGate } from './staging/StagingGateHttp';
import { createAlphaSubdomainSso } from './accounts/AlphaSubdomainSso';
import { allowedOrigin, createAuthBudget, createRequestBudget, exactProxyPeers, forwardedAddress } from './accounts/AuthPolicy';

// Defensive process event handlers to prevent unhandled errors from terminating dev server
process.on('unhandledRejection', (reason) => {
  console.error('[RDO-RPG Server] Unhandled Promise Rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[RDO-RPG Server] Uncaught Exception:', err);
});

const app = express();
const accounts = accountRuntime();
let stopDashboard: ReturnType<typeof startDashboardListener>;
const publicOrigin = process.env.PUBLIC_ORIGIN ?? 'http://127.0.0.1:4180';
const externalBudget = createAuthBudget();
const trustProxy = exactProxyPeers(process.env.RDO_APP_TRUSTED_PROXIES);
app.set('trust proxy', trustProxy);
app.use((_req, res, next) => {
  res.on('finish', () => serverTelemetry.recordHttpResponse(res.statusCode));
  next();
});
app.use(createStagingGate(accounts.db, process.env, accounts.requireSession));
app.use(createAlphaSubdomainSso(process.env, accounts.requireSession));
app.use(cors({ origin: (origin, done) => done(null, allowedOrigin(origin, publicOrigin)), credentials: true }));
app.use(express.json({ limit: '16kb' }));

const validDiscordApp = /^\d{15,22}$/.test(config.discordClientId) && Boolean(config.discordClientSecret);

// Health check endpoint
app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Discord Activity OAuth Token Exchange endpoint
app.get('/api/discord/activity-config', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!validDiscordApp || !config.discordBotToken) {
    return res.status(503).json({ error: 'discord_activity_unavailable' });
  }
  return res.json({ applicationId: config.discordClientId });
});

app.post('/api/token', (req, res, next) => {
  if (!allowedOrigin(req.get('origin'), publicOrigin)) return res.status(403).json({ error: 'untrusted_request' });
  return externalBudget(req, res, next, 'discord');
}, async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  try {
    const { code, activityId } = req.body ?? {};
    if (typeof code !== 'string' || !code) {
      return res.status(400).json({ error: 'Code is required for token exchange' });
    }
    if (activityId !== undefined && !isDiscordActivityId(activityId)) return res.status(400).json({ error: 'invalid_activity' });

    if (!validDiscordApp) {
      return res.status(503).json({ error: 'Discord authentication is not configured' });
    }
    if (activityId && !config.discordBotToken) return res.status(503).json({ error: 'discord_activity_unavailable' });

    const response = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      signal: AbortSignal.timeout(5000),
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
    if (activityId) {
      if (!response.ok || typeof data.access_token !== 'string') return res.status(401).json({ error: 'invalid_discord_token' });
      const sessionTicket = await discordActivityAdmission.issue({
        applicationId: config.discordClientId, botToken: config.discordBotToken,
      }, activityId, data.access_token);
      if (!sessionTicket) return res.status(403).json({ error: 'discord_activity_membership_required' });
      return res.setHeader('Cache-Control', 'no-store').json({ access_token: data.access_token, sessionTicket });
    }
    return res.json(data);
  } catch (error) {
    console.error('Error exchanging Discord token:', error);
    return res.status(500).json({ error: 'Failed to exchange token' });
  }
});

// The Activity exchange uses its own OAuth code and instance proof. Account
// mutations below continue to require the browser account's origin and header.
app.get('/api/character-variants', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store').json(readValentineVariants());
});
const uuidRe = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
app.post('/api/singleplayer/heartbeat', express.json({ limit: '2kb' }), (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const sid = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
  if (!uuidRe.test(sid)) return res.status(400).json({ error: 'invalid_session_id' });
  const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName : undefined;
  const saveId = typeof req.body?.saveId === 'string' && uuidRe.test(req.body.saveId) ? req.body.saveId : null;
  const state = req.body?.state === 'loading' || req.body?.state === 'paused' ? req.body.state : 'playing';
  serverTelemetry.recordSingleplayerHeartbeat({ sessionId: sid, displayName, saveId, state });
  return res.status(204).end();
});
app.post('/api/singleplayer/leave', express.json({ limit: '2kb' }), (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const sid = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
  if (uuidRe.test(sid)) serverTelemetry.removeSingleplayerSession(sid);
  return res.status(204).end();
});
app.use('/api', accounts.router);
if (accounts.store) {
  app.use('/api/admin', createAdminRouter({ accountStore: accounts.store, requireSession: accounts.requireSession }));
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

app.use((error: { type?: string }, _req: Request, res: Response, next: NextFunction) => {
  if (error.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'invalid_json' });
  } else if (error.type === 'entity.too.large') {
    res.status(413).json({ error: 'request_too_large' });
  } else {
    next(error);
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

const matchmakeBudget = createRequestBudget();

class GameServer extends Server {
  // Colyseus handles matchmaking before the Express listener.
  protected override async handleMatchMakeRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const reject = (status: number, error: string) => {
      serverTelemetry.recordHttpResponse(status);
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ error }));
    };
    if (!/^(?:\/colyseus)?\/matchmake(?:[/?]|$)/.test(req.url ?? '') || !allowedOrigin(req.headers.origin, publicOrigin)) {
      return reject(403, 'untrusted_request');
    }
    const address = forwardedAddress(req.socket.remoteAddress, req.headers['x-forwarded-for'], trustProxy);
    const retry = matchmakeBudget('matchmaking', address);
    if (retry) {
      res.setHeader('Retry-After', retry);
      return reject(429, 'rate_limited');
    }
    if (req.method === 'POST' && (!req.headers['content-length'] || Number(req.headers['content-length']) > 16 * 1024)) {
      return reject(413, 'request_too_large');
    }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Vary', 'Origin');
    res.on('finish', () => serverTelemetry.recordHttpResponse(res.statusCode));
    return super.handleMatchMakeRequest(req, res);
  }
}

class TelemetryWebSocketTransport extends WebSocketTransport {
  constructor(options: ConstructorParameters<typeof WebSocketTransport>[0]) {
    super(options);
    this.wss.on('connection', (ws) => {
      serverTelemetry.recordWsOpen();
      ws.on('close', () => serverTelemetry.recordWsClose());
    });
  }
}

const transport = new TelemetryWebSocketTransport({
  server,
  verifyClient: ({ origin }: { origin?: string }) => allowedOrigin(origin, publicOrigin),
});
const gameServer = new GameServer({ transport });

gameServer.onShutdown(async () => {
  serverTelemetry.close();
  await stopDashboard?.();
  await accounts.close?.();
});

// Define Rooms
WorldRoom.persistModerationReport = accounts.db ? async (entry) => {
  await accounts.db!.query(
    `insert into public.moderation_reports
       (room_id, reporter_session_id, reporter_username, target_session_id, target_username, reason, message_id, details)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      entry.roomId,
      entry.reporterSessionId,
      entry.reporterUsername,
      entry.targetSessionId,
      entry.targetUsername,
      entry.reason,
      entry.messageId ?? null,
      entry.details ?? null,
    ]
  );
} : undefined;
PrivateSessionRoom.wasteStore = accounts.db ? new MountWasteStore(accounts.db) : undefined;
const sessionProfiles = accounts.db ? new SessionStore(accounts.db) : undefined;
PrivateSessionRoom.loadProfileRevision = async mode => {
  if (!sessionProfiles) throw new Error('Session profiles unavailable.');
  return (await sessionProfiles.getDefault(mode)).revision;
};
const definedRoomTypes: string[] = [];
const registerRoomType = (name: string, roomClass: any, options?: any) => {
  definedRoomTypes.push(name);
  return options ? gameServer.define(name, roomClass, options) : gameServer.define(name, roomClass);
};
registerRoomType('world_room', WorldRoom);
registerRoomType('valentine_source', SourceBoundaryRoom);
registerRoomType('private_session', PrivateSessionRoom);
registerRoomType('discord_valentine', PrivateSessionRoom, { pairedJoin: true }).filterBy(['activityId']);
registerRoomType('horse_race', HorseRaceRoom);
registerRoomType('quake_valentine', QuakeValentineRoom);

// Start server
void accounts.ready
  .then(async () => {
    stopDashboard = startDashboardListener(
      accounts,
      async () => {
        const rooms = await matchMaker.query({});
        return { rooms: rooms.length, players: rooms.reduce((total, room) => total + room.clients, 0) };
      },
      () => [...definedRoomTypes],
      async () => {
        const rooms = await matchMaker.query({});
        return rooms.map((room) => ({
          roomId: room.roomId,
          name: room.name,
          clients: room.clients,
          maxClients: typeof room.maxClients === 'number' ? room.maxClients : null,
          locked: typeof room.locked === 'boolean' ? room.locked : null,
        }));
      },
      async (roomId, action, message) => {
        if (action === 'disconnect') {
          await matchMaker.remoteRoomCall(roomId, 'disconnect');
        } else if (action === 'broadcast' && message) {
          await matchMaker.remoteRoomCall(roomId, 'broadcast', ['dashboard_notice', { message }]);
        }
      },
    );
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(config.port, process.env.RDO_SERVER_HOST || '0.0.0.0', () => {
        server.off('error', reject);
        const address = server.address();
        const port = typeof address === 'object' && address ? address.port : config.port;
        console.log(`[RDO-RPG Server] Listening on http://localhost:${port}`);
        console.log(`[Colyseus] Room 'world_room' registered and ready.`);
        resolve();
      });
    });
  })
  .catch(async (err) => {
    console.error('[RDO-RPG Server] Startup failed:', err);
    await gameServer.gracefullyShutdown(true, err);
  });
