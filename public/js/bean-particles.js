import { createBeanSpriteAtlas, drawBeanSprite } from './bean-sprites.js';

/**
 * Global pooled particle system ("The Every-Click Coffee Physics System").
 * Reuses a fixed pool of 120 bean & espresso droplet objects — zero DOM creation.
 */
export class BeanParticleSystem {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sprites = createBeanSpriteAtlas();
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.poolSize = 120;
    this.pool = Array.from({ length: this.poolSize }, () => ({ active: false }));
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
    return this.pool[0];
  }

  ensureRunning() {
    if (this.rafId || this.reducedMotion) return;
    this.lastFrame = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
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
   * 1. Logo click: Beans gather into a neat circular ring around the logo mark.
   */
  gatherCircle(x, y, count = 16) {
    if (this.reducedMotion) return;
    for (let i = 0; i < count; i++) {
      const p = this.acquire();
      const ang = (i / count) * Math.PI * 2;
      const startR = 95 + Math.random() * 45;
      p.active = true;
      p.mode = 'ring';
      p.x = x + Math.cos(ang) * startR;
      p.y = y + Math.sin(ang) * startR;
      p.cx = x;
      p.cy = y;
      p.ang = ang;
      p.ringR = 34;
      p.vx = 0;
      p.vy = 0;
      p.radius = 7 + Math.random() * 4;
      p.rot = ang;
      p.rotVel = 0.08;
      p.life = 0;
      p.maxLife = 0.95;
      p.sprite = this.sprites[i % this.sprites.length];
    }
    this.ensureRunning();
  }

  /**
   * 2. Menu / Product / Section click: Short organic bean scattering burst.
   */
  scatter(x, y, count = 14, withEspresso = true) {
    if (this.reducedMotion) return;
    for (let i = 0; i < count; i++) {
      const p = this.acquire();
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.6 + Math.random() * 5.2;
      p.active = true;
      p.mode = withEspresso && i % 3 === 0 ? 'drop' : 'bean';
      p.x = x;
      p.y = y;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd - 2.4;
      p.gravity = 0.24;
      p.radius = p.mode === 'drop' ? 4 + Math.random() * 4 : 6.5 + Math.random() * 4.5;
      p.rot = Math.random() * Math.PI * 2;
      p.rotVel = (Math.random() - 0.5) * 0.22;
      p.life = 0;
      p.maxLife = 0.75 + Math.random() * 0.3;
      p.sprite = this.sprites[i % this.sprites.length];
    }
    this.ensureRunning();
  }

  /**
   * 3. Add to cart: Beans arc playfully into the header cart coffee cup!
   */
  jumpToCart(fromX, fromY, toX, toY, count = 9) {
    if (this.reducedMotion) return;
    for (let i = 0; i < count; i++) {
      const p = this.acquire();
      p.active = true;
      p.mode = 'arc';
      p.sx = fromX + (Math.random() - 0.5) * 26;
      p.sy = fromY + (Math.random() - 0.5) * 16;
      p.x = p.sx;
      p.y = p.sy;
      p.tx = toX;
      p.ty = toY;
      p.arcHeight = 90 + Math.random() * 80;
      p.radius = 7 + Math.random() * 4;
      p.rot = Math.random() * Math.PI * 2;
      p.rotVel = (Math.random() - 0.5) * 0.28;
      p.life = -i * 0.03;
      p.maxLife = 0.62;
      p.sprite = this.sprites[i % this.sprites.length];
    }
    this.ensureRunning();
  }

  /**
   * 4. Remove from cart: Beans tumble out downward.
   */
  fallOut(x, y, count = 10) {
    if (this.reducedMotion) return;
    for (let i = 0; i < count; i++) {
      const p = this.acquire();
      p.active = true;
      p.mode = 'bean';
      p.x = x + (Math.random() - 0.5) * 32;
      p.y = y;
      p.vx = (Math.random() - 0.5) * 4;
      p.vy = 1.2 + Math.random() * 2.5;
      p.gravity = 0.38;
      p.radius = 6.5 + Math.random() * 4;
      p.rot = Math.random() * Math.PI;
      p.rotVel = (Math.random() - 0.5) * 0.25;
      p.life = 0;
      p.maxLife = 0.78;
      p.sprite = this.sprites[i % this.sprites.length];
    }
    this.ensureRunning();
  }

  /**
   * 5. Brew Buddy hover/open: Beans orbit around the mascot character.
   */
  orbit(x, y, radius = 78, count = 12) {
    if (this.reducedMotion) return;
    for (let i = 0; i < count; i++) {
      const p = this.acquire();
      p.active = true;
      p.mode = 'orbit';
      p.cx = x;
      p.cy = y;
      p.ang = (i / count) * Math.PI * 2;
      p.ringR = radius + (i % 2) * 14;
      p.x = x + Math.cos(p.ang) * p.ringR;
      p.y = y + Math.sin(p.ang) * p.ringR;
      p.radius = 6.5 + Math.random() * 3.5;
      p.rot = p.ang;
      p.rotVel = 0.1;
      p.life = 0;
      p.maxLife = 1.25;
      p.sprite = this.sprites[i % this.sprites.length];
    }
    this.ensureRunning();
  }

  updateAndDraw(dt) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);
    let anyActive = false;
    const step = Math.min(2, dt * 60);

    for (const p of this.pool) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      anyActive = true;
      if (p.life < 0) continue; // Stagger delay

      const t = p.life / p.maxLife;
      const alpha = t < 0.15 ? t / 0.15 : Math.max(0, 1 - (t - 0.55) / 0.45);

      if (p.mode === 'arc') {
        const ease = 1 - Math.pow(1 - t, 2);
        p.x = p.sx + (p.tx - p.sx) * ease;
        p.y = p.sy + (p.ty - p.sy) * ease - Math.sin(t * Math.PI) * p.arcHeight;
        p.rot += p.rotVel * step;
      } else if (p.mode === 'ring') {
        p.ang += 0.06 * step;
        const tx = p.cx + Math.cos(p.ang) * p.ringR;
        const ty = p.cy + Math.sin(p.ang) * p.ringR;
        p.x += (tx - p.x) * 0.16 * step;
        p.y += (ty - p.y) * 0.16 * step;
        p.rot += p.rotVel * step;
      } else if (p.mode === 'orbit') {
        p.ang += 0.075 * step;
        p.x = p.cx + Math.cos(p.ang) * p.ringR;
        p.y = p.cy + Math.sin(p.ang) * (p.ringR * 0.86);
        p.rot += p.rotVel * step;
      } else {
        p.vy += p.gravity * step;
        p.x += p.vx * step;
        p.y += p.vy * step;
        p.rot += p.rotVel * step;
      }

      if (p.mode === 'drop') {
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        ctx.fillStyle = '#3A1E12';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        drawBeanSprite(ctx, p.sprite, p.x, p.y, p.radius, p.rot, 4, alpha);
      }
    }

    return anyActive;
  }
}
