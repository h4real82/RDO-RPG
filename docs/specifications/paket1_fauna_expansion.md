# Spezifikation & Pipeline-Plan: Avifauna, Nester & Vendor-Vengeance (Paket 1 Expansion)

## 1. Systemarchitektur & Pipeline-Übersicht (Hub-and-Spoke)

Gemäß der RDO-RPG Master-Architektur und den Projekt-Direktiven wird diese Asset-Erweiterung über das bewährte Hub-and-Spoke-System realisiert:
- **Reasoning-Instanz (Master-Agent / Hub):** Überwacht den Gesamtfortschritt, pflegt Linear-Issues im Meilenstein `M-ECO`, definiert Meshy-API-Prompts und prüft Verifikationsnachweise.
- **Actor-Instanz (Sub-Agent / Worker):** Führt isolierte Generierungs-Batches aus, ruft Meshy/Blender-Pipelines auf, validiert GLB-Dateien, generiert Visual Proofs (Thumbnails), lädt Anhänge via MCP nach Linear hoch und schließt Tasks mit `npx pnpm -r build` ab.

---

## 2. Technische Vorgaben & Engine-Standards

### 2.1 Ziel-Plattform: Three.js WebGL (Webbrowser)
- **Koordinatensystem:** Three.js Standard ($X$ = Right/East, $Y$ = Up/Elevation, $Z$ = Forward/South).
- **Origin / Pivot:** Exakt zentriert am Bodenkontaktpunkt (`origin_at: "bottom"`), Krallen/Füße exakt auf $Y = 0$.
- **Material-Standard:** `MeshStandardMaterial` (PBR Metallic-Roughness), PBR Texture-Atlas 2048×2048 (Albedo, Normal, Roughness, Ambient Occlusion).
- **Dateiformat:** Standalone Binary glTF (`.glb`), draco-kompatibel.

### 2.2 LOD & Performance-Budget
| Stufe | Dreiecke (Tris) | Einsatzbereich | Texturauflösung |
|---|---|---|---|
| **LOD0 (High / Hero)** | 8.000 – 12.000 | Nahbereich (< 15 m), Greifsequenz, Interaktion | 2048 × 2048 PBR |
| **LOD1 (Medium)** | 3.000 – 5.000 | Mittlere Distanz (15 – 45 m), Baumkronen, Dächer | 1024 × 1024 PBR |
| **LOD2 (Low / Boid)** | 800 – 1.500 | Fernbereich (> 45 m), Thermik-Flug, Schwärme | 512 × 512 PBR |

---

## 3. Avian Wing-Rig & Socket-Architektur

Alle neuen Vogel-Assets nutzen das erweiterte **Universelle Avian Wing-Rig** (`avian_wing_rig.glb`):
- `Root`
  - `Spine` → `Chest` → `Neck` → `Head` → `Beak`
    - `Socket_Beak`: Haltesocket für Futter, Nestmaterial, Beutefisch
  - `Wing_Shoulder_L` → `Wing_Elbow_L` → `Wing_Wrist_L` → `Wing_FeatherBones_L`
  - `Wing_Shoulder_R` → `Wing_Elbow_R` → `Wing_Wrist_R` → `Wing_FeatherBones_R`
  - `Leg_Upper_L` → `Leg_Lower_L` → `Foot_Claw_L`
    - `Socket_Foot_Claw_L`: Greifsocket für Beutetiere (Nager / Streuner)
  - `Leg_Upper_R` → `Leg_Lower_R` → `Foot_Claw_R`
    - `Socket_Foot_Claw_R`: Zweiter Greifsocket
  - `Tail_Fan`: Brems- und Steuerfedern für Sturzflug-Notbremse

---

## 4. Detaillierte Asset-Spezifikationen nach Batches

### Batch 04: Wasservögel & Schreitvögel (Linear: H4R-205)

#### 1. Stockente (`mallard_duck.glb`)
- **Typ**: Male Wild Mallard Duck
- **Meshy API Prompt**:
  `A game-ready full-body 3D model of a wild mallard drake duck in neutral standing bind pose. Glossy iridescent emerald green head, crisp white neck ring, rich chestnut brown chest, light grey flanks, dark tail curl. Bright yellow bill, orange webbed paddle feet flat on ground plane. Manifold low-poly geometry optimized for Three.js rigging and swimming animation, origin centered at ground bottom.`
- **Polycount**: ~4.000 Tris
- **Zielpfade**: `assets/models/animals/mallard_duck.glb` & `apps/client/public/models/animals/mallard_duck.glb`

#### 2. Graugans (`greylag_goose.glb`)
- **Typ**: Wild Frontier Greylag Goose
- **Meshy API Prompt**:
  `A game-ready 3D model of a wild greylag goose in neutral standing bind pose. Sturdy grey-brown barred plumage, lighter grey underparts, long upright neck with vertical furrowed feather texture. Heavy orange beak, pinkish-orange webbed feet flat on floor. Manifold clean edge loops for neck stretching and flapping animations in Three.js, origin at bottom.`
- **Polycount**: ~4.500 Tris
- **Zielpfade**: `assets/models/animals/greylag_goose.glb` & `apps/client/public/models/animals/greylag_goose.glb`

#### 3. Höckerschwan (`mute_swan.glb`)
- **Typ**: Elegant Mute Swan
- **Meshy API Prompt**:
  `A game-ready 3D model of a majestic mute swan in a graceful neutral bind pose. Pure radiant white plumage, long elegant S-curved neck, bright orange-red bill with distinctive black basal knob and black facial skin. Black webbed feet planted on ground plane. Smooth clean topology for browser WebGL rendering, origin at bottom center.`
- **Polycount**: ~5.000 Tris
- **Zielpfade**: `assets/models/animals/mute_swan.glb` & `apps/client/public/models/animals/mute_swan.glb`

#### 4. Weißstorch (`white_stork.glb`)
- **Typ**: European / Frontier White Stork
- **Meshy API Prompt**:
  `A game-ready 3D model of a tall white stork in upright neutral standing stance. Pure white body plumage, bold black primary flight wing feathers. Long pointed sharp straight red beak, very long slender red stilt legs standing firmly on ground. Manifold low-poly mesh, origin centered at ground bottom.`
- **Polycount**: ~5.500 Tris
- **Zielpfade**: `assets/models/animals/white_stork.glb` & `apps/client/public/models/animals/white_stork.glb`

---

### Batch 05: Steppenläufer, Kulturfolger & Höhlenfauna (Linear: H4R-205)

#### 5. Strauß (`western_ostrich.glb`)
- **Typ**: Western Frontier Running Ostrich
- **Meshy API Prompt**:
  `A game-ready full-body 3D model of a massive running ostrich standing in neutral bipedal stance. Large rounded feathered torso with dense black and white plumes, long bare pinkish-grey neck held upright, small alert head with wide brown eyes and flat bill. Two long, heavily-muscled legs ending in strong two-toed feet planted on ground. Manifold clean geometry for sprint animations in Three.js, origin at ground floor bottom.`
- **Polycount**: ~8.000 Tris
- **Zielpfade**: `assets/models/animals/western_ostrich.glb` & `apps/client/public/models/animals/western_ostrich.glb`

#### 6. Stadttaube (`city_pigeon.glb`)
- **Typ**: Feral Rock Pigeon
- **Meshy API Prompt**:
  `A game-ready low-poly 3D pigeon in neutral standing pose. Slate-grey body, iridescent green-purple neck sheen, two black bars across wing coverts, small dark bill with white cere, pink feet. Compact polycount optimized for GPU instancing and flocking boids in Three.js, origin at bottom.`
- **Polycount**: ~1.200 Tris
- **Zielpfade**: `assets/models/animals/city_pigeon.glb` & `apps/client/public/models/animals/city_pigeon.glb`

#### 7. Höhlenfledermaus (`cave_bat.glb`)
- **Typ**: Frontier Microbat / Night Bat
- **Meshy API Prompt**:
  `A game-ready 3D bat in horizontal glide bind pose. Thin translucent leathery dark brown wing membranes outstretched across elongated finger bones, furry dark brown torso, alert pointed ears, small snout with tiny fangs. Optimized low-poly mesh for night swarm simulation in WebGL, origin at center.`
- **Polycount**: ~1.800 Tris
- **Zielpfade**: `assets/models/animals/cave_bat.glb` & `apps/client/public/models/animals/cave_bat.glb`

---

### Batch 06: Greifvögel & Aasfresser (Linear: H4R-205)

#### 8. Mäusebussard (`common_buzzard.glb`)
- **Typ**: Common Buzzard (Buteo buteo)
- **Meshy API Prompt**:
  `A game-ready 3D model of a wild common buzzard raptor in horizontal flight glideslope pose. Broad rounded wings outstretched with dark trailing edges and mottled brown-white underside patterning. Wide fan-shaped barred tail, sharp curved yellow hooked beak, piercing raptor eyes, strong yellow talons held back neutrally. Manifold edge loops for dive-bomb folding and air-brake flares in Three.js, origin at bottom.`
- **Polycount**: ~6.000 Tris
- **Zielpfade**: `assets/models/animals/common_buzzard.glb` & `apps/client/public/models/animals/common_buzzard.glb`

#### 9. Truthahngeier (`turkey_vulture.glb`)
- **Typ**: Western Frontier Turkey Vulture
- **Meshy API Prompt**:
  `A game-ready 3D model of an ominous frontier turkey vulture in horizontal glide pose. Dark brownish-black plumage with silvery flight feather undersides, bare wrinkly crimson-red head and neck, hooked ivory-white beak. Broad wings held in shallow dihedral V-angle, large pale talons. Low-poly optimized for circling thermals in Three.js, origin at bottom.`
- **Polycount**: ~5.500 Tris
- **Zielpfade**: `assets/models/animals/turkey_vulture.glb` & `apps/client/public/models/animals/turkey_vulture.glb`

---

### Batch 07: Nester, Reproduktion & Death-Screen Assets (Linear: H4R-205)

#### 10. Baumnest (`nest_tree.glb`)
- **Typ**: Großes Raubvogel-/Krähennest aus Zweigen und Moos
- **Meshy API Prompt**:
  `A game-ready 3D prop of a large rustic bird nest constructed from tangled rough tree branches, twigs, dried grass and green moss lining in the deep center cup. Weathered Western frontier look, manifold geometry, origin at bottom.`
- **Polycount**: ~2.500 Tris
- **Zielpfade**: `assets/models/props/nest_tree.glb` & `apps/client/public/models/props/nest_tree.glb`

#### 11. Dachnest (`nest_roof.glb`)
- **Typ**: Storchen-/Dachnest für Kamine und Vordächer
- **Meshy API Prompt**:
  `A game-ready 3D prop of a wide circular stork nest built on a weathered wooden cartwheel or chimney platform. Heavy sticks, dried straw and reeds forming a sturdy cup. Origin at bottom.`
- **Polycount**: ~2.800 Tris
- **Zielpfade**: `assets/models/props/nest_roof.glb` & `apps/client/public/models/props/nest_roof.glb`

#### 12. Vogeleier (`avian_eggs.glb`)
- **Typ**: Set aus 3 gefleckten Eiern (Nest-Inhalt)
- **Meshy API Prompt**:
  `A game-ready 3D prop of three speckled wild bird eggs resting together. Pale greenish-blue and cream shell texture with fine brown speckles. Low-poly smooth surface, origin at bottom.`
- **Polycount**: ~800 Tris
- **Zielpfade**: `assets/models/props/avian_eggs.glb` & `apps/client/public/models/props/avian_eggs.glb`

#### 13. Küken (`chick_generic.glb`)
- **Typ**: Flauschiges Jungvogel-Küken
- **Meshy API Prompt**:
  `A cute low-poly 3D model of a fluffy downy wild chick in neutral bind pose. Round yellow-brown down-feathered body, tiny open beak, curious dark bead eyes, small orange feet. Manifold low-poly mesh for Three.js, origin at ground bottom.`
- **Polycount**: ~1.500 Tris
- **Zielpfade**: `assets/models/animals/chick_generic.glb` & `apps/client/public/models/animals/chick_generic.glb`

#### 14. Crying Cat Head & Visuals (`crying_cat_head.glb` / `crying_cat_face.png`)
- **Typ**: Expressiver, tränenüberströmter Katzenkopf für den Todesbildschirm
- **Meshy API Prompt**:
  `A stylized expressive 3D bust of an adorable stray tabby cat with large glossy wet crying eyes, tears streaming down fluffy cheeks, quivering whiskers, one paw raised in a sad goodbye wave. Western frontier aesthetic, manifold clean topology for Three.js rendering.`
- **Polycount**: ~4.000 Tris
- **Zielpfade**: `assets/models/ui/crying_cat_head.glb` & `apps/client/public/models/ui/crying_cat_head.glb`

---

## 4.1 Generierungs-Ergebnisse & Meshy Task-Evidenz

Alle Avifauna-, Nester- und UI-Assets wurden erfolgreich mit Meshy Smart-Topology (`meshy-t2.5`) generiert, validiert und heruntergeladen:

| Tier / Asset | Dateiname | Meshy Task ID | Dateigröße | Zielpfad |
|---|---|---|---|---|
| **Stockente** | `mallard_duck.glb` | `01a1dda8-f65b-76a4-8173-4171de32fe41` | ~73 KB | `apps/client/public/models/animals/mallard_duck.glb` |
| **Graugans** | `greylag_goose.glb` | `01a1dda9-1c39-77cf-980f-a26886543fae` | ~80 KB | `apps/client/public/models/animals/greylag_goose.glb` |
| **Höckerschwan** | `mute_swan.glb` | `01a1dda9-4201-7185-bb5d-c0fe0f401e12` | ~92 KB | `apps/client/public/models/animals/mute_swan.glb` |
| **Weißstorch** | `white_stork.glb` | `01a1dda9-7321-731c-bd34-d9fa0abe6ec4` | ~98 KB | `apps/client/public/models/animals/white_stork.glb` |
| **Strauß** | `western_ostrich.glb` | `01a1ddaa-cfbc-724b-b0dc-98603fc05e64` | ~138 KB | `apps/client/public/models/animals/western_ostrich.glb` |
| **Stadttaube** | `city_pigeon.glb` | `01a1ddaa-ee94-70e8-8f10-22646ae927bb` | ~23 KB | `apps/client/public/models/animals/city_pigeon.glb` |
| **Höhlenfledermaus** | `cave_bat.glb` | `01a1ddab-1799-70f1-8f15-cc6e727e2810` | ~34 KB | `apps/client/public/models/animals/cave_bat.glb` |
| **Mäusebussard** | `common_buzzard.glb` | `01a1ddab-428c-74cf-adc6-99310a384c20` | ~84 KB | `apps/client/public/models/animals/common_buzzard.glb` |
| **Truthahngeier** | `turkey_vulture.glb` | `01a1ddab-74db-7040-9fcf-2e17ead6bf55` | ~90 KB | `apps/client/public/models/animals/turkey_vulture.glb` |
| **Baumnest** | `avian_nest_tree.glb` | `01a1ddab-a868-7385-a866-2eac3eaf4f19` | ~40 KB | `apps/client/public/models/props/avian_nest_tree.glb` |
| **Crying Cat Head** | `crying_cat_head.glb` | `01a1ddab-cc4c-7005-b772-0e539b8dc855` | ~76 KB | `apps/client/public/models/animals/crying_cat_head.glb` |

---

## 5. Visual Proof & Linear Attachment Protokoll

Für jedes generierte Asset:
1. **Thumbnail-Generierung / Download:** 512×512 PNG, scharfe Ausleuchtung auf neutralem Hintergrund.
2. **Linear Attachment Upload:**
   - Schritt A: `prepare_attachment_upload` auf Issue `H4R-205`.
   - Schritt B: Binärer Upload via `scripts/upload_helper.py <filepath> <uploadUrl> <headersJson>`.
   - Schritt C: `create_attachment_from_upload` zur finalen Verknüpfung im Issue.
3. **Build Gate:**
   - Vor jedem Abschluss: `npx pnpm -r build` (Exit Code 0).
