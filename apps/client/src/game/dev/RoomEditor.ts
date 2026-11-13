import {
  ACESFilmicToneMapping, AmbientLight, Box3, Box3Helper, Color, DirectionalLight, OrthographicCamera,
  Plane, Raycaster, Scene, TextureLoader, Vector2, Vector3, WebGLRenderer
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { bootstrapGame, type GameSession } from '../bootstrap';
import { BUILDINGS, createBuildingRegistry } from '../buildings/BuildingRegistry';
import type { BuildingDefinition, Position } from '../buildings/BuildingTypes';
import { isDetachedTarget } from '../input/InputTarget';
import { toRoom, toWorld } from '../buildings/RoomTransform';
import { installRoomAppearance } from '../interiors/RoomAppearance';
import { updateInteriorWalls } from '../interiors/InteriorWalls';
import { createAuthoredRoom } from '../world/AuthoredBank';
import { ModelAssetCache } from '../world/ModelAssetCache';
import { sceneAssetUrl } from '../world/SceneSource';
import {
  applyRoomDraft, canCopyFixture, canMoveFixture, canRemoveFixture, canResizeFixture, canRotateFixture, draftFor,
  fixturePlacementExtents, roomDraftProblems, type RoomDraft, type RoomFixture
} from './RoomDraft';
import './RoomEditor.css';

const storageKey = 'rdo-room-editor-hotel-upper';
const captions: Record<string, string> = {
  'deluxe-wardrobe': 'Schrank', 'deluxe-bed': 'Bett', 'deluxe-nightstand': 'Nachttisch',
  'deluxe-room-carpet': 'Schlafzimmerteppich', 'upper-hall-rug': 'Flurläufer',
  'room-dresser': 'TV-Kommode', 'room-armchair': 'Fernsehsessel', 'hotel-upper-sofa': 'Loungecouch',
  'hotel-upper-picture': 'Bild im Schlafzimmer', 'hotel-upper-lounge-picture': 'Bild in der Lounge',
  'upper-bedroom-table': 'Zweiertisch', 'upper-bedroom-chair-west': 'Stuhl links', 'upper-bedroom-chair-east': 'Stuhl rechts',
  'room-mirror': 'Spiegel', 'room-washstand': 'Waschtisch', 'hotel-toilet': 'Toilette', 'hotel-whirlpool': 'Whirlpool'
};

export function startRoomEditor(root: HTMLElement): () => void {
  const hotel = BUILDINGS.byId.get('hotel')!;
  const floor = hotel.floors.find(floor => floor.id === 'upper')!;
  const layout = floor.layout, base = draftFor(hotel, floor.id);
  const editor = document.createElement('div');
  editor.className = 'rdo-room-editor';
  editor.innerHTML = '<section class="rdo-room-stage" aria-label="Raumansicht"></section>'
    + '<section class="rdo-room-tools" aria-label="Raumeditor"><h1>Raumeditor</h1>'
    + '<label>Gebäude<select aria-label="Gebäude"><option>Saints Hotel</option></select></label>'
    + '<label>Stockwerk<select aria-label="Stockwerk"><option>1. Obergeschoss</option></select></label>'
    + '<div class="rdo-room-row" data-view></div>'
    + '<label>Objekt<select data-objects aria-label="Objekt"></select></label><div class="rdo-room-fields"></div>'
    + '<label class="rdo-room-toggle"><input data-snap type="checkbox" checked>Am Raster und an der Wand einrasten</label>'
    + '<div class="rdo-room-row" data-object-actions></div><label>Möbel hinzufügen<select data-catalog aria-label="Möbel hinzufügen"></select></label>'
    + '<div class="rdo-room-row" data-add></div><div class="rdo-room-row" data-history></div>'
    + '<div class="rdo-room-row" data-file></div><output aria-live="polite"></output>'
    + '<input type="file" data-import hidden accept="application/json,.json"><button data-test type="button">Entwurf begehen</button></section>';
  root.append(editor);
  const stage = editor.querySelector<HTMLElement>('.rdo-room-stage')!;
  const tools = editor.querySelector<HTMLElement>('.rdo-room-tools')!;
  const status = tools.querySelector<HTMLOutputElement>('output')!;
  const objects = tools.querySelector<HTMLSelectElement>('[data-objects]')!;
  const catalog = tools.querySelector<HTMLSelectElement>('[data-catalog]')!;
  const file = tools.querySelector<HTMLInputElement>('[data-import]')!;
  const snap = tools.querySelector<HTMLInputElement>('[data-snap]')!;
  const test = tools.querySelector<HTMLButtonElement>('[data-test]')!;
  const fields = tools.querySelector<HTMLElement>('.rdo-room-fields')!;

  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label', 'Raum. Objekt anklicken und ziehen.');
  stage.append(canvas);
  const scene = new Scene();
  scene.background = new Color('#8b9ba1');
  const lamp = new DirectionalLight('#fff2d7', 2.2);
  lamp.position.set(8, 14, 7);
  scene.add(new AmbientLight('#fff1dd', 2.1), lamp);
  const camera = new OrthographicCamera(-10, 10, 10, -10, .1, 160);
  const loader = new GLTFLoader(), textures = new TextureLoader();
  const assets = new ModelAssetCache(async asset => {
    const gltf = await loader.loadAsync(sceneAssetUrl(asset));
    return { scene: gltf.scene, animations: gltf.animations };
  });
  const highlight = new Box3Helper(new Box3(), '#ffc962');
  scene.add(highlight);
  const ray = new Raycaster(), cursor = new Vector2(), intersection = new Vector3();
  const plane = new Plane(new Vector3(0, 1, 0), -layout.floorY);
  const events = new AbortController();
  let draft = base, current: BuildingDefinition = hotel, selected = 'room-armchair';
  let history = [draft], historyIndex = 0, overhead = false, disposed = false, revision = 0;
  let room: ReturnType<typeof createAuthoredRoom> | undefined;
  let releaseAppearance: (() => void) | undefined;
  let problems: string[] = [];
  let session: GameSession | undefined, playRoot: HTMLElement | undefined, animation = 0;
  let drag: { id: string; start: Vector3; position: Position; moved: boolean } | undefined;
  const getLayout = () => current.floors.find(item => item.id === floor.id)!.layout;
  const getFixture = () => getLayout().fixtures?.find(fixture => fixture.id === selected);
  const report = (text: string) => { status.textContent = text; };
  const listen = (target: EventTarget, name: string, run: (event: Event) => unknown) => {
    target.addEventListener(name, event => {
      try {
        if (!event || disposed || !root.isConnected || event.defaultPrevented || isDetachedTarget(event)) return;
        void Promise.resolve(run(event)).catch(error => {
          if (!disposed) report(error instanceof Error ? error.message : 'Aktion fehlgeschlagen.');
        });
      } catch (error) {
        report(error instanceof Error ? error.message : 'Aktion fehlgeschlagen.');
      }
    }, { signal: events.signal });
  };
  const button = (where: string, label: string, run: () => unknown) => {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    tools.querySelector(where)!.append(element);
    listen(element, 'click', run);
    return element;
  };
  const option = (where: HTMLSelectElement, id: string, text: string) => {
    const item = document.createElement('option');
    item.value = id;
    item.textContent = text;
    where.append(item);
  };
  const getObject = (id: string) => room?.interior.getObjectByName('original-' + id)
    ?? room?.interior.getObjectByName(id);
  const showSelection = () => {
    const object = getObject(selected);
    highlight.visible = Boolean(object);
    if (object) highlight.box.setFromObject(object);
  };
  function resize() {
    const width = Math.max(1, stage.clientWidth), height = Math.max(1, stage.clientHeight);
    const vertical = Math.max(overhead ? 20.4 : 20, 21 * height / width);
    camera.left = -vertical * width / height / 2;
    camera.right = -camera.left;
    camera.top = vertical / 2;
    camera.bottom = -camera.top;
    camera.position.set(layout.x + (overhead ? 0 : 17), layout.floorY + 24, layout.z + (overhead ? 0 : 15));
    camera.up.set(0, overhead ? 0 : 1, overhead ? -1 : 0);
    camera.lookAt(layout.x, layout.floorY, layout.z);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    renderer.setSize(width, height, false);
    if (room) updateInteriorWalls(room.interior, camera.position, 1);
  }
  function redrawRoom() {
    releaseAppearance?.();
    releaseAppearance = undefined;
    if (room) {
      room.support.removeFromParent();
      room.interior.removeFromParent();
      room.dispose();
    }
    const updated = getLayout();
    const generation = ++revision;
    const next = createAuthoredRoom(updated);
    next.interior.visible = true;
    room = next;
    scene.add(next.support, next.interior);
    updateInteriorWalls(next.interior, camera.position, 1);
    showSelection();
    if (updated.appearance) {
      void installRoomAppearance({ ...next, floorY: updated.floorY }, updated.appearance,
        asset => assets.acquire(asset), asset => textures.loadAsync(sceneAssetUrl(asset))).then(appearance => {
        if (disposed || generation !== revision) appearance.dispose();
        else {
          releaseAppearance = () => appearance.dispose();
          showSelection();
        }
      }).catch(error => {
        if (!disposed && generation === revision) console.warn('Raumtexturen konnten nicht geladen werden.', error);
      });
    }
  }
  const fixtureSource = (id: string) => {
    const change = draft.changes.find(item => item.id === id);
    return change && !('remove' in change) ? change.source : id;
  };
  const snapshot = (fixture: RoomFixture, id = fixture.id) => ({
    id, source: fixtureSource(fixture.id),
    position: { ...fixture.position }, size: { ...fixture.size }, yaw: fixture.yaw ?? 0
  });
  function setDraft(next: RoomDraft, remember: boolean) {
    const result = applyRoomDraft(hotel, next);
    problems = roomDraftProblems(hotel, result, next);
    draft = next;
    current = result;
    if (remember) {
      history = [...history.slice(Math.max(0, historyIndex - 48), historyIndex + 1), next];
      historyIndex = history.length - 1;
    }
    if (!getFixture()) selected = getLayout().fixtures?.find(canMoveFixture)?.id ?? '';
    report(problems.join(' ') || (draft.changes.length ? 'Entwurf kann begangen werden.' : 'Hotel-Obergeschoss geladen.'));
    redrawRoom();
    controls();
  }
  function positionFor(fixture: RoomFixture, position: Position): Position {
    if (!snap.checked) return position;
    const e = fixturePlacementExtents(fixture);
    const snapAxis = (value: number, center: number, half: number, extent: number) => {
      const min = center - half + extent + .015, max = center + half - extent - .015;
      if (Math.abs(value - min) < .4) return min;
      if (Math.abs(value - max) < .4) return max;
      return Math.round(value * 4) / 4;
    };
    return { x: snapAxis(position.x, layout.x, layout.width / 2, e.x), y: position.y,
      z: snapAxis(position.z, layout.z, layout.depth / 2, e.z) };
  }
  function move(fixture: RoomFixture, point: Position) {
    const change = { ...snapshot(fixture), position: positionFor(fixture, point) };
    setDraft({ ...draft, changes: [...draft.changes.filter(item => item.id !== change.id), change] }, true);
  }
  const plan = button('[data-view]', 'Grundriss', () => { overhead = true; resize(); controls(); });
  const view = button('[data-view]', '3D-Ansicht', () => { overhead = false; resize(); controls(); });
  const copy = button('[data-object-actions]', 'Duplizieren', () => {
    const fixture = getFixture();
    if (fixture && canCopyFixture(fixture)) add(fixture);
  });
  const remove = button('[data-object-actions]', 'Entfernen', () => {
    const fixture = getFixture();
    if (!fixture || !canRemoveFixture(fixture)) return;
    const changes = draft.changes.filter(item => item.id !== selected);
    if (layout.fixtures?.some(item => item.id === selected)) changes.push({ id: selected, remove: true });
    setDraft({ ...draft, changes }, true);
  });
  const add = (fixture: RoomFixture) => {
    const id = 'entwurf-' + crypto.randomUUID();
    const change = snapshot(fixture, id);
    const changes = [...draft.changes, { ...change, position: { ...change.position, x: change.position.x + .65, z: change.position.z + .65 } }];
    selected = id;
    setDraft({ ...draft, changes }, true);
  };
  for (const fixture of layout.fixtures?.filter(canCopyFixture) ?? []) option(catalog, fixture.id, captions[fixture.id] ?? fixture.id);
  button('[data-add]', 'Hinzufügen', () => {
    const fixture = layout.fixtures?.find(item => item.id === catalog.value);
    if (fixture) add(fixture);
  });
  const undo = button('[data-history]', 'Rückgängig', () => {
    if (historyIndex > 0) setDraft(history[--historyIndex], false);
  });
  const redo = button('[data-history]', 'Wiederholen', () => {
    if (historyIndex + 1 < history.length) setDraft(history[++historyIndex], false);
  });
  button('[data-file]', 'Speichern', () => {
    localStorage.setItem(storageKey, JSON.stringify(draft));
    report('Entwurf in diesem Browser gespeichert.');
  });
  button('[data-file]', 'Exportieren', () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'saints-hotel-obergeschoss.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  button('[data-file]', 'Importieren', () => file.click());
  listen(file, 'change', async () => {
    const candidate = file.files?.[0];
    file.value = '';
    if (!candidate || candidate.size > 50_000) throw new Error('Wähle eine gültige Entwurfsdatei bis 50 KB.');
    const next: RoomDraft = JSON.parse(await candidate.text());
    if (!disposed) setDraft(next, true);
  });
  listen(objects, 'change', () => {
    selected = objects.value;
    showSelection();
    controls();
  });

  const inputs: { key: 'x' | 'z' | 'yaw' | 'sizeX' | 'sizeY' | 'sizeZ'; input: HTMLInputElement }[] = [];
  for (const [key, name] of [
    ['x', 'X'], ['z', 'Z'], ['yaw', 'Drehung (°)'], ['sizeX', 'Breite'], ['sizeY', 'Höhe'], ['sizeZ', 'Tiefe']
  ] as const) {
    const label = document.createElement('label');
    label.textContent = name;
    const input = document.createElement('input');
    input.type = 'number';
    input.step = key === 'yaw' ? '5' : '.05';
    label.append(input);
    fields.append(label);
    inputs.push({ key, input });
    listen(input, 'change', () => {
      const fixture = getFixture();
      if (!fixture || !canMoveFixture(fixture) || !Number.isFinite(input.valueAsNumber)) return;
      const value = input.valueAsNumber;
      const change = snapshot(fixture);
      if (key === 'x' || key === 'z') change.position[key] = value;
      else if (key === 'yaw') change.yaw = value * Math.PI / 180;
      else change.size[key === 'sizeX' ? 'x' : key === 'sizeY' ? 'y' : 'z'] = value;
      setDraft({ ...draft, changes: [...draft.changes.filter(item => item.id !== selected), change] }, true);
    });
  }
  function controls() {
    objects.replaceChildren();
    for (const fixture of getLayout().fixtures ?? []) {
      const draftItem = draft.changes.find(change => change.id === fixture.id);
      const source = draftItem && !('remove' in draftItem) ? draftItem.source : fixture.id;
      const name = captions[source] ?? source;
      option(objects, fixture.id, name + (fixture.id.startsWith('entwurf-') ? ' · Kopie' : !canMoveFixture(fixture) ? ' · geschützt' : ''));
    }
    objects.value = selected;
    const fixture = getFixture();
    if (fixture) {
      const values = { x: fixture.position.x, z: fixture.position.z, yaw: (fixture.yaw ?? 0) * 180 / Math.PI,
        sizeX: fixture.size.x, sizeY: fixture.size.y, sizeZ: fixture.size.z };
      for (const { key, input } of inputs) {
        input.disabled = !canMoveFixture(fixture) || key === 'yaw' && !canRotateFixture(fixture)
          || key.startsWith('size') && !canResizeFixture(fixture);
        input.value = Number(values[key].toFixed(4)).toString();
      }
    }
    copy.disabled = !fixture || !canCopyFixture(fixture);
    remove.disabled = !fixture || !canRemoveFixture(fixture);
    undo.disabled = historyIndex === 0;
    redo.disabled = historyIndex === history.length - 1;
    test.disabled = problems.length > 0;
    plan.setAttribute('aria-pressed', String(overhead));
    view.setAttribute('aria-pressed', String(!overhead));
  }
  function locate(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    cursor.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
    ray.setFromCamera(cursor, camera);
  }
  listen(canvas, 'pointerdown', event => {
    if (!room) return;
    const pointer = event as PointerEvent;
    if (pointer.button !== 0) return;
    locate(pointer);
    const fixtures = new Set(getLayout().fixtures?.map(fixture => fixture.id));
    for (const hit of ray.intersectObjects(room.interior.children, true)) {
      let object = hit.object;
      while (object.parent && object.parent !== room.interior) object = object.parent;
      if (object.parent !== room.interior || !object.visible) continue;
      const id = object.name.replace(/^original-/, '');
      if (!fixtures.has(id)) continue;
      selected = id;
      showSelection();
      controls();
      const fixture = getFixture();
      const point = ray.ray.intersectPlane(plane, intersection);
      if (fixture && canMoveFixture(fixture) && point) {
        drag = { id, start: point.clone(), position: { ...fixture.position }, moved: false };
        canvas.setPointerCapture(pointer.pointerId);
      }
      break;
    }
  });
  const moveAtPointer = (event: PointerEvent) => {
    if (!drag) return;
    locate(event);
    const point = ray.ray.intersectPlane(plane, intersection);
    if (!point) return;
    const start = toRoom(layout, drag.start), end = toRoom(layout, point);
    const dx = end.x - start.x, dz = end.z - start.z;
    if (Math.hypot(dx, dz) > .075) drag.moved = true;
    return { x: drag.position.x + dx, y: drag.position.y, z: drag.position.z + dz };
  };
  listen(canvas, 'pointermove', event => {
    const position = moveAtPointer(event as PointerEvent), fixture = getFixture();
    if (!drag?.moved || !position || !fixture) return;
    const object = getObject(drag.id);
    const next = positionFor(fixture, position);
    if (object) {
      object.position.x = next.x - layout.x;
      object.position.z = next.z - layout.z;
      showSelection();
    }
  });
  listen(canvas, 'pointerup', event => {
    const position = moveAtPointer(event as PointerEvent), fixture = getFixture();
    const moved = drag?.moved;
    drag = undefined;
    if (moved && position && fixture) move(fixture, position);
  });
  listen(canvas, 'pointercancel', () => {
    if (drag?.moved) redrawRoom();
    drag = undefined;
  });
  function stopPreview() {
    session?.dispose();
    session = undefined;
    playRoot?.remove();
    playRoot = undefined;
    editor.hidden = false;
    resize();
    test.focus();
  }
  listen(test, 'click', async () => {
    if (problems.length || session) return;
    const registry = createBuildingRegistry(BUILDINGS.all.map(building => building.id === hotel.id ? current : building));
    const shell = document.createElement('div');
    shell.className = 'rdo-room-play';
    const game = document.createElement('div');
    game.className = 'rdo-room-play-game';
    const back = document.createElement('button');
    back.className = 'rdo-room-play-back';
    back.type = 'button';
    back.textContent = 'Zurück zum Entwurf';
    shell.append(game, back);
    root.append(shell);
    playRoot = shell;
    editor.hidden = true;
    listen(back, 'click', stopPreview);
    const gameSession = bootstrapGame(game, {
      runtimeOptions: { devRoomPreview: { registry, position: toWorld(layout, { x: -323.1, y: layout.floorY, z: -762.35 }) } },
      onStartupError: () => { stopPreview(); report('Spielvorschau konnte nicht gestartet werden.'); }
    });
    session = gameSession;
    await gameSession.ready;
    if (session === gameSession) game.querySelector('canvas')?.focus();
  });
  const sizing = new ResizeObserver(resize);
  sizing.observe(stage);
  resize();
  setDraft(base, false);
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      setDraft(JSON.parse(saved), false);
      history = [draft];
      controls();
    }
  } catch {
    report('Gespeicherter Entwurf passt nicht zu diesem Hotelstand.');
  }
  const draw = () => {
    animation = requestAnimationFrame(draw);
    if (!editor.hidden) renderer.render(scene, camera);
  };
  draw();
  root.dataset.roomEditorReady = 'true';
  function dispose() {
    if (disposed) return;
    disposed = true;
    events.abort();
    sizing.disconnect();
    cancelAnimationFrame(animation);
    session?.dispose();
    playRoot?.remove();
    releaseAppearance?.();
    room?.dispose();
    highlight.dispose();
    renderer.dispose();
    editor.remove();
    delete root.dataset.roomEditorReady;
  }
  listen(window, 'pagehide', dispose);
  return dispose;
}

