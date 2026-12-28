import { randomBytes } from 'node:crypto';

interface DiscordActivityIdentity { id: string; username: string; }
interface AdmissionConfig { applicationId: string; botToken: string; }
const discordApi = 'https://discord.com/api/v10';
const ticketLifetimeMs = 30_000;

export function isDiscordActivityId(value: unknown): value is string {
  return typeof value === 'string' && /^[\w-]{1,128}$/.test(value);
}

export class DiscordActivityAdmission {
  private readonly tickets = new Map<string, { activityId: string; user: DiscordActivityIdentity; expires: number }>();

  constructor(private readonly request: typeof fetch = fetch) {}

  async issue(config: AdmissionConfig, activityId: unknown, accessToken: string): Promise<string | undefined> {
    if (!/^\d+$/.test(config.applicationId) || !config.botToken || !isDiscordActivityId(activityId) || !accessToken) return undefined;
    const [userResponse, activityResponse] = await Promise.all([
      this.request(`${discordApi}/users/@me`, {
        headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(5000),
      }),
      this.request(`${discordApi}/applications/${config.applicationId}/activity-instances/${activityId}`, {
        headers: { Authorization: `Bot ${config.botToken}` }, signal: AbortSignal.timeout(5000),
      }),
    ]);
    if (!userResponse.ok || !activityResponse.ok) return undefined;
    const user = await userResponse.json() as Partial<DiscordActivityIdentity>;
    const activity = await activityResponse.json() as { application_id?: string; instance_id?: string; users?: string[] };
    if (typeof user.id !== 'string' || typeof user.username !== 'string'
      || activity.application_id !== config.applicationId || activity.instance_id !== activityId
      || !Array.isArray(activity.users) || !activity.users.includes(user.id)) return undefined;
    const ticket = randomBytes(32).toString('base64url');
    this.tickets.set(ticket, { activityId, user: { id: user.id, username: user.username }, expires: Date.now() + ticketLifetimeMs });
    setTimeout(() => this.tickets.delete(ticket), ticketLifetimeMs).unref();
    return ticket;
  }

  consume(ticket: unknown, activityId: string): DiscordActivityIdentity | undefined {
    if (typeof ticket !== 'string') return undefined;
    const record = this.tickets.get(ticket);
    if (record?.activityId !== activityId || Date.now() >= record.expires) return undefined;
    this.tickets.delete(ticket);
    return record.user;
  }

  activeTicketCount(): number {
    const now = Date.now();
    for (const [key, entry] of this.tickets.entries()) {
      if (now >= entry.expires) this.tickets.delete(key);
    }
    return this.tickets.size;
  }
}

export const discordActivityAdmission = new DiscordActivityAdmission();
