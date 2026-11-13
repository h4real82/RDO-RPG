const key = process.argv[2] || process.env.LINEAR_API_KEY;
if (!key) {
  console.error('No key provided');
  process.exit(1);
}
const teamId = 'f9659a6c-df94-4fae-adc3-c204a68545e8';
const projectId = 'ee455f7e-d0ae-4fb7-861d-f2579cf6a372';

const newIssues = [
  {
    title: 'Tripo-3D-Pipeline: Detaillierter Barkeeper, NPCs, Ausrüstung und Verabschiedung von Kling AI',
    description: 'Ablösung des klobigen Box-Barkeepers durch ein detailliertes 3D-Western-Modell (Schürze, Bart, Weste, Glas-Polier-Animation) und Aufbau der Tripo-3D-CLI-Generierungspipeline für NPCs, Pferde, Waffen, Kleidung und Verbrauchsgegenstände. Vollständiger Abschied von Kling AI.'
  },
  {
    title: 'Veranda- und Dachholz-Aufhellung: Behebung des verkohlten/ausgebrannten Erscheinungsbilds',
    description: 'Korrektur der pechschwarzen, wie verbrannt wirkenden Verandaböden und Vordächer (speziell val_cs_woodporch_1_ab und verwitterte Holzschindeln) über PhotoMaterialPalette und PBR-Albedo-Multiplikation auf einen realistischen, sonnengebleichten Holzton.'
  },
  {
    title: 'Dynamischer Innenraum-Kamerazoom für großformatige, detailreiche 2.5D-Raumansichten',
    description: 'Erhöhung des Orthographic-Kamerazooms beim Betreten von Innenräumen, sodass der Raum den Bildschirm optimal ausfüllt, Möbel, Bilder und Spieltische groß dargestellt werden und Platz für reichhaltige Details entsteht.'
  },
  {
    title: 'Wandbilder-Spezifikation, Ingame-Großansicht und benutzerdefiniertes Artwork-Austauschsystem',
    description: 'Exakte Format- und Auflösungsdefinition (16:9, 4:3, 3:4, 1:1, PNG/WebP) für eigene Bilder an den Wänden aller Innenräume in Valentine, inklusive interaktivem [E]-Inspektionsmodal (Galerieansicht) und Tausch-Schnittstelle.'
  }
];

async function run() {
  for (const issue of newIssues) {
    const query = 'mutation CreateIssue($input: IssueCreateInput!) { issueCreate(input: $input) { success issue { id identifier title url } } }';
    const res = await fetch('https://api.linear.app/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': key },
      body: JSON.stringify({
        query,
        variables: {
          input: {
            teamId,
            projectId,
            title: issue.title,
            description: issue.description
          }
        }
      })
    });
    const data = await res.json();
    if (data.errors) console.error(JSON.stringify(data.errors));
    else console.log(data.data?.issueCreate?.issue?.identifier, data.data?.issueCreate?.issue?.title);
  }
}
run();
