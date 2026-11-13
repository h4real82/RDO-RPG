# RDO RPG Minigames Architektur & Spezifikation (Valentine Edition)

Diese Spezifikation definiert das vollständige technische und spielerische Fundament zur Implementierung der 7 Minispiele in Valentine (RDO-RPG). Sie dient als verbindlicher Bauplan für Engine, UI, Multiplayer-States und Welt-Trigger.

---

## 1. Systemarchitektur & Lifecycle-Contract

Alle Minispiele basieren auf der in `apps/client/src/game/minigames/types.ts` etablierten modularen Architektur:

```mermaid
flowchart TD
    WorldInteraction["Spieler interagiert mit Welt-Trigger / Möbel"] --> ProximityHint["ProximityHints / ActivityPrompt"]
    ProximityHint --> MinigameHost["MinigameHost.open(gameId, variantId, venue)"]
    MinigameHost --> MinigameRegistry["MinigameRegistry.resolve(gameId, variantId)"]
    MinigameRegistry --> DynamicImport["Dynamischer Import: definition.ts"]
    DynamicImport --> GameModule["GameModule.create(parent, variant, venue)"]
    GameModule --> LocalGame["LocalGame (isOpen, open, dispose)"]
    LocalGame --> NetBridge["Optional: Colyseus Room Session / Bot Controller"]
    LocalGame --> UIRenderer["Render-Loop: 2D Overlay / Canvas / Three.js Scene"]
```

### Komponenten-Schnittstellen

1. **Katalog-Registrierung (`data/reference/minigames/<gameId>/game.json`):**
   - Deklariert Spiel-ID, Name, unterstützte Modi (`local-practice`, `private-session`, `ranked`) und Varianten.
2. **Varianten-Konfiguration (`variants/<variantId>.json`):**
   - Validierte Parameter (z.B. Loch-Anzahl, Rundenzeit, Blinds, Trefferzonen).
3. **Regel-Engine (`src/game/minigames/<gameId>/Rules.ts`):**
   - Deterministisch, zustandslos oder zustandsgekapselt, 100% unit-testbar ohne DOM.
4. **Präsentation & Interaktion (`src/game/minigames/<gameId>/definition.ts`):**
   - Implementiert `GameModule`, bindet UI-Dialoge (`VenueDialog`) oder Canvas-Overlays ein und fängt Tastatur/Maus-Inputs ab.

---

## 2. Die 7 Minispiele im Detail

### 1. Cross Golf Valentine Edition (`mini-golf`)
- **Genre:** 2,5D Physics Sports Arcade
- **Valentine-Weltanker:**
  - *Tee 1 (Bahnhof):* `[-177.0, 119.26, -638.0]` $\rightarrow$ Ziel: Auktionsscheunentor `[-221.5, 116.75, -670.0]`
  - *Tee 2 (Kirchberg):* `[-226.5, 133.6, -814.0]` $\rightarrow$ Ziel: Hotel-Veranda `[-321.5, 117.1, -770.0]`
  - *Tee 3 (Saloon-Hof):* `[-309.0, 117.5, -812.0]` $\rightarrow$ Ziel: Galgenplatz `[-315.0, 119.7, -731.0]`
- **Physikalisches Modell:**
  - Schläger: Driver ($v_0 = 35\text{ m/s}, \alpha = 15^\circ$), Iron ($v_0 = 24\text{ m/s}, \alpha = 32^\circ$), Wedge ($v_0 = 15\text{ m/s}, \alpha = 55^\circ$), Putter ($v_0 = 8\text{ m/s}, \alpha = 0^\circ$).
  - Flugbahn: $\vec{r}(t) = \vec{r}_0 + \vec{v}_0 t + \frac{1}{2} \vec{g} t^2$ mit Höhenabgleich gegen Terrainhöhe $h(x, z)$.
  - Bodenwiderstand: Holz-Boardwalk $\mu = 0.08$, Schotterstraße $\mu = 0.25$, Schlamm $\mu = 0.65$.
- **Modi:** Training (Soloschlag), Bot-Turnier, Rundenbasierter Multiplayer (Entfernungsregel).

---

### 2. Mario Kart Valentine Edition (`horse-race`)
- **Genre:** 2,5D Top-Down / Isometrisches Arcade-Reitrennen
- **Valentine-Strecke (Circuit):**
  - *Start/Ziel:* Ställe & Schmiede `[-370.0, 117.0, -792.0]`
  - *Checkpoints:* Main Street Ost $\rightarrow$ Bahnhofsvorplatz $\rightarrow$ Viehmarktrampe $\rightarrow$ Hintergasse Saloon $\rightarrow$ Ziel.
- **Pferdephysik & Ressourcen:**
  - Gas/Galopp (`W`), Bremsen/Drift (`S`), Lenken (`A`/`D`).
  - *Stamina-System:* Durchgehendes Treiben leert die Huf-Ausdauer. Bei 0 Ausdauer verfällt das Pferd in Schritttempo.
- **PowerUp-System (Pickups):**
  - *Whiskey-Schluck:* 100% Ausdauer-Refill + 3s Super-Galopp.
  - *Lasso:* Wirft den Führenden an und stoppt ihn für 1,5s.
  - *Dynamitstange:* Nach hinten geworfen, explodiert nach 2s bei Berührung.
  - *Hufeisenschild:* Absorbiert 1 Treffer.
  - *Öllaterne:* Hinterlässt rutschige Flammenpfütze.
- **Modi:** Time-Trial (Bestenliste), 4-Spieler Bot-Cup, Colyseus Multiplayer-Room (`race_room`).

---

### 3. Bogenschießen (`archery`)
- **Genre:** Präzisions-Zielschießen
- **Valentine-Weltanker:** Schießstand beim Gunsmith / östlicher Waldsaum `[-270.0, 118.5, -780.0]`.
- **Ballistik & Muskelermüdung:**
  - Bogen spannen mit `Leertaste`:
    - $t \in [0; 1.2\text{ s}]$: Spannkraft steigt linear auf $100\%$.
    - $t > 1.5\text{ s}$: Muskelzittern setzt ein: $A(t) = 0.02 \cdot (t - 1.5)^{1.3}$ (sinusförmiges Mausabdriften).
    - $t > 3.5\text{ s}$: Fehlschuss durch Zwangsloslassen.
  - Windsimulation: Stärke $0$–$5$ Bft aus variabler Himmelsrichtung mit Richtungsanzeige am Visier.
  - Trefferringe: Ring 10 (Gold, Bullseye) bis Ring 1 (Außenrand).

---

### 4. Wettsaufen (`wettsaufen`)
- **Genre:** Saloon-Reaktionsduell mit dynamischer Input-Verzerrung
- **Valentine-Weltanker:** Tresen Smithfield's Saloon `[-309.0, 117.55, -805.0]`.
- **Spielablauf & Rhythmus-Miniquests:**
  - Auswahl: Bier ($+10\%\text{ Intoxication}, -5\text{ Energy}$), Whiskey ($+25\%\text{ Intoxication}, -15\text{ Energy}$), Moonshine ($+45\%\text{ Intoxication}, -30\text{ Energy}$).
  - Miniquest beim Schlucken: Pendel-Timing-Bar im Sweet Spot treffen oder Pfeiltasten-Rhythmus halten.
- **Betrunkenheits-Effekt (Drunk Distortion Engine):**
  - $30\%–60\%$: Input-Delay von 100–180 ms auf Tastatur und Maus.
  - $60\%–90\%$: Tastenachsen gelegentlich invertiert, Kamera schwankt im Sinusrhythmus.
  - $0\text{ Energy}$: Knockout (Avatar kippt vom Stuhl, Runde verloren).

---

### 5. Boxen Valentine Saloon Edition (`saloon-brawl`)
- **Genre:** 2,5D Arcade Saloon Brawler
- **Valentine-Weltanker:** Schankraummitte Smithfield's Saloon `[-309.0, 117.55, -806.0]`.
- **Kampfsteuerung & Mechanik:**
  - `J`: Schneller linker Jab (wenig Schaden, unterbricht Gegner).
  - `K`: Rechter Heumacher (hoher Schaden, langes Ausholen).
  - `L`: Blocken / Doppeldeckung (absorbiert Schläge, verbraucht Stamina).
  - `Space`: Ducken / Pendeln (weicht Heumachern komplett aus).
  - `J + K`: Special: Bierkrug / Holzstuhl werfen.
  - Siegbedingung: 3 Knockdowns oder K.O. bei leerer Lebensleiste.

---

### 6. Schnautz / Schwimmen 31 (`schwimmen`)
- **Genre:** Traditionelles 31-Karten-Gesellschaftsspiel
- **Valentine-Weltanker:** Spieltisch im Zweiten Saloon (Keane's Saloon) `[-242.5, 120.8, -768.0]`.
- **Regeln & Ablauf:**
  - 32er Blatt (7 bis Ass).
  - Wertung: Gleiche Farbe addieren (Ass = 11, Bilder = 10, Zahlen = Wert). 3 gleiche Ränge = 30,5 Punkte. 31 = Feuer/Schnautz (sofortiges Rundenende).
  - Aktionen: 1 Karte tauschen, alle 3 Karten tauschen, schieben, "Zu machen".
  - Jeder Spieler hat 3 Leben; wer verliert, "schwimmt", bei erneutem Verlust scheidet er aus.

---

### 7. Western UNO (`color-cards`)
- **Genre:** Farbablagenspiel im Western-Stil
- **Valentine-Weltanker:** Kartentisch im Zweiten Saloon oder Smithfields Saloon.
- **Western-Kartensatz:**
  - 4 Farben: Sheriff-Gold, Outlaw-Rot, Kaktus-Grün, Navy-Blau.
  - Aktionskarten:
    - *Hands Up:* Nächster Spieler muss aussetzen.
    - *U-Turn:* Reitrichtung wechseln.
    - *Double Barrel:* Nächster Spieler zieht 2 Karten.
    - *Dynamit-Duell:* Zieh 4 Karten und Farbwahl.
    - *Saloon-Joker:* Freie Farbwahl.
  - "DRAW!"-Button: Vor Ablage der vorletzten Karte zwingend zu drücken.

---

## 3. Implementierungs-Roadmap

1. **Phase 1 (Katalog & Gerüst):** Anlegen der Kataloge, Varianten und Schnittstellen-Ordner in `apps/client/src/game/minigames/`.
2. **Phase 2 (Regel-Engines):** Implementierung isolierter Regellogiken mit 100% Vitest-Abdeckung (Kartendecks, Ballistik, Punkteberechnung).
3. **Phase 3 (UI & Präsentation):** `VenueDialog`-Einbindung für Kartenspiele und Wettsaufen; Canvas-Overlays für Golf, Bogenschießen und Boxen.
4. **Phase 4 (Colyseus Multiplayer-Anbindung):** Multiplayer-Rooms auf dem Gameserver für PvP-Modi.

