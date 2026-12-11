import type { EditorCollaborator, DraftHeartbeatResponse } from '@rdo-rpg/shared';

export interface EditorCollaborationControllerOptions {
  draftId: string;
  heartbeatIntervalMs?: number;
  fetchFn?: typeof fetch;
  onCollaboratorsChanged?: (collaborators: EditorCollaborator[]) => void;
  onError?: (err: unknown) => void;
}

export class EditorCollaborationController {
  private timer: any = null;
  private disposed = false;
  private activeCollaborators: EditorCollaborator[] = [];
  private draftId: string;
  private heartbeatIntervalMs: number;
  private fetchFn: typeof fetch;
  private onCollaboratorsChanged?: (collaborators: EditorCollaborator[]) => void;
  private onError?: (err: unknown) => void;
  private beforeUnloadHandler?: () => void;

  constructor(options: EditorCollaborationControllerOptions) {
    this.draftId = options.draftId;
    this.heartbeatIntervalMs = options.heartbeatIntervalMs ?? 15_000;
    this.fetchFn = options.fetchFn ?? ((input, init) => fetch(input, init));
    this.onCollaboratorsChanged = options.onCollaboratorsChanged;
    this.onError = options.onError;

    this.beforeUnloadHandler = () => {
      this.releaseLeaseSync();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', this.beforeUnloadHandler);
    }
  }

  public start(): void {
    if (this.disposed) return;
    this.stop();
    void this.sendHeartbeat();
    this.timer = setInterval(() => {
      void this.sendHeartbeat();
    }, this.heartbeatIntervalMs);
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public getActiveCollaborators(): readonly EditorCollaborator[] {
    return this.activeCollaborators;
  }

  public async sendHeartbeat(): Promise<void> {
    if (this.disposed) return;
    try {
      const res = await this.fetchFn(`/api/editor/drafts/${encodeURIComponent(this.draftId)}/heartbeat`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-RDO-Request': '1',
          Origin: typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:4180',
        },
      });

      if (!res.ok) {
        throw new Error(`Heartbeat failed with HTTP ${res.status}`);
      }

      const data = (await res.json()) as DraftHeartbeatResponse;
      this.activeCollaborators = data.activeCollaborators ?? [];
      this.onCollaboratorsChanged?.(this.activeCollaborators);
    } catch (err) {
      this.onError?.(err);
    }
  }

  public async releaseLease(): Promise<void> {
    try {
      await this.fetchFn(`/api/editor/drafts/${encodeURIComponent(this.draftId)}/lease`, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: {
          'X-RDO-Request': '1',
          Origin: typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:4180',
        },
      });
    } catch {
      // Ignored during dispose
    }
  }

  private releaseLeaseSync(): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const url = `/api/editor/drafts/${encodeURIComponent(this.draftId)}/lease`;
        navigator.sendBeacon(url);
      }
    } catch {
      // Ignored
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();
    if (this.beforeUnloadHandler && typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', this.beforeUnloadHandler);
    }
    void this.releaseLease();
  }
}
