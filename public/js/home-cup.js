import { createRealisticBeanCollection, drawRealisticBean } from './bean-sprites.js';

/**
 * Distinct Home Hero Artwork: Giant Coffee Cup & Saucer built entirely from
 * realistic photographic matte coffee-bean assets, with espresso crema & rising aroma.
 */
export class HomeBeanCup {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sprites = createRealisticBeanCollection(14);
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.isMobile = window.matchMedia('(max-width: 768px)').matches;

    this.beans = [];
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.center = { x: 0, y: 0, scale: 1 };
    this.tiltAngle = 0;
    this.pointer = { x: -999, y: -999, nx: 0, ny: 0 };
    this.time = 0;
    this.isVisible = true;
    this.rafId = 0;
    this.lastFrame = performance.now();

    this.init();
  }

  init() {
    this.resize();
    window.addEventListener('resize', () => this.resize());

    if (!this.reducedMotion) {
      this.canvas.addEventListener('pointermove', (e) => {
        const r = this.canvas.getBoundingClientRect();
        this.pointer.x = e.clientX - r.left;
        this.pointer.y = e.clientY - r.top;
        this.pointer.nx = (this.pointer.x / this.width - 0.5) * 2;
        this.pointer.ny = (this.pointer.y / this.height - 0.5) * 2;
      }, { passive: true });
      this.canvas.addEventListener('pointerleave', () => {
        this.pointer.x = -999;
        this.pointer.y = -999;
      });
    }

    new IntersectionObserver(
      entries => { this.isVisible = entries[0]?.isIntersecting ?? true; },
      { threshold: 0.02 }
    ).observe(this.canvas);

    this.draw();
    if (!this.reducedMotion) {
      this.loop(performance.now());
    }
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.width = Math.max(300, Math.floor(rect.width));
    this.height = Math.max(320, Math.floor(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2);

    this.canvas.width = this.width * this.dpr;
    this.canvas.height = this.height * this.dpr;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this.buildCupBeans();
  }

  buildCupBeans() {
    const W = this.width;
    const H = this.height;
    const cx = W * 0.5;
    const cy = H * 0.54;
    const scale = Math.min(W / 470, H / 410) * 0.94;
    this.center = { x: cx, y: cy, scale };

    const list = [];
    const add = (lx, ly, rScale, angle, layer) => {
      list.push({
        lx,
        ly,
        x: cx + lx * scale,
        y: cy + ly * scale,
        vx: 0,
        vy: 0,
        baseAngle: angle,
        angle,
        scale: 0.42 * rScale * scale,
        layer,
        sprite: this.sprites[list.length % this.sprites.length]
      });
    };

    // 1. Saucer made of layered organic beans
    for (let i = 0; i < 26; i++) {
      const t = (i / 25) * Math.PI;
      const x = Math.cos(t) * 182;
      const y = 128 + Math.sin(t) * 26;
      add(x, y, 0.92, t - Math.PI / 2 + (Math.random() - 0.5) * 0.35, 0.88);
      if (i % 2 === 0) add(x * 0.9, y - 9, 0.86, t - Math.PI / 2 + 0.25, 0.94);
    }

    // 2. Cup body packed organically with overlapping realistic beans
    const rows = 8;
    for (let row = 0; row < rows; row++) {
      const v = row / (rows - 1);
      const y = -70 + v * 188;
      const halfW = 140 - Math.pow(v, 1.35) * 60;
      const cols = Math.max(5, Math.round((halfW * 2) / 26));
      for (let col = 0; col < cols; col++) {
        const u = cols === 1 ? 0 : (col / (cols - 1)) * 2 - 1;
        if (row <= 1 && Math.abs(u) < 0.72) continue; // Keep espresso surface open
        const x = u * halfW + (Math.random() - 0.5) * 10;
        const curveY = y + Math.sqrt(Math.max(0, 1 - u * u * 0.7)) * 15 + (Math.random() - 0.5) * 8;
        add(x, curveY, 0.92 + Math.random() * 0.24, (Math.random() - 0.5) * 1.5, 1 + (row % 2) * 0.12);
      }
    }

    // 3. Top elliptical rim
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      add(Math.cos(a) * 140, -74 + Math.sin(a) * 32, 0.85, a + Math.PI / 2 + (Math.random() - 0.5) * 0.2, 1.2);
    }

    // 4. Handle
    for (let i = 0; i < 15; i++) {
      const a = -Math.PI * 0.45 + (i / 14) * Math.PI * 0.95;
      add(128 + Math.cos(a) * 60, 10 + Math.sin(a) * 64, 0.86, a, 1.04);
    }

    // 5. Stray resting beans around saucer
    const extras = [[-198, 144], [-164, 168], [190, 148], [220, 124], [-90, 180], [72, 182]];
    for (const [ex, ey] of extras) {
      add(ex, ey, 0.84, Math.random() * Math.PI * 2, 0.82);
    }

    list.sort((a, b) => a.layer - b.layer);
    this.beans = list;
  }

  setTilt(progress) {
    this.tiltAngle = Math.max(0, Math.min(1, progress)) * 0.38;
  }

  update(dt) {
    this.time += dt;
    const step = Math.min(1.8, dt * 60);
    const { x: cx, y: cy, scale } = this.center;
    const cos = Math.cos(this.tiltAngle);
    const sin = Math.sin(this.tiltAngle);

    for (const b of this.beans) {
      const ox = b.lx * scale;
      const oy = b.ly * scale;
      const tx = cx + ox * cos - oy * sin;
      const ty = cy + ox * sin + oy * cos;

      let pushX = 0;
      let pushY = 0;
      const pdx = b.x - this.pointer.x;
      const pdy = b.y - this.pointer.y;
      const pdist = Math.hypot(pdx, pdy);
      if (pdist < 82 && pdist > 0.1) {
        const f = (1 - pdist / 82) * 11;
        pushX = (pdx / pdist) * f;
        pushY = (pdy / pdist) * f;
      }

      b.x += (tx + pushX - b.x) * 0.14 * step;
      b.y += (ty + pushY - b.y) * 0.14 * step;
      b.angle += (b.baseAngle + this.tiltAngle - b.angle) * 0.14 * step;
    }
  }

  drawEspressoAndAroma() {
    const ctx = this.ctx;
    const { x: cx, y: cy, scale } = this.center;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.tiltAngle);
    ctx.scale(scale, scale);

    // Rich espresso & crema surface inside the bean-made rim
    ctx.save();
    ctx.translate(0, -74);
    ctx.beginPath();
    ctx.ellipse(0, 0, 132, 28, 0, 0, Math.PI * 2);
    const grad = ctx.createRadialGradient(-24 + this.pointer.nx * 14, -4 + this.pointer.ny * 5, 8, 0, 0, 134);
    grad.addColorStop(0, '#D8955A');
    grad.addColorStop(0.3, '#9A542B');
    grad.addColorStop(0.65, '#4A2212');
    grad.addColorStop(1, '#200E07');
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.clip();
    const ripple = Math.sin(this.time * 2.1) * 3;
    ctx.strokeStyle = 'rgba(245, 207, 160, 0.34)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(-10 + ripple, -1, 76, 14, -0.05, 0.2, Math.PI * 1.4);
    ctx.stroke();
    ctx.restore();

    // Soft rising coffee aroma curls
    for (let w = 0; w < 4; w++) {
      const offset = (w - 1.5) * 42;
      const phase = this.time * 1.4 + w * 1.3;
      ctx.beginPath();
      for (let s = 0; s <= 16; s++) {
        const p = s / 16;
        const ay = -98 - p * 105;
        const ax = offset + Math.sin(p * 4.2 - phase) * (9 + p * 13);
        if (s === 0) ctx.moveTo(ax, ay);
        else ctx.lineTo(ax, ay);
      }
      const aromaGrad = ctx.createLinearGradient(0, -98, 0, -205);
      aromaGrad.addColorStop(0, 'rgba(110, 63, 40, 0)');
      aromaGrad.addColorStop(0.35, 'rgba(110, 63, 40, 0.22)');
      aromaGrad.addColorStop(1, 'rgba(110, 63, 40, 0)');
      ctx.strokeStyle = aromaGrad;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    ctx.restore();
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // Soft coffee-ring paper watermark beneath saucer
    const { x: cx, y: cy, scale } = this.center;
    ctx.save();
    ctx.globalAlpha = 0.14;
    ctx.strokeStyle = '#9E613B';
    ctx.lineWidth = 4 * scale;
    ctx.beginPath();
    ctx.ellipse(cx + 22 * scale, cy + 132 * scale, 180 * scale, 34 * scale, -0.04, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const backBeans = this.beans.filter(b => b.layer <= 1.08);
    for (const b of backBeans) {
      drawRealisticBean(ctx, b.sprite, b.x, b.y, b.scale, b.angle, 1);
    }

    this.drawEspressoAndAroma();

    const frontBeans = this.beans.filter(b => b.layer > 1.08);
    for (const b of frontBeans) {
      drawRealisticBean(ctx, b.sprite, b.x, b.y, b.scale, b.angle, 1);
    }
  }

  loop(now) {
    this.rafId = requestAnimationFrame((t) => this.loop(t));
    const dt = Math.min(0.045, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    if (!this.isVisible) return;
    this.update(dt);
    this.draw();
  }
}
