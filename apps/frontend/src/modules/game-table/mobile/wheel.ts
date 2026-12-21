/** Degrees above the horizontal line left of the button; the ring's entries lie between `LOW` and `HIGH`. */
const LOW = 3;
const HIGH = 87;

/** How far a ring with so many entries turns, in degrees. */
export const turnLimit = (count: number, step: number): number => Math.max(0, (count - 1) * step - (HIGH - LOW));

/** Where an entry of a ring stands from the button's centre: the first on top, the others down to the left. */
export function placeOnRing(index: number, options: { radius: number; step: number; turned: number }) {
  const angle = HIGH - index * options.step + options.turned;
  const radians = (angle * Math.PI) / 180;
  return {
    x: -options.radius * Math.cos(radians),
    y: -options.radius * Math.sin(radians),
    visible: angle > LOW - 5 && angle < HIGH + 5,
  };
}

/** The turn that brings an entry into sight, as close to the present one as possible. */
export function turnToShow(index: number, step: number, turned: number, count: number): number {
  const angle = HIGH - index * step + turned;
  const next = angle < LOW ? turned + (LOW - angle) : angle > HIGH ? turned - (angle - HIGH) : turned;
  return Math.min(Math.max(next, 0), turnLimit(count, step));
}

/** The angle of a point around the button's centre, in degrees above the horizontal line to its left. */
export const angleOf = (dx: number, dy: number): number => (Math.atan2(-dy, -dx) * 180) / Math.PI;
