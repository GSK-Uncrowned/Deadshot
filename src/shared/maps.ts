export type MapId = 'killhouse' | 'warehouse' | 'office' | 'motel';

export type SurfaceMaterial =
  | 'concrete'
  | 'concrete_dark'
  | 'plywood'
  | 'steel'
  | 'steel_rust'
  | 'drywall'
  | 'tile'
  | 'carpet'
  | 'asphalt'
  | 'brick'
  | 'wood'
  | 'glass'
  | 'sandbag'
  | 'crate'
  | 'server'
  | 'ceiling'
  | 'trim';

/** Axis-aligned box centered at (x, y, z) with full extents (w, h, d). */
export interface BoxCollider {
  id: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  material: SurfaceMaterial;
  /** If false, blocks bullets/sight? No: collidable blocks player movement. */
  solid?: boolean;
  /** If true, raycast ignores it for bullets (e.g., thin decorative glass/curb). */
  passBullets?: boolean;
  /** Optional tint hex override. */
  color?: number;
  /** Optional texture tiling multiplier override. */
  tileScale?: number;
  /** Optional flag to skip casting shadow (floors, ceilings, small accents). */
  castShadow?: boolean;
}

export interface FixtureLight {
  x: number;
  y: number;
  z: number;
  color: number;
  intensity: number;
  distance: number;
  type: 'point' | 'strip' | 'lamp' | 'neon';
  rotY?: number;
}

export interface SpawnPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface MapAtmosphere {
  skyColor: number;
  fogColor: number;
  fogDensity: number;
  exposure: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  fillColor: number;
  fillIntensity: number;
  fillPos: [number, number, number];
  nvgDefault: boolean;
  rain?: boolean;
  wetFloor?: boolean;
  indoorCeiling?: boolean;
  timeLabel: string;
  lightingHint: string;
}

export interface MapDefinition {
  id: MapId;
  name: string;
  subtitle: string;
  description: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  atmosphere: MapAtmosphere;
  boxes: BoxCollider[];
  lights: FixtureLight[];
  alphaSpawns: SpawnPoint[];
  bravoSpawns: SpawnPoint[];
  /** Visual-only extra props positioned on map (steel silhouettes, pallets, puddles, etc.). */
  steelTargets?: { x: number; y: number; z: number; yaw: number }[];
  puddles?: { x: number; z: number; r: number }[];
  blinds?: { x: number; y: number; z: number; w: number; h: number; rotY: number }[];
}

// Helper for readable wall definitions (center x, z, bottom y=0, height h)
function wall(
  id: string,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  material: SurfaceMaterial,
  opts?: Partial<BoxCollider>
): BoxCollider {
  return {
    id,
    x,
    y: (opts?.y ?? h / 2),
    z,
    w,
    h,
    d,
    material,
    solid: opts?.solid ?? true,
    passBullets: opts?.passBullets ?? false,
    color: opts?.color,
    tileScale: opts?.tileScale,
    castShadow: opts?.castShadow ?? true,
  };
}

function box(
  id: string,
  x: number,
  yBottom: number,
  z: number,
  w: number,
  h: number,
  d: number,
  material: SurfaceMaterial,
  opts?: Partial<BoxCollider>
): BoxCollider {
  return {
    id,
    x,
    y: yBottom + h / 2,
    z,
    w,
    h,
    d,
    material,
    solid: opts?.solid ?? true,
    passBullets: opts?.passBullets ?? false,
    color: opts?.color,
    tileScale: opts?.tileScale,
    castShadow: opts?.castShadow ?? true,
  };
}

/**
 * Helper to create a wall segment with a doorway gap along X (when orient='x') or Z (orient='z').
 */
function wallWithDoor(
  id: string,
  cx: number,
  cz: number,
  length: number,
  thickness: number,
  height: number,
  doorOffset: number,
  doorWidth: number,
  doorHeight: number,
  orient: 'x' | 'z',
  material: SurfaceMaterial
): BoxCollider[] {
  const half = length / 2;
  const dStart = doorOffset - doorWidth / 2;
  const dEnd = doorOffset + doorWidth / 2;
  const leftLen = dStart + half;
  const rightLen = half - dEnd;
  const out: BoxCollider[] = [];

  if (orient === 'x') {
    if (leftLen > 0.08) {
      const lx = cx - half + leftLen / 2;
      out.push(wall(`${id}_L`, lx, cz, leftLen, thickness, height, material));
    }
    if (rightLen > 0.08) {
      const rx = cx + half - rightLen / 2;
      out.push(wall(`${id}_R`, rx, cz, rightLen, thickness, height, material));
    }
    if (height - doorHeight > 0.08) {
      out.push(
        box(`${id}_H`, cx + doorOffset, doorHeight, cz, doorWidth, height - doorHeight, thickness, material)
      );
    }
  } else {
    if (leftLen > 0.08) {
      const lz = cz - half + leftLen / 2;
      out.push(wall(`${id}_L`, cx, lz, thickness, leftLen, height, material));
    }
    if (rightLen > 0.08) {
      const rz = cz + half - rightLen / 2;
      out.push(wall(`${id}_R`, cx, rz, thickness, rightLen, height, material));
    }
    if (height - doorHeight > 0.08) {
      out.push(
        box(`${id}_H`, cx, doorHeight, cz + doorOffset, thickness, height - doorHeight, doorWidth, material)
      );
    }
  }
  return out;
}

// =========================================================================
// MAP 1: KILLHOUSE — Daylight Concrete Training Facility
// =========================================================================
function buildKillhouse(): MapDefinition {
  const boxes: BoxCollider[] = [
    // Concrete floor slab
    box('floor', 0, -0.2, 0, 32, 0.2, 26, 'concrete', { castShadow: false, tileScale: 0.45 }),
    // Outer concrete perimeter walls (open-top daylight shoot house)
    wall('perim_n', 0, -12, 30.4, 0.5, 4.4, 'concrete_dark'),
    wall('perim_s', 0, 12, 30.4, 0.5, 4.4, 'concrete_dark'),
    wall('perim_w', -15, 0, 0.5, 24.4, 4.4, 'concrete_dark'),
    wall('perim_e', 15, 0, 0.5, 24.4, 4.4, 'concrete_dark'),
    // Extended outside apron so nothing feels like floating in void
    box('apron', 0, -0.28, 0, 140, 0.16, 140, 'asphalt', { solid: false, castShadow: false, tileScale: 0.12 }),

    // Perimeter catwalk lip & upper trim beams
    box('trim_n', 0, 4.2, -11.6, 30, 0.25, 0.6, 'steel', { castShadow: true }),
    box('trim_s', 0, 4.2, 11.6, 30, 0.25, 0.6, 'steel', { castShadow: true }),
    box('beam_1', -7.5, 4.05, 0, 0.28, 0.28, 24, 'steel', { castShadow: true }),
    box('beam_2', 0, 4.05, 0, 0.28, 0.28, 24, 'steel', { castShadow: true }),
    box('beam_3', 7.5, 4.05, 0, 0.28, 0.28, 24, 'steel', { castShadow: true }),

    // Central cross shoot-house plywood rooms
    ...wallWithDoor('mid_w_wall', -4.2, 0, 23.5, 0.26, 2.8, -5.5, 1.5, 2.25, 'z', 'plywood'),
    ...wallWithDoor('mid_w_wall2', -4.2, 0, 23.5, 0.26, 2.8, 4.8, 1.5, 2.25, 'z', 'plywood'),
    ...wallWithDoor('mid_e_wall', 4.2, 0, 23.5, 0.26, 2.8, 5.5, 1.5, 2.25, 'z', 'plywood'),
    ...wallWithDoor('mid_e_wall2', 4.2, 0, 23.5, 0.26, 2.8, -4.8, 1.5, 2.25, 'z', 'plywood'),
    ...wallWithDoor('center_n', 0, -4.4, 8.4, 0.26, 2.8, 0, 1.8, 2.25, 'x', 'plywood'),
    ...wallWithDoor('center_s', 0, 4.4, 8.4, 0.26, 2.8, 0, 1.8, 2.25, 'x', 'plywood'),

    // West breach room dividers
    ...wallWithDoor('west_div', -9.6, -2.5, 10.6, 0.24, 2.8, 1.4, 1.5, 2.25, 'x', 'plywood'),
    ...wallWithDoor('west_div_s', -9.6, 4.0, 10.6, 0.24, 2.8, -1.6, 1.5, 2.25, 'x', 'plywood'),
    // East breach room dividers
    ...wallWithDoor('east_div', 9.6, 2.5, 10.6, 0.24, 2.8, -1.4, 1.5, 2.25, 'x', 'plywood'),
    ...wallWithDoor('east_div_n', 9.6, -4.0, 10.6, 0.24, 2.8, 1.6, 1.5, 2.25, 'x', 'plywood'),

    // Tactical plywood/concrete cover islands & angled kill-box baffles
    box('cov_c1', 0, 0, 0, 1.8, 1.15, 0.65, 'sandbag'),
    box('cov_c2', -1.8, 0, -1.6, 0.9, 1.35, 0.9, 'crate'),
    box('cov_c3', 1.8, 0, 1.6, 0.9, 1.35, 0.9, 'crate'),
    box('cov_wn', -8.0, 0, -7.8, 2.0, 1.1, 0.7, 'sandbag'),
    box('cov_ws', -11.2, 0, 7.2, 1.3, 1.1, 1.3, 'crate'),
    box('cov_es', 8.0, 0, 7.8, 2.0, 1.1, 0.7, 'sandbag'),
    box('cov_en', 11.2, 0, -7.2, 1.3, 1.1, 1.3, 'crate'),
    box('cov_n_baffle', -1.2, 0, -8.5, 3.2, 2.4, 0.24, 'plywood'),
    box('cov_s_baffle', 1.2, 0, 8.5, 3.2, 2.4, 0.24, 'plywood'),
    box('cov_w_stack', -12.6, 0, 0.8, 1.2, 1.4, 1.8, 'crate'),
    box('cov_e_stack', 12.6, 0, -0.8, 1.2, 1.4, 1.8, 'crate'),
    // Short concrete Jersey barriers
    box('jer_w', -6.4, 0, -1.0, 0.55, 0.95, 2.2, 'concrete_dark'),
    box('jer_e', 6.4, 0, 1.0, 0.55, 0.95, 2.2, 'concrete_dark'),
    // Spawn safety baffle walls
    box('sp_a_cov', -11.8, 0, -8.2, 0.4, 2.2, 2.8, 'plywood'),
    box('sp_b_cov', 11.8, 0, 8.2, 0.4, 2.2, 2.8, 'plywood'),
  ];

  // Clean up duplicate middle segments: wallWithDoor generated full length twice per side above;
  // replace them with proper multi-door segments so doorways are unobstructed!
  const filtered = boxes.filter(
    (b) => !b.id.startsWith('mid_w_wall') && !b.id.startsWith('mid_e_wall')
  );
  // West partition at x = -4.2 with doorways at z=-6, z=0, z=+6
  filtered.push(
    wall('mw_1', -4.2, -9.4, 0.26, 4.8, 2.8, 'plywood'),
    box('mw_h1', -4.2, 2.25, -6.0, 0.26, 0.55, 2.0, 'plywood'),
    wall('mw_2', -4.2, -3.0, 0.26, 4.0, 2.8, 'plywood'),
    box('mw_h2', -4.2, 2.25, 0.0, 0.26, 0.55, 2.0, 'plywood'),
    wall('mw_3', -4.2, 3.0, 0.26, 4.0, 2.8, 'plywood'),
    box('mw_h3', -4.2, 2.25, 6.0, 0.26, 0.55, 2.0, 'plywood'),
    wall('mw_4', -4.2, 9.4, 0.26, 4.8, 2.8, 'plywood')
  );
  // East partition at x = +4.2 with doorways at z=-6, z=0, z=+6
  filtered.push(
    wall('me_1', 4.2, -9.4, 0.26, 4.8, 2.8, 'plywood'),
    box('me_h1', 4.2, 2.25, -6.0, 0.26, 0.55, 2.0, 'plywood'),
    wall('me_2', 4.2, -3.0, 0.26, 4.0, 2.8, 'plywood'),
    box('me_h2', 4.2, 2.25, 0.0, 0.26, 0.55, 2.0, 'plywood'),
    wall('me_3', 4.2, 3.0, 0.26, 4.0, 2.8, 'plywood'),
    box('me_h3', 4.2, 2.25, 6.0, 0.26, 0.55, 2.0, 'plywood'),
    wall('me_4', 4.2, 9.4, 0.26, 4.8, 2.8, 'plywood')
  );

  return {
    id: 'killhouse',
    name: 'Killhouse',
    subtitle: 'Daylight Concrete Training Facility',
    description: 'Tight plywood breach rooms, sunlit concrete corridors, steel targets, and clean cross-angles.',
    bounds: { minX: -14.4, maxX: 14.4, minZ: -11.4, maxZ: 11.4 },
    atmosphere: {
      skyColor: 0x9cb4c9,
      fogColor: 0xb7c9d9,
      fogDensity: 0.011,
      exposure: 1.05,
      sunColor: 0xfff0d4,
      sunIntensity: 2.8,
      sunPos: [18, 26, 12],
      hemiSky: 0xc2daf2,
      hemiGround: 0x6c655c,
      hemiIntensity: 1.1,
      fillColor: 0x9ab7d6,
      fillIntensity: 0.6,
      fillPos: [-16, 12, -14],
      nvgDefault: false,
      timeLabel: '09:30 Clear',
      lightingHint: 'Bright daylight · Low contrast shadows',
    },
    boxes: filtered,
    lights: [],
    alphaSpawns: [
      { x: -13.0, y: 0, z: -9.8, yaw: -Math.PI * 0.72 },
      { x: -13.0, y: 0, z: -6.0, yaw: -Math.PI * 0.5 },
      { x: -10.5, y: 0, z: -9.8, yaw: Math.PI },
      { x: -13.2, y: 0, z: 9.8, yaw: -Math.PI * 0.28 },
    ],
    bravoSpawns: [
      { x: 13.0, y: 0, z: 9.8, yaw: Math.PI * 0.28 },
      { x: 13.0, y: 0, z: 6.0, yaw: Math.PI * 0.5 },
      { x: 10.5, y: 0, z: 9.8, yaw: 0 },
      { x: 13.2, y: 0, z: -9.8, yaw: Math.PI * 0.72 },
    ],
    steelTargets: [
      { x: -0.2, y: 0, z: -2.6, yaw: 0 },
      { x: 0.2, y: 0, z: 2.6, yaw: Math.PI },
      { x: -7.5, y: 0, z: 1.4, yaw: Math.PI * 0.5 },
      { x: 7.5, y: 0, z: -1.4, yaw: -Math.PI * 0.5 },
      { x: -6.2, y: 0, z: -9.5, yaw: 0 },
      { x: 6.2, y: 0, z: 9.5, yaw: Math.PI },
    ],
  };
}

// =========================================================================
// MAP 2: WAREHOUSE — Night-Ops Industrial Bay
// =========================================================================
function buildWarehouse(): MapDefinition {
  const boxes: BoxCollider[] = [
    box('floor', 0, -0.2, 0, 34, 0.2, 28, 'concrete_dark', { castShadow: false, tileScale: 0.35 }),
    box('ceil', 0, 6.2, 0, 34, 0.25, 28, 'ceiling', { castShadow: false, tileScale: 0.25 }),
    // Industrial steel/brick shell
    wall('perim_n', 0, -13, 32.6, 0.5, 6.4, 'brick'),
    wall('perim_s', 0, 13, 32.6, 0.5, 6.4, 'brick'),
    wall('perim_w', -16, 0, 0.5, 26.4, 6.4, 'brick'),
    wall('perim_e', 16, 0, 0.5, 26.4, 6.4, 'brick'),

    // Steel structural I-beam columns
    box('col_1', -8, 0, -6.5, 0.55, 6.2, 0.55, 'steel'),
    box('col_2', 0, 0, -6.5, 0.55, 6.2, 0.55, 'steel'),
    box('col_3', 8, 0, -6.5, 0.55, 6.2, 0.55, 'steel'),
    box('col_4', -8, 0, 6.5, 0.55, 6.2, 0.55, 'steel'),
    box('col_5', 0, 0, 6.5, 0.55, 6.2, 0.55, 'steel'),
    box('col_6', 8, 0, 6.5, 0.55, 6.2, 0.55, 'steel'),

    // Shipping containers creating dramatic dark CQB lanes
    box('cont_1', -6.8, 0, -1.8, 6.0, 2.6, 2.45, 'steel_rust', { color: 0x3b4e5a }),
    box('cont_2', 6.8, 0, 1.8, 6.0, 2.6, 2.45, 'steel_rust', { color: 0x614138 }),
    box('cont_3', -0.2, 0, -9.8, 2.45, 2.6, 5.4, 'steel_rust', { color: 0x3c4a40 }),
    box('cont_4', 0.2, 0, 9.8, 2.45, 2.6, 5.4, 'steel_rust', { color: 0x4b4c52 }),
    box('cont_5', -11.8, 0, 6.8, 2.45, 2.6, 5.6, 'steel_rust', { color: 0x5c4738 }),
    box('cont_6', 11.8, 0, -6.8, 2.45, 2.6, 5.6, 'steel_rust', { color: 0x3b4e5a }),

    // Pallet stacks and industrial crates
    box('cr_c1', 0, 0, 0, 1.5, 1.25, 1.5, 'crate'),
    box('cr_c2', 1.4, 0, -0.6, 1.1, 0.9, 1.1, 'crate'),
    box('cr_c3', -1.5, 0, 0.9, 1.2, 1.55, 1.2, 'crate'),
    box('cr_w1', -5.4, 0, 3.8, 1.5, 1.3, 1.5, 'crate'),
    box('cr_e1', 5.4, 0, -3.8, 1.5, 1.3, 1.5, 'crate'),
    box('cr_nw', -10.5, 0, -8.5, 2.4, 1.4, 1.4, 'crate'),
    box('cr_se', 10.5, 0, 8.5, 2.4, 1.4, 1.4, 'crate'),
    box('cr_w2', -13.2, 0, -1.8, 1.3, 1.2, 2.2, 'sandbag'),
    box('cr_e2', 13.2, 0, 1.8, 1.3, 1.2, 2.2, 'sandbag'),

    // Side loading bay security rooms
    ...wallWithDoor('bay_w', -11.5, -1.2, 6.8, 0.28, 3.2, 1.4, 1.8, 2.4, 'x', 'concrete_dark'),
    ...wallWithDoor('bay_e', 11.5, 1.2, 6.8, 0.28, 3.2, -1.4, 1.8, 2.4, 'x', 'concrete_dark'),
    // Overhead truss bars
    box('truss_1', 0, 5.4, -6.5, 32, 0.3, 0.3, 'steel', { castShadow: false }),
    box('truss_2', 0, 5.4, 0, 32, 0.3, 0.3, 'steel', { castShadow: false }),
    box('truss_3', 0, 5.4, 6.5, 32, 0.3, 0.3, 'steel', { castShadow: false }),
  ];

  return {
    id: 'warehouse',
    name: 'Warehouse',
    subtitle: 'Night-Ops Industrial Bay',
    description: 'Low-light shipping container lanes engineered for white-light clearing, IR lasers, and night vision.',
    bounds: { minX: -15.4, maxX: 15.4, minZ: -12.4, maxZ: 12.4 },
    atmosphere: {
      skyColor: 0x0b1018,
      fogColor: 0x0d121a,
      fogDensity: 0.028,
      exposure: 0.92,
      sunColor: 0x6f8fb8,
      sunIntensity: 0.32,
      sunPos: [8, 22, 10],
      hemiSky: 0x263447,
      hemiGround: 0x161412,
      hemiIntensity: 0.42,
      fillColor: 0x3b4d63,
      fillIntensity: 0.2,
      fillPos: [-12, 6, -10],
      nvgDefault: true,
      indoorCeiling: true,
      timeLabel: '01:45 Night Ops',
      lightingHint: 'Dark bay · Use F Light, L Laser, N NVG',
    },
    boxes,
    lights: [
      { x: -11, y: 5.2, z: -9, color: 0xffb76b, intensity: 16, distance: 16, type: 'lamp' },
      { x: 11, y: 5.2, z: 9, color: 0xffb76b, intensity: 16, distance: 16, type: 'lamp' },
      { x: 0, y: 5.2, z: 0, color: 0xb6d0ee, intensity: 14, distance: 15, type: 'strip' },
      { x: -6.5, y: 5.2, z: 7.5, color: 0x9abbe0, intensity: 11, distance: 13, type: 'strip' },
      { x: 6.5, y: 5.2, z: -7.5, color: 0x9abbe0, intensity: 11, distance: 13, type: 'strip' },
    ],
    alphaSpawns: [
      { x: -14.2, y: 0, z: -10.5, yaw: -Math.PI * 0.72 },
      { x: -13.5, y: 0, z: -6.5, yaw: -Math.PI * 0.5 },
      { x: -10.0, y: 0, z: -11.2, yaw: Math.PI },
      { x: -14.2, y: 0, z: -3.2, yaw: -Math.PI * 0.45 },
    ],
    bravoSpawns: [
      { x: 14.2, y: 0, z: 10.5, yaw: Math.PI * 0.28 },
      { x: 13.5, y: 0, z: 6.5, yaw: Math.PI * 0.5 },
      { x: 10.0, y: 0, z: 11.2, yaw: 0 },
      { x: 14.2, y: 0, z: 3.2, yaw: Math.PI * 0.55 },
    ],
  };
}

// =========================================================================
// MAP 3: OFFICE — Overcast Urban Office Breach
// =========================================================================
function buildOffice(): MapDefinition {
  const boxes: BoxCollider[] = [
    box('floor', 0, -0.2, 0, 32, 0.2, 24, 'tile', { castShadow: false, tileScale: 0.6 }),
    // Carpeted central bullpen inlay
    box('carpet_c', 0, -0.015, 0, 14, 0.03, 12, 'carpet', { solid: false, passBullets: true, castShadow: false, tileScale: 0.8 }),
    box('ceil', 0, 3.6, 0, 32, 0.2, 24, 'ceiling', { castShadow: false, tileScale: 0.5 }),

    // Perimeter walls (west & east feature big overcast window openings conceptually)
    wall('perim_n', 0, -11, 30.6, 0.45, 3.8, 'drywall'),
    wall('perim_s', 0, 11, 30.6, 0.45, 3.8, 'drywall'),
    wall('perim_w_low', -15, 0, 0.45, 22.4, 0.95, 'concrete_dark'),
    box('perim_w_top', -15, 3.0, 0, 0.45, 0.8, 22.4, 'drywall'),
    box('perim_w_glass', -15, 0.95, 0, 0.1, 2.05, 22.0, 'glass', { solid: true, passBullets: true, castShadow: false }),
    wall('perim_e_low', 15, 0, 0.45, 22.4, 0.95, 'concrete_dark'),
    box('perim_e_top', 15, 3.0, 0, 0.45, 0.8, 22.4, 'drywall'),
    box('perim_e_glass', 15, 0.95, 0, 0.1, 2.05, 22.0, 'glass', { solid: true, passBullets: true, castShadow: false }),

    // Conference room (north center) with drywall + glass panels
    ...wallWithDoor('conf_s', 0, -5.8, 9.2, 0.22, 3.6, -2.5, 1.5, 2.3, 'x', 'drywall'),
    wall('conf_w', -4.6, -8.4, 0.22, 5.2, 3.6, 'drywall'),
    wall('conf_e', 4.6, -8.4, 0.22, 5.2, 3.6, 'drywall'),
    // Conference table
    box('conf_tbl', 0, 0, -8.4, 4.4, 0.78, 1.6, 'wood'),

    // Server room (south center)
    ...wallWithDoor('srv_n', 0, 5.8, 9.2, 0.22, 3.6, 2.5, 1.5, 2.3, 'x', 'drywall'),
    wall('srv_w', -4.6, 8.4, 0.22, 5.2, 3.6, 'drywall'),
    wall('srv_e', 4.6, 8.4, 0.22, 5.2, 3.6, 'drywall'),
    // Server racks
    box('rack_1', -2.4, 0, 8.2, 0.85, 2.15, 1.15, 'server'),
    box('rack_2', -0.9, 0, 8.2, 0.85, 2.15, 1.15, 'server'),
    box('rack_3', 0.9, 0, 8.2, 0.85, 2.15, 1.15, 'server'),
    box('rack_4', 2.4, 0, 8.2, 0.85, 2.15, 1.15, 'server'),

    // West & east side office partition walls
    ...wallWithDoor('off_w_n', -9.8, -5.2, 10.2, 0.22, 3.6, 1.8, 1.6, 2.3, 'x', 'drywall'),
    ...wallWithDoor('off_w_s', -9.8, 5.2, 10.2, 0.22, 3.6, 1.8, 1.6, 2.3, 'x', 'drywall'),
    ...wallWithDoor('off_e_n', 9.8, -5.2, 10.2, 0.22, 3.6, -1.8, 1.6, 2.3, 'x', 'drywall'),
    ...wallWithDoor('off_e_s', 9.8, 5.2, 10.2, 0.22, 3.6, -1.8, 1.6, 2.3, 'x', 'drywall'),

    // Cubicle clusters in open floor bullpen
    box('cub_1', -3.2, 0, -1.4, 2.4, 1.28, 0.14, 'drywall', { color: 0x5c6268 }),
    box('cub_1b', -4.3, 0, -0.4, 0.14, 1.28, 2.1, 'drywall', { color: 0x5c6268 }),
    box('cub_1_d', -3.1, 0, -0.8, 1.6, 0.74, 0.8, 'wood'),

    box('cub_2', 3.2, 0, 1.4, 2.4, 1.28, 0.14, 'drywall', { color: 0x5c6268 }),
    box('cub_2b', 4.3, 0, 0.4, 0.14, 1.28, 2.1, 'drywall', { color: 0x5c6268 }),
    box('cub_2_d', 3.1, 0, 0.8, 1.6, 0.74, 0.8, 'wood'),

    box('cub_3', -3.2, 0, 2.8, 2.2, 1.28, 0.14, 'drywall', { color: 0x5c6268 }),
    box('cub_4', 3.2, 0, -2.8, 2.2, 1.28, 0.14, 'drywall', { color: 0x5c6268 }),

    // Reception desk / central divider pillars
    box('pil_w', -7.2, 0, 0, 0.75, 3.6, 0.75, 'concrete_dark'),
    box('pil_e', 7.2, 0, 0, 0.75, 3.6, 0.75, 'concrete_dark'),
    box('rec_desk', 0, 0, 0, 2.6, 1.05, 0.9, 'wood'),
    // West / East perimeter workbenches
    box('wk_w', -11.4, 0, -1.6, 1.6, 0.78, 3.0, 'wood'),
    box('wk_e', 11.4, 0, 1.6, 1.6, 0.78, 3.0, 'wood'),
    // Frosted center divider
    box('glass_mid_l', -1.8, 0, 0, 0.1, 2.2, 2.4, 'glass', { solid: true, passBullets: true, castShadow: false }),
    box('glass_mid_r', 1.8, 0, 0, 0.1, 2.2, 2.4, 'glass', { solid: true, passBullets: true, castShadow: false }),
  ];

  return {
    id: 'office',
    name: 'Office',
    subtitle: 'Overcast Urban Breach',
    description: 'Clean corporate corridors, glass sightlines, cubicle partitions, conference room, and server bay.',
    bounds: { minX: -14.4, maxX: 14.4, minZ: -10.4, maxZ: 10.4 },
    atmosphere: {
      skyColor: 0x7e8a96,
      fogColor: 0x8b96a1,
      fogDensity: 0.015,
      exposure: 1.04,
      sunColor: 0xdce6f2,
      sunIntensity: 1.5,
      sunPos: [-22, 16, 4],
      hemiSky: 0xc2d0dc,
      hemiGround: 0x4b4e52,
      hemiIntensity: 1.15,
      fillColor: 0xcfdbe6,
      fillIntensity: 0.65,
      fillPos: [20, 10, -4],
      nvgDefault: false,
      indoorCeiling: true,
      timeLabel: '14:15 Overcast',
      lightingHint: 'Cool diffuse skylight · Reflective tile floors',
    },
    boxes,
    lights: [
      { x: 0, y: 3.35, z: 0, color: 0xeaf2fa, intensity: 14, distance: 16, type: 'strip' },
      { x: -7, y: 3.35, z: 0, color: 0xdde8f2, intensity: 11, distance: 13, type: 'strip' },
      { x: 7, y: 3.35, z: 0, color: 0xdde8f2, intensity: 11, distance: 13, type: 'strip' },
      { x: 0, y: 3.35, z: -8.2, color: 0xeaf2fa, intensity: 10, distance: 11, type: 'strip' },
      { x: 0, y: 3.35, z: 8.2, color: 0x9ac6ff, intensity: 9, distance: 11, type: 'strip' },
    ],
    alphaSpawns: [
      { x: -13.0, y: 0, z: -8.4, yaw: -Math.PI * 0.58 },
      { x: -13.0, y: 0, z: 0, yaw: -Math.PI * 0.5 },
      { x: -13.0, y: 0, z: 8.4, yaw: -Math.PI * 0.42 },
      { x: -10.5, y: 0, z: -8.2, yaw: -Math.PI * 0.7 },
    ],
    bravoSpawns: [
      { x: 13.0, y: 0, z: 8.4, yaw: Math.PI * 0.42 },
      { x: 13.0, y: 0, z: 0, yaw: Math.PI * 0.5 },
      { x: 13.0, y: 0, z: -8.4, yaw: Math.PI * 0.58 },
      { x: 10.5, y: 0, z: 8.2, yaw: Math.PI * 0.3 },
    ],
    blinds: [
      { x: -14.7, y: 2.0, z: 0, w: 0.08, h: 1.9, rotY: Math.PI / 2 },
      { x: 14.7, y: 2.0, z: 0, w: 0.08, h: 1.9, rotY: Math.PI / 2 },
    ],
  };
}

// =========================================================================
// MAP 4: MOTEL — Rainy Dusk Courtyard Complex
// =========================================================================
function buildMotel(): MapDefinition {
  const boxes: BoxCollider[] = [
    // Wet asphalt courtyard
    box('floor', 0, -0.2, 0, 34, 0.2, 26, 'asphalt', { castShadow: false, tileScale: 0.3 }),
    box('apron', 0, -0.28, 0, 140, 0.16, 140, 'asphalt', { solid: false, castShadow: false, tileScale: 0.1 }),
    // Sidewalks along motel wings
    box('walk_n', 0, 0, -6.2, 30, 0.12, 2.8, 'concrete', { castShadow: false, tileScale: 0.5 }),
    box('walk_s', 0, 0, 6.2, 30, 0.12, 2.8, 'concrete', { castShadow: false, tileScale: 0.5 }),

    // Perimeter privacy fence / brick wall
    wall('perim_w', -15, 0, 0.5, 24.6, 3.8, 'brick'),
    wall('perim_e', 15, 0, 0.5, 24.6, 3.8, 'brick'),
    wall('perim_n', 0, -12, 30.6, 0.5, 5.2, 'brick'),
    wall('perim_s', 0, 12, 30.6, 0.5, 5.2, 'brick'),

    // North motel wing roof overhang + room facade (3 doors along x)
    box('roof_n', 0, 3.3, -7.8, 29.6, 0.32, 4.4, 'concrete_dark', { castShadow: true }),
    box('upper_n', 0, 3.6, -9.8, 29.6, 1.8, 4.4, 'brick', { color: 0x5c4a42, castShadow: true }),
    box('ceil_n', 0, 3.25, -9.8, 29.6, 0.2, 4.4, 'ceiling', { castShadow: false }),
    wall('n_room_w1', -5.0, -9.8, 0.24, 4.4, 3.3, 'drywall'),
    wall('n_room_w2', 5.0, -9.8, 0.24, 4.4, 3.3, 'drywall'),
    // North wing front wall with 3 doorways
    ...wallWithDoor('n_fac_1', -10.0, -7.6, 9.8, 0.26, 3.3, 0.2, 1.5, 2.25, 'x', 'brick'),
    ...wallWithDoor('n_fac_2', 0.0, -7.6, 9.8, 0.26, 3.3, -0.4, 1.5, 2.25, 'x', 'brick'),
    ...wallWithDoor('n_fac_3', 10.0, -7.6, 9.8, 0.26, 3.3, 0.4, 1.5, 2.25, 'x', 'brick'),
    // Beds / interior furniture cover inside north rooms
    box('n_bed1', -11.8, 0, -10.6, 1.9, 0.65, 2.1, 'crate', { color: 0x4b5563 }),
    box('n_bed2', -1.8, 0, -10.6, 1.9, 0.65, 2.1, 'crate', { color: 0x4b5563 }),
    box('n_bed3', 11.8, 0, -10.6, 1.9, 0.65, 2.1, 'crate', { color: 0x4b5563 }),

    // South motel wing roof overhang + room facade
    box('roof_s', 0, 3.3, 7.8, 29.6, 0.32, 4.4, 'concrete_dark', { castShadow: true }),
    box('upper_s', 0, 3.6, 9.8, 29.6, 1.8, 4.4, 'brick', { color: 0x5c4a42, castShadow: true }),
    box('ceil_s', 0, 3.25, 9.8, 29.6, 0.2, 4.4, 'ceiling', { castShadow: false }),
    wall('s_room_w1', -5.0, 9.8, 0.24, 4.4, 3.3, 'drywall'),
    wall('s_room_w2', 5.0, 9.8, 0.24, 4.4, 3.3, 'drywall'),
    ...wallWithDoor('s_fac_1', -10.0, 7.6, 9.8, 0.26, 3.3, -0.4, 1.5, 2.25, 'x', 'brick'),
    ...wallWithDoor('s_fac_2', 0.0, 7.6, 9.8, 0.26, 3.3, 0.4, 1.5, 2.25, 'x', 'brick'),
    ...wallWithDoor('s_fac_3', 10.0, 7.6, 9.8, 0.26, 3.3, -0.2, 1.5, 2.25, 'x', 'brick'),
    box('s_bed1', -11.8, 0, 10.6, 1.9, 0.65, 2.1, 'crate', { color: 0x4b5563 }),
    box('s_bed2', 1.8, 0, 10.6, 1.9, 0.65, 2.1, 'crate', { color: 0x4b5563 }),
    box('s_bed3', 11.8, 0, 10.6, 1.9, 0.65, 2.1, 'crate', { color: 0x4b5563 }),

    // Porch pillars
    box('pp_n1', -10, 0.12, -5.8, 0.22, 3.2, 0.22, 'steel'),
    box('pp_n2', -5, 0.12, -5.8, 0.22, 3.2, 0.22, 'steel'),
    box('pp_n3', 5, 0.12, -5.8, 0.22, 3.2, 0.22, 'steel'),
    box('pp_n4', 10, 0.12, -5.8, 0.22, 3.2, 0.22, 'steel'),
    box('pp_s1', -10, 0.12, 5.8, 0.22, 3.2, 0.22, 'steel'),
    box('pp_s2', -5, 0.12, 5.8, 0.22, 3.2, 0.22, 'steel'),
    box('pp_s3', 5, 0.12, 5.8, 0.22, 3.2, 0.22, 'steel'),
    box('pp_s4', 10, 0.12, 5.8, 0.22, 3.2, 0.22, 'steel'),

    // Courtyard vehicles / dumpsters / concrete planters for tight CQB cover
    box('car_1', -6.8, 0, -0.8, 4.4, 1.05, 1.9, 'steel', { color: 0x2f3742 }),
    box('car_1_cab', -6.6, 1.05, -0.8, 2.3, 0.58, 1.72, 'glass', { solid: true, passBullets: true }),
    box('car_2', 6.8, 0, 0.8, 4.4, 1.05, 1.9, 'steel', { color: 0x47342f }),
    box('car_2_cab', 6.6, 1.05, 0.8, 2.3, 0.58, 1.72, 'glass', { solid: true, passBullets: true }),
    box('pool_curb_n', 0, 0, -2.5, 4.8, 0.45, 0.4, 'concrete'),
    box('pool_curb_s', 0, 0, 2.5, 4.8, 0.45, 0.4, 'concrete'),
    box('pool_curb_w', -2.4, 0, 0, 0.4, 0.45, 5.2, 'concrete'),
    box('pool_curb_e', 2.4, 0, 0, 0.4, 0.45, 5.2, 'concrete'),
    box('dump_w', -12.6, 0, 2.6, 1.5, 1.4, 2.2, 'steel_rust', { color: 0x304538 }),
    box('dump_e', 12.6, 0, -2.6, 1.5, 1.4, 2.2, 'steel_rust', { color: 0x304538 }),
    box('ice_n', -3.4, 0, -6.9, 1.1, 1.65, 0.85, 'steel'),
    box('ice_s', 3.4, 0, 6.9, 1.1, 1.65, 0.85, 'steel'),
  ];

  return {
    id: 'motel',
    name: 'Motel',
    subtitle: 'Rainy Dusk Courtyard Complex',
    description: 'Rain-slick asphalt courtyard, warm porch lamps, recessed doorways, and vehicle cover at dusk.',
    bounds: { minX: -14.4, maxX: 14.4, minZ: -11.4, maxZ: 11.4 },
    atmosphere: {
      skyColor: 0x1a2230,
      fogColor: 0x1d2635,
      fogDensity: 0.02,
      exposure: 1.0,
      sunColor: 0x6c88b0,
      sunIntensity: 0.85,
      sunPos: [14, 18, -16],
      hemiSky: 0x3c5270,
      hemiGround: 0x26211e,
      hemiIntensity: 0.62,
      fillColor: 0xd1945a,
      fillIntensity: 0.35,
      fillPos: [-12, 8, 12],
      nvgDefault: false,
      rain: true,
      wetFloor: true,
      timeLabel: '19:20 Rainy Dusk',
      lightingHint: 'Wet asphalt · Warm porch pools vs. rain',
    },
    boxes,
    lights: [
      { x: -10, y: 2.95, z: -6.4, color: 0xffb36b, intensity: 12, distance: 12, type: 'lamp' },
      { x: 0, y: 2.95, z: -6.4, color: 0xffb36b, intensity: 12, distance: 12, type: 'lamp' },
      { x: 10, y: 2.95, z: -6.4, color: 0xffb36b, intensity: 12, distance: 12, type: 'lamp' },
      { x: -10, y: 2.95, z: 6.4, color: 0xffb36b, intensity: 12, distance: 12, type: 'lamp' },
      { x: 0, y: 2.95, z: 6.4, color: 0xffb36b, intensity: 12, distance: 12, type: 'lamp' },
      { x: 10, y: 2.95, z: 6.4, color: 0xffb36b, intensity: 12, distance: 12, type: 'lamp' },
      { x: 0, y: 3.1, z: 0, color: 0x76a8cc, intensity: 5, distance: 14, type: 'neon' },
    ],
    alphaSpawns: [
      { x: -13.2, y: 0, z: -6.2, yaw: -Math.PI * 0.5 },
      { x: -13.2, y: 0, z: -2.0, yaw: -Math.PI * 0.5 },
      { x: -10.0, y: 0, z: -9.0, yaw: Math.PI },
      { x: -11.5, y: 0, z: 0.4, yaw: -Math.PI * 0.5 },
    ],
    bravoSpawns: [
      { x: 13.2, y: 0, z: 6.2, yaw: Math.PI * 0.5 },
      { x: 13.2, y: 0, z: 2.0, yaw: Math.PI * 0.5 },
      { x: 10.0, y: 0, z: 9.0, yaw: 0 },
      { x: 11.5, y: 0, z: -0.4, yaw: Math.PI * 0.5 },
    ],
    puddles: [
      { x: -4.2, z: 1.6, r: 2.4 },
      { x: 4.5, z: -2.1, r: 2.1 },
      { x: 0.4, z: 4.2, r: 1.8 },
      { x: -8.6, z: 3.8, r: 1.7 },
    ],
  };
}

export const MAPS: Record<MapId, MapDefinition> = {
  killhouse: buildKillhouse(),
  warehouse: buildWarehouse(),
  office: buildOffice(),
  motel: buildMotel(),
};

export const MAP_IDS: MapId[] = ['killhouse', 'warehouse', 'office', 'motel'];
