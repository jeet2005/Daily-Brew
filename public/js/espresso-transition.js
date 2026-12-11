/**
 * Section 5: Espresso Split Transition.
 * Tilts the bean cup on scroll and animates an organic SVG espresso liquid pour
 * that spreads and splits across the viewport to reveal the Interactive Coffee Menu.
 */
export class EspressoTransition {
  constructor({ sectionEl, svgEl, streamPath, puddlePath, cremaPath, droplets, beanPhysics }) {
    this.sectionEl = sectionEl;
    this.svgEl = svgEl;
    this.streamPath = streamPath;
    this.puddlePath = puddlePath;
    this.cremaPath = cremaPath;
    this.droplets = droplets || [];
    this.beanPhysics = beanPhysics;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  update(progress) {
    const p = Math.max(0, Math.min(1, progress));
    // Tilt the bean-made coffee cup
    this.beanPhysics?.setCupTilt(p);

    if (this.reducedMotion || !this.streamPath || !this.puddlePath) return;

    // 1. Pouring espresso stream stretching from cup rim downward
    const pour = Math.min(1, p * 1.65);
    const streamTopY = 22 + p * 16;
    const streamBottomY = 22 + pour * 198;
    const streamWidth = 6 + Math.sin(pour * Math.PI) * 18;
    const curveX = 240 + p * 68;

    this.streamPath.setAttribute(
      'd',
      `M ${curveX - streamWidth * 0.4} ${streamTopY} Q ${curveX + 24} ${(streamTopY + streamBottomY) * 0.5}, ${curveX - streamWidth} ${streamBottomY} L ${curveX + streamWidth} ${streamBottomY} Q ${curveX + 34} ${(streamTopY + streamBottomY) * 0.5}, ${curveX + streamWidth * 0.4} ${streamTopY} Z`
    );
    this.streamPath.style.opacity = p > 0.04 ? String(Math.min(1, p * 3)) : '0';

    // 2. Spreading & splitting espresso puddle curve along bottom transition edge
    const spread = Math.max(0, (p - 0.15) / 0.85);
    const h1 = 220 - spread * 95;
    const splitDip = 220 - spread * 35;
    const h2 = 220 - spread * 115;

    this.puddlePath.setAttribute(
      'd',
      `M 0 220 L 0 ${h1} C 160 ${h1 - 28}, 290 ${splitDip + 22}, 480 ${splitDip} C 680 ${splitDip - 24}, 810 ${h2 - 25}, 1000 ${h2} L 1000 220 Z`
    );

    if (this.cremaPath) {
      this.cremaPath.setAttribute(
        'd',
        `M 0 ${h1 + 10} C 170 ${h1 - 14}, 300 ${splitDip + 32}, 480 ${splitDip + 12} C 670 ${splitDip - 10}, 820 ${h2 - 8}, 1000 ${h2 + 12}`
      );
      this.cremaPath.style.opacity = spread > 0.05 ? String(Math.min(0.8, spread * 1.4)) : '0';
    }

    // 3. Split espresso droplets drifting outward
    this.droplets.forEach((drop, idx) => {
      const s = Math.max(0, spread - idx * 0.08);
      drop.style.opacity = s > 0.05 ? '1' : '0';
      const tx = (idx % 2 === 0 ? -1 : 1) * s * (28 + idx * 14);
      const ty = -s * (18 + idx * 9);
      drop.setAttribute('transform', `translate(${tx.toFixed(1)}, ${ty.toFixed(1)}) scale(${(0.5 + s * 0.65).toFixed(2)})`);
    });
  }
}
