import './ui/QuakeHud.css';
import type { LocalGame, Venue } from '../types';
import {
  ARENA_JUMP_PADS,
  ARENA_PICKUP_SPAWNS,
  ARENA_SPAWN_POINTS,
  DEFAULT_QUAKE_VARIANT,
} from './arenaMapConfig';
import { QuakeAnnouncer } from './audio/QuakeAnnouncer';
import { QuakeAudio } from './audio/QuakeAudio';
import { connectArenaTransport, type ArenaNetworkHandle } from './network/ArenaTransport';
import { BotController } from './network/BotController';
import { QUAKE_PHYSICS } from './physics/QuakeMovement';
import { loadQuakeArenaWorld, type LoadedArenaWorld } from './render/ArenaSceneLoader';
import { ArenaView } from './render/ArenaView';
import { MatchStateMachine } from './rules/MatchStateMachine';
import type { QuakeVariantConfig, QuakeWeaponId, Vec3 } from './types';
import { QuakeHud } from './ui/QuakeHud';

const FIXED_STEP_SEC = 1 / 125; // Authentic 125 Hz Quake physics substep loop
const MAX_SUBSTEPS_PER_FRAME = 12;

const ANNOUNCER_LABELS: Record<string, string> = {
  FIGHT: 'FIGHT!',
  QUAD_DAMAGE: 'QUAD DAMAGE!',
  IMPRESSIVE: 'IMPRESSIVE!',
  EXCELLENT: 'EXCELLENT!',
  TAKEN_LEAD: 'YOU HAVE TAKEN THE LEAD!',
};

function parseVariant(raw: unknown): QuakeVariantConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_QUAKE_VARIANT;
  const r = raw as Partial<QuakeVariantConfig>;
  return {
    ...DEFAULT_QUAKE_VARIANT,
    id: typeof r.id === 'string' ? r.id : DEFAULT_QUAKE_VARIANT.id,
    name: typeof r.name === 'string' ? r.name : DEFAULT_QUAKE_VARIANT.name,
    fragLimit: typeof r.fragLimit === 'number' && r.fragLimit > 0 ? r.fragLimit : DEFAULT_QUAKE_VARIANT.fragLimit,
    timeLimitSec:
      typeof r.timeLimitSec === 'number' && r.timeLimitSec > 0 ? r.timeLimitSec : DEFAULT_QUAKE_VARIANT.timeLimitSec,
    respawnDelaySec:
      typeof r.respawnDelaySec === 'number' && r.respawnDelaySec > 0
        ? r.respawnDelaySec
        : DEFAULT_QUAKE_VARIANT.respawnDelaySec,
    postMatchDurationSec:
      typeof r.postMatchDurationSec === 'number' && r.postMatchDurationSec > 0
        ? r.postMatchDurationSec
        : DEFAULT_QUAKE_VARIANT.postMatchDurationSec,
    countdownDurationSec:
      typeof r.countdownDurationSec === 'number' && r.countdownDurationSec > 0
        ? r.countdownDurationSec
        : DEFAULT_QUAKE_VARIANT.countdownDurationSec,
    botCount: typeof r.botCount === 'number' && r.botCount >= 0 ? r.botCount : DEFAULT_QUAKE_VARIANT.botCount,
  };
}

export function create(parent: HTMLElement, rawVariant: unknown, _venue: Venue): LocalGame {
  const variant = parseVariant(rawVariant);
  let openFlag = false;
  let disposed = false;
  let ready = false;
  let frameId = 0;
  let lastNow = 0;
  let physicsAccum = 0;
  let netClock = 0;
  let mouseDown = false;
  let tabHeld = false;

  const events = new AbortController();
  const startupAbort = new AbortController();
  const heldKeys = new Set<string>();

  let hud: QuakeHud | undefined;
  let view: ArenaView | undefined;
  let world: LoadedArenaWorld | undefined;
  let audio: QuakeAudio | undefined;
  let announcer: QuakeAnnouncer | undefined;
  let net: ArenaNetworkHandle | undefined;
  let match: MatchStateMachine | undefined;
  let bots: BotController | undefined;
  const localPlayerId = 'local-player';

  const isPointerLocked = (): boolean => Boolean(view && document.pointerLockElement === view.canvas);

  const requestLock = (): void => {
    try {
      if (!view || disposed || !ready) return;
      void audio?.enable();
      void announcer?.enable();
      view.canvas.focus();
      const lockFn = view.canvas.requestPointerLock as
        | ((options?: { unadjustedMovement?: boolean }) => Promise<void> | void)
        | undefined;
      if (!lockFn) return;
      try {
        const res = lockFn.call(view.canvas, { unadjustedMovement: true });
        if (res && typeof res.catch === 'function') {
          void res.catch(() => {
            try {
              view?.canvas.requestPointerLock?.();
            } catch {
              /* ignore */
            }
          });
        }
      } catch {
        view.canvas.requestPointerLock?.();
      }
    } catch {
      /* PointerLock may be blocked by user gesture policy; button click retries. */
    }
  };

  const exitArena = (): void => {
    dispose();
  };

  const snapArenaPoints = (loaded: LoadedArenaWorld): void => {
    for (const sp of ARENA_SPAWN_POINTS) {
      const h = loaded.collision.sampleFloorHeight(sp.position.x, sp.position.z, sp.position.y + 3.0, 8.0);
      if (h !== undefined) sp.position.y = h;
    }
    for (const pk of ARENA_PICKUP_SPAWNS) {
      const h = loaded.collision.sampleFloorHeight(pk.position.x, pk.position.z, pk.position.y + 2.5, 6.0);
      if (h !== undefined) pk.position.y = h;
    }
    for (const jp of ARENA_JUMP_PADS) {
      const h = loaded.collision.sampleFloorHeight(jp.position.x, jp.position.z, jp.position.y + 2.5, 6.0);
      if (h !== undefined) jp.position.y = h;
    }
  };

  const handleKeyDown = (e: KeyboardEvent): void => {
    if (!openFlag || disposed || !e) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();

    if (key === 'tab') {
      e.preventDefault();
      e.stopImmediatePropagation();
      tabHeld = true;
      return;
    }
    if (key === 'f3') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (match?.phase === 'QUEUE_WARMUP') {
        match.startCountdown();
        net?.sendStartMatch();
      }
      return;
    }
    if (key === 'escape') {
      // Prevent AppShell system menu from opening underneath while arena is active
      e.stopImmediatePropagation();
      heldKeys.clear();
      mouseDown = false;
      return;
    }

    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', '1', '2', '3', '4', '5', '6'].includes(key)) {
      if (isPointerLocked() || ready) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      heldKeys.add(key);
      if (key >= '1' && key <= '6' && match) {
        match.selectWeapon(localPlayerId, Number(key) as QuakeWeaponId);
      }
    }
  };

  const handleKeyUp = (e: KeyboardEvent): void => {
    if (!e) return;
    const key = e.key.toLowerCase();
    if (key === 'tab') tabHeld = false;
    heldKeys.delete(key);
  };

  const handleMouseMove = (e: MouseEvent): void => {
    if (!openFlag || disposed || !match || !isPointerLocked()) return;
    const player = match.actors.get(localPlayerId);
    if (!player) return;
    const sensitivity = 0.0022;
    player.yaw -= e.movementX * sensitivity;
    player.pitch = Math.max(-1.48, Math.min(1.48, player.pitch - e.movementY * sensitivity));
    view?.addMouseSway(e.movementX, e.movementY);
  };

  const handleMouseDown = (e: MouseEvent): void => {
    if (!openFlag || disposed || e.button !== 0) return;
    if (isPointerLocked()) {
      mouseDown = true;
    }
  };

  const handleMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) mouseDown = false;
  };

  const handleWheel = (e: WheelEvent): void => {
    if (!openFlag || disposed || !match || !isPointerLocked()) return;
    e.preventDefault();
    const player = match.actors.get(localPlayerId);
    if (!player) return;
    const owned = ([1, 2, 3, 4, 5, 6] as QuakeWeaponId[]).filter(
      (id) => player.ownedWeapons.has(id) && (id === 1 || player.ammo[id] > 0)
    );
    if (owned.length <= 1) return;
    const idx = Math.max(0, owned.indexOf(player.activeWeapon));
    const step = e.deltaY > 0 ? 1 : -1;
    const next = owned[(idx + step + owned.length) % owned.length];
    match.selectWeapon(localPlayerId, next);
  };

  const tick = (now: number): void => {
    if (!openFlag || disposed || !hud || !view) return;
    const rawDt = lastNow ? Math.max(0, (now - lastNow) / 1000) : 1 / 60;
    const dt = Math.min(0.096, rawDt);
    lastNow = now;

    if (ready && world && match && bots) {
      const local = match.actors.get(localPlayerId);
      if (local) {
        const locked = isPointerLocked();
        const forward = locked
          ? (heldKeys.has('w') || heldKeys.has('arrowup') ? 1 : 0) -
            (heldKeys.has('s') || heldKeys.has('arrowdown') ? 1 : 0)
          : 0;
        const right = locked
          ? (heldKeys.has('d') || heldKeys.has('arrowright') ? 1 : 0) -
            (heldKeys.has('a') || heldKeys.has('arrowleft') ? 1 : 0)
          : 0;
        const jump = locked && heldKeys.has(' ');

        if (match.phase === 'COUNTDOWN' || match.phase === 'POST_MATCH') {
          physicsAccum = 0;
          match.step(Math.min(1.0, rawDt), world.collision.raycastWorld);
        } else {
          physicsAccum = Math.min(physicsAccum + dt, FIXED_STEP_SEC * MAX_SUBSTEPS_PER_FRAME);
          while (physicsAccum >= FIXED_STEP_SEC) {
            physicsAccum -= FIXED_STEP_SEC;
            const cosP = Math.cos(local.pitch);
            const fireDir: Vec3 = {
              x: -Math.sin(local.yaw) * cosP,
              y: Math.sin(local.pitch),
              z: -Math.cos(local.yaw) * cosP,
            };
            const fireOrigin: Vec3 = {
              x: local.position.x,
              y: local.position.y + QUAKE_PHYSICS.eyeHeight,
              z: local.position.z,
            };

            const prevCooldown = local.weaponCooldownSec;
            match.stepActorInput(
              localPlayerId,
              { forward, right, jump, yaw: local.yaw },
              locked && mouseDown,
              fireOrigin,
              fireDir,
              FIXED_STEP_SEC,
              world.collision,
              world.collision.raycastWorld
            );
            if (local.weaponCooldownSec > prevCooldown) {
              const quad = local.quadRemainingSec > 0;
              audio?.playWeaponFire(local.activeWeapon, quad);
              view.triggerRecoil(local.activeWeapon, quad);
            }

            // Step local AI bots at 125 Hz
            bots.stepBots(
              match.actors.values(),
              FIXED_STEP_SEC,
              world.collision.raycastWorld,
              (bot, bInput, bFire, bOrig, bDir) => {
                match!.stepActorInput(
                  bot.id,
                  bInput,
                  bFire,
                  bOrig,
                  bDir,
                  FIXED_STEP_SEC,
                  world!.collision,
                  world!.collision.raycastWorld
                );
              }
            );

            match.step(FIXED_STEP_SEC, world.collision.raycastWorld);
          }
        }

        // Drain audio, announcer & visual cues
        while (match.visualEvents.length > 0) {
          const ev = match.visualEvents.shift()!;
          view.emitVisualEvent(ev, localPlayerId);
          if (ev.type === 'explosion') audio?.playExplosion();
          else if (ev.type === 'jumppad') audio?.playJumpPad();
          else if (ev.type === 'pickup') audio?.playPickup(ev.pickupKind ?? 'health_25');
          else if (ev.type === 'respawn') audio?.playRespawn();
        }
        while (match.hitEvents.length > 0) {
          const hit = match.hitEvents.shift()!;
          if (hit.attackerId === localPlayerId && hit.victimId !== localPlayerId) {
            audio?.playHitBeep(hit.damage, hit.killed);
            hud.triggerHitMarker();
            net?.sendHit(hit.victimId, hit.damage, hit.weaponId);
          }
        }
        while (match.announcerQueue.length > 0) {
          const cue = match.announcerQueue.shift()!;
          announcer?.announce(cue);
          const label = ANNOUNCER_LABELS[cue];
          if (label) hud.showAnnouncerBanner(label);
        }

        netClock += dt;
        if (netClock >= 0.05) {
          netClock = 0;
          net?.sendState(local);
        }

        view.updateAndRender(
          dt,
          match.elapsedSec,
          local,
          match.actors.values(),
          match.pickups,
          match.rockets,
          world.jumpPadRings
        );
        hud.update(
          dt,
          match.phase,
          match.timeRemainingSec,
          match.countdownSec,
          match.postMatchRemainingSec,
          variant.fragLimit,
          net?.modeLabel ?? 'SOLO · 3 BOTS',
          local,
          Array.from(match.actors.values()),
          match.killFeed,
          locked,
          tabHeld,
          match.winnerName
        );
      }
    }

    frameId = requestAnimationFrame(tick);
  };

  const open = (): void => {
    if (openFlag || disposed) return;
    openFlag = true;
    document.documentElement.classList.add('rdo-quake-arena-active');

    audio = new QuakeAudio();
    announcer = new QuakeAnnouncer();
    match = new MatchStateMachine(variant);
    bots = new BotController();

    hud = new QuakeHud(parent, {
      onResumePointerLock: requestLock,
      onStartMatch: () => {
        if (!match) return;
        void audio?.enable();
        void announcer?.enable();
        match.startCountdown();
        net?.sendStartMatch();
        requestLock();
      },
      onToggleMute: () => {
        const muted = audio?.toggleMute() ?? false;
        announcer?.setMuted(muted);
        return muted;
      },
      onExitArena: exitArena,
      exitLabel: _venue?.buildingId === 'bank' ? 'Arena verlassen (Bank)' : 'Arena verlassen (2,5D-Welt)',
    });
    hud.setLoading(true, 'Valentine Sektor A + B wird geladen …');

    view = new ArenaView(hud.root);
    hud.root.prepend(view.canvas);

    window.addEventListener('keydown', handleKeyDown, { capture: true, signal: events.signal });
    window.addEventListener('keyup', handleKeyUp, { capture: true, signal: events.signal });
    window.addEventListener('mousemove', handleMouseMove, { signal: events.signal });
    window.addEventListener('mousedown', handleMouseDown, { signal: events.signal });
    window.addEventListener('mouseup', handleMouseUp, { signal: events.signal });
    window.addEventListener('wheel', handleWheel, { passive: false, signal: events.signal });
    window.addEventListener(
      'blur',
      () => {
        heldKeys.clear();
        mouseDown = false;
        tabHeld = false;
      },
      { signal: events.signal }
    );
    document.addEventListener(
      'pointerlockchange',
      () => {
        if (!isPointerLocked()) {
          heldKeys.clear();
          mouseDown = false;
        }
      },
      { signal: events.signal }
    );
    view.canvas.addEventListener(
      'webglcontextlost',
      (ev) => {
        ev.preventDefault();
        hud?.setLoading(true, 'WebGL-Kontext verloren. Bitte Arena verlassen und neu starten.');
      },
      { signal: events.signal }
    );

    void view
      .preloadAssets(startupAbort.signal)
      .then(() =>
        Promise.all([
          loadQuakeArenaWorld(
            view!.scene,
            (msg) => {
              if (!disposed) hud?.setLoading(true, msg);
            },
            startupAbort.signal,
            view!.assets
          ),
          connectArenaTransport('Outlaw'),
        ])
      )
      .then(([loadedWorld, netHandle]) => {
        if (disposed || !openFlag || !match) {
          loadedWorld.dispose();
          netHandle.dispose();
          return;
        }
        world = loadedWorld;
        net = netHandle;
        snapArenaPoints(loadedWorld);

        match.addActor(localPlayerId, 'Du (Outlaw)', false);
        const botNames = ['Ranger', 'Bitterman', 'Major', 'Razor', 'Sarge'];
        for (let i = 0; i < variant.botCount; i++) {
          match.addActor(`bot-${i + 1}`, botNames[i % botNames.length], true);
        }

        ready = true;
        hud?.setLoading(false);
        void audio?.enable();
        void announcer?.enable();
      })
      .catch((error) => {
        if (disposed) return;
        const msg = error instanceof Error ? error.message : 'Arena konnte nicht geladen werden.';
        hud?.setLoading(true, msg);
      });

    lastNow = performance.now();
    frameId = requestAnimationFrame(tick);
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    openFlag = false;
    ready = false;
    cancelAnimationFrame(frameId);
    startupAbort.abort();
    events.abort();
    heldKeys.clear();

    try {
      if (document.pointerLockElement === view?.canvas) {
        document.exitPointerLock?.();
      }
    } catch {
      /* ignore */
    }
    document.documentElement.classList.remove('rdo-quake-arena-active');

    net?.dispose();
    net = undefined;
    world?.dispose();
    world = undefined;
    view?.dispose();
    view = undefined;
    audio?.dispose();
    audio = undefined;
    announcer?.dispose();
    announcer = undefined;
    hud?.dispose();
    hud = undefined;
  };

  return {
    get isOpen() {
      return openFlag;
    },
    open,
    dispose,
  };
}
