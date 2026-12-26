import type { PlayerAccount, AccountCapabilities, AccountState } from '@rdo-rpg/shared';
import { LocalAccountStore } from '../game/economy/LocalAccountStore';
import { WalletService } from '../game/economy/WalletService';
import { UserSessionStore } from './UserSessionStore';

export class AccountController {
  state: AccountState = 'checking';
  profile: PlayerAccount | null = null;
  capabilities: AccountCapabilities = {};
  busy = false;
  error = '';
  message = '';
  private generation = 0;
  private disposed = false;
  private abort?: AbortController;
  private isLocal = false;

  constructor(
    private changed: () => void,
    private request: typeof fetch = (input, init) => fetch(input, init)
  ) {}

  private async call(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST') {
    const res = await this.request('/api' + path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      signal: this.abort?.signal,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json', 'X-RDO-Request': '1' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    }).catch(() => { throw new Error('accounts_unavailable'); });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw Object.assign(new Error(data?.error ?? 'accounts_unavailable'), { status: res.status });
    if (!data || typeof data !== 'object') throw new Error('accounts_unavailable');
    return data;
  }

  private begin() {
    this.abort?.abort();
    this.abort = new AbortController();
    this.busy = true;
    this.error = '';
    this.message = '';
    return ++this.generation;
  }

  async load() {
    const generation = this.begin();
    if (!this.profile) this.state = 'checking';
    this.changed();
    try {
      const caps = await this.call('/auth/capabilities');
      if (this.disposed || generation !== this.generation) return;
      this.capabilities = caps;
      if (!caps.accounts) throw new Error('accounts_unavailable');
      const data = await this.call('/me');
      if (this.disposed || generation !== this.generation) return;
      if (!data.profile?.id) throw new Error('accounts_unavailable');
      this.capabilities = { ...caps, ...data.capabilities };
      this.setProfile(data.profile);
    } catch (e) {
      if (this.disposed || generation !== this.generation) return;
      const err = e as Error & { status?: number };
      if (err.status === 401 || err.message === 'account_banned') {
        this.setProfile(null);
        if (err.message === 'account_banned') this.error = err.message;
      } else if (err.message === 'password_update_required') {
        this.setProfile(null);
        this.state = 'password-update';
      } else {
        this.state = 'unavailable';
        this.error = err.message;
        if (!this.profile) {
          this.profile = null;
          WalletService.setActiveProfile(null, false);
        }
      }
    } finally {
      if (!this.disposed && generation === this.generation) {
        this.busy = false;
        this.changed();
      }
    }
  }

  private setProfile(profile: PlayerAccount | null) {
    this.profile = profile;
    this.state = profile ? 'authenticated' : 'signed-out';
    this.isLocal = false;
    WalletService.setActiveProfile(profile, Boolean(profile));
    UserSessionStore.setUser(profile ? {
      id: profile.id,
      username: profile.displayName,
      role: (profile.role ?? 'user').toUpperCase(),
      isOwner: Boolean(profile.isOwner),
    } : null);
  }

  useGuestProfile() {
    const local = LocalAccountStore.getProfile();
    this.profile = local;
    this.capabilities = { accounts: true, persistentGameplay: false, password: false, discordLink: false };
    this.state = 'authenticated';
    this.isLocal = true;
    WalletService.setActiveProfile(local, false);
    UserSessionStore.setUser(null);
    this.changed();
  }

  async action(path: string, body: unknown, method = 'POST'): Promise<any> {
    const generation = this.begin();
    this.changed();

    // Local dev emulation for offline guest profiles
    if (this.isLocal) {
      if (path === '/me' && method === 'PATCH') {
        const name = typeof body === 'object' && body && 'displayName' in body ? String((body as any).displayName) : 'Outlaw';
        const updated = LocalAccountStore.setDisplayName(name);
        this.profile = updated;
        this.state = 'authenticated';
        WalletService.setActiveProfile(updated, false);
        this.busy = false;
        this.changed();
        return { profile: updated };
      }
      if (path === '/auth/logout' || path === '/auth/logout-all') {
        this.setProfile(null);
        this.busy = false;
        this.changed();
        return { state: 'signed-out' };
      }
    }

    try {
      const data = await this.call(path, body, method);
      if (this.disposed || generation !== this.generation) return null;
      if ((path === '/auth/login' || (path === '/auth/register' && data.state !== 'verification-required')) && !data.profile?.id) {
        throw new Error('accounts_unavailable');
      }
      if (data.profile?.id) this.setProfile(data.profile);
      if (data.state === 'verification-required' || data.state === 'password-update') {
        this.setProfile(null);
        this.state = data.state;
      }
      if (data.state === 'signed-out' || path === '/auth/logout' || path === '/auth/logout-all') {
        this.setProfile(null);
      }
      if (data.verified) this.message = 'E-Mail bestätigt. Du kannst dich jetzt anmelden.';
      if (data.reset) this.message = 'Passwort geändert. Du kannst dich jetzt erneut anmelden.';
      if (data.accepted && path === '/auth/password-reset') this.message = 'Wenn zu dieser Adresse ein Konto gehört und der Versand verfügbar ist, erhältst du eine E-Mail.';
      return data;
    } catch (e) {
      if (!this.disposed && generation === this.generation) {
        const err = e as Error;
        this.error = err.message;
        if (err.message === 'sign_in_required' || err.message === 'account_banned') this.setProfile(null);
      }
      return null;
    } finally {
      if (!this.disposed && generation === this.generation) {
        this.busy = false;
        this.changed();
      }
    }
  }

  feedback(message: string) {
    this.error = message;
    this.changed();
  }

  dispose() {
    this.disposed = true;
    this.generation++;
    this.abort?.abort();
  }
}
