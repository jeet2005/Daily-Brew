/**
 * Espresso Split Transition.
 * Tilts the Home Hero bean cup on scroll and animates an organic SVG espresso liquid curve
 * & droplets as the user scrolls from the Home Hero into the Interactive Coffee Menu.
 */
export class EspressoTransition {
  constructor({ puddlePath, cremaPath, droplets, homeCup }) {
    this.puddlePath = puddlePath;
    this.cremaPath = cremaPath;
    this.droplets = droplets || [];
    this.homeCup = homeCup;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  update(progress) {
    const p = Math.max(0, Math.min(1, progress));
    this.homeCup?.setTilt?.(p);

    if (this.reducedMotion || !this.puddlePath) return;

    const spread = Math.max(0, (p - 0.1) / 0.9);
    const h1 = 220 - spread * 90;
    const splitDip = 220 - spread * 38;
    const h2 = 220 - spread * 108;

    this.puddlePath.setAttribute(
      'd',
      `M 0 220 L 0 ${h1} C 160 ${h1 - 26}, 290 ${splitDip + 22}, 480 ${splitDip} C 680 ${splitDip - 24}, 810 ${h2 - 22}, 1000 ${h2} L 1000 220 Z`
    );

    if (this.cremaPath) {
      this.cremaPath.setAttribute(
        'd',
        `M 0 ${h1 + 10} C 170 ${h1 - 12}, 300 ${splitDip + 32}, 480 ${splitDip + 12} C 670 ${splitDip - 10}, 820 ${h2 - 6}, 1000 ${h2 + 12}`
      );
      this.cremaPath.style.opacity = spread > 0.05 ? String(Math.min(0.75, spread * 1.4)) : '0';
    }

    this.droplets.forEach((drop, idx) => {
      const s = Math.max(0, spread - idx * 0.08);
      drop.style.opacity = s > 0.05 ? '1' : '0';
      const tx = (idx % 2 === 0 ? -1 : 1) * s * (26 + idx * 12);
      const ty = -s * (16 + idx * 8);
      drop.setAttribute('transform', `translate(${tx.toFixed(1)}, ${ty.toFixed(1)}) scale(${(0.55 + s * 0.55).toFixed(2)})`);
    });
  }
}
