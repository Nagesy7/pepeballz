// Virtual joystick maths (pure, unit-testable). The stick is a fixed on-screen circle; no D-pad.
export const DEADZONE = 0.15; // fraction of the stick radius that reads as "centred"
// dx,dy: finger offset from the stick centre (px). R: stick radius (px). Returns {x,y,mag,knobX,knobY}; x,y are -1..1.
// Radial dead zone, rescaled so movement ramps up from 0 at the dead-zone edge to 1 at the rim (no jump when it engages).
export function stickVec(dx, dy, R, dz = DEADZONE) {
  const m = Math.hypot(dx, dy), k = m > R ? R / m : 1, kx = dx * k, ky = dy * k;
  if (!(R > 0)) return { x: 0, y: 0, mag: 0, knobX: 0, knobY: 0 };
  const raw = Math.min(1, m / R);
  if (raw <= dz) return { x: 0, y: 0, mag: 0, knobX: kx, knobY: ky };
  const s = Math.min(1, (raw - dz) / (1 - dz)), nx = m ? dx / m : 0, ny = m ? dy / m : 0;
  return { x: nx * s, y: ny * s, mag: s, knobX: kx, knobY: ky };
}
