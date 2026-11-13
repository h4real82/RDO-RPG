import fs from 'node:fs';

const url0 = 'https://tripo-data.rg1.data.tripo3d.com/generate-image/20261101/a45c8d92-ff20-4aba-9932-98e47ca05689/image_0.png?Key-Pair-Id=K1676C64NMVM2J&Policy=eyJTdGF0ZW1lbnQiOlt7IlJlc291cmNlIjoiaHR0cHM6Ly90cmlwby1kYXRhLnJnMS5kYXRhLnRyaXBvM2QuY29tL2dlbmVyYXRlLWltYWdlLzIwMjYxMTAxL2E0NWM4ZDkyLWZmMjAtNGFiYS05OTMyLTk4ZTQ3Y2EwNTY4OS9pbWFnZV8wLnBuZyIsIkNvbmRpdGlvbiI6eyJEYXRlTGVzc1RoYW4iOnsiQVdTOkVwb2NoVGltZSI6MTc5MzUxMzIzMH19fV19&Signature=wW5l-BdBR180PCbuMgYLgFq4RyCjAoUp5KAATTq2KRMggs517jArMYt1fNgaxkF~eydVn9NLA49DwZpFgvferRcfjTt62EYyVXEkaJoMMqrGaoDbKQXNINR7AUnnlRVzn9Gtfi60deoeWG3q9FS83T~TwiolWSu1EYP4NkRuSh7k4Hc8okPBj4EvlE9JHaV4M3GzbE0q~Af38F2ScS9S2nF6-E1ceNXXqDmLle4gtYkJQWgR40aK7VlocsscF-Q9MnBQ7LLX~9xLfxIY1NFB4Jeu82E-jv7AD8Q3Ypn~35h~E-BMYgAxrWMMgltBNDbvdfV6Uv-VnEH6Jyvu5D59Ag__';
const url1 = 'https://tripo-data.rg1.data.tripo3d.com/generate-image/20261101/a45c8d92-ff20-4aba-9932-98e47ca05689/image_1.png?Key-Pair-Id=K1676C64NMVM2J&Policy=eyJTdGF0ZW1lbnQiOlt7IlJlc291cmNlIjoiaHR0cHM6Ly90cmlwby1kYXRhLnJnMS5kYXRhLnRyaXBvM2QuY29tL2dlbmVyYXRlLWltYWdlLzIwMjYxMTAxL2E0NWM4ZDkyLWZmMjAtNGFiYS05OTMyLTk4ZTQ3Y2EwNTY4OS9pbWFnZV8xLnBuZyIsIkNvbmRpdGlvbiI6eyJEYXRlTGVzc1RoYW4iOnsiQVdTOkVwb2NoVGltZSI6MTc5MzUxMzIzMH19fV19&Signature=f4nSyv8-f4Br9XUp8nvSn3ZlmL2JL9bIwQNxSNVzYzuoefplBa2g1kU0btNv53Aiy~8g0VL-oAirKXokE3Cum4EKOrVxMUg7kOJ2kDDXI6FHpGwaXU1kMQjqGNsAhd9~iFYjJukUDL5p3RL-q99k95NIILgY5fp4ToEdvdOxsOUGihgLM9bCXey-bi8R-G9xFwmQ9yi~47E1XOjhiWRpq92YWY6L-jDN67EmSwGL0J-UFfE-rhzVAFQY9JUujIKqHbCbWG6AoogDJDxHz52Qd4yxlBcGoKypjce5viYtttbcy~gnZPX2KOhpZerhMi~TRFIBeNWC4fwBlEYnvyxq0g__';

async function download(url, path) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  fs.writeFileSync(path, Buffer.from(await res.arrayBuffer()));
  console.log(`Saved ${path}`);
}

Promise.all([
  download(url0, 'scratch/mazda_weathered_0.png'),
  download(url1, 'scratch/mazda_weathered_1.png')
]).catch(console.error);

