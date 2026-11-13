# Laufzeitkosten und frühere Nahtransparenz

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, inline mit einer frischen Abschlussprüfung. Autonome Ausführung ist freigegeben.

**Goal:** H4R-49 reduziert die gemessenen Dreiecks-Strahlprüfungen; H4R-32 löst Nahtransparenz vor Wandkontakt aus. H4R-29 behält echte Hindernisse.

**Architecture:** Ein statischer, indirekter BVH pro geteilter Quellgeometrie beschleunigt vorhandene Mesh-Raycasts ohne globale Three-Prototypänderung. Der bestehende OcclusionController ergänzt echte Nahstrahlen und zeitbasierte Fades. Keine Kollisionsabschaltung, keine Geometrievereinfachung.

**Tech Stack:** vorhandenes Three0.186.1/TypeScript/Vitest/Playwright; drei-mesh-bvh0.9.16 (MIT, Peer Three>=0.159, Registry/Primärquelle frisch geprüft).

**Spec:** Neuer Benutzerbefund18.10.2026; H4R-49/32/29, AGENTS.md. Vorherprofil in .superpowers/diagnostics/feedback-2026-10-18/before/. Software-ANGLE/SwiftShader, keine Gaming-PC-FPS-Abnahme.

## Global Constraints

- Original-Geometrieattribute, Indexreihenfolge, Materialgruppen, Drawrange, Quell-TRS und Gelände unverändert. BVH mit indirect:true, kein Mesh-Join/Recenter/Decimate.
- Nur statische sichtbare Quellmeshes beschleunigen; Skinned/Instanced/Morph und ungeeignete Geometrie bleiben beim bisherigen Raycast. Keine globale Prototype-Mutation.
- Geteilten Index nur einmal aufbauen und beim Geometrie-Dispose freigeben; Source-Leases behalten Material-/Texturhoheit. Fehlgeschlagene Beschleunigung darf keine Rohgeometrie entfernen.
- Nahsicht1.5m, acht horizontale Richtungen bei denselben Körperhöhen0.4/1.4m wie aktuelle Laufkollision. Nur echte physische Treffer, keine AABB-Alpha-Regel. Transparenz0.15/depthWrite=false und Original-Restore erhalten.
- Delta-basierte Fades, Materialprogramm nur bei nötigem Zustandswechsel invalidieren. Keine geratenen Etagen.
- Gemischten aktiven Restart behalten; Main nur Dokumente. Keine Commits/Pushes/Uploads/Migrationen. Browser seriell ohne TS-/Buildänderungen.

## Review Focus

- BVH darf Face-/Materialindex, rückseitige Wandtreffer, nicht-indexierte Geometrie und Drawranges nicht anders interpretieren.
- Zwei Placements teilen Geometrie/Index, aber kein Material; Dispose darf andere Leases nicht invalidieren.
- Unsichtbare LODs/Decals erzeugen weder unnötige Strahlkosten noch Nahtransparenz; alte Shaderhooks bleiben.
- Nähe darf nur vor echten Oberflächen auslösen; entfernte Teile/Boden/ganze AABBs bleiben opaque. Große Frames/0-/NaN-Delta einfrieren nicht den Loop.
- Die softwaregerenderte Messung beweist CPU-Kosten und Blockierquellen, keine zugesagte Gesamt-FPS oder Hauszugänglichkeit.

## Task1 – Beschleunigte Quell-Raycasts

**Files:** neues game/world/SourceRaycasts.ts/.test.ts; ValentineRuntime.ts Einbindung nach Lease; package.json/pnpm-lock; bestehende Clienttests und Profilwerkzeug.

**Interface:** prepareSourceRaycasts(root:Object3D):void. Mesh-eigene acceleratedRaycast-Funktion mit einem indirekten MeshBVH auf geteilter BufferGeometry, Cleanup am Dispose. Kein neuer Mesh und keine Positionsänderung.

- [x] Eigenen Vorherstand/Manifesthash und Lockfile sichern; Baseline101 Clienttests und Primärquellen lesen.
- [x] RED: echte Strahltreffer vor/nach Vorbereitung für Gruppen/Transforms und nicht-indexierte Flächen vergleichen; Eingangsarrays/Indices unverändert, Index geteilt und Dispose bereinigt; Unsupported bleibt unverändert.
- [x] GREEN: prepareSourceRaycasts implementieren, defensiver Dispose-Listener, nach acquire vor Ground/Collision/Scene-Rollen einbinden. Gesamte Clienttests und Pflicht-Build.
- [x] Gleiches CPU-/Frameprofil wiederholen, Quell-Hindernis beibehalten, keine Gaming-FPS behaupten.

## Task2 – Nahsicht und zeitlich stetiger Fade

**Files:** OcclusionController.ts/.test.ts, ValentineRuntime.ts, frische Browserprobe Nahannäherung/Reset.

**Interface:** update(ray:Raycaster,playerPosition?:Vector3,deltaSeconds=1/60):void. Bestehende Aufrufe bleiben gültig. Tatsächlich sichtbare physische Meshes sammeln, Nahstrahlen mit Radius1.5m; Fadefaktor1-exp(-26*dt), dt auf0.5 begrenzen. Shaderzustand nur bei Beginn/Ende invalidieren.

- [x] RED: Kamera frei, echte Wand1.0m entfernt wird vor Kontakt transparent; entfernte/verborgene/Decal-Teile bleiben unverändert; Hidden-LOD-Raycasts entfallen. Bei30/60Hz gleiche Fadezeit, stabile Programmversion nach Erstaktivierung, vollständiger Restore.
- [x] GREEN: gemeinsame Trefferselektion für Kamera/Nähe, aktive Zustände zeitbasiert aktualisieren; keine Änderung an SourceTraversal/VisibleMeshCollision.
- [x] Clienttests/Pflicht-Build; echter Lauf auf Saloon zu: Nahfade schon vor blockierendem Mesh, aktive Kollision bleibt; Recovery/Produktionszyklen/Source-Fade regressionsprüfen. Bilder sichten und Vorher-/Nachherprofil getrennt speichern.
- [x] Eine unabhängige Abschlussprüfung, wichtige Befunde in einem RED/GREEN-Pass. Bericht/Linear/Benutzerlisten aktualisieren, L17-Präzisierung und unaufgelösten Stitch-Platzhalter erhalten. H4R-49/29/32 nur bei voller Abnahme Done, sonst nachvollziehbar In Progress.
