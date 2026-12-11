// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { mountAdminSceneInspector } from './AdminSceneInspector';
import type { bootstrapGame } from '../game/bootstrap';

const published = {
  targetId: 'valentine:scene',
  published: false,
  activeRevisionId: null,
  publishedAt: null,
  publishedBy: null,
  revision: null,
};

describe('Valentine administration scene', () => {
  it('starts an isolated inspector, displays only selected object data, and disposes its runtime', async () => {
    const root = document.createElement('div');
    document.body.append(root);
    const dispose = vi.fn();
    const view = {
      ready: Promise.resolve(),
      setPixelRatioCap: vi.fn(),
      closeInteractionMenu: vi.fn(),
      resetToRoad: vi.fn(),
      capturePlayerState: vi.fn(),
      dispose,
    };
    const bootstrap = vi.fn<Parameters<typeof bootstrapGame>, ReturnType<typeof bootstrapGame>>().mockReturnValue(view);
    const request = vi.fn(async (input: RequestInfo | URL) =>
      String(input).endsWith('/published') ? Response.json(published) : new Response(null, { status: 404 })
    );
    const stop = mountAdminSceneInspector(root, { bootstrap, request, isOwner: false });
    try {
      await vi.waitFor(() => expect(bootstrap).toHaveBeenCalledOnce());
      const options = bootstrap.mock.calls[0]?.[1].runtimeOptions;
      expect(options).toMatchObject({ isolatedSimulation: true, sceneRevision: null });
      expect(options?.isInputCaptured?.()).toBe(false);
      options?.inspection?.onSelection({
        id: 'officer-malloy-sr',
        name: 'Deputy',
        assetUrl: '/runtime/NPC/police_deputy_01.glb',
        position: { x: -277, y: 130, z: -794.5 },
        rigged: false,
        hasUvs: false,
        clips: [],
        materials: [],
        state: 'active',
        route: [{ x: -277, z: -794.5 }, { x: -280, z: -794.1 }],
      });
      expect(root.querySelector('[data-admin-scene-selection]')?.textContent).toContain('officer-malloy-sr');
      expect(root.textContent).toContain('/runtime/NPC/police_deputy_01.glb');
      expect(root.textContent).toContain('active');
      expect(root.textContent).toContain('[NICHT IN SINGLEPLAYER-REFERENZ GEFUNDEN / KLÄRUNGSBEDARF]');
      options?.inspection?.onPerformance?.({ drawCalls: 153, triangles: 30001, geometries: 52, textures: 35, frameMs: 18.3 });
      expect(root.querySelector('[data-admin-scene-performance]')?.textContent).toContain('153');
      expect(root.querySelector('[data-scene-action="test"]')).toHaveProperty('disabled', true);
    } finally {
      stop();
      expect(dispose).toHaveBeenCalledOnce();
      root.remove();
    }
  });

  it('requires a successful published revision reload to leave the error state', async () => {
    const root = document.createElement('div');
    document.body.append(root);
    const request = vi.fn(async (input: RequestInfo | URL) =>
      String(input).endsWith('/published') ? new Response(null, { status: 503 }) : new Response(null, { status: 404 })
    );
    const bootstrap = vi.fn<Parameters<typeof bootstrapGame>, ReturnType<typeof bootstrapGame>>();
    const stop = mountAdminSceneInspector(root, { bootstrap, request, isOwner: true });
    try {
      await vi.waitFor(() => expect(root.textContent).toContain('503'));
      expect(bootstrap).not.toHaveBeenCalled();
      expect(root.querySelector('[data-scene-action="reload"]')).toBeTruthy();
    } finally {
      stop();
      root.remove();
    }
  });

  it('retains an edited working copy on save conflict and applies undo without restarting the scene', async () => {
    const root = document.createElement('div');
    document.body.append(root);
    const bootstrap = vi.fn<Parameters<typeof bootstrapGame>, ReturnType<typeof bootstrapGame>>().mockReturnValue({
      ready: Promise.resolve(),
      setPixelRatioCap: vi.fn(),
      closeInteractionMenu: vi.fn(),
      resetToRoad: vi.fn(),
      capturePlayerState: vi.fn(),
      dispose: vi.fn(),
    });
    const request = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/published')) return Response.json(published);
      if (String(input).endsWith('/permissions')) return Response.json({ canRead: true, canEdit: true, canRelease: false });
      if (init?.method === 'PUT') {
        return Response.json({ error: { code: 'revision_conflict', message: 'Basisrevision ist veraltet.' } }, { status: 409 });
      }
      return new Response(null, { status: 404 });
    });
    const stop = mountAdminSceneInspector(root, { bootstrap, request, isOwner: false });
    try {
      const save = root.querySelector<HTMLButtonElement>('[data-scene-action="save"]');
      const undo = root.querySelector<HTMLButtonElement>('[data-scene-action="undo"]');
      const textarea = root.querySelector<HTMLTextAreaElement>('[data-scene-changes]');
      expect(textarea).not.toBeNull();
      await vi.waitFor(() => expect(save?.disabled).toBe(false));
      textarea!.value = '{"presets":{}}';
      textarea!.dispatchEvent(new Event('input', { bubbles: true }));
      save?.click();
      await vi.waitFor(() => expect(root.querySelector('[data-scene-feedback]')?.textContent).toContain('Basisrevision ist veraltet.'));
      expect(root.querySelector('[data-scene-conflict]')).toHaveProperty('hidden', false);
      expect(textarea?.value).toBe('{"presets":{}}');
      undo?.click();
      expect(textarea?.value).toBe('{}');
      expect(bootstrap).toHaveBeenCalledOnce();
      expect(root.querySelector('[data-scene-action="publish"]')).toHaveProperty('hidden', true);
    } finally {
      stop();
      root.remove();
    }
  });
});
