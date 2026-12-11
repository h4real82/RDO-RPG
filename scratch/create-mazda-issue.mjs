import * as fs from 'node:fs';

const key = fs.readFileSync('.linear_key', 'utf8').trim();
const teamId = 'f9659a6c-df94-4fae-adc3-c204a68545e8';
const projectId = 'ee455f7e-d0ae-4fb7-861d-f2579cf6a372';
const milestoneId = '3f193a35-78da-4663-8868-a3b838998d6e'; // S6 – Personalisierung, Geheimnisse & individuelle Innenräume

const issueInput = {
  teamId,
  projectId,
  projectMilestoneId: milestoneId,
  title: 'Special Easter Egg: Verranzter roter Mazda 323 in Scheune (Drug Store), Garagentor, First-Person-Fahrt, Autoradio & Eskort-Aktionen',
  description: `### 🚗 Special Easter Egg: Scheunenfund Mazda 323 (Drug Store Hinterhof)

#### 1. Übersicht & Zielsetzung
In der kleinen Scheune im Hinterhof des Drug Stores / Doctor-Gebäudes (\`doctor-yard-map-shed\`, Koord: \`x: -297.48, z: -821.73\`) wird ein anachronistisches Western-Easter-Egg versteckt: Ein alter, abgewrackter **Mazda 323** mit verblichenem, mattem roten Lack, Roststellen und Beulen. Das Fahrzeug kann gefahren werden, besitzt ein funktionsfähiges Autoradio, unterstützt bis zu 5 Spieler (Fahrer, Beifahrer, 3 Rückbank-Passagiere) und bietet humorvolle Western-Rollenspiel-Spezialaktionen.

---

#### 2. Spezifikation & Feature-Umfang

##### A. 3D-Asset: Mazda 323 (Tripo 3D mit detailliertem Interieur)
- **Modell-Typ**: Mazda 323 Fließheck (80er/90er Vintage), verblichener matter roter Lack (\`faded matte red\`), Rostflecken, Beulen, zerkratzter Chrom, staubige Scheiben.
- **Detaillierte Innenansicht (Cockpit)**:
  - Armaturenbrett mit Rundinstrumenten (Tacho, Drehzahlmesser).
  - Zweispeichen-Lenkrad, Handschuhfach und Schaltknüppel.
  - Kassetten-Autoradio in der Mittelkonsole.
  - Vordersitze (Fahrer + Beifahrer) und dreisitzige Rückbank.
  - Optimierung via \`scripts/prepare-tripo-runtime.mjs\` (< 80k Tris, Meshopt-Kompression, Sharp-Texture-Resizing).

##### B. Scheune (\`doctor-yard-map-shed\`) & Garagentor-Mechanik
- **Blickdichte Wände (Keine Transparenz)**:
  - Für dieses Gebäude wird die automatische Kamera-Transparenz (\`OcclusionController\`) gezielt deaktiviert (\`opaqueCover: true\`), sodass das Innere von außen vollständig verborgen bleibt.
- **Interaktives Scheunentor / Garagentor**:
  - Vor dem Tor: Interaktions-Prompt \`[E] Garagentor öffnen\`.
  - Bei Aktivierung: Hölzernes zweiflügeliges Garagentor schwingt mit knarrendem Sound auf.
  - Erst nach Öffnung wird das Auto sichtbar und begehbar.
- **Einstiegs-Interaktionen**:
  - An der Fahrertür: \`[F] Fahren\`.
  - An der Beifahrertür / Rücktüren: \`[F] Einsteigen\`.

##### C. Fahrphysik, Rennwagen-Sound & First-Person-Perspektive
- **Kamera-Perspektive**:
  - Beim Einsteigen in das Fahrzeug wechselt die Kamera sofort in die **First-Person Cockpit View** (Blick durch die Windschutzscheibe auf Straße/Motorhaube, sichtbares Lenkrad).
  - Freier Rundumblick für Beifahrer und Rückbank-Insassen.
- **Fahrzeugsteuerung & Rennwagen-Sound**:
  - WASD / Pfeiltasten-Steuerung für den Fahrer (Gas, Bremse, Lenkung, Handbremse).
  - **Soundkulisse**: Hochtouriger, röhrender Rallye-/Rennwagen-Sound mit Sportauspuff-Fehlzündungen beim Schalten und Beschleunigen.

##### D. Besetzung, Autoradio & Funkenflug bei Überladung
- **Sitzplätze (bis zu 5 Spieler)**:
  1. **Fahrer**: Steuert das Fahrzeug.
  2. **Beifahrer**: Hat Zugriff auf das Kassetten-Autoradio (Sendersuchlauf / Musikwechsel analog zum Saloon-Musikplayer via \`MusicPlayer\`).
  3. **Rücksitzbank (3 Plätze)**: Drei weitere Spieler können hinten Platz nehmen.
- **Überladungs-Effekt (Radkasten-Funken)**:
  - Sobald alle 3 Rückbank-Plätze belegt sind (volle 5-Mann-Besetzung), senkt sich das Heck deutlich ab.
  - Partikel-Emitter an beiden hinteren Radkästen erzeugen bei Vorwärtsfahrt dynamischen **Funkenflug** (schleifende Karosserie auf den Reifen).

##### E. Spezial-Aktionen bei Alleinfahrt (Eskort-Service)
Wenn der Spieler **alleine** im Mazda unterwegs ist und an bestimmten Orten stoppt:

1. **Saints Hotel (\`hotel\`)**:
   - Parken direkt vor dem Hoteleingang blendet die Aktion \`[F] Eskort Service anfordern\` ein.
   - **Ablauf**:
     1. Das Auto hupt zweimal lautstark (\`Beep! Beep!\`).
     2. Die Hotel-Dame aus der Lobby (\`hotel-lobby-woman\`) verlässt das Hotel, läuft zum Auto und steigt auf den Beifahrersitz ein.
     3. Start der diskreten verpixelten Vintage-Zensuranimation (\`ScreenEffects.applyCensorshipPixelEffect\`).
     4. Nach Abschluss steigt die Dame wieder aus und geht zurück in die Hotel-Lobby.
     5. Spieler erhält Ausdauer-/Vitalitäts-Boost.

2. **Sheriff Office (\`val-03-jail-ext\`)**:
   - Parken direkt vor dem Sheriff-Büro blendet die Aktion \`[F] Doppel Eskort Service anfordern\` ein.
   - **Ablauf**:
     1. Das Auto hupt dreimal lautstark.
     2. Beide inhaftierten Frauen (Ruby Mae & Belle Starling) kommen aus ihren Zellen heraus, verlassen das Revier und steigen ein (Beifahrersitz und Rücksitz).
     3. Start der verpixelten Mosaik-Zensuranimation.
     4. Nach Abschluss steigen beide Frauen aus und kehren in ihre jeweiligen Haftzellen zurück.
     5. Sheriff Curtis Malloy reagiert mit überraschten Dialog-Meldungen.

---

#### 3. Technische Meilensteine & Deliverables
- [ ] **Tripo 3D-Asset**: Prompt-Entwicklung, Generierung und Optimierung des \`mazda_323_faded_red.glb\` mit vollständigem Innenraum.
- [ ] **Audio-Assets**: Röhrender Rennmotor (Loop, Beschleunigung, Fehlzündung, Leerlauf) und Hupe (\`car-horn.mp3\`).
- [ ] **Fahrzeug-Controller (\`MazdaVehicleController.ts\`)**:
  - First-Person-Cockpit-Kameramodus (\`CockpitCamera\`).
  - Passagier-Verwaltung (5 Sitze, Beifahrer-Radio, Heck-Einfederung).
  - Partikel-System für Radkasten-Funken (\`SparkEmitter.ts\`).
- [ ] **Scheunen- & Garagentor-Logik (\`doctor-yard-map-shed\`)**:
  - Kollisionsfreies Tor mit Öffnungsanimation.
  - Ausschluss von der Raumwand-Transparenz in \`OcclusionController.ts\`.
- [ ] **Spezialaktions-Trigger (\`VehicleEscortService.ts\`)**:
  - Proximity-Trigger an Hotel und Sheriff Office.
  - NPC-Wegfindung/Roaming zum Auto und Rückweg.
  - Kopplung an \`ScreenEffects.applyCensorshipPixelEffect\`.
- [ ] **Vitest Unit- & E2E-Tests** sowie Build-Gate-Verifikation.`
};

async function run() {
  const query = 'mutation CreateIssue($input: IssueCreateInput!) { issueCreate(input: $input) { success issue { id identifier title url } } }';
  const res = await fetch('https://api.linear.app/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': key },
    body: JSON.stringify({ query, variables: { input: issueInput } })
  });
  const data = await res.json();
  if (data.errors) {
    console.error(JSON.stringify(data.errors));
  } else {
    console.log('Created issue:', data.data?.issueCreate?.issue?.identifier, data.data?.issueCreate?.issue?.title, data.data?.issueCreate?.issue?.url);
  }
}

run().catch(console.error);

