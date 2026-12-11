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
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error ?? 'accounts_unavailable'), { status: res.status });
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
      this.profile = data.profile;
      this.capabilities = { ...caps, ...data.capabilities };
      this.state = 'authenticated';
      this.isLocal = false;
      WalletService.setActiveProfile(data.profile, true);
      UserSessionStore.setUser({
        id: data.profile.id,
        username: data.profile.displayName,
        role: (data.profile.role ?? 'user').toUpperCase(),
        isOwner: Boolean(data.profile.isOwner)
      });
    } catch (e) {
      if (this.disposed || generation !== this.generation) return;
      const err = e as Error & { status?: number };
      if (err.status === 401) {
        this.profile = null;
        this.state = 'signed-out';
        this.isLocal = false;
        WalletService.setActiveProfile(null, false);
        UserSessionStore.setUser(null);
      } else if (err.message === 'password_update_required') {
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

  useGuestProfile() {
    const local = LocalAccountStore.getProfile();
    this.profile = local;
    this.capabilities = { accounts: true, persistentGameplay: false, password: false, discordLink: false };
    this.state = 'authenticated';
    this.isLocal = true;
    WalletService.setActiveProfile(local, false);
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
        this.profile = null;
        this.state = 'signed-out';
        this.isLocal = false;
        WalletService.setActiveProfile(null, false);
        this.busy = false;
        this.changed();
        return { state: 'signed-out' };
      }
    }

    try {
      const data = await this.call(path, body, method);
      if (this.disposed || generation !== this.generation) return null;
      if (data.user) {
        UserSessionStore.setUser({
          id: data.user.id,
          username: data.user.username,
          role: (data.user.role ?? 'user').toUpperCase(),
          isOwner: Boolean(data.user.isOwner)
        });
      } else if (data.profile) {
        this.profile = data.profile;
        this.state = 'authenticated';
        this.isLocal = false;
        WalletService.setActiveProfile(data.profile, true);
        UserSessionStore.setUser({
          id: data.profile.id,
          username: data.profile.displayName,
          role: (data.profile.role ?? 'user').toUpperCase(),
          isOwner: Boolean(data.profile.isOwner)
        });
      }
      if (data.profile && data.user) {
        this.profile = data.profile;
        this.state = 'authenticated';
        this.isLocal = false;
        WalletService.setActiveProfile(data.profile, true);
      }
      if (data.state === 'verification-required' || data.state === 'reset-requested' || data.state === 'password-update') {
        this.state = data.state;
      }
      if (data.state === 'signed-out') {
        this.profile = null;
        this.state = 'signed-out';
        this.isLocal = false;
        WalletService.setActiveProfile(null, false);
        UserSessionStore.setUser(null);
      }
      if (path === '/auth/login') {
        if (!data.profile) throw new Error('invalid_credentials');
        this.profile = data.profile;
        this.state = 'authenticated';
        this.isLocal = false;
        WalletService.setActiveProfile(data.profile, true);
        UserSessionStore.setUser({id:data.profile.id,username:data.profile.displayName,role:(data.profile.role??'user').toUpperCase(),isOwner:Boolean(data.profile.isOwner)});
      }
      if (path === '/auth/logout' || path === '/auth/logout-all') {
        this.profile = null;this.state='signed-out';this.isLocal=false;
        WalletService.setActiveProfile(null,false);UserSessionStore.setUser(null);
      }
      return data;
    } catch (e) {
      if (!this.disposed && generation === this.generation) {
        const err = e as Error;
        this.error = err.message;
        if ((e as any).status === 401 && path !== '/auth/login') {
          this.profile = null;
          this.state = 'signed-out';
          this.isLocal = false;
          WalletService.setActiveProfile(null, false);
        }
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
