import fs from 'node:fs';
import path from 'node:path';

const filePath = path.resolve('docs/Obsidian/RDO-RPG/Status/Valentine-Vertical-Slice.md');
let text = fs.readFileSync(filePath, 'utf8');

const target = "   - **Build & Test-Gate**: Monorepo-Build `npx pnpm -r build` kompilierte fehlerfrei (Exit 0), alle 121 Testdateien (628 Tests) bestanden (100%).\n\n---";

const addition = `   - **Build & Test-Gate**: Monorepo-Build \`npx pnpm -r build\` kompilierte fehlerfrei (Exit 0), alle 121 Testdateien (628 Tests) bestanden (100%).
18. **Gunsmith Waffen- & Munitionskatalog (Direct Text-to-3D)** (\`H4R-130\`, \`H4R-123\`):
    - **Direct Text-to-3D Generierung**: Durch die Aktivierung des 4. Tripo-Tabs (\`div.i-tripo:pen\`) wurden 14 3D-Modelle für Waffen und Munition direkt aus optimierten Text-Prompts generiert, wodurch der 2D-Zwischenschritt entfiel.
    - **8 WebGL-Waffenmodelle**:
      - *Navy Revolver*: Colt 1851 Navy .36 (3.20 MB, 69.970 Tris).
      - *Cattleman Revolver*: Colt SAA 1873 .45 (3.09 MB, 72.680 Tris).
      - *Halbautomatische Pistole*: Mauser C96 7.63mm (3.46 MB, 72.592 Tris).
      - *Carcano Scharfschützengewehr*: Modello 1891 (3.51 MB, 69.958 Tris).
      - *Rolling Block Scharfschützengewehr*: .45-70 High-Power (3.34 MB, 69.976 Tris).
      - *Doppelläufige Schrotflinte*: 12-Gauge Coach Gun (3.49 MB, 70.042 Tris).
      - *Winchester 1873 Repetierer*: Lancaster .44-40 (3.30 MB, 69.996 Tris).
      - *Verstärkter Jagd-Bogen*: Eibenholz-Langbogen (3.78 MB, 72.938 Tris).
    - **6 Munitions- & Pfeilpackungen**:
      - *Revolver-Munition (.45/.36)*: 30 Schuss (3.49 MB, 72.008 Tris).
      - *Pistolen-Munition (7.63mm)*: 40 Schuss (3.94 MB, 70.570 Tris).
      - *Repetierer-Munition (.44-40)*: 40 Schuss (3.52 MB, 72.644 Tris).
      - *Scharfschützen-Munition (.45-70 HV)*: 20 Schuss (3.47 MB, 71.119 Tris).
      - *Schrotpatronen (12-Gauge Buckshot)*: 20 Schuss (3.54 MB, 69.034 Tris).
      - *Jagdpfeile & Köcher*: 15 Pfeile (3.61 MB, 73.512 Tris).
    - **UI-Thumbnails**: 14 transparente Render-Thumbnails extrahiert unter \`apps/client/public/assets/weapons/\` und \`apps/client/public/assets/ammo/\`.
    - **Interaktiver Gunsmith-Shop (\`TownNpcs.ts\`)**:
      - \`renderCatalog()\`: Anzeige aller 8 Waffen mit Werten (Schaden, Reichweite, Kadenz), Preis, Kauf-Transaktion via \`WalletService.reserveBet\` und Besitzprüfung (\`LocalAccountStore.hasItem\`).
      - \`renderAmmoShop()\`: Aufmunitionieren aller 6 Kaliber/Pfeile für Coins mit Vorratszähler (\`LocalAccountStore.getItemCount\`).
    - **Build & Test-Gate**: 121 Testdateien / 632 Tests (100% bestanden), \`npx pnpm -r build\` Exit 0.

---`;

if (!text.includes(target)) {
  console.error('Target not found!');
  process.exit(1);
}

text = text.replace(target, addition);
fs.writeFileSync(filePath, text, 'utf8');
console.log('Successfully updated Valentine-Vertical-Slice.md');
