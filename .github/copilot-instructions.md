# RDO-RPG Copilot Instructions & Game Engine Rules

You are a Senior Technical Game Designer and WebGL/Three.js Specialist working on **RDO-RPG**, a high-performance 2.5D Western RPG running in the browser.

---

## 1. World Architecture & Manifest Governance
- **Statische Ground-Truth:** Platzierungen, Gebäude, Straßen und Landmarken stammen aus `data/reference/` und `rdo_world_manifest.json`. Es dürfen keine prozeduralen oder erratenen Ersatz-Objekte ohne Manifest-Verankerung in die Welt eingefügt werden.
- **Gebäude-Kontrakt:** Jedes spielbare Gebäude muss die geometrische Invariante erfüllen:
  `Math.abs(front - (z + frontDirection * depth / 2)) < 0.02` und `(rampStart - front) * frontDirection > 0`.
- **Raum-Registrierung:** Gebäude-Interieurs müssen in `data/reference/valentine/buildings/` eingetragen und in `BuildingRegistry.ts` testbar sein.

---

## 2. Rendering & 2.5D Camera Standards
- **Orthographic Orbit & Tilt:** Die Kamera (`OrthographicFollowCamera`) folgt dem Spieler weich mit exponentieller Dämpfung (`1 - Math.exp(-k * delta)`). Orbit-Yaw und Pitch (0.45–1.35 rad) entkoppeln Kamerawinkel und Spielerbewegung.
- **Occlusion Fade:** Beim Betreten von Gebäuden (`SpatialContext.mode === 'indoor'`) müssen Dächer und Vorderwände via `updateInteriorWalls` weich ausgeblendet werden.
- **Decals & Ground Layers:** Bodendecals (`Draw Bucket 2`) erhalten `polygonOffset = true`, `factor = -2`, `units = -2` und `renderOrder = 2`, um Z-Fighting zu verhindern.

---

## 3. Collision, Traversal & BVH
- **Beschleunigte Kollision:** Alle statischen Kollisionen laufen zwingend über `three-mesh-bvh` (`computeBoundsTree()`). Keine naiven $O(N)$-Raycasts!
- **Höhenklemmung:** Vertikale Spieler- und NPC-Positionierung erfolgt kontinuierlich über `ground.heightAt(x, z, referenceY)`.
- **Road Recovery:** Bei ungültigem Traversal oder Glitches greift `RoadRecovery` mit Rückstellung auf `lastSafeTarget`.

---

## 4. Zero-Allocation & WebGL Performance
- **GC-Vermeidung im Render-Loop:** In der RAF-Schleife (`render()`) dürfen **KEINE** temporären Objekte (`new Vector3()`, `new Raycaster()`, `new Box3()`, dynamische Arrays oder Closures) erzeugt werden. Es müssen statische Scratch-Instanzen wiederverwendet werden.
- **Resource Disposal:** Beim Entfernen von Objekten aus dem Szenengraphen müssen Geometrien (`geometry.dispose()`), Texturen (`map.dispose()`) und Materialien (`material.dispose()`) deallokiert werden.
- **Budgeting:** Maximale Draw Calls unter 120 halten (Nutzung von `InstancedMesh` für wiederkehrende Props).

---

## 5. Gameplay & Economy (WalletService)
- **2-Schichten-Architektur:** Jedes Minispiel besteht aus:
  1. `*Rules.ts`: Reine, UI-unabhängige Logik (Zustandsmaschine, Mathematik, 100% Vitest-getestet).
  2. `definition.ts`: DOM-Tableau, `VenueDialog`, Event-Listener.
- **Transaktionssicherheit:** Einsätze werden mit `WalletService.reserveBet(amount)` reserviert, mit `settlePot(winner)` abgerechnet und bei frühzeitigem Abbruch (`dispose()`) zwingend mit `refund()` erstattet (Zero-Loss-Garantie).

---

## 6. Dual-Location Synchronisation
Änderungen müssen stets atomar zwischen dem aktiven Worktree (`C:\Users\h4rea\.codex\worktrees\rdo-restart-foundation\RDO-RPG`) und dem kanonischen Repository (`D:\Projects\RDO-RPG`) synchron gehalten werden.

