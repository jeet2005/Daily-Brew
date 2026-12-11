import { createRealisticBeanCollection, drawRealisticBean } from './bean-sprites.js';

const rng = s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

// Teacup-and-saucer composition centered cleanly in a ~400x400 logical artboard
const CX = 182;
const TOP = 128;
const BOT = 290;

const hw = y => {
  const t = Math.max(0, Math.min(1, (y - TOP) / (BOT - TOP)));
  return 104 * Math.pow(Math.cos(t * Math.PI * 0.43), 0.72);
};
const body = (x, y) => y >= TOP && y <= BOT && Math.abs(x - CX) <= hw(y);

/**
 * Generates a pure coffee-bean cup + saucer sculpture (zero SVG or shape outline behind the beans):
 * - Rounded teacup bowl with clean elliptical open rim
 * - Sculpted bean C-handle protruding cleanly from upper-right lip to lower-right curve
 * - Two-row curved bean saucer beneath the cup base
 * - Varied medium/large roasted beans packed cleanly with unmistakable cup readability
 */
function design() {
  const out = [];
  const rand = rng(73);

  const roast = (x = CX, layer = 2) => {
    const r = rand();
    const leftHighlight = x < CX - 20 ? 0.14 : 0;
    const rightShadow = x > CX + 28 || layer === 1.5 ? 0.16 : 0;
    const darkCutoff = Math.max(0.12, Math.min(0.44, 0.24 - leftHighlight + rightShadow));
    const medCutoff = Math.max(darkCutoff + 0.34, Math.min(0.88, 0.78 - leftHighlight * 0.5));
    return r < darkCutoff ? 'dark' : r < medCutoff ? 'med' : 'light';
  };

  const add = (x, y, a, layer, sc = 1, floatAmp = 0) =>
    out.push({ dx: x, dy: y, ta: a, layer, roast: roast(x, layer), sc, floatAmp, phase: rand() * 6.28 });

  const along = (fn, t0, t1, gap, layer, perp = 0, scRange = [0.95, 1.15], jit = 0.14) => {
    let last = null;
    const n = 1400;
    for (let i = 0; i <= n; i++) {
      const t = t0 + ((t1 - t0) * i) / n;
      const p = fn(t);
      if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= gap) {
        const q = fn(t + (t1 - t0) / n);
        const sc = scRange[0] + rand() * (scRange[1] - scRange[0]);
        add(
          p[0] + (rand() - 0.5) * 1.4,
          p[1] + (rand() - 0.5) * 1.4,
          Math.atan2(q[1] - p[1], q[0] - p[0]) + perp + (rand() - 0.5) * jit,
          layer,
          sc
        );
        last = p;
      }
    }
  };

  // Cubic Bezier helper for smooth handle silhouette
  const bezier = (p0, p1, p2, p3, t) => {
    const u = 1 - t;
    return [
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]
    ];
  };

  // 1. Sculpted rounded C-handle attaching smoothly from upper rim to lower cup curve
  const hP0 = [CX + 102, TOP + 16];
  const hP1 = [CX + 164, TOP + 8];
  const hP2 = [CX + 158, BOT - 38];
  const hP3 = [CX + 72, BOT - 24];
  along(t => bezier(hP0, hP1, hP2, hP3, t), 0, 1, 16.5, 1, 0, [0.84, 1.06], 0.18);
  // Extra shoulder accent beans at top handle bend for thick sculpted curvature
  along(
    t => bezier([CX + 112, TOP + 24], [CX + 152, TOP + 20], [CX + 150, TOP + 74], [CX + 132, TOP + 92], t),
    0,
    1,
    17,
    1.1,
    0,
    [0.74, 0.92],
    0.22
  );

  // 2. Open elliptical cup rim (upright/radial beans framing the rim opening cleanly)
  along(
    t => [CX + 104 * Math.cos(t), TOP + 18 * Math.sin(t)],
    Math.PI + 0.04,
    Math.PI * 2 - 0.04,
    17.5,
    1.5,
    Math.PI / 2,
    [0.86, 1.04],
    0.12
  );
  along(
    t => [CX + 104 * Math.cos(t), TOP + 18 * Math.sin(t)],
    0.04,
    Math.PI - 0.04,
    18.5,
    4,
    Math.PI / 2,
    [0.96, 1.14],
    0.14
  );

  // 3. Smooth U-shaped outer cup bowl contour (left wall -> rounded base -> right wall)
  along(t => [CX - hw(t) + 4, t], TOP + 18, BOT - 10, 18.5, 3, 0, [0.94, 1.14], 0.14);
  along(t => [CX + hw(t) - 4, t], TOP + 18, BOT - 10, 18.5, 3, 0, [0.94, 1.14], 0.14);
  along(
    t => [t, BOT - 2 + 5 * Math.cos(((t - CX) / Math.max(1, hw(BOT))) * 1.1)],
    CX - hw(BOT) + 10,
    CX + hw(BOT) - 10,
    18,
    3,
    0,
    [0.92, 1.12],
    0.14
  );

  // 4. Varied-size sculpted interior cup wall mosaic (crisp & dense enough to read cleanly)
  const interior = [
    { x: CX - 24, y: 196, r: 17, sc: 1.32, a: -0.35 },
    { x: CX + 22, y: 204, r: 16.5, sc: 1.26, a: 0.55 },
    { x: CX - 4, y: 244, r: 16, sc: 1.22, a: 1.05 }
  ];
  for (const h of interior) add(h.x, h.y, h.a, 2, h.sc, 0);

  for (let k = 0; k < 5200; k++) {
    const x = CX - 96 + rand() * 192;
    const y = TOP + 20 + rand() * (BOT - TOP - 28);
    if (!body(x, y) || Math.abs(x - CX) > hw(y) - 11 || y > BOT - 10) continue;
    const sc = 0.86 + rand() * 0.42;
    const radius = 11.4 * sc;
    if (interior.some(p => Math.hypot(p.x - x, p.y - y) < (p.r + radius) * 0.80)) continue;
    interior.push({ x, y, r: radius });
    add(x, y, rand() * 6.28, 2, sc);
  }

  // 5. Sweeping two-row curved coffee-bean saucer beneath the cup base
  along(
    u => [CX + 132 * u, 314 - 16 * (u * u)],
    -0.88,
    0.88,
    18.5,
    0.9,
    0,
    [0.90, 1.08],
    0.12
  );
  along(
    u => [CX + 150 * u, 329 - 19 * (u * u)],
    -1.0,
    1.0,
    18.5,
    0.8,
    0,
    [0.92, 1.12],
    0.14
  );

  // 6. Clean scattered tabletop beans framing the lower corners outside the saucer (never under CTA button)
  const resting = [
    [48, 286, 0.72, 1.06],
    [348, 276, 2.45, 1.04],
    [338, 336, 0.35, 0.96],
    [36, 354, 0.48, 1.14]
  ];
  for (const [rx, ry, ra, rs] of resting) add(rx, ry, ra, 0.4, rs, 0);

  return out;
}

/**
 * Home Page Pure Bean Cup & Saucer:
 * - Zero SVG or drawn cup outline behind the beans; cup & saucer shape comes solely from beans.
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
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(() => this.layout()).observe(this.cv);
    }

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
    this.sceneAlpha = 0;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.cv.width, this.cv.height);

    const sx = Number.isFinite(clientX) ? clientX : rect.left + cx;
    const sy = Number.isFinite(clientY) ? clientY : rect.top + cy;
    this.onScatter?.(sx, sy, exportedBeans);
  }

  layout() {
    const r = this.cv.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.DPR = Math.min(window.devicePixelRatio || 1, 2);
    this.W = Math.max(240, r.width);
    this.H = Math.max(240, r.height);
    this.cv.width = Math.round(this.W * this.DPR);
    this.cv.height = Math.round(this.H * this.DPR);

    this.S = Math.min(this.W / 382, this.H / 382);
    this.OX = this.W / 2 - 196 * this.S;
    this.OY = this.H / 2 - 224 * this.S;
    this.L = 24 * this.S;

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

    // Apply devicePixelRatio once so tabletop shadow and every bean stay 1:1 on Retina mobile & desktop
    ctx.setTransform(this.DPR, 0, 0, this.DPR, 0, 0);

    if (!this.scattered && this.sceneAlpha > 0.01) {
      const sx = this.OX + CX * this.S;
      const sy = this.OY + 324 * this.S;
      const grad = ctx.createRadialGradient(sx, sy, 14 * this.S, sx, sy, 142 * this.S);
      grad.addColorStop(0, 'rgba(64, 30, 12, 0.16)');
      grad.addColorStop(0.55, 'rgba(92, 46, 22, 0.06)');
      grad.addColorStop(1, 'rgba(92, 46, 22, 0)');
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(1.22, 0.24);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 138 * this.S, 0, Math.PI * 2);
      ctx.fill();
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
