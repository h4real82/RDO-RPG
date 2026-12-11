import {
  type EditorRole,
  type EditorAction,
  type EditorPermissionsResponse,
  evaluateEditorPermission,
  editorPermissionsResponseSchema,
} from '@rdo-rpg/shared';

export class EditorAccessController {
  private static shared: EditorAccessController | null = null;
  public static getShared(): EditorAccessController {
    if (!EditorAccessController.shared) {
      EditorAccessController.shared = new EditorAccessController();
      void EditorAccessController.shared.load();
    }
    return EditorAccessController.shared;
  }
  public static setShared(controller: EditorAccessController | null): void {
    EditorAccessController.shared = controller;
  }

  permissions: EditorPermissionsResponse | null = null;
  canAccessEditor = false;
  highestRole: EditorRole = 'guest';
  userOwnedTargets: string[] = [];
  loading = false;
  error = '';
  private disposed = false;
  private abort?: AbortController;
  private generation = 0;

  constructor(
    private changed: () => void = () => {},
    private request: typeof fetch = (input, init) => fetch(input, init)
  ) {}

  public hasPermission(action: EditorAction, targetId?: string): boolean {
    return evaluateEditorPermission({
      role: this.highestRole,
      action,
      currentTargetId: targetId,
      userOwnedTargets: this.userOwnedTargets,
    });
  }

  public resetToGuest(): void {
    this.permissions = null;
    this.canAccessEditor = false;
    this.highestRole = 'guest';
    this.userOwnedTargets = [];
    this.error = '';
    this.loading = false;
    this.changed();
  }

  public async load(): Promise<EditorPermissionsResponse | null> {
    this.abort?.abort();
    this.abort = new AbortController();
    const generation = ++this.generation;
    this.loading = true;
    this.error = '';
    this.changed();

    try {
      const res = await this.request('/api/editor/permissions', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
        signal: this.abort.signal,
      });

      if (!res.ok) {
        if (res.status === 401) {
          this.resetToGuest();
          return null;
        }
        throw new Error(`Failed to load permissions (${res.status})`);
      }

      const json = await res.json();
      const parsed = editorPermissionsResponseSchema.parse(json);

      if (this.disposed || generation !== this.generation) return null;

      this.permissions = parsed;
      this.canAccessEditor = parsed.canAccessEditor;
      this.highestRole = parsed.highestRole;
      this.userOwnedTargets = parsed.userOwnedTargets;
      this.loading = false;
      this.changed();
      return parsed;
    } catch (e: any) {
      if (this.disposed || generation !== this.generation) return null;
      this.resetToGuest();
      this.error = e?.message ?? 'Permissions unavailable';
      return null;
    } finally {
      if (!this.disposed && generation === this.generation) {
        this.loading = false;
        this.changed();
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.abort?.abort();
  }
}
