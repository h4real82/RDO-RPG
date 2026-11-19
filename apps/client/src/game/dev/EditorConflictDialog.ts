import type {
  RevisionConflictDetails,
  DraftRevision,
  DraftChangeSet,
  ObjectPlacement,
} from '@rdo-rpg/shared';
import type { RoomDraft, Change } from './RoomDraft';

export interface EditorConflictDialogOptions {
  parent: HTMLElement;
  conflictDetails: RevisionConflictDetails;
  localDraft: RoomDraft;
  onLoadServer: (serverRevision: DraftRevision) => void;
  onBranch: (newDraftId: string) => Promise<void>;
  onMerge: (mergedDraft: RoomDraft, serverRevisionId: string) => Promise<void>;
  onCancel?: () => void;
  fetchFn?: typeof fetch;
}

export interface DiffSummary {
  serverAddedFixtures: string[];
  localModifiedFixtures: string[];
  conflictingFixtures: string[];
  materialsChanged: boolean;
  roomsChanged: boolean;
}

export function computeConflictDiff(
  localDraft: RoomDraft,
  serverRevision: DraftRevision
): DiffSummary {
  const serverChanges = serverRevision.changes;
  const localChanges = localDraft.changes;

  const serverAddedIds = new Set(serverChanges.placements?.added?.map((p: ObjectPlacement) => p.id) ?? []);
  const localAddedIds = new Set(localChanges.map((c: Change) => c.id));

  const localModified = localChanges.map((c: Change) => c.id);
  const serverAdded = Array.from(serverAddedIds);

  const conflicting: string[] = [];
  for (const id of localModified) {
    if (serverAddedIds.has(id)) {
      conflicting.push(id);
    }
  }

  const materialsChanged = Boolean(
    serverChanges.materialAssignments && Object.keys(serverChanges.materialAssignments).length > 0
  );
  const roomsChanged = Boolean(
    serverChanges.rooms?.definitions && serverChanges.rooms.definitions.length > 0
  );

  return {
    serverAddedFixtures: serverAdded,
    localModifiedFixtures: localModified,
    conflictingFixtures: conflicting,
    materialsChanged,
    roomsChanged,
  };
}

export function performThreeWayMerge(
  localDraft: RoomDraft,
  serverRevision: DraftRevision
): RoomDraft {
  const serverChanges = serverRevision.changes;
  const localChanges = [...localDraft.changes];

  const localIds = new Set(localChanges.map((c: Change) => c.id));
  const serverAdded = serverChanges.placements?.added ?? [];

  // Merge additions from server that do not conflict with local IDs
  for (const serverPl of serverAdded) {
    if (!localIds.has(serverPl.id)) {
      const mergedChange: Change = {
        id: serverPl.id,
        source: serverPl.id,
        position: { x: serverPl.position.x, y: serverPl.position.y, z: serverPl.position.z },
        yaw: serverPl.yaw ?? 0,
        size: { x: serverPl.size.x, y: serverPl.size.y, z: serverPl.size.z },
        catalogId: serverPl.catalogId,
        roomId: serverPl.roomId,
      };
      localChanges.push(mergedChange);
    } else {
      // Direct ID conflict: preserve local and add server as duplicate with -merged suffix
      const duplicateId = `${serverPl.id}-server-merge`;
      const mergedChange: Change = {
        id: duplicateId,
        source: serverPl.id,
        position: {
          x: serverPl.position.x + 0.5,
          y: serverPl.position.y,
          z: serverPl.position.z + 0.5,
        },
        yaw: serverPl.yaw ?? 0,
        size: { x: serverPl.size.x, y: serverPl.size.y, z: serverPl.size.z },
        catalogId: serverPl.catalogId,
        roomId: serverPl.roomId,
      };
      localChanges.push(mergedChange);
    }
  }

  // Merge material assignments from server
  const mergedMaterials = {
    ...(serverChanges.materialAssignments ?? {}),
    ...(localDraft.materialAssignments ?? {}),
  };

  return {
    ...localDraft,
    baseRevision: serverRevision.id,
    changes: localChanges,
    materialAssignments: mergedMaterials,
  };
}

export class EditorConflictDialog {
  private overlay: HTMLElement;
  private dialog: HTMLElement;
  private disposed = false;

  constructor(private options: EditorConflictDialogOptions) {
    this.overlay = document.createElement('div');
    this.overlay.className = 'rdo-conflict-overlay';
    this.overlay.style.position = 'fixed';
    this.overlay.style.inset = '0';
    this.overlay.style.background = 'rgba(0, 0, 0, 0.75)';
    this.overlay.style.display = 'flex';
    this.overlay.style.alignItems = 'center';
    this.overlay.style.justifyContent = 'center';
    this.overlay.style.zIndex = '99999';

    this.dialog = document.createElement('div');
    this.dialog.className = 'rdo-conflict-dialog';
    this.dialog.style.background = '#211c18';
    this.dialog.style.border = '2px solid #d4af37';
    this.dialog.style.borderRadius = '8px';
    this.dialog.style.padding = '24px';
    this.dialog.style.maxWidth = '640px';
    this.dialog.style.width = '90%';
    this.dialog.style.color = '#ebdcb9';
    this.dialog.style.boxShadow = '0 12px 32px rgba(0, 0, 0, 0.8)';
    this.dialog.style.fontFamily = "'Cinzel', serif";

    this.overlay.append(this.dialog);
    this.render();
    options.parent.append(this.overlay);
  }

  private render(): void {
    const { conflictDetails, localDraft, onLoadServer, onBranch, onMerge, onCancel } = this.options;
    const diff = computeConflictDiff(localDraft, conflictDetails.serverRevision);
    const authorName = conflictDetails.serverRevision.author.displayName;
    const serverRevNum = conflictDetails.serverRevision.revisionNumber;

    this.dialog.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(212,175,55,0.4); padding-bottom:12px; margin-bottom:16px;">
        <h2 style="margin:0; font-size:18px; color:#d4af37;">⚠️ Revisionskonflikt beim Speichern</h2>
        <button type="button" class="rdo-conflict-close" style="background:none; border:none; color:#c5b8a5; font-size:20px; cursor:pointer;">&times;</button>
      </div>

      <p style="font-size:13px; color:#c5b8a5; line-height:1.5; margin:0 0 16px 0; font-family:sans-serif;">
        Ein anderer Bearbeiter (<b>${authorName}</b>) hat zwischenzeitlich eine neuere Version gespeichert.<br />
        <b>Server-Revision:</b> #${serverRevNum} &middot; <b>Deine Basis:</b> ${conflictDetails.clientBaseRevision.slice(0, 8)}...<br />
        <span style="color:#8bc34a;">Deine ungespeicherten lokalen Änderungen wurden NICHT überschrieben.</span>
      </p>

      <div style="background:rgba(0,0,0,0.3); border:1px solid rgba(212,175,55,0.2); border-radius:6px; padding:12px 16px; margin-bottom:20px; font-family:sans-serif; font-size:12.5px;">
        <div style="font-weight:700; color:#ebdcb9; margin-bottom:6px;">Unterschiede (Diff):</div>
        <ul style="margin:0; padding-left:18px; color:#c5b8a5; line-height:1.6;">
          <li><b>Objekte neu auf Server:</b> ${diff.serverAddedFixtures.length}</li>
          <li><b>Objekte lokal geändert:</b> ${diff.localModifiedFixtures.length}</li>
          <li><b>Direkte Konflikte:</b> ${diff.conflictingFixtures.length > 0 ? `<span style="color:#f44336;">${diff.conflictingFixtures.length} Objekte</span>` : 'Keine direkten Kollisionen'}</li>
          ${diff.materialsChanged ? '<li><b>Materialien:</b> Auf dem Server modifiziert</li>' : ''}
        </ul>
      </div>

      <div style="display:flex; flex-direction:column; gap:10px;">
        <button type="button" class="rdo-conflict-btn-load" style="padding:10px 16px; background:rgba(255,255,255,0.08); border:1px solid rgba(212,175,55,0.4); color:#ebdcb9; border-radius:4px; cursor:pointer; text-align:left; font-family:sans-serif;">
          <b style="font-family:'Cinzel',serif; color:#d4af37; display:block; margin-bottom:2px;">1. Server-Stand laden</b>
          <span style="font-size:12px; color:#a09485;">Verwirft deine ungespeicherten lokalen Änderungen und lädt den aktuellen Server-Stand.</span>
        </button>

        <button type="button" class="rdo-conflict-btn-branch" style="padding:10px 16px; background:rgba(212,175,55,0.15); border:1px solid #d4af37; color:#ebdcb9; border-radius:4px; cursor:pointer; text-align:left; font-family:sans-serif;">
          <b style="font-family:'Cinzel',serif; color:#d4af37; display:block; margin-bottom:2px;">2. Als neuen privaten Entwurf abzweigen (Branch)</b>
          <span style="font-size:12px; color:#a09485;">Speichert deine Änderungen verlustfrei als eigenständigen neuen Entwurf auf dem Server.</span>
        </button>

        <button type="button" class="rdo-conflict-btn-merge" style="padding:10px 16px; background:rgba(76,175,80,0.2); border:1px solid #4caf50; color:#c8e6c9; border-radius:4px; cursor:pointer; text-align:left; font-family:sans-serif;">
          <b style="font-family:'Cinzel',serif; color:#81c784; display:block; margin-bottom:2px;">3. Zusammenführen (3-Wege-Merge)</b>
          <span style="font-size:12px; color:#a09485;">Übernimmt neue Server-Objekte und behält deine veränderten Objekte. Speichert anschließend automatisch.</span>
        </button>
      </div>
    `;

    const closeBtn = this.dialog.querySelector('.rdo-conflict-close');
    closeBtn?.addEventListener('click', () => {
      this.close();
      onCancel?.();
    });

    const loadBtn = this.dialog.querySelector('.rdo-conflict-btn-load');
    loadBtn?.addEventListener('click', () => {
      this.close();
      onLoadServer(conflictDetails.serverRevision);
    });

    const branchBtn = this.dialog.querySelector('.rdo-conflict-btn-branch');
    branchBtn?.addEventListener('click', async () => {
      try {
        const timestamp = Date.now();
        const branchDraftId = `${localDraft.buildingId}-${localDraft.floorId}-branch-${timestamp}`;
        this.close();
        await onBranch(branchDraftId);
      } catch (err) {
        console.error('[EditorConflictDialog] Branch error:', err);
      }
    });

    const mergeBtn = this.dialog.querySelector('.rdo-conflict-btn-merge');
    mergeBtn?.addEventListener('click', async () => {
      try {
        const merged = performThreeWayMerge(localDraft, conflictDetails.serverRevision);
        this.close();
        await onMerge(merged, conflictDetails.serverRevision.id);
      } catch (err) {
        console.error('[EditorConflictDialog] Merge error:', err);
      }
    });
  }

  public close(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.overlay.remove();
  }
}
