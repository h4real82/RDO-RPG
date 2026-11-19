export interface UserSessionState {
  id: string;
  username: string;
  role: string;
  isOwner: boolean;
}

const STORAGE_KEY = 'rdo_user_session_v1';

export class UserSessionStore {
  private static user: UserSessionState | null = null;
  private static listeners: Array<(user: UserSessionState | null) => void> = [];

  static getUser(): UserSessionState | null {
    if (this.user) return this.user;
    try {
      if (typeof window !== 'undefined') {
        const stored = window.sessionStorage?.getItem(STORAGE_KEY) ?? window.localStorage?.getItem(STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored) as UserSessionState;
          if (parsed && typeof parsed.id === 'string' && typeof parsed.username === 'string') {
            this.user = parsed;
            return parsed;
          }
        }
      }
    } catch {
      // In-memory fallback
    }
    return null;
  }

  static setUser(user: UserSessionState | null): void {
    this.user = user;
    try {
      if (typeof window !== 'undefined') {
        if (user) {
          const json = JSON.stringify(user);
          window.sessionStorage?.setItem(STORAGE_KEY, json);
          window.localStorage?.setItem(STORAGE_KEY, json);
        } else {
          window.sessionStorage?.removeItem(STORAGE_KEY);
          window.localStorage?.removeItem(STORAGE_KEY);
        }
      }
    } catch {
      // In-memory fallback
    }
    for (const listener of this.listeners) {
      try {
        listener(user);
      } catch (err) {
        console.error('[UserSessionStore] Listener error:', err);
      }
    }
  }

  static subscribe(listener: (user: UserSessionState | null) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  static isLoggedIn(): boolean {
    return this.getUser() !== null;
  }

  static isAdmin(): boolean {
    const user = this.getUser();
    return Boolean(user && user.role.toUpperCase() === 'ADMIN');
  }

  static isOwner(): boolean {
    const user = this.getUser();
    return Boolean(user && user.isOwner === true);
  }
}
