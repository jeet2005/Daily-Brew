import { createRealisticBeanCollection, drawRealisticBean } from './bean-sprites.js';

const rng = s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

// 400x400 design space from the Bean Cup layout
const CX = 200;
const TOP = 150;
const BOT = 318;
const hw = y => 105 - 30 * ((y - TOP) / (BOT - TOP)) ** 2;
const body = (x, y) => y >= TOP && y <= BOT && Math.abs(x - CX) < hw(y);
const SAU = { cx: CX, cy: 332, rx: 178, ry: 30 };

function design() {
  const out = [];
  const rand = rng(42);
  const BL = 20;
  const BW = 15;
  const roast = () => {
    const r = rand();
    return r < 0.45 ? 'dark' : r < 0.9 ? 'med' : 'light';
  };
  const add = (x, y, a, layer, sc = 1) => out.push({ dx: x, dy: y, ta: a, layer, roast: roast(), sc });
  const along = (fn, t0, t1, gap, layer, perp = 0, sc = 1, jit = 0.25) => {
    let last = null;
    const n = 1500;
    for (let i = 0; i <= n; i++) {
      const t = t0 + ((t1 - t0) * i) / n;
      const p = fn(t);
      if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= gap) {
        const q = fn(t + (t1 - t0) / n);
        add(
          p[0] + (rand() - 0.5) * 2,
          p[1] + (rand() - 0.5) * 2,
          Math.atan2(q[1] - p[1], q[0] - p[0]) + perp + (rand() - 0.5) * jit,
          layer,
          sc
        );
        last = p;
      }
    }
  };

  // Saucer: two loose rows of beans along the front edge
  along(t => [SAU.cx + SAU.rx * Math.cos(t), SAU.cy + SAU.ry * Math.sin(t)], -0.1, Math.PI + 0.1, BW + 3, 0, 0, 0.95, 0.6);
  along(t => [SAU.cx + (SAU.rx - 26) * Math.cos(t), SAU.cy + 4 + (SAU.ry - 12) * Math.sin(t)], 0.05, Math.PI - 0.05, BW + 4, 0, 0, 0.95, 0.8);
  for (let i = out.length - 1; i >= 0; i--) {
    if (body(out[i].dx, out[i].dy - 6)) out.splice(i, 1);
  }

  // Handle: a chain of beans
  along(t => [300 + 40 * Math.cos(t), 228 + 46 * Math.sin(t)], -1.75, 1.75, BL * 0.82, 1, 0, 0.95, 0.2);
  along(t => [300 + 52 * Math.cos(t), 228 + 58 * Math.sin(t)], -1.2, 1.2, BL * 0.9, 1, 0, 0.8, 0.3);

  // Body: loose random pile + tangent beans on the outline
  const pts = [];
  for (let k = 0; k < 6000; k++) {
    const x = CX - 110 + rand() * 220;
    const y = TOP + 30 + rand() * (BOT - TOP - 28);
    if (!body(x, y) || Math.abs(x - CX) > hw(y) - 9 || y > BOT - 6) continue;
    if (pts.some(p => Math.hypot(p[0] - x, p[1] - y) < 13.8)) continue;
    pts.push([x, y]);
  }
  pts.forEach(p => add(p[0], p[1], rand() * 6.28, 2));
  along(t => [CX - hw(t) + 3, t], TOP + 36, BOT - 4, BL * 0.85, 3, 0, 1, 0.35);
  along(t => [CX + hw(t) - 3, t], TOP + 36, BOT - 4, BL * 0.85, 3, 0, 1, 0.35);
  along(t => [t, BOT - 3], CX - hw(BOT) + 16, CX + hw(BOT) - 16, BL * 0.85, 3, 0, 1, 0.35);

  // Rim: a ring of beans standing across the edge (nothing inside)
  along(t => [CX + 108 * Math.cos(t), TOP + 34 * Math.sin(t)], Math.PI, Math.PI * 2, BW * 0.95, 1.5, Math.PI / 2, 0.95, 0.3);
  along(t => [CX + 108 * Math.cos(t), TOP + 34 * Math.sin(t)], 0, Math.PI, BW * 0.95, 4, Math.PI / 2, 0.95, 0.3);

  // Stray beans on the table
  [[40, 368, 0.4], [352, 360, 2.1], [300, 384, 1.2], [110, 386, 2.7]].forEach(([x, y, a]) => add(x, y, a, 0, 0.95));
  return out;
}

/**
 * Home Page Bean Cup using our realistic matte roasted coffee-bean assets
 * with the exact Bean Cup composition, falling-in + spring physics, pointer push,
 * and click-to-scatter-and-return animation.
 */
export class HomeBeanCup {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.sprites = createRealisticBeanCollection(14);

    // Group our 14 realistic beans roughly by roast shade so roast distribution matches design()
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

    this.cv.addEventListener('pointermove', (e) => {
      pos(e);
      this.ptr.on = true;
    });
    this.cv.addEventListener('pointerleave', () => {
      this.ptr.on = false;
    });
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
          b.free = 0.6 + Math.random() * 0.7;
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

    this.S = Math.min(this.W / 420, this.H / 400) * 0.95;
    this.OX = this.W / 2 - 210 * this.S;
    this.OY = this.H / 2 - 205 * this.S;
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
        free: this.reducedMotion ? 0 : 0.3 + p.layer * 0.15 + Math.random() * 0.7
      };
    });
    this.beans.sort((a, b) => a.layer - b.layer || (a.layer === 2 ? Math.random() - 0.5 : a.dy - b.dy));

    this.drawFrame();
    if (!this.reducedMotion) {
      this.loop();
    }
  }

  /**
   * Re-runs the falling-in and spring-settling sequence (called when Intro finishes).
   */
  triggerFallIn() {
    if (this.reducedMotion) return;
    for (const b of this.beans) {
      b.x = Math.random() * this.W;
      b.y = -Math.random() * this.H - 30;
      b.vx = (Math.random() - 0.5) * 60;
      b.vy = 0;
      b.a = Math.random() * 6.28;
      b.w = (Math.random() - 0.5) * 12;
      b.free = 0.2 + b.layer * 0.14 + Math.random() * 0.65;
    }
  }

  drawScene(t) {
    const ctx = this.ctx;
    const { DPR, S, OX, OY } = this;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    // Faint saucer line
    ctx.strokeStyle = 'rgba(190, 165, 140, 0.38)';
    ctx.lineWidth = 2 * S;
    ctx.beginPath();
    ctx.ellipse(OX + SAU.cx * S, OY + (SAU.cy - 4) * S, (SAU.rx + 6) * S, (SAU.ry - 6) * S, 0, -0.12, Math.PI + 0.12);
    ctx.stroke();

    // 3 gentle animated steam wisps
    ctx.lineCap = 'round';
    [[168, 0], [200, 2], [232, 4]].forEach(([x0, ph], i) => {
      ctx.strokeStyle = `rgba(175, 150, 125, ${0.22 + 0.1 * Math.sin(t * 1.2 + i * 2)})`;
      ctx.lineWidth = 2.2 * S;
      ctx.beginPath();
      for (let y = 118; y >= 20; y -= 3) {
        const x = x0 + 9 * Math.sin(y / 18 + ph + t * 1.5) * (1 - (y - 20) / 140);
        if (y === 118) ctx.moveTo(OX + x * S, OY + y * S);
        else ctx.lineTo(OX + x * S, OY + y * S);
      }
      ctx.stroke();
    });
  }

  step(dt) {
    const { S, W, H, ptr } = this;
    const g = 1600 * S;
    const K = 85;
    const C = 11;
    const pr = 58 * S;
    const floor = H - 8 * S;

    for (const b of this.beans) {
      if (b.free > 0) {
        b.free -= dt;
        b.vy += g * dt;
        b.a += b.w * dt;
      } else {
        b.vx += ((b.tx - b.x) * K - b.vx * C) * dt;
        b.vy += ((b.ty - b.y) * K - b.vy * C) * dt;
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
    this.drawScene(performance.now() / 1000);

    // Draw using our realistic matte beans (vertical sprite aligned by +PI/2 to horizontal ta)
    const baseScale = this.L / 68;
    for (const b of this.beans) {
      drawRealisticBean(ctx, b.sprite, b.x, b.y, baseScale * b.sc, b.a + Math.PI / 2, 1);
    }
  }

  loop() {
    this.rafId = requestAnimationFrame(() => this.loop());
    if (!this.isVisible) return;
    for (let i = 0; i < 3; i++) this.step(1 / 180);
    this.ptr.vx *= 0.8;
    this.ptr.vy *= 0.8;
    this.drawFrame();
  }
}
