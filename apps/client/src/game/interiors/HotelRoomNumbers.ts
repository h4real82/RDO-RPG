import { DataTexture, Group, Mesh, MeshStandardMaterial, NearestFilter, PlaneGeometry } from 'three';

const DIGITS = [
  '111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001',
  '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111',
];

export function addHotelRoomNumbers(rack: Group, front: number, depth: number): void {
  const columns = 8, rows = 4, tileWidth = 26, tileHeight = 14;
  const width = columns * tileWidth, height = rows * tileHeight;
  const pixels = new Uint8Array(width * height * 4);
  const paint = (x: number, y: number, r: number, g: number, b: number) => {
    pixels.set([r, g, b, 255], (y * width + x) * 4);
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const border = x % tileWidth < 2 || x % tileWidth >= tileWidth - 2
        || y % tileHeight === 0 || y % tileHeight === tileHeight - 1;
      if (border) paint(x, y, 175, 127, 62);
      else paint(x, y, 66, 47, 33);
    }
  }
  const map = new DataTexture(pixels, width, height);
  map.magFilter = NearestFilter;
  map.minFilter = NearestFilter;
  const material = new MeshStandardMaterial({ map, roughness: .75 });
  material.userData.ownedColorMap = true;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const digits = String(100 * (row + 1) + column + 1).split('').map(Number);
      for (let digit = 0; digit < digits.length; digit++) {
        const mask = DIGITS[digits[digit]];
        for (let y = 0; y < 5; y++) {
          for (let x = 0; x < 3; x++) {
            if (mask[y * 3 + x] !== '1') continue;
            for (let sx = 0; sx < 2; sx++) {
              for (let sy = 0; sy < 2; sy++) {
                paint(column * tileWidth + 2 + digit * 8 + x * 2 + sx,
                  row * tileHeight + 10 - y * 2 + sy, 235, 203, 139);
              }
            }
          }
        }
      }
      const plate = new PlaneGeometry(.157, .077);
      const uv = plate.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, (column + uv.getX(i)) / columns, (row + uv.getY(i)) / rows);
      }
      const number = new Mesh(plate, material);
      number.name = `hotel-room-number-${digits.join('')}`;
      number.position.set(front, 1.32 + row * .31, -depth / 2 + (column + .5) * depth / columns);
      number.rotation.y = Math.PI / 2;
      rack.add(number);
    }
  }
  map.needsUpdate = true;
}
