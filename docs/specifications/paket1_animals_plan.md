# Spezifikation & Pipeline-Plan: Paket 1 – Tiere, Reittiere & Wildnis (3D-M3)

## 1. Systemarchitektur & Pipeline-Übersicht (Hub-and-Spoke)

Gemäß der Master-Architektur (`docs/planning/Antigravity MAS Modelling/antigravity_master_architecture_prompt.md`) und den Projekt-Direktiven wird das Asset-Paket 1 über ein striktes Hub-and-Spoke-System realisiert:
- **Reasoning-Instanz (Master-Agent / Hub):** Überwacht den Gesamtfortschritt, verwaltet Linear-Issues und Milestones, definiert Spezifikationen und steuert die Arbeitsaufträge.
- **Actor-Instanz (Sub-Agent / Worker):** Führt isolierte Generierungs-Batches aus, ruft Meshy/Blender APIs auf, validiert GLB-Dateien, generiert Visual Proofs (Thumbnails), lädt Anhänge nach Linear hoch und schließt Tasks mit `npx pnpm -r build` ab.

---

## 2. Technische Vorgaben & Engine-Standards

### 2.1 Ziel-Plattform: Three.js WebGL (Webbrowser)
- **Koordinatensystem:** Three.js Standard ($X$ = Right/East, $Y$ = Up, $Z$ = Forward/South).
- **Origin / Pivot:** Exakt zentriert am Bodenkontaktpunkt (`origin_at: "bottom"`), Füße/Hufe exakt auf $Y = 0$.
- **Material-Standard:** `MeshStandardMaterial` (PBR Metallic-Roughness), PBR Texture-Atlas 2048×2048 (Albedo, Normal, Roughness, Ambient Occlusion).
- **Dateiformat:** Standalone Binary glTF (`.glb`), Drill-Down-geprüft und draco-kompatibel.

### 2.2 LOD & Performance-Budget
Um 60 FPS im Webbrowser auch bei Herden-Darstellung zu garantieren:
| Stufe | Dreiecke (Tris) | Einsatzbereich | Texturauflösung |
|---|---|---|---|
| **LOD0 (High / Hero)** | 12.000 – 16.000 | Nahbereich (< 15 m), Reitkamera, Kachelauswahl | 2048 × 2048 PBR |
| **LOD1 (Medium)** | 4.000 – 6.000 | Mittlere Distanz (15 – 45 m), Wildnis | 1024 × 1024 PBR |
| **LOD2 (Low / Far)** | 1.000 – 2.000 | Fernbereich (> 45 m), Hintergrundherden | 512 × 512 PBR |

---

## 3. Coin-Saver & Rigging-Architektur

### 3.1 Universelles Quadruped-Skelett (Vierbeiner)
Alle 8 vierbeinigen Tiere (Pferd, Kamel, Lama, Stier, Kuh, Elch, Nilpferd, Schwein) orientieren sich an der Knochenhierarchie des verifizierten Western-Pferdes (`horse_base_rig.glb`):
- `Root`
  - `Pelvis` / `Hips`
    - `Spine1_Lumber` → `Spine2_Chest` → `Spine3_Withers`
      - `Neck1` → `Neck2` → `Head` → `Jaw`
      - `Clavicle_L` → `Shoulder_L` → `Elbow_L` → `Knee_L` → `Fetlock_L` → `Hoof_L`
      - `Clavicle_R` → `Shoulder_R` → `Elbow_R` → `Knee_R` → `Fetlock_R` → `Hoof_R`
    - `Tail1` → `Tail2` → `Tail3`
    - `Hip_L` → `Stifle_L` → `Hock_L` → `Fetlock_L` → `Hoof_L`
    - `Hip_R` → `Stifle_R` → `Hock_R` → `Fetlock_R` → `Hoof_R`

### 3.2 Modulare Attachment-Sockets
Jedes Reit- oder Nutztier verfügt über standardisierte Socket-Nodes:
- `Socket_Back_Saddle`: Reitsattel, Lastkoffer, Decke (auf `Spine2_Withers` / `Spine1`)
- `Socket_Head_Bridle`: Zaumzeug, Halfter (auf `Head`)
- `Socket_Mouth_Bit`: Trense / Zügelhalterung (auf `Jaw`)
- `Socket_Flank_Pack_L` & `Socket_Flank_Pack_R`: Satteltaschen, Packkörbe

### 3.3 Universelles Avian Wing-Rig (Flugtiere / Vögel)
Für Adler und Kolkraben:
- `Root` → `Spine` → `Chest` → `Neck` → `Head` → `Beak`
- `Wing_Shoulder_L` → `Wing_Elbow_L` → `Wing_Wrist_L` → `Wing_FeatherBones_L`
- `Wing_Shoulder_R` → `Wing_Elbow_R` → `Wing_Wrist_R` → `Wing_FeatherBones_R`
- `Leg_Upper_L` → `Leg_Lower_L` → `Foot_Claw_L`
- `Leg_Upper_R` → `Leg_Lower_R` → `Foot_Claw_R`
- `Tail_Fan` (gestreckt für Steuerfedern)

---

## 4. Detaillierte Tier-Spezifikation nach Batches

### Batch 01: Nutztiere & Wüstenreittiere (Linear: H4R-202)
Priorität: `High` | Status: `In Progress`

#### 1. Kamel (`camel_mount` / `camel_desert.glb`)
- **Typ**: Dromedar (Einhöckriges Reitkamel)
- **Meshy API Prompt**:
  `A game-ready full-body 3D base mesh of a desert dromedary camel standing in a clean, neutral quadruped bind pose. Four legs planted firmly on the ground plane, long elegant curved neck extended upright, head facing forward with alert ears and gentle face. Distinct single humped back with natural fatty curve. Sandy golden-beige short coat, tufts of hair on hump crest and throat. Clean manifold geometry, symmetric T-pose topology optimized for skeletal rigging and bone deformation in Three.js. Origin centered at ground bottom, realistic Western frontier scale.`
- **Polycount**: ~14.000 Tris
- **Zielpfade**: `assets/models/animals/camel_desert.glb` & `apps/client/public/models/animals/camel_desert.glb`

#### 2. Stier (`western_bull_longhorn.glb`)
- **Typ**: Texas Longhorn Bull (Kräftiges Rind mit Hörnern)
- **Meshy API Prompt**:
  `A game-ready full-body 3D model of a massive Texas Longhorn bull in a solid quadruped neutral bind pose. Four legs squarely planted on the ground, wide muscular chest and shoulders, thick neck lowered slightly forward. Large, iconic curved long horns spanning outward with dark tips. Red-brown and white patched hide, heavy dewlap beneath throat. Manifold clean quad-dominant low-poly geometry, optimized edge loops around shoulder and stifle joints for Three.js skeletal animation. Origin at ground floor bottom.`
- **Polycount**: ~15.000 Tris
- **Zielpfade**: `assets/models/animals/western_bull_longhorn.glb` & `apps/client/public/models/animals/western_bull_longhorn.glb`

#### 3. Milchkuh (`dairy_cow.glb`)
- **Typ**: Holstein-Friesian Dairy Cow
- **Meshy API Prompt**:
  `A game-ready full-body 3D model of a domestic dairy cow in a relaxed neutral quadruped bind pose. Four sturdy legs standing on the ground, prominent hip bones and ribcage silhouette, gentle cow head with small blunt horns, pink snout and large dark eyes. Realistic swollen udder with four teats between hind legs. Classic high-contrast black and white Holstein spotted coat pattern. Clean manifold topology, smooth edge flow for Three.js rigging, origin at bottom.`
- **Polycount**: ~13.000 Tris
- **Zielpfade**: `assets/models/animals/dairy_cow.glb` & `apps/client/public/models/animals/dairy_cow.glb`

#### 4. Schwein (`farm_pig.glb`)
- **Typ**: Western Farm Pig / Yorkshire Boar
- **Meshy API Prompt**:
  `A game-ready full-body 3D model of a stout farm pig in a neutral quadruped stance. Four short, sturdy cloven-hoofed legs standing flat, round barrel-shaped torso, prominent snout with round nostrils, floppy triangular ears, and a cute curled corkscrew tail. Pale pink skin with realistic subtle mud spatters and sparse pale bristles. Clean manifold geometry, optimized low-poly wireframe for browser rendering in Three.js, origin at ground floor bottom.`
- **Polycount**: ~11.000 Tris
- **Zielpfade**: `assets/models/animals/farm_pig.glb` & `apps/client/public/models/animals/farm_pig.glb`

---

### Batch 02: Großwild & Exoten (Linear: H4R-203)
Priorität: `High` | Status: `Backlog`

#### 5. Lama (`pack_llama.glb`)
- **Typ**: Anden-Lastlama (Western Pack Llama)
- **Meshy API Prompt**:
  `A game-ready full-body 3D model of an Andean pack llama in a neutral quadruped bind pose. Slender legs standing straight, long graceful upright neck, expressive face with long banana-shaped ears and dark muzzle. Shaggy, thick textured wool fleece in warm cream and rusty brown patches. Manifold low-poly geometry with clean edge loops for quad rigging, origin at ground bottom.`
- **Polycount**: ~13.000 Tris
- **Zielpfade**: `assets/models/animals/pack_llama.glb` & `apps/client/public/models/animals/pack_llama.glb`

#### 6. Elch (`bull_moose_elk.glb`)
- **Typ**: North American Bull Moose / Wapiti Elk
- **Meshy API Prompt**:
  `A majestic full-body 3D model of a giant North American Bull Moose in a neutral quadruped bind pose. Massive shoulder hump, long sturdy legs, heavy dark brown shaggy fur coat, distinct bell flap of skin hanging from throat. Enormous, wide palmate antler rack with multiple sharp tines extending horizontally and upward. Game-ready clean topology for Three.js, origin at ground bottom.`
- **Polycount**: ~16.000 Tris
- **Zielpfade**: `assets/models/animals/bull_moose_elk.glb` & `apps/client/public/models/animals/bull_moose_elk.glb`

#### 7. Elefant (`circus_elephant.glb`)
- **Typ**: Wanderzirkus / Exotischer Elefant
- **Meshy API Prompt**:
  `A game-ready full-body 3D model of a grand circus elephant standing in neutral quadruped stance. Four pillar-like heavy legs with flat round feet on the ground plane, broad wrinkled head, large flapped ears, two curved ivory tusks, and a long flexible trunk hanging naturally with tip curled slightly upward. Thick deeply-creased grey hide with realistic dry skin texturing. Clean manifold mesh, optimized polygon count for Three.js, origin at bottom.`
- **Polycount**: ~16.000 Tris
- **Zielpfade**: `assets/models/animals/circus_elephant.glb` & `apps/client/public/models/animals/circus_elephant.glb`

#### 8. Nilpferd (`river_hippo.glb`)
- **Typ**: Fluss-Flusspferd (River Hippopotamus)
- **Meshy API Prompt**:
  `A game-ready full-body 3D model of an African river hippopotamus in a neutral quadruped stance. Broad barrel-shaped heavy body supported on four short thick legs. Massive wide snout, small elevated nostrils, eyes and ears positioned high on head. Smooth, thick slate-grey and pinkish-toned rubbery hide with subtle wet sheen. Clean manifold topology, origin at ground floor bottom.`
- **Polycount**: ~14.000 Tris
- **Zielpfade**: `assets/models/animals/river_hippo.glb` & `apps/client/public/models/animals/river_hippo.glb`

---

### Batch 03: Vögel & Luftfauna (Linear: H4R-204)
Priorität: `High` | Status: `Done`

#### 9. Adler (`bald_eagle.glb`)
- **Typ**: American Bald Eagle (Weißkopfseeadler)
- **Meshy API Prompt**:
  `A game-ready full-body 3D model of a majestic American Bald Eagle in a neutral flight glideslope T-pose. Broad wings fully outstretched horizontally with visible layered primary flight feathers. Sharp hooked golden yellow beak, intense piercing yellow eyes, pure white feathered head and fan tail, rich dark chocolate brown body plumage. Powerful yellow talons held back neutrally. Clean manifold geometry, optimized for wing bone rigging and flap animations in Three.js, origin at bottom.`
- **Polycount**: ~10.000 Tris
- **Zielpfade**: `assets/models/animals/bald_eagle.glb` & `apps/client/public/models/animals/bald_eagle.glb`

#### 10. Kolkrabe (`common_raven.glb`)
- **Typ**: Common Raven (Frontier Kolkrabe / Aasvogel)
- **Meshy API Prompt**:
  `A game-ready full-body 3D model of an ominous Wild West common raven in a horizontal glide T-pose with wings spread open. Heavy stout black beak, throat hackles, glossy iridescent jet-black plumage with subtle blue-violet sheen. Wedge-shaped tail feathers extended, black claws poised. Clean manifold low-poly mesh, smooth edge loops for avian wing rigging in Three.js, origin at bottom.`
- **Polycount**: ~9.000 Tris
- **Zielpfade**: `assets/models/animals/common_raven.glb` & `apps/client/public/models/animals/common_raven.glb`

---

## 5. Visual Proof & Linear Attachment Protokoll

Nach Fertigstellung jedes 3D-Assets:
1. **Thumbnail-Generierung / Download:**
   - Extraktion des von Meshy gelieferten Preview-Renderings (`thumbnail_url`) oder Headless-Snapshot via Three.js Script.
   - Bildformat: 512×512 PNG, scharfe Ausleuchtung auf neutralem Hintergrund.
2. **Linear Attachment Upload:**
   - Schritt A: `prepare_attachment_upload` auf das jeweilige Linear-Issue (`issue: "H4R-202"`, etc.).
   - Schritt B: Binärer Upload via `scripts/upload_helper.py <filepath> <uploadUrl> <headersJson>`.
   - Schritt C: `create_attachment_from_upload` zur finalen Verknüpfung im Issue.
3. **Build Gate:**
   - Vor jedem Push: `npx pnpm -r build` (Exit Code 0).
