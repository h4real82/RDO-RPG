---
name: threejs-25d-tilemap-rendering
description: Best practices for 2.5D orthographic map rendering, chunk streaming, multi-layer terrain shaders, and occlusion handling in Three.js WebGL.
---

# Skill: 2.5D Tile- & Chunk-Map-Rendering in Three.js

Dieser Skill definiert architektonische und grafische Standards für das Rendering großflächiger 2.5D-Western-Umgebungen in Three.js unter Berücksichtigung von Original-Rockstar-Assets, Terrain-Splatmapping und flüssigem Chunk-Streaming.

---

## 1. Chunk-Streaming & Spatial Partitioning

1. **Chunk-Grid-Aufteilung**:
   - Die Welt ist in diskrete quadratische Sektoren aufgeteilt (z. B. `chunkId: "-2:-3"` mit fester Seitenlänge, z. B. 64 m oder 128 m).
   - Der `WorldChunkManager` beobachtet kontinuierlich die Spielerposition `(player.x, player.z)` und instanziiert nur Chunks innerhalb des Sichtbarkeitsradius (Active Radius = 1–2 Chunks).
2. **Lifecycle von Placements**:
   - Jedes sichtbare Objekt wird über einen `ModelAssetCache.acquire(asset)`-Lease geladen.
   - Beim Verlassen des Radius muss die `dispose()`-Methode des Leases aufgerufen werden: Geometrien und Texturen werden dedupliziert im Cache behalten, aber die Szene-Knoten (`Group`, `Mesh`) werden aus dem Szenengraph entfernt.
3. **Frustum & Bounding Box Culling**:
   - Für alle statischen Meshes muss `geometry.computeBoundingBox()` und `geometry.computeBoundingSphere()` garantiert sein.
   - `mesh.frustumCulled = true` muss für alle Exterior-Objekte aktiv bleiben.

---

## 2. Multi-Layer Terrain & Decals

1. **4-Layer Terrain Splatting**:
   - Geländeoberflächen nutzen Multitexturing über spezifische Shader-Attribute (`uv`, `uv1`, `uv2`, `color_1` für Layer-Gewichtungen).
   - `disableTerrainVertexColorMultiplication()` stellt sicher, dass Vertex-Farben nicht fälschlich als reine Diffuse-Multiplikatoren interpretiert werden, sondern als Splatmap-Alpha-Kanal.
2. **Straßen-, Gleis- & Bodendecals (`Draw Bucket 2`)**:
   - Decals (z. B. Wagenspuren, Schotter, Fußwege) müssen mit `polygonOffset = true`, `polygonOffsetFactor = -2` und `polygonOffsetUnits = -2` gerendert werden, um Z-Fighting auf ebenem Boden zu verhindern.
   - `renderOrder = 2` stellt sicher, dass Bodendecals nach dem Terrain, aber vor dynamischen Entitäten gezeichnet werden.
   - Ist `albedo_opacity === 0` (reines Normal-/Roughness-Decal), wird `colorWrite = false` und `depthWrite = false` gesetzt, um weiße Geisterspuren zu unterbinden.

---

## 3. 2.5D Kamera & Sichtbarkeits-Occlusion

1. **Orthographische Projektion mit Dämpfung**:
   - Sichtfeld wird über `viewHeight` (Orthographic Frustum Height) definiert.
   - Kamera folgt dem Spieler mit exponentieller Dämpfung (`decay = 1 - Math.exp(-k * delta)`).
   - Orbit-Rotation (Yaw) und Neigungswinkel (Pitch: 0.45 bis 1.35 rad) entkoppeln visuelle Ausrichtung und Spielsteuerung.
2. **Dynamische Gebäude- & Wand-Transparenz**:
   - Betritt der Spieler ein Gebäude (`SpatialContext.mode === 'indoor'`), werden Vorderwand-Meshes und Dachhüllen über `OcclusionController` oder `updateInteriorWalls()` stufenlos ausgeblendet (`transparent = true`, `opacity` animiert gegen 0.15 oder 0.0).
   - Beim Verlassen wird das Gebäude wieder blickdicht geschaltet (`transparent = false`, `depthWrite = true`), um Render-Overhead zu minimieren.

---

## 4. Checkliste für Änderungen an der Render-Pipeline

- [ ] Keine direkten `new MeshStandardMaterial()`-Duplikate in Update-Schleifen erzeugen.
- [ ] Texturen mit `RepeatWrapping` ausstatten, wenn UV-Tiling genutzt wird.
- [ ] `alphaTest = 0.5` für Masken-Materialien (Laub, Zäune, Geländer) verwenden statt ressourcenhungrigem Alpha-Blending.
- [ ] Bei neuen Modellen stets `selectHighestDrawableLod()` anwenden, um grobe LOD-Modelle auszuschließen.

