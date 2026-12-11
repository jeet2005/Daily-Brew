import { createRealisticBeanCollection, drawRealisticBean } from './bean-sprites.js';

const rng = s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

// Iconic flared coffee-cup silhouette with generous room on the right for a crisp protruding handle
const CX = 186;
const TOP = 128;
const BOT = 312;
const hw = y => {
  const t = Math.max(0, Math.min(1, (y - TOP) / (BOT - TOP)));
  // Graceful rounded coffee mug profile: wide lip tapering gently into a curved mug base
  return 98 - 38 * Math.pow(t, 1.75);
};
const body = (x, y) => y >= TOP && y <= BOT && Math.abs(x - CX) <= hw(y);

/**
 * Draws the subtle warm sculpted parchment cup silhouette behind the mosaic beans
 * (never fills inside the top rim; purely gives dimensional mug shape + clear C-handle contour).
 */
function traceMugShape(ctx, ox, oy, s) {
  const px = x => ox + x * s;
  const py = y => oy + y * s;

  ctx.save();
  // Soft subtle mug wall shadow tint so spaces between big varied beans clearly read as a cup body
  ctx.beginPath();
  ctx.moveTo(px(CX - hw(TOP)), py(TOP));
  ctx.quadraticCurveTo(px(CX - hw(TOP) + 4), py(BOT - 12), px(CX - hw(BOT)), py(BOT));
  ctx.quadraticCurveTo(px(CX), py(BOT + 12), px(CX + hw(BOT)), py(BOT));
  ctx.quadraticCurveTo(px(CX + hw(TOP) - 4), py(BOT - 12), px(CX + hw(TOP)), py(TOP));
  // Front rim curve (subtle bottom lip of the top opening)
  ctx.ellipse(px(CX), py(TOP), hw(TOP) * s, 24 * s, 0, 0, Math.PI, false);
  ctx.closePath();

  const bodyGrad = ctx.createLinearGradient(px(CX - 98), py(TOP), px(CX + 98), py(BOT));
  bodyGrad.addColorStop(0, 'rgba(218, 194, 164, 0.34)');
  bodyGrad.addColorStop(0.55, 'rgba(196, 166, 130, 0.24)');
  bodyGrad.addColorStop(1, 'rgba(154, 114, 78, 0.30)');
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.lineWidth = Math.max(1.2, 2.2 * s);
  ctx.strokeStyle = 'rgba(128, 78, 44, 0.24)';
  ctx.stroke();

  // Subtle rim ring outline around the open top oval
  ctx.beginPath();
  ctx.ellipse(px(CX), py(TOP), hw(TOP) * s, 24 * s, 0, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(1.2, 2 * s);
  ctx.strokeStyle = 'rgba(128, 78, 44, 0.24)';
  ctx.stroke();

  // Delicate C-handle silhouette arc clearly protruding on the right
  ctx.beginPath();
  ctx.ellipse(px(CX + 86), py(212), 48 * s, 46 * s, 0, -1.2, 1.25);
  ctx.lineWidth = Math.max(8, 15 * s);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(202, 174, 140, 0.28)';
  ctx.stroke();
  ctx.restore();
}

/**
 * Generates an unmistakable coffee-cup bean mosaic:
 * - Fewer, larger, varied-size sculpted beans (0.88x to 1.62x)
 * - Clean C-shaped protruding ear handle with visible open center so it clearly reads as a cup
 * - Crisp open rim oval & curved mug bottom (no dark espresso circle, no tiny dirt specks)
 */
function design() {
  const out = [];
  const rand = rng(73);

  const roast = (x = CX, layer = 2) => {
    const r = rand();
    const leftHighlight = x < CX - 18 ? 0.16 : 0;
    const rightShadow = x > CX + 28 || layer === 1.5 ? 0.16 : 0;
    const darkCutoff = Math.max(0.1, Math.min(0.45, 0.24 - leftHighlight + rightShadow));
    const medCutoff = Math.max(darkCutoff + 0.34, Math.min(0.88, 0.76 - leftHighlight * 0.5));
    return r < darkCutoff ? 'dark' : r < medCutoff ? 'med' : 'light';
  };

  const add = (x, y, a, layer, sc = 1, floatAmp = 0) =>
    out.push({ dx: x, dy: y, ta: a, layer, roast: roast(x, layer), sc, floatAmp, phase: rand() * 6.28 });

  const along = (fn, t0, t1, gap, layer, perp = 0, scRange = [1, 1.2], jit = 0.18) => {
    let last = null;
    const n = 1200;
    for (let i = 0; i <= n; i++) {
      const t = t0 + ((t1 - t0) * i) / n;
      const p = fn(t);
      if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= gap) {
        const q = fn(t + (t1 - t0) / n);
        const sc = scRange[0] + rand() * (scRange[1] - scRange[0]);
        add(
          p[0] + (rand() - 0.5) * 1.8,
          p[1] + (rand() - 0.5) * 1.8,
          Math.atan2(q[1] - p[1], q[0] - p[0]) + perp + (rand() - 0.5) * jit,
          layer,
          sc
        );
        last = p;
      }
    }
  };

  // 1. Distinct protruding C-shaped mug handle cleanly outside the right wall
  along(
    t => [CX + 86 + 48 * Math.cos(t), 212 + 46 * Math.sin(t)],
    -1.15,
    1.22,
    22,
    1,
    0,
    [0.92, 1.24],
    0.16
  );

  // 2. Crisp open rim ellipse (readable top opening of the cup, NO brown circle fill inside)
  along(
    t => [CX + 98 * Math.cos(t), TOP + 24 * Math.sin(t)],
    Math.PI + 0.06,
    Math.PI * 2 - 0.06,
    21,
    1.5,
    Math.PI / 2,
    [0.92, 1.16],
    0.14
  );
  along(
    t => [CX + 98 * Math.cos(t), TOP + 24 * Math.sin(t)],
    0.06,
    Math.PI - 0.06,
    20,
    4,
    Math.PI / 2,
    [0.98, 1.26],
    0.14
  );

  // 3. Clean outer mug wall contours + curved base foot
  along(t => [CX - hw(t) + 3, t], TOP + 26, BOT - 10, 22, 3, 0, [0.96, 1.24], 0.16);
  along(t => [CX + hw(t) - 3, t], TOP + 26, BOT - 10, 22, 3, 0, [0.96, 1.24], 0.16);
  along(t => [t, BOT - 2 + 5 * Math.cos(((t - CX) / hw(BOT)) * 1.1)], CX - hw(BOT) + 12, CX + hw(BOT) - 12, 21, 3, 0, [0.94, 1.22], 0.16);

  // 4. Focal large centerpiece beans + curated varied-size mosaic inside mug walls
  const interior = [
    { x: CX - 26, y: 204, r: 21, sc: 1.62, a: -0.38 },
    { x: CX + 24, y: 214, r: 20, sc: 1.54, a: 0.65 },
    { x: CX - 4, y: 256, r: 19, sc: 1.44, a: 1.1 },
    { x: CX - 52, y: 180, r: 17, sc: 1.32, a: 0.28 },
    { x: CX + 50, y: 180, r: 16, sc: 1.24, a: -0.72 }
  ];
  for (const h of interior) {
    add(h.x, h.y, h.a, 2, h.sc, 0);
  }

  for (let k = 0; k < 2600; k++) {
    const x = CX - 92 + rand() * 184;
    const y = TOP + 28 + rand() * (BOT - TOP - 40);
    if (!body(x, y) || Math.abs(x - CX) > hw(y) - 14 || y > BOT - 14) continue;
    const sc = 0.86 + rand() * 0.56;
    const radius = 12.2 * sc;
    if (interior.some(p => Math.hypot(p.x - x, p.y - y) < (p.r + radius) * 0.86)) continue;
    interior.push({ x, y, r: radius });
    add(x, y, rand() * 6.28, 2, sc);
  }

  // 5. Minimal curated resting art beans cleanly spaced beneath the cup base (zero clutter/specks)
  const resting = [
    [118, 338, 0.45, 1.38],
    [186, 344, 0.88, 1.52],
    [252, 338, 2.25, 1.22],
    [76, 326, 1.48, 1.06],
    [304, 328, 1.85, 1.14]
  ];
  for (const [rx, ry, ra, rs] of resting) add(rx, ry, ra, 0.4, rs, 0);

  // 6. Three large floating sculptural beans breathing gently above/beside the mug
  const floating = [
    [62, 118, 0.52, 1.32, 5],
    [328, 102, -0.46, 1.42, 5],
    [346, 286, 0.66, 1.18, 4.5]
  ];
  for (const [fx, fy, fa, fs, amp] of floating) add(fx, fy, fa, 4.2, fs, amp);

  return out;
}

/**
 * Home Page Art Bean Cup:
 * - Sculptural mug with clear protruding ear handle & varied large/medium mosaic beans.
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
    const cy = this.OY + 220 * this.S;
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

    this.S = Math.min(this.W / 382, this.H / 374);
    this.OX = this.W / 2 - 200 * this.S;
    this.OY = this.H / 2 - 208 * this.S;
    this.L = 28 * this.S;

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

    // Apply devicePixelRatio once so ALL shadow, silhouette, and bean coordinates stay 1:1 on Retina mobile & desktop
    ctx.setTransform(this.DPR, 0, 0, this.DPR, 0, 0);

    if (!this.scattered && this.sceneAlpha > 0.01) {
      const sx = this.OX + (CX + 12) * this.S;
      const sy = this.OY + (BOT + 8) * this.S;
      const grad = ctx.createRadialGradient(sx, sy, 12 * this.S, sx, sy, 118 * this.S);
      grad.addColorStop(0, 'rgba(52, 24, 10, 0.22)');
      grad.addColorStop(0.55, 'rgba(84, 42, 20, 0.09)');
      grad.addColorStop(1, 'rgba(84, 42, 20, 0)');
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(1.16, 0.28);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 114 * this.S, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      traceMugShape(ctx, this.OX, this.OY, this.S);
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
