import {
  CylinderGeometry, DataTexture, Group, LinearFilter, LinearMipmapLinearFilter, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, RGBAFormat, SphereGeometry, SRGBColorSpace,
} from 'three';

function makePaperTexture(): DataTexture {
  const width = 128, height = 128;
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const label = y >= 42 && y <= 83;
    const border = y === 44 || y === 81;
    const base = border ? [110, 56, 33] : label ? [221, 187, 124] : [153, 52, 37];
    for (let x = 0; x < width; x++) {
      const grain = ((x * 47 + y * 83 + x * y * 17) % 23) - 11;
      const seam = x < 3 ? -13 : 0;
      const offset = (y * width + x) * 4;
      pixels[offset] = base[0] + grain + seam;
      pixels[offset + 1] = base[1] + grain + seam;
      pixels[offset + 2] = base[2] + grain + seam;
      pixels[offset + 3] = 255;
    }
  }
  const texture = new DataTexture(pixels, width, height, RGBAFormat);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** One inventory unit, shown in its three-stick wrapper. Long axis is local X. */
export function createDynamiteModel(lit = false): Group {
  const model = new Group();
  model.name = 'dynamite-bundle';
  model.userData.provenance = 'authored-gameplay';

  const tubeGeometry = new CylinderGeometry(.035, .035, .31, 12);
  const paper = new MeshStandardMaterial({ map: makePaperTexture(), roughness: .94 });
  paper.userData.ownedColorMap = true;
  const end = new MeshStandardMaterial({ color: '#663326', roughness: 1 });
  const binding = new MeshStandardMaterial({ color: '#4a3227', roughness: .92 });
  const bandGeometry = new CylinderGeometry(.071, .071, .016, 16, 1, true);
  for (const [y, z] of [[-.026, -.037], [-.026, .037], [.036, 0]]) {
    const tube = new Mesh(tubeGeometry, [paper, end, end]);
    tube.name = 'dynamite-paper-tube';
    tube.position.set(0, y, z);
    tube.rotation.z = Math.PI / 2;
    model.add(tube);
  }
  for (const x of [-.107, .107]) {
    const band = new Mesh(bandGeometry, binding);
    band.name = 'dynamite-binding';
    band.position.set(x, -.006, 0);
    band.rotation.z = Math.PI / 2;
    band.scale.x = 1.24;
    band.scale.z = 1.14;
    model.add(band);
  }
  const fuse = new Mesh(new CylinderGeometry(.006, .006, .075, 7), binding);
  fuse.name = 'dynamite-fuse';
  fuse.rotation.z = 1.19;
  fuse.position.set(-.185, .049, 0);
  model.add(fuse);
  if (lit) {
    const ember = new Mesh(new SphereGeometry(.011, 8, 6), new MeshBasicMaterial({ color: '#ffb74d' }));
    ember.name = 'dynamite-ember';
    ember.position.set(-.219, .063, 0);
    model.add(ember);
  }
  return model;
}
