export type SurfaceType = 'tee' | 'fairway' | 'rough' | 'bunker' | 'green' | 'path' | 'water';

export const TEE_POS = { x: 0, z: 0 };
export const PIN_POS = { x: 20, z: -415.5 }; // ~416 yards from tee
export const HOLE_PAR = 4;
export const WATER_LEVEL = -1.6;
export const HOLE_RADIUS = 0.48; // slightly generous for fun gameplay

function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq));
  const cx = ax + t * vx;
  const cz = az + t * vz;
  return Math.hypot(px - cx, pz - cz);
}

/**
 * Computes the height of the island terrain at world coordinates (x, z) in yards.
 */
export function getTerrainHeight(x: number, z: number): number {
  // Distance from main course spine (controls island shape & ocean drop-off)
  const d1 = distToSegment(x, z, 0, 15, 6, -150);
  const d2 = distToSegment(x, z, 6, -150, 15, -280);
  const d3 = distToSegment(x, z, 15, -280, PIN_POS.x, PIN_POS.z - 10);
  const spineDist = Math.min(d1, d2, d3);

  // Island base elevation + gentle rolling hills
  let h = 2.6;
  h += Math.sin(x * 0.035) * Math.cos(z * 0.025) * 1.4;
  h += Math.sin(x * 0.07 + 1.2) * Math.sin(z * 0.05) * 0.6;

  // Flatten tee area smoothly
  const teeDist = Math.hypot(x - TEE_POS.x, z - TEE_POS.z);
  if (teeDist < 16) {
    const blend = Math.max(0, Math.min(1, (teeDist - 6) / 10));
    h = 3.2 * (1 - blend) + h * blend;
  }

  // Gentle elevated green with subtle slope (higher at back-right, lower front-left)
  const greenDist = Math.hypot(x - PIN_POS.x, z - PIN_POS.z);
  if (greenDist < 26) {
    const greenTarget = 3.4 + (x - PIN_POS.x) * 0.035 - (z - PIN_POS.z) * 0.025;
    const blend = Math.max(0, Math.min(1, (greenDist - 17) / 9));
    h = greenTarget * (1 - blend) + h * blend;
  }

  // Depress bunkers slightly
  const b1 = Math.hypot(x - (-4), z - (-392));
  if (b1 < 12) {
    h -= Math.max(0, (1 - b1 / 12)) * 1.1;
  }
  const b2 = Math.hypot(x - 35, z - (-235));
  if (b2 < 11) {
    h -= Math.max(0, (1 - b2 / 11)) * 1.0;
  }

  // Side hills on left/right of tee & fairway
  if (x < -28 && z > -220 && z < 30) {
    h += Math.min(5.5, (-28 - x) * 0.14);
  }

  // Drop off into ocean outside the island corridor
  if (spineDist > 68) {
    const drop = (spineDist - 68) * 0.22;
    h -= drop;
  }

  return h;
}

/**
 * Returns the surface type at (x, z) for both visual coloring and ball physics.
 */
export function getSurfaceType(x: number, z: number): SurfaceType {
  const h = getTerrainHeight(x, z);
  if (h <= WATER_LEVEL + 0.15) return 'water';

  if (Math.hypot(x - TEE_POS.x, z - TEE_POS.z) <= 6.5) return 'tee';
  if (Math.hypot(x - PIN_POS.x, z - PIN_POS.z) <= 17.5) return 'green';

  // Bunkers
  if (Math.hypot(x - (-4), z - (-392)) <= 10.5) return 'bunker';
  if (Math.hypot(x - 35, z - (-235)) <= 9.5) return 'bunker';

  // Dirt path on left side of tee (matching reference image)
  const pathDist1 = distToSegment(x, z, -12, 8, -28, -55);
  const pathDist2 = distToSegment(x, z, -28, -55, -42, -135);
  if (Math.min(pathDist1, pathDist2) <= 2.3) return 'path';

  // Fairway corridor
  const f1 = distToSegment(x, z, 0, -10, 6, -150);
  const f2 = distToSegment(x, z, 6, -150, 15, -280);
  const f3 = distToSegment(x, z, 15, -280, PIN_POS.x, PIN_POS.z);
  const fDist = Math.min(f1, f2, f3);
  if (fDist <= 22) return 'fairway';

  return 'rough';
}

/**
 * Computes terrain normal vector (nx, ny, nz) at (x, z) via finite differences.
 */
export function getTerrainNormal(x: number, z: number): { x: number; y: number; z: number } {
  const eps = 0.5;
  const hL = getTerrainHeight(x - eps, z);
  const hR = getTerrainHeight(x + eps, z);
  const hD = getTerrainHeight(x, z - eps);
  const hU = getTerrainHeight(x, z + eps);

  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { x: nx / len, y: ny / len, z: nz / len };
}
