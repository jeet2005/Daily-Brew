import { createRealisticBeanCollection, drawRealisticBean } from './bean-sprites.js';

/**
 * Unit-height stroke definitions for "DAILY-" / "BREW" (y down).
 */
const GLYPH = {
  D: { w: 0.8, s: [{ p: [[0, 1], [0, 0], [0.38, 0], [0.68, 0.16], [0.8, 0.5], [0.68, 0.84], [0.38, 1], [0, 1]], c: 1 }] },
  A: { w: 0.82, s: [{ p: [[0, 1], [0.41, 0], [0.82, 1]] }, { p: [[0.16, 0.64], [0.66, 0.64]] }] },
  I: { w: 0.2, s: [{ p: [[0.1, 0], [0.1, 1]] }] },
  L: { w: 0.62, s: [{ p: [[0, 0], [0, 1], [0.62, 1]] }] },
  Y: { w: 0.8, s: [{ p: [[0, 0], [0.4, 0.5], [0.8, 0]] }, { p: [[0.4, 0.5], [0.4, 1]] }] },
  '-': { w: 0.45, s: [{ p: [[0.02, 0.56], [0.43, 0.56]] }] },
  B: { w: 0.74, s: [{ p: [[0, 1], [0, 0], [0.45, 0], [0.66, 0.1], [0.68, 0.26], [0.55, 0.42], [0.38, 0.48], [0, 0.48]], c: 1 }, { p: [[0.38, 0.48], [0.65, 0.56], [0.74, 0.74], [0.65, 0.92], [0.45, 1], [0, 1]], c: 1 }] },
  R: { w: 0.74, s: [{ p: [[0, 1], [0, 0], [0.45, 0], [0.68, 0.12], [0.7, 0.28], [0.57, 0.43], [0.36, 0.48], [0, 0.48]], c: 1 }, { p: [[0.34, 0.48], [0.74, 1]] }] },
  E: { w: 0.66, s: [{ p: [[0.66, 0], [0, 0], [0, 1], [0.66, 1]] }, { p: [[0, 0.5], [0.52, 0.5]] }] },
  W: { w: 1.05, s: [{ p: [[0, 0], [0.24, 1], [0.52, 0.3], [0.8, 1], [1.05, 0]] }] }
};

function spline(p) {
  const out = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)];
    const b = p[i];
    const c = p[i + 1];
    const d = p[Math.min(p.length - 1, i + 2)];
    for (let k = 0; k < 10; k++) {
      const t = k / 10;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push([0, 1].map(j => 0.5 * (2 * b[j] + (-a[j] + c[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * t3)));
    }
  }
  out.push(p[p.length - 1]);
  return out;
}

const SEA = 0.72;

/**
 * Full-Screen Coffee Bean Intro:
 * Our 14 realistic matte coffee-bean assets pour down to fill the screen,
 * then smoothly carve "DAILY-BREW" (with no visible finger) to reveal warm cream paper underneath,
 * respond to pointer push/click, and smoothly drain away into the Home Page.
 */
export class IntroExperience {
  constructor({ overlayEl, canvasEl, phaseLabelEl, onComplete }) {
    this.overlayEl = overlayEl;
    this.cv = canvasEl;
    this.ctx = canvasEl.getContext('2d');
    this.phaseLabelEl = phaseLabelEl;
    this.onComplete = onComplete;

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
    this.BLc = 20;
    this.grooveR = 10;
    this.beans = [];
    this.path = [];
    this.pathI = 0;
    this.brush = { x: 0, y: 0, active: false };
    this.ptr = { x: -1e4, y: -1e4, vx: 0, vy: 0, on: false };

    this.phase = 'pour'; // pour -> write -> hold -> drain -> complete
    this.phaseT = 0;
    this.lastT = performance.now();
    this.rafId = 0;
    this.resizeT = null;

    this.bindEvents();

    if (this.reducedMotion) {
      this.finishImmediately();
    } else {
      this.start();
    }
  }

  pickBeanSprite() {
    const r = Math.random();
    const k = r < 0.45 ? 'dark' : r < 0.9 ? 'med' : 'light';
    const pool = this.roastGroups[k];
    return pool[(Math.random() * pool.length) | 0];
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

    this.cv.addEventListener('pointermove', (e) => { pos(e); this.ptr.on = true; }, { passive: true });
    this.cv.addEventListener('pointerleave', () => { this.ptr.on = false; });
    this.cv.addEventListener('pointerdown', (e) => {
      pos(e);
      this.ptr.on = true;
      if (this.phase !== 'hold' && this.phase !== 'write') return;
      const R = 120 * this.S;
      for (const b of this.beans) {
        if (b.state === 'drain') continue;
        const dx = b.x - this.ptr.x;
        const dy = b.y - this.ptr.y;
        const d = Math.hypot(dx, dy);
        if (d < R) {
          const f = (1 - d / R) * 1300 * this.S + 150 * this.S;
          b.vx += (dx / (d || 1)) * f;
          b.vy += (dy / (d || 1)) * f - 250 * this.S;
          b.w = (Math.random() - 0.5) * 28;
          b.state = 'free';
          b.t = 0.6 + Math.random() * 0.7;
        }
      }
    });
    this.cv.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'mouse') this.ptr.on = false;
    });

    this.overlayEl?.addEventListener('wheel', (e) => {
      if (e.deltaY > 18 && this.phase !== 'drain' && this.phase !== 'complete') {
        this.triggerSpill();
      }
    }, { passive: true });

    window.addEventListener('resize', () => {
      if (this.phase === 'complete') return;
      clearTimeout(this.resizeT);
      this.resizeT = setTimeout(() => {
        if (this.phase !== 'complete' && this.phase !== 'drain') this.start();
      }, 220);
    });
  }

  layout() {
    const r = this.cv.getBoundingClientRect();
    this.DPR = Math.min(window.devicePixelRatio || 1, 2);
    this.W = Math.max(320, r.width);
    this.H = Math.max(480, r.height);
    this.cv.width = this.W * this.DPR;
    this.cv.height = this.H * this.DPR;

    this.S = Math.min(this.W / 420, this.H / 400) * 0.95;
    // Ensure bean spacing scales comfortably on tall mobile viewports (~450-850 beans total, dense & 60fps)
    const minBean = this.W < 768 ? 27 : 22;
    this.BLc = Math.max(minBean, 21 * this.S);
  }

  setLabel(txt) {
    if (this.phaseLabelEl) this.phaseLabelEl.textContent = txt;
  }

  start() {
    cancelAnimationFrame(this.rafId);
    this.overlayEl.hidden = false;
    this.overlayEl.style.opacity = '1';
    this.overlayEl.style.pointerEvents = 'auto';
    document.body.classList.add('intro-active');

    this.layout();
    const { W, H, BLc } = this;
    const cw = BLc * SEA * 0.86;
    const rh = BLc * SEA * 0.86 * 0.76;

    this.beans = [];
    let row = 0;
    for (let y = H + rh * 0.4; y > -rh * 1.2; y -= rh, row++) {
      for (let x = ((row % 2) * cw) / 2 - cw * 0.4; x < W + cw * 0.5; x += cw) {
        const tx = x + (Math.random() - 0.5) * cw * 0.4;
        const ty = y + (Math.random() - 0.5) * rh * 0.5;
        const a = Math.random() * 6.28;
        this.beans.push({
          x: tx,
          y: -BLc * 2 - Math.random() * H * 0.25,
          vx: 0,
          vy: 0,
          tx,
          ty,
          a,
          ta: a,
          w: 0,
          sprite: this.pickBeanSprite(),
          sc: SEA,
          top: false,
          state: 'wait',
          t: (1 - ty / H) * 1.35 + Math.random() * 0.28
        });
      }
    }

    // Build smooth writing path for "DAILY-" / "BREW"
    const lines = ['DAILY-', 'BREW'];
    const lw = t => [...t].reduce((a, c) => a + GLYPH[c].w, 0) + (t.length - 1) * 0.24;
    const LH = Math.min((W * 0.92) / Math.max(...lines.map(lw)), H * 0.28);
    this.grooveR = Math.max(BLc * SEA * 0.42, LH * 0.065);

    const strokes = [];
    lines.forEach((t, li) => {
      let cx = (W - lw(t) * LH) / 2;
      const y0 = H / 2 - LH * 1.15 + li * LH * 1.44;
      for (const ch of t) {
        const g = GLYPH[ch];
        for (const st of g.s) {
          let p = st.p.map(([u, v]) => [cx + (u + (1 - v) * 0.1 - 0.05) * LH, y0 + v * LH]);
          if (st.c) p = [p[0], ...spline(p.slice(1))];
          strokes.push(p);
        }
        cx += (g.w + 0.24) * LH;
      }
    });

    this.path = [];
    let cur = [W * 0.1, H * 0.5];
    const dStep = (LH * 2.4) / 60;
    const uStep = (LH * 6.5) / 60;
    const move = (a, b, down, step) => {
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      for (let i = 1; i <= n; i++) {
        this.path.push({
          x: a[0] + ((b[0] - a[0]) * i) / n,
          y: a[1] + ((b[1] - a[1]) * i) / n,
          down
        });
      }
    };

    for (const st of strokes) {
      move(cur, st[0], false, uStep);
      for (let i = 1; i < st.length; i++) move(st[i - 1], st[i], true, dStep);
      cur = st[st.length - 1];
    }

    this.pathI = 0;
    this.brush = { x: W * 0.5, y: H * 0.5, active: false };
    this.phase = 'pour';
    this.phaseT = 0;
    this.lastT = performance.now();
    this.setLabel('POURING ROASTED BEANS…');
    this.loop(this.lastT);
  }

  replay() {
    if (this.reducedMotion) return;
    window.scrollTo({ top: 0, behavior: 'instant' });
    this.start();
  }

  finishImmediately() {
    cancelAnimationFrame(this.rafId);
    this.phase = 'complete';
    this.overlayEl.hidden = true;
    document.body.classList.remove('intro-active');
    this.onComplete?.();
  }

  /**
   * Smoothly parts beans outward along the invisible carving tip with spring physics
   * (no abrupt teleporting, no visible finger).
   */
  carve(px, py) {
    const R = this.grooveR;
    const clearDist = R + this.BLc * SEA * 0.44;
    const RR = clearDist * clearDist;

    for (const b of this.beans) {
      const dx = b.tx - px;
      const dy = b.ty - py;
      const d2 = dx * dx + dy * dy;
      if (d2 < RR) {
        const d = Math.sqrt(d2) || 0.01;
        const nx = dx / d;
        const ny = dy / d;
        const push = clearDist + Math.random() * this.BLc * SEA * 0.22;
        b.tx = px + nx * push;
        b.ty = py + ny * push;
        b.ta += (Math.random() - 0.5) * 0.75;
        b.top = true;

        // Smooth physical impulse instead of snapping x/y
        b.vx += nx * 165 * this.S;
        b.vy += ny * 165 * this.S;
        b.w += (Math.random() - 0.5) * 7;
        if (b.state === 'wait' || b.state === 'fall') {
          b.state = 'spring';
        }
      }
    }
  }

  /**
   * Smoothly drains beans downward and transitions into the Home Page.
   */
  triggerSpill() {
    if (this.phase === 'drain' || this.phase === 'complete') return;
    this.phase = 'drain';
    this.phaseT = 0;
    this.brush.active = false;
    this.setLabel('ENTERING DAILY BREW…');

    for (const b of this.beans) {
      Object.assign(b, {
        state: 'drain',
        t: Math.random() * 0.25 + (1 - Math.max(0, Math.min(1, b.y / this.H))) * 0.22,
        vx: (Math.random() - 0.5) * 110 * this.S,
        vy: 40 * this.S,
        w: (Math.random() - 0.5) * 9,
        top: false
      });
    }
  }

  step(dt) {
    const { S, W, H, ptr } = this;
    const g = 1900 * S;
    const K = 88;
    const C = 11.5;
    const pr = 58 * S;
    const floor = H - 8 * S;

    for (const b of this.beans) {
      if (b.state === 'wait') {
        b.t -= dt;
        if (b.t <= 0) b.state = 'fall';
        continue;
      }
      if (b.state === 'fall') {
        b.vy += g * dt;
        b.y += b.vy * dt;
        if (b.y >= b.ty) {
          b.y = b.ty;
          b.vy *= -0.22;
          if (Math.abs(b.vy) < 60 * S) {
            b.vy = 0;
            b.state = 'spring';
          }
        }
        continue;
      }
      if (b.state === 'drain') {
        if ((b.t -= dt) > 0) continue;
        b.vy += g * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.a += b.w * dt;
        continue;
      }

      if (b.state === 'free') {
        b.t -= dt;
        b.vy += g * dt;
        b.a += b.w * dt;
        if (b.t <= 0) b.state = 'spring';
      } else {
        b.vx += ((b.tx - b.x) * K - b.vx * C) * dt;
        b.vy += ((b.ty - b.y) * K - b.vy * C) * dt;
        let d = (b.ta - b.a) % (Math.PI * 2);
        if (d > Math.PI) d -= Math.PI * 2;
        if (d < -Math.PI) d += Math.PI * 2;
        b.w += (d * 55 - b.w * 9) * dt;
        b.a += b.w * dt;
      }

      if (ptr.on && (this.phase === 'hold' || this.phase === 'write')) {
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

      if (b.state === 'free' && b.y > floor) {
        b.y = floor;
        b.vy *= -0.3;
        b.vx *= 0.75;
        b.w *= 0.6;
      }
      if (b.x < 0) { b.x = 0; b.vx *= -0.5; }
      else if (b.x > W) { b.x = W; b.vx *= -0.5; }
    }
  }

  loop(now) {
    if (this.phase === 'complete') return;
    this.rafId = requestAnimationFrame((t) => this.loop(t));

    const dt = Math.min(0.045, (now - this.lastT) / 1000);
    this.lastT = now;
    this.phaseT += dt;

    if (this.phase === 'pour' && this.phaseT > 2.25) {
      this.phase = 'write';
      this.phaseT = 0;
      this.setLabel('CARVING DAILY-BREW…');
    } else if (this.phase === 'write') {
      let adv = dt * 195;
      while (adv > 0 && this.pathI < this.path.length) {
        const p = this.path[this.pathI++];
        adv--;
        this.brush.x = p.x;
        this.brush.y = p.y;
        this.brush.active = p.down;
        if (p.down) this.carve(p.x, p.y);
      }
      if (this.pathI >= this.path.length) {
        this.brush.active = false;
        this.phase = 'hold';
        this.phaseT = 0;
        this.setLabel('MOVE POINTER OR CLICK TO SCATTER');
      }
    } else if (this.phase === 'hold' && this.phaseT > 1.85) {
      this.triggerSpill();
    } else if (this.phase === 'drain') {
      if (this.phaseT > 0.55) {
        const fade = Math.max(0, 1 - (this.phaseT - 0.55) / 0.55);
        this.overlayEl.style.opacity = String(fade);
        if (fade <= 0.01) {
          this.finishImmediately();
          return;
        }
      }
    }

    // 3 substeps for smooth spring & gravity integration
    for (let i = 0; i < 3; i++) this.step(dt / 3);
    this.ptr.vx *= 0.8;
    this.ptr.vy *= 0.8;

    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.cv.width, this.cv.height);
    ctx.setTransform(this.DPR, 0, 0, this.DPR, 0, 0);

    const baseScale = this.BLc / 68;
    for (let pass = 0; pass < 2; pass++) {
      for (const b of this.beans) {
        if (b.state === 'wait' || b.top !== !!pass) continue;
        drawRealisticBean(ctx, b.sprite, b.x, b.y, baseScale * b.sc, b.a + Math.PI / 2, 1);
      }
    }

    // Subtle soft cream-light ripple right at the carving point (no finger graphic)
    if (this.brush.active) {
      const rg = ctx.createRadialGradient(this.brush.x, this.brush.y, 2, this.brush.x, this.brush.y, this.grooveR * 1.8);
      rg.addColorStop(0, 'rgba(255, 250, 243, 0.25)');
      rg.addColorStop(1, 'rgba(255, 250, 243, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(this.brush.x, this.brush.y, this.grooveR * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
