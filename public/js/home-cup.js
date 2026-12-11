import { createRealisticBeanCollection, drawRealisticBean } from './bean-sprites.js';

const rng = s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

const CX = 200;
const TOP = 148;
const BOT = 318;
const hw = y => 108 - 34 * ((y - TOP) / (BOT - TOP)) ** 2;
const body = (x, y) => y >= TOP && y <= BOT && Math.abs(x - CX) < hw(y);

function design() {
  const out = [];
  const rand = rng(42);
  const BL = 19;
  const BW = 14;
  const roast = () => {
    const r = rand();
    return r < 0.45 ? 'dark' : r < 0.9 ? 'med' : 'light';
  };
  const add = (x, y, a, layer, sc = 1, floatAmp = 0) =>
    out.push({ dx: x, dy: y, ta: a, layer, roast: roast(), sc, floatAmp, phase: rand() * 6.28 });

  const along = (fn, t0, t1, gap, layer, perp = 0, sc = 1, jit = 0.28) => {
    let last = null;
    const n = 1500;
    for (let i = 0; i <= n; i++) {
      const t = t0 + ((t1 - t0) * i) / n;
      const p = fn(t);
      if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= gap) {
        const q = fn(t + (t1 - t0) / n);
        add(
          p[0] + (rand() - 0.5) * 2.5,
          p[1] + (rand() - 0.5) * 2.5,
          Math.atan2(q[1] - p[1], q[0] - p[0]) + perp + (rand() - 0.5) * jit,
          layer,
          sc
        );
        last = p;
      }
    }
  };

  // Sculpted double-row handle loop on right
  along(t => [302 + 42 * Math.cos(t), 228 + 47 * Math.sin(t)], -1.7, 1.7, BL * 0.72, 1, 0, 0.92, 0.25);
  along(t => [302 + 53 * Math.cos(t), 228 + 57 * Math.sin(t)], -1.25, 1.25, BL * 0.82, 1, 0, 0.78, 0.32);

  // Densely packed organic cup body (overlapping tactile beans)
  const pts = [];
  for (let k = 0; k < 7500; k++) {
    const x = CX - 112 + rand() * 224;
    const y = TOP + 24 + rand() * (BOT - TOP - 24);
    if (!body(x, y) || Math.abs(x - CX) > hw(y) - 6 || y > BOT - 4) continue;
    if (pts.some(p => Math.hypot(p[0] - x, p[1] - y) < 12.2)) continue;
    pts.push([x, y]);
  }
  pts.forEach(p => add(p[0], p[1], rand() * 6.28, 2, 0.94 + rand() * 0.16));

  // Cup contour edge beans for crisp organic silhouette
  along(t => [CX - hw(t) + 3, t], TOP + 30, BOT - 4, BL * 0.78, 3, 0, 0.98, 0.35);
  along(t => [CX + hw(t) - 3, t], TOP + 30, BOT - 4, BL * 0.78, 3, 0, 0.98, 0.35);
  along(t => [t, BOT - 3], CX - hw(BOT) + 14, CX + hw(BOT) - 14, BL * 0.78, 3, 0, 0.96, 0.35);

  // Top rim ring of beans wrapping the visible espresso crema
  along(t => [CX + 109 * Math.cos(t), TOP + 31 * Math.sin(t)], Math.PI, Math.PI * 2, BW * 0.92, 1.5, Math.PI / 2, 0.95, 0.32);
  along(t => [CX + 109 * Math.cos(t), TOP + 31 * Math.sin(t)], 0, Math.PI, BW * 0.92, 4, Math.PI / 2, 0.96, 0.32);

  // Scattered beans resting on the tabletop around the cup base
  const resting = [
    [62, 314, 0.3, 0.85], [96, 330, 1.9, 0.92], [134, 344, 0.7, 0.82],
    [164, 336, 2.5, 0.9], [238, 342, 1.1, 0.88], [282, 334, 2.1, 0.94],
    [320, 326, 0.5, 0.86], [352, 340, 1.5, 0.82], [248, 366, 0.9, 1.05],
    [42, 348, 1.8, 0.78]
  ];
  for (const [rx, ry, ra, rs] of resting) {
    add(rx, ry, ra, 0.4, rs, 0);
  }

  // Gently floating mid-air beans around the cup (matches reference depth & energy)
  const floating = [
    [22, 92, 0.5, 0.95, 5],
    [82, 100, -0.4, 0.88, 6],
    [36, 206, 0.9, 0.98, 5],
    [48, 250, -0.7, 0.9, 4],
    [244, 108, 0.6, 0.82, 6],
    [318, 92, -0.5, 1.02, 5],
    [372, 266, 0.7, 1.06, 6]
  ];
  for (const [fx, fy, fa, fs, amp] of floating) {
    add(fx, fy, fa, 4.2, fs, amp);
  }

  return out;
}

/**
 * Intentional Home Page Bean Cup:
 * Built from our 14 realistic matte beans with grounded tabletop shadow,
 * warm espresso crema top, layered soft steam ribbons, floating ambient beans,
 * fall-in spring physics, pointer push, and click-to-scatter interaction.
 */
export class HomeBeanCup {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.sprites = createRealisticBeanCollection(14);

    this.roastGroups = {
      dark: [this.sprites[3], this.sprites[5], this.sprites[9], this.sprites[12]],
      med: [this.sprites[0], this.sprites[1], this.sprites[2], this.sprites[6], this.sprites[7], this.sprites[8], this.sprites[13]],
      light: [this.sprites[4], this.sprites[10], this.sprites[11]]
    };

    this.W = 0;
    this.H = 0;
    this.DPR = 1;
    this.S = 1;
    this.OX = 0;
    this.OY = 0;
    this.L = 0;
    this.beans = [];
    this.ptr = { x: -1e4, y: -1e4, vx: 0, vy: 0, on: false };
    this.isVisible = true;
    this.rafId = 0;

    this.bindEvents();
    this.init();
  }

  bindEvents() {
    const pos = (e) => {
      const r = this.cv.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      if (this.ptr.on) {
        this.ptr.vx = (x - this.ptr.x) * 60;
        this.ptr.vy = (y - this.ptr.y) * 60;
      }
      this.ptr.x = x;
      this.ptr.y = y;
    };

    this.cv.addEventListener('pointermove', (e) => { pos(e); this.ptr.on = true; });
    this.cv.addEventListener('pointerleave', () => { this.ptr.on = false; });
    this.cv.addEventListener('pointerdown', (e) => {
      if (this.reducedMotion) return;
      pos(e);
      this.ptr.on = true;
      const R = 120 * this.S;
      for (const b of this.beans) {
        const dx = b.x - this.ptr.x;
        const dy = b.y - this.ptr.y;
        const d = Math.hypot(dx, dy);
        if (d < R) {
          const f = (1 - d / R) * 1300 * this.S + 150 * this.S;
          b.vx += (dx / (d || 1)) * f;
          b.vy += (dy / (d || 1)) * f - 250 * this.S;
          b.w = (Math.random() - 0.5) * 28;
          b.free = 0.55 + Math.random() * 0.65;
        }
      }
    });
    this.cv.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'mouse') this.ptr.on = false;
    });

    window.addEventListener('resize', () => this.layout());

    new IntersectionObserver(
      entries => { this.isVisible = entries[0]?.isIntersecting ?? true; },
      { threshold: 0.02 }
    ).observe(this.cv);
  }

  layout() {
    const r = this.cv.getBoundingClientRect();
    this.DPR = Math.min(window.devicePixelRatio || 1, 2);
    this.W = Math.max(300, r.width);
    this.H = Math.max(300, r.height);
    this.cv.width = this.W * this.DPR;
    this.cv.height = this.H * this.DPR;

    this.S = Math.min(this.W / 420, this.H / 400) * 0.98;
    this.OX = this.W / 2 - 208 * this.S;
    this.OY = this.H / 2 - 200 * this.S;
    this.L = 21 * this.S;

    for (const b of this.beans) {
      b.tx = this.OX + b.dx * this.S;
      b.ty = this.OY + b.dy * this.S;
      if (this.reducedMotion) {
        b.x = b.tx;
        b.y = b.ty;
        b.a = b.ta;
      }
    }
  }

  init() {
    this.layout();
    const r = rng(99);
    this.beans = design().map(p => {
      const pool = this.roastGroups[p.roast] || this.roastGroups.med;
      const sprite = pool[(r() * pool.length) | 0];
      const tx = this.OX + p.dx * this.S;
      const ty = this.OY + p.dy * this.S;
      return {
        ...p,
        tx,
        ty,
        x: this.reducedMotion ? tx : Math.random() * this.W,
        y: this.reducedMotion ? ty : -Math.random() * this.H - 30,
        vx: this.reducedMotion ? 0 : (Math.random() - 0.5) * 60,
        vy: 0,
        a: this.reducedMotion ? p.ta : Math.random() * 6.28,
        w: this.reducedMotion ? 0 : (Math.random() - 0.5) * 12,
        sprite,
        free: this.reducedMotion ? 0 : 0.25 + p.layer * 0.12 + Math.random() * 0.6
      };
    });
    this.beans.sort((a, b) => a.layer - b.layer || (a.layer === 2 ? Math.random() - 0.5 : a.dy - b.dy));

    this.drawFrame();
    if (!this.reducedMotion) {
      this.loop();
    }
  }

  triggerFallIn() {
    if (this.reducedMotion) return;
    for (const b of this.beans) {
      b.x = Math.random() * this.W;
      b.y = -Math.random() * this.H - 30;
      b.vx = (Math.random() - 0.5) * 60;
      b.vy = 0;
      b.a = Math.random() * 6.28;
      b.w = (Math.random() - 0.5) * 12;
      b.free = 0.18 + b.layer * 0.12 + Math.random() * 0.58;
    }
  }

  drawTabletopAndCrema(t) {
    const ctx = this.ctx;
    const { DPR, S, OX, OY } = this;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    // 1. Soft grounded tabletop shadow beneath the cup base
    const baseShadow = ctx.createRadialGradient(
      OX + 206 * S, OY + 324 * S, 10 * S,
      OX + 206 * S, OY + 324 * S, 130 * S
    );
    baseShadow.addColorStop(0, 'rgba(54, 27, 15, 0.36)');
    baseShadow.addColorStop(0.5, 'rgba(84, 46, 26, 0.16)');
    baseShadow.addColorStop(1, 'rgba(84, 46, 26, 0)');
    ctx.fillStyle = baseShadow;
    ctx.beginPath();
    ctx.ellipse(OX + 206 * S, OY + 324 * S, 132 * S, 28 * S, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Soft layered caramel steam ribbons rising from the cup
    ctx.save();
    ctx.lineCap = 'round';
    const ribbons = [
      { x0: 184, w: 14, ph: 0.2, alpha: 0.16 },
      { x0: 204, w: 20, ph: 2.0, alpha: 0.2 },
      { x0: 222, w: 12, ph: 4.1, alpha: 0.14 }
    ];
    for (const rb of ribbons) {
      ctx.beginPath();
      for (let y = 136; y >= 16; y -= 4) {
        const prog = (136 - y) / 120;
        const x = rb.x0 + Math.sin(y / 22 + rb.ph + t * 1.45) * (8 + prog * 14);
        if (y === 136) ctx.moveTo(OX + x * S, OY + y * S);
        else ctx.lineTo(OX + x * S, OY + y * S);
      }
      const sg = ctx.createLinearGradient(0, OY + 136 * S, 0, OY + 16 * S);
      sg.addColorStop(0, `rgba(182, 132, 92, ${rb.alpha})`);
      sg.addColorStop(0.6, `rgba(198, 154, 118, ${rb.alpha * 0.7})`);
      sg.addColorStop(1, 'rgba(198, 154, 118, 0)');
      ctx.strokeStyle = sg;
      ctx.lineWidth = rb.w * S;
      ctx.stroke();
    }
    ctx.restore();
  }

  drawEspressoSurface(t) {
    const ctx = this.ctx;
    const { DPR, S, OX, OY } = this;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    ctx.save();
    ctx.translate(OX + CX * S, OY + TOP * S);
    ctx.beginPath();
    ctx.ellipse(0, 0, 102 * S, 24 * S, 0, 0, Math.PI * 2);
    const cg = ctx.createRadialGradient(-16 * S, -4 * S, 4 * S, 0, 0, 104 * S);
    cg.addColorStop(0, '#E2A466');
    cg.addColorStop(0.45, '#A65B2E');
    cg.addColorStop(0.85, '#4A2212');
    cg.addColorStop(1, '#261008');
    ctx.fillStyle = cg;
    ctx.fill();

    // Subtle crema swirl ripple
    ctx.clip();
    const rip = Math.sin(t * 2) * 2.5 * S;
    ctx.strokeStyle = 'rgba(255, 232, 200, 0.34)';
    ctx.lineWidth = 2 * S;
    ctx.beginPath();
    ctx.ellipse(-8 * S + rip, 0, 62 * S, 12 * S, -0.05, 0.2, Math.PI * 1.4);
    ctx.stroke();
    ctx.restore();
  }

  step(dt, nowSec) {
    const { S, W, H, ptr } = this;
    const g = 1600 * S;
    const K = 85;
    const C = 11;
    const pr = 58 * S;
    const floor = H - 8 * S;

    for (const b of this.beans) {
      const floatY = b.floatAmp ? Math.sin(nowSec * 1.7 + b.phase) * b.floatAmp * S : 0;
      const targetX = b.tx;
      const targetY = b.ty + floatY;

      if (b.free > 0) {
        b.free -= dt;
        b.vy += g * dt;
        b.a += b.w * dt;
      } else {
        b.vx += ((targetX - b.x) * K - b.vx * C) * dt;
        b.vy += ((targetY - b.y) * K - b.vy * C) * dt;
        let d = (b.ta - b.a) % (Math.PI * 2);
        if (d > Math.PI) d -= Math.PI * 2;
        if (d < -Math.PI) d += Math.PI * 2;
        b.w += (d * 55 - b.w * 9) * dt;
        b.a += b.w * dt;
      }

      if (ptr.on) {
        const dx = b.x - ptr.x;
        const dy = b.y - ptr.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < pr * pr && d2 > 0.01) {
          const d = Math.sqrt(d2);
          const f = 1 - d / pr;
          b.vx += ((dx / d) * f * 5000 * S + ptr.vx * f * 5) * dt;
          b.vy += ((dy / d) * f * 5000 * S + ptr.vy * f * 5) * dt;
          b.w += ((dx * ptr.vy - dy * ptr.vx) / (d * pr)) * f * 0.02;
        }
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (b.free > 0 && b.y > floor) {
        b.y = floor;
        b.vy *= -0.3;
        b.vx *= 0.75;
        b.w *= 0.6;
      }
      if (b.x < 0) { b.x = 0; b.vx *= -0.5; }
      else if (b.x > W) { b.x = W; b.vx *= -0.5; }
    }
  }

  drawFrame() {
    const ctx = this.ctx;
    const t = performance.now() / 1000;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.cv.width, this.cv.height);

    this.drawTabletopAndCrema(t);

    const baseScale = this.L / 68;
    const backBeans = this.beans.filter(b => b.layer <= 1.6);
    for (const b of backBeans) {
      drawRealisticBean(ctx, b.sprite, b.x, b.y, baseScale * b.sc, b.a + Math.PI / 2, 1);
    }

    // Espresso crema nested cleanly between back rim and front rim beans
    this.drawEspressoSurface(t);

    const frontBeans = this.beans.filter(b => b.layer > 1.6);
    for (const b of frontBeans) {
      drawRealisticBean(ctx, b.sprite, b.x, b.y, baseScale * b.sc, b.a + Math.PI / 2, 1);
    }
  }

  loop() {
    this.rafId = requestAnimationFrame(() => this.loop());
    if (!this.isVisible) return;
    const nowSec = performance.now() / 1000;
    for (let i = 0; i < 3; i++) this.step(1 / 180, nowSec);
    this.ptr.vx *= 0.8;
    this.ptr.vy *= 0.8;
    this.drawFrame();
  }
}
