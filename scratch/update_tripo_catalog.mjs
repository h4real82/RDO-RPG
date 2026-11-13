import fs from 'node:fs';
import path from 'node:path';

const filePath = path.resolve('docs/specifications/tripo-asset-generation-catalog.md');
let text = fs.readFileSync(filePath, 'utf8');

// Replace table in section 2
const tableTarget = `| **Wandbilder** | Saloon Wall Picture B (Desert) | \`artworks/wall_picture_b.glb\` (12.5 MB) | \`artworks/wall_picture_b.glb\` | 67.966 | 3.40 MB | \`wall-picture-b.png\` (+ var1–3) |`;

const tableAddition = `| **Wandbilder** | Saloon Wall Picture B (Desert) | \`artworks/wall_picture_b.glb\` (12.5 MB) | \`artworks/wall_picture_b.glb\` | 67.966 | 3.40 MB | \`wall-picture-b.png\` (+ var1–3) |
| **Waffen** | Navy Revolver (.36) | \`weapons/navy_revolver.glb\` (12.52 MB) | \`weapons/navy_revolver.glb\` | 69.970 | 3.20 MB | \`navy_revolver.png\` |
| **Waffen** | Cattleman Revolver (.45) | \`weapons/cattleman_revolver.glb\` (12.52 MB) | \`weapons/cattleman_revolver.glb\` | 72.680 | 3.09 MB | \`cattleman_revolver.png\` |
| **Waffen** | Halbautomatik-Pistole (C96) | \`weapons/semi_auto_pistol.glb\` (13.48 MB) | \`weapons/semi_auto_pistol.glb\` | 72.592 | 3.46 MB | \`semi_auto_pistol.png\` |
| **Waffen** | Carcano Präzisionsgewehr | \`weapons/carcano_rifle.glb\` (13.51 MB) | \`weapons/carcano_rifle.glb\` | 69.958 | 3.51 MB | \`carcano_rifle.png\` |
| **Waffen** | Rolling Block Scharfschütze | \`weapons/sniper_rifle.glb\` (12.91 MB) | \`weapons/sniper_rifle.glb\` | 69.976 | 3.34 MB | \`sniper_rifle.png\` |
| **Waffen** | Doppelflinte Coach Gun | \`weapons/shotgun.glb\` (13.41 MB) | \`weapons/shotgun.glb\` | 70.042 | 3.49 MB | \`shotgun.png\` |
| **Waffen** | Winchester 1873 Repetierer | \`weapons/repeater_rifle.glb\` (13.33 MB) | \`weapons/repeater_rifle.glb\` | 69.996 | 3.30 MB | \`repeater_rifle.png\` |
| **Waffen** | Verstärkter Jagd-Bogen | \`weapons/hunting_bow.glb\` (13.89 MB) | \`weapons/hunting_bow.glb\` | 72.938 | 3.78 MB | \`hunting_bow.png\` |
| **Munition** | Revolver-Munition (.45/.36) | \`ammo/ammo_revolver.glb\` (13.40 MB) | \`ammo/ammo_revolver.glb\` | 72.008 | 3.49 MB | \`ammo_revolver.png\` |
| **Munition** | Pistolen-Munition (7.63mm) | \`ammo/ammo_pistol.glb\` (15.10 MB) | \`ammo/ammo_pistol.glb\` | 70.570 | 3.94 MB | \`ammo_pistol.png\` |
| **Munition** | Repetierer-Munition (.44-40) | \`ammo/ammo_repeater.glb\` (13.71 MB) | \`ammo/ammo_repeater.glb\` | 72.644 | 3.52 MB | \`ammo_repeater.png\` |
| **Munition** | Scharfschützen-Munition (.45-70) | \`ammo/ammo_sniper.glb\` (12.92 MB) | \`ammo/ammo_sniper.glb\` | 71.119 | 3.47 MB | \`ammo_sniper.png\` |
| **Munition** | Schrotpatronen (12-Gauge) | \`ammo/ammo_shotgun.glb\` (12.86 MB) | \`ammo/ammo_shotgun.glb\` | 69.034 | 3.54 MB | \`ammo_shotgun.png\` |
| **Munition** | Jagdpfeile & Köcher | \`ammo/ammo_arrows.glb\` (13.58 MB) | \`ammo/ammo_arrows.glb\` | 73.512 | 3.61 MB | \`ammo_arrows.png\` |`;

if (!text.includes(tableTarget)) {
  console.error('Table target not found!');
  process.exit(1);
}
text = text.replace(tableTarget, tableAddition);

// Section 3 additions before section 4
const section4Target = `---

## 4. Pipeline-Befehle`;

const section3Addition = `---

### 3.8 Gunsmith Waffen-Arsenal (8 Historische Handfeuerwaffen & Jagdbögen)
Zielordner: \`data/raw/tripo/weapons/\` & \`data/runtime/tripo/weapons/\`

- **Navy Revolver (Colt 1851 Navy .36)**
  - *Prompt*: \`1851 Navy percussion revolver, octagonal 7.5-inch barrel, engraved cylinder with naval battle scene, brass trigger guard and backstrap, case-hardened steel frame, smooth walnut grip, authentic wild west firearm, game ready PBR model\`
  - *Verwendung*: Präziser Schnellfeuer-Perkussionsrevolver bei Arthur Gunsmith (65 Coins).
  - *Status*: **DONE** (\`navy_revolver.glb\`, 3.20 MB, 69.970 Tris).

- **Cattleman Revolver (Colt SAA 1873 .45)**
  - *Prompt*: \`1873 Single Action Army Colt Cattleman revolver, 4.75 inch barrel, blued steel cylinder and frame with case-hardened accents, polished walnut wood grips, exposed hammer, realistic wild west handgun game asset\`
  - *Verwendung*: Western-Standardrevolver im Shop (50 Coins) und am Schießstand.
  - *Status*: **DONE** (\`cattleman_revolver.glb\`, 3.09 MB, 72.680 Tris).

- **Halbautomatische Pistole (Mauser C96 7.63mm)**
  - *Prompt*: \`Historic 1896 semi-automatic broomhandle pistol, box magazine in front of trigger, blued steel finish, grooved wooden broomhandle grip, tangent rear sight, authentic late 1890s firearm 3D model\`
  - *Verwendung*: Höchste Schusskadenz im Gunsmith-Sortiment (85 Coins).
  - *Status*: **DONE** (\`semi_auto_pistol.glb\`, 3.46 MB, 72.592 Tris).

- **Carcano Scharfschützengewehr (Modello 1891)**
  - *Prompt*: \`1891 bolt action Carcano precision sniper rifle, long blued steel barrel with vintage brass long-range telescopic scope mounted on top, polished dark walnut full stock, bolt handle, realistic wild west era rifle\`
  - *Verwendung*: Repetier-Präzisionsgewehr mit Zielfernrohr (140 Coins).
  - *Status*: **DONE** (\`carcano_rifle.glb\`, 3.51 MB, 69.958 Tris).

- **Rolling Block Scharfschützengewehr (.45-70 High-Power)**
  - *Prompt*: \`Heavy 1870s Rolling Block single shot precision hunting sniper rifle, heavy octagonal barrel, high magnification vintage brass optical scope, carved walnut stock with brass buttplate, rugged wild west game model\`
  - *Verwendung*: Höchste Reichweite und Mannstoppwirkung (160 Coins).
  - *Status*: **DONE** (\`sniper_rifle.glb\`, 3.34 MB, 69.976 Tris).

- **Doppelläufige Schrotflinte (12-Gauge Coach Gun)**
  - *Prompt*: \`1880s side by side double barrel coach shotgun, dual external hammers and double triggers, blued steel sawed-off 20-inch barrels, checkered dark walnut stock and forearm, realistic western shotgun\`
  - *Verwendung*: Verheerende Nahkampf-Streuung bei Kutschen und im Saloon (95 Coins).
  - *Status*: **DONE** (\`shotgun.glb\`, 3.49 MB, 70.042 Tris).

- **Winchester 1873 Unterhebelrepetierer (.44-40)**
  - *Prompt*: \`1873 lever action repeating rifle, octagonal barrel with full length tubular magazine, polished brass receiver, curved lever loop, dark walnut stock and forend, iconic wild west frontier rifle 3D asset\`
  - *Verwendung*: Ausgewogenes Allround-Repetiergewehr mit 14-Schuss Magazin (120 Coins).
  - *Status*: **DONE** (\`repeater_rifle.glb\`, 3.30 MB, 69.996 Tris).

- **Verstärkter Jagd-Bogen (Hunting Bow & Quiver)**
  - *Prompt*: \`Traditional western frontier recurve hunting bow made of dark yew wood with leather grip wrap and waxed bowstring, elegant curved limbs, rugged authentic archery weapon for silent game hunting\`
  - *Verwendung*: Lautlose Pirschjagd zur Schonung der Pelzqualität (40 Coins).
  - *Status*: **DONE** (\`hunting_bow.glb\`, 3.78 MB, 72.938 Tris).

---

### 3.9 Munitions- & Pfeilpackungen (Gunsmith Ammunition Depot)
Zielordner: \`data/raw/tripo/ammo/\` & \`data/runtime/tripo/ammo/\`

- **Revolver-Munition (.45 Colt / .36)**
  - *Prompt*: \`Vintage 1880s cardboard ammunition box for .45 caliber revolver cartridges, weathered paper label with bold western typography reading 50 CENTRAL FIRE CARTRIDGES, brass cartridges visible inside open box lid\`
  - *Status*: **DONE** (\`ammo_revolver.glb\`, 3.49 MB, 72.008 Tris).

- **Pistolen-Munition (7.63mm Mauser)**
  - *Prompt*: \`Small vintage paper ammunition box with metal stripper clips holding 7.63mm pistol cartridges, printed vintage label, aged cardboard textures, detailed PBR props\`
  - *Status*: **DONE** (\`ammo_pistol.glb\`, 3.94 MB, 70.570 Tris).

- **Repetierer-Munition (.44-40 WCF)**
  - *Prompt*: \`Aged rectangular cardboard ammunition box labeled .44-40 Winchester Central Fire cartridges, vintage green and orange label, scattered copper and lead bullets next to box\`
  - *Status*: **DONE** (\`ammo_repeater.glb\`, 3.52 MB, 72.644 Tris).

- **Scharfschützen-Munition (.45-70 Government High-Velocity)**
  - *Prompt*: \`Heavy wooden and cardboard cartridge crate containing large brass .45-70 high velocity rifle ammunition with lead soft-point bullets, stamped markings, realistic vintage ammo box\`
  - *Status*: **DONE** (\`ammo_sniper.glb\`, 3.47 MB, 71.119 Tris).

- **Schrotpatronen (12-Gauge Buckshot)**
  - *Prompt*: \`Vintage red paper hull 12-gauge shotgun shell box, brass bases on red paper hulls, embossed vintage western hunting brand label, weathered cardboard box\`
  - *Status*: **DONE** (\`ammo_shotgun.glb\`, 3.54 MB, 69.034 Tris).

- **Jagdpfeile & Lederköcher (Hunting Arrows & Quiver)**
  - *Prompt*: \`Bundle of wild west cedar wood hunting arrows with real turkey feather fletchings, sharpened steel broadhead arrowheads, sinew binding, resting alongside a fringed tooled leather back quiver\`
  - *Status*: **DONE** (\`ammo_arrows.glb\`, 3.61 MB, 73.512 Tris).

---

## 4. Pipeline-Befehle`;

if (!text.includes(section4Target)) {
  console.error('Section 4 target not found!');
  process.exit(1);
}
text = text.replace(section4Target, section3Addition);
fs.writeFileSync(filePath, text, 'utf8');
console.log('Successfully updated tripo-asset-generation-catalog.md');

