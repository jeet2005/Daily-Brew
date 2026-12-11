import { createRealisticBeanCollection, drawRealisticBean } from './bean-sprites.js';

const rng = s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

// Sculptural flared tulip-cup silhouette centered around X=204, Y=136..316
const CX = 204;
const TOP = 136;
const BOT = 316;
const hw = y => {
  const t = Math.max(0, Math.min(1, (y - TOP) / (BOT - TOP)));
  // Graceful flared lip narrowing smoothly into a pedestal foot
  return 112 - 52 * Math.pow(t, 1.55) + 8 * Math.sin(t * Math.PI);
};
const body = (x, y) => y >= TOP && y <= BOT && Math.abs(x - CX) <= hw(y);

/**
 * Generates an editorial, art-directed coffee bean mosaic cup:
 * - Fewer, significantly larger beans with wide organic scale variation (0.78x to 1.82x)
 * - Clean breathing room so every roasted bean silhouette reads like tactile mosaic art
 * - Graceful flared tulip cup bowl + sweeping single-arc ear handle + open rim (no fill inside)
 */
function design() {
  const out = [];
  const rand = rng(73);

  const roast = (x = CX, layer = 2) => {
    const r = rand();
    const leftHighlight = x < CX - 18 ? 0.16 : 0;
    const rightShadow = x > CX + 30 || layer === 1.5 ? 0.16 : 0;
    const darkCutoff = Math.max(0.1, Math.min(0.45, 0.24 - leftHighlight + rightShadow));
    const medCutoff = Math.max(darkCutoff + 0.34, Math.min(0.88, 0.76 - leftHighlight * 0.5));
    return r < darkCutoff ? 'dark' : r < medCutoff ? 'med' : 'light';
  };

  const add = (x, y, a, layer, sc = 1, floatAmp = 0) =>
    out.push({ dx: x, dy: y, ta: a, layer, roast: roast(x, layer), sc, floatAmp, phase: rand() * 6.28 });

  const along = (fn, t0, t1, gap, layer, perp = 0, scRange = [1, 1.2], jit = 0.24) => {
    let last = null;
    const n = 1200;
    for (let i = 0; i <= n; i++) {
      const t = t0 + ((t1 - t0) * i) / n;
      const p = fn(t);
      if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= gap) {
        const q = fn(t + (t1 - t0) / n);
        const sc = scRange[0] + rand() * (scRange[1] - scRange[0]);
        add(
          p[0] + (rand() - 0.5) * 3,
          p[1] + (rand() - 0.5) * 3,
          Math.atan2(q[1] - p[1], q[0] - p[0]) + perp + (rand() - 0.5) * jit,
          layer,
          sc
        );
        last = p;
      }
    }
  };

  // 1. Minimalist sweeping single-arc ear handle on the right (alternating bold scales)
  along(
    t => [302 + 46 * Math.cos(t), 220 + 50 * Math.sin(t)],
    -1.22,
    1.32,
    27,
    1,
    0,
    [0.95, 1.38],
    0.26
  );

  // 2. Open sculpted rim ellipse (bold varied crown beans, NO brown fill circle inside)
  along(
    t => [CX + 110 * Math.cos(t), TOP + 27 * Math.sin(t)],
    Math.PI + 0.08,
    Math.PI * 2 - 0.08,
    25,
    1.5,
    Math.PI / 2,
    [0.96, 1.28],
    0.28
  );
  along(
    t => [CX + 110 * Math.cos(t), TOP + 27 * Math.sin(t)],
    0.08,
    Math.PI - 0.08,
    24,
    4,
    Math.PI / 2,
    [1.06, 1.44],
    0.28
  );

  // 3. Sculpted cup edge contours (sides + curved pedestal foot ring)
  along(t => [CX - hw(t) + 5, t], TOP + 36, BOT - 10, 26, 3, 0, [1.0, 1.38], 0.3);
  along(t => [CX + hw(t) - 5, t], TOP + 36, BOT - 10, 26, 3, 0, [1.0, 1.38], 0.3);
  along(t => [t, BOT - 4], CX - hw(BOT) + 10, CX + hw(BOT) - 10, 24, 3, 0, [0.92, 1.32], 0.28);

  // 4. Focal hero centerpiece beans & organic variable-radius Poisson mosaic interior
  const interior = [
    { x: CX - 26, y: 214, r: 22, sc: 1.78, a: -0.42 },
    { x: CX + 28, y: 226, r: 21, sc: 1.68, a: 0.68 },
    { x: CX - 4, y: 266, r: 19, sc: 1.54, a: 1.15 },
    { x: CX - 56, y: 186, r: 18, sc: 1.46, a: 0.32 },
    { x: CX + 58, y: 184, r: 17, sc: 1.36, a: -0.78 }
  ];
  for (const h of interior) {
    add(h.x, h.y, h.a, 2, h.sc, 0);
  }

  for (let k = 0; k < 2800; k++) {
    const x = CX - 104 + rand() * 208;
    const y = TOP + 30 + rand() * (BOT - TOP - 44);
    if (!body(x, y) || Math.abs(x - CX) > hw(y) - 12 || y > BOT - 12) continue;
    const sc = 0.82 + rand() * 0.68;
    const radius = 12.5 * sc;
    if (interior.some(p => Math.hypot(p.x - x, p.y - y) < (p.r + radius) * 0.88)) continue;
    interior.push({ x, y, r: radius });
    add(x, y, rand() * 6.28, 2, sc);
  }

  // 5. Curated asymmetric resting tabletop beans (larger sculptural pieces, far less clutter)
  const resting = [
    [98, 336, 0.42, 1.42],
    [144, 350, 2.05, 1.12],
    [196, 344, 0.86, 1.62],
    [250, 346, 2.38, 1.24],
    [292, 332, 0.55, 0.94],
    [52, 326, 1.48, 1.18],
    [336, 326, 1.92, 1.38],
    [126, 368, 0.25, 0.86],
    [268, 368, 1.18, 1.04]
  ];
  for (const [rx, ry, ra, rs] of resting) add(rx, ry, ra, 0.4, rs, 0);

  // 6. Few dramatic floating sculptural beans breathing cleanly around the cup
  const floating = [
    [48, 134, 0.52, 1.38, 5],
    [336, 108, -0.46, 1.48, 5.5],
    [36, 238, 0.88, 1.12, 4.5],
    [364, 272, 0.66, 1.26, 5]
  ];
  for (const [fx, fy, fa, fs, amp] of floating) add(fx, fy, fa, 4.2, fs, amp);

  return out;
}

/**
 * Home Page Art Bean Cup:
 * - Sculptural mosaic with fewer, varied-size large & medium beans.
 * - Hover pushes beans gently with spring return.
 * - Breaking the cup (click or "Break Cup" button) scatters beans across the whole viewport
 *   and reveals the handwritten discount code + "Bring Back Cup" control.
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
    const cy = this.OY + 225 * this.S;
    const baseScale = this.L / 68;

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

    this.beans = [];
    this.grounds = [];
    this.sceneAlpha = 0;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.cv.width, this.cv.height);

    const sx = Number.isFinite(clientX) ? clientX : rect.left + cx;
    const sy = Number.isFinite(clientY) ? clientY : rect.top + cy;
    this.onScatter?.(sx, sy, exportedBeans);
  }

  layout() {
    const r = this.cv.getBoundingClientRect();
    this.DPR = Math.min(window.devicePixelRatio || 1, 2);
    this.W = Math.max(300, r.width);
    this.H = Math.max(300, r.height);
    this.cv.width = this.W * this.DPR;
    this.cv.height = this.H * this.DPR;

    this.S = Math.min(this.W / 416, this.H / 408);
    this.OX = this.W / 2 - 208 * this.S;
    this.OY = this.H / 2 - 218 * this.S;
    this.L = 29 * this.S;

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
        free: this.reducedMotion ? 0 : 0.08 + p.layer * 0.08 + Math.random() * 0.25
      };
    });
    this.beans.sort((a, b) => a.layer - b.layer || (a.layer === 2 ? a.sc - b.sc : a.dy - b.dy));

    const gr = rng(314);
    this.grounds = Array.from({ length: 24 }, () => ({
      dx: 62 + gr() * 280,
      dy: 312 + gr() * 58,
      sz: 1.0 + gr() * 1.5,
      rot: gr() * Math.PI,
      tone: gr() < 0.5 ? 'rgba(54, 24, 10, 0.30)' : 'rgba(92, 46, 22, 0.22)'
    }));

    if (this.reducedMotion) {
      this.drawFrame();
    } else if (!this.rafId) {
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
    const pr = 64 * S;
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
          b.vx += ((dx / d) * f * 5200 * S + ptr.vx * f * 5) * dt;
          b.vy += ((dy / d) * f * 5200 * S + ptr.vy * f * 5) * dt;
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
      const sx = this.OX + (CX + 12) * this.S;
      const sy = this.OY + (BOT + 8) * this.S;
      const grad = ctx.createRadialGradient(sx, sy, 12 * this.S, sx, sy, 124 * this.S);
      grad.addColorStop(0, 'rgba(52, 24, 10, 0.24)');
      grad.addColorStop(0.55, 'rgba(84, 42, 20, 0.10)');
      grad.addColorStop(1, 'rgba(84, 42, 20, 0)');
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(1.16, 0.3);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 120 * this.S, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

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
