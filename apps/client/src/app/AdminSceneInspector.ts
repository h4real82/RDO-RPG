import {
  apiErrorResponseSchema,
  draftChangeSetSchema,
  getDraftAuditLogResponseSchema,
  getDraftResponseSchema,
  getTargetPublishedResponseSchema,
  TOWN_SCENE_MODELS,
  updateDraftResponseSchema,
  VALENTINE_SCENE_DRAFT,
  VALENTINE_SCENE_TARGET,
  validateDraftResponseSchema,
  type DraftChangeSet,
  type DraftRevision,
  type GetDraftResponse,
} from '@rdo-rpg/world-contracts';
import { bootstrapGame, type GameSession } from '../game/bootstrap';
import type { SceneInspectionPerformance, SceneInspectionSelection } from '../game/SceneInspection';
import { DEFAULT_VALENTINE_START_POINT, findValentineStartPoint, VALENTINE_START_POINTS } from '../game/player/ValentineStartPoints';

const missing = '[NICHT IN SINGLEPLAYER-REFERENZ GEFUNDEN / KLÄRUNGSBEDARF]';
const targetEndpoint = '/api/editor/targets/' + encodeURIComponent(VALENTINE_SCENE_TARGET);
const draftEndpoint = (id: string) => '/api/editor/drafts/' + encodeURIComponent(id);

interface SceneAccess {
  canRead: boolean;
  canEdit: boolean;
  canRelease: boolean;
}

interface InspectorOptions {
  isOwner: boolean;
  pixelRatioCap?: number;
  bootstrap?: typeof bootstrapGame;
  request?: typeof fetch;
}

interface SimulationControls {
  damageBuilding(id: string, amount: number): number;
  reset(): void;
  dispatchWagon(): boolean;
}

function option(label: string, value: string): HTMLOptionElement {
  const element = document.createElement('option');
  element.textContent = label;
  element.value = value;
  return element;
}

function addDetail(list: HTMLElement, label: string, value: string): void {
  const term = document.createElement('dt');
  term.textContent = label;
  const description = document.createElement('dd');
  description.textContent = value;
  list.append(term, description);
}

function selectionDetails(root: HTMLElement, selected: SceneInspectionSelection | null): void {
  root.replaceChildren();
  if (!selected) {
    root.textContent = 'Klicke auf ein Objekt in der Szene.';
    return;
  }
  const title = document.createElement('h3');
  title.textContent = selected.name;
  const list = document.createElement('dl');
  const coordinates = (point: { x: number; y?: number; z: number }) =>
    [point.x, point.y, point.z].filter(value => value !== undefined).map(value => value.toFixed(2)).join(' / ');
  addDetail(list, 'Objekt-ID', selected.id);
  addDetail(list, 'Asset', selected.assetUrl ?? missing);
  addDetail(list, 'Revision', selected.revisionId ?? 'Singleplayer-Referenz');
  addDetail(list, 'Herkunft', selected.provenance ?? missing);
  addDetail(list, 'Position in Valentine', coordinates(selected.position));
  addDetail(list, 'Rig', selected.rigged ? 'Vorhanden' : missing);
  addDetail(list, 'UVs', selected.hasUvs === undefined ? missing : selected.hasUvs ? 'Vorhanden' : 'Fehlen');
  addDetail(list, 'Clips', selected.clips.join(', ') || missing);
  addDetail(list, 'Materialien', selected.materials.join(', ') || missing);
  if (selected.state) addDetail(list, 'Zustand', selected.state);
  if (selected.route?.length) addDetail(list, 'Wegpunkte', selected.route.map(coordinates).join(' → '));
  if (selected.attachments?.length) {
    addDetail(list, 'Gespann-Anker und Versatz', selected.attachments.map(attachment =>
      attachment.role + ' · ' + attachment.anchor + ' · ' + coordinates(attachment.offset)
    ).join(' | '));
  }
  if (selected.wheels?.length) {
    addDetail(list, 'Räder', selected.wheels.map(wheel =>
      wheel.node + ' · Achse ' + wheel.axis + ' · Radius ' + wheel.radius.toLocaleString('de-DE') + ' m'
    ).join(' | '));
  }
  root.append(title, list);
}

function metricText(metrics: SceneInspectionPerformance): string {
  return [
    metrics.drawCalls.toLocaleString('de-DE') + ' Draw Calls',
    metrics.triangles.toLocaleString('de-DE') + ' Dreiecke',
    metrics.frameMs.toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' ms Framezeit',
    metrics.geometries.toLocaleString('de-DE') + ' Geometrien',
    metrics.textures.toLocaleString('de-DE') + ' Texturen',
  ].join(' · ');
}

class SceneRequestError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export function mountAdminSceneInspector(root: HTMLElement, options: InspectorOptions): () => void {
  root.innerHTML = `
    <section class="app-admin-scene" aria-label="Valentine 3D-Szeneninspektor">
      <div class="app-admin-scene-toolbar">
        <label>Startpunkt <select data-scene-start></select></label>
        <button type="button" data-scene-action="inspect">Szene prüfen</button>
        <button type="button" data-scene-action="test" disabled>Solo-Test starten</button>
        <button type="button" data-scene-action="reload">Revisionsstand aktualisieren</button>
      </div>
      <p data-admin-scene-status role="status">Revisionsstand wird geladen …</p>
      <div class="app-admin-scene-grid">
        <div class="app-admin-scene-canvas" data-admin-scene-canvas></div>
        <aside class="app-admin-scene-panel">
          <div data-admin-scene-selection>Klicke auf ein Objekt in der Szene.</div>
          <nav class="app-admin-scene-toolbar" aria-label="Werkzeuge zur Szene">
            <button type="button" data-action="admin-tool-worldeditor">Welteditor</button>
            <button type="button" data-action="admin-tool-assets">Asset-Manager</button>
            <button type="button" data-action="admin-tool-logic">Logik-Konsole</button>
          </nav>
        </aside>
      </div>
      <p data-admin-scene-diagnostics role="status" hidden></p>
      <section class="app-admin-scene-test" data-scene-test-controls hidden>
        <h3>Stadt-Simulation im Solo-Test</h3>
        <p data-scene-simulation-state></p>
        <form data-scene-damage>
          <label>Gebäude <select name="building" required></select></label>
          <label>Schaden <input name="amount" type="number" min="0" max="100" step="any" required></label>
          <button type="submit" disabled>Reparaturfall auslösen</button>
        </form>
        <div class="app-admin-scene-toolbar">
          <button type="button" data-scene-action="dispatch" disabled>Lieferfahrt starten</button>
          <button type="button" data-scene-action="reset-simulation" disabled>Testzustand zurücksetzen</button>
        </div>
      </section>
      <details class="app-admin-scene-panel">
        <summary>Renderwerte und Vergleich</summary>
        <p data-admin-scene-performance>Warte auf Renderwerte.</p>
        <div class="app-admin-scene-toolbar">
          <button type="button" data-scene-action="baseline">Veröffentlichung messen</button>
          <button type="button" data-scene-action="candidate" disabled>Entwurf messen</button>
        </div>
        <dl data-scene-comparison></dl>
      </details>
      <details class="app-admin-scene-panel" data-scene-workflow hidden>
        <summary>Entwurf und Veröffentlichung</summary>
        <dl data-scene-revisions></dl>
        <div data-scene-editor hidden>
          <form data-scene-open>
            <label>Entwurf öffnen <input name="draftId" required></label>
            <button type="submit">Entwurf laden</button>
          </form>
          <form data-scene-preset>
            <h3>Material-Preset</h3>
            <p data-scene-preset-info>Wähle ein Stadtmodell, um ein Preset zuzuweisen.</p>
            <div class="app-admin-scene-fields">
              <label>Preset-ID <input name="presetId" list="admin-scene-presets" required></label>
              <datalist id="admin-scene-presets"></datalist>
              <label>Farbe (Hex) <input name="color" pattern="#[0-9a-fA-F]{6}" required></label>
              <label>Rauheit <input name="roughness" type="number" min="0" max="1" step="any" required></label>
              <label>Metallanteil <input name="metalness" type="number" min="0" max="1" step="any" required></label>
              <label>Albedo-Pfad <input name="albedo" type="text"></label>
              <label>Albedo-SHA-256 <input name="hash" type="text" pattern="[a-fA-F0-9]{64}"></label>
            </div>
            <div class="app-admin-scene-toolbar">
              <button type="button" data-scene-action="load-preset">Preset-Werte laden</button>
              <button type="submit" disabled>Preset dem Modell zuweisen</button>
            </div>
          </form>
          <label class="app-admin-scene-json">Szenendaten (JSON)
            <textarea data-scene-changes rows="10" spellcheck="false"></textarea>
          </label>
          <div class="app-admin-scene-toolbar">
            <button type="button" data-scene-action="undo">Rückgängig</button>
            <button type="button" data-scene-action="redo">Wiederholen</button>
            <button type="button" data-scene-action="working">Arbeitskopie prüfen</button>
            <button type="button" data-scene-action="save">Entwurf speichern</button>
            <button type="button" data-scene-action="validate">Entwurf validieren</button>
            <button type="button" data-scene-action="export">Arbeitskopie exportieren</button>
            <button type="button" data-scene-action="load-server">Server-Version laden</button>
          </div>
          <div data-scene-conflict hidden>
            <p>Deine Arbeitskopie wurde erhalten. Lade die Server-Version oder speichere deine Änderungen als eigenen Entwurf.</p>
            <form data-scene-branch>
              <label>Zweigname <input name="branch" pattern="[A-Za-z0-9_\-]+" required></label>
              <button type="submit">Als Zweig speichern</button>
            </form>
          </div>
        </div>
        <label>Kommentar / Grund <input data-scene-comment type="text"></label>
        <div class="app-admin-scene-toolbar">
          <button type="button" data-scene-action="submit">Zur Freigabe einreichen</button>
          <button type="button" data-scene-action="approve">Genehmigen</button>
          <button type="button" data-scene-action="publish">Veröffentlichen</button>
          <button type="button" data-scene-action="revert">Veröffentlichung zurückrollen</button>
        </div>
        <div data-scene-feedback role="status"></div>
        <details><summary>Revisionsverlauf</summary><ul data-scene-history></ul></details>
        <details><summary>Audit-Verlauf</summary><ul data-scene-audit></ul></details>
      </details>
    </section>`;

  const element = <T extends HTMLElement = HTMLElement>(selector: string) => {
    const node = root.querySelector<T>(selector);
    if (!node) throw new Error('Missing admin scene element: ' + selector);
    return node;
  };
  const actionButton = (action: string) => element<HTMLButtonElement>('[data-scene-action="' + action + '"]');
  const canvas = element('[data-admin-scene-canvas]');
  const status = element('[data-admin-scene-status]');
  const diagnostics = element('[data-admin-scene-diagnostics]');
  const feedback = element('[data-scene-feedback]');
  const selection = element('[data-admin-scene-selection]');
  const liveMetrics = element('[data-admin-scene-performance]');
  const comparison = element('[data-scene-comparison]');
  const testControls = element('[data-scene-test-controls]');
  const buildingSelect = element<HTMLSelectElement>('[data-scene-damage] select[name="building"]');
  const damageButton = element<HTMLButtonElement>('[data-scene-damage] button[type="submit"]');
  const sceneChanges = element<HTMLTextAreaElement>('[data-scene-changes]');
  const presetForm = element<HTMLFormElement>('[data-scene-preset]');
  const draftComment = element<HTMLInputElement>('[data-scene-comment]');
  const draftPicker = element<HTMLInputElement>('[data-scene-open] input');
  const startPoint = element<HTMLSelectElement>('[data-scene-start]');
  const request = options.request ?? fetch;
  const launch = options.bootstrap ?? bootstrapGame;
  const abort = new AbortController();

  let access: SceneAccess = { canRead: false, canEdit: false, canRelease: false };
  let publishedRevision: DraftRevision | null = null;
  let draft: GetDraftResponse | null = null;
  let draftId: string = VALENTINE_SCENE_DRAFT;
  let draftBaseline = '';
  let revisionsLoaded = false;
  let conflict = false;
  let busy = false;
  let session: GameSession | undefined;
  let generation = 0;
  let currentSelection: SceneInspectionSelection | null = null;
  let simControls: SimulationControls | undefined;
  let mode: 'inspect' | 'test' | 'working' | 'baseline' | 'candidate' = 'inspect';
  let undo: string[] = [];
  let redo: string[] = [];
  let trackedText = '';
  let activePreview: { label: string; revisionId: string | undefined; point: string } | undefined;
  let comparisonStart: string | undefined;
  const samples: Partial<Record<'baseline' | 'candidate', { observations: number; sum: SceneInspectionPerformance }>> = {};

  for (const point of VALENTINE_START_POINTS) startPoint.append(option(point.label, point.id));
  startPoint.value = DEFAULT_VALENTINE_START_POINT.id;

  async function api(path: string, body?: object, method = 'POST', allowMissing = false, expectedRevision?: string): Promise<unknown> {
    const response = await request(path, {
      signal: abort.signal, credentials: 'same-origin', cache: 'no-store',
      ...(body ? {
        method,
        headers: {
          'Content-Type': 'application/json', 'X-RDO-Request': '1',
          ...(expectedRevision ? { 'X-RDO-Revision': expectedRevision } : {}),
        },
        body: JSON.stringify(body),
      } : {}),
    });
    if (allowMissing && response.status === 404) return null;
    if (!response.ok) {
      const parsed = apiErrorResponseSchema.safeParse(await response.json().catch(() => undefined));
      throw new SceneRequestError(response.status, parsed.success ? parsed.data.error.message : 'Server antwortet mit HTTP ' + response.status + '.');
    }
    return response.json();
  }

  function showFailure(error: unknown, output: HTMLElement): void {
    if (abort.signal.aborted) return;
    output.textContent = error instanceof Error ? error.message : String(error);
  }

  function changeText(value: string): void {
    if (trackedText === value) return;
    undo.push(trackedText);
    redo = [];
    trackedText = value;
    sceneChanges.value = value;
    renderWorkflow();
  }

  function loadWorkingCopy(): void {
    const value = JSON.stringify(draft?.draft.changes.scene ?? publishedRevision?.changes.scene ?? {}, null, 2);
    sceneChanges.value = value;
    trackedText = value;
    draftBaseline = value;
    undo = [];
    redo = [];
    conflict = false;
    draftPicker.value = draftId;
  }

  function dirty(): boolean { return sceneChanges.value !== draftBaseline; }

  function parseWorkingCopy(): DraftChangeSet {
    const base = draft?.draft.changes ?? publishedRevision?.changes ?? {};
    try {
      return draftChangeSetSchema.parse({ ...base, scene: JSON.parse(sceneChanges.value) });
    } catch (error) {
      throw new Error('Szenendaten sind ungültig. ' + (error instanceof Error ? error.message : String(error)));
    }
  }

  function renderWorkflow(): void {
    element('[data-scene-workflow]').hidden = !access.canRead;
    element('[data-scene-editor]').hidden = !access.canEdit;
    element('[data-scene-conflict]').hidden = !conflict;
    const activeDraft = draft?.draft;
    const ready = revisionsLoaded && !busy;
    actionButton('inspect').disabled = !ready;
    actionButton('reload').disabled = busy;
    actionButton('test').disabled = !ready || !access.canEdit || !activeDraft;
    actionButton('baseline').disabled = !ready;
    actionButton('candidate').disabled = !ready || !access.canEdit || !activeDraft;
    for (const name of ['working', 'save', 'validate', 'export', 'load-server']) actionButton(name).disabled = !ready || !access.canEdit;
    actionButton('save').disabled ||= conflict;
    actionButton('undo').disabled = !undo.length;
    actionButton('redo').disabled = !redo.length;
    actionButton('submit').disabled = !ready || !access.canEdit || dirty() || activeDraft?.status !== 'draft';
    actionButton('approve').hidden = actionButton('publish').hidden = actionButton('revert').hidden = !(options.isOwner && access.canRelease);
    actionButton('approve').disabled = !ready || dirty() || activeDraft?.status !== 'submitted';
    actionButton('publish').disabled = !ready || dirty() || activeDraft?.status !== 'approved';
    actionButton('revert').disabled = !ready || !publishedRevision;
    const revisions = element('[data-scene-revisions]');
    revisions.replaceChildren();
    addDetail(revisions, 'Veröffentlicht', publishedRevision?.id ?? 'Singleplayer-Referenz');
    addDetail(revisions, 'Entwurf', activeDraft ? '#' + activeDraft.revisionNumber + ' · ' + activeDraft.id + ' · ' + activeDraft.status : 'Kein gespeicherter Entwurf');
    if (dirty()) addDetail(revisions, 'Arbeitskopie', 'Ungespeicherte Änderungen');
    if (activePreview) {
      addDetail(revisions, 'Laufende Szene', [activePreview.label, activePreview.revisionId ?? 'Singleplayer-Referenz', activePreview.point].join(' · '));
    }
    const history = element('[data-scene-history]');
    history.replaceChildren();
    for (const entry of draft?.history ?? []) {
      const item = document.createElement('li');
      item.textContent = '#' + entry.revisionNumber + ' · ' + entry.status + ' · ' + entry.author.displayName + ' · ' + new Date(entry.createdAt).toLocaleString('de-DE');
      history.append(item);
    }
    const presets = element<HTMLDataListElement>('#admin-scene-presets');
    try {
      const ids = Object.keys(parseWorkingCopy().scene?.presets ?? {});
      presets.replaceChildren(...ids.map(id => option(id, id)));
    } catch { presets.replaceChildren(); }
  }

  async function refresh(preserveWorkingCopy = false): Promise<void> {
    const [releasePayload, permissionPayload] = await Promise.all([
      api(targetEndpoint + '/published'),
      api(targetEndpoint + '/permissions', undefined, undefined, true).catch((error: unknown) => {
        if (error instanceof SceneRequestError && [401, 403].includes(error.status)) return null;
        throw error;
      }),
    ]);
    const nextPublished = getTargetPublishedResponseSchema.parse(releasePayload);
    const permission = permissionPayload as Partial<SceneAccess> | null;
    const nextAccess = {
      canRead: permission?.canRead === true,
      canEdit: permission?.canRead === true && permission.canEdit === true,
      canRelease: permission?.canRead === true && permission.canRelease === true,
    };
    const draftPayload = nextAccess.canRead ? await api(draftEndpoint(draftId), undefined, undefined, true) : null;
    const nextDraft = draftPayload === null ? null : getDraftResponseSchema.parse(draftPayload);
    if (abort.signal.aborted) return;
    if (preserveWorkingCopy && dirty() && (draft?.draft.id ?? publishedRevision?.id) !== (nextDraft?.draft.id ?? nextPublished.revision?.id)) conflict = true;
    publishedRevision = nextPublished.revision;
    access = nextAccess;
    draft = nextDraft;
    revisionsLoaded = true;
    if (!preserveWorkingCopy || !dirty()) loadWorkingCopy();
    renderWorkflow();
    if (!nextDraft) {
      element('[data-scene-audit]').replaceChildren();
      return;
    }
    const list = element('[data-scene-audit]');
    list.replaceChildren();
    try {
      const audit = getDraftAuditLogResponseSchema.parse(await api(draftEndpoint(draftId) + '/audit-log'));
      if (abort.signal.aborted) return;
      for (const entry of audit.entries) {
        const item = document.createElement('li');
        item.textContent = [entry.event, entry.revisionId, entry.userId, new Date(entry.createdAt).toLocaleString('de-DE'), entry.comment].filter(Boolean).join(' · ');
        list.append(item);
      }
    } catch (error) {
      const item = document.createElement('li');
      showFailure(error, item);
      list.append(item);
    }
  }

  function updatePresetSelection(selected: SceneInspectionSelection | null): void {
    const submit = presetForm.querySelector<HTMLButtonElement>('button[type="submit"]');
    const editable = selected && Object.hasOwn(TOWN_SCENE_MODELS, selected.id);
    if (submit) submit.disabled = !access.canEdit || !editable;
    element('[data-scene-preset-info]').textContent = !editable
      ? 'Wähle ein Stadtmodell, um ein Preset zuzuweisen.'
      : selected.id + (selected.hasUvs ? ' · UVs vorhanden' : ' · Texturzuweisung gesperrt, solange UVs fehlen');
    presetForm.querySelectorAll<HTMLInputElement>('[name="albedo"], [name="hash"]').forEach(field => { field.disabled = !selected?.hasUvs; });
  }

  function recordSample(kind: 'baseline' | 'candidate', metrics: SceneInspectionPerformance): void {
    const sample = samples[kind];
    if (!sample) {
      samples[kind] = { observations: 1, sum: { ...metrics } };
      return;
    }
    if (sample.observations >= 10) return;
    sample.observations++;
    sample.sum = {
      drawCalls: sample.sum.drawCalls + metrics.drawCalls,
      triangles: sample.sum.triangles + metrics.triangles,
      frameMs: sample.sum.frameMs + metrics.frameMs,
      geometries: sample.sum.geometries + metrics.geometries,
      textures: sample.sum.textures + metrics.textures,
    };
    if (sample.observations < 10) return;
    comparison.replaceChildren();
    for (const [label, gathered] of [['Veröffentlichung', samples.baseline], ['Entwurf', samples.candidate]] as const) {
      if (!gathered || gathered.observations < 10) continue;
      const n = gathered.observations;
      const { drawCalls, triangles, frameMs, geometries, textures } = gathered.sum;
      addDetail(comparison, label + ' · ' + n + ' Stichproben', metricText({
        drawCalls: Math.round(drawCalls / n), triangles: Math.round(triangles / n), frameMs: frameMs / n,
        geometries: Math.round(geometries / n), textures: Math.round(textures / n),
      }));
    }
  }

  function start(nextMode: typeof mode): void {
    if (!revisionsLoaded || abort.signal.aborted) return;
    const nextRevision = nextMode === 'test' || nextMode === 'candidate' ? draft?.draft : publishedRevision;
    if ((nextMode === 'test' || nextMode === 'candidate') && (!access.canEdit || !nextRevision)) return;
    const working = nextMode === 'working' ? parseWorkingCopy().scene : undefined;
    const id = ++generation;
    session?.dispose();
    session = undefined;
    activePreview = undefined;
    mode = nextMode;
    simControls = undefined;
    currentSelection = null;
    diagnostics.hidden = true;
    testControls.hidden = mode !== 'test';
    buildingSelect.replaceChildren();
    actionButton('dispatch').disabled = true;
    actionButton('reset-simulation').disabled = true;
    damageButton.disabled = true;
    selectionDetails(selection, null);
    updatePresetSelection(null);
    liveMetrics.textContent = 'Warte auf Renderwerte.';
    status.textContent = 'Valentine wird geladen …';
    const fixedCamera = mode === 'baseline' || mode === 'candidate';
    const point = findValentineStartPoint(startPoint.value) ?? DEFAULT_VALENTINE_START_POINT;
    if (fixedCamera) {
      const comparisonKey = [point.id, canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio, publishedRevision?.id, draft?.draft.id].join('/');
      if (comparisonStart !== comparisonKey) {
        delete samples.baseline;
        delete samples.candidate;
        comparison.replaceChildren();
        comparisonStart = comparisonKey;
      }
      delete samples[mode as 'baseline' | 'candidate'];
    }
    const current = () => !abort.signal.aborted && id === generation;
    let runtimeReady = false;
    try {
      const nextSession = launch(canvas, {
        pixelRatioCap: options.pixelRatioCap,
        onStartupError(error) { if (current()) showFailure(error, status); },
        runtimeOptions: {
          isolatedSimulation: true,
          newGame: true,
          sceneRevision: nextRevision ?? null,
          sceneChanges: working,
          startPointId: point.id,
          isInputCaptured: () => fixedCamera,
          inspection: {
            fixedCamera,
            onSelection(selected) {
              if (!current()) return;
              currentSelection = selected;
              selectionDetails(selection, selected);
              updatePresetSelection(selected);
            },
            onDiagnostics(messages) {
              if (!current()) return;
              diagnostics.textContent = messages.join(' · ');
              diagnostics.hidden = !messages.length;
            },
            onPerformance(metrics) {
              if (!current()) return;
              liveMetrics.textContent = metricText(metrics);
              if (!runtimeReady) return;
              if (mode === 'baseline' || mode === 'candidate') recordSample(mode, metrics);
            },
            onSimulation: mode === 'test' ? (state, controls) => {
              if (!current()) return;
              if (!buildingSelect.childElementCount) {
                for (const building of Object.keys(state.buildings.buildingHealth)) buildingSelect.append(option(building, building));
              }
              simControls = controls;
              damageButton.disabled = !buildingSelect.childElementCount;
              actionButton('dispatch').disabled = !nextRevision?.changes.scene?.wagon || state.trade.deliveryWagon.status !== 'idle';
              actionButton('reset-simulation').disabled = false;
              element('[data-scene-simulation-state]').textContent =
                'Reparaturteam · ' + state.buildings.repairTeam.status + ' | Lieferkutsche · ' + state.trade.deliveryWagon.status
                + (nextRevision?.changes.scene?.wagon ? '' : ' · Gespann ' + missing);
            } : undefined,
          },
        },
      });
      session = nextSession;
      void nextSession.ready.then(() => {
        if (!current()) return;
        runtimeReady = true;
        const labels = { inspect: 'Szeneninspektion', test: 'Isolierter Solo-Test', working: 'Lokale Arbeitskopie', baseline: 'Messung der Veröffentlichung', candidate: 'Messung des Entwurfs' };
        activePreview = { label: labels[mode], revisionId: nextRevision?.id, point: point.label };
        status.textContent = labels[mode] + ' · ' + (nextRevision?.id ?? 'Singleplayer-Referenz') + ' · ' + point.label
          + (fixedCamera ? '' : ' · Bewegung mit WASD, Kamera mit rechter Maustaste');
        renderWorkflow();
        canvas.querySelector('canvas')?.setAttribute('aria-label', '3D-Szene von Valentine');
      }).catch(error => {
        if (!current()) return;
        session = undefined;
        showFailure(error, status);
      });
    } catch (error) {
      if (current()) showFailure(error, status);
    }
  }

  async function transact(task: () => Promise<void>, output = feedback): Promise<void> {
    if (busy || abort.signal.aborted) return;
    busy = true;
    renderWorkflow();
    output.textContent = 'Wird verarbeitet …';
    try { await task(); }
    catch (error) {
      if (error instanceof SceneRequestError && error.status === 409) conflict = true;
      showFailure(error, output);
    } finally {
      if (!abort.signal.aborted) {
        busy = false;
        renderWorkflow();
      }
    }
  }

  function applyPreset(data: FormData): void {
    if (!currentSelection || !Object.hasOwn(TOWN_SCENE_MODELS, currentSelection.id) || !access.canEdit) return;
    const id = String(data.get('presetId') ?? '').trim();
    const color = String(data.get('color') ?? '').trim();
    const roughnessValue = String(data.get('roughness') ?? '').trim();
    const metalnessValue = String(data.get('metalness') ?? '').trim();
    if (!roughnessValue || !metalnessValue) throw new Error('Trage Rauheit und Metallanteil ein.');
    const roughness = Number(roughnessValue);
    const metalness = Number(metalnessValue);
    const url = String(data.get('albedo') ?? '').trim();
    const sha256 = String(data.get('hash') ?? '').trim().toLowerCase();
    if ((url || sha256) && (!url || !sha256 || !currentSelection.hasUvs)) {
      throw new Error('Für Albedo werden passende UVs, Asset-Pfad und Prüfsumme benötigt.');
    }
    const working = parseWorkingCopy();
    const scene = working.scene ?? {};
    const model = scene.models?.[currentSelection.id] ?? {};
    const updated = draftChangeSetSchema.parse({
      ...working,
      scene: {
        ...scene,
        presets: { ...scene.presets, [id]: { color, roughness, metalness, ...(url ? { albedo: { url, sha256 } } : {}) } },
        models: { ...scene.models, [currentSelection.id]: { ...model, materialPresetId: id } },
      },
    });
    changeText(JSON.stringify(updated.scene, null, 2));
    feedback.textContent = 'Preset der Arbeitskopie zugewiesen.';
  }

  const onSubmit = (event: SubmitEvent) => {
    try {
      if (!event || event.defaultPrevented || !(event.target instanceof HTMLFormElement) || !root.contains(event.target)) return;
      const form = event.target;
      if (form !== presetForm && !form.matches('[data-scene-damage], [data-scene-branch], [data-scene-open]')) return;
      event.preventDefault();
      const data = new FormData(form);
      if (form === presetForm) applyPreset(data);
      else if (form.matches('[data-scene-open]') && access.canRead) {
        const id = String(data.get('draftId') ?? '').trim();
        const suffix = id.slice(VALENTINE_SCENE_DRAFT.length + 1);
        if (id !== VALENTINE_SCENE_DRAFT && !(id.startsWith(VALENTINE_SCENE_DRAFT + ':') && /^[A-Za-z0-9_-]+$/.test(suffix))) {
          throw new Error('Diese Entwurfs-ID gehört nicht zur Valentine-Szene.');
        }
        if (dirty()) throw new Error('Speichere die Arbeitskopie oder lade den vorhandenen Serverstand, bevor du den Entwurf wechselst.');
        void transact(async () => {
          const previousId = draftId;
          draftId = id;
          try { await refresh(); }
          catch (error) { draftId = previousId; throw error; }
          feedback.textContent = draft ? 'Entwurf geladen.' : 'Kein Serverentwurf unter dieser ID.';
        });
      }
      else if (form.matches('[data-scene-damage]') && mode === 'test') {
        const damage = Number(data.get('amount'));
        const building = String(data.get('building') ?? '');
        if (building && Number.isFinite(damage) && damage > 0 && damage <= 100) simControls?.damageBuilding(building, damage);
      } else if (form.matches('[data-scene-branch]') && access.canEdit && conflict) {
        const name = String(data.get('branch') ?? '').trim();
        if (!/^[A-Za-z0-9_-]+$/.test(name)) return;
        void transact(async () => {
          const newDraftId = VALENTINE_SCENE_DRAFT + ':' + name;
          await api(draftEndpoint(draftId) + '/branch', {
            newDraftId, baseRevision: draft?.draft.id ?? publishedRevision?.id ?? 'initial',
            changes: parseWorkingCopy(), branchComment: draftComment.value.trim() || undefined,
          });
          draftId = newDraftId;
          await refresh();
          feedback.textContent = 'Arbeitskopie als Zweig gespeichert.';
        });
      }
    } catch (error) { showFailure(error, feedback); }
  };

  const onClick = (event: MouseEvent) => {
    try {
      if (!event || event.defaultPrevented || !(event.target instanceof Element)) return;
      const trigger = event.target.closest<HTMLButtonElement>('[data-scene-action]');
      if (!trigger || trigger.disabled || !root.contains(trigger)) return;
      const action = trigger.dataset.sceneAction;
      if (action === 'inspect' || action === 'test' || action === 'working' || action === 'baseline' || action === 'candidate') {
        start(action);
        return;
      }
      if (action === 'reload') {
        void transact(async () => {
          await refresh(true);
          if (!session) start('inspect');
          else status.textContent = 'Revisionsstand aktualisiert. Die laufende Szene bleibt auf ihrer Startrevision.';
        }, status);
        return;
      }
      if (action === 'undo' || action === 'redo') {
        const source = action === 'undo' ? undo : redo;
        const destination = action === 'undo' ? redo : undo;
        const value = source.pop();
        if (value === undefined) return;
        destination.push(trackedText);
        trackedText = sceneChanges.value = value;
        renderWorkflow();
        return;
      }
      if (action === 'load-server') {
        void transact(async () => { await refresh(); feedback.textContent = 'Server-Version geladen.'; });
        return;
      }
      if (action === 'load-preset') {
        const id = (presetForm.elements.namedItem('presetId') as HTMLInputElement | null)?.value ?? '';
        const preset = parseWorkingCopy().scene?.presets?.[id];
        if (!preset) throw new Error('Dieses Material-Preset ist in der Arbeitskopie nicht vorhanden.');
        const values = { color: preset.color, roughness: String(preset.roughness), metalness: String(preset.metalness), albedo: preset.albedo?.url ?? '', hash: preset.albedo?.sha256 ?? '' };
        for (const [name, value] of Object.entries(values)) {
          const field = presetForm.elements.namedItem(name);
          if (field instanceof HTMLInputElement) field.value = value;
        }
        return;
      }
      if (action === 'dispatch' || action === 'reset-simulation') {
        if (mode !== 'test') return;
        if (action === 'dispatch' && !simControls?.dispatchWagon()) {
          diagnostics.textContent = 'Die Fahrt kann im aktuellen Lieferzustand oder mit den geladenen Assets nicht gestartet werden.';
          diagnostics.hidden = false;
        } else if (action === 'reset-simulation') simControls?.reset();
        return;
      }
      if (action === 'export') {
        const url = URL.createObjectURL(new Blob([sceneChanges.value], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = draftId + '.json';
        link.click();
        URL.revokeObjectURL(url);
        return;
      }
      if (action === 'save') {
        void transact(async () => {
          updateDraftResponseSchema.parse(await api(draftEndpoint(draftId), {
            baseRevision: draft?.draft.id ?? publishedRevision?.id ?? 'initial', changes: parseWorkingCopy(),
          }, 'PUT'));
          await refresh();
          feedback.textContent = 'Entwurf gespeichert.';
        });
        return;
      }
      if (action === 'validate') {
        void transact(async () => {
          const validation = validateDraftResponseSchema.parse(await api(draftEndpoint(draftId) + '/validate', { draftOverride: { changes: parseWorkingCopy() } }));
          const findings = [...validation.errors, ...validation.warnings].map(finding => finding.message);
          feedback.textContent = findings.length ? findings.join(' · ') : 'Validierung bestanden.';
        });
        return;
      }
      if (action === 'submit' || action === 'approve' || action === 'publish' || action === 'revert') {
        const comment = draftComment.value.trim();
        if (!comment) { feedback.textContent = 'Trage einen Kommentar oder Grund ein.'; draftComment.focus(); return; }
        const id = action === 'revert' ? publishedRevision?.draftId : draftId;
        if (!id) return;
        void transact(async () => {
          const expectedRevision = action === 'revert' ? publishedRevision?.id : draft?.draft.id;
          await api(draftEndpoint(id) + '/' + action, action === 'revert' ? { reason: comment } : { comment }, 'POST', false, expectedRevision);
          await refresh();
          feedback.textContent = 'Revisionsstand aktualisiert.';
        });
      }
    } catch (error) { showFailure(error, feedback); }
  };

  const onTextInput = (event: Event) => {
    try {
      if (!event || event.target !== sceneChanges || !root.contains(sceneChanges)) return;
      changeText(sceneChanges.value);
    } catch (error) { showFailure(error, feedback); }
  };
  root.addEventListener('click', onClick);
  root.addEventListener('submit', onSubmit);
  sceneChanges.addEventListener('input', onTextInput);
  renderWorkflow();
  void transact(async () => { await refresh(); start('inspect'); }, status);

  return () => {
    abort.abort();
    root.removeEventListener('click', onClick);
    root.removeEventListener('submit', onSubmit);
    sceneChanges.removeEventListener('input', onTextInput);
    session?.dispose();
  };
}
