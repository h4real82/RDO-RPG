# Spezifikation & Master-Plan: Emergence, Chaos & Systemic Ecosystem Expansion (V5.0)

> **Status:** Genehmigt für DeepSeek / Cline Handoff  
> **Linear Meilenstein:** [`M-CHAOS-V5 – Emergence, Chaos & Systemic Ecosystem Expansion (V5.0)`](https://linear.app/h4real82/project/rdo-rpg-d9ca7fe5de94) (ID: `db80d141-475e-4660-b8fb-381c8b64f477`)  
> **Linear Issues:** [H4R-221](https://linear.app/h4real82/issue/H4R-221) bis [H4R-228](https://linear.app/h4real82/issue/H4R-228) (Tags: `Improvement`, `Design`)  
> **Target-Plattformen:** Three.js (WebGL 2.5D Client), Colyseus Multiplayer (20Hz Server), Supabase (PostgreSQL Persistence)

---

## 1. Systemarchitektur & DeepSeek Routing Protocol

Das V5.0-Ökosystem erweitert RDO-RPG um emergente sozioökonomische Schleifen, soziale Sabotage, unkontrollierte Chaos-Katalysatoren und anachronistische Crossover-Akteure.

```mermaid
flowchart TD
    subgraph EconomyMemory["1. Socio-Economic Memory Loop"]
        CopKills["Cop Kills at Station"] --> PriceDrop["Cocaine Price Drop at Mexican's"]
        PriceDrop --> GizmoTrigger["Gizmo Spawn Trigger (Addiction)"]
    end

    subgraph HygieneSpiral["2. Urban Hygiene & Cat Spiral"]
        BribeCleaners["Bribe Cleaners -> Prostitution"] --> HygieneLoss["City Hygiene Drops (100 -> 0)"]
        LiquorBoss["Feed Liquor to Cleaning Boss"] --> HygieneLoss
        HygieneLoss --> RodentInfestation["Mice & Rats Swarm"]
        RodentInfestation --> CatConcentration["Cats Infiltrate Saloon (16+ Cats)"]
        CatConcentration -- "> 5 min continuous" --> AlfSpawn["Gordon Shumway (ALF) Crash"]
    end

    subgraph GizmoTransformation["3. Gizmo & Gremlin Chaos Loop"]
        GizmoTrigger --> GizmoAddict["Gizmo Addict NPC (Withdrawal)"]
        GizmoAddict --> SobrietyComa["Sobriety Coma in Stables/Cinema"]
        SobrietyComa --> WaterThrow["Player Picks Up & Throws into Water Trough ('YEEEHA')"]
        WaterThrow --> Detonation["Chemical Detonation (Trough & Fence Shattered)"]
        Detonation --> GremlinSpawn["Gremlin Rampage (125% Aggression)"]
        GremlinSpawn --> GremlinTerror["Dynamite Animal Splatter / Hijacking / Taboos"]
        GremlinTerror --> StopMethods["3 Stop Methods: Gunfire / Carriage / GSG9 Squad"]
    end

    subgraph CareBearChaos["4. Chaos Support Catalyst"]
        HighChaos["High Chaos Level (> 75)"] --> CareBear["Fuck You Care Bear Spawns"]
        CareBear --> MiddleFingerBeam["Neon Middle Finger Aura"]
        MiddleFingerBeam --> SaloonMadness["Saloon Anarchy: Spitting, Ripped Aprons, Flying Darts & Feces"]
    end
```

### Routing-Vorgaben:
- **Reasoning Master (Antigravity/Gemini):** High-level Konzeption, Linear-Verwaltung, Markdown-Architektur und Qualitätssicherung.
- **DeepSeek / Cline Target:** Alle mit `<!-- [DEEPSEEK_BACKEND_TASK] -->` markierten Blöcke sind in präzisem technischem Englisch verfasst und direkt in TypeScript, SQL und Test-Suiten ausführbar.

---

## 2. Socio-Economic Memory Loop & Contraband-Ökologie

### 2.1 Persistenter World-State & Handlungs-Gedächtnis
Aktionen der Spieler und NPCs werden nicht beim Beenden einer Runde gelöscht, sondern persistieren über Server-Runs hinweg in der Tabelle `public.server_run_states`. NPCs adaptieren ihr Verhalten basierend auf historischen Geschehnissen im jeweiligen Valentine-Sektor.

### 2.2 Der Stations-Distrikt & die Kokain-Preiskurve
- **Polizisten-Abschüsse am Bahnhof (`valentine_station`):**
  - Wiederholte Morde an Gesetzeshütern am Bahnhof schwächen die Patrouillendichte der Pinkertons und des Sheriffs drastisch.
  - Das verringerte Risiko für Schmuggelware führt zu einer Deflation des Schwarzmarktpreises.
- **Der mexikanische Dealer am Bahnhof:**
  - Sitzt an den Güterwaggons des Bahnhofsdistrikts.
  - Berechnungsformel:
    $$\text{Price}_{\text{cocaine}} = \text{BasePrice} \times \max\left(0.20,\, 1.0 - (\text{cop\_kills} \times 0.08)\right)$$
- **Gizmo-Spawnbedingung:**
  - Gizmo ist schwer drogenabhängig.
  - Fällt der Preis unter 40% des Basispreises ($\text{cop\_kills} \ge 8$) und sinkt der Zivilisationsindex der Stadt unter 40, spawnt Gizmo automatisch in den Gassen hinter der Bahnstation.

<!-- [DEEPSEEK_BACKEND_TASK] -->
### Technical Spec: Persistent Server-Run State & Economy Logic
```typescript
/**
 * Socio-Economic Server Run State
 * Authoritative tracking of municipal crime, contraband pricing, and entity triggers.
 */
export interface ServerRunState {
  runId: string;
  copKillCountStation: number;
  cocainePriceModifier: number; // 0.20 to 1.00
  cityHygieneLevel: number; // 0.0 (filth) to 100.0 (spotless)
  activeCatCountInSaloon: number;
  chaosIndex: number; // 0 to 100
  createdAt: number;
  updatedAt: number;
}

export class EconomyEngine {
  public static readonly BASE_COCAINE_PRICE = 50.0; // Dollars
  public static readonly COP_KILL_DISCOUNT_FACTOR = 0.08;
  public static readonly MIN_PRICE_MODIFIER = 0.20;
  public static readonly GIZMO_SPAWN_PRICE_THRESHOLD = 0.40;

  public static calculateCocainePrice(copKillsStation: number): { price: number; modifier: number } {
    const rawModifier = 1.0 - (copKillsStation * this.COP_KILL_DISCOUNT_FACTOR);
    const modifier = Math.max(this.MIN_PRICE_MODIFIER, Number(rawModifier.toFixed(2)));
    const price = Number((this.BASE_COCAINE_PRICE * modifier).toFixed(2));
    return { price, modifier };
  }

  public static shouldSpawnGizmo(modifier: number, cityHygiene: number): boolean {
    return modifier <= this.GIZMO_SPAWN_PRICE_THRESHOLD && cityHygiene <= 40.0;
  }
}
```

---

## 3. Hygiene & Die Katzen-Spirale (Der Weg zu ALF)

### 3.1 Soziale Manipulation des Reinigungspersonals
Valentine verfügt über einen kommunalen Reinigungsdienst bestehend aus Reinigungskräften und einem Vorarbeiter (Cleaning Boss). Spieler können dieses System gezielt destabilisieren:
1. **Bestechung der Reinigungskräfte („Geld für Liebe“):**
   - Interaktion `[E] Bestechen & Verführen`: Bei Übergabe von 15$ quittieren die Reinigungskräfte ihren Dienst.
   - Statuswechsel: Sie wandeln sich in Straßenprostituierte um und bieten ihre Dienste in den Gassen des Gewerbedistrikts an.
2. **Alkoholismus des Reinigungschefs:**
   - Der Vorarbeiter kann durch wiederholte Abgabe von Whiskeyschlucken (`potion_whiskey`) in die Trunksucht getrieben werden (`boss_alcoholism += 25`).
   - Bei `boss_alcoholism == 100` verfällt er in ein Delirium, ignoriert Beschwerden und torkelt betrunken in den Saloon.

### 3.2 Hygiene-Verfall & Schädlings-Eskalation
- Ohne Reinigung sinkt `cityHygieneLevel` im 20Hz-Server-Loop um 0.05 Punkte pro Sekunde.
- Visuelle Indikatoren: Müllhaufen spawnen vor Geschäften, Fliegen-Partikelwolken steigen auf, Pferdekot häuft sich an.
- **Nager-Invasion:** Sinkt der Hygienewert unter 40, verdoppelt sich die Reproduktionsrate von Mäusen und Ratten.
- **Katzen-Zusammenzug:** Streunende Katzen aus dem Umland strömen in die Stadt, um die Mäuse zu jagen.
- **Saloon-Katzenkonzentration:** Da im Saloon die meisten Essensreste und Ratten liegen, sammeln sich die Katzen im Schankraum von Smithfield's.

### 3.3 ALF-Triggerbedingung
- Halten sich **16 oder mehr Katzen** ununterbrochen für **mindestens 5 Minuten (300 Sekunden)** im Saloon auf:
  $$\text{saloonCatCount} \ge 16 \quad \land \quad t_{\text{overcrowded}} \ge 300\,\text{s}$$
  wird der globale **Gordon Shumway (ALF) Event** scharf geschaltet!

<!-- [DEEPSEEK_BACKEND_TASK] -->
### Technical Spec: Urban Hygiene & Cat Overcrowd Tracker
```typescript
export interface MunicipalHygieneState {
  cityHygieneLevel: number; // 0..100
  activeCleaners: number;
  prostitutedCleaners: number;
  bossAlcoholism: number; // 0..100
  rodentCount: number;
  saloonCats: number;
  saloonTimerSeconds: number;
  alfTriggered: boolean;
}

export class HygieneSimulationLoop {
  public static updateTick(state: MunicipalHygieneState, deltaSeconds: number): void {
    // 1. Natural dirt accumulation counteracted by active cleaners
    const decayRate = 0.05; // per second
    const cleaningPower = state.activeCleaners * 0.08;
    const netChange = (cleaningPower - decayRate) * deltaSeconds;
    state.cityHygieneLevel = Math.max(0, Math.min(100, state.cityHygieneLevel + netChange));

    // 2. Rodent scaling inversely proportional to hygiene
    if (state.cityHygieneLevel < 40) {
      state.rodentCount = Math.min(60, state.rodentCount + Math.floor(deltaSeconds * 0.5));
    } else {
      state.rodentCount = Math.max(2, state.rodentCount - Math.floor(deltaSeconds * 0.2));
    }

    // 3. Cat accumulation in saloon
    if (state.saloonCats >= 16) {
      state.saloonTimerSeconds += deltaSeconds;
      if (state.saloonTimerSeconds >= 300 && !state.alfTriggered) {
        state.alfTriggered = true;
      }
    } else {
      state.saloonTimerSeconds = Math.max(0, state.saloonTimerSeconds - (deltaSeconds * 0.5));
    }
  }
}
```

---

## 4. Gordon Shumway (ALF): Das Katzen-Massaker im Saloon

### 4.1 Der Spawn & das akustische Vorspiel
- Sobald `alfTriggered === true` eintritt:
  - **Audio-Cue:** Ein blechernes, schepperndes Geräusch einer umgeworfenen Mülltonne in der Hintergasse (`assets/audio/sfx/trash_can_rattle.mp3`, 3D Spatial Audio).
  - Patrons halten für 2 Sekunden inne (Soundtrack stoppt abrupt).
- **Hintertür-Bruch:**
  - Die Saloon-Hintertür wird mit Wucht aufgestoßen (Holzsplitter-Partikel, Scharniere reißen aus).
  - Gordon Shumway (ALF) stürmt mit watschelnd-aggressiver Gangart in den Saloon.

### 4.2 Verhaltens-Mapping & Zerstörungs-Logik
1. **Katzen-Jagd-Priorität:**
   - ALF scannt im 10Hz-Takt nach `FaunaType.CAT` im Saloon.
   - Sprintet mit Speed 6.8 m/s auf die nächste Katze zu.
   - Nimmt die Katze auf: Fress-Animation mit Comic-Schmatz-Sound (`crunch_munch_meow.mp3`). Katze wird aus dem World-State entfernt.
2. **Mobiliar-Zerstörung:**
   - Rempelt Pokertische an (Tische kippen um, Karten und Pokerchips fliegen physikalisch durch den Raum).
   - Barkeeper und Gäste klettern panisch auf Stühle und Tresen.
3. **Sättigung & Abgang:**
   - Sobald weniger als 3 Katzen im Saloon verbleiben:
   - ALF bleibt mitten im Saloon stehen, klopft sich auf den behaarten Bauch und stößt einen ohrenbetäubenden Rülpser aus (`alf_belch_loud.mp3`).
   - Dialog-Zeile: *"Null Problemo, Leute! Die Vorspeise hat gemundet!"*
   - Verlässt den Saloon durch die Doppelflügeltür in Richtung Prärie und despawnt außerhalb der Rendergrenze.

<!-- [DEEPSEEK_BACKEND_TASK] -->
### Technical Spec: ALF Behavior State Machine
```typescript
export enum AlfStateEnum {
  IDLE_OUTSIDE = 'idle_outside',
  TRASH_CAN_RATTLE = 'trash_can_rattle',
  SALOON_BREACH = 'saloon_breach',
  DEVOURING_CATS = 'devouring_cats',
  SMASHING_FURNITURE = 'smashing_furniture',
  BELCH_AND_EXIT = 'belch_and_exit'
}

export interface AlfSimulationEntity {
  id: string;
  state: AlfStateEnum;
  position: { x: number; y: number; z: number };
  targetCatId: string | null;
  catsEaten: number;
  stateTimer: number;
}
```

---

## 5. Gizmo & Die Gremlin-Transformation

### 5.1 Gizmo der Junkie (Addict NPC)
- Hängt überall dort herum, wo Alkohol, Qualm und Sex präsent sind (Saloon-Tresen, Bordell-Veranda, Opiumhöhle hinter der Apotheke).
- Bettelt Passanten und Spieler an (`"Haste mal 'nen Schluck? Nur 'nen Zug an der Kippe..."`).
- Begeht Diebstähle in Läden (Bier- und Zigarrendiebstahl), wird vom Shopkeeper mit einem weiten Torwart-Abstoß vor die Tür getreten.

### 5.2 Der Entzugs-Koma-Zustand
- Verliert alle 10 Sekunden 1 Punkt Suchtpegel.
- Bei Erreichen von `sobrietyLevel == 100` (Knochentrockener Entzug):
  - Torkelt zitternd umher, stürzt vornüber und kriecht auf allen vieren in die Pferdeställe oder das Kino-Zelt.
  - Fällt in ein tiefes Nüchternheits-Koma (bewegungsunfähig, fieberhaftes Wimmern).

### 5.3 Die Wassertrog-Katastrophe („Mache ihn zum Monster“)
1. **Interaktionsdialog:**
   - Spieler tritt an den komatösen Gizmo heran: `[E] Gizmo auf den Arm nehmen ("Mache ihn zum Monster!")`.
   - Beide spielen eine herzerwärmende Kuschel- und Kicher-Animation ab.
2. **Sprint & YEEEHA-Wurf:**
   - Spieler sprintet zum Pferde-Wassertrog an der Hauptstraße.
   - Spieler ruft markerschütternd *"YEEEHA!"* und schleudert Gizmo mit voller Wucht ins Wasser.
3. **Chemische Detonation & Schockwelle:**
   - Unmittelbare gewaltige Detonation: Wassertrog explodiert in Splitter, der 4m breite Holzzaun dahinter wird pulverisiert.
   - Schockwelle schleudert den Spieler 10 Meter zurück in den Staub.
   - Spieler erhält 4 Sekunden Stun-State (verschwommener Radial-Blur-Shader, Tinnitus-Piepen).
4. **Gremlin-Ausbruch:**
   - Aus dem dichten giftgrünen Rauch bricht der **Gremlin** hervor (Aggression 125%).

### 5.4 Gremlin-Chaos & Sandbox-Physik
- **Waffen-Lernkurve:**
  - Kann anfangs keine Schusswaffen bedienen (Prügel-Nahkampf, bricht durch dünne Holzwände).
  - Plündert/beobachtet Farmer, Gunsmith oder Hotelzimmer -> erlernt Revolver und Schrotflinten (wildes Dauerfeuer).
- **Dynamit-Terror & Tier-Splatter:**
  - Stiehlt Dynamitstangen. Zündet die Lunte und rammt die Stangen in die Hinterteile von Tieren (Pferde, Schafe, Schweine).
  - Massive Splatter-Explosion: Blutlachen, Ragdoll-Gibs, Schockwellen.
- **Hijacking:**
  - Springt auf Pferde oder klammert sich ans Lenkrad des Mazda 323.
  - Rast unkontrolliert durch Valentine bis zum tödlichen Frontalaufprall (Knochenbrüche, Gliedmaßen-Abtrennung).
- **Soziale Tabubrüche:**
  - Rammelt Tiere und Bürgerinnen von hinten (Humping-Animation).
  - Dringt ins Hotelzimmer der Hoteldame ein und springt aufs Bett.
  - Scheißt in die Freiluft-Zuber-Badewannen und wirft Vogeleier von Hausdächern auf Passanten.

### 5.5 Die 3 Neutralisierungs-Methoden
1. **Methode 1: Direkter Beschuss:**
   - Extrem schwer, da der Gremlin mit 9.5 m/s sprintet, Haken schlägt und NPCs als menschliche Schilde nutzt.
2. **Methode 2: Kutschen-Unfall (Roadkill):**
   - Wird der Gremlin auf die Hauptstraße gelockt, kann er von einer schnell fahrenden Postkutsche überrollt werden.
   - Hinterlässt eine spektakuläre 50 Meter lange Blutspur im Straßendreck.
3. **Methode 3: GSG9-Intervention (Der Smartphone-Notruf):**
   - Bedrohter Spieler oder Bürger rennt ins Sheriff-Büro.
   - Eine Polizistin zückt anachronistisch ein modernes Smartphone, tippt den Notruf ein und alarmiert das Spezialeinsatzkommando GSG9.
   - Ein hochmoderner 3-Mann-Taktiktrupp (Helme mit Visier, Ballistische Schilde, MP5-Maschinenpistolen) rückt vor.
   - Taktik: Überschlagendes Vorgehen, Raum-Sicherung, blendende Blendgranaten.
   - Fällt ein Operator, spawnt kontinuierlich Ersatz am Stadtrand und flankiert, bis der Gremlin eliminiert ist.

<!-- [DEEPSEEK_BACKEND_TASK] -->
### Technical Spec: Gremlin State Machine & GSG9 AI Squad
```typescript
export interface GremlinState {
  aggressionLevel: number; // default 125
  hasLearnedFirearms: boolean;
  targetEntityId: string | null;
  currentWeapon: 'claws' | 'dynamite' | 'dual_revolvers';
  isMounted: boolean;
  activeMountId: string | null;
  bloodlustScore: number;
}

export interface GSG9Operative {
  id: string;
  hp: number; // default 150 (body armor)
  position: { x: number; y: number; z: number };
  heading: number;
  role: 'shield_pointman' | 'assault_mp5' | 'support_flanker';
  targetEntityId: string;
}

export class GremlinBehaviorEngine {
  public static processTick(gremlin: GremlinState, nearbyEntities: any[], deltaSeconds: number): void {
    if (gremlin.aggressionLevel > 100) {
      // Prioritize explosive sabotage if dynamite available
      if (gremlin.currentWeapon === 'dynamite') {
        // Find nearest farm animal or vehicle
      }
    }
  }
}
```

---

## 6. Der "Fuck You Care Bear" (Chaos Support)

### 6.1 Spawn & Visuelles Design
- Spawnt bei hohem Chaos-Index (`chaosIndex > 75`) zufällig am Stadtrand oder Saloon-Dach.
- **Optik:** Plüschiger pastellfarbener Glücksbärchi, dessen Bauchsymbol jedoch ein pulsierender, neongrüner Stinkefinger ist.
- **Der Fuck-You-Beam:**
  - Richtet das Bauchsymbol auf Menschenmengen und emittiert einen grellen Lichtkegel.
  - Getroffene NPCs verfallen in totale Hemmungslosigkeit und Aggression.

### 6.2 Saloon-Eskalation & Exkrement-Schlachten
- Trifft der Strahl den Saloon:
  - Der Barkeeper spuckt hemmungslos in frisch gezapfte Biergläser und serviert sie mit breitem Grinsen.
  - Cowboys reißen sich ihre Schürzen und Hemden vom Leib.
  - Dartpfeile werden wie Wurfsterne durch den Raum geschleudert und bleiben in Hüten und Wänden stecken.
  - Saloon-Gäste steigen auf die Theke und scheißen direkt auf das polierte Mahagoni-Holz.
- **Kot-Interaktions-Loop:**
  - Erzeugt interaktive Welt-Objekte (`bar_feces`).
  - Spieler können Kot mit [E] aufheben (Hand-Socket).
  - Werfen: Ballistische Flugkurve mit Flächen-Spritzer (blendet getroffene Charaktere mit braunem Vignette-Effekt).
  - Gesichts-Eintunken: Spieler kann randalierende NPCs packen und deren Gesicht direkt in den Kot auf dem Tresen drücken.

<!-- [DEEPSEEK_BACKEND_TASK] -->
### Technical Spec: Care Bear Aura & Feces Interaction Network
```typescript
export interface CareBearEntity {
  id: string;
  beaconActive: boolean;
  beamTargetAngle: number;
  rageMultiplier: number; // 2.5x normal aggression
}

export enum FecesActionType {
  PICKUP = 'pickup',
  THROW = 'throw',
  DUNK_FACE = 'dunk_face'
}

export interface FecesInteractionMessage {
  action: FecesActionType;
  actorSessionId: string;
  targetEntityId?: string;
  throwVelocity?: { x: number; y: number; z: number };
}
```

---

## 7. DeepSeek / Cline Backend Core: Supabase Migrations & Network Handlers

<!-- [DEEPSEEK_BACKEND_TASK] -->
### Technical Spec: Supabase SQL Migration
```sql
-- Migration: 20261115160000_chaos_emergence_v5_ecosystem.sql
-- Author: Cline / DeepSeek Engine Target

CREATE TABLE IF NOT EXISTS public.server_run_states (
  run_id text PRIMARY KEY,
  cop_kill_count_station integer NOT NULL DEFAULT 0,
  cocaine_price_modifier numeric(5,2) NOT NULL DEFAULT 1.00 CHECK (cocaine_price_modifier >= 0.20),
  city_hygiene_level numeric(5,2) NOT NULL DEFAULT 100.00 CHECK (city_hygiene_level BETWEEN 0 AND 100),
  active_cat_count_saloon integer NOT NULL DEFAULT 0,
  chaos_index integer NOT NULL DEFAULT 0 CHECK (chaos_index BETWEEN 0 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.npc_social_states (
  npc_id text PRIMARY KEY,
  role text NOT NULL,
  is_prostituted boolean NOT NULL DEFAULT false,
  alcoholism_level integer NOT NULL DEFAULT 0 CHECK (alcoholism_level BETWEEN 0 AND 100),
  bribed_by_character_id uuid REFERENCES public.characters(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.special_entity_instances (
  id text PRIMARY KEY,
  entity_type text NOT NULL CHECK (entity_type IN ('gizmo', 'gremlin', 'care_bear', 'alf', 'gsg9')),
  state_flags jsonb NOT NULL DEFAULT '{}'::jsonb,
  pos_x numeric(12,4) NOT NULL DEFAULT 0,
  pos_y numeric(12,4) NOT NULL DEFAULT 0,
  pos_z numeric(12,4) NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Enable RLS and Authoritative Service Role Grants
ALTER TABLE public.server_run_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.npc_social_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.special_entity_instances ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.server_run_states, public.npc_social_states, public.special_entity_instances FROM public, anon, authenticated;
GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.server_run_states, public.npc_social_states, public.special_entity_instances TO service_role;
```

---

## 8. Linear Meilenstein & Issue Matrix (M-CHAOS-V5)

Alle Aufgaben sind unter Meilenstein [`M-CHAOS-V5`](https://linear.app/h4real82/project/rdo-rpg-d9ca7fe5de94) mit den Pflicht-Labels `Improvement` und `Design` angelegt:

| Issue-ID | Titel | Priorität | Kerninhalt |
|---|---|---|---|
| [**H4R-221**](https://linear.app/h4real82/issue/H4R-221) | **EXP5-01 · Persistent Socio-Economic State & Memory Loops** | High | Cop-Kills am Bahnhof, Kokain-Preiskurve beim Mexikaner, Drogensucht-Spawn von Gizmo |
| [**H4R-222**](https://linear.app/h4real82/issue/H4R-222) | **EXP5-02 · Urban Hygiene, Social Engineering & Cat Spiral** | High | Bestechung Putzkolonne -> Prostitution, Chef-Alkoholismus, Nager-Invasion, Katzen-Saloon |
| [**H4R-223**](https://linear.app/h4real82/issue/H4R-223) | **EXP5-03 · Gordon Shumway (ALF) Catastrophe** | High | 16+ Katzen >5 Min, Mülltonnen-Sound, Tür-Bruch, Katzen-Schmaus, Rülps-Abgang |
| [**H4R-224**](https://linear.app/h4real82/issue/H4R-224) | **EXP5-04 · "Fuck You Care Bear" & Saloon Anarchy** | High | Stinkefinger-Neonstrahl, Bartender spuckt, Darts fliegen, Kot-Aufheben & Face-Dunking |
| [**H4R-225**](https://linear.app/h4real82/issue/H4R-225) | **EXP5-05 · Gizmo Addict Lifecycle & Trough Transformation** | High | Nüchterungs-Koma, Dialog "Mache ihn zum Monster", YEEEHA-Wurf, Trog-Explosion & Stun |
| [**H4R-226**](https://linear.app/h4real82/issue/H4R-226) | **EXP5-06 · Gremlin Autonomous Sandbox Terror** | High | Waffenlernen, Dynamit-Hinterteil-Splatter, Mazda/Pferde-Crash, Humping & Hotel-Eskalation |
| [**H4R-227**](https://linear.app/h4real82/issue/H4R-227) | **EXP5-07 · 3-Way Gremlin Neutralization & GSG9 Squad** | High | Beschuss, 50m Kutschen-Blutspur, Smartphone-Notruf bei Polizistin & endloser GSG9-Trupp |
| [**H4R-228**](https://linear.app/h4real82/issue/H4R-228) | **EXP5-08 · DeepSeek/Cline Backend Core** | High | Supabase Migration `20261115160000`, Colyseus 20Hz Sync Schemas & defensive Event-Guards |

---

## 9. Build Gate & Verifikations-Leitfaden
1. **TypeScript & Bundling Guard:**
   Jede Modifikation schließt zwingend mit `npx pnpm -r build` ab.
2. **Defensive Input Guards:**
   Alle neuen Interaktionen ([E], Wurf-Mechaniken, Schockwellen-Stuns) verfügen über strikte Null-Checks und defensive `try...catch`-Blöcke.
3. **Colyseus 20Hz State Machine Integrity:**
   Fauna- und Chaos-Entitäten müssen im DeltaTime-Loop sicher gecappt werden (keine Division durch 0, keine Nan/Infinity Koordinaten).
