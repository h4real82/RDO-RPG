import { describe, it, expect, beforeEach } from 'vitest';
import { UserSessionStore, type UserSessionState } from './UserSessionStore';

describe('UserSessionStore', () => {
  beforeEach(() => {
    UserSessionStore.setUser(null);
  });

  it('stores and retrieves user session state correctly', () => {
    expect(UserSessionStore.getUser()).toBeNull();
    expect(UserSessionStore.isLoggedIn()).toBe(false);
    expect(UserSessionStore.isAdmin()).toBe(false);
    expect(UserSessionStore.isOwner()).toBe(false);

    const user: UserSessionState = {
      id: 'test-user-id',
      username: 'h4real',
      role: 'ADMIN',
      isOwner: true
    };

    UserSessionStore.setUser(user);

    const fetched = UserSessionStore.getUser();
    expect(fetched).toEqual(user);
    expect(UserSessionStore.isLoggedIn()).toBe(true);
    expect(UserSessionStore.isAdmin()).toBe(true);
    expect(UserSessionStore.isOwner()).toBe(true);
  });

  it('correctly handles non-admin and non-owner roles', () => {
    const user: UserSessionState = {
      id: 'regular-user',
      username: 'CowboyBob',
      role: 'USER',
      isOwner: false
    };

    UserSessionStore.setUser(user);

    expect(UserSessionStore.isLoggedIn()).toBe(true);
    expect(UserSessionStore.isAdmin()).toBe(false);
    expect(UserSessionStore.isOwner()).toBe(false);
  });

  it('handles admin without owner status', () => {
    const admin: UserSessionState = {
      id: 'mod-1',
      username: 'Sheriff',
      role: 'ADMIN',
      isOwner: false
    };

    UserSessionStore.setUser(admin);

    expect(UserSessionStore.isLoggedIn()).toBe(true);
    expect(UserSessionStore.isAdmin()).toBe(true);
    expect(UserSessionStore.isOwner()).toBe(false);
  });

  it('notifies subscribers upon user state changes', () => {
    const history: Array<UserSessionState | null> = [];
    const unsubscribe = UserSessionStore.subscribe((u) => history.push(u));

    const user: UserSessionState = {
      id: 'u1',
      username: 'h4real',
      role: 'ADMIN',
      isOwner: true
    };

    UserSessionStore.setUser(user);
    UserSessionStore.setUser(null);
    unsubscribe();
    UserSessionStore.setUser(user);

    expect(history.length).toBe(2);
    expect(history[0]).toEqual(user);
    expect(history[1]).toBeNull();
  });
});
