/**
 * Realistic Procedural 2D Coffee Bean & Fine Ground Powder Asset Generator.
 *
 * Uses per-pixel normal-mapped heightfields, asymmetric organic bean silhouettes,
 * natural central fissure grooves with chaff filaments, matte-roast micro-pore textures,
 * and directional studio lighting — producing 14 unique photographic-feeling bean assets
 * with zero plastic gloss or repeated clones.
 */

const ROAST_TONES = [
  { r: 108, g: 62, b: 36 },  // Medium cinnamon
  { r: 92,  g: 50, b: 28 },  // Warm chestnut
  { r: 78,  g: 42, b: 24 },  // Rich cocoa
  { r: 64,  g: 33, b: 19 },  // Espresso brown
  { r: 118, g: 70, b: 42 },  // Light city roast
  { r: 54,  g: 27, b: 15 },  // Full French dark
  { r: 86,  g: 47, b: 27 }   // Caramelized medium
];

// Deterministic fast hash for per-pixel organic pore/grain noise
function hash2(x, y, seed) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x, y, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x, y, seed) {
  return (
    smoothNoise(x, y, seed) * 0.55 +
    smoothNoise(x * 2.1, y * 2.1, seed + 17) * 0.3 +
    smoothNoise(x * 4.5, y * 4.5, seed + 53) * 0.15
  );
}

/**
 * Generates 14 distinct realistic roasted coffee bean sprites (each 112x112 with baked soft shadow).
 */
export function createRealisticBeanCollection(count = 14) {
  const size = 112;
  const half = size / 2;
  const sprites = [];

  // Soft warm directional studio light (upper-left)
  const lx = -0.56;
  const ly = -0.62;
  const lz = 0.55;

  for (let v = 0; v < count; v++) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(size, size);
    const data = img.data;

    const tone = ROAST_TONES[v % ROAST_TONES.length];
    const seed = v * 31 + 7;

    // Asymmetric bean proportions per variant
    const rxBase = 24 + (v % 3) * 2.2;
    const ryBase = 33 + ((v + 1) % 4) * 2.1;
    const flatSide = (v % 2 === 0 ? 1 : -1) * (0.08 + (v % 3) * 0.03);
    const curveAmp = 2.4 + (v % 4) * 0.75;
    const curveFreq = 0.085 + (v % 3) * 0.014;
    const curvePhase = (v * 1.1) % Math.PI;
    const creaseWidth = 2.3 + (v % 3) * 0.45;

    // Precompute bean heightfield to derive surface normals
    const heightMap = new Float32Array(size * size);
    const maskMap = new Float32Array(size * size);
    const creaseMap = new Float32Array(size * size);

    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const dx = px - half;
        const dy = py - half;
        const ang = Math.atan2(dy, dx);

        // Organic irregular silhouette radius
        const asym = 1 + flatSide * Math.cos(ang) + 0.045 * Math.sin(ang * 3 + seed) + 0.025 * Math.cos(ang * 2 - seed);
        const nxNorm = dx / (rxBase * asym);
        const nyNorm = dy / (ryBase * (1 + 0.03 * Math.cos(ang * 2 + seed)));
        const r2 = nxNorm * nxNorm + nyNorm * nyNorm;

        const idx = py * size + px;
        if (r2 >= 1.04) {
          maskMap[idx] = 0;
          continue;
        }

        // Smooth edge anti-alias
        const edgeAlpha = Math.max(0, Math.min(1, (1.02 - r2) * 14));
        maskMap[idx] = edgeAlpha;

        // Convex dome height
        const dome = Math.sqrt(Math.max(0, 1.02 - r2));

        // Central crooked fissure crease
        const creaseCenterX = Math.sin(dy * curveFreq + curvePhase) * curveAmp + (dy * 0.04) * (v % 2 === 0 ? 1 : -1);
        const distToCrease = Math.abs(dx - creaseCenterX);
        const endTaper = Math.max(0, 1 - Math.pow(Math.abs(dy) / (ryBase * 0.88), 2.6));
        const groove = Math.exp(-(distToCrease * distToCrease) / (2 * creaseWidth * creaseWidth)) * endTaper;
        creaseMap[idx] = groove;

        // Micro-pore organic roast texture
        const pores = fbm(px * 0.28, py * 0.28, seed);
        const macro = fbm(px * 0.08, py * 0.08, seed + 99);

        // Slightly raised lip right next to the central groove
        const lip = Math.exp(-Math.pow(distToCrease - creaseWidth * 1.45, 2) / 6) * endTaper * 0.09;
        heightMap[idx] = dome * 18 + lip * 10 - groove * 8.5 + (pores - 0.5) * 1.6 + (macro - 0.5) * 2.2;
      }
    }

    // Shade pixels with directional light + ambient occlusion + matte roughness
    for (let py = 1; py < size - 1; py++) {
      for (let px = 1; px < size - 1; px++) {
        const idx = py * size + px;
        const alpha = maskMap[idx];
        if (alpha <= 0.005) continue;

        const hL = heightMap[idx - 1];
        const hR = heightMap[idx + 1];
        const hU = heightMap[idx - size];
        const hD = heightMap[idx + size];

        let nx = (hL - hR) * 0.34;
        let ny = (hU - hD) * 0.34;
        let nz = 1.0;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        nx /= nLen;
        ny /= nLen;
        nz /= nLen;

        // Diffuse studio light + soft wrap ambient
        const ndl = Math.max(0, nx * lx + ny * ly + nz * lz);
        const wrap = Math.max(0, (nx * lx + ny * ly + nz * lz + 0.45) / 1.45);
        const bounce = Math.max(0, ny * 0.4 + 0.3) * 0.16;

        // Crease occlusion & chaff tint inside deep fissure
        const groove = creaseMap[idx];
        const ao = Math.max(0.2, 1 - groove * 0.72) * (0.62 + 0.38 * Math.min(1, nz * 1.1));

        // Mottled roast color variation across the bean
        const mottle = fbm(px * 0.09, py * 0.09, seed + 211);
        const poreTint = 0.9 + fbm(px * 0.36, py * 0.36, seed + 307) * 0.2;

        // Very subtle dry-satin sheen (strictly matte/organic, never plastic!)
        const hx = lx;
        const hy = ly;
        const hz = lz + 1;
        const hNorm = Math.hypot(hx, hy, hz) || 1;
        const spec = Math.pow(Math.max(0, (nx * hx + ny * hy + nz * hz) / hNorm), 11) * 0.12 * (1 - groove);

        const light = (0.34 + wrap * 0.56 + ndl * 0.26 + bounce) * ao;

        let r = tone.r * poreTint * (0.86 + mottle * 0.28) * light + spec * 245;
        let g = tone.g * poreTint * (0.84 + mottle * 0.28) * light + spec * 210;
        let b = tone.b * poreTint * (0.82 + mottle * 0.26) * light + spec * 175;

        // Subtle pale papery chaff fleck tucked deep in the central groove on some beans
        if (groove > 0.72 && mottle > 0.54) {
          const chaff = (groove - 0.72) * 1.4;
          r = r * (1 - chaff * 0.45) + 178 * (chaff * 0.45);
          g = g * (1 - chaff * 0.45) + 144 * (chaff * 0.45);
          b = b * (1 - chaff * 0.45) + 106 * (chaff * 0.45);
        }

        const p = idx * 4;
        data[p] = Math.max(0, Math.min(255, r));
        data[p + 1] = Math.max(0, Math.min(255, g));
        data[p + 2] = Math.max(0, Math.min(255, b));
        data[p + 3] = Math.round(alpha * 255);
      }
    }

    ctx.putImageData(img, 0, 0);

    // Pre-render matching soft directional shadow mask (drawn with world-space offset at render time)
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = size;
    shadowCanvas.height = size;
    const sctx = shadowCanvas.getContext('2d');
    sctx.save();
    sctx.filter = 'blur(4px)';
    sctx.drawImage(canvas, 0, 0);
    sctx.globalCompositeOperation = 'source-in';
    sctx.fillStyle = 'rgba(28, 15, 7, 0.42)';
    sctx.fillRect(0, 0, size, size);
    sctx.restore();

    sprites.push({
      canvas,
      shadowCanvas,
      aspect: rxBase / ryBase,
      radiusX: rxBase,
      radiusY: ryBase
    });
  }

  return sprites;
}

/**
 * Generates a tileable fine-ground coffee powder surface canvas
 * with granular micro-texture, roasted tones, and subtle light/chaff specks.
 */
export function createCoffeePowderTile(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Seamless periodic coordinates for tiling
      const grain = hash2(x % size, y % size, 901);
      const clumping = smoothNoise((x % 128) * 0.18, (y % 128) * 0.18, 404);
      const micro = hash2((x + 1) % size, (y + 1) % size, 901);
      const bump = (grain - micro) * 18;

      let r = 68 + clumping * 30 + grain * 18 + bump;
      let g = 37 + clumping * 18 + grain * 11 + bump * 0.7;
      let b = 22 + clumping * 11 + grain * 7 + bump * 0.5;

      // Occasional lighter roasted chaff / aromatic flecks in ground coffee
      if (grain > 0.985) {
        r += 48;
        g += 36;
        b += 22;
      }

      const idx = (y * size + x) * 4;
      d[idx] = Math.max(0, Math.min(255, r));
      d[idx + 1] = Math.max(0, Math.min(255, g));
      d[idx + 2] = Math.max(0, Math.min(255, b));
      d[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function drawRealisticBean(ctx, spriteObj, x, y, scale, angle, alpha = 1) {
  const drawSize = 112 * scale;
  ctx.save();
  ctx.globalAlpha = alpha;

  // World-space bottom-right cast shadow (independent of bean rotation)
  if (spriteObj.shadowCanvas) {
    ctx.save();
    ctx.translate(x + 4.5 * scale * 2.2, y + 6.0 * scale * 2.2);
    ctx.rotate(angle);
    ctx.drawImage(spriteObj.shadowCanvas, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
    ctx.restore();
  }

  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.drawImage(spriteObj.canvas, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
  ctx.restore();
}
