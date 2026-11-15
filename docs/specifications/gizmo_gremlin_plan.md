# Spezifikation & Master-Plan: Gizmo & Gremlin Chaos-Ökosystem (M-CHAOS)

## 1. Systemarchitektur & Pipeline-Übersicht (Hub-and-Spoke)

Gemäß der Projekt-Architektur (`docs/planning/Antigravity MAS Modelling/antigravity_master_architecture_prompt.md`) und den Vorgaben aus `AGENTS.md` wird das Gizmo- und Gremlin-Chaos-Ökosystem über ein autoritatives Multiplayer- und Sandbox-System umgesetzt:
- **Reasoning-Instanz (Master-Agent / Hub):** Überwacht den Gesamtfortschritt, orchestriert den Linear-Milestone **`M-CHAOS – Gizmo & Gremlin Chaos Ecosystem`** (`dc2cfb1a-32cc-412f-babc-bd256a1ea688`), koordiniert Aufgabenpakete und sichert die Einhaltung der Engine- und Code-Guards.
- **Actor-Instanzen (Sub-Agents / Worker):** Führen isolierte Generierungs-Batches aus (Meshy/Blender API, Three.js Shadereffekte, Supabase Migrations, Colyseus 20Hz Simulation), testen defensive Event-Listener und schließen Modifikationen mit dem Build-Gate `npx pnpm -r build` ab.

---

## 2. 3D-Asset-Spezifikation (Meshy & Rigging-Architektur)

### 2.1 Ziel-Plattform: Three.js WebGL (Webbrowser)
- **Koordinatensystem:** Three.js Standard ($X$ = East, $Y$ = Elevation/Up, $Z$ = South).
- **Pivot:** Exakt zentriert am Bodenkontaktpunkt (`origin_at: "bottom"`), Füße auf $Y = 0$.
- **Material-Standard:** `MeshStandardMaterial` (PBR Metallic-Roughness), PBR Texture-Atlas 2048×2048 (Albedo, Normal, Roughness, Ambient Occlusion).
- **LOD-Budget:**
  | Stufe | Gizmo (Cute) | Gremlin (Monster) | Einsatzbereich |
  |---|---|---|---|
  | **LOD0 (Hero)** | ~9.500 Tris | ~14.000 Tris | Nahbereich (< 15 m), Filmsequenzen, Interaktion |
  | **LOD1 (Medium)** | ~3.500 Tris | ~5.000 Tris | Mittlere Distanz (15 – 45 m), Stadtstrassen |
  | **LOD2 (Far)** | ~1.000 Tris | ~1.500 Tris | Fernbereich (> 45 m), Dächer / Stadtrand |

---

### 2.2 Gizmo (Cute Mogwai NPC)
- **Modell-Typ:** Kleines, pelziges Mogwai-Geschöpf mit großen ausdrucksstarken Ohren, braun-weißem Flauschfell, Kulleraugen und tapsigen Pfoten.
- **Meshy API Prompt:**
  ```text
  A game-ready full-body 3D character mesh of a cute, furry mogwai-like creature named Gizmo standing in a neutral relaxed A-pose. Soft bi-color warm brown and cream-white fur texture, extremely oversized expressive bat-like ears with translucent pinkish inner skin, large curious dark brown glass eyes, small cute snout, and stubby four-toed furry paws flat on ground. Origin centered at ground bottom, Three.js PBR metallic roughness workflow, clean manifold topology optimized for skeletal rigging.
  ```
- **Skelett- & Bone-Hierarchie:**
  - `Root`
    - `Hips` → `Spine1` → `Spine2_Chest` → `Neck` → `Head`
      - `Ear_Base_L` → `Ear_Mid_L` → `Ear_Tip_L`
      - `Ear_Base_R` → `Ear_Mid_R` → `Ear_Tip_R`
      - `Jaw`
    - `Clavicle_L` → `UpperArm_L` → `ForeArm_L` → `Hand_L`
    - `Clavicle_R` → `UpperArm_R` → `ForeArm_R` → `Hand_R`
    - `Thigh_L` → `Calf_L` → `Foot_L`
    - `Thigh_R` → `Calf_R` → `Foot_R`
- **Animations-Set:**
  1. `idle_cute`: Kopfneigen, Ohrenwackeln, harmloses Schnüffeln.
  2. `begging_alcohol`: Bittendes Heben beider Pfötchen am Tresen oder Saloontisch nach Schnaps/Zigarren.
  3. `burglary_stealth`: Geducktes, flinkes Schleichen in Shops, Hineingreifen in Regale.
  4. `kicked_flight`: Ballistischer Torwart-Abstoß durch Shopbesitzer (Parabelflug mit hilflos strampelnden Beinchen).
  5. `crying_impact`: Bodenaufprall, Zusammenkrümmen und hemmungsloses Weinen/Wimmern.
  6. `held_cuddle`: Vertrauensvolles Anschmiegen, Glucksen und Lachen auf dem Arm des Spielers.
- **Zielpfade:** `assets/models/characters/gizmo_cute.glb` & `apps/client/public/models/characters/gizmo_cute.glb`.

---

### 2.3 Gremlin (Chaos Monster)
- **Modell-Typ:** Wildes, reptiloides Chaos-Monster mit stachligem Nackenkamm, grüner Schuppenhaut, gelben Katzenaugen, scharfen Reißzähnen und langen Klauenhänden.
- **Meshy API Prompt:**
  ```text
  A game-ready full-body 3D character mesh of a menacing, chaotic reptilian gremlin monster in an aggressive neutral bind pose. Textured olive-green scaly hide with dark brown mottled spots, jagged dorsal ridge spines, menacing wide maw with needle-sharp fangs, glowing sulfur-yellow eyes, elongated clawed hands with razor-sharp talons. Clean manifold topology, symmetric T-pose optimized for fast athletic acrobatic rigging in Three.js, origin at ground floor bottom.
  ```
- **Socket-Hierarchie:**
  - `Socket_Hand_R`: Dynamitstangen, Revolver, Eier.
  - `Socket_Mouth`: Geifer-Partikel, Zähnefletschen.
  - `Socket_Pelvis_Ride`: Anheftung an Pferderücken oder Mazda-Fahrersitz.
- **Animations-Set:**
  1. `rampage_sprint`: Chaotischer, watschelnd-hyperaktiver Zickzack-Sprint.
  2. `horse_mount_hijack`: Festkrallen im Pferdefell, wildes Peitschen und Schenkelklopfen.
  3. `car_drive_madness`: Klammern ans Lenkrad des Mazda 323, frenetisches Gasgeben.
  4. `humping_frenzy`: Rhythmisches Anspringen/Rammeln von Tieren und Bürgerinnen von hinten.
  5. `dynamite_ignite_shove`: Zünden der Lunte und brutales Hineinstoßen in Tierhinterteile.
  6. `roof_climb`: Flinkes Klettern an Zäunen, Wänden und Holzstreben.
  7. `egg_throw`: Überkopf-Schleudern von Vogeleiern.
  8. `gun_frenzy`: Beidhändiges, unkontrolliertes Dauerfeuer mit Revolvern.
- **Zielpfade:** `assets/models/characters/gremlin_chaos.glb` & `apps/client/public/models/characters/gremlin_chaos.glb`.

---

## 3. Gizmo-Zustandsmaschine & Nüchternheits-Tracker

### 3.1 Nüchternheits-Tracker (Sobriety & Addiction State)
Gizmo besitzt einen serverseitig autoritativen Suchtzustand:
- **`sobrietyLevel` (0 – 100):**
  - `0 – 30` (Volltrunken / Glump): Taumelt heiter umher, schläft auf Saloon-Bänken, schnurrt.
  - `31 – 70` (Pegel sinkt): Wandert rastlos zwischen Smithfield's und Second Saloon, schnorrt an Tischen.
  - `71 – 99` (Entzug / Zittern): Nervöses Zittern, heisere Laute, stiehlt Zigarren oder Alkohol in Läden.
  - `100` (Knochentrocken nüchtern): Augen glühen fiebrig, Verzweiflung, **Transformations-Trigger scharf geschaltet**!
- **Verfalls-Loop:** Im 20Hz Server-Tick verliert Gizmo alle 10 Sekunden 1 Punkt Alkohollevel (`sobrietyLevel += 1`).
- **Alkohol-Gabe:** Interagiert ein Spieler oder Saloon-NPC mit Gizmo und gibt ihm Whiskey oder Bier, sinkt `sobrietyLevel` augenblicklich auf `0`.

### 3.2 Shop-Interaktion & Shopkeeper-Kick
- Betritt Gizmo einen Store während eines Raubes oder stiehlt er unbemerkt Waren aus Auslagen:
  - Der Shopbesitzer (z.B. General Store oder Gunsmith) reagiert mit sofortiger Aggression.
  - **Torwart-Abstoß (Goalie Kick):**
    - Shopbesitzer holt mit dem Stiefel weit aus und tritt Gizmo frontal.
    - Physikalischer Impulsvektor:
      $$\vec{v}_{kick} = \vec{d}_{door} \cdot 12.0 + \vec{u}_{up} \cdot 6.5$$
    - Gizmo segelt in einer weiten Parabelflug-Kurve zur Ladentür hinaus auf die staubige Hauptstraße.
    - Sound: Dumpfer Tritt-Wumms, gefolgt von einem herzerweichenden, weinenden Jaulen (`crying_impact`).
    - Gizmo schlägt auf dem Boden auf, heult und ergreift vor Scham die Flucht.

---

## 4. Die Transformation: "Mache ihn zum Monster"

### 4.1 Voraussetzungen & Proximity-Trigger
- **Voraussetzung:** `gizmo.sobrietyLevel === 100` (Nüchtern).
- Nähert sich ein Spieler Gizmo auf unter 2.0 Meter, blendet der Client einen auffälligen Interaktionsdialog ein:
  ```text
  [E] Gizmo auf den Arm nehmen ("Mache ihn zum Monster!")
  ```

### 4.2 Die 4-Phasen-Transformationssequenz
```mermaid
sequenceDiagram
    autonumber
    actor Player as Spieler
    participant Client as Valentine Three.js
    participant Server as Colyseus WorldRoom
    participant FX as TransformationFX System

    Player->>Client: Drückt [E] bei Gizmo (Sobriety = 100)
    Client->>Server: RoomMessage.GIZMO_PICKUP
    Server-->>Client: GizmoState = 'held' (an Spieler geheftet)
    Note over Player,Client: Phase 1: Spieler kuschelt Gizmo, beide kichern sorglos
    Player->>Client: Sprint zum Wassertrog & Tastendruck [F/E]
    Note over Client: Sound: Spieler schreit laut "YEEEHA!"
    Client->>Server: RoomMessage.GIZMO_THROW_WATER (Trough ID)
    Server-->>Client: Broadcast Explosion Event
    Note over FX: Phase 3: Chemische Detonation! Trog & Zaun zersplittern
    FX->>Player: Druckwelle schleudert Spieler 10m zurück (Stun-State: 4s)
    Note over Server,Client: Phase 4: Gizmo despawnt -> Gremlin bricht kreischend aus Trümmern
```

1. **Phase 1 (Pickup & Kuscheln):**
   - Gizmo wird am `Socket_Hand_L/Chest` des Spielers befestigt.
   - Spieler und Gizmo spielen eine synchrone Kicher- und Streichelanimation ab (beide arglos und glücklich).
2. **Phase 2 (Trog-Sprint & YEEEHA-Wurf):**
   - Spieler rennt zu einem Pferde-Wassertrog an der Hauptstraße (z.B. vor Smithfield's oder Gunsmith).
   - Spieler stößt einen markerschütternden Ruf aus: *"YEEEHA!"* und schleudert Gizmo mit vollem Schwung ins Wasser.
3. **Phase 3 (Chemische Detonation & Schockwelle):**
   - Berührt Gizmo die Wasseroberfläche ($Y \le Y_{trough}$), detoniert er in einer gewaltigen chemischen Reaktion.
   - **Zerstörungsmodell:**
     - Das Mesh des Wassertrogs wird durch zersplitterte Holzfragmente ersetzt.
     - Der dahinterstehende Holzzaun wird auf 4 Metern Breite zerfetzt (Kollision in `VisibleMeshCollision` gelöscht).
     - Dichte schwarze und giftgrüne Qualm- und Partikelsäulen steigen auf.
   - **Spieler-Impuls & Benommenheit:**
     - Die Schockwelle schleudert den Spieler 10 Meter rückwärts in den Staub.
     - Spieler erhält den Status `stunned`: 4 Sekunden Desorientierung, verschwommene Sicht (Radial Blur Shader) und gedämpftes Tinnitus-Piepen.
4. **Phase 4 (Gremlin-Ausbruch):**
   - Gizmo existiert nicht mehr; aus dem rauchenden Krater springt der **Gremlin** hervor.
   - Er stößt ein teuflisches Kreischen aus und wechselt sofort in die unberechenbare `RAMPAGE`-Sandbox-KI.

---

## 5. Gremlin-Chaos & Emergente Sandbox

### 5.1 Fahrzeug- & Tier-Hijacking
- **Pferde-Hijacking & Crash:**
  - Gremlin sprintet zum nächstbesten Pferd, springt mit Hechtsprung auf dessen Rücken und krallt sich fest.
  - Das Pferd verfällt in Panik; der Gremlin reißt an den Zügeln und heizt im Galopp durch Valentine.
  - Die wilde Fahrt endet im Frontalaufprall gegen Telegrafenmasten, Mauern oder Gebäude.
  - **Pferde-Schadensmodell:**
    - Aufprall bei $v > 12$: Tödlicher Genickbruch, dramatisches Einknicken der Beine.
    - Abtrennbare Gliedmaßen (Mesh-Separation von Beinen/Kopf via Rig-Hiding und Spawn von Rigidbody-Gore-Meshes).
    - Riesige Blutspritzer-Partikel und Decal-Spuren im Umkreis von 6 Metern.
- **Mazda 323 Joyride:**
  - Gremlin entdeckt den abgestellten roten Mazda 323 (`mazda_323_faded_red.glb`).
  - Er springt ans Steuer, zündet den Motor mit quietschenden Reifen und rast im Drift über die Hauptstraße.
  - Rammt Kutschen, Holzzäune und Fußgänger, bis das Auto mit rauchendem Kühler zerschellt.

### 5.2 Soziale Zerstörung & Tabubruch
- **Humping-System:**
  - Der Gremlin attackiert von hinten Hunde, Katzen und weibliche Passanten-NPCs.
  - Verweilt in einer überdrehten, rhythmischen Humping-Animation, während die Opfer panisch kreischen und versuchen zu entkommen.
- **Hotel-Dame Bett-Eskalation:**
  - Gremlin stürmt das Valentine Hotel, rennt die Treppe ins Obergeschoss hinauf und springt zur Hotel-Dame ins Bett.
- **Whirlpool-Defäkation:**
  - Gremlin hockt sich auf den Rand des Whirlpools, entlässt Partikel-Kot ins Wasser, woraufhin sich das Wasser eiterbraun färbt und Gestank-Wolken aufsteigen.
- **Dach-Terror, Vogelnester & Eierwurf:**
  - Gremlin klettert an Fassaden auf die Dächer.
  - Plündert vorhandene Vogelnester (`NestManager`), steckt Eier ein.
  - Bewirft Passanten auf der Straße mit Eiern: Treffer auf den Spieler erzeugen einen klebrig gelben Eigelb-Decal-Splat auf dem Bildschirm für 5 Sekunden.
- **Gunsmith-Eskalation:**
  - Gremlin bricht in den Gunsmith ein, stiehlt Revolver aus den Glasvitrinen.
  - Erschießt den Büchsenmacher Arthur im wilden Nahkampf oder liefert sich ein Schussduell.
  - Rennt anschließend beidhändig feuernd durch die Straßen.

### 5.3 Dynamit-Terror & Tier-Splatter ("Anal Dynamite")
- **Dynamit-Würfe von Dächern:**
  - Gremlin stiehlt Dynamitstangen, zündet die Lunte an und wirft sie wahllos von Dächern in Menschenmengen oder auf fahrende Kutschen.
- **Tier-Splatter ("Anal Dynamite"):**
  - Gremlin schleicht sich an Haustiere (Schweine, Schafe, Kühe, Pferde) heran.
  - Steckt eine brennende Dynamitstange in das Hinterteil des Tieres.
  - Das Tier rennt 3 Sekunden lang quietschend und im Zickzack im Kreis.
  - **Detonation:**
    - Ohrenbetäubender Knall.
    - Tier explodiert in Gore-Gibs (Fleisch- und Knochen-Rigidbodies fliegen durch die Luft).
    - Eine riesige, persistente 360-Grad-Blutlache und blutige Wagenspuren (`AnimalSplatterSystem`) pflastern den Boden.

---

## 6. Das 3-Wege-Stop-System (Wie man den Gremlin aufhält)

```mermaid
flowchart TD
    G[Gremlin RAMPAGE aktiv] --> W1[Weg 1: Direkter Beschuss]
    G --> W2[Weg 2: Overdrive Kutschen-Unfall]
    G --> W3[Weg 3: GSG9-Intervention]

    W1 --> W1_Res[Ausweich-Rollen & Human Shield überwinden -> Gremlin stirbt durch Kugel]
    W2 --> W2_Res[Rasende 4-Spänner-Kutsche schleift Gremlin 50m -> 50m Blutspur]
    W3 --> W3_Call[Meldung im Sheriff Office -> Polizistin ruft per Smartphone GSG9]
    W3_Call --> W3_Spawn[4er GSG9-Trupp spawnt am Stadtrand in Keilformation]
    W3_Spawn --> W3_Fight[Schießerei mit Sturmgewehren & Gremlin-Dynamit]
    W3_Fight --> W3_Loop{GSG9 Soldat fällt?}
    W3_Loop -- Ja --> W3_Respawn[Sofortiger Nachrück-Spawn vom Stadtrand zur Flankierung]
    W3_Loop -- Nein --> W3_Win[Gremlin eliminiert -> Stadt-Feuergefecht klingt ab]
```

### 6.1 Weg 1: Direkter Beschuss
- Spieler zücken Revolver, Repetiergewehre oder Dead Eye.
- **Schwierigkeit:** Extrem agil ($v = 9.5$), führt Hechtsprünge und Rollen aus, schnappt sich Passanten als lebende Schutzschilde.
- Erfordert konzentriertes Feuer mehrerer Spieler.

### 6.2 Weg 2: Kutschen-Unfall (Overdrive Roadkill)
- Überquert der Gremlin im Rausch die Hauptstraße, kann eine mit überhöhter Geschwindigkeit heranrasende 4-Spänner-Kutsche getriggert werden.
- Die Kutsche erfasst den Gremlin frontal, überrollt ihn und schleift ihn ca. 50 Meter weit über den groben Schotter.
- Hinterlässt eine **50 Meter lange, durchgehende rote Splatter-Blutspur** auf der Straße.

### 6.3 Weg 3: GSG9-Intervention (Sheriff Office & Smartphone-Notruf)
- Spieler rennt ins Sheriff Office und interagiert mit der Beamtin.
- **Zeitparadoxon:** Die Beamtin zieht ein modernes Smartphone aus der Tasche und wählt die GSG9 an (*"Alarmstufe Schwarz in Valentine!"*).
- **Aufmarsch der Spezialeinheit:**
  - 4 schwer gepanzerte GSG9-Soldaten (Helme mit Visier, taktische Schutzwesten, MP5 / G36) spawnen am Stadtrand (Bahnhofsgelände).
  - Bewegen sich in taktischer Keilformation vor, geben sich gegenseitig Feuerschutz und rufen authentische deutsche Kommandos (*"Zugriff!", "Sichern!", "Feuer frei!"*).
  - Eröffnen gezieltes Einzelfeuer und Feuerstöße auf den Gremlin.
- **Endlos-Nachschub / Flankierungs-Loop:**
  - Wird ein GSG9-Soldat durch eine Dynamitstange des Gremlins zerfetzt, spawnt innerhalb von 5 Sekunden am Stadtrand ein Ersatz-Soldat, der über die Flanke vorrückt.
- **Stadtkrieg-Eskalation:**
  - Die Schießerei zieht umstehende NPCs in Mitleidenschaft.
  - Das Gefecht verlagert sich auf den Gunsmith und den Saloon; Querschläger zertrümmern Fenster und Schilder, bis der Gremlin endgültig niedergestreckt wird.

---

## 7. Technische Architektur (Supabase, Colyseus & Three.js)

### 7.1 Supabase Relationale Persistenz
Migration: `supabase/migrations/20261115140000_gizmo_gremlin_chaos_ecosystem.sql`

```sql
-- Migration: Gizmo State, Gremlin Rampage & GSG9 Deployment
create table if not exists public.gizmo_state (
  id uuid primary key default gen_random_uuid(),
  sobriety_level integer not null default 0 check (sobriety_level between 0 and 100),
  substance_type text not null default 'none' check (substance_type in ('none', 'whiskey', 'beer', 'cigar')),
  is_transformed boolean not null default false,
  times_kicked integer not null default 0,
  current_zone text not null default 'smithfields_saloon',
  pos_x numeric(12,4) not null default 580.0,
  pos_y numeric(12,4) not null default 0.0,
  pos_z numeric(12,4) not null default 480.0,
  last_fed_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.gremlin_instances (
  id uuid primary key default gen_random_uuid(),
  spawn_x numeric(12,4) not null,
  spawn_y numeric(12,4) not null,
  spawn_z numeric(12,4) not null,
  status text not null default 'active' check (status in ('active', 'dead', 'despawned')),
  kills_count integer not null default 0,
  hijacks_count integer not null default 0,
  elimination_method text check (elimination_method in ('gunfire', 'carriage_roadkill', 'gsg9_assault')),
  created_at timestamptz not null default now(),
  terminated_at timestamptz
);

create table if not exists public.gsg9_deployment (
  id uuid primary key default gen_random_uuid(),
  caller_character_id uuid references public.characters(id) on delete set null,
  squad_status text not null default 'en_route' check (squad_status in ('en_route', 'engaging', 'retreating', 'completed')),
  units_deployed integer not null default 4,
  casualties integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- RLS & Grants
alter table public.gizmo_state enable row level security;
alter table public.gremlin_instances enable row level security;
alter table public.gsg9_deployment enable row level security;

revoke all on public.gizmo_state, public.gremlin_instances, public.gsg9_deployment from public, anon, authenticated;
grant usage on schema public to service_role;
grant select, insert, update, delete on public.gizmo_state, public.gremlin_instances, public.gsg9_deployment to service_role;
```

---

### 7.2 Colyseus Multiplayer-Schemas
Erweiterungen in `packages/shared/src/schema.ts`:
```typescript
export class GizmoState extends Schema {
  @type('string') id: string = 'gizmo_01';
  @type('number') x: number = 580;
  @type('number') y: number = 0;
  @type('number') z: number = 480;
  @type('number') sobrietyLevel: number = 0; // 0..100
  @type('string') state: string = 'begging'; // 'begging'|'burglary'|'held'|'kicked'|'sober_ready'
  @type('string') carrierSessionId: string = '';
}

export class GremlinEntity extends Schema {
  @type('string') id: string = '';
  @type('number') x: number = 0;
  @type('number') y: number = 0;
  @type('number') z: number = 0;
  @type('number') vx: number = 0;
  @type('number') vy: number = 0;
  @type('number') vz: number = 0;
  @type('number') heading: number = 0;
  @type('string') state: string = 'rampage'; // 'rampage'|'hijack_horse'|'driving_mazda'|'roof'|'dead'
  @type('string') mountedEntityId: string = '';
  @type('number') health: number = 300;
  @type('string') currentWeapon: string = 'dynamite';
}

export class Gsg9UnitEntity extends Schema {
  @type('string') id: string = '';
  @type('number') x: number = 0;
  @type('number') y: number = 0;
  @type('number') z: number = 0;
  @type('string') state: string = 'advancing'; // 'advancing'|'firing'|'flanking'|'down'
  @type('string') targetEntityId: string = '';
  @type('number') health: number = 100;
}
```

---

### 7.3 RoomMessages in `packages/shared/src/constants.ts`
```typescript
export enum RoomMessage {
  // ... bestehende Messages
  GIZMO_FEED = 'gizmo_feed',
  GIZMO_PICKUP = 'gizmo_pickup',
  GIZMO_THROW_WATER = 'gizmo_throw_water',
  GREMLIN_SPAWNED = 'gremlin_spawned',
  GREMLIN_DAMAGE = 'gremlin_damage',
  DYNAMITE_STICK_ANIMAL = 'dynamite_stick_animal',
  GSG9_CALL = 'gsg9_call'
}
```

---

## 8. Linear-Arbeitsplan & Milestone-Struktur

Milestone: **`M-CHAOS – Gizmo & Gremlin Chaos Ecosystem`** (`dc2cfb1a-32cc-412f-babc-bd256a1ea688`)
Projekt: **`RDO-RPG`** (`P-H4R-2`) | Pflicht-Tags: **`Improvement`**, **`Design`** | Priorität: **`High`**

| Issue-ID | Titel | Kern-Lieferung |
|---|---|---|
| **[H4R-213](https://linear.app/h4real82/issue/H4R-213)** | `CHAOS-01 · 3D-Asset-Pipeline: Gizmo & Gremlin Base-Meshes, Rigs & Animations` | 3D-GLB-Assets für Gizmo und Gremlin, LOD0-2, Sockets, Animationsclips via Meshy/Blender |
| **[H4R-214](https://linear.app/h4real82/issue/H4R-214)** | `CHAOS-02 · Gizmo State Machine: Sucht- & Nüchternheits-Tracker, Saloon-Schnorren & Shopkeeper-Kick` | Nüchterungs-Verfall (0..100), Saloon-Wanderung, Diebstahl & Torwart-Abstoß Flugparabel |
| **[H4R-215](https://linear.app/h4real82/issue/H4R-215)** | `CHAOS-03 · Transformation Sequence: Proximity-Dialog, Wassertrog-Wurf & Shockwave-Detonation` | 4-Phasen-Inszenierung, YEEEHA-Ruf, chemische Explosion, Trog-/Zaun-Trümmer & Stun-Shader |
| **[H4R-216](https://linear.app/h4real82/issue/H4R-216)** | `CHAOS-04 · Gremlin Sandbox AI: Hijacking (Pferde & Mazda 323) mit Schadensmodell` | Reit-Wahnsinn, Pferdeschaden (Genickbruch, Dismemberment), Mazda 323 Joyride & Drift |
| **[H4R-217](https://linear.app/h4real82/issue/H4R-217)** | `CHAOS-05 · Gremlin Social Taboo & Rooftop Terror: Humping, Nest-Plünderung & Gunsmith-Shootout` | Humping-Animation, Hotel-Dame Bett, Whirlpool-Kot, Nest-Eierwurf & Gunsmith-Massaker |
| **[H4R-218](https://linear.app/h4real82/issue/H4R-218)** | `CHAOS-06 · Dynamit-Terror & Tier-Splatter: Blutspuren, Gore-Gibs & Kachelexplosionen` | Dynamit-Dachwürfe, "Anal Dynamite" in Tiere, Gore-Gibs, 360-Grad-Blutlachen & Sounds |
| **[H4R-219](https://linear.app/h4real82/issue/H4R-219)** | `CHAOS-07 · 3-Wege-Stop-System & GSG9-Intervention: Smartphone-Call, Taktischer Trupp & Endlos-Flankierung` | 3 Stop-Pfade (Beschuss, 50m Kutschen-Roadkill-Blutspur, GSG9-Smartphone-Notruf & Endlos-Nachschub) |
| **[H4R-220](https://linear.app/h4real82/issue/H4R-220)** | `CHAOS-08 · Backend, Supabase Migration & Colyseus 20Hz Sync: Schemas, Event-Listener & Tests` | SQL-Migration, WorldRoom Event-Listener, Colyseus Schemas, defensive Null-Checks & Vitest Tests |

---

## 9. Verifikations- & Qualitätssicherungs-Protokoll

1. **Defensive Code Guards:**
   - Jeder Event-Listener (speziell Proximity [E], Wassertrog-Wurf, Smartphone-Notruf) MUSS zwingend mit `try...catch` und strikten Null-Checks gesichert sein (`if (!player || !gizmo) return;`).
2. **Three.js Transparenz & Occlusion:**
   - Während der Explosion und der Dach-Kletterei des Gremlins greift der ThreeJS Guard: Verdeckende Dächer/Fassaden werden mit `opacity: 0.15` und `depthWrite: false` transparent.
3. **Build Gate:**
   - Jede Teilaufgabe und jeder Code-Batch schließt zwingend mit `npx pnpm -r build` (Exit Code 0) ab.
