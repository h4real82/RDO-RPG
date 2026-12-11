import { DiscordSDK } from '@discord/embedded-app-sdk';

export interface UserProfile {
  id: string;
  username: string;
  avatar: string | null;
}

async function within<T>(operation: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Discord hat nicht geantwortet. Öffne die Activity erneut.')), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

class DiscordManager {
  public sdk: DiscordSDK | null = null;
  public user: UserProfile = {
    id: `guest_${Math.random().toString(36).substring(2, 8)}`,
    username: `Adventurer_${Math.floor(Math.random() * 900 + 100)}`,
    avatar: null
  };
  public isEmbedded: boolean = false;
  public sessionTicket: string | undefined;
  public errorMessage = '';

  public async initialize(): Promise<UserProfile> {
    this.isEmbedded = false;
    this.sessionTicket = undefined;
    this.errorMessage = '';
    const isDiscordIframe = window.self !== window.top;

    if (isDiscordIframe) {
      try {
        console.log('[DiscordManager] Detected Discord iframe, initializing Discord SDK...');
        const configResponse = await fetch('/api/discord/activity-config', { signal: AbortSignal.timeout(5000) });
        if (!configResponse.ok) throw new Error('Der Server kann die Discord-Aktivität derzeit nicht verifizieren.');
        const { applicationId } = await configResponse.json();
        if (typeof applicationId !== 'string' || !/^\d+$/.test(applicationId)) throw new Error('Discord-Anwendungs-ID fehlt.');
        this.sdk?.close(1000, 'Activity reconnect');
        this.sdk = new DiscordSDK(applicationId, { disableConsoleLogOverride: true });
        await within(this.sdk.ready(), 10_000);

        // Authorize with Discord Client
        const { code } = await within(this.sdk.commands.authorize({
          client_id: applicationId,
          response_type: 'code',
          state: '',
          prompt: 'none',
          scope: ['identify', 'guilds']
        }), 60_000);

        // Exchange code with our server endpoint
        const tokenRes = await fetch('/api/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, activityId: this.sdk.instanceId }),
          signal: AbortSignal.timeout(15_000),
        });

        const tokenData = await tokenRes.json();
        if (tokenRes.status === 503) throw new Error('Der Server kann die Discord-Aktivität derzeit nicht verifizieren.');
        if (!tokenRes.ok || typeof tokenData.sessionTicket !== 'string') throw new Error('Discord Activity konnte nicht verifiziert werden.');

        // Authenticate with Discord SDK
        const auth = await within(this.sdk.commands.authenticate({
          access_token: tokenData.access_token
        }), 15_000);

        if (auth.user) {
          this.isEmbedded = true;
          this.sessionTicket = tokenData.sessionTicket;
          this.user = {
            id: auth.user.id,
            username: auth.user.username,
            avatar: auth.user.avatar ?? null
          };
        }

        return this.user;
      } catch (err) {
        this.sdk?.close(1000, 'Activity authentication failed');
        this.sdk = null;
        this.errorMessage = err instanceof Error ? err.message : 'Discord konnte nicht verbunden werden.';
        console.warn('[DiscordManager] Discord SDK initialization failed, falling back to guest profile:', err);
      }
    } else {
      console.log('[DiscordManager] Running standalone in browser, using guest mock credentials.');
    }

    return this.user;
  }
}

export const discordManager = new DiscordManager();
