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
  const roast = (x = CX, layer = 2) => {
    const r = rand();
    // Subtle directional studio lighting: warmer caramel left curve, richer dark roast right/inner rim
    const leftHighlight = x < CX - 20 ? 0.14 : 0;
    const rightShadow = x > CX + 34 || layer === 1.5 ? 0.14 : 0;
    const darkCutoff = Math.max(0.12, Math.min(0.42, 0.24 - leftHighlight + rightShadow));
    const medCutoff = Math.max(darkCutoff + 0.35, Math.min(0.88, 0.78 - leftHighlight * 0.6));
    return r < darkCutoff ? 'dark' : r < medCutoff ? 'med' : 'light';
  };
  const add = (x, y, a, layer, sc = 1, floatAmp = 0) =>
    out.push({ dx: x, dy: y, ta: a, layer, roast: roast(x, layer), sc, floatAmp, phase: rand() * 6.28 });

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

  // Densely packed organic cup body (fills cleanly up to the rim with zero hollow gaps)
  const pts = [];
  for (let k = 0; k < 15500; k++) {
    const x = CX - 112 + rand() * 224;
    const y = TOP + 12 + rand() * (BOT - TOP - 14);
    if (!body(x, y) || Math.abs(x - CX) > hw(y) - 4 || y > BOT - 2) continue;
    if (pts.some(p => Math.hypot(p[0] - x, p[1] - y) < 8.4)) continue;
    pts.push([x, y]);
  }
  pts.forEach(p => add(p[0], p[1], rand() * 6.28, 2, 0.94 + rand() * 0.18));

  // Cup contour edge beans
  along(t => [CX - hw(t) + 3, t], TOP + 30, BOT - 4, BL * 0.78, 3, 0, 0.98, 0.35);
  along(t => [CX + hw(t) - 3, t], TOP + 30, BOT - 4, BL * 0.78, 3, 0, 0.98, 0.35);
  along(t => [t, BOT - 3], CX - hw(BOT) + 14, CX + hw(BOT) - 14, BL * 0.78, 3, 0, 0.96, 0.35);

  // Open rim ring of beans (no brown circle inside)
  along(t => [CX + 109 * Math.cos(t), TOP + 31 * Math.sin(t)], Math.PI, Math.PI * 2, BW * 0.92, 1.5, Math.PI / 2, 0.95, 0.32);
  along(t => [CX + 109 * Math.cos(t), TOP + 31 * Math.sin(t)], 0, Math.PI, BW * 0.92, 4, Math.PI / 2, 0.96, 0.32);

  // Lush tabletop bean collar & natural studio scatter around the base of the cup
  const resting = [
    [118, 322, 0.42, 0.88], [138, 326, 1.82, 0.94], [160, 328, 0.95, 0.92], [182, 329, 2.34, 0.9],
    [206, 328, 0.62, 0.95], [228, 327, 1.58, 0.88], [250, 325, 2.75, 0.94], [272, 322, 1.05, 0.86],
    [94, 318, 2.1, 0.86], [108, 333, 0.9, 0.92], [148, 338, 2.4, 0.9], [174, 340, 0.45, 0.96],
    [200, 341, 1.75, 0.88], [224, 340, 0.72, 0.95], [262, 336, 2.25, 0.92], [292, 328, 1.35, 0.9],
    [48, 316, 0.35, 0.86], [76, 326, 1.4, 0.92], [102, 348, 0.85, 0.88], [130, 352, 2.2, 0.96],
    [158, 356, 0.5, 0.9], [188, 358, 1.9, 0.88], [216, 354, 0.7, 0.94], [246, 356, 2.4, 0.9],
    [278, 348, 1.1, 0.95], [308, 338, 2.0, 0.88], [336, 342, 0.6, 0.9], [364, 348, 1.5, 0.84],
    [258, 372, 0.9, 1.04], [116, 368, 2.7, 0.98], [40, 348, 1.8, 0.82],
    [34, 296, 2.6, 0.84], [326, 306, 0.4, 0.84], [64, 354, 1.15, 0.88]
  ];
  for (const [rx, ry, ra, rs] of resting) add(rx, ry, ra, 0.4, rs, 0);

  // Floating mid-air beans around the cup
  const floating = [
    [18, 88, 0.5, 0.98, 5],
    [78, 96, -0.4, 0.92, 6],
    [32, 202, 0.9, 1.0, 5],
    [46, 248, -0.7, 0.92, 4],
    [244, 102, 0.6, 0.86, 6],
    [322, 88, -0.5, 1.06, 5],
    [376, 264, 0.7, 1.08, 6],
    [136, 72, 1.1, 0.78, 5]
  ];
  for (const [fx, fy, fa, fs, amp] of floating) add(fx, fy, fa, 4.2, fs, amp);

  return out;
}

/**
 * Home Page Bean Cup:
 * - No brown espresso circle inside the rim.
 * - Hover pushes beans gently with spring return.
 * - Clicking the cup scatters ALL cup beans across the whole page permanently (never coming back)
 *   and reveals the handwritten discount SVG behind the cup.
 */
export class HomeBeanCup {
  constructor(canvas, { onScatter } = {}) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.onScatter = onScatter;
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
    this.grounds = [];
    this.scattered = false;
    this.sceneAlpha = 1;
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

    // Click/tap on the cup scatters all beans permanently across the page & reveals the discount behind
    const triggerScatter = (e) => {
      if (this.scattered) return;
      pos(e);
      const r = this.cv.getBoundingClientRect();
      const cx = e.clientX || (r.left + r.width / 2);
      const cy = e.clientY || (r.top + r.height / 2);
      this.scatterPermanently(cx, cy);
    };
    this.cv.addEventListener('pointerdown', triggerScatter);
    this.cv.addEventListener('click', triggerScatter);

    this.cv.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'mouse') this.ptr.on = false;
    });

    window.addEventListener('resize', () => this.layout());

    new IntersectionObserver(
      entries => { this.isVisible = entries[0]?.isIntersecting ?? true; },
      { threshold: 0.02 }
    ).observe(this.cv);
  }

  scatterPermanently(clientX, clientY) {
    if (this.scattered) return;
    this.scattered = true;
    this.cv.style.cursor = 'default';

    const rect = this.cv.getBoundingClientRect();
    const cx = this.OX + CX * this.S;
    const cy = this.OY + 230 * this.S;
    const baseScale = this.L / 68;

    // Export every cup bean's exact screen coordinates & size so the spill runs directly on the full-page canvas
    const exportedBeans = this.beans.map(b => {
      const dx = b.x - cx;
      const dy = b.y - cy;
      const d = Math.hypot(dx, dy) || 1;
      const speed = (280 + Math.random() * 760) * Math.max(0.85, this.S);
      return {
        x: rect.left + b.x,
        y: rect.top + b.y,
        vx: (dx / d) * speed + (Math.random() - 0.5) * 440,
        vy: (dy / d) * speed - (220 + Math.random() * 480),
        rot: b.a + Math.PI / 2,
        rotVel: (Math.random() - 0.5) * 20,
        scale: baseScale * b.sc,
        sprite: b.sprite
      };
    });

    // Clear the small cup canvas immediately so beans never spill inside a div box and never return
    this.beans = [];
    this.grounds = [];
    this.sceneAlpha = 0;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.cv.width, this.cv.height);

    this.onScatter?.(clientX, clientY, exportedBeans);
  }

  layout() {
    const r = this.cv.getBoundingClientRect();
    this.DPR = Math.min(window.devicePixelRatio || 1, 2);
    this.W = Math.max(300, r.width);
    this.H = Math.max(300, r.height);
    this.cv.width = this.W * this.DPR;
    this.cv.height = this.H * this.DPR;

    this.S = Math.min(this.W / 412, this.H / 404);
    this.OX = this.W / 2 - 206 * this.S;
    this.OY = this.H / 2 - 216 * this.S;
    this.L = 21 * this.S;

    if (!this.scattered) {
      for (const b of this.beans) {
        b.tx = this.OX + b.dx * this.S;
        b.ty = this.OY + b.dy * this.S;
        if (this.reducedMotion) {
          b.x = b.tx;
          b.y = b.ty;
          b.a = b.ta;
        }
      }
      if (this.reducedMotion && this.beans.length) {
        this.drawFrame();
      }
    }
  }

  init() {
    this.layout();
    const r = rng(99);
    this.scattered = false;
    this.sceneAlpha = 1;
    this.cv.style.cursor = 'pointer';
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
        alpha: 1,
        permScattered: false,
        free: this.reducedMotion ? 0 : 0.08 + p.layer * 0.08 + Math.random() * 0.25
      };
    });
    this.beans.sort((a, b) => a.layer - b.layer || (a.layer === 2 ? Math.random() - 0.5 : a.dy - b.dy));

    const gr = rng(314);
    this.grounds = Array.from({ length: 48 }, () => ({
      dx: 42 + gr() * 320,
      dy: 304 + gr() * 68,
      sz: 0.9 + gr() * 1.6,
      rot: gr() * Math.PI,
      tone: gr() < 0.5 ? 'rgba(54, 24, 10, 0.34)' : 'rgba(92, 46, 22, 0.26)'
    }));

    if (this.reducedMotion) {
      this.drawFrame();
    } else {
      this.loop();
    }
  }

  triggerFallIn() {
    if (this.reducedMotion || this.scattered) return;
    for (const b of this.beans) {
      b.x = Math.random() * this.W;
      b.y = -Math.random() * this.H - 30;
      b.vx = (Math.random() - 0.5) * 60;
      b.vy = 0;
      b.a = Math.random() * 6.28;
      b.w = (Math.random() - 0.5) * 12;
      b.free = 0.08 + b.layer * 0.08 + Math.random() * 0.25;
    }
  }

  step(dt, nowSec) {
    if (this.scattered) return;
    const { S, W, H, ptr } = this;
    const g = 1650 * S;
    const K = 85;
    const C = 11;
    const pr = 58 * S;
    const floor = H - 10 * S;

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
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.cv.width, this.cv.height);

    if (!this.scattered && this.sceneAlpha > 0.01) {
      ctx.save();
      ctx.scale(this.DPR, this.DPR);
      // Soft studio tabletop shadow beneath the sculpted cup
      const sx = this.OX + (CX + 14) * this.S;
      const sy = this.OY + (BOT + 6) * this.S;
      const grad = ctx.createRadialGradient(sx, sy, 14 * this.S, sx, sy, 132 * this.S);
      grad.addColorStop(0, 'rgba(52, 24, 10, 0.24)');
      grad.addColorStop(0.55, 'rgba(84, 42, 20, 0.10)');
      grad.addColorStop(1, 'rgba(84, 42, 20, 0)');
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(1.18, 0.32);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 128 * this.S, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Subtle roasted coffee crumbs scattered around the base
      for (const g of this.grounds) {
        const gx = this.OX + g.dx * this.S;
        const gy = this.OY + g.dy * this.S;
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(g.rot);
        ctx.fillStyle = g.tone;
        ctx.beginPath();
        ctx.ellipse(0, 0, g.sz * this.S, g.sz * 0.65 * this.S, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    const baseScale = this.L / 68;
    for (const b of this.beans) {
      if (b.alpha <= 0.01) continue;
      drawRealisticBean(ctx, b.sprite, b.x, b.y, baseScale * b.sc, b.a + Math.PI / 2, b.alpha);
    }
  }

  loop() {
    this.rafId = requestAnimationFrame(() => this.loop());
    if (!this.isVisible) return;
    const nowSec = performance.now() / 1000;
    if (!this.scattered) {
      for (let i = 0; i < 3; i++) this.step(1 / 180, nowSec);
    }
    this.ptr.vx *= 0.8;
    this.ptr.vy *= 0.8;
    this.drawFrame();
  }
}
