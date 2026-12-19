const curves = new Map<number, (progress: number) => number>();

/**
 * A damped spring as an ease: `bounce` 0 settles without overshooting, 0.4 swings clearly.
 * The curve ends exactly at 1, so a tween needs no extra settling.
 */
export function spring(bounce = 0): (progress: number) => number {
  const known = curves.get(bounce);
  if (known) return known;
  const damping = 1 - bounce;
  let curve: (progress: number) => number;
  if (damping >= 0.999) {
    curve = (p) => (p >= 1 ? 1 : 1 - (1 + 9.2 * p) * Math.exp(-9.2 * p));
  } else {
    const decay = 6.9;
    const frequency = (decay * Math.sqrt(1 - damping * damping)) / damping;
    curve = (p) =>
      p >= 1 ? 1 : 1 - Math.exp(-decay * p) * (Math.cos(frequency * p) + (decay / frequency) * Math.sin(frequency * p));
  }
  curves.set(bounce, curve);
  return curve;
}
