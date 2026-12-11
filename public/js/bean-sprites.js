/**
 * Pre-renders a rich atlas of tactile 2D coffee bean sprites with natural roast variations,
 * S-curve center creases, specular highlights, and realistic soft shadows.
 * Using offscreen canvases lets the physics & background loops render 300+ detailed beans at 60fps.
 */

const ROAST_PALETTES = [
  { base: '#6E3F28', mid: '#8F5638', dark: '#3A1E12', crease: '#24120A', spec: 'rgba(255, 228, 198, 0.34)' }, // Caramel roast
  { base: '#57301E', mid: '#78442C', dark: '#2D170E', crease: '#1A0C06', spec: 'rgba(255, 222, 190, 0.28)' }, // Medium chocolate
  { base: '#442416', mid: '#623622', dark: '#211009', crease: '#140804', spec: 'rgba(255, 218, 184, 0.25)' }, // Rich espresso
  { base: '#7B492D', mid: '#9D6240', dark: '#452514', crease: '#2A140A', spec: 'rgba(255, 234, 206, 0.36)' }, // Light cinnamon
  { base: '#361B10', mid: '#502A1A', dark: '#1A0C06', crease: '#0F0603', spec: 'rgba(246, 212, 180, 0.22)' }  // Dark French
];

export function createBeanSpriteAtlas() {
  const sprites = [];
  const size = 96;
  const cx = size / 2;
  const cy = size / 2;

  for (let i = 0; i < ROAST_PALETTES.length; i++) {
    const pal = ROAST_PALETTES[i];
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    ctx.save();
    ctx.translate(cx, cy);

    // Subtle soft ambient contact shadow baked slightly beneath bean
    ctx.save();
    ctx.translate(3, 5);
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 30, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(36, 21, 14, 0.22)';
    ctx.filter = 'blur(4px)';
    ctx.fill();
    ctx.restore();

    // Main organic coffee bean body (slightly asymmetric oval)
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.bezierCurveTo(20, -30, 24, -10, 22, 4);
    ctx.bezierCurveTo(21, 20, 14, 30, 0, 30);
    ctx.bezierCurveTo(-15, 30, -22, 18, -22, 2);
    ctx.bezierCurveTo(-23, -14, -17, -30, 0, -30);
    ctx.closePath();

    // Rich 3D-feeling radial shading
    const grad = ctx.createRadialGradient(-7, -10, 3, 2, 2, 34);
    grad.addColorStop(0, pal.mid);
    grad.addColorStop(0.58, pal.base);
    grad.addColorStop(1, pal.dark);
    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle organic grain texture clipped to bean
    ctx.save();
    ctx.clip();
    for (let s = 0; s < 16; s++) {
      const gx = (Math.sin(s * 7.3 + i) * 16);
      const gy = (Math.cos(s * 5.1 + i) * 22);
      ctx.fillStyle = s % 2 === 0 ? 'rgba(255, 224, 194, 0.05)' : 'rgba(18, 8, 4, 0.08)';
      ctx.beginPath();
      ctx.ellipse(gx, gy, 4, 1.5, s * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Specular roast sheen on upper-left shoulder
    ctx.beginPath();
    ctx.ellipse(-9, -11, 5.5, 11, -0.35, 0, Math.PI * 2);
    ctx.fillStyle = pal.spec;
    ctx.fill();
    ctx.restore();

    // Characteristic S-curve center crease
    ctx.beginPath();
    ctx.moveTo(1, -26);
    ctx.bezierCurveTo(-5, -9, 6, 7, -1, 26);
    ctx.strokeStyle = pal.crease;
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Crisp rim highlight along crease edge
    ctx.beginPath();
    ctx.moveTo(2.6, -24);
    ctx.bezierCurveTo(-3.2, -9, 7.6, 7, 0.8, 24);
    ctx.strokeStyle = 'rgba(255, 215, 178, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.restore();
    sprites.push(canvas);
  }

  return sprites;
}

/**
 * Draws a single bean from the atlas with dynamic depth shadow & rotation.
 */
export function drawBeanSprite(ctx, sprite, x, y, radius, angle, elevation = 0, alpha = 1) {
  const drawSize = radius * 3.1;
  ctx.save();
  ctx.globalAlpha = alpha;

  // Dynamic drop shadow offset grows with elevation
  if (elevation > 0.5) {
    ctx.save();
    ctx.translate(x + 4 + elevation * 0.45, y + 6 + elevation * 0.65);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 0.82, radius * 1.06, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(36, 21, 14, ${Math.max(0.08, 0.2 - elevation * 0.004)})`;
    ctx.fill();
    ctx.restore();
  }

  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
  ctx.restore();
}
