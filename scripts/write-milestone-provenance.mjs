import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const manifest = [
  { slug: 'worker_carpenter', title: 'Jack "The Hammer" Zimmermann (Carpenter)', file: 'data/runtime/NPC/worker_carpenter.glb' },
  { slug: 'worker_foreman', title: 'Arthur Vance (Construction Foreman)', file: 'data/runtime/NPC/worker_foreman.glb' },
  { slug: 'worker_helper', title: 'Ned Higgins (Construction Laborer)', file: 'data/runtime/NPC/worker_helper.glb' },
  { slug: 'police_deputy_01', title: 'Deputy Malloy Sr. (Veteran Deputy)', file: 'data/runtime/NPC/police_deputy_01.glb' },
  { slug: 'police_deputy_02', title: 'Deputy Young (Frontier Officer)', file: 'data/runtime/NPC/police_deputy_02.glb' },
  { slug: 'police_deputy_03', title: 'Deputy Patrol (Patrol Lawman)', file: 'data/runtime/NPC/police_deputy_03.glb' },
  { slug: 'police_deputy_04', title: 'Deputy Nightwatch (Night Patrol Lawman)', file: 'data/runtime/NPC/police_deputy_04.glb' },
  { slug: 'undertaker_silas', title: 'Silas Graves (Undertaker / Corpse Disposal)', file: 'data/runtime/NPC/undertaker_silas.glb' },
  { slug: 'vehicle_delivery_wagon_1899', title: '1899 Western Delivery Freight Wagon', file: 'data/runtime/vehicles/vehicle_delivery_wagon_1899.glb' },
  { slug: 'prop_cargo_crate_wood', title: 'Stackable Western Cargo Crate', file: 'data/runtime/interiors/props/prop_cargo_crate_wood.glb' },
  { slug: 'prop_cargo_barrel_whiskey', title: 'Oak Whiskey Delivery Barrel', file: 'data/runtime/interiors/props/prop_cargo_barrel_whiskey.glb' },
  { slug: 'prop_cargo_sack_flour', title: 'Burlap Flour & Grain Sacks', file: 'data/runtime/interiors/props/prop_cargo_sack_flour.glb' },
  { slug: 'prop_cargo_parcel_medicine', title: 'Doctor Apothecary Medicine Parcels', file: 'data/runtime/interiors/props/prop_cargo_parcel_medicine.glb' },
  { slug: 'prop_cargo_crate_contraband', title: 'Black Market Contraband Chest', file: 'data/runtime/interiors/props/prop_cargo_crate_contraband.glb' }
];

for (const item of manifest) {
  if (fs.existsSync(item.file)) {
    const bytes = fs.readFileSync(item.file);
    const hash = crypto.createHash('sha256').update(bytes).digest('hex');
    const prov = {
      title: item.title,
      author: 'Meshy.ai AI 3D Generation Pipeline (Smart Topology meshy-t2.5)',
      license: 'Proprietary Commercial Game Asset (RDO-RPG)',
      createdAt: '2026-11-22T21:25:00.000Z',
      runtimePath: item.file.replace(/\\/g, '/'),
      sha256: hash,
      qualityStatus: 'optimized-production'
    };
    const provPath = item.file.replace('.glb', '.provenance.json');
    fs.writeFileSync(provPath, JSON.stringify(prov, null, 2));
    console.log('Wrote provenance: ' + provPath);
  }
}
