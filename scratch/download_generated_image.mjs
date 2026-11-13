import fs from 'node:fs';

const url = 'https://tripo-data.rg1.data.tripo3d.com/generate-image/20261101/49ea646e-abee-4d38-926e-63c62fc41150/image_0.png?Key-Pair-Id=K1676C64NMVM2J&Policy=eyJTdGF0ZW1lbnQiOlt7IlJlc291cmNlIjoiaHR0cHM6Ly90cmlwby1kYXRhLnJnMS5kYXRhLnRyaXBvM2QuY29tL2dlbmVyYXRlLWltYWdlLzIwMjYxMTAxLzQ5ZWE2NDZlLWFiZWUtNGQzOC05MjZlLTYzYzYyZmM0MTE1MC9pbWFnZV8wLnBuZyIsIkNvbmRpdGlvbiI6eyJEYXRlTGVzc1RoYW4iOnsiQVdTOkVwb2NoVGltZSI6MTc5MzU5MTcxMH19fV19&Signature=VlDs8bxczUhSxTmPTmBCICvxbFVNAMxW7PViVZ1KKJokqeG-QhC-jnvAcs1Cb3RevkWOiRtiQOHHNqJORmel24WzPTegyhRugwC82ORdrn-CwQiO7vEmceiDBH6VEvHKnytbDy1kNM1Cs~v5ezTnNpQhtUTPlv4W6MpjYx0rll1zsDqMY8qc4T2RYhbuUSxuvNtOURk08ZN2D3KKQqGn9-d4xc~i7PcRI7jOMEjVFS-rh3Tu0KOSeOGan2iD-9BodeaDF7XHvKnkAoIemgyuxFDQxzMeMlDlAUxuPGIYV-bSO0UB2Zc7aNzcrJCHojUeo3zAg5mLmzMHIj1urfTkpA__';

async function main() {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync('scratch/mazda_weathered_generated.png', buf);
  console.log('Saved scratch/mazda_weathered_generated.png, size:', buf.length);
}

main().catch(console.error);

