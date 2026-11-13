import fs from 'node:fs';
import path from 'node:path';

const filePath = path.resolve('apps/client/src/menu.ts');
let code = fs.readFileSync(filePath, 'utf8');

const target = "    actionText: 'In die Hand nehmen'\r\n  },\r\n  {\r\n    id: 'knife',";
const addition = `    actionText: 'In die Hand nehmen'
  },
  {
    id: 'navy_revolver',
    name: 'Navy Revolver',
    type: 'weapon',
    icon: '🔫',
    qty: 1,
    desc: 'Colt 1851 Navy Perkussionsrevolver .36 mit 7.5" Achtkantlauf und gravierter Trommel.',
    actionText: 'Ausstatten'
  },
  {
    id: 'semi_auto_pistol',
    name: 'Halbautomatische Pistole',
    type: 'weapon',
    icon: '🔫',
    qty: 1,
    desc: 'Mauser C96 Selbstladepistole im Kaliber 7.63mm mit rasanter Schussfolge.',
    actionText: 'Ausstatten'
  },
  {
    id: 'carcano_rifle',
    name: 'Carcano Scharfschützengewehr',
    type: 'weapon',
    icon: '🎯',
    qty: 1,
    desc: 'Repetier-Präzisionsgewehr mit Zielfernrohr für weite Distanzen.',
    actionText: 'Ausstatten'
  },
  {
    id: 'sniper_rifle',
    name: 'Rolling Block Scharfschützengewehr',
    type: 'weapon',
    icon: '🎯',
    qty: 1,
    desc: 'Schweres Einzellader-Präzisionsgewehr im Kaliber .45-70 mit enormer Durchschlagskraft.',
    actionText: 'Ausstatten'
  },
  {
    id: 'shotgun',
    name: 'Doppelläufige Schrotflinte',
    type: 'weapon',
    icon: '💥',
    qty: 1,
    desc: '12-Gauge Coach Gun mit Doppelabzug für verheerende Wirkung im Nahbereich.',
    actionText: 'Ausstatten'
  },
  {
    id: 'hunting_bow',
    name: 'Verstärkter Jagd-Bogen',
    type: 'weapon',
    icon: '🏹',
    qty: 1,
    desc: 'Lautloser Jagdbogen aus Eibenholz zur schonenden Wildjagd ohne Geräusche.',
    actionText: 'Spannen'
  },
  {
    id: 'ammo_revolver',
    name: 'Revolver-Munition (.45/.36)',
    type: 'consumable',
    icon: '📦',
    qty: 60,
    desc: 'Schachtel mit Bleigeschossen passend für Cattleman und Navy Revolver.',
    actionText: 'In Patronengurt laden'
  },
  {
    id: 'ammo_arrows',
    name: 'Jagdpfeile & Köcher',
    type: 'consumable',
    icon: '🏹',
    qty: 30,
    desc: 'Gefiederte Pfeile mit gehärteten Spitzen für den Jagdbogen.',
    actionText: 'In Köcher stecken'
  },
  {
    id: 'knife',`.replace(/\n/g, '\r\n');

if (!code.includes(target)) {
  console.error('Target not found!');
  process.exit(1);
}

code = code.replace(target, addition);
fs.writeFileSync(filePath, code, 'utf8');
console.log('Successfully updated menu.ts with new weapons and ammunition!');

