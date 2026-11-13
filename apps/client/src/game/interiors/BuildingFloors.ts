import { CanvasTexture, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three';

/** Cache generated floor textures so we do not recreate canvases per room instance. */
const textureCache = new Map<string, CanvasTexture>();

function createSaloonCarpetTexture(): CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

  // Dark polished walnut wood background
  ctx.fillStyle = '#422416';
  ctx.fillRect(0, 0, 256, 256);

  // Planks on the borders
  ctx.strokeStyle = '#2d180e';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  // Victorian deep burgundy ornate carpet field
  ctx.fillStyle = '#6b181f';
  ctx.fillRect(16, 16, 224, 224);

  // Gold damask filigree pattern
  ctx.strokeStyle = '#9c7a3c';
  ctx.lineWidth = 1.5;
  for (let y = 32; y < 224; y += 32) {
    for (let x = 32; x < 224; x += 32) {
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 12, y);
      ctx.lineTo(x + 12, y);
      ctx.moveTo(x, y - 12);
      ctx.lineTo(x, y + 12);
      ctx.stroke();
    }
  }

  // Gold ornate border trim
  ctx.strokeStyle = '#c8a35e';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, 216, 216);
  ctx.strokeStyle = '#6b181f';
  ctx.lineWidth = 1;
  ctx.strokeRect(24, 24, 208, 208);

  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function createParquetTexture(): CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

  ctx.fillStyle = '#8f6e4a';
  ctx.fillRect(0, 0, 256, 256);

  // Herringbone parquet blocks
  const blockSize = 32;
  for (let y = 0; y < 256; y += blockSize) {
    for (let x = 0; x < 256; x += blockSize) {
      const isAlt = ((x / blockSize) + (y / blockSize)) % 2 === 0;
      ctx.fillStyle = isAlt ? '#a27e56' : '#7e5e3d';
      ctx.fillRect(x + 1, y + 1, blockSize - 2, blockSize - 2);

      // Fine wood grain within block
      ctx.strokeStyle = isAlt ? '#8b6944' : '#684a2d';
      ctx.lineWidth = 1;
      for (let g = 4; g < blockSize; g += 6) {
        ctx.beginPath();
        if (isAlt) {
          ctx.moveTo(x + g, y);
          ctx.lineTo(x + g, y + blockSize);
        } else {
          ctx.moveTo(x, y + g);
          ctx.lineTo(x + blockSize, y + g);
        }
        ctx.stroke();
      }
    }
  }

  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(4, 4);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function createCheckerTileTexture(): CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

  const tileSize = 32;
  for (let y = 0; y < 256; y += tileSize) {
    for (let x = 0; x < 256; x += tileSize) {
      const isDark = ((x / tileSize) + (y / tileSize)) % 2 === 1;
      ctx.fillStyle = isDark ? '#363d3a' : '#ddd7cc';
      ctx.fillRect(x, y, tileSize, tileSize);

      // Grout seam
      ctx.strokeStyle = '#b0a99c';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, tileSize, tileSize);
    }
  }

  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function createMarbleBankTexture(): CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

  // Cream/limestone base
  ctx.fillStyle = '#cbc3b2';
  ctx.fillRect(0, 0, 256, 256);

  // Large elegant marble square slabs with brass borders
  const slab = 64;
  for (let y = 0; y < 256; y += slab) {
    for (let x = 0; x < 256; x += slab) {
      ctx.fillStyle = ((x / slab) + (y / slab)) % 2 === 0 ? '#ded8cb' : '#bfb6a3';
      ctx.fillRect(x + 2, y + 2, slab - 4, slab - 4);

      // Subtle marble veining
      ctx.strokeStyle = 'rgba(120, 110, 95, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 5, y + slab - 8);
      ctx.bezierCurveTo(x + 20, y + 10, x + 40, y + 50, x + slab - 10, y + 8);
      ctx.stroke();

      // Brass inlay seam
      ctx.strokeStyle = '#b89855';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, slab - 2, slab - 2);
    }
  }

  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function createDarkPineTexture(): CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

  ctx.fillStyle = '#4e3a29';
  ctx.fillRect(0, 0, 256, 256);

  // Wide weathered planks
  for (let x = 0; x < 256; x += 42) {
    ctx.strokeStyle = '#2b1e14';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();

    // Wood knots and iron nail heads
    ctx.fillStyle = '#1e140d';
    for (let y = 30; y < 256; y += 75) {
      ctx.beginPath();
      ctx.arc(x + 6, y, 2.5, 0, Math.PI * 2);
      ctx.arc(x + 36, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function createStationSlateTexture(): CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

  ctx.fillStyle = '#3c4046';
  ctx.fillRect(0, 0, 256, 256);

  const tileW = 48, tileH = 32;
  let row = 0;
  for (let y = 0; y < 256; y += tileH, row++) {
    const shift = (row % 2) * (tileW / 2);
    for (let x = -tileW; x < 256 + tileW; x += tileW) {
      ctx.fillStyle = ((x + y) % 3 === 0) ? '#4a4f57' : '#33373d';
      ctx.fillRect(x + shift + 1, y + 1, tileW - 2, tileH - 2);
      ctx.strokeStyle = '#25282d';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + shift, y, tileW, tileH);
    }
  }

  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function createWarmAmberPineTexture(): CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

  ctx.fillStyle = '#9b7d5a';
  ctx.fillRect(0, 0, 256, 256);

  // Realistic warm pine planks
  for (let x = 0; x < 256; x += 36) {
    ctx.strokeStyle = '#5a432b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();

    ctx.fillStyle = '#3f2d1c';
    for (let y = 40; y < 256; y += 80) {
      ctx.beginPath();
      ctx.arc(x + 5, y, 2, 0, Math.PI * 2);
      ctx.arc(x + 31, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Provides distinct, historically grounded floor material per building key. */
export function getBuildingFloorMaterial(key: string): MeshStandardMaterial {
  const normKey = key.toLowerCase();

  if (normKey.includes('smithfield')) {
    if (!textureCache.has('saloon-carpet')) {
      const tex = createSaloonCarpetTexture();
      if (tex) textureCache.set('saloon-carpet', tex);
    }
    const map = textureCache.get('saloon-carpet') ?? null;
    const mat = new MeshStandardMaterial({ color: map ? '#ffffff' : '#6b181f', map, roughness: 0.82 });
    mat.userData.interiorRole = 'floor';
    return mat;
  }

  if (normKey.includes('hotel')) {
    if (!textureCache.has('hotel-parquet')) {
      const tex = createParquetTexture();
      if (tex) textureCache.set('hotel-parquet', tex);
    }
    const map = textureCache.get('hotel-parquet') ?? null;
    const mat = new MeshStandardMaterial({ color: map ? '#ffffff' : '#8f6e4a', map, roughness: 0.65 });
    mat.userData.interiorRole = 'floor';
    return mat;
  }

  if (normKey.includes('doctor')) {
    if (!textureCache.has('doctor-tile')) {
      const tex = createCheckerTileTexture();
      if (tex) textureCache.set('doctor-tile', tex);
    }
    const map = textureCache.get('doctor-tile') ?? null;
    const mat = new MeshStandardMaterial({ color: map ? '#ffffff' : '#ddd7cc', map, roughness: 0.45 });
    mat.userData.interiorRole = 'floor';
    return mat;
  }

  if (normKey.includes('bank')) {
    if (!textureCache.has('bank-marble')) {
      const tex = createMarbleBankTexture();
      if (tex) textureCache.set('bank-marble', tex);
    }
    const map = textureCache.get('bank-marble') ?? null;
    const mat = new MeshStandardMaterial({ color: map ? '#ffffff' : '#cbc3b2', map, roughness: 0.38, metalness: 0.05 });
    mat.userData.interiorRole = 'floor';
    return mat;
  }

  if (normKey.includes('station') || normKey.includes('freight')) {
    if (!textureCache.has('station-slate')) {
      const tex = createStationSlateTexture();
      if (tex) textureCache.set('station-slate', tex);
    }
    const map = textureCache.get('station-slate') ?? null;
    const mat = new MeshStandardMaterial({ color: map ? '#ffffff' : '#3c4046', map, roughness: 0.7 });
    mat.userData.interiorRole = 'floor';
    return mat;
  }

  if (normKey.includes('jail') || normKey.includes('sheriff')) {
    if (!textureCache.has('dark-pine')) {
      const tex = createDarkPineTexture();
      if (tex) textureCache.set('dark-pine', tex);
    }
    const map = textureCache.get('dark-pine') ?? null;
    const mat = new MeshStandardMaterial({ color: map ? '#ffffff' : '#4e3a29', map, roughness: 0.88 });
    mat.userData.interiorRole = 'floor';
    return mat;
  }

  // Default warm amber pine wood for general store, stables, church, cottages
  if (!textureCache.has('warm-amber-pine')) {
    const tex = createWarmAmberPineTexture();
    if (tex) textureCache.set('warm-amber-pine', tex);
  }
  const map = textureCache.get('warm-amber-pine') ?? null;
  const mat = new MeshStandardMaterial({ color: map ? '#ffffff' : '#9b7d5a', map, roughness: 0.8 });
  mat.userData.interiorRole = 'floor';
  return mat;
}

