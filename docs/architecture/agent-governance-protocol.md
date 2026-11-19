# Agent Governance Protocol & Agile Engineering Architecture (RDO-RPG)

> **Document ID:** AGP-2026-01  
> **Status:** RATIFIED & PERMANENT  
> **Authority:** Principal Technical Product Manager, Agile Engineering Architect & Linear Governance Lead  
> **Target Audience:** All AI Coding Agents (Antigravity, Codex, VS Code-Cline-Deepseek) & Human Engineers  

---

## 1. Executive Summary & Root Cause Analysis (Incident "Fatal Crash")

### 1.1 Der "Fatal Crash" und seine Ursachen
Das Projekt RDO-RPG erlitt durch einen unkontrollierten Ausbau der Aufgabenkette und fehlerhafte Annahmen einen schweren Stillstand ("Fatal Crash"). Die Ursachenanalyse ergab fünf kardinale Systemfehler:

1. **WIP-Explosion (Work-In-Progress Overflow):** Über 75 hochkomplexe Tickets wurden simultan auf `In Progress` gesetzt. Dadurch verloren Entwicklungs- und KI-Agenten jeden Fokus und begannen parallele, inkompatible Implementierungen.
2. **Phantom-Assets (Verstoß gegen das Asset-First-Prinzip):** Tickets deklarierten angebliche 3D-Assets in Runtime-Pfaden (`apps/client/public/models/...`), die physisch auf der Festplatte überhaupt nicht existierten. Folge: Coding-Agenten implementierten Code gegen Luftschlösser oder stürzten mit Missing-Asset-Exceptions ab.
3. **Monolithische Tickets (Scope Creep):** Features wie Minigames wurden als "Mega-Tickets" angelegt (z. B. 3D Blackjack und 3D Uno mit Multiplayer, Wettsystem und Tischgeometrie in einem einzigen Issue). Dies verhinderte sauberes Testen und führte zu unüberprüfbarem Monster-Code.
4. **Fragile Web-Automatisierung & Tripo-Lock-in:** Die Nutzung von Tripo Studio über unzuverlässige Browser-Scraper (Playwright/Chrome DevTools) und nicht reproduzierbare Web-Workarounds führte zu Abbruchketten, verbrauchten Studio-Credits und instabilen Builds.
5. **Rigging- & Skinning-Katastrophen (`smart-mesh`):** Automatische Rigs produzierten fehlerhafte Vertex-Gewichtungen, bei denen Kleidung (Röcke, Schuhe, Mäntel) starr an Gliedmaßen klebte und sich bei Animationen unnatürlich verzerrte.

---

## 2. Permanente Tech- & Qualitäts-Richtlinien

### 2.1 Single Source of Truth für 3D-Asset-Generierung: Meshy.ai API
* **Vollständiger Tripo-Ausschluss:** Tripo (inklusive Tripo Studio, Web-Scraper, Playwright-Browser-Workarounds und lokaler `.tripo_key`-Dateien) ist **vollständig und permanent aus dem Projekt-Workflow gestrichen**.
* **Meshy.ai API Exklusivität:** Sämtliche 3D-Assets (Modelle, Rigs, Texturen, Retexturing) werden ausschließlich über die **Meshy.ai API** (REST API / MCP Tool `meshy`) generiert.
* **Geordnete Konfiguration:** API-Schlüssel liegen ausschließlich in `.env` (`MESHY_API_KEY`). Keine Secrets im Code oder Root.

### 2.2 Visuelle Stil-Referenz: `data/reference/3D modelle/New gens`
Alle generierten Charaktere, Tiere und Requisiten müssen nahtlos dem visuellen Qualitätsstandard der vom User selbst generierten Benchmark-Modelle entsprechen:
* **Referenzpfad:** `data/reference/3D modelle/New gens` (z. B. `Hotel Lobby woman v1/v2.glb`, `Hot Nurse.glb`, `Police Woman black cloth.glb`, `Running Leather Fashion Girl`).
* **Visuelle Kriterien:**
  * Realistischer bis stilisierter Western-PBR-Look (an RDR2-Ästhetik orientiert).
  * Texturen: Maximal 2048x2048 Pixel mit sauberen PBR-Maps (Albedo, Normal, Roughness, Metallic).
  * Geometrie: Zielbudget < 75.000 Dreiecke (Tris) pro Charakter/Hauptobjekt.
  * Kompression: WebGL-Optimierung via Draco/Meshopt.

### 2.3 Technische Rigging- & Mesh-Integrität (Anti-Bug-Regel)
* **Verbot der `smart-mesh`-Artefakte:** Es ist streng verboten, Modelle ins Spiel zu übernehmen, die die Fehler der alten Bibliothek `data/reference/3D modelle/smart-mesh` (*Bar keeperin.glb*, *Hotel Besucherin.glb*, *police woman.glb*) aufweisen.
* **Skinning-Qualitätsprüfung:**
  * **Zero Cloth-Dragging:** Kleidung (z. B. Rocksaum, Mantelspitzen, Stiefel, Holster) darf **niemals** starr an Beinen oder Knien kleben und darf beim Schrittzyklus nicht gummibandartig mitgezogen werden.
  * **Anatomische Gelenkachsen:** Hüftgelenke und Oberschenkelansätze müssen anatomisch korrekt am Becken sitzen. Keine gespreizten O-Beine beim Gehen.
  * **Saubere Deformationszonen:** Knie, Ellbogen und Schultern müssen über saubere Edge-Loops verfügen, die beim Beugen nicht kollabieren oder sich invertieren.

### 2.4 Asset-First-Prinzip (Dependency Lock)
* **Kein Code ohne Asset:** Kein Implementierungs-Ticket darf in den Status `In Progress` wechseln oder von einem Coding-Agenten begonnen werden, bevor das zugehörige `.glb`-Asset physisch auf der Festplatte in `data/raw/` bzw. `data/runtime/` liegt und die Qualitätsprüfung bestanden hat.
* **Linear Lock:** Jedes Code-Ticket MUSS über ein `blockedBy`-Attribut mit dem entsprechenden Asset-Ticket verknüpft sein.

---

## 3. Der 4-Phasen-Sequencing-Workflow (Linear Lifecycle)

Jedes Feature und jedes Asset durchläuft verbindlich vier sequentielle Schleusen:

```mermaid
flowchart TD
    subgraph Phase1["Phase 1: Asset-Generierung"]
        A1["Briefing & Prompt (Stil: New gens)"] --> A2["Meshy.ai API Task (Text/Image to 3D)"]
        A2 --> A3["Download & Ablage in data/raw/"]
    end

    subgraph Phase2["Phase 2: Asset-Validierung"]
        B1["Inspektion in Three.js / Blender"] --> B2{"Anti-Bug Check: Skinning & Topologie"}
        B2 -- "smart-mesh Fehler" --> A2
        B2 -- "Bestanden" --> B3["Optimierung & Transfer nach data/runtime/"]
        B3 --> B4["Label: 'Ready for AI Execution'"]
    end

    subgraph Phase3["Phase 3: Micro-Scope Implementierung"]
        C1["Code-Ticket entsperrt (Micro-Scope max. 1 Modul)"] --> C2["Defensive Programmierung & Guards"]
        C2 --> C3["Lokale Tests & Null-Checks"]
    end

    subgraph Phase4["Phase 4: Gatekeeper & Build-Check"]
        D1["Automatisierter Build: npx pnpm -r build"] --> D2{"Build & Tests grün?"}
        D2 -- "Fehler" --> C2
        D2 -- "Erfolgreich" --> D3["Label: 'Verified Build' & Status: Done"]
    end

    Phase1 --> Phase2
    Phase2 --> Phase3
    Phase3 --> Phase4
```

### Phase 1: Asset-Generierung via Meshy.ai API
1. **Generierung:** Start über Meshy.ai API (Prompting gemäß `New gens` Stil-Vorgaben).
2. **Speicherort:** Rohdateien werden ausnahmslos in `data/raw/<kategorie>/<asset_name>.glb` abgelegt.
3. **Linear-Zustand:** Asset-Ticket steht auf `Todo` oder `In Progress`. Code-Ticket trägt das Label `Blocked: Missing Asset`.

### Phase 2: Asset-Validierung & Rigging-Check
1. **Sicht- & Posen-Prüfung:** Öffnen des Modells im 3D-Viewer / Blender.
2. **Anti-Bug Gatekeeper:**
   * Testen von Walk-, Run- und Crouch-Posen.
   * Sicherstellen, dass Kleidung sauber fällt und sich nicht in Gliedmaßen verzieht.
3. **Promotion:** Übertragen des optimierten Modells in den Produktionspfad (`apps/client/public/models/...` oder `data/runtime/...`).
4. **Linear-Aktion:** Asset-Ticket wird auf `Done` gesetzt. Das blockierte Code-Ticket erhält das Label `Ready for AI Execution` und verliert das Blocker-Label.

### Phase 3: Mikro-Implementierung (Micro-Scope)
1. **Scope-Limitierung:** Jedes Code-Ticket beschränkt sich strikt auf **maximal eine Komponente, einen Controller oder eine Funktion** (z. B. Blackjack-Kartendeck-Logik getrennt von Wetteinsatz-Pipeline).
2. **Defensive Coding Guards:**
   * Sämtliche Event-Listener (Tasten 'E', 'F', 'Tab', 'Escape', DOM-Clicks) müssen strikte Null-Checks und `try...catch`-Blöcke enthalten.
   * Keine Exception darf den 20Hz-Multiplayer-Loop oder den Render-Loop einfrieren.
   * Unbekannte Menü- oder Spielzustände müssen immer ein sauberes Fallback-Menü öffnen.

### Phase 4: Gatekeeper & Build-Check
1. **Build Gate:** Jeder Task schließt zwingend mit `npx pnpm -r build` ab.
2. **Test Gate:** Alle Unit- und Integrationstests (Vitest) müssen fehlerfrei durchlaufen.
3. **Linear-Aktion:** Nach bestandenem Gate erhält das Ticket das Label `Verified Build` und wird auf `Done` gesetzt.

---

## 4. Linear Governance Taxonomie & Status-Matrix

### 4.1 Verbindliche Governance-Labels

| Label | Farbe | Bedeutung & Regel |
| :--- | :--- | :--- |
| **`Blocked: Missing Asset`** | `#e03e3e` (Rot) | **STOPP:** Ticket darf NICHT begonnen werden. Das benötigte 3D-Asset (`.glb`) existiert noch nicht physisch auf der Festplatte oder hat die Validierung noch nicht bestanden. |
| **`Ready for AI Execution`** | `#2eaadc` (Blau) | **FREIGABE:** Alle Assets liegen physisch vor und wurden geprüft. Der Micro-Scope ist klar definiert. Ein KI-Agent darf die Implementierung beginnen. |
| **`Verified Build`** | `#0b9c52` (Grün) | **ABNAHME:** Code kompiliert fehlerfrei (`npx pnpm -r build`), alle Tests sind grün, Laufzeit-Prüfung ohne Ausnahmefehler bestanden. |

### 4.2 Restrukturierungs-Matrix der Kern-Epics

| Epic / Subsystem | Alter Status | Neuer Status | Governance-Maßnahme & Phasen-Zuordnung |
| :--- | :--- | :--- | :--- |
| **3D-M1: Humanoid Base Rigs (`H4R-185`–`189`)** | In Progress (Phantom) | **Todo** | Auf Meshy.ai API umgestellt; Stil `New gens`; Anti-Bug Rigging; Label: `Blocked: Missing Asset`. |
| **3D-M1: Variation Matrix (`H4R-190`)** | In Progress | **Todo** | Gesperrt bis mindestens ein Base-Rig Phase 2 bestanden hat. |
| **3D-M2: Saloon & Sheriff Sets (`H4R-191`, `192`)** | In Progress | **Todo** | Label `Blocked: Missing Asset`; Assets müssen erst in `data/raw/` generiert werden. |
| **3D-M3: Tiere Batches (`H4R-202`–`204`)** | In Progress | **Todo** | Meshy.ai Quadruped & Wing Rigs; Label: `Blocked: Missing Asset`. |
| **3D-M4 / M5 / M6: Kutsche, Flora, Satire (`H4R-194`–`196`)** | In Progress | **Todo** | Label `Blocked: Missing Asset`; Meshy.ai Generierung erforderlich. |
| **3D-M7: Textur-Sets (`H4R-197`–`201`)** | In Progress | **Todo** | Blockiert durch Base-Rigs (`blockedBy: [H4R-185..189]`). |
| **ECO-01: Avifauna Pipeline (`H4R-205`)** | In Progress | **Todo** | Phase 1 Asset-Ticket via Meshy.ai API. |
| **ECO-02 bis ECO-08: Ökosystem-Code (`H4R-206`–`212`)** | In Progress | **Todo** | Gesperrt; `blockedBy: [H4R-205]`; Label: `Blocked: Missing Asset`. |
| **CHAOS-01 / ASSET-01 (`H4R-213`, `232`)** | In Progress | **Todo** | Phase 1 Asset-Tickets für Gizmo, Gremlin & Kokon via Meshy.ai API. |
| **CHAOS-02 bis 08 / LOGIC (`H4R-214`–`220`, `229`–`231`)** | In Progress | **Todo** | Gesperrt; `blockedBy: [H4R-213]`; Label: `Blocked: Missing Asset`. |
| **EXP5-01 bis EXP5-08 (`H4R-221`–`228`)** | In Progress | **Todo** | Gesperrt; Label: `Blocked: Missing Asset`; Quarantäne bis Assets vorliegen. |
| **NET-01 bis NET-03 (`H4R-234`–`236`)** | In Progress | **Todo** | Netzwerk-Sync blockiert bis Gameplay-Module einzeln freigegeben sind. |
| **MINI-01: Card Games (`H4R-237`)** | Monolith In Progress | **Todo (Parent)** | **Aufgeteilt:** `H4R-251` (Asset), `H4R-252` (Blackjack), `H4R-253` (Uno). |
| **MINI-02: Racing & Archery (`H4R-238`)** | Monolith In Progress | **Todo (Parent)** | **Aufgeteilt:** `H4R-254` (Asset), `H4R-255` (Horse Kart), `H4R-256` (Archery). |
| **MINI-03: Golf & Artillery (`H4R-239`)** | Monolith In Progress | **Todo (Parent)** | **Aufgeteilt:** `H4R-257` (Asset), `H4R-258` (Cross Golf), `H4R-259` (Artillery). |
| **MINI-04: Host & UI (`H4R-240`)** | In Progress | **Todo** | Gesperrt; wartet auf Abschluss der Einzel-Minigames. |
| **AUD-01 bis AUD-03 (`H4R-241`–`243`)** | In Progress | **Todo** | Audio-Trigger gesperrt bis Kern-Assets und Entitäten implementiert sind. |
| **H4R-123 (Tripo Barkeeper)** | In Review | **Todo** | Tripo gestrichen; umbenannt auf Meshy.ai API & New Gens Standard; Label: `Blocked: Missing Asset`. |
| **H4R-151 (Meshy vs. Tripo Vergleich)** | Backlog | **Backlog** | Auf Meshy.ai API & Anti-Bug Validierungsstandard umgestellt. |
| **H4R-141 (Skinning & Mesh-Korrektur)** | Backlog | **Todo** | Umformuliert zum verbindlichen Anti-Bug-Validierungsprotokoll (`smart-mesh` Verbot). |

---

## 5. Arbeitsanweisung für Entwickler und KI-Agenten

1. **Prüfe vor Beginn jedes Tickets:**
   * Trägt das Ticket das Label `Ready for AI Execution`? Wenn nein oder wenn `Blocked: Missing Asset` vorhanden ist: **ABBRUCH.**
   * Liegt das `.glb`-Modell physisch im Projektverzeichnis vor? Wenn nein: **ABBRUCH und Rückmeldung an Governance Lead.**
2. **Während der Implementierung:**
   * Niemals den Micro-Scope überschreiten.
   * Keine Annahmen über fremde Klassen treffen; immer reale Imports aus dem Workspace verwenden.
   * Defensive Exception-Guards einhalten.
3. **Vor Übergabe / Commit:**
   * Ausführen von `npx pnpm -r build`.
   * Ausführen relevanter Tests.
   * Bei Erfolg: Beantrage Label `Verified Build` und Übergabe an Lead.
