# Sichere StraÃŸenrÃ¼cksetzung und MenÃ¼feedback â€“ Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, inline; eine unabhÃ¤ngige AbschlussprÃ¼fung. Benutzer hat Auswertung und autonome AusfÃ¼hrung freigegeben.

**Goal:** H4R-84 liefert eine bedienbare, quellengeprÃ¼fte RÃ¼cksetzung; H4R-85 Ã¼bernimmt den exakten Header und echte reduzierte MenÃ¼atmosphÃ¤re/GlasflÃ¤chen.

**Architecture:** Bestehende Runtime, Bootstrap-Session und AppSessionController erweitern. Recovery verwendet ausschlieÃŸlich Original-StraÃŸenpunkte aus ground-truth-traces bzw. den vorhandenen source-belegten Spawn; HÃ¶he, KÃ¶rperfreiheit und Grenze werden vor Anwendung frisch geprÃ¼ft. Ein eigener kleiner Recovery-Service kapselt Zielauswahl, letzten sicheren Punkt und Abbruch; keine neue Physikengine, keine Netzwerk-/Coinimplementation.

**Tech Stack:** vorhandenes TypeScript/Three.js/Vite/Vitest/Playwright, keine neue AbhÃ¤ngigkeit.

**Spec:** `docs/planning/Feedback-Auswertung-2026-10-18.md`; native H4R-84/85. Wiederverwendeter Restart `codex/rdo-restart-foundation`, Main nur Dokumente.

## Global Constraints

- Original-Transforms, Meshes und Benutzerkontur unverÃ¤ndert. Keine geratenen Ziele oder ErsatzbÃ¶den, kein Noclip.
- Kamera- und Bewegungsloops bleiben defensiv; neue Events Ã¼ber vorhandenen Guard. E bleibt Interaktion.
- H4R-84 ist Offline-Solo-Recovery. Online-Recovery/Rennen erst mit servergefÃ¼hrter Abnahme; keine aktuelle NetzwerkfÃ¤higkeit.
- Capsule-PrÃ¼fung gegen sichtbare physische Dreiecke, Radius0.25 und vorhandenes KÃ¶rperintervall0.35..1.55m; Bounds dienen ausschlieÃŸlich Vorfilterung.
- Headerteile wÃ¶rtlich: The Valentine Chronicles / RDO RPG / Troublemakers OUTLAW Web-Based Experience.
- reduced-motion und Settings mÃ¼ssen Dekoanimation tatsÃ¤chlich stoppen. Keine neuen Deko-Timer/WebGL-Kontexte.
- Gemischten Stand erhalten, keine Commits/Pushes/Uploads oder Schema-/PortalÃ¤nderungen. Pflicht-Build nach jeder Implementierungseinheit; BrowserlÃ¤ufe seriell, ohne parallele Builds/TS-Edits.

## Review Focus

- Ein verspÃ¤teter Reset nach Leave/Dispose darf keine alte/neue Runtime wiederbeleben oder fremde Sessionposition Ã¤ndern.
- Blockiertes/unbeladenes Ziel, fehlender Boden und konkave Grenze: fehlschlagen oder geprÃ¼fter Spawn; niemals still unkontrolliert teleportieren.
- Gehwegkontakt, dÃ¼nne einseitige Wand und versteckte LOD-/Decal-Geometrie mÃ¼ssen in der KÃ¶rperprÃ¼fung korrekt behandelt werden.
- Gehaltene Bewegungs-/Repeat-Tasten dÃ¼rfen nach Reset/Resume nicht als alter Laufbefehl weiterlaufen.
- Animation/Blur-Fallback,150%-Text und MobilmenÃ¼ bleiben lesbar; Dekoration darf Aktionen nicht abfangen.

## Task1 â€“ H4R-84 Recovery

**Files:** neue `game/player/RoadRecovery.ts/.test.ts`; bestehende `world/VisibleMeshCollision.ts/.test.ts`, `ValentineRuntime.ts`, `bootstrap.ts/.test.ts`, `app/AppSessionController.ts/.test.ts`, `app/AppShell.ts`; Browserprobe `scripts/e2e-road-recovery.mjs`.

**Interfaces:** `RoadRecovery` erhÃ¤lt Originalpunkte, validierten Spawn, `prepare(target):Promise<void>`, `validate(target):PlayerPosition|undefined`, `apply(position):void`, `isActive():boolean`. `observe(position)` behÃ¤lt nur einen frisch validierten Originalpunkt in unmittelbarer NÃ¤he; `reset():Promise<RoadRecoveryResult>` versucht zuletzt sicheren Punkt, dann Spawn. Keine interpolierten StraÃŸenpositionen. Ergebnisstatus recovered/unavailable/cancelled/error, kopierte Diagnosewerte.

Bootstrap verÃ¶ffentlicht `resetToRoad()` als kontrollierte Sessionaktion; Runtime registriert sie Ã¼ber `onRoadRecovery`. Controller erlaubt Aktion nur in pausierter fertiger Session, serialisiert Anfragen, sperrt Resume wÃ¤hrend Pending, generation-guarded Ergebnis. App zeigt Button/Busy/Status und erhÃ¤lt sicheren RÃ¼ckweg/Leave.

- [x] Baseline sichern, frische86 Clienttests und aktuellen Quellenbestand lesen.
- [x] RED: Recovery-Tests fÃ¼r Fallback, frisch blockiertes Ziel, fehlenden Boden, Cancel nach Prepare, doppelte Requests, kopierte letzte sichere Quelle; Capsule-Tests fÃ¼r Wand/Decal/versteckte LOD/FuÃŸboden. Erst scheitern sehen, dann implementieren.
- [x] GREEN: DreieckskÃ¶rpertest Ã¼ber vorhandene Three-Capsule/Octree-Hilfsfunktion (lokal installierte PrimÃ¤rquelle geprÃ¼ft), keine Ã„nderung bestehender Bewegungskollision. Source-Punkte streng parsen, HÃ¶he/Boundary/Radialausgang Ã¼ber echte Meshes prÃ¼fen.
- [x] REDâ†’GREEN: Bootstrap-/Controller-Lifecycle, Busy/Leave/Cancel/Exception und Sessionaktion verdrahten. Bewegung/POI/Framefehler zurÃ¼cksetzen, Streaming wÃ¤hrend Recovery nicht zum alten Standort Ã¼bersteuern.
- [x] Browser-RED fÃ¼r fehlende MenÃ¼aktion; nach Integration reproduzierbaren blockierten Punkt, Resetâ†’Bodenâ†’freies Weiterlaufen prÃ¼fen. Fehlende Zielgeometrie kontrolliert und ohne Positionsmutation ablehnen. Quelle/Blockiergrund protokollieren, keine allgemeine Kollisionsheilung behaupten.
- [x] Clienttests, Pflicht-Build und gezielte Guard-/Lifecycle-Regressionsprobe. Evidenz/Linear nach erfÃ¼lltem lokalem Umfang, Server-/Routenabnahme getrennt.

## Task2 â€“ H4R-85 MenÃ¼

**Files:** `AppShell.ts`, `AppShell.css`, `scripts/e2e-frontier-feedback.mjs`; keine neuen Bildgenerierungen oder Medienprovider.

**Interfaces:** vorhandene data-screen/data-reduced-motion, identische Actions; CSS-Pseudoelemente/DOM-Deko ohne Pointer und zusÃ¤tzliche Runtime.

- [x] RED: exakter Untertitel, tatsÃ¤chlich laufende dekorative CSS-Animation und Blur/halbtransparente Panels fehlen in aktueller Shell.
- [x] GREEN: Headerwortlaut und PokerprioritÃ¤t in AktivitÃ¤tenbeschreibung, warme Licht-/Emberanimation, halbtransparente hintergrundgeblurte Panels; sicherer undurchsichtigerer Fallback ohne backdrop-filter. Keine unerreichbare Originalbildadresse nachladen.
- [x] Desktop/Mobil150%, reduced-motion und BrowserprÃ¤ferenz prÃ¼fen, gebaute Produktion mit Solo/Reset/Leave bedienen. Bilder sichten.
- [x] Clienttests/Pflicht-Build, eine unabhÃ¤ngige PrÃ¼fung beider Tasks und maximal ein Fixpass mit RED/GREEN. Abschlussbericht/Linear/Benutzerliste aktualisieren.

## Aufzeichnung

Eigener SDD-Ledger, Baselines und Rohberichte im ignorierten Planarbeitsbereich; kein LÃ¶schen des Worktrees oder vorheriger Runtimebelege. Andere offene FeedbackauftrÃ¤ge werden nicht als erledigt markiert.

Abschluss18.10.2026: H4R-84/85 Done in Linear zurückgelesen. Review-P2 durch WorldChunkManager.prepareRegion (9Chunks vollständig, Fehler sperren) behoben, Terrain-erfolgreich/Hindernis-fehlt→keine Anwendung getestet. 97/97Clienttests; DEV-Recovery2, Produktionszyklen3, Input-Guards12, Menü-/Layoutprüfungen bestanden. 10-Lifecycle vor reinem Bereitschaftsguard, gezielte Läufe danach. Unabhängige31Tests und Build0. Quellenmanifest150/25 und Originalfeedback SHA unverändert. [Abnahme](../../planning/Recovery-Menu-Validation-2026-10-18.md).
