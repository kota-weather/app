// Where on the ground a tap was meant to land. Seen from the side, the land behind a summit starts one pixel
// above it, so a finger a hair too high would choose a place many kilometres away.
const REACH_PX = 18;
const STEP_PX = 2;
// How far the ground must jump at an edge, in pixels as wide as the ground just below it.
const JUMP = 20;

const metres = (a, b) => Math.hypot((a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180), a.lat - b.lat) * 111320;

// `groundAt(x, y)` gives { lng, lat }, or null for the sky. Looks down from the tap for the nearest edge of
// the land with something far behind it, and takes the edge. Without one the tap counts as it is.
export function aim(groundAt, { x, y }) {
  const at = groundAt(x, y);
  let above = at;
  for (let down = STEP_PX; down <= REACH_PX; down += STEP_PX) {
    const here = groundAt(x, y + down);
    const below = here && groundAt(x, y + down + STEP_PX);
    if (below) {
      if (!above) return here;
      // The narrower side, because the other one may already look past the edge.
      const wide = Math.min(...[-1, 1].map((side) => groundAt(x + side, y + down)).map((beside) => (beside ? metres(here, beside) : Infinity)));
      const jump = metres(above, here);
      // On ground that only runs away from the eye the steps grow evenly; at an edge one of them stands out.
      if (jump > JUMP * wide && jump > 5 * metres(here, below)) return here;
    }
    above = here;
  }
  return at;
}
