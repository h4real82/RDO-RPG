// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { EditorAccessController } from './EditorAccessController';

describe('EditorAccessController', () => {
  it('initializes with guest defaults and canAccessEditor false', () => {
    const controller = new EditorAccessController();
    expect(controller.highestRole).toBe('guest');
    expect(controller.canAccessEditor).toBe(false);
    expect(controller.userOwnedTargets).toEqual([]);
    expect(controller.hasPermission('draft:edit')).toBe(false);
    expect(controller.hasPermission('read')).toBe(true);
  });

  it('loads and caches permissions for authorized modeler', async () => {
    const fakePermissions = {
      accountId: '00000000-0000-4000-8000-000000000001',
      displayName: 'Master Architect',
      roles: ['modeler'],
      highestRole: 'modeler',
      assignments: [{ role: 'modeler', targetId: 'valentine:hotel:upper' }],
      userOwnedTargets: ['valentine:hotel:upper'],
      canAccessEditor: true,
      allowedActions: ['read', 'preview', 'draft:edit', 'placements:modify', 'geometry:modify', 'submit'],
    };

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => fakePermissions,
    });

    const changedSpy = vi.fn();
    const controller = new EditorAccessController(changedSpy, fetchMock as any);

    const result = await controller.load();
    expect(result).not.toBeNull();
    expect(controller.canAccessEditor).toBe(true);
    expect(controller.highestRole).toBe('modeler');
    expect(controller.userOwnedTargets).toContain('valentine:hotel:upper');
    expect(changedSpy).toHaveBeenCalled();

    // Check scoped permissions
    expect(controller.hasPermission('draft:edit', 'valentine:hotel:upper')).toBe(true);
    expect(controller.hasPermission('geometry:modify', 'valentine:hotel:upper')).toBe(true);
    expect(controller.hasPermission('draft:edit', 'valentine:bank:ground')).toBe(false);
    expect(controller.hasPermission('approve', 'valentine:hotel:upper')).toBe(false);
  });

  it('resets to guest on 401 unauthorized response', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ error: { code: 'unauthorized', message: 'No session' } }),
    });

    const controller = new EditorAccessController(() => {}, fetchMock as any);
    controller.highestRole = 'server_admin';
    controller.canAccessEditor = true;

    const result = await controller.load();
    expect(result).toBeNull();
    expect(controller.canAccessEditor).toBe(false);
    expect(controller.highestRole).toBe('guest');
  });
});
