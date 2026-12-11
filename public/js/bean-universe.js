import { createBeanSpriteAtlas, drawBeanSprite } from './bean-sprites.js';

/**
 * Generates coffee-powder particle positions sampled from "daily brew" letterforms.
 */
export class CoffeePowderReveal {
  constructor() {
    this.particles = [];
    this.bgSpecks = [];
    this.radius = 0;
    this.targetRadius = 180;
    this.opacity = 0;
    this.dropY = 0;
    this.dropVy = 0;
    this.dropRot = 0;
    this.dropped = false;
    this.powderScatter = [];
  }

  build(width, height) {
    this.targetRadius = Math.min(Math.max(Math.min(width, height) * 0.25, 130), 235);
    this.particles = [];
    this.bgSpecks = [];
    this.powderScatter = [];
    this.dropY = 0;
    this.dropVy = 0;
    this.dropRot = 0;
    this.dropped = false;

    const r = this.targetRadius;
    // Ambient fine coffee-dust bed specks inside the circle
    for (let i = 0; i < 240; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.sqrt(Math.random()) * (r * 0.94);
      this.bgSpecks.push({
        dx: Math.cos(ang) * dist,
        dy: Math.sin(ang) * dist,
        size: 0.7 + Math.random() * 1.7,
        alpha: 0.08 + Math.random() * 0.16,
        color: i % 3 === 0 ? '#6E3F28' : '#3A1E12'
      });
    }

    // Offscreen text rasterization to build granular coffee-powder lettering
    const off = document.createElement('canvas');
    const ow = Math.ceil(r * 2);
    const oh = Math.ceil(r * 1.2);
    off.width = ow;
    off.height = oh;
    const octx = off.getContext('2d');

    octx.fillStyle = '#000';
    octx.textAlign = 'center';
    octx.textBaseline = 'middle';
    const fontSize = Math.round(r * 0.37);
    octx.font = `italic 700 ${fontSize}px "Fraunces", "Instrument Serif", Georgia, serif`;
    octx.fillText('daily', ow / 2, oh * 0.37);
    octx.font = `800 ${Math.round(fontSize * 0.98)}px "Syne", "Space Grotesk", sans-serif`;
    octx.fillText('brew', ow / 2, oh * 0.68);

    const imgData = octx.getImageData(0, 0, ow, oh).data;
    const step = width < 640 ? 4 : 3;
    const tones = ['#24150E', '#3D2114', '#57301E', '#6E3F28', '#8A5134'];

    for (let y = 0; y < oh; y += step) {
      for (let x = 0; x < ow; x += step) {
        const a = imgData[(y * ow + x) * 4 + 3];
        if (a > 90 && Math.random() < 0.88) {
          const jitter = (Math.random() - 0.5) * step * 1.45;
          const jitterY = (Math.random() - 0.5) * step * 1.45;
          this.particles.push({
            dx: x - ow / 2 + jitter,
            dy: y - oh / 2 + jitterY - 6,
            size: 1.1 + Math.random() * 1.9,
            color: tones[Math.floor(Math.random() * tones.length)],
            delay: Math.random() * 0.45,
            edge: a < 210
          });
        }
      }
    }

    // Stray powder grains scattered softly around lettering edges
    for (let i = 0; i < 85; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = r * (0.35 + Math.random() * 0.52);
      this.particles.push({
        dx: Math.cos(ang) * dist,
        dy: Math.sin(ang) * dist * 0.72,
        size: 0.9 + Math.random() * 1.6,
        color: tones[Math.floor(Math.random() * tones.length)],
        delay: 0.25 + Math.random() * 0.4,
        edge: true
      });
    }
  }

  triggerDrop() {
    if (this.dropped) return;
    this.dropped = true;
    this.dropVy = -1.8;
    // Puff of loose coffee powder grains
    for (let i = 0; i < 65; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.5 + Math.random() * 5.5;
      this.powderScatter.push({
        x: Math.cos(ang) * this.radius * 0.55,
        y: Math.sin(ang) * this.radius * 0.55,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 2.5,
        size: 1.4 + Math.random() * 2.4,
        alpha: 0.9
      });
    }
  }

  update(dt, revealProgress) {
    if (!this.dropped) {
      this.radius = this.targetRadius * Math.min(1, revealProgress * 1.15);
      this.opacity = Math.min(1, Math.max(0, (revealProgress - 0.12) * 1.35));
    } else {
      this.dropVy += 0.95 * (dt * 60);
      this.dropY += this.dropVy * (dt * 60);
      this.dropRot += 0.018 * (dt * 60);
      this.opacity = Math.max(0, this.opacity - 0.025 * (dt * 60));

      for (const p of this.powderScatter) {
        p.vy += 0.35 * (dt * 60);
        p.x += p.vx * (dt * 60);
        p.y += p.vy * (dt * 60);
        p.alpha = Math.max(0, p.alpha - 0.02 * (dt * 60));
      }
    }
  }

  draw(ctx, cx, cy, localTime) {
    if (this.radius <= 2 || this.opacity <= 0.01) return;

    ctx.save();
    ctx.translate(cx, cy + this.dropY);
    ctx.rotate(this.dropRot);
    ctx.globalAlpha = this.opacity;

    const r = this.radius;

    // Tactile paper-cut inner dish shadow & warm ivory powder base
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.shadowColor = 'rgba(36, 21, 14, 0.24)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    const dishGrad = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, 0, r);
    dishGrad.addColorStop(0, '#FFFBF4');
    dishGrad.addColorStop(0.76, '#F4E8D5');
    dishGrad.addColorStop(1, '#E2CEB0');
    ctx.fillStyle = dishGrad;
    ctx.fill();
    ctx.restore();

    // Subtle roasted powder rim ring
    ctx.beginPath();
    ctx.arc(0, 0, r - 2, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(110, 63, 40, 0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Fine coffee-powder dust specks across the dish
    for (const s of this.bgSpecks) {
      if (s.dx * s.dx + s.dy * s.dy > (r - 6) * (r - 6)) continue;
      ctx.fillStyle = s.color;
      ctx.globalAlpha = this.opacity * s.alpha;
      ctx.beginPath();
      ctx.arc(s.dx, s.dy, s.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Coffee-powder lettering granules ("daily brew")
    for (const p of this.particles) {
      const pAlpha = Math.min(1, Math.max(0, (localTime - p.delay) * 2.2));
      if (pAlpha <= 0) continue;

      // Soft granule shadow
      ctx.globalAlpha = this.opacity * pAlpha * 0.22;
      ctx.fillStyle = '#1B0F0A';
      ctx.beginPath();
      ctx.arc(p.dx + 1.2, p.dy + 1.5, p.size, 0, Math.PI * 2);
      ctx.fill();

      // Actual coffee powder particle
      ctx.globalAlpha = this.opacity * pAlpha * (p.edge ? 0.76 : 0.95);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.dx, p.dy, p.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Small tagline beneath powder lettering
    if (localTime > 0.35) {
      ctx.globalAlpha = this.opacity * Math.min(1, (localTime - 0.35) * 2);
      ctx.fillStyle = '#6E3F28';
      ctx.textAlign = 'center';
      ctx.font = `500 ${Math.max(8, Math.round(r * 0.052))}px "DM Mono", monospace`;
      ctx.fillText('SLOW STEEPED · EVERYDAY RITUAL', 0, r * 0.49);
    }

    // Scatter puff during gravity drop
    for (const sp of this.powderScatter) {
      if (sp.alpha <= 0) continue;
      ctx.globalAlpha = sp.alpha;
      ctx.fillStyle = '#442416';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

/**
 * Computes organic bean-made coffee cup & saucer coordinates scaled to the viewport.
 */
export class BeanCupReveal {
  constructor() {
    this.targets = [];
    this.cupCenter = { x: 0, y: 0, scale: 1 };
    this.aromaPhase = 0;
    this.tiltAngle = 0;
    this.cremaRipple = 0;
  }

  buildTargets(width, height) {
    const mobile = width <= 900;
    const cx = mobile ? width * 0.5 : width * 0.34;
    const cy = mobile ? height * 0.64 : height * 0.52;
    const scale = Math.min(width / (mobile ? 430 : 1280), height / 760) * (mobile ? 1.02 : 1.18);
    this.cupCenter = { x: cx, y: cy, scale };

    const pts = [];
    const pushPoint = (lx, ly, rScale = 1, angle = null, layer = 1) => {
      pts.push({
        lx,
        ly,
        x: cx + lx * scale,
        y: cy + ly * scale,
        rScale,
        angle: angle ?? (Math.random() - 0.5) * Math.PI,
        layer
      });
    };

    // 1. Saucer arc made of layered beans
    for (let i = 0; i < 28; i++) {
      const t = (i / 27) * Math.PI;
      const x = Math.cos(t) * 188;
      const y = 132 + Math.sin(t) * 28;
      pushPoint(x, y, 0.92, t - Math.PI / 2, 0.9);
      if (i % 2 === 0) pushPoint(x * 0.9, y - 9, 0.85, t - Math.PI / 2 + 0.2, 0.95);
    }

    // 2. Cup body packed organically with overlapping beans
    const rows = 9;
    for (let row = 0; row < rows; row++) {
      const v = row / (rows - 1); // 0 = rim, 1 = base
      const y = -74 + v * 195;
      const halfW = 144 - Math.pow(v, 1.35) * 62;
      const cols = Math.max(5, Math.round((halfW * 2) / 24));
      for (let col = 0; col < cols; col++) {
        const u = cols === 1 ? 0 : (col / (cols - 1)) * 2 - 1;
        const x = u * halfW + (Math.random() - 0.5) * 9;
        const curveY = y + Math.sqrt(Math.max(0, 1 - u * u * 0.7)) * 16 + (Math.random() - 0.5) * 7;
        // Leave top-center opening slightly open so the espresso crema surface glows inside
        if (row <= 1 && Math.abs(u) < 0.72) continue;
        pushPoint(x, curveY, 0.95 + Math.random() * 0.28, (Math.random() - 0.5) * 1.4, 1 + (row % 2) * 0.12);
      }
    }

    // 3. Top elliptical cup rim made of tightly aligned beans
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      const rx = Math.cos(a) * 144;
      const ry = -78 + Math.sin(a) * 34;
      pushPoint(rx, ry, 0.84, a + Math.PI / 2, 1.18);
    }

    // 4. Sculpted Handle on right side
    for (let i = 0; i < 16; i++) {
      const a = -Math.PI * 0.45 + (i / 15) * Math.PI * 0.95;
      const hx = 132 + Math.cos(a) * 64;
      const hy = 8 + Math.sin(a) * 68;
      pushPoint(hx, hy, 0.88, a, 1.05);
    }

    // 5. Playful scattered beans resting on tabletop around saucer
    const scatterCoords = [
      [-210, 148], [-175, 174], [-235, 118], [198, 152], [232, 128], [150, 180], [-95, 190], [68, 192]
    ];
    for (const [sx, sy] of scatterCoords) {
      pushPoint(sx, sy, 0.82 + Math.random() * 0.22, Math.random() * Math.PI, 0.85);
    }

    this.targets = pts;
    return pts;
  }

  drawEspressoAndAroma(ctx, revealAlpha, time, pointerDelta) {
    if (revealAlpha <= 0.02) return;
    const { x: cx, y: cy, scale } = this.cupCenter;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.tiltAngle);
    ctx.scale(scale, scale);
    ctx.globalAlpha = revealAlpha;

    // Espresso surface inside bean rim
    ctx.save();
    ctx.translate(0, -78);
    ctx.beginPath();
    ctx.ellipse(0, 0, 134, 29, 0, 0, Math.PI * 2);
    const espGrad = ctx.createRadialGradient(-24 + pointerDelta.x * 16, -4 + pointerDelta.y * 6, 8, 0, 0, 136);
    espGrad.addColorStop(0, '#D8955A');
    espGrad.addColorStop(0.28, '#9A542B');
    espGrad.addColorStop(0.62, '#4A2212');
    espGrad.addColorStop(1, '#200E07');
    ctx.fillStyle = espGrad;
    ctx.fill();

    // Subtle crema swirl rings
    ctx.clip();
    const ripple = Math.sin(time * 2.2 + this.cremaRipple) * 3;
    ctx.strokeStyle = 'rgba(245, 207, 160, 0.34)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(-10 + ripple, -1, 78, 15, -0.05, 0.2, Math.PI * 1.4);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 234, 204, 0.22)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(18 - ripple * 0.6, 3, 46, 9, 0.1, 0, Math.PI * 1.3);
    ctx.stroke();
    ctx.restore();

    // Animated rising coffee aroma wisps
    for (let w = 0; w < 4; w++) {
      const offset = (w - 1.5) * 44;
      const phase = time * 1.4 + w * 1.3;
      ctx.beginPath();
      for (let s = 0; s <= 18; s++) {
        const p = s / 18;
        const ay = -102 - p * 115;
        const ax = offset + Math.sin(p * 4.5 - phase) * (10 + p * 14);
        if (s === 0) ctx.moveTo(ax, ay);
        else ctx.lineTo(ax, ay);
      }
      const aromaGrad = ctx.createLinearGradient(0, -102, 0, -218);
      aromaGrad.addColorStop(0, 'rgba(110, 63, 40, 0)');
      aromaGrad.addColorStop(0.35, 'rgba(110, 63, 40, 0.24)');
      aromaGrad.addColorStop(1, 'rgba(110, 63, 40, 0)');
      ctx.strokeStyle = aromaGrad;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    ctx.restore();
  }
}

/**
 * Orchestrates the entire 4-phase Opening Universe -> Powder Reveal -> Gravity Drop -> Bean Cup
 * with lightweight 2D physics and pointer interactivity.
 */
export class BeanPhysics {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sprites = createBeanSpriteAtlas();
    this.powder = new CoffeePowderReveal();
    this.cupReveal = new BeanCupReveal();
    this.callbacks = callbacks;

    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.isMobile = window.matchMedia('(max-width: 768px)').matches;
    this.beans = [];
    this.width = 0;
    this.height = 0;
    this.dpr = 1;

    this.pointer = { x: -9999, y: -9999, nx: 0, ny: 0 };
    this.phase = this.reducedMotion ? 'cup' : 'universe'; // universe | powder | drop | cup
    this.phaseTime = 0;
    this.globalTime = 0;
    this.cupAlpha = this.reducedMotion ? 1 : 0;
    this.cupTilt = 0;
    this.rafId = 0;
    this.isVisible = true;
    this.lastFrame = performance.now();

    this.init();
  }

  init() {
    this.resize();
    window.addEventListener('resize', () => this.resize());

    if (!this.reducedMotion) {
      window.addEventListener('pointermove', (e) => {
        const rect = this.canvas.getBoundingClientRect();
        this.pointer.x = e.clientX - rect.left;
        this.pointer.y = e.clientY - rect.top;
        this.pointer.nx = (e.clientX / window.innerWidth - 0.5) * 2;
        this.pointer.ny = (e.clientY / window.innerHeight - 0.5) * 2;
      }, { passive: true });
    }

    const io = new IntersectionObserver(
      entries => {
        this.isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 }
    );
    io.observe(this.canvas);

    this.loop(performance.now());
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.width = Math.max(320, Math.floor(rect.width));
    this.height = Math.max(480, Math.floor(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2);

    this.canvas.width = this.width * this.dpr;
    this.canvas.height = this.height * this.dpr;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this.powder.build(this.width, this.height);
    const cupTargets = this.cupReveal.buildTargets(this.width, this.height);
    this.populateBeans(cupTargets);
  }

  populateBeans(cupTargets) {
    const W = this.width;
    const H = this.height;
    const mobile = W < 768;
    const spacing = mobile ? 56 : 54;
    const cols = Math.ceil(W / spacing) + 1;
    const rows = Math.ceil(H / spacing) + 1;
    const list = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const bx = (c + 0.25 + Math.random() * 0.55) * spacing;
        const by = (r + 0.25 + Math.random() * 0.55) * spacing;
        const radius = (mobile ? 15 : 18) + Math.random() * (mobile ? 10 : 14);
        list.push({
          homeX: bx,
          homeY: by,
          x: bx,
          y: by,
          vx: 0,
          vy: 0,
          radius,
          baseRadius: radius,
          angle: Math.random() * Math.PI * 2,
          angVel: 0,
          sprite: this.sprites[Math.floor(Math.random() * this.sprites.length)],
          depth: 0.82 + Math.random() * 0.42,
          elevation: 1 + Math.random() * 3,
          cupTarget: null,
          settled: false
        });
      }
    }

    // Shuffle and assign cup targets so beans morph organically from their screen spots
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }

    for (let i = 0; i < cupTargets.length; i++) {
      if (i < list.length) {
        list[i].cupTarget = cupTargets[i];
      } else {
        const t = cupTargets[i];
        list.push({
          homeX: Math.random() * W,
          homeY: -40 - Math.random() * 120,
          x: Math.random() * W,
          y: -40 - Math.random() * 120,
          vx: 0,
          vy: 0,
          radius: 17 * t.rScale,
          baseRadius: 17 * t.rScale,
          angle: t.angle,
          angVel: 0,
          sprite: this.sprites[i % this.sprites.length],
          depth: t.layer,
          elevation: 2,
          cupTarget: t,
          settled: false
        });
      }
    }

    if (this.reducedMotion) {
      for (const b of list) {
        if (b.cupTarget) {
          b.x = b.cupTarget.x;
          b.y = b.cupTarget.y;
          b.angle = b.cupTarget.angle;
          b.radius = 17 * b.cupTarget.rScale * this.cupReveal.cupCenter.scale;
          b.depth = b.cupTarget.layer;
        } else {
          b.y = H + 200; // Hide extra ambient beans cleanly
        }
      }
      this.callbacks.onPhaseChange?.('cup');
    }

    this.beans = list;
  }

  replay() {
    if (this.reducedMotion) return;
    this.phase = 'universe';
    this.phaseTime = 0;
    this.cupAlpha = 0;
    this.cupTilt = 0;
    this.powder.build(this.width, this.height);
    const cupTargets = this.cupReveal.buildTargets(this.width, this.height);
    this.populateBeans(cupTargets);
    this.callbacks.onPhaseChange?.('universe');
  }

  skipToCup() {
    if (this.phase === 'cup') return;
    if (this.phase === 'universe' || this.phase === 'powder') {
      this.triggerGravityDrop();
    }
  }

  triggerGravityDrop() {
    if (this.phase === 'drop' || this.phase === 'cup') return;
    this.phase = 'drop';
    this.phaseTime = 0;
    this.powder.triggerDrop();
    this.callbacks.onPhaseChange?.('drop');

    for (const b of this.beans) {
      const dx = b.x - this.width / 2;
      b.vx = dx * 0.014 + (Math.random() - 0.5) * 6.5;
      b.vy = -2 - Math.random() * 5.5;
      b.angVel = (Math.random() - 0.5) * 0.24;
      b.elevation = 6 + Math.random() * 10;
    }
  }

  setCupTilt(progress) {
    this.cupTilt = Math.max(0, Math.min(1, progress)) * 0.42;
    this.cupReveal.tiltAngle = this.cupTilt;
  }

  update(dt) {
    this.globalTime += dt;
    this.phaseTime += dt;
    const W = this.width;
    const H = this.height;
    const cx = W / 2;
    const cy = H / 2;
    const stepScale = Math.min(2.2, dt * 60);

    // Phase state machine
    if (this.phase === 'universe' && this.phaseTime > 0.85) {
      this.phase = 'powder';
      this.phaseTime = 0;
      this.callbacks.onPhaseChange?.('powder');
    } else if (this.phase === 'powder' && this.phaseTime > 2.35) {
      this.triggerGravityDrop();
    } else if (this.phase === 'drop' && this.phaseTime > 1.25) {
      this.phase = 'cup';
      this.phaseTime = 0;
      this.callbacks.onPhaseChange?.('cup');
    }

    if (this.phase === 'powder') {
      this.powder.update(dt, Math.min(1, this.phaseTime / 0.85));
    } else if (this.phase === 'drop') {
      this.powder.update(dt, 1);
    }

    if (this.phase === 'cup') {
      this.cupAlpha = Math.min(1, this.cupAlpha + 0.035 * stepScale);
    }

    const cupCx = this.cupReveal.cupCenter.x;
    const cupCy = this.cupReveal.cupCenter.y;
    const cupScale = this.cupReveal.cupCenter.scale;

    for (const b of this.beans) {
      if (this.phase === 'universe' || this.phase === 'powder') {
        // Gentle parallax + pointer repulsion
        const parX = this.pointer.nx * 14 * (b.depth - 0.8);
        const parY = this.pointer.ny * 10 * (b.depth - 0.8);
        let tx = b.homeX + parX;
        let ty = b.homeY + parY;

        // Push beans away from emerging central powder circle
        if (this.phase === 'powder' && this.powder.radius > 4) {
          const dx = tx - cx;
          const dy = ty - cy;
          const dist = Math.hypot(dx, dy) || 1;
          const clearR = this.powder.radius + b.radius * 0.9;
          if (dist < clearR) {
            const push = (clearR - dist) * 1.08;
            tx += (dx / dist) * push;
            ty += (dy / dist) * push;
          }
        }

        // Cursor physical parting ripple
        const pdx = b.x - this.pointer.x;
        const pdy = b.y - this.pointer.y;
        const pdist = Math.hypot(pdx, pdy);
        if (pdist < 115 && pdist > 0.1) {
          const force = (1 - pdist / 115) * 3.4;
          b.vx += (pdx / pdist) * force;
          b.vy += (pdy / pdist) * force;
          b.angVel += ((pdx - pdy) / 115) * 0.015;
        }

        b.vx += (tx - b.x) * 0.09 * stepScale;
        b.vy += (ty - b.y) * 0.09 * stepScale;
        b.vx *= 0.82;
        b.vy *= 0.82;
        b.x += b.vx * stepScale;
        b.y += b.vy * stepScale;
        b.angle += b.angVel * stepScale;
        b.angVel *= 0.9;
      } else if (this.phase === 'drop') {
        // Gravity fall + bounce
        b.vy += 0.65 * stepScale;
        b.x += b.vx * stepScale;
        b.y += b.vy * stepScale;
        b.angle += b.angVel * stepScale;

        // Floor bounce
        if (b.y > H - b.radius) {
          b.y = H - b.radius;
          b.vy *= -0.42;
          b.vx *= 0.86;
          b.angVel *= 0.82;
        }
        if (b.x < b.radius) { b.x = b.radius; b.vx *= -0.6; }
        if (b.x > W - b.radius) { b.x = W - b.radius; b.vx *= -0.6; }
      } else if (this.phase === 'cup') {
        if (b.cupTarget) {
          // Rotate target point with cupTilt when scrolling toward menu
          const ox = b.cupTarget.lx * cupScale;
          const oy = b.cupTarget.ly * cupScale;
          const cos = Math.cos(this.cupTilt);
          const sin = Math.sin(this.cupTilt);
          const rx = cupCx + ox * cos - oy * sin;
          const ry = cupCy + ox * sin + oy * cos;

          // Subtle cursor hover ripple on bean cup
          let pushX = 0;
          let pushY = 0;
          const pdx = b.x - this.pointer.x;
          const pdy = b.y - this.pointer.y;
          const pdist = Math.hypot(pdx, pdy);
          if (pdist < 85 && pdist > 0.1) {
            const f = (1 - pdist / 85) * 10;
            pushX = (pdx / pdist) * f;
            pushY = (pdy / pdist) * f;
          }

          b.x += (rx + pushX - b.x) * 0.11 * stepScale;
          b.y += (ry + pushY - b.y) * 0.11 * stepScale;

          const targetAngle = b.cupTarget.angle + this.cupTilt;
          b.angle += (targetAngle - b.angle) * 0.11 * stepScale;

          const targetR = 16.5 * b.cupTarget.rScale * cupScale;
          b.radius += (targetR - b.radius) * 0.1 * stepScale;
          b.depth = b.cupTarget.layer;
          b.elevation += (2.4 - b.elevation) * 0.08 * stepScale;
        } else {
          // Non-cup beans drop gracefully below viewport
          b.vy += 0.55 * stepScale;
          b.y += b.vy * stepScale;
          b.x += b.vx * stepScale;
          b.angle += b.angVel * stepScale;
        }
      }
    }
  }

  draw() {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;

    // Warm ivory tactile paper background
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.46, 20, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    bg.addColorStop(0, '#FFFBF4');
    bg.addColorStop(0.65, '#FAF3E8');
    bg.addColorStop(1, '#EFE2CE');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle paper tabletop coffee-ring watermark in cup phase
    if (this.cupAlpha > 0.02) {
      const { x: cx, y: cy, scale } = this.cupReveal.cupCenter;
      ctx.save();
      ctx.globalAlpha = this.cupAlpha * 0.13;
      ctx.strokeStyle = '#9E613B';
      ctx.lineWidth = 4 * scale;
      ctx.beginPath();
      ctx.ellipse(cx + 26 * scale, cy + 135 * scale, 185 * scale, 36 * scale, -0.04, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Sort beans by depth layer so overlapping shadows look physically layered
    const visibleBeans = this.beans.filter(b => b.y < H + 80 && b.y > -140);
    visibleBeans.sort((a, b) => a.depth - b.depth);

    // Draw espresso surface & aroma BEFORE top rim beans so rim beans wrap around espresso cleanly
    if (this.phase === 'cup') {
      const backBeans = visibleBeans.filter(b => !b.cupTarget || b.depth <= 1.08);
      for (const b of backBeans) {
        drawBeanSprite(ctx, b.sprite, b.x, b.y, b.radius, b.angle, b.elevation);
      }
      this.cupReveal.drawEspressoAndAroma(ctx, this.cupAlpha, this.globalTime, {
        x: this.pointer.nx,
        y: this.pointer.ny
      });
      const frontBeans = visibleBeans.filter(b => b.cupTarget && b.depth > 1.08);
      for (const b of frontBeans) {
        drawBeanSprite(ctx, b.sprite, b.x, b.y, b.radius, b.angle, b.elevation);
      }
    } else {
      for (const b of visibleBeans) {
        drawBeanSprite(ctx, b.sprite, b.x, b.y, b.radius, b.angle, b.elevation);
      }
    }

    // Draw central Coffee Powder Reveal dish & lettering
    if (this.phase === 'powder' || this.phase === 'drop') {
      this.powder.draw(ctx, W / 2, H / 2, this.phase === 'powder' ? this.phaseTime : 2);
    }
  }

  loop(now) {
    this.rafId = requestAnimationFrame((t) => this.loop(t));
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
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
