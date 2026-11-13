import fs from 'node:fs';

const apiKey = process.env.LINEAR_API_KEY || (fs.existsSync('.linear_key') ? fs.readFileSync('.linear_key', 'utf8').trim() : null);
if (!apiKey) {
  console.error('LINEAR_API_KEY is required');
  process.exit(1);
}

async function addComment(issueId, body) {
  const query = `
    mutation($issueId: String!, $body: String!) {
      commentCreate(input: { issueId: $issueId, body: $body }) {
        success
        comment { id url }
      }
    }
  `;
  const response = await fetch('https://api.linear.app/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': apiKey
    },
    body: JSON.stringify({ query, variables: { issueId, body } })
  });
  const json = await response.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  console.log(`Comment posted to ${issueId}:`, json.data.commentCreate.comment.url);
}

const commentH4R130 = `### 🎯 Gunsmith Waffen- & Munitionserweiterung (Vertical Slice)
Alle 14 angeforderten historischen Waffen, Munitionspakete und Pfeile wurden via Direct Text-to-3D in Tripo generiert, verlustfrei exportiert, für WebGL optimiert und in das Ingame-Shop-System integriert:

1. **8 Handfeuerwaffen & Bögen**:
   - \`navy_revolver.glb\` (Colt 1851 Navy .36, 69.970 Tris, 3.20 MB)
   - \`cattleman_revolver.glb\` (Colt SAA 1873 .45, 72.680 Tris, 3.09 MB)
   - \`semi_auto_pistol.glb\` (Mauser C96 7.63mm, 72.592 Tris, 3.46 MB)
   - \`carcano_rifle.glb\` (Modello 1891 Repetier-Sniper, 69.958 Tris, 3.51 MB)
   - \`sniper_rifle.glb\` (Rolling Block .45-70 High-Power, 69.976 Tris, 3.34 MB)
   - \`shotgun.glb\` (12-Gauge Coach Gun Doppelflinte, 70.042 Tris, 3.49 MB)
   - \`repeater_rifle.glb\` (Winchester 1873 .44-40, 69.996 Tris, 3.30 MB)
   - \`hunting_bow.glb\` (Verstärkter Jagd-Bogen, 72.938 Tris, 3.78 MB)

2. **6 Munitionspakete & Pfeile**:
   - Revolver-Munition (.45/.36, 30 Schuss, 3.49 MB)
   - Pistolen-Munition (7.63mm, 40 Schuss, 3.94 MB)
   - Repetierer-Munition (.44-40, 40 Schuss, 3.52 MB)
   - Scharfschützen-Munition (.45-70 HV, 20 Schuss, 3.47 MB)
   - Schrotpatronen (12-Gauge Buckshot, 20 Schuss, 3.54 MB)
   - Jagdpfeile & Köcher (15 Pfeile, 3.61 MB)

3. **Ingame-Shop-Integration (\`TownNpcs.ts\` & \`LocalAccountStore.ts\`)**:
   - Arthur Gunsmith Dialog um interaktiven \`Waffen-Katalog\` (Stats, Preise, Besitz-Check) und \`Munitions- & Pfeillager\` (Aufmunitionieren via Coins, Vorratszähler) erweitert.
   - Alle 14 UI-Thumbnails unter \`apps/client/public/assets/weapons/\` und \`apps/client/public/assets/ammo/\`.

4. **Qualitätssicherung**:
   - 121 Testdateien / 632 Tests erfolgreich bestanden.
   - Monorepo-Build-Gate \`npx pnpm -r build\` fehlerfrei (Exit 0).
   - Dokumentiert in ADR-0007 und im Tripo-Asset-Katalog.`;

async function main() {
  await addComment('f8fb0674-b679-444b-a3ed-25981d05f395', commentH4R130);
}

main().catch(console.error);

