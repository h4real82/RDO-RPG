# Tripo 3D Western Asset-Generierungskatalog (RDO-RPG)

Dieser Katalog enthält präzise, PBR-optimierte Spezifikationen, Prompts und den vollständigen Umsetzungsstatus für die 3D-Generierung mit **Tripo Studio** (`https://studio.tripo3d.ai`) und der Tripo-Pipeline.

---

## 1. Übersicht & Status der Generierungs-Kampagne (Stand: 01.11.2026)

Alle geplanten Western-Archetypen, Reittiere, Tiere, Verbrauchsgegenstände, Waffen, Fahrzeuge und Saloon-Wandbilder wurden erfolgreich im Tripo Web Studio als 2D-Konzept-Artworks (inklusive jeweils 3 Farb-/Stilvarianten) generiert, in 3D modelliert, als Roh-GLB exportiert und über `scripts/prepare-tripo-runtime.mjs` für WebGL optimiert.

### Runtime-Budget-Einhaltung:
- **Polycount-Budget**: < 75.000 Dreiecke pro Asset (Erreicht: ~67.000–73.000 Tris).
- **Dateigrößen-Budget**: < 5.00 MB pro Runtime-GLB (Erreicht: 2.50 MB – 4.40 MB).
- **Textur-Auflösung**: Maximal 2048x2048 PBR Albedo / Normal / Roughness via Sharp & Meshopt.
- **2D-Grafiken**: 52 Concept- & Texturgrafiken (13 Basiskonzepte × 4 Varianten) erzeugt und gesichert.

---

## 2. Inventarliste aller generierten & optimierten Assets

| Kategorie | Asset | Roh-GLB (`data/raw/tripo/`) | Runtime-GLB (`data/runtime/tripo/`) | Dreiecke | Runtime-Größe | 2D-Texturgrafiken |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Charaktere** | Gunslinger Male (Klassisch) | `characters/wild west gunslinger 3d model.glb` (12.8 MB) | `characters/wild west gunslinger 3d model.glb` | 18.751 | 1.54 MB | Bereits integriert |
| **Charaktere** | The Brawler (Kräftiger Outlaw) | `characters/brawler.glb` (12.5 MB) | `characters/brawler.glb` | 71.070 | 3.06 MB | `brawler_concept.png` (+ var1–3) |
| **Charaktere** | Scout & Trapper (Jäger) | `characters/scout_trapper.glb` (13.1 MB) | `characters/scout_trapper.glb` | 71.070 | 3.06 MB | `scout_trapper_concept.png` (+ var1–3) |
| **Charaktere** | Gunslinger Female (Pionierin) | `characters/gunslinger_female.glb` (12.2 MB) | `characters/gunslinger_female.glb` | 72.730 | 3.89 MB | `gunslinger_female_concept.png` (+ var1–3) |
| **Pferde** | Mustang Horse (Falbe/Buckskin) | `horses/mustang_horse.glb` (14.2 MB) | `horses/mustang_horse.glb` | 72.346 | 3.37 MB | Bereits integriert |
| **Pferde** | American Standardbred (Rappe) | `horses/american_standardbred.glb` (12.2 MB) | `horses/american_standardbred.glb` | 73.001 | 2.89 MB | `american_standardbred_concept.png` (+ var1–3) |
| **Pferde** | Shire Horse (Kaltblut Schimmel) | `horses/shire_horse.glb` (13.7 MB) | `horses/shire_horse.glb` | 70.512 | 3.35 MB | `shire_horse_concept.png` (+ var1–3) |
| **Tiere** | Grizzly Bear (Großer Bär) | `animals/grizzly_bear.glb` (15.0 MB) | `animals/grizzly_bear.glb` | 72.281 | 3.55 MB | Bereits integriert |
| **Tiere** | Coyote / Präriewolf | `animals/coyote.glb` (13.6 MB) | `animals/coyote.glb` | 69.764 | 3.20 MB | `coyote_concept.png` (+ var1–3) |
| **Consumables**| Snake Oil Elixir (Schlangenöl) | `consumables/snake_oil.glb` (11.9 MB) | `consumables/snake_oil.glb` | 71.211 | 2.71 MB | `snake_oil_concept.png` (+ var1–3) |
| **Consumables**| Chewing Tobacco (Kautabakdose) | `consumables/chewing_tobacco.glb` (15.6 MB) | `consumables/chewing_tobacco.glb` | 69.337 | 3.74 MB | `chewing_tobacco_concept.png` (+ var1–3) |
| **Consumables**| Whiskey Jug (Keramikkrug) | `consumables/whiskey_jug.glb` (11.7 MB) | `consumables/whiskey_jug.glb` | 69.696 | 2.50 MB | `whiskey_jug_concept.png` (+ var1–3) |
| **Waffen** | Bowie Hunting Knife (Jagdmesser) | `weapons/bowie_knife.glb` (12.2 MB) | `weapons/bowie_knife.glb` | 72.532 | 2.95 MB | `bowie_knife_concept.png` (+ var1–3) |
| **Fahrzeuge** | Concord Stagecoach (Postkutsche) | `vehicles/stagecoach.glb` (14.8 MB) | `vehicles/stagecoach.glb` | 67.863 | 4.11 MB | Bereits integriert |
| **Fahrzeuge** | 4-4-0 Steam Locomotive (Dampfzug) | `vehicles/steam_locomotive.glb` (12.8 MB) | `vehicles/steam_locomotive.glb` | 67.554 | 4.40 MB | `steam_locomotive_concept.png` (+ var1–3) |
| **Wandbilder** | Saloon Wall Picture A (Waterfall) | `artworks/wall_picture_a.glb` (13.2 MB) | `artworks/wall_picture_a.glb` | 71.127 | 3.66 MB | `wall-picture-a.png` (+ var1–3) |
| **Wandbilder** | Saloon Wall Picture B (Desert) | `artworks/wall_picture_b.glb` (12.5 MB) | `artworks/wall_picture_b.glb` | 67.966 | 3.40 MB | `wall-picture-b.png` (+ var1–3) |
| **Waffen** | Navy Revolver (.36) | `weapons/navy_revolver.glb` (12.52 MB) | `weapons/navy_revolver.glb` | 69.970 | 3.20 MB | `navy_revolver.png` |
| **Waffen** | Cattleman Revolver (.45) | `weapons/cattleman_revolver.glb` (12.52 MB) | `weapons/cattleman_revolver.glb` | 72.680 | 3.09 MB | `cattleman_revolver.png` |
| **Waffen** | Halbautomatik-Pistole (C96) | `weapons/semi_auto_pistol.glb` (13.48 MB) | `weapons/semi_auto_pistol.glb` | 72.592 | 3.46 MB | `semi_auto_pistol.png` |
| **Waffen** | Carcano Präzisionsgewehr | `weapons/carcano_rifle.glb` (13.51 MB) | `weapons/carcano_rifle.glb` | 69.958 | 3.51 MB | `carcano_rifle.png` |
| **Waffen** | Rolling Block Scharfschütze | `weapons/sniper_rifle.glb` (12.91 MB) | `weapons/sniper_rifle.glb` | 69.976 | 3.34 MB | `sniper_rifle.png` |
| **Waffen** | Doppelflinte Coach Gun | `weapons/shotgun.glb` (13.41 MB) | `weapons/shotgun.glb` | 70.042 | 3.49 MB | `shotgun.png` |
| **Waffen** | Winchester 1873 Repetierer | `weapons/repeater_rifle.glb` (13.33 MB) | `weapons/repeater_rifle.glb` | 69.996 | 3.30 MB | `repeater_rifle.png` |
| **Waffen** | Verstärkter Jagd-Bogen | `weapons/hunting_bow.glb` (13.89 MB) | `weapons/hunting_bow.glb` | 72.938 | 3.78 MB | `hunting_bow.png` |
| **Munition** | Revolver-Munition (.45/.36) | `ammo/ammo_revolver.glb` (13.40 MB) | `ammo/ammo_revolver.glb` | 72.008 | 3.49 MB | `ammo_revolver.png` |
| **Munition** | Pistolen-Munition (7.63mm) | `ammo/ammo_pistol.glb` (15.10 MB) | `ammo/ammo_pistol.glb` | 70.570 | 3.94 MB | `ammo_pistol.png` |
| **Munition** | Repetierer-Munition (.44-40) | `ammo/ammo_repeater.glb` (13.71 MB) | `ammo/ammo_repeater.glb` | 72.644 | 3.52 MB | `ammo_repeater.png` |
| **Munition** | Scharfschützen-Munition (.45-70) | `ammo/ammo_sniper.glb` (12.92 MB) | `ammo/ammo_sniper.glb` | 71.119 | 3.47 MB | `ammo_sniper.png` |
| **Munition** | Schrotpatronen (12-Gauge) | `ammo/ammo_shotgun.glb` (12.86 MB) | `ammo/ammo_shotgun.glb` | 69.034 | 3.54 MB | `ammo_shotgun.png` |
| **Munition** | Jagdpfeile & Köcher | `ammo/ammo_arrows.glb` (13.58 MB) | `ammo/ammo_arrows.glb` | 73.512 | 3.61 MB | `ammo_arrows.png` |
| **Saloon Bar**| Jack Daniel’s Old No. 7 Flasche | `drinks/bottle_jack_daniels.glb` (12.95 MB) | `drinks/bottle_jack_daniels.glb` | 72.086 | 2.71 MB | `bottle_jack_daniels.png` |
| **Saloon Bar**| Jim Beam Bourbon Flasche | `drinks/bottle_jim_beam.glb` (13.62 MB) | `drinks/bottle_jim_beam.glb` | 71.074 | 2.89 MB | `bottle_jim_beam.png` |
| **Saloon Bar**| Lübzer Pils Bierflasche | `drinks/bottle_luebzer.glb` (13.78 MB) | `drinks/bottle_luebzer.glb` | 73.508 | 2.96 MB | `bottle_luebzer.png` |
| **Saloon Bar**| Wiküler Pils Bierflasche | `drinks/bottle_wikueler.glb` (12.84 MB) | `drinks/bottle_wikueler.glb` | 71.934 | 2.63 MB | `bottle_wikueler.png` |
| **Saloon Bar**| Heineken Export Bierflasche | `drinks/bottle_heineken.glb` (13.65 MB) | `drinks/bottle_heineken.glb` | 69.882 | 2.97 MB | `bottle_heineken.png` |
| **Saloon Bar**| Paulaner Hefe-Weissbier Flasche | `drinks/bottle_paulaner.glb` (13.31 MB) | `drinks/bottle_paulaner.glb` | 71.938 | 2.87 MB | `bottle_paulaner.png` |
| **Saloon Bar**| Jägermeister Kräuterlikör Flasche | `drinks/bottle_jaegermeister.glb` (13.68 MB) | `drinks/bottle_jaegermeister.glb` | 72.990 | 3.03 MB | `bottle_jaegermeister.png` |
| **Saloon Bar**| Williams Birnenbrand Flasche | `drinks/bottle_schnaps.glb` (12.58 MB) | `drinks/bottle_schnaps.glb` | 68.846 | 2.79 MB | `bottle_schnaps.png` |
| **Saloon Bar**| Oaxacan Mezcal mit Wurm Flasche | `drinks/bottle_mezcal.glb` (14.28 MB) | `drinks/bottle_mezcal.glb` | 72.138 | 3.41 MB | `bottle_mezcal.png` |
| **Saloon Bar**| Absinthe La Fée Verte Flasche | `drinks/bottle_absinth.glb` (13.29 MB) | `drinks/bottle_absinth.glb` | 72.642 | 2.97 MB | `bottle_absinth.png` |
| **Saloon Bar**| Bleichmittel 5L Gefahrgut-Kanister | `drinks/canister_bleach.glb` (15.53 MB) | `drinks/canister_bleach.glb` | 72.702 | 3.73 MB | `canister_bleach.png` |
| **Saloon Bar**| Schwerer Whiskey-Tumbler mit Eis | `drinks/glass_whiskey_tumbler.glb` (13.04 MB) | `drinks/glass_whiskey_tumbler.glb` | 71.884 | 2.83 MB | `glass_whiskey_tumbler.png` |
| **Saloon Bar**| Klassisches Kurzes Schnapsglas | `drinks/glass_shot_kurze.glb` (11.77 MB) | `drinks/glass_shot_kurze.glb` | 69.274 | 2.48 MB | `glass_shot_kurze.png` |
| **Saloon Bar**| Flammender Absinth-Kelch | `drinks/glass_absinth_flame.glb` (13.06 MB) | `drinks/glass_absinth_flame.glb` | 69.438 | 2.88 MB | `glass_absinth_flame.png` |
| **Saloon Bar**| Barkeeper Schutzausrüstung | `drinks/bartender_safety_gear.glb` (12.87 MB) | `drinks/bartender_safety_gear.glb` | 70.391 | 2.87 MB | `bartender_safety_gear.png` |

---

## 3. Detail-Spezifikationen & Prompts

### 3.1 Cowboy-Archetypen (Charakter-Editor & NPCs)
Zielordner: `data/raw/tripo/characters/` & `data/runtime/tripo/characters/`

- **Der klassische Gunslinger (Revolverheld)**
  - *Prompt*: `Full body 1899 wild west gunslinger cowboy standing in neutral T-pose, wearing a long weathered brown leather duster coat, faded denim trousers, dark brown leather boots with brass spurs, a charcoal vest over a rolled-up cream work shirt, double gun leather belt with dual revolver holsters, bandolier across chest, wearing a dusty dark brown felt wide-brimmed cowboy hat, highly detailed realistic PBR textures, clean topology game asset`
  - *Verwendung*: Standard-Cowboy im Charakter-Editor (`cowboy-01` Upgrade), Stadt-Patrouille.
  - *Status*: **DONE** (`wild west gunslinger 3d model.glb`, 1.54 MB, 18.751 Tris).

- **Der Brawler (Schwerer Gesetzloser)**
  - *Prompt*: `Full body burly muscular western outlaw brawler in neutral standing pose, heavy broad-shouldered build, thick rugged beard, wearing a sheepskin shearling collar vest over a red flannel work shirt with rolled-up sleeves, sturdy dark work trousers with suspenders, heavy muddy leather boots, single heavy gun belt with front holster, leather gloves, bare-headed with slicked-back hair, realistic 1890s western aesthetic, game ready PBR model`
  - *Verwendung*: Kräftige Körperform im Charakter-Editor (`cowboy-02`), Saloon-Gäste, Kopfgeldziele.
  - *Status*: **DONE** (`brawler.glb`, 3.06 MB, 71.070 Tris).

- **Der Scout & Trapper (Schlanker Jäger)**
  - *Prompt*: `Full body lean wild west frontier scout and trapper in neutral standing pose, athletic slender build, wearing a buckskin fringed leather jacket, fur-trimmed raccoon or coonskin cap, canvas trousers reinforced with leather chaps, lace-up trail boots, crossbody leather satchel and hunting knife sheath on hip, weathered sun-tanned skin, authentic 1899 frontier style, detailed PBR textures`
  - *Verwendung*: Schlanke Körperform im Charakter-Editor (`cowboy-03`), Pelzhändler, Wald-NPCs.
  - *Status*: **DONE** (`scout_trapper.glb`, 3.06 MB, 71.070 Tris).

- **Die Revolverheldin (Pionierin & Outlaw)**
  - *Prompt*: `Full body 1899 wild west female gunslinger outlaw standing in neutral pose, wearing a tailored dark burgundy riding coat over a fitted leather vest and high-collar white linen shirt, dark charcoal split riding skirt trousers, polished tall lace-up leather boots with small spurs, gun belt slung low on hip with pearl-handle revolver holster, dark gambler hat with a feather, detailed realistic face and braided hair, PBR game asset`
  - *Verwendung*: Weibliche Option im Charakter-Editor, Gesetzlose, dynamische Hotel-/Saloon-Besucherin.
  - *Status*: **DONE** (`gunslinger_female.glb`, 3.89 MB, 72.730 Tris).

---

### 3.2 Pferde & Reitmechanik (Mounts)
Zielordner: `data/raw/tripo/horses/` & `data/runtime/tripo/horses/`

- **American Standardbred (Rappe / Schwarz)**
  - *Prompt*: `Full body athletic American Standardbred horse, sleek muscular jet black shiny coat with subtle white star marking on forehead, black mane and tail, standing in neutral four-legged pose, wearing a high-grade dark leather western saddle with silver conchos, leather stirrups, authentic bridle with bit and reins, rolled bedroll blanket behind saddle cantle, realistic horse anatomy, game ready 3D model`
  - *Verwendung*: Schnelles Sport- und Kurierpferd im Stall / Livery.
  - *Status*: **DONE** (`american_standardbred.glb`, 2.89 MB, 73.001 Tris).

- **Mustang (Buckskin / Falbe)**
  - *Prompt*: `Full body sturdy wild American Mustang horse, golden buckskin coat with black mane, tail, and black lower legs, prominent dark dorsal stripe down spine, standing in neutral pose, equipped with a rugged hand-tooled brown leather work saddle, horn saddle, leather saddlebags draped over hips, simple rawhide bridle, authentic wild frontier horse, realistic PBR materials`
  - *Verwendung*: Zähes Ausdauerpferd für Berg- und Wüstengebiete.
  - *Status*: **DONE** (`mustang_horse.glb`, 3.37 MB, 72.346 Tris).

- **Shire Horse (Schweres Kaltblut / Schimmel)**
  - *Prompt*: `Full body massive heavy Shire draft horse, powerful thick neck and muscular quarters, dappled grey coat with white feathered hair covering hooves, sturdy heavy-duty draft western saddle with wide cinch and reinforced brass fittings, large canvas and leather pack saddlebags, calm sturdy posture, highly detailed realistic horse model`
  - *Verwendung*: Starkes Lasten- und Streitross mit hoher Traglast.
  - *Status*: **DONE** (`shire_horse.glb`, 3.35 MB, 70.512 Tris).

---

### 3.3 Western-Waffen
Zielordner: `data/raw/tripo/weapons/` & `data/runtime/tripo/weapons/`

- **Bowie Hunting Knife (Jagdmesser)**
  - *Prompt*: `1890s frontier Bowie hunting knife, 9-inch clip-point forged carbon steel blade with visible grind lines and subtle notch, solid brass crossguard, stag antler bone handle with brass pins, accompanied by a tooled brown leather belt sheath with fringe, high detail PBR textures`
  - *Verwendung*: Jagd, Häuten, Nahkampf.
  - *Status*: **DONE** (`bowie_knife.glb`, 2.95 MB, 72.532 Tris).

---

### 3.4 Verbrauchsartikel & Beute (Consumables)
Zielordner: `data/raw/tripo/consumables/` & `data/runtime/tripo/consumables/`

- **Schlangenöl & Elixiere (Snake Oil Bottle)**
  - *Prompt*: `Vintage 1890s snake oil patent medicine bottle, translucent amber brown molded glass, embossed lettering on glass reading WONDER ELIXIR, aged paper label with snake graphic and ornate typography, real cork stopper in narrow neck, subtle dust and wear, PBR glass and paper`
  - *Verwendung*: Dead-Eye-Wiederherstellung, Inventar-Item.
  - *Status*: **DONE** (`snake_oil.glb`, 2.71 MB, 71.211 Tris).

- **Kautabak-Dose (Chewing Tobacco Tin)**
  - *Prompt*: `Antique 1899 circular pocket tin of chewing tobacco, worn tinplate metal with embossed red and gold lithograph cover featuring a bull and western lettering, visible scuffs, dented edges and metal patina, realistic vintage container`
  - *Verwendung*: Ausdauer-Kerneffekte, Saloon-Loot.
  - *Status*: **DONE** (`chewing_tobacco.glb`, 3.74 MB, 69.337 Tris).

- **Western-Whiskeyflasche (Saloon Jug & Bottle)**
  - *Prompt*: `Authentic 1890s two-tone stoneware ceramic whiskey jug with small loop handle, brown glazed top and beige clay bottom, printed black stamp reading OLD VALENTINE RYE, sealed with cork and red sealing wax drip, realistic pottery texture`
  - *Verwendung*: Saloon-Requisit, Trinken, Bar-Kauf.
  - *Status*: **DONE** (`whiskey_jug.glb`, 2.50 MB, 69.696 Tris).

---

### 3.5 Lebendige Tierwelt (Wildlife & Fauna)
Zielordner: `data/raw/tripo/animals/` & `data/runtime/tripo/animals/`

- **Schwarzbär / Grizzly**
  - *Prompt*: `Full body massive North American grizzly bear, heavy hump over shoulders, dense dark brown fur with silver-tipped highlights, sturdy paws with curved claws, standing on all fours, powerful wild predator, realistic animal PBR model`
  - *Verwendung*: Bergregionen / Grizzlies-Grenzgebiet.
  - *Status*: **DONE** (`grizzly_bear.glb`, 3.55 MB, 72.281 Tris).

- **Präriewolf / Kojote (Coyote)**
  - *Prompt*: `Full body wild prairie coyote standing in watchful stance, lean bushy body, mixed grey, tan, and black guard fur, bushy black-tipped tail, pointed upright ears, realistic wild canine model, game asset`
  - *Verwendung*: Nacht-Flora/Fauna, Heartlands-Umgebung.
  - *Status*: **DONE** (`coyote.glb`, 3.20 MB, 69.764 Tris).

---

### 3.6 Großobjekte & Transport (Vehicles)
Zielordner: `data/raw/tripo/vehicles/` & `data/runtime/tripo/vehicles/`

- **Concord Stagecoach (Postkutsche)**
  - *Prompt*: `1890s Concord passenger stagecoach, classic dark red wooden passenger cabin with black leather curtains, yellow wooden spoke wheels with iron rims, driver and shotgun messenger high bench seat, rear leather boot compartment, rooftop luggage railing, thoroughbrace leather suspension, detailed authentic wild west stagecoach model`
  - *Verwendung*: Interaktive Schnellreise, Haltestellen am Hotel & Bahnhof.
  - *Status*: **DONE** (`stagecoach.glb`, 4.11 MB, 67.863 Tris).

- **4-4-0 American Dampflokomotive & Tender**
  - *Prompt*: `1880s 4-4-0 American type steam locomotive with matching wood-filled coal tender, large funnel diamond smokestack, cowcatcher pilot on front bumper, oversized brass round kerosene headlight, brass bell mounted on boiler, dark painted steel boiler with gold pinstripes, enclosed wooden cab, highly detailed authentic historical train engine model`
  - *Verwendung*: Gleisanlage am Bahnhof Valentine.
  - *Status*: **DONE** (`steam_locomotive.glb`, 4.40 MB, 67.554 Tris).

---

### 3.7 Interaktive Saloon-Wandbilder (Artworks)
Zielordner: `apps/client/public/assets/artworks/smithfields-saloon/` & `data/runtime/tripo/artworks/`

- **Wall Picture A: Canyon & Waterfall Rider**
  - *2D*: `wall-picture-a.png` (+ 3 Farbvarianten)
  - *3D*: `wall_picture_a.glb` (3.66 MB, 71.127 Tris)
- **Wall Picture B: Sunset River Caravan**
  - *2D*: `wall-picture-b.png` (+ 3 Farbvarianten)
  - *3D*: `wall_picture_b.glb` (3.40 MB, 67.966 Tris)

---

### 3.8 Gunsmith Waffen-Arsenal (8 Historische Handfeuerwaffen & Jagdbögen)
Zielordner: `data/raw/tripo/weapons/` & `data/runtime/tripo/weapons/`

- **Navy Revolver (Colt 1851 Navy .36)**
  - *Prompt*: `1851 Navy percussion revolver, octagonal 7.5-inch barrel, engraved cylinder with naval battle scene, brass trigger guard and backstrap, case-hardened steel frame, smooth walnut grip, authentic wild west firearm, game ready PBR model`
  - *Verwendung*: Präziser Schnellfeuer-Perkussionsrevolver bei Arthur Gunsmith (65 Coins).
  - *Status*: **DONE** (`navy_revolver.glb`, 3.20 MB, 69.970 Tris).

- **Cattleman Revolver (Colt SAA 1873 .45)**
  - *Prompt*: `1873 Single Action Army Colt Cattleman revolver, 4.75 inch barrel, blued steel cylinder and frame with case-hardened accents, polished walnut wood grips, exposed hammer, realistic wild west handgun game asset`
  - *Verwendung*: Western-Standardrevolver im Shop (50 Coins) und am Schießstand.
  - *Status*: **DONE** (`cattleman_revolver.glb`, 3.09 MB, 72.680 Tris).

- **Halbautomatische Pistole (Mauser C96 7.63mm)**
  - *Prompt*: `Historic 1896 semi-automatic broomhandle pistol, box magazine in front of trigger, blued steel finish, grooved wooden broomhandle grip, tangent rear sight, authentic late 1890s firearm 3D model`
  - *Verwendung*: Höchste Schusskadenz im Gunsmith-Sortiment (85 Coins).
  - *Status*: **DONE** (`semi_auto_pistol.glb`, 3.46 MB, 72.592 Tris).

- **Carcano Scharfschützengewehr (Modello 1891)**
  - *Prompt*: `1891 bolt action Carcano precision sniper rifle, long blued steel barrel with vintage brass long-range telescopic scope mounted on top, polished dark walnut full stock, bolt handle, realistic wild west era rifle`
  - *Verwendung*: Repetier-Präzisionsgewehr mit Zielfernrohr (140 Coins).
  - *Status*: **DONE** (`carcano_rifle.glb`, 3.51 MB, 69.958 Tris).

- **Rolling Block Scharfschützengewehr (.45-70 High-Power)**
  - *Prompt*: `Heavy 1870s Rolling Block single shot precision hunting sniper rifle, heavy octagonal barrel, high magnification vintage brass optical scope, carved walnut stock with brass buttplate, rugged wild west game model`
  - *Verwendung*: Höchste Reichweite und Mannstoppwirkung (160 Coins).
  - *Status*: **DONE** (`sniper_rifle.glb`, 3.34 MB, 69.976 Tris).

- **Doppelläufige Schrotflinte (12-Gauge Coach Gun)**
  - *Prompt*: `1880s side by side double barrel coach shotgun, dual external hammers and double triggers, blued steel sawed-off 20-inch barrels, checkered dark walnut stock and forearm, realistic western shotgun`
  - *Verwendung*: Verheerende Nahkampf-Streuung bei Kutschen und im Saloon (95 Coins).
  - *Status*: **DONE** (`shotgun.glb`, 3.49 MB, 70.042 Tris).

- **Winchester 1873 Unterhebelrepetierer (.44-40)**
  - *Prompt*: `1873 lever action repeating rifle, octagonal barrel with full length tubular magazine, polished brass receiver, curved lever loop, dark walnut stock and forend, iconic wild west frontier rifle 3D asset`
  - *Verwendung*: Ausgewogenes Allround-Repetiergewehr mit 14-Schuss Magazin (120 Coins).
  - *Status*: **DONE** (`repeater_rifle.glb`, 3.30 MB, 69.996 Tris).

- **Verstärkter Jagd-Bogen (Hunting Bow & Quiver)**
  - *Prompt*: `Traditional western frontier recurve hunting bow made of dark yew wood with leather grip wrap and waxed bowstring, elegant curved limbs, rugged authentic archery weapon for silent game hunting`
  - *Verwendung*: Lautlose Pirschjagd zur Schonung der Pelzqualität (40 Coins).
  - *Status*: **DONE** (`hunting_bow.glb`, 3.78 MB, 72.938 Tris).

---

### 3.9 Munitions- & Pfeilpackungen (Gunsmith Ammunition Depot)
Zielordner: `data/raw/tripo/ammo/` & `data/runtime/tripo/ammo/`

- **Revolver-Munition (.45 Colt / .36)**
  - *Prompt*: `Vintage 1880s cardboard ammunition box for .45 caliber revolver cartridges, weathered paper label with bold western typography reading 50 CENTRAL FIRE CARTRIDGES, brass cartridges visible inside open box lid`
  - *Status*: **DONE** (`ammo_revolver.glb`, 3.49 MB, 72.008 Tris).

- **Pistolen-Munition (7.63mm Mauser)**
  - *Prompt*: `Small vintage paper ammunition box with metal stripper clips holding 7.63mm pistol cartridges, printed vintage label, aged cardboard textures, detailed PBR props`
  - *Status*: **DONE** (`ammo_pistol.glb`, 3.94 MB, 70.570 Tris).

- **Repetierer-Munition (.44-40 WCF)**
  - *Prompt*: `Aged rectangular cardboard ammunition box labeled .44-40 Winchester Central Fire cartridges, vintage green and orange label, scattered copper and lead bullets next to box`
  - *Status*: **DONE** (`ammo_repeater.glb`, 3.52 MB, 72.644 Tris).

- **Scharfschützen-Munition (.45-70 Government High-Velocity)**
  - *Prompt*: `Heavy wooden and cardboard cartridge crate containing large brass .45-70 high velocity rifle ammunition with lead soft-point bullets, stamped markings, realistic vintage ammo box`
  - *Status*: **DONE** (`ammo_sniper.glb`, 3.47 MB, 71.119 Tris).

- **Schrotpatronen (12-Gauge Buckshot)**
  - *Prompt*: `Vintage red paper hull 12-gauge shotgun shell box, brass bases on red paper hulls, embossed vintage western hunting brand label, weathered cardboard box`
  - *Status*: **DONE** (`ammo_shotgun.glb`, 3.54 MB, 69.034 Tris).

- **Jagdpfeile & Lederköcher (Hunting Arrows & Quiver)**
  - *Prompt*: `Bundle of wild west cedar wood hunting arrows with real turkey feather fletchings, sharpened steel broadhead arrowheads, sinew binding, resting alongside a fringed tooled leather back quiver`
  - *Status*: **DONE** (`ammo_arrows.glb`, 3.61 MB, 73.512 Tris).

---

### 3.10 Saloon Getränke, Flaschen, Gläser & Bar-Requisiten (H4R-134)
Zielordner: `data/raw/tripo/drinks/` & `data/runtime/tripo/drinks/`  
UI-Thumbnails: `apps/client/public/assets/drinks/`

- **Jack Daniel’s Old No. 7 Flasche**
  - *Prompt*: `Realistic 1890s square glass whiskey bottle with authentic vintage black paper label reading Jack Daniels Old No 7 Tennessee Sour Mash Whiskey, amber liquid visible through textured glass, cork stopper, western saloon prop`
  - *Status*: **DONE** (`bottle_jack_daniels.glb`, 2.71 MB, 72.086 Tris).
- **Jim Beam Kentucky Bourbon Flasche**
  - *Prompt*: `Vintage Kentucky straight bourbon whiskey bottle with authentic aged white paper label reading Jim Beam Bourbon Whiskey, golden amber whiskey inside, embossed glass neck, wild west bar drink 3D asset`
  - *Status*: **DONE** (`bottle_jim_beam.glb`, 2.89 MB, 71.074 Tris).
- **Lübzer Pils Braunglas-Bierflasche**
  - *Prompt*: `Authentic brown glass beer bottle with embossed vintage blue and white paper label reading Luebzer Pils, metallic crimped crown cap, cold condensated glass texture, wild west saloon beer`
  - *Status*: **DONE** (`bottle_luebzer.glb`, 2.96 MB, 73.508 Tris).
- **Wiküler Pils Braunglas-Bierflasche**
  - *Prompt*: `Vintage brown glass beer bottle with authentic aged red and white heraldic label reading Wikueler Pils, red metallic crown bottle cap, realistic PBR glass material`
  - *Status*: **DONE** (`bottle_wikueler.glb`, 2.63 MB, 71.934 Tris).
- **Heineken Export Grünglas-Bierflasche**
  - *Prompt*: `Classic green glass beer bottle with authentic circular green and red star label reading Heineken Export Lager Beer, green foil neck wrap and metallic bottle cap, realistic glass reflection`
  - *Status*: **DONE** (`bottle_heineken.glb`, 2.97 MB, 69.882 Tris).
- **Paulaner Hefe-Weissbier Flasche**
  - *Prompt*: `Traditional half-liter brown glass beer bottle with ornate historical Bavarian monastic crest label reading Paulaner Hefe-Weissbier, golden foil neck seal, hazy amber beer visible inside`
  - *Status*: **DONE** (`bottle_paulaner.glb`, 2.87 MB, 71.938 Tris).
- **Jägermeister Kräuterlikör Flasche**
  - *Prompt*: `Iconic square dark green glass herbal liqueur bottle with authentic orange border label featuring stag crest with glowing cross reading Jaegermeister Herbal Liqueur, deep green glass 3D model`
  - *Status*: **DONE** (`bottle_jaegermeister.glb`, 3.03 MB, 72.990 Tris).
- **Williams Christ Birnenbrand Flasche**
  - *Prompt*: `Clear slender glass spirit bottle containing clear fruit brandy schnapps, vintage paper label with pear illustration reading Williams Christ Birnenbrand, natural cork top with sealing wax`
  - *Status*: **DONE** (`bottle_schnaps.glb`, 2.79 MB, 68.846 Tris).
- **Oaxacan Mezcal mit Wurm Flasche**
  - *Prompt*: `Rustic smoky glass Mexican mezcal bottle with weathered parchment label reading Mezcal Artesanal con Gusano, natural cork stopper, preserved agave worm sitting at bottom of bottle`
  - *Status*: **DONE** (`bottle_mezcal.glb`, 3.41 MB, 72.138 Tris).
- **Absinthe La Fée Verte Flasche**
  - *Prompt*: `Vintage ornate dark emerald green glass absinthe bottle with authentic Art Nouveau decorative label reading Absinthe Superieure La Fee Verte 68% Vol, embossed glass motifs, wax dipped cork seal`
  - *Status*: **DONE** (`bottle_absinth.glb`, 2.97 MB, 72.642 Tris).
- **Bleichmittel 5L Gefahrgut-Kanister**
  - *Prompt*: `Corroded vintage 5 liter tin jerry can chemical container with bold black skull and crossbones hazard symbol, stenciled industrial warning letters reading BLEACH - HIGHLY TOXIC CORROSIVE, dented weathered metal`
  - *Status*: **DONE** (`canister_bleach.glb`, 3.73 MB, 72.702 Tris).
- **Schwerer Whiskey-Tumbler mit Eis**
  - *Prompt*: `Heavy bottomed crystal glass whiskey tumbler on polished bar top, clear square ice cubes floating in glowing amber bourbon whiskey, realistic caustic glass refraction and water droplets`
  - *Status*: **DONE** (`glass_whiskey_tumbler.glb`, 2.83 MB, 71.884 Tris).
- **Klassisches Kurzes Schnapsglas**
  - *Prompt*: `Thick-based heavy glass shot glass filled with clear high-proof spirit, realistic glass refraction, saloon bar counter prop`
  - *Status*: **DONE** (`glass_shot_kurze.glb`, 2.48 MB, 69.274 Tris).
- **Flammender Absinth-Kelch**
  - *Prompt*: `Antique ornate glass absinthe goblet with glowing green absinthe liquid, blue and green magical flames rising from surface, perforated slotted absinthe spoon resting across rim, cinematic lighting`
  - *Status*: **DONE** (`glass_absinth_flame.glb`, 2.88 MB, 69.438 Tris).
- **Barkeeper Schutzausrüstung (Goggles & Gloves)**
  - *Prompt*: `Heavy industrial steampunk safety goggles with thick brass rims and tinted glass lenses, paired with a pair of thick black chemical resistant rubber hazard gloves resting on leather work apron`
  - *Status*: **DONE** (`bartender_safety_gear.glb`, 2.87 MB, 70.391 Tris).

---

## 4. Pipeline-Befehle

Alle Modelle können jederzeit reproduzierbar über das Projekt-Skript nachoptimiert werden:
```powershell
# Vollständiger Batch-Lauf über alle Roh-GLBs in data/raw/tripo:
node scripts/prepare-tripo-runtime.mjs

# Oder für ein einzelnes Modell:
node scripts/prepare-tripo-runtime.mjs "data/raw/tripo/characters/brawler.glb"
```
Ergebnis: Saubere, WebGL-geprüfte Modelle landen automatisiert unter `data/runtime/tripo/`.
