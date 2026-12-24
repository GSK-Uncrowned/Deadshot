import type { BoxCollider, MapDefinition } from './maps.ts';

export const PLAYER_RADIUS = 0.34;
export const PLAYER_HEIGHT_STAND = 1.78;
export const PLAYER_HEIGHT_CROUCH = 1.18;
export const EYE_HEIGHT_STAND = 1.62;
export const EYE_HEIGHT_CROUCH = 1.04;
export const LEAN_OFFSET_MAX = 0.42;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Ray-AABB intersection returning distance t >= 0 or null if miss.
 * Shared by both client laser/bullet previews and server authoritative hitscan validation.
 */
export function rayIntersectAABB(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  box: BoxCollider,
  maxDist = 120
): number | null {
  const minX = box.x - box.w / 2;
  const maxX = box.x + box.w / 2;
  const minY = box.y - box.h / 2;
  const maxY = box.y + box.h / 2;
  const minZ = box.z - box.d / 2;
  const maxZ = box.z + box.d / 2;

  let tmin = 0;
  let tmax = maxDist;

  if (Math.abs(dx) < 1e-8) {
    if (ox < minX || ox > maxX) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ox) * inv;
    let t2 = (maxX - ox) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (Math.abs(dy) < 1e-8) {
    if (oy < minY || oy > maxY) return null;
  } else {
    const inv = 1 / dy;
    let t1 = (minY - oy) * inv;
    let t2 = (maxY - oy) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (Math.abs(dz) < 1e-8) {
    if (oz < minZ || oz > maxZ) return null;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - oz) * inv;
    let t2 = (maxZ - oz) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  return tmin >= 0 && tmin <= maxDist ? tmin : null;
}

export interface WorldRayHit {
  distance: number;
  point: [number, number, number];
  box: BoxCollider;
  normal: [number, number, number];
}

export function raycastMap(
  map: MapDefinition,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist = 100
): WorldRayHit | null {
  let closest = maxDist;
  let hitBox: BoxCollider | null = null;

  for (let i = 0; i < map.boxes.length; i++) {
    const b = map.boxes[i];
    if (b.passBullets) continue;
    const t = rayIntersectAABB(ox, oy, oz, dx, dy, dz, b, closest);
    if (t !== null && t < closest) {
      closest = t;
      hitBox = b;
    }
  }

  if (!hitBox) return null;
  const px = ox + dx * closest;
  const py = oy + dy * closest;
  const pz = oz + dz * closest;

  // Approximate face normal on the AABB
  const lx = (px - hitBox.x) / (hitBox.w / 2);
  const ly = (py - hitBox.y) / (hitBox.h / 2);
  const lz = (pz - hitBox.z) / (hitBox.d / 2);
  const ax = Math.abs(lx);
  const ay = Math.abs(ly);
  const az = Math.abs(lz);
  let normal: [number, number, number] = [0, 1, 0];
  if (ax > ay && ax > az) normal = [lx > 0 ? 1 : -1, 0, 0];
  else if (az > ax && az > ay) normal = [0, 0, lz > 0 ? 1 : -1];
  else normal = [0, ly > 0 ? 1 : -1, 0];

  return {
    distance: closest,
    point: [px, py, pz],
    box: hitBox,
    normal,
  };
}

/**
 * Ray-sphere test (used for head hitbox).
 */
export function rayIntersectSphere(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  cx: number,
  cy: number,
  cz: number,
  r: number,
  maxDist: number
): number | null {
  const vx = ox - cx;
  const vy = oy - cy;
  const vz = oz - cz;
  const b = vx * dx + vy * dy + vz * dz;
  const c = vx * vx + vy * vy + vz * vz - r * r;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  if (t >= 0 && t <= maxDist) return t;
  return null;
}

/**
 * Resolve horizontal circle vs AABB colliders for smooth wall sliding in CQB corridors.
 */
export function resolvePlayerCollisions(
  map: MapDefinition,
  pos: Vec3,
  radius: number,
  height: number
): Vec3 {
  let x = clamp(pos.x, map.bounds.minX, map.bounds.maxX);
  let y = Math.max(0, pos.y);
  let z = clamp(pos.z, map.bounds.minZ, map.bounds.maxZ);

  // Two relaxation passes keep doorway corners snag-free
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < map.boxes.length; i++) {
      const b = map.boxes[i];
      if (!b.solid) continue;
      const minY = b.y - b.h / 2;
      const maxY = b.y + b.h / 2;
      // Skip floor slabs or low steps <= 0.25m, and overhead headers above player head
      if (maxY <= y + 0.25) continue;
      if (minY >= y + height) continue;

      const minX = b.x - b.w / 2;
      const maxX = b.x + b.w / 2;
      const minZ = b.z - b.d / 2;
      const maxZ = b.z + b.d / 2;

      const closestX = clamp(x, minX, maxX);
      const closestZ = clamp(z, minZ, maxZ);
      const dx = x - closestX;
      const dz = z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          x += (dx / dist) * overlap;
          z += (dz / dist) * overlap;
        } else {
          // Inside box: push along shallowest axis
          const penLeft = Math.abs(x - minX);
          const penRight = Math.abs(maxX - x);
          const penBack = Math.abs(z - minZ);
          const penFront = Math.abs(maxZ - z);
          const m = Math.min(penLeft, penRight, penBack, penFront);
          if (m === penLeft) x = minX - radius;
          else if (m === penRight) x = maxX + radius;
          else if (m === penBack) z = minZ - radius;
          else z = maxZ + radius;
        }
      }
    }
  }

  return { x, y, z };
}
