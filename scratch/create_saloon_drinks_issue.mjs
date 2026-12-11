import fs from 'node:fs';

const apiKey = process.env.LINEAR_API_KEY || (fs.existsSync('.linear_key') ? fs.readFileSync('.linear_key', 'utf8').trim() : null);
if (!apiKey) {
  console.error('LINEAR_API_KEY is required');
  process.exit(1);
}

const mutation = `
  mutation CreateIssue($input: IssueCreateInput!) {
    issueCreate(input: $input) {
      success
      issue {
        id
        identifier
        title
        url
        state { name }
      }
    }
  }
`;

const description = `### 🍺 Saloon Bars: 3D-Getränkeflaschen, Gläser, Barkeeper-Einschenkanimationen & Wettsaufen-Upgrade

#### 1. Zielsetzung & Umfang
Erhöhung der Saloon-Atmosphäre im Smithfields Saloon und der Keanes Saloon Bar durch maßgeschneiderte 3D-Flaschenmodelle mit authentischen Etiketten, typgerechten Gläsern, detaillierten Einschenk- und Trink-Animationen sowie einem Upgrade des Wettsaufen-Tresen-Duells mit physikalischer Rausch- und Fehlgriff-Simulation.

#### 2. Spezifische Getränke & Servier-Regeln
- **Wiskey (Jack Daniels, Jim Beam)**:
  - Serviert in schweren Kristall-Tumblern mit Eiswürfeln.
  - Barkeeper gießt im 45°-Winkel ein; satter bernsteinfarbener Flüssigkeitsstrahl.
  - Cowboy trinkt schluckweise aus dem Glas und setzt es mit klackendem Feedback ab.
- **Bier (Lübzer Pils, Wiküler, Heineken, Paulaner)**:
  - Serviert direkt als geöffnete Flasche (kein Glas nötig).
  - Barkeeper öffnet die Flasche mit Kapselheber ("Plop!") und schiebt sie über den Tresen.
  - Cowboy trinkt direkt aus dem Flaschenhals, Kopf in den Nacken gelegt.
- **Schnaps & Shots (Williams, Kirsch, Marille, Uralte Marille, Obstler, Jägermeister)**:
  - Serviert in dickwandigen Schnapsgläsern ("Kurze" / Stamperl).
  - Schneller Zielspritz-Guss ins Glas; Cowboy kippt den Shot in einem Zug.
- **Absinth mit viel Wehrmut (Spezial)**:
  - Smaragdgrüne Flüssigkeit in traditionellem Absinth-Kelch.
  - Barkeeper entflammt die Oberfläche mit einem Streichholz – tanzende grüne Flamme!
- **Bleichmittel aus dem Baumarkt (Gefahrgut)**:
  - Ausgeschenkt aus rostigem Industrie-Blechkanister mit Totenkopf-Gefahrenpiktogramm.
  - **Sicherheits-Inszenierung**: Barkeeper zieht vor dem Ausschenken Schutzbrille und Gummihandschuhe an, weil das Zeug hochtoxisch und ätzend ist.

#### 3. Wettsaufen Minigame Upgrade (Tresen-Duell)
- Visuelle Figuren-Präsenz am Saloon-Tresen während des Wettsaufens.
- Dynamische Rauschpegel-Mechanik (0–100%):
  - 0–24%: Nüchtern, präziser Zugriff.
  - 25–49%: Erste Schräglage, minimales Handzittern.
  - 50–74%: Torkelnder Oberkörper, Reaktionsverzögerung, Fehlgriffe (Hand greift daneben / fast umgestoßen).
  - 75–99%: Schwerfälliges Heben des Glases, hohe Hust- und Verschluck-Gefahr bei QTE-Fehlern.
  - 100%: KO-Zusammenbruch auf den Tresen.

#### 4. Technische Meilensteine
- **Tripo 3D Pipeline**: Direkte Text-to-3D-Generierung aller Flaschen, Gläser und Spezial-Props.
- **WebGL-Optimierung**: Alle Modelle < 75k Tris und < 5 MB Dateigröße.
- **UI-Thumbnails**: Transparente Icons für die Getränkekarte unter \`apps/client/public/assets/drinks/\`.
- **Interaktions-Code**: Erweiterung von \`SaloonBar.ts\`, \`Wettsaufen.ts\` und neuem \`DrinkAnimationController.ts\`.`;

async function main() {
  const variables = {
    input: {
      teamId: 'f9659a6c-df94-4fae-adc3-c204a68545e8',
      projectId: 'ee455f7e-d0ae-4fb7-861d-f2579cf6a372',
      projectMilestoneId: 'dac1a00d-f6b5-44e4-980a-2ac97e12e36a', // S7 - NPC-Rollen, Stadtleben & Dialoge
      stateId: 'ce444bf2-f3a1-4a5c-8cd7-c63d642fde63', // In Progress
      title: 'Saloon Bars: Einschenk- & Trink-Animationen, 3D-Getränkeflaschen, Gläser & Wettsaufen-Upgrade',
      description
    }
  };

  const response = await fetch('https://api.linear.app/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': apiKey
    },
    body: JSON.stringify({ query: mutation, variables })
  });

  const json = await response.json();
  if (json.errors) {
    console.error('Errors:', JSON.stringify(json.errors, null, 2));
    process.exit(1);
  }

  const issue = json.data.issueCreate.issue;
  console.log(`Created Linear Issue ${issue.identifier}: ${issue.title}`);
  console.log(`URL: ${issue.url}`);
}

main().catch(console.error);

