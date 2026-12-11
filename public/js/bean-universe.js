import {
  createRealisticBeanCollection,
  createCoffeePowderTile,
  drawRealisticBean
} from './bean-sprites.js';

/**
 * Hand-traced fingertip stroke paths for "daily" and "brew" (normalized around 0,0).
 * Each stroke is an array of [x, y] control points interpolated smoothly along arc length.
 */
const DAILY_BREW_STROKES = [
  // "d" bowl + stem
  [[-64, -36], [-78, -32], [-80, -16], [-68, -10], [-56, -18], [-54, -64], [-54, -10]],
  // "a" bowl + tail
  [[-26, -34], [-40, -34], [-44, -18], [-32, -10], [-22, -20], [-22, -36], [-20, -10]],
  // "i" stem + dot
  [[-4, -36], [-4, -10]],
  [[-4, -52], [-3, -50]],
  // "l" stem
  [[14, -64], [14, -16], [20, -10]],
  // "y" cup + descender
  [[34, -36], [38, -14], [52, -16], [56, -36], [54, 4], [40, 12], [32, 6]],
  // "b" stem + bowl
  [[-68, 8], [-68, 60], [-64, 40], [-48, 34], [-42, 46], [-50, 60], [-66, 56]],
  // "r" stem + shoulder
  [[-26, 36], [-26, 60], [-24, 42], [-14, 34], [-6, 38]],
  // "e" loop
  [[4, 48], [24, 45], [22, 34], [8, 34], [2, 46], [8, 59], [24, 58]],
  // "w" zig-zag
  [[38, 35], [44, 60], [54, 40], [64, 60], [74, 35]]
];

function sampleStrokePoints(strokes, scale, cx, cy, stepDist = 4) {
  const segments = [];
  for (const rawPts of strokes) {
    const dense = [];
    for (let i = 0; i < rawPts.length - 1; i++) {
      const [x0, y0] = rawPts[i];
      const [x1, y1] = rawPts[i + 1];
      const sx0 = cx + x0 * scale;
      const sy0 = cy + y0 * scale;
      const sx1 = cx + x1 * scale;
      const sy1 = cy + y1 * scale;
      const dist = Math.hypot(sx1 - sx0, sy1 - sy0);
      const steps = Math.max(2, Math.ceil(dist / stepDist));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        dense.push({
          x: sx0 + (sx1 - sx0) * t,
          y: sy0 + (sy1 - sy0) * t
        });
      }
    }
    if (dense.length) segments.push(dense);
  }
  return segments;
}

/**
 * Generates an organic multi-point fingertip clearing path across the central bean bed.
 */
function buildClearingSweepPath(cx, cy, maxR) {
  const pts = [];
  // Approach from lower-left edge into center, then sweep an irregular spiral
  pts.push({ x: cx - maxR * 1.15, y: cy + maxR * 0.45 });
  pts.push({ x: cx - maxR * 0.45, y: cy + maxR * 0.1 });

  const turns = 2.6;
  const totalSteps = 84;
  for (let i = 0; i <= totalSteps; i++) {
    const t = i / totalSteps;
    const ang = t * Math.PI * 2 * turns - 0.6;
    const wobble = Math.sin(ang * 3.1) * 0.12 + Math.cos(ang * 2.3) * 0.08;
    const r = maxR * (0.14 + t * 0.86) * (1 + wobble);
    pts.push({
      x: cx + Math.cos(ang) * r * 1.08,
      y: cy + Math.sin(ang) * r * 0.88
    });
  }
  return pts;
}

export class BeanPhysics {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.callbacks = callbacks;

    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.isMobile = window.matchMedia('(max-width: 768px)').matches;

    // Build realistic procedural photographic assets once
    this.sprites = createRealisticBeanCollection(14);
    this.powderTile = createCoffeePowderTile(256);
    this.powderPattern = null;

    // Offscreen canvas storing the carved "daily brew" coffee powder strokes
    this.traceCanvas = document.createElement('canvas');
    this.traceCtx = this.traceCanvas.getContext('2d');

    this.width = 0;
    this.height = 0;
    this.dpr = 1;

    this.underBeans = []; // Stationary base layer nestled in powder
    this.beans = [];      // Dynamic top layer with real 2D collision & spill physics
    this.sweepPath = [];
    this.traceStrokes = [];
    this.totalTracePoints = 0;
    this.drawnPointCount = 0;

    this.finger = { x: -999, y: -999, active: false, mode: 'none' };
    this.userPointer = { x: -999, y: -999, prevX: -999, prevY: -999, vx: 0, vy: 0, down: false };

    this.phase = this.reducedMotion ? 'settled' : 'beans'; // beans -> clearing -> tracing -> spill -> settled
    this.phaseTime = 0;
    this.trayTilt = 0;
    this.spillWaveSpawned = 0;
    this.isVisible = true;
    this.rafId = 0;
    this.lastFrame = performance.now();

    // Spatial hash map for O(N) bean-to-bean collisions
    this.gridCell = 48;
    this.spatialGrid = new Map();

    this.init();
  }

  init() {
    this.resize();
    window.addEventListener('resize', () => this.resize());

    const updatePointer = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const nx = e.clientX - rect.left;
      const ny = e.clientY - rect.top;
      if (this.userPointer.x > -500) {
        this.userPointer.vx = (nx - this.userPointer.x) * 0.45;
        this.userPointer.vy = (ny - this.userPointer.y) * 0.45;
      }
      this.userPointer.prevX = this.userPointer.x;
      this.userPointer.prevY = this.userPointer.y;
      this.userPointer.x = nx;
      this.userPointer.y = ny;
    };

    window.addEventListener('pointermove', updatePointer, { passive: true });
    this.canvas.addEventListener('pointerdown', (e) => {
      this.userPointer.down = true;
      updatePointer(e);
    });
    window.addEventListener('pointerup', () => {
      this.userPointer.down = false;
    });

    new IntersectionObserver(
      entries => { this.isVisible = entries[0]?.isIntersecting ?? true; },
      { threshold: 0.02 }
    ).observe(this.canvas);

    this.loop(performance.now());
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.width = Math.max(320, Math.floor(rect.width));
    this.height = Math.max(500, Math.floor(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2);

    this.canvas.width = this.width * this.dpr;
    this.canvas.height = this.height * this.dpr;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this.traceCanvas.width = this.width * this.dpr;
    this.traceCanvas.height = this.height * this.dpr;
    this.traceCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this.powderPattern = this.ctx.createPattern(this.powderTile, 'repeat');
    this.setupScene();
  }

  setupScene() {
    const W = this.width;
    const H = this.height;
    const cx = W / 2;
    const cy = H * 0.48;
    const clearRadius = Math.min(Math.max(Math.min(W, H) * 0.25, 135), 220);

    this.clearRadius = clearRadius;
    this.center = { x: cx, y: cy };
    this.sweepPath = buildClearingSweepPath(cx, cy, clearRadius);

    const textScale = Math.min(W / 440, clearRadius / 106) * 1.12;
    this.traceStrokes = sampleStrokePoints(DAILY_BREW_STROKES, textScale, cx, cy, 3.5);
    this.totalTracePoints = this.traceStrokes.reduce((acc, s) => acc + s.length, 0);
    this.drawnPointCount = 0;
    this.traceCtx.clearRect(0, 0, W, H);

    // Populate organic edge-to-edge coffee bean sea (NO uniform grid!)
    this.underBeans = [];
    this.beans = [];

    // 1. Under-layer resting on the coffee powder bed
    const underTarget = this.isMobile ? 130 : 230;
    for (let i = 0; i < underTarget; i++) {
      const x = Math.random() * (W + 40) - 20;
      const y = Math.random() * (H + 40) - 20;
      const scale = (this.isMobile ? 0.34 : 0.4) + Math.random() * 0.14;
      this.underBeans.push({
        x,
        y,
        angle: Math.random() * Math.PI * 2,
        scale,
        sprite: this.sprites[Math.floor(Math.random() * this.sprites.length)],
        clearedAlpha: 1
      });
    }

    // 2. Top loose physical layer (organic packed distribution)
    const topTarget = this.isMobile ? 170 : 300;
    for (let i = 0; i < topTarget; i++) {
      const x = Math.random() * (W + 40) - 20;
      const y = Math.random() * (H + 40) - 20;
      const scale = (this.isMobile ? 0.38 : 0.44) + Math.random() * 0.18;
      const radius = 24 * scale;
      this.beans.push({
        x,
        y,
        vx: 0,
        vy: 0,
        angle: Math.random() * Math.PI * 2,
        angVel: 0,
        scale,
        radius,
        mass: 0.7 + scale * 1.4,
        friction: 0.86 + Math.random() * 0.06,
        restitution: 0.28 + Math.random() * 0.22,
        sprite: this.sprites[Math.floor(Math.random() * this.sprites.length)],
        resting: true,
        spilled: false
      });
    }

    if (this.reducedMotion) {
      this.applyReducedMotionState();
    } else {
      this.phase = 'beans';
      this.phaseTime = 0;
      this.trayTilt = 0;
      this.spillWaveSpawned = 0;
      this.callbacks.onPhaseChange?.('beans');
    }
  }

  applyReducedMotionState() {
    this.phase = 'settled';
    // Clear center organically and render complete traced "daily brew"
    const { x: cx, y: cy } = this.center;
    const r = this.clearRadius;
    for (const b of this.underBeans) {
      const dist = Math.hypot(b.x - cx, b.y - cy);
      if (dist < r * 0.92) b.clearedAlpha = 0;
    }
    for (const b of this.beans) {
      const dx = b.x - cx;
      const dy = b.y - cy;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < r) {
        b.x = cx + (dx / dist) * (r + 12 + Math.random() * 30);
        b.y = cy + (dy / dist) * (r + 12 + Math.random() * 30);
      }
    }
    this.renderAllTraceStrokes();
    this.callbacks.onPhaseChange?.('settled');
  }

  renderAllTraceStrokes() {
    for (const stroke of this.traceStrokes) {
      for (let i = 1; i < stroke.length; i++) {
        this.carvePowderSegment(stroke[i - 1], stroke[i]);
      }
    }
    this.drawnPointCount = this.totalTracePoints;
  }

  /**
   * Carves a tactile fingertip groove into the coffee powder offscreen canvas:
   * raised displaced powder ridges on sides, dark inner trench shadow, and warm parchment peek.
   */
  carvePowderSegment(p0, p1) {
    const tctx = this.traceCtx;
    const w = this.isMobile ? 7.5 : 9.5;

    tctx.save();
    tctx.lineCap = 'round';
    tctx.lineJoin = 'round';

    // 1. Raised displaced coffee powder mounds pushed to outer edges
    tctx.strokeStyle = 'rgba(138, 84, 50, 0.58)';
    tctx.lineWidth = w + 7;
    tctx.beginPath();
    tctx.moveTo(p0.x + 1, p0.y + 1.5);
    tctx.lineTo(p1.x + 1, p1.y + 1.5);
    tctx.stroke();

    // Scattered displaced coffee grounds around fingertip edge
    for (let k = 0; k < 3; k++) {
      const gx = p1.x + (Math.random() - 0.5) * (w + 14);
      const gy = p1.y + (Math.random() - 0.5) * (w + 14);
      tctx.fillStyle = k % 2 === 0 ? 'rgba(155, 96, 58, 0.6)' : 'rgba(34, 17, 10, 0.55)';
      tctx.beginPath();
      tctx.arc(gx, gy, 0.8 + Math.random() * 1.4, 0, Math.PI * 2);
      tctx.fill();
    }

    // 2. Recessed upper-left groove wall shadow
    tctx.strokeStyle = 'rgba(22, 10, 5, 0.78)';
    tctx.lineWidth = w + 1.5;
    tctx.beginPath();
    tctx.moveTo(p0.x - 1.2, p0.y - 1.2);
    tctx.lineTo(p1.x - 1.2, p1.y - 1.2);
    tctx.stroke();

    // 3. Exposed tray floor / compressed warm grounds inside traced stroke
    tctx.strokeStyle = '#DFC8AC';
    tctx.lineWidth = w - 2.2;
    tctx.beginPath();
    tctx.moveTo(p0.x + 0.6, p0.y + 0.6);
    tctx.lineTo(p1.x + 0.6, p1.y + 0.6);
    tctx.stroke();

    tctx.restore();
  }

  /**
   * Nudges beans out of the way of a moving fingertip at (fx, fy).
   */
  applyFingerDisplacement(fx, fy, fvx, fvy, radius, strength = 1.0) {
    // Fade/push under-layer beans exposed by finger sweep
    for (const ub of this.underBeans) {
      if (ub.clearedAlpha <= 0.02) continue;
      const dist = Math.hypot(ub.x - fx, ub.y - fy);
      if (dist < radius * 0.82) {
        ub.clearedAlpha = Math.max(0, ub.clearedAlpha - 0.25);
        // Slightly shift under-bean outward
        const d = dist || 1;
        ub.x += ((ub.x - fx) / d) * 3.5;
        ub.y += ((ub.y - fy) / d) * 3.5;
      }
    }

    for (const b of this.beans) {
      const dx = b.x - fx;
      const dy = b.y - fy;
      const dist = Math.hypot(dx, dy);
      const hitDist = radius + b.radius * 0.7;
      if (dist < hitDist && dist > 0.01) {
        const overlap = (hitDist - dist) / hitDist;
        const nx = dx / dist;
        const ny = dy / dist;
        const push = overlap * 5.8 * strength / b.mass;
        b.vx += nx * push + fvx * 0.14 * overlap;
        b.vy += ny * push + fvy * 0.14 * overlap;
        b.angVel += (nx * fvy - ny * fvx) * 0.004 + (Math.random() - 0.5) * 0.04;
        b.resting = false;
      }
    }
  }

  /**
   * Triggers a physically believable tipped-container coffee bean spill.
   */
  triggerSpill() {
    if (this.phase === 'spill' || this.phase === 'settled') return;
    this.phase = 'spill';
    this.phaseTime = 0;
    this.spillWaveSpawned = 0;
    this.callbacks.onPhaseChange?.('spill');

    // Wake beans gradually from the tipped upper-left side while sheltered beans stay still until hit
    const W = this.width;
    for (const b of this.beans) {
      const tipBias = Math.max(0, 1 - b.x / (W * 1.15));
      if (Math.random() < 0.38 + tipBias * 0.42) {
        b.resting = false;
        b.vx += (1.2 + Math.random() * 2.8) * (0.4 + tipBias);
        b.vy += (0.8 + Math.random() * 2.4);
        b.angVel += (Math.random() - 0.5) * 0.14;
      }
    }
  }

  spawnPouringBeans(count) {
    const W = this.width;
    for (let i = 0; i < count; i++) {
      const scale = (this.isMobile ? 0.38 : 0.44) + Math.random() * 0.18;
      const startX = W * (0.04 + Math.random() * 0.28);
      const startY = -30 - Math.random() * 90;
      this.beans.push({
        x: startX,
        y: startY,
        vx: 3.2 + Math.random() * 5.6,
        vy: 3.5 + Math.random() * 4.5,
        angle: Math.random() * Math.PI * 2,
        angVel: (Math.random() - 0.5) * 0.24,
        scale,
        radius: 24 * scale,
        mass: 0.75 + scale * 1.4,
        friction: 0.89 + Math.random() * 0.05,
        restitution: 0.3 + Math.random() * 0.22,
        sprite: this.sprites[Math.floor(Math.random() * this.sprites.length)],
        resting: false,
        spilled: true
      });
    }
  }

  replay() {
    if (this.reducedMotion) return;
    this.setupScene();
  }

  /**
   * Fast O(N) spatial-hash bean-to-bean rigid circle collision & rotational spin transfer.
   */
  resolveBeanCollisions() {
    const cell = this.gridCell;
    const grid = this.spatialGrid;
    grid.clear();

    for (let i = 0; i < this.beans.length; i++) {
      const b = this.beans[i];
      const gx = Math.floor(b.x / cell);
      const gy = Math.floor(b.y / cell);
      const key = `${gx},${gy}`;
      let bucket = grid.get(key);
      if (!bucket) {
        bucket = [];
        grid.set(key, bucket);
      }
      bucket.push(i);
    }

    for (let i = 0; i < this.beans.length; i++) {
      const a = this.beans[i];
      const gx = Math.floor(a.x / cell);
      const gy = Math.floor(a.y / cell);

      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const bucket = grid.get(`${gx + ox},${gy + oy}`);
          if (!bucket) continue;

          for (let k = 0; k < bucket.length; k++) {
            const j = bucket[k];
            if (j <= i) continue;
            const b = this.beans[j];

            // Skip pair if both beans are completely settled
            if (a.resting && b.resting) continue;

            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const minDist = (a.radius + b.radius) * 0.84;
            const distSq = dx * dx + dy * dy;
            if (distSq >= minDist * minDist || distSq < 0.0001) continue;

            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = minDist - dist;

            const totalMass = a.mass + b.mass;
            const aShare = b.mass / totalMass;
            const bShare = a.mass / totalMass;

            // Positional separation
            a.x -= nx * overlap * aShare;
            a.y -= ny * overlap * aShare;
            b.x += nx * overlap * bShare;
            b.y += ny * overlap * bShare;

            // Relative velocity impulse
            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const velAlongNormal = rvx * nx + rvy * ny;
            if (velAlongNormal > 0) continue;

            const e = Math.min(a.restitution, b.restitution);
            const jImpulse = (-(1 + e) * velAlongNormal) / (1 / a.mass + 1 / b.mass);

            a.vx -= (jImpulse / a.mass) * nx;
            a.vy -= (jImpulse / a.mass) * ny;
            b.vx += (jImpulse / b.mass) * nx;
            b.vy += (jImpulse / b.mass) * ny;

            // Wake bumped resting beans when hit with real kinetic energy
            if (Math.abs(velAlongNormal) > 0.35) {
              a.resting = false;
              b.resting = false;
            }

            // Tangential spin from oblique collision
            const tangent = rvx * -ny + rvy * nx;
            a.angVel -= tangent * 0.007;
            b.angVel += tangent * 0.007;
          }
        }
      }
    }
  }

  update(dt) {
    this.phaseTime += dt;
    const step = Math.min(1.8, dt * 60);
    const W = this.width;
    const H = this.height;

    // 1. State Machine Progression
    if (this.phase === 'beans' && this.phaseTime > 0.55) {
      this.phase = 'clearing';
      this.phaseTime = 0;
      this.callbacks.onPhaseChange?.('clearing');
    } else if (this.phase === 'clearing') {
      const dur = 2.15;
      const t = Math.min(1, this.phaseTime / dur);
      const idxFloat = t * (this.sweepPath.length - 1);
      const i0 = Math.floor(idxFloat);
      const i1 = Math.min(this.sweepPath.length - 1, i0 + 1);
      const frac = idxFloat - i0;
      const fx = this.sweepPath[i0].x + (this.sweepPath[i1].x - this.sweepPath[i0].x) * frac;
      const fy = this.sweepPath[i0].y + (this.sweepPath[i1].y - this.sweepPath[i0].y) * frac;
      const fvx = (this.sweepPath[i1].x - this.sweepPath[i0].x) * 1.4;
      const fvy = (this.sweepPath[i1].y - this.sweepPath[i0].y) * 1.4;

      this.finger = { x: fx, y: fy, active: true, mode: 'sweep' };
      this.applyFingerDisplacement(fx, fy, fvx, fvy, this.isMobile ? 54 : 68, 1.25);

      if (t >= 1) {
        this.phase = 'tracing';
        this.phaseTime = 0;
        this.callbacks.onPhaseChange?.('tracing');
      }
    } else if (this.phase === 'tracing') {
      const dur = 2.65;
      const t = Math.min(1, this.phaseTime / dur);
      const targetCount = Math.floor(t * this.totalTracePoints);

      // Progressively carve "daily brew" strokes into the coffee powder
      let counter = 0;
      let tipPos = null;
      for (const stroke of this.traceStrokes) {
        for (let i = 1; i < stroke.length; i++) {
          counter++;
          if (counter > this.drawnPointCount && counter <= targetCount) {
            this.carvePowderSegment(stroke[i - 1], stroke[i]);
            tipPos = stroke[i];
          }
        }
      }
      this.drawnPointCount = targetCount;

      if (tipPos) {
        this.finger = { x: tipPos.x, y: tipPos.y, active: true, mode: 'trace' };
      } else if (t >= 1) {
        this.finger.active = false;
      }

      if (this.phaseTime > dur + 1.35) {
        this.triggerSpill();
      }
    } else if (this.phase === 'spill') {
      this.finger.active = false;
      // Tipped container pours beans in organic staggered waves
      if (this.spillWaveSpawned < 3 && this.phaseTime > this.spillWaveSpawned * 0.28) {
        this.spawnPouringBeans(this.isMobile ? 16 : 26);
        this.spillWaveSpawned++;
      }

      if (this.phaseTime > 2.6) {
        this.phase = 'settled';
        this.phaseTime = 0;
        this.callbacks.onPhaseChange?.('settled');
      }
    }

    // Direct user pointer / touch interaction at any phase
    if (this.userPointer.x > -500 && (Math.hypot(this.userPointer.vx, this.userPointer.vy) > 0.5 || this.userPointer.down)) {
      this.applyFingerDisplacement(
        this.userPointer.x,
        this.userPointer.y,
        this.userPointer.vx,
        this.userPointer.vy,
        44,
        0.95
      );
      this.userPointer.vx *= 0.7;
      this.userPointer.vy *= 0.7;
    }

    // 2. Integrate Bean Physics (gravity during spill, surface friction & boundaries)
    const isSpilling = this.phase === 'spill' || this.phase === 'settled';
    const gravityY = this.phase === 'spill' ? 0.28 : 0.12;
    const gravityX = this.phase === 'spill' ? 0.08 : 0;

    for (const b of this.beans) {
      if (b.resting && !isSpilling) continue;

      if (isSpilling && !b.resting) {
        b.vy += gravityY * step;
        b.vx += gravityX * step;
      }

      b.x += b.vx * step;
      b.y += b.vy * step;
      b.angle += b.angVel * step;

      const damp = isSpilling ? 0.985 : b.friction;
      b.vx *= damp;
      b.vy *= damp;
      b.angVel *= 0.93;

      // Natural settling floor & sides so beans pile at bottom edge instead of vanishing
      const floorY = H - b.radius * 0.85;
      if (b.y > floorY) {
        b.y = floorY;
        if (Math.abs(b.vy) > 0.75) {
          b.vy *= -b.restitution;
          b.vx *= 0.88;
          b.angVel += b.vx * 0.015;
        } else {
          b.vy = 0;
          b.vx *= 0.82;
        }
      }
      if (b.x < b.radius * 0.7) {
        b.x = b.radius * 0.7;
        b.vx = Math.abs(b.vx) * b.restitution;
      } else if (b.x > W - b.radius * 0.7) {
        b.x = W - b.radius * 0.7;
        b.vx = -Math.abs(b.vx) * b.restitution;
      }

      const speed = Math.hypot(b.vx, b.vy) + Math.abs(b.angVel) * 8;
      if (speed < 0.06 && (!isSpilling || b.y >= floorY - 2.5)) {
        b.vx = 0;
        b.vy = 0;
        b.angVel = 0;
        b.resting = true;
      }
    }

    // Resolve bean-to-bean physical collisions
    this.resolveBeanCollisions();
  }

  draw() {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;

    // 1. Underlying fine granular coffee-powder bed
    if (this.powderPattern) {
      ctx.fillStyle = this.powderPattern;
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = '#4A2817';
      ctx.fillRect(0, 0, W, H);
    }

    // Warm overhead soft studio light across the powder surface
    const light = ctx.createRadialGradient(W * 0.42, H * 0.36, 30, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
    light.addColorStop(0, 'rgba(255, 224, 190, 0.14)');
    light.addColorStop(0.6, 'rgba(40, 20, 10, 0.08)');
    light.addColorStop(1, 'rgba(20, 9, 4, 0.38)');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, W, H);

    // 2. Traced "daily brew" carved into the coffee powder underneath the beans
    ctx.drawImage(this.traceCanvas, 0, 0, W, H);

    // 3. Under-layer resting beans
    for (const ub of this.underBeans) {
      if (ub.clearedAlpha <= 0.02) continue;
      drawRealisticBean(ctx, ub.sprite, ub.x, ub.y, ub.scale, ub.angle, ub.clearedAlpha);
    }

    // 4. Top physical colliding beans
    for (const b of this.beans) {
      drawRealisticBean(ctx, b.sprite, b.x, b.y, b.scale, b.angle, 1);
    }

    // 5. Subtle tactile fingertip shadow / aura while clearing or tracing
    if (this.finger.active) {
      ctx.save();
      const fg = ctx.createRadialGradient(this.finger.x, this.finger.y, 2, this.finger.x, this.finger.y, 30);
      fg.addColorStop(0, 'rgba(255, 244, 226, 0.28)');
      fg.addColorStop(0.45, 'rgba(36, 21, 14, 0.18)');
      fg.addColorStop(1, 'rgba(36, 21, 14, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(this.finger.x, this.finger.y, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  loop(now) {
    this.rafId = requestAnimationFrame((t) => this.loop(t));
    const dt = Math.min(0.045, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    if (!this.isVisible) return;

    if (!this.reducedMotion) {
      this.update(dt);
    }
    this.draw();
  }
}

export class CoffeeBeanBackground {
  constructor(canvas, callbacks) {
    this.physics = new BeanPhysics(canvas, callbacks);
  }
}
