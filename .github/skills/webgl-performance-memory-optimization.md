---
name: webgl-performance-memory-optimization
description: Memory management, zero-allocation game loop practices, draw call budgeting, and WebGL resource lifecycle in Three.js.
---

# Skill: WebGL Performance & Memory Management in Three.js

Dieser Skill stellt sicher, dass RDO-RPG auch bei komplexer Kulisse dauerhaft 60 FPS hält, ohne Speicherlecks oder Ruckler durch den JavaScript-Garbage-Collector (GC).

---

## 1. Zero-Allocation in der Update-/Render-Schleife (GC-Vermeidung)

1. **Keine Objektinstantiierung im RequestAnimationFrame (RAF)**:
   - Folgende Aufrufe sind in Schleifen oder pro Frame **strikt untersagt**:
     ```typescript
     // ❌ SCHLECHT (erzeugt Müll für den GC):
     const dir = new Vector3(dx, 0, dz).normalize();
     const ray = new Raycaster(new Vector3(), new Vector3());
     const box = new Box3();
     
     // ✅ KORREKT (statisches Vektor-Pooling):
     const _scratchV1 = new Vector3();
     const _scratchV2 = new Vector3();
     const _scratchRay = new Raycaster();
     _scratchV1.set(dx, 0, dz).normalize();
     ```
2. **Closure- & Callback-Disziplin**:
   - Arrow-Functions und dynamische Handler dürfen nicht in jedem Frame neu erzeugt werden. Event-Listener und Animation-Callbacks müssen stabil gebunden sein.

---

## 2. WebGL Lifecycle & Resource Disposal

1. **Strikte Ressourcen-Freigabe**:
   - Jedes entfernte Three.js-Element muss explizit auf der GPU deallokiert werden:
     ```typescript
     geometry.dispose();
     if (Array.isArray(material)) {
       material.forEach(m => { m.map?.dispose(); m.dispose(); });
     } else {
       material.map?.dispose();
       material.dispose();
     }
     ```
2. **Lease-Pattern für Assets (`ModelAssetCache`)**:
   - Geteilte Meshes werden über Referenzzähler (`acquire()` / `release()`) verwaltet.
   - Texturen und PBR-Materialien bleiben gecacht, solange Sektoren in der Nähe sind, werden aber bei vollständiger Entladung freigegeben.

---

## 3. Draw Call & Shader Budgeting

1. **Draw Call Obergrenze**:
   - Zielwert für den Schirm: **unter 120 Draw Calls** bei nativer Auflösung.
   - Gleiche Geometrien (Laternen, Fässer, Zaunpfähle, Waldsäume) müssen über `InstancedMesh` gerendert werden (`valentine-dressing.glb`).
2. **Resolution & Pixel Ratio Capping**:
   - Retina- und 4K-Displays dürfen nicht ungebremst mit $PixelRatio > 2.0$ rendern.
   - Begrenzung: `renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap || 2.0))`.
3. **Delta Time Clamping**:
   - Frame-Deltas müssen nach oben gedeckelt werden:
     `const delta = Math.min((now - previous) / 1000, 0.1);`
   - Verhindert physikalisches Durchtunneln von Wänden bei kurzen Rucklern oder Tab-Wechseln.

---

## 4. Checkliste für Performance-Audits

- [ ] Laufen im Chrome DevTools Performance Profiler wiederkehrende GC-Spikes (`Minor GC`) auf?
- [ ] Werden alle DOM-Event-Listener (`keydown`, `keyup`, `wheel`, `pointerdown`) im `dispose()` sauber abgemeldet?
- [ ] Sind alle Animationen mit `cancelAnimationFrame(frameId)` abgesichert?

