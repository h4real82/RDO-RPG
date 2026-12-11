# Selektive GebÃ¤udetransparenz â€“ Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans; inline, eine unabhÃ¤ngige AbschlussprÃ¼fung. Der Benutzer hat autonome Fortsetzung freigegeben.

**Goal:** In H4R-32 verhindern, dass ein verdeckendes GebÃ¤udeteil wegen gemeinsamer Materialien fremde Meshes oder ungetroffene Materialgruppen ausblendet.

**Architecture:** ModelAssetCache besitzt weiterhin Materialien seiner Lease, isoliert sie aber je Mesh/Materialslot. OcclusionController blendet nur das tatsÃ¤chlich getroffene physische Material aus. Quellgeometrie und vorhandene Fade-/Restorewerte bleiben erhalten.

**Tech Stack:** vorhandenes TypeScript, Three.js, Vitest, Playwright; keine neue AbhÃ¤ngigkeit.

**Spec:** AGENTS.md, H4R-32, docs/planning/Feedback-Auswertung-2026-10-18.md. H4R-29 bleibt Diagnose einer belegten StraÃŸenstrecke; kein geratenes Kollisions-Tuning.

## Global Constraints

- Stufenlos auf opacity0.15, depthWrite=false; Originalzustand einschlieÃŸlich alphaTest wiederherstellen.
- Geometrie, Originalplatzierungen, Quell-Materialrollen, Grenze und Laufkollision unverÃ¤ndert. Geteilte Texturen/Geometrien weiter nur einmal freigeben.
- Keine geratenen Etagen, keine globale HÃ¶henabschneidung. VollstÃ¤ndige Etagenklassifikation bleibt [FLAG: Data Missing], H4R-32 deswegen nicht pauschal Done.
- Aktiven isolierten Restart wiederverwenden, gemischten Stand bewahren, keine Commits/Pushes/Uploads/Migrationen. Keine neuen BestÃ¤tigungen nÃ¶tig.
- BrowserlÃ¤ufe seriell, wÃ¤hrenddessen keine TS-/CSS-/BuildÃ¤nderungen. Pflicht-Build nach der Implementierung; Main nur Dokumentation.

## Review Focus

- Zwei Meshes und zwei Materialslots kÃ¶nnen dieselbe Originalmaterialreferenz verwenden; nur Treffer dÃ¼rfen verblassen.
- Eine getroffene Decal-/Schattenrolle darf keine anderen Materialien als physische Blocker behandeln.
- Transparenz, alphaTest, depthWrite und Shaderhooks bleiben nach Restore/Lease-Disposal korrekt.
- Streaming/Unload darf keine Klonmaterial-/Texturlecks verursachen; zwei Placements bleiben unabhÃ¤ngig.
- Reale Quell-GLBs enthalten unbekannte Etagen; aus Slot-/Meshtrennung folgt keine verifizierte Geschossansicht.

## Task1 â€“ H4R-32 Materialisolation und belegte Abnahme

**Files:** apps/client/src/game/world/ModelAssetCache.ts/.test.ts; apps/client/src/game/player/OcclusionController.ts/.test.ts; DEV-Diagnose in game/ValentineRuntime.ts; scripts/e2e-occlusion-isolation.mjs; Abnahmebericht/Evidenz.

**Interfaces:** ModelAssetCache.acquire(asset) behÃ¤lt Lease-Signatur; jede Mesh-Materialslotreferenz erhÃ¤lt einen eigenen Klon mit geteilten Texturen und erhaltenen Shaderhooks. OcclusionController.update(ray:Raycaster) bleibt unverÃ¤ndert aufrufbar; getState() gibt kopierte DiagnoseeintrÃ¤ge fÃ¼r aktuell gefadete Mesh-/Slot-/Quellnamen und ZustÃ¤nde zurÃ¼ck. Runtime verÃ¶ffentlicht getOcclusionState ausschlieÃŸlich Ã¼ber die vorhandene DEV-API.

- [x] Baseline97Tests und StraÃŸenroute0059/13â†’18 diagnostizieren, vor TS-Edits Browserende abwarten; eigenen Vorherstand sichern.
- [x] RED: echter Cacheâ†’Controller-Test mit gemeinsamem Dach-/Bodenmaterial, Multi-Material-Mesh mit ungetroffenem Slot sowie getroffener Decalgruppe. Erwartung: nur physischer getroffener Slot verblasst; andere bleiben opaque. Klone beim Lease-Dispose einmal freigeben, Original-Textur/Geometrie erst nach letzter Lease.
- [x] GREEN: Klone je Materialslot in der bestehenden Cache-Lease besitzen; tatsÃ¤chlichen face.materialIndex auswerten, Shaderrollen am Treffer prÃ¼fen. Keine Transform-/GeometrieÃ¤nderung und kein pauschales GebÃ¤ude-Fade.
- [x] DEV-Browser: reale Manifestmodelle auf Materialalias-Gruppen prÃ¼fen und reprÃ¤sentative unverÃ¤nderte Quellmeshes mit tatsÃ¤chlichem Runtime-Kamera-/Spielerstrahl faden/restoren; Quellobjekt/Slot/MaterialzustÃ¤nde protokollieren. Vorher-/Nachherbilder ansehen. Synthetische Unit-Reproduktion und Quell-Browserabnahme unterscheiden.
- [x] Gesamte Clienttests, Pflicht-Build, gezielte Recovery-/Produktions-Shell-Regressionsprobe, eine frische unabhÃ¤ngige PrÃ¼fung. Wichtige Funde in einem RED/GREEN-Fixpass beheben.
- [x] H4R-29/32-Evidenz und genaue Benutzerliste aktualisieren; Etagen-/Online-/ganze Route offen lassen. AbschlieÃŸende Builds und selektiver Diffcheck; kein Commit im gemischten Stand.

Root-cause followup: Sichtstrahl lief zu Füßen statt sichtbarem Markerzentrum (+0.4m). Eigenständige dünne Wand verdeckt Zentrum, nicht Fußstrahl: RED2 erwartet, dann gemeinsamen PLAYER_MARKER_RADIUS für Marker/Strahl verwenden; gesamte Quell-Browserprobe danach wiederholen. Bestehende ganze Kamerastrecke/Ferne-Objektprüfung erhalten. Keine ausgedachte Geschosshöhe.
