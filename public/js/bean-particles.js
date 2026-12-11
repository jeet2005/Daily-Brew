import { createRealisticBeanCollection, drawRealisticBean } from './bean-sprites.js';

/**
 * Pooled Every-Click Coffee Physics System.
 * Reuses a fixed pool of 84 realistic coffee-bean rigid particles with mass, inertia,
 * gravity, bean-to-bean collisions, floor bounce, and natural settling.
 */
export class BeanParticleSystem {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sprites = createRealisticBeanCollection(14);
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.poolSize = 84;
    this.pool = Array.from({ length: this.poolSize }, () => ({ active: false }));
    this.cupSpillBeans = [];
    this.rafId = 0;
    this.lastFrame = performance.now();

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = this.w * dpr;
    this.canvas.height = this.h * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  acquire() {
    for (let i = 0; i < this.poolSize; i++) {
      if (!this.pool[i].active) return this.pool[i];
    }
    // Recycle oldest settling particle
    let oldest = this.pool[0];
    for (let i = 1; i < this.poolSize; i++) {
      if (this.pool[i].life > oldest.life) oldest = this.pool[i];
    }
    return oldest;
  }

  ensureRunning() {
    if (this.rafId || this.reducedMotion) return;
    this.lastFrame = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.045, (now - this.lastFrame) / 1000);
      this.lastFrame = now;
      if (this.updateAndDraw(dt)) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.ctx.clearRect(0, 0, this.w, this.h);
        this.rafId = 0;
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  /**
   * Logo click: beans slide & roll organically toward a loose cluster around the logo mark.
   */
  gatherCircle(x, y, count = 12) {
    if (this.reducedMotion) return;
    for (let i = 0; i < count; i++) {
      const p = this.acquire();
      const ang = Math.random() * Math.PI * 2;
      const dist = 55 + Math.random() * 85;
      p.active = true;
      p.mode = 'gather';
      p.x = x + Math.cos(ang) * dist;
      p.y = y + Math.sin(ang) * dist;
      p.tx = x + Math.cos(ang + 0.4) * (24 + Math.random() * 14);
      p.ty = y + Math.sin(ang + 0.4) * (24 + Math.random() * 14);
      p.vx = (Math.random() - 0.5) * 2;
      p.vy = (Math.random() - 0.5) * 2;
      p.scale = 0.24 + Math.random() * 0.12;
      p.radius = 24 * p.scale;
      p.mass = 0.7 + p.scale;
      p.rot = Math.random() * Math.PI * 2;
      p.rotVel = (Math.random() - 0.5) * 0.12;
      p.restitution = 0.35;
      p.life = -i * 0.015;
      p.maxLife = 1.35 + Math.random() * 0.35;
      p.sprite = this.sprites[Math.floor(Math.random() * this.sprites.length)];
    }
    this.ensureRunning();
  }

  /**
   * Menu / Product / Section click: asymmetric tumbling spill with varied energy, weight & bounce.
   */
  scatter(x, y, count = 12) {
    if (this.reducedMotion) return;
    const baseBias = (Math.random() - 0.5) * 2.2;
    for (let i = 0; i < count; i++) {
      // Leave a few staggered/delayed so movement isn't synchronized
      const p = this.acquire();
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * 4.8;
      p.active = true;
      p.mode = 'physics';
      p.x = x + (Math.random() - 0.5) * 22;
      p.y = y + (Math.random() - 0.5) * 18;
      p.vx = Math.cos(ang) * spd + baseBias;
      p.vy = Math.sin(ang) * spd - (1.2 + Math.random() * 2.6);
      p.gravity = 0.26 + Math.random() * 0.08;
      p.scale = 0.24 + Math.random() * 0.14;
      p.radius = 24 * p.scale;
      p.mass = 0.65 + p.scale * 1.3;
      p.rot = Math.random() * Math.PI * 2;
      p.rotVel = (Math.random() - 0.5) * 0.22;
      p.restitution = 0.28 + Math.random() * 0.22;
      p.life = -Math.random() * 0.09;
      p.maxLife = 1.55 + Math.random() * 0.6;
      p.sprite = this.sprites[Math.floor(Math.random() * this.sprites.length)];
    }
    this.ensureRunning();
  }

  /**
   * Add to cup: beans tumble upward with varied arcs into the header cup cart.
   */
  jumpToCart(fromX, fromY, toX, toY, count = 8) {
    if (this.reducedMotion) return;
    for (let i = 0; i < count; i++) {
      const p = this.acquire();
      p.active = true;
      p.mode = 'arc';
      p.sx = fromX + (Math.random() - 0.5) * 24;
      p.sy = fromY + (Math.random() - 0.5) * 14;
      p.x = p.sx;
      p.y = p.sy;
      p.tx = toX + (Math.random() - 0.5) * 8;
      p.ty = toY;
      p.vx = 0;
      p.vy = 0;
      p.arcHeight = 75 + Math.random() * 95;
      p.scale = 0.24 + Math.random() * 0.11;
      p.radius = 24 * p.scale;
      p.mass = 0.8;
      p.rot = Math.random() * Math.PI * 2;
      p.rotVel = (Math.random() - 0.5) * 0.26;
      p.life = -i * 0.035;
      p.maxLife = 0.58 + Math.random() * 0.14;
      p.sprite = this.sprites[Math.floor(Math.random() * this.sprites.length)];
    }
    this.ensureRunning();
  }

  /**
   * Remove from cup: beans spill and bounce downward out of the cart.
   */
  fallOut(x, y, count = 8) {
    if (this.reducedMotion) return;
    for (let i = 0; i < count; i++) {
      const p = this.acquire();
      p.active = true;
      p.mode = 'physics';
      p.x = x + (Math.random() - 0.5) * 26;
      p.y = y;
      p.vx = (Math.random() - 0.5) * 3.8;
      p.vy = 0.8 + Math.random() * 2.2;
      p.gravity = 0.34;
      p.scale = 0.25 + Math.random() * 0.12;
      p.radius = 24 * p.scale;
      p.mass = 0.8 + p.scale;
      p.rot = Math.random() * Math.PI * 2;
      p.rotVel = (Math.random() - 0.5) * 0.24;
      p.restitution = 0.34;
      p.life = -i * 0.025;
      p.maxLife = 1.5 + Math.random() * 0.4;
      p.sprite = this.sprites[Math.floor(Math.random() * this.sprites.length)];
    }
    this.ensureRunning();
  }

  /**
   * Cup click: transfers all real cup beans directly onto the full-viewport physics layer
   * so they spill edge-to-edge across the entire page without bouncing inside a small div.
   */
  spillFullPage(exportedBeans = []) {
    if (this.reducedMotion || !Array.isArray(exportedBeans) || !exportedBeans.length) return;
    for (const b of exportedBeans) {
      this.cupSpillBeans.push({
        x: b.x,
        y: b.y,
        vx: b.vx,
        vy: b.vy,
        rot: b.rot,
        rotVel: b.rotVel,
        scale: b.scale,
        sprite: b.sprite,
        life: 0,
        maxLife: 2.3 + Math.random() * 0.9
      });
    }
    this.ensureRunning();
  }

  /**
   * Brew Buddy interaction: playful asymmetric tumble around the mascot.
   */
  orbit(x, y, radius = 84, count = 9) {
    if (this.reducedMotion) return;
    for (let i = 0; i < count; i++) {
      const p = this.acquire();
      const ang = Math.random() * Math.PI * 2;
      p.active = true;
      p.mode = 'physics';
      p.x = x + Math.cos(ang) * (radius * 0.65);
      p.y = y + Math.sin(ang) * (radius * 0.55);
      p.vx = Math.cos(ang) * (1.8 + Math.random() * 2.6);
      p.vy = Math.sin(ang) * (1.2 + Math.random() * 2.2) - 1.8;
      p.gravity = 0.22;
      p.scale = 0.24 + Math.random() * 0.11;
      p.radius = 24 * p.scale;
      p.mass = 0.8;
      p.rot = Math.random() * Math.PI * 2;
      p.rotVel = (Math.random() - 0.5) * 0.18;
      p.restitution = 0.35;
      p.life = -Math.random() * 0.08;
      p.maxLife = 1.35 + Math.random() * 0.4;
      p.sprite = this.sprites[Math.floor(Math.random() * this.sprites.length)];
    }
    this.ensureRunning();
  }

  updateAndDraw(dt) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);
    const step = Math.min(1.8, dt * 60);
    let anyActive = false;

    const physList = [];

    for (const p of this.pool) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      anyActive = true;
      if (p.life < 0) continue;

      if (p.mode === 'arc') {
        const t = p.life / p.maxLife;
        const ease = 1 - Math.pow(1 - t, 2);
        p.x = p.sx + (p.tx - p.sx) * ease;
        p.y = p.sy + (p.ty - p.sy) * ease - Math.sin(t * Math.PI) * p.arcHeight;
        p.rot += p.rotVel * step;
      } else if (p.mode === 'gather') {
        p.vx += (p.tx - p.x) * 0.06 * step;
        p.vy += (p.ty - p.y) * 0.06 * step;
        p.vx *= 0.85;
        p.vy *= 0.85;
        p.x += p.vx * step;
        p.y += p.vy * step;
        p.rot += p.rotVel * step;
        p.rotVel *= 0.94;
      } else {
        p.vy += p.gravity * step;
        p.x += p.vx * step;
        p.y += p.vy * step;
        p.rot += p.rotVel * step;
        p.vx *= 0.99;
        p.rotVel *= 0.96;

        const floorY = this.h - p.radius * 0.8;
        if (p.y > floorY) {
          p.y = floorY;
          if (Math.abs(p.vy) > 0.7) {
            p.vy *= -p.restitution;
            p.vx *= 0.86;
            p.rotVel += p.vx * 0.02;
          } else {
            p.vy = 0;
            p.vx *= 0.82;
          }
        }
        physList.push(p);
      }
    }

    // Light collision resolution among active physical particles
    for (let i = 0; i < physList.length; i++) {
      const a = physList[i];
      for (let j = i + 1; j < physList.length; j++) {
        const b = physList[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = (a.radius + b.radius) * 0.85;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minDist * minDist || d2 < 0.001) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const ov = (minDist - d) * 0.5;
        a.x -= nx * ov;
        a.y -= ny * ov;
        b.x += nx * ov;
        b.y += ny * ov;
        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const vn = rvx * nx + rvy * ny;
        if (vn < 0) {
          const imp = -0.65 * vn;
          a.vx -= imp * nx;
          a.vy -= imp * ny;
          b.vx += imp * nx;
          b.vy += imp * ny;
        }
      }
    }

    for (const p of this.pool) {
      if (!p.active || p.life < 0) continue;
      const t = p.life / p.maxLife;
      // Settle smoothly before fading gently near the very end of lifespan
      const alpha = t < 0.08 ? t / 0.08 : t > 0.76 ? Math.max(0, (1 - t) / 0.24) : 1;
      drawRealisticBean(ctx, p.sprite, p.x, p.y, p.scale, p.rot, alpha);
    }

    // Full-page cup spill beans (gravity, full-viewport floor bounce, never returning)
    const g = 1480;
    for (let i = this.cupSpillBeans.length - 1; i >= 0; i--) {
      const b = this.cupSpillBeans[i];
      b.life += dt;
      if (b.life >= b.maxLife) {
        this.cupSpillBeans.splice(i, 1);
        continue;
      }
      anyActive = true;
      b.vy += g * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.rotVel * dt;

      const floorY = this.h - 14;
      if (b.y > floorY) {
        b.y = floorY;
        if (Math.abs(b.vy) > 65) {
          b.vy *= -0.4;
          b.vx *= 0.84;
          b.rotVel *= 0.78;
        } else {
          b.vy = 0;
          b.vx *= 0.9;
          b.rotVel *= 0.82;
        }
      }

      const fadeStart = b.maxLife - 0.65;
      const alpha = b.life > fadeStart ? Math.max(0, 1 - (b.life - fadeStart) / 0.65) : 1;
      drawRealisticBean(ctx, b.sprite, b.x, b.y, b.scale, b.rot, alpha);
    }

    return anyActive;
  }
}
