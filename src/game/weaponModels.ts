import * as THREE from 'three';
import type { WeaponId } from '../shared/weapons.ts';
import { WEAPONS } from '../shared/weapons.ts';
import type { ProceduralTextureLibrary } from './textures.ts';

export interface BuiltWeapon {
  id: WeaponId;
  group: THREE.Group;
  boltGroup: THREE.Group;
  magGroup: THREE.Group;
  muzzleAnchor: THREE.Object3D;
  lightAnchor: THREE.Object3D;
  laserAnchor: THREE.Object3D;
  ejectionAnchor: THREE.Object3D;
  reticleMeshes: THREE.Mesh[];
  dispose: () => void;
}

interface WeaponMats {
  anodized: THREE.MeshPhysicalMaterial;
  steelDark: THREE.MeshStandardMaterial;
  steelChrome: THREE.MeshStandardMaterial;
  fde: THREE.MeshStandardMaterial;
  olive: THREE.MeshStandardMaterial;
  polymer: THREE.MeshStandardMaterial;
  polymerTan: THREE.MeshStandardMaterial;
  bronzeOptic: THREE.MeshPhysicalMaterial;
  tungsten: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  lensTint: THREE.MeshPhysicalMaterial;
  lensClear: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  all: THREE.Material[];
}

function createWeaponMaterials(tex: ProceduralTextureLibrary, isSoftwareGl: boolean): WeaponMats {
  const anodized = new THREE.MeshPhysicalMaterial({
    color: 0x1d2024,
    metalness: 0.78,
    roughness: 0.34,
    bumpMap: tex.metalBump,
    bumpScale: 0.002,
    clearcoat: 0.12,
    clearcoatRoughness: 0.45,
  });
  const steelDark = new THREE.MeshStandardMaterial({
    color: 0x262a2f,
    metalness: 0.88,
    roughness: 0.28,
    bumpMap: tex.metalBump,
    bumpScale: 0.0025,
  });
  const steelChrome = new THREE.MeshStandardMaterial({
    color: 0xaab0b8,
    metalness: 0.96,
    roughness: 0.16,
  });
  const fde = new THREE.MeshStandardMaterial({
    color: 0x8b7454,
    metalness: 0.38,
    roughness: 0.46,
    bumpMap: tex.metalBump,
    bumpScale: 0.002,
  });
  const olive = new THREE.MeshStandardMaterial({
    color: 0x4e5540,
    metalness: 0.32,
    roughness: 0.54,
    bumpMap: tex.metalBump,
    bumpScale: 0.002,
  });
  const tungsten = new THREE.MeshStandardMaterial({
    color: 0x4e5258,
    metalness: 0.65,
    roughness: 0.36,
    bumpMap: tex.metalBump,
    bumpScale: 0.002,
  });
  const polymer = new THREE.MeshStandardMaterial({
    color: 0x181a1d,
    metalness: 0.06,
    roughness: 0.78,
    bumpMap: tex.polymerBump,
    bumpScale: 0.004,
  });
  const polymerTan = new THREE.MeshStandardMaterial({
    color: 0x7c684b,
    metalness: 0.05,
    roughness: 0.76,
    bumpMap: tex.polymerBump,
    bumpScale: 0.004,
  });
  const rubber = new THREE.MeshStandardMaterial({
    color: 0x121315,
    metalness: 0.0,
    roughness: 0.94,
  });
  const bronzeOptic = new THREE.MeshPhysicalMaterial({
    color: 0x6f5132,
    metalness: 0.85,
    roughness: 0.28,
    clearcoat: 0.3,
    clearcoatRoughness: 0.35,
  });
  const lensTint = new THREE.MeshPhysicalMaterial({
    color: 0x5ca4b8,
    metalness: 0.1,
    roughness: 0.04,
    transparent: true,
    opacity: isSoftwareGl ? 0.12 : 0.10,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const lensClear = new THREE.MeshStandardMaterial({
    color: 0xd0ecff,
    metalness: 0.08,
    roughness: 0.06,
    transparent: true,
    opacity: 0.07,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const brass = new THREE.MeshStandardMaterial({
    color: 0xc29b4a,
    metalness: 0.92,
    roughness: 0.24,
  });
  return {
    anodized,
    steelDark,
    steelChrome,
    fde,
    olive,
    polymer,
    polymerTan,
    bronzeOptic,
    tungsten,
    rubber,
    lensTint,
    lensClear,
    brass,
    all: [
      anodized,
      steelDark,
      steelChrome,
      fde,
      olive,
      polymer,
      polymerTan,
      bronzeOptic,
      tungsten,
      rubber,
      lensTint,
      lensClear,
      brass,
    ],
  };
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addCylZ(
  parent: THREE.Object3D,
  rt: number,
  rb: number,
  len: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  segs = 18
): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(rt, rb, len, segs);
  geo.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Open-ended hollow optical tube with inner matte bore and end bezel rings so players see cleanly through scopes */
function addHollowTubeZ(
  parent: THREE.Object3D,
  rOuterTop: number,
  rOuterBot: number,
  rInner: number,
  len: number,
  x: number,
  y: number,
  z: number,
  outerMat: THREE.Material,
  innerMat: THREE.Material,
  segs = 24
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const outerGeo = new THREE.CylinderGeometry(rOuterTop, rOuterBot, len, segs, 1, true);
  outerGeo.rotateX(Math.PI / 2);
  const outer = new THREE.Mesh(outerGeo, outerMat);
  outer.castShadow = true;
  outer.receiveShadow = true;
  g.add(outer);

  const innerGeo = new THREE.CylinderGeometry(rInner, rInner, len, segs, 1, true);
  innerGeo.rotateX(Math.PI / 2);
  const innerMesh = new THREE.Mesh(innerGeo, innerMat);
  g.add(innerMesh);

  // Front bezel (-Z)
  const frontRing = new THREE.Mesh(new THREE.RingGeometry(rInner, rOuterBot, segs), outerMat);
  frontRing.position.z = -len / 2;
  frontRing.rotation.y = Math.PI;
  g.add(frontRing);

  // Rear bezel (+Z)
  const rearRing = new THREE.Mesh(new THREE.RingGeometry(rInner, rOuterTop, segs), outerMat);
  rearRing.position.z = len / 2;
  g.add(rearRing);

  parent.add(g);
  return g;
}

function addBevelExtrude(
  parent: THREE.Object3D,
  pts: [number, number][],
  depth: number,
  bevel: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rotateY = Math.PI / 2
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(rotateY);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Instanced Picatinny 1913 rail teeth along Z axis */
function addPicatinnyRail(
  parent: THREE.Object3D,
  x: number,
  y: number,
  zStart: number,
  zEnd: number,
  width: number,
  mat: THREE.Material,
  rotZ = 0
) {
  const minZ = Math.min(zStart, zEnd);
  const maxZ = Math.max(zStart, zEnd);
  const len = maxZ - minZ;
  const pitch = 0.011;
  const count = Math.max(2, Math.floor(len / pitch));

  const railGroup = new THREE.Group();
  railGroup.position.set(x, y, (minZ + maxZ) / 2);
  railGroup.rotation.z = rotZ;

  // Base strip
  addBox(railGroup, width, 0.005, len, 0, 0, 0, mat);

  // Instanced slots
  const toothGeo = new THREE.BoxGeometry(width + 0.002, 0.0045, 0.0055);
  const inst = new THREE.InstancedMesh(toothGeo, mat, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const z = -len / 2 + 0.006 + i * (len / count);
    dummy.position.set(0, 0.0042, z);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();
  railGroup.add(inst);
  parent.add(railGroup);
}

/** Physicalized reticle plane inside an optic window */
function createReticleMesh(
  tex: ProceduralTextureLibrary,
  opticType: 'holo' | 'lpvo' | 'micro' | 'collimator' | 'rmr',
  size: number,
  x: number,
  y: number,
  z: number,
  extraMats: THREE.Material[]
): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: tex.getReticleTexture(opticType),
    transparent: true,
    depthWrite: false,
    blending: opticType === 'lpvo' ? THREE.NormalBlending : THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  extraMats.push(mat);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  mesh.position.set(x, y, z);
  mesh.renderOrder = 10;
  return mesh;
}

/** EOTech EXPS3 holographic sight on slight riser */
function addEotechHolo(
  parent: THREE.Object3D,
  tex: ProceduralTextureLibrary,
  mats: WeaponMats,
  yBase: number,
  z: number,
  bodyMat: THREE.Material,
  reticles: THREE.Mesh[],
  extraMats: THREE.Material[]
) {
  const g = new THREE.Group();
  g.position.set(0, yBase, z);
  // Unity riser base
  addBox(g, 0.032, 0.015, 0.078, 0, 0.007, 0, mats.anodized);
  // Lower battery compartment forward hood
  addBox(g, 0.038, 0.022, 0.056, 0, 0.024, -0.024, bodyMat);
  // Transverse CR123 battery cap
  addCylZ(g, 0.009, 0.009, 0.044, 0.002, 0.023, -0.039, mats.steelDark, 14).rotation.z = Math.PI / 2;
  // Protective outer hood (left, right, top arch)
  const hoodY = 0.056;
  addBox(g, 0.005, 0.040, 0.068, -0.021, hoodY, 0.002, bodyMat);
  addBox(g, 0.005, 0.040, 0.068, 0.021, hoodY, 0.002, bodyMat);
  addBox(g, 0.047, 0.0055, 0.068, 0, hoodY + 0.019, 0.002, bodyMat);
  // Inner window frame
  addBox(g, 0.003, 0.030, 0.036, -0.016, hoodY - 0.001, 0.005, mats.anodized);
  addBox(g, 0.003, 0.030, 0.036, 0.016, hoodY - 0.001, 0.005, mats.anodized);
  // Front/rear tinted coated glass
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.031, 0.027), mats.lensTint);
  glass.position.set(0, hoodY - 0.001, -0.01);
  g.add(glass);
  // Brightness buttons
  addBox(g, 0.004, 0.006, 0.008, -0.022, 0.038, 0.028, mats.rubber);
  addBox(g, 0.004, 0.006, 0.008, 0.022, 0.038, 0.028, mats.rubber);
  // Collimated reticle centered on exact optic axis (y=0.055 relative to yBase)
  const ret = createReticleMesh(tex, 'holo', 0.024, 0, hoodY - 0.001, -0.004, extraMats);
  g.add(ret);
  reticles.push(ret);
  parent.add(g);
}

/** Aimpoint Micro T-2 on 1.93" skeletonized mount (true hollow bore) */
function addMicroT2(
  parent: THREE.Object3D,
  tex: ProceduralTextureLibrary,
  mats: WeaponMats,
  yBase: number,
  z: number,
  reticles: THREE.Mesh[],
  extraMats: THREE.Material[]
) {
  const g = new THREE.Group();
  g.position.set(0, yBase, z);
  const boreMat = new THREE.MeshBasicMaterial({ color: 0x0a0b0d, side: THREE.BackSide });
  extraMats.push(boreMat);

  // Skeleton riser legs
  addBox(g, 0.024, 0.008, 0.052, 0, 0.004, 0, mats.anodized);
  addBox(g, 0.012, 0.034, 0.022, -0.008, 0.022, -0.008, mats.anodized);
  addBox(g, 0.012, 0.034, 0.022, 0.008, 0.022, 0.008, mats.anodized);
  // Hollow tube housing
  const cy = 0.058;
  addHollowTubeZ(g, 0.0175, 0.0175, 0.0145, 0.064, 0, cy, 0, mats.anodized, boreMat, 24);
  // Objective rim collar
  addHollowTubeZ(g, 0.0195, 0.0185, 0.0148, 0.012, 0, cy, -0.031, mats.steelDark, boreMat, 24);
  // Rear eyepiece collar
  addHollowTubeZ(g, 0.019, 0.019, 0.0148, 0.010, 0, cy, 0.030, mats.steelDark, boreMat, 24);
  // Turret caps (seated cleanly outside outer tube wall)
  addCylZ(g, 0.0065, 0.0065, 0.008, 0, cy + 0.021, 0.002, mats.steelDark, 12).rotation.x = Math.PI / 2;
  addBox(g, 0.010, 0.010, 0.010, 0.020, cy + 0.004, 0.006, mats.anodized);
  // Battery dial knob
  addCylZ(g, 0.0085, 0.0085, 0.010, 0.022, cy - 0.004, -0.014, mats.steelDark, 14).rotation.y = Math.PI / 2;
  // Optical lenses (recessed & clear)
  const frontLens = new THREE.Mesh(new THREE.CircleGeometry(0.0145, 22), mats.lensTint);
  frontLens.position.set(0, cy, -0.033);
  frontLens.rotation.y = Math.PI;
  g.add(frontLens);
  const rearLens = new THREE.Mesh(new THREE.CircleGeometry(0.0145, 22), mats.lensClear);
  rearLens.position.set(0, cy, 0.032);
  g.add(rearLens);
  // Crisp floating red dot inside hollow tube
  const ret = createReticleMesh(tex, 'micro', 0.022, 0, cy, -0.004, extraMats);
  g.add(ret);
  reticles.push(ret);
  parent.add(g);
}

/** Razor-style 1-4x LPVO variable scope in bronze cantilever mount (true hollow bore) */
function addLpvoScope(
  parent: THREE.Object3D,
  tex: ProceduralTextureLibrary,
  mats: WeaponMats,
  yBase: number,
  z: number,
  reticles: THREE.Mesh[],
  extraMats: THREE.Material[]
) {
  const g = new THREE.Group();
  g.position.set(0, yBase, z);
  const cy = 0.054;
  const boreMat = new THREE.MeshBasicMaterial({ color: 0x090a0c, side: THREE.BackSide });
  extraMats.push(boreMat);

  // Cantilever dual-ring mount (pillars stop cleanly under tube outer wall)
  addBox(g, 0.024, 0.012, 0.095, 0, 0.006, 0.01, mats.anodized);
  addBox(g, 0.018, 0.026, 0.022, 0, 0.021, 0.04, mats.anodized);
  addBox(g, 0.018, 0.026, 0.022, 0, 0.021, -0.035, mats.anodized);
  addHollowTubeZ(g, 0.0215, 0.0215, 0.0172, 0.022, 0, cy, 0.04, mats.anodized, boreMat, 22);
  addHollowTubeZ(g, 0.0215, 0.0215, 0.0172, 0.022, 0, cy, -0.035, mats.anodized, boreMat, 22);
  // Main 30mm hollow bronze anodized tube
  addHollowTubeZ(g, 0.0175, 0.0175, 0.0148, 0.16, 0, cy, 0.005, mats.bronzeOptic, boreMat, 26);
  // Rear ocular flare & throw lever (hollow so you look straight through!)
  addHollowTubeZ(g, 0.023, 0.019, 0.0175, 0.055, 0, cy, 0.112, mats.bronzeOptic, boreMat, 26);
  addHollowTubeZ(g, 0.0245, 0.0245, 0.0178, 0.014, 0, cy, 0.088, mats.steelDark, boreMat, 26);
  addBox(g, 0.005, 0.018, 0.006, 0.022, cy + 0.019, 0.088, mats.steelDark, 0, 0, -0.5);
  // Objective bell (hollow)
  addHollowTubeZ(g, 0.018, 0.022, 0.0155, 0.052, 0, cy, -0.101, mats.bronzeOptic, boreMat, 26);
  // Turrets (seated outside 30mm tube wall so bore stays unobstructed)
  addCylZ(g, 0.010, 0.010, 0.016, 0, cy + 0.0255, 0.002, mats.bronzeOptic, 16).rotation.x = Math.PI / 2;
  addCylZ(g, 0.0095, 0.0095, 0.016, 0.025, cy, 0.002, mats.bronzeOptic, 16).rotation.y = Math.PI / 2;
  addCylZ(g, 0.0085, 0.0085, 0.014, -0.024, cy, 0.002, mats.steelDark, 16).rotation.y = Math.PI / 2;
  // Clear glass lenses
  const eyeLens = new THREE.Mesh(new THREE.CircleGeometry(0.0172, 24), mats.lensClear);
  eyeLens.position.set(0, cy, 0.138);
  g.add(eyeLens);
  const ret = createReticleMesh(tex, 'lpvo', 0.030, 0, cy, 0.095, extraMats);
  g.add(ret);
  reticles.push(ret);
  parent.add(g);
}

/** 1P87 collimator for AK-105 (true open window hood) */
function add1p87Collimator(
  parent: THREE.Object3D,
  tex: ProceduralTextureLibrary,
  mats: WeaponMats,
  yBase: number,
  z: number,
  reticles: THREE.Mesh[],
  extraMats: THREE.Material[]
) {
  const g = new THREE.Group();
  g.position.set(0, yBase, z);
  const cy = 0.056;
  // Lower mount & battery base (stops cleanly below window bottom!)
  addBox(g, 0.028, 0.022, 0.068, 0, 0.011, 0.004, mats.anodized);
  addBox(g, 0.044, 0.016, 0.054, 0, 0.030, 0.001, mats.anodized);
  // Hollow window frame (left wall, right wall, top hood)
  addBox(g, 0.006, 0.038, 0.054, -0.019, cy + 0.001, 0.001, mats.steelDark);
  addBox(g, 0.006, 0.038, 0.054, 0.019, cy + 0.001, 0.001, mats.steelDark);
  addBox(g, 0.044, 0.006, 0.054, 0, cy + 0.019, 0.001, mats.steelDark);
  // Brightness turret knob on left exterior wall
  addCylZ(g, 0.007, 0.007, 0.008, -0.025, 0.032, 0.008, mats.steelDark, 12).rotation.y = Math.PI / 2;
  const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.032, 0.031), mats.lensTint);
  lens.position.set(0, cy + 0.001, -0.020);
  g.add(lens);
  const ret = createReticleMesh(tex, 'collimator', 0.026, 0, cy + 0.001, -0.014, extraMats);
  g.add(ret);
  reticles.push(ret);
  parent.add(g);
}

/** 45° offset backup micro RMR sight */
function addCantedRmr(
  parent: THREE.Object3D,
  tex: ProceduralTextureLibrary,
  mats: WeaponMats,
  yBase: number,
  z: number,
  reticles: THREE.Mesh[],
  extraMats: THREE.Material[]
) {
  const g = new THREE.Group();
  g.position.set(0.019, yBase, z);
  g.rotation.z = -Math.PI / 4;
  // Offset arm
  addBox(g, 0.010, 0.040, 0.026, 0, 0.020, 0, mats.anodized);
  // RMR frame
  const ry = 0.048;
  addBox(g, 0.028, 0.007, 0.042, 0, ry - 0.011, 0, mats.fde);
  addBox(g, 0.003, 0.022, 0.016, -0.013, ry, -0.006, mats.fde);
  addBox(g, 0.003, 0.022, 0.016, 0.013, ry, -0.006, mats.fde);
  addBox(g, 0.029, 0.003, 0.016, 0, ry + 0.011, -0.006, mats.fde);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.022, 0.018), mats.lensTint);
  glass.position.set(0, ry, -0.010);
  g.add(glass);
  const ret = createReticleMesh(tex, 'rmr', 0.016, 0, ry, -0.005, extraMats);
  g.add(ret);
  reticles.push(ret);
  parent.add(g);
}

/** PEQ-15 dual-beam tactical laser box */
function addPeq15(parent: THREE.Object3D, mats: WeaponMats, x: number, y: number, z: number, colorMat?: THREE.Material) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const m = colorMat ?? mats.fde;
  addBox(g, 0.046, 0.023, 0.088, 0, 0, 0, m);
  addBox(g, 0.016, 0.026, 0.042, -0.015, 0.003, -0.012, m);
  addCylZ(g, 0.007, 0.007, 0.012, -0.014, 0.002, -0.046, mats.steelDark, 12);
  addCylZ(g, 0.006, 0.006, 0.012, 0.014, 0.001, -0.046, mats.steelDark, 12);
  // Subtle green/red emitter diodes
  const diodeMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  addCylZ(g, 0.0032, 0.0032, 0.004, 0.014, 0.001, -0.052, diodeMat, 10);
  // Selector knob
  addCylZ(g, 0.006, 0.006, 0.008, 0.010, 0.014, 0.014, mats.steelDark, 12).rotation.x = Math.PI / 2;
  parent.add(g);
}

/** SureFire Scout weapon flashlight */
function addScoutLight(parent: THREE.Object3D, mats: WeaponMats, x: number, y: number, z: number, bodyMat: THREE.Material) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  addBox(g, 0.014, 0.016, 0.036, -0.008, 0, 0.005, mats.anodized);
  addCylZ(g, 0.011, 0.011, 0.095, 0, 0, 0, bodyMat, 16);
  addCylZ(g, 0.0145, 0.012, 0.026, 0, 0, -0.055, bodyMat, 18);
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffe4b5,
    emissiveIntensity: 0.35,
    roughness: 0.1,
    metalness: 0.1,
  });
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.012, 16), lensMat);
  lens.position.set(0, 0, -0.0685);
  lens.rotation.y = Math.PI;
  g.add(lens);
  parent.add(g);
}

/** Quick-detach rifle suppressor with machined flutes & collar */
function addSuppressor(parent: THREE.Object3D, mats: WeaponMats, y: number, z: number, len: number, r: number, mat: THREE.Material) {
  const g = new THREE.Group();
  g.position.set(0, y, z);
  // Locking collar
  addCylZ(g, r * 1.12, r * 1.12, 0.028, 0, 0, len / 2 - 0.014, mats.steelDark, 20);
  // Main tube
  addCylZ(g, r, r, len, 0, 0, 0, mat, 22);
  // Weld rings
  addCylZ(g, r * 1.03, r * 1.03, 0.007, 0, 0, -len * 0.25, mats.steelDark, 20);
  addCylZ(g, r * 1.03, r * 1.03, 0.007, 0, 0, len * 0.1, mats.steelDark, 20);
  // Front endcap recess
  addCylZ(g, r * 0.42, r * 0.42, 0.006, 0, 0, -len / 2 - 0.001, mats.rubber, 16);
  parent.add(g);
}

/** Four-prong flash hider */
function addFlashHider(parent: THREE.Object3D, mats: WeaponMats, y: number, z: number) {
  const g = new THREE.Group();
  g.position.set(0, y, z);
  addCylZ(g, 0.0115, 0.0115, 0.024, 0, 0, 0.015, mats.steelDark, 14);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    addBox(g, 0.004, 0.004, 0.044, Math.cos(a) * 0.0085, Math.sin(a) * 0.0085, -0.016, mats.steelDark);
  }
  parent.add(g);
}

/** AR-15 style lower + upper receiver shared core */
function buildArPlatformBase(
  root: THREE.Group,
  boltGroup: THREE.Group,
  magGroup: THREE.Group,
  mats: WeaponMats,
  upperMat: THREE.Material,
  stockMat: THREE.Material,
  gripMat: THREE.Material,
  magMat: THREE.Material,
  handguardLen: number,
  barrelLen: number,
  railMat: THREE.Material,
  vertGrip: boolean
) {
  // Lower receiver profile
  addBox(root, 0.032, 0.048, 0.175, 0, -0.018, 0.01, mats.anodized);
  // Magwell flare
  addBox(root, 0.035, 0.062, 0.068, 0, -0.042, -0.068, mats.anodized, 0.08, 0, 0);
  // Upper receiver
  addBox(root, 0.034, 0.044, 0.185, 0, 0.016, 0.008, upperMat);
  // Shell deflector & forward assist
  addBox(root, 0.014, 0.018, 0.022, 0.022, 0.012, 0.036, upperMat);
  addCylZ(root, 0.007, 0.007, 0.030, 0.021, 0.004, 0.068, mats.steelDark, 12).rotation.x = 0.08;
  // Trigger guard & trigger blade
  addBox(root, 0.012, 0.004, 0.046, 0, -0.058, 0.002, mats.anodized);
  addBox(root, 0.004, 0.022, 0.008, 0, -0.044, 0.004, mats.steelDark, 0.25, 0, 0);
  // Pistol grip (ergonomic swept bevel)
  addBevelExtrude(
    root,
    [
      [-0.024, 0],
      [0.012, 0],
      [0.036, -0.095],
      [0.002, -0.102],
      [-0.018, -0.018],
    ],
    0.024,
    0.004,
    gripMat,
    0,
    -0.036,
    0.056
  );
  // Charging handle & animated bolt carrier
  addBox(root, 0.038, 0.010, 0.016, 0, 0.034, 0.098, mats.steelDark);
  boltGroup.position.set(0.0165, 0.018, -0.012);
  addBox(boltGroup, 0.004, 0.016, 0.062, 0, 0, 0, mats.steelChrome);
  addBox(boltGroup, 0.005, 0.012, 0.045, 0.002, 0, 0.005, mats.anodized);
  root.add(boltGroup);

  // Buffer tube + B5/SOPMOD stock
  addCylZ(root, 0.016, 0.016, 0.19, 0, 0.010, 0.195, mats.anodized, 18);
  // Castle nut
  addCylZ(root, 0.020, 0.020, 0.014, 0, 0.010, 0.106, mats.steelDark, 14);
  // Crane / Bravo stock body
  addBevelExtrude(
    root,
    [
      [-0.065, 0.028],
      [0.088, 0.028],
      [0.095, -0.090],
      [0.072, -0.092],
      [-0.018, -0.026],
      [-0.065, -0.018],
    ],
    0.036,
    0.005,
    stockMat,
    0,
    0.005,
    0.258
  );
  // Rubber buttpad
  addBox(root, 0.040, 0.118, 0.016, 0, -0.028, 0.354, mats.rubber);

  // Free-float quad / M-LOK handguard
  const hgCenterZ = -0.084 - handguardLen / 2;
  addBox(root, 0.040, 0.044, handguardLen, 0, 0.012, hgCenterZ, railMat);
  // Full-length monolithic top Picatinny rail
  addPicatinnyRail(root, 0, 0.038, 0.096, -0.084 - handguardLen + 0.01, 0.022, mats.anodized);
  // Side & bottom accessory rails
  addPicatinnyRail(root, 0, -0.012, -0.11, -0.084 - handguardLen + 0.02, 0.018, railMat, Math.PI);
  addPicatinnyRail(root, 0.022, 0.012, -0.11, -0.084 - handguardLen + 0.02, 0.016, railMat, -Math.PI / 2);
  addPicatinnyRail(root, -0.022, 0.012, -0.11, -0.084 - handguardLen + 0.02, 0.016, railMat, Math.PI / 2);

  // Heavy profile barrel extending out of handguard
  addCylZ(root, 0.0085, 0.010, barrelLen, 0, 0.012, -0.084 - barrelLen / 2, mats.steelDark, 16);

  // Forward grip (vertical stubby vs angled foregrip)
  const gripZ = -0.084 - handguardLen * 0.56;
  if (vertGrip) {
    addCylZ(root, 0.012, 0.014, 0.082, 0, -0.056, gripZ, mats.polymer, 14).rotation.x = Math.PI / 2;
    addBox(root, 0.022, 0.014, 0.032, 0, -0.020, gripZ, mats.anodized);
  } else {
    addBevelExtrude(
      root,
      [
        [-0.048, 0.006],
        [0.045, 0.006],
        [0.028, -0.026],
        [-0.032, -0.014],
      ],
      0.022,
      0.003,
      gripMat,
      0,
      -0.022,
      gripZ
    );
  }

  // Curved PMAG magazine (animated on reload)
  magGroup.position.set(0, -0.072, -0.072);
  addBevelExtrude(
    magGroup,
    [
      [-0.028, 0.04],
      [0.026, 0.04],
      [0.018, -0.05],
      [0.002, -0.115],
      [-0.052, -0.105],
      [-0.038, -0.04],
    ],
    0.024,
    0.003,
    magMat,
    0,
    -0.01,
    0
  );
  // Mag floorplate
  addBox(magGroup, 0.030, 0.010, 0.060, 0, -0.120, -0.026, mats.rubber, 0.16, 0, 0);
  root.add(magGroup);
}

/** Main factory for all 6 detailed firearm builds */
export function buildWeaponModel(
  id: WeaponId,
  tex: ProceduralTextureLibrary,
  isSoftwareGl: boolean
): BuiltWeapon {
  const spec = WEAPONS[id];
  const mats = createWeaponMaterials(tex, isSoftwareGl);
  const extraMats: THREE.Material[] = [];
  const reticleMeshes: THREE.Mesh[] = [];

  const root = new THREE.Group();
  root.name = `weapon_${id}`;
  const boltGroup = new THREE.Group();
  const magGroup = new THREE.Group();

  if (id === 'mk18') {
    buildArPlatformBase(
      root,
      boltGroup,
      magGroup,
      mats,
      mats.anodized,
      mats.polymerTan,
      mats.polymerTan,
      mats.polymerTan,
      0.24,
      0.30,
      mats.fde,
      false
    );
    addSuppressor(root, mats, 0.012, -0.47, 0.175, 0.020, mats.fde);
    addEotechHolo(root, tex, mats, 0.040, 0.015, mats.fde, reticleMeshes, extraMats);
    addCantedRmr(root, tex, mats, 0.020, -0.048, reticleMeshes, extraMats);
    addPeq15(root, mats, 0.0, 0.052, -0.26, mats.fde);
    addScoutLight(root, mats, 0.036, 0.014, -0.27, mats.fde);
  } else if (id === 'm4a1_b2') {
    buildArPlatformBase(
      root,
      boltGroup,
      magGroup,
      mats,
      mats.anodized,
      mats.polymerTan,
      mats.polymer,
      mats.polymer,
      0.31,
      0.44,
      mats.fde,
      true
    );
    addFlashHider(root, mats, 0.012, -0.54);
    addLpvoScope(root, tex, mats, 0.039, 0.005, reticleMeshes, extraMats);
    addCantedRmr(root, tex, mats, 0.022, -0.072, reticleMeshes, extraMats);
    addPeq15(root, mats, 0.0, 0.052, -0.32, mats.fde);
    addScoutLight(root, mats, 0.037, 0.014, -0.33, mats.anodized);
  } else if (id === 'mp5a3') {
    // Stamped steel MP5 receiver
    addBox(root, 0.034, 0.042, 0.24, 0, 0.010, 0.0, mats.steelDark);
    addCylZ(root, 0.014, 0.014, 0.27, 0, 0.030, -0.045, mats.steelDark, 16);
    // Lower trigger pack (polymer)
    addBox(root, 0.032, 0.034, 0.12, 0, -0.020, 0.038, mats.polymer);
    // Swept MP5 grip
    addBevelExtrude(
      root,
      [
        [-0.020, 0],
        [0.016, 0],
        [0.034, -0.090],
        [0.002, -0.098],
      ],
      0.024,
      0.004,
      mats.polymer,
      0,
      -0.028,
      0.058
    );
    // Animated cocking handle in front tube
    boltGroup.position.set(-0.020, 0.032, -0.145);
    addCylZ(boltGroup, 0.006, 0.006, 0.028, 0, 0, 0, mats.steelDark, 10).rotation.z = Math.PI / 2;
    root.add(boltGroup);
    // Retractable A3 stock rails + buttplate
    addBox(root, 0.006, 0.012, 0.20, -0.020, 0.010, 0.20, mats.steelDark);
    addBox(root, 0.006, 0.012, 0.20, 0.020, 0.010, 0.20, mats.steelDark);
    addBox(root, 0.036, 0.098, 0.018, 0, -0.014, 0.302, mats.rubber);
    // Tri-rail handguard + suppressor
    addBox(root, 0.040, 0.046, 0.155, 0, -0.002, -0.165, mats.polymer);
    addPicatinnyRail(root, 0, 0.044, 0.06, -0.12, 0.020, mats.anodized);
    addCylZ(root, 0.008, 0.008, 0.11, 0, 0.010, -0.25, mats.steelDark, 16);
    addSuppressor(root, mats, 0.012, -0.37, 0.195, 0.020, mats.anodized);
    addMicroT2(root, tex, mats, 0.044, 0.01, reticleMeshes, extraMats);
    addScoutLight(root, mats, 0.031, 0.004, -0.20, mats.anodized);
    // Curved 9mm steel mag
    magGroup.position.set(0, -0.024, -0.055);
    addBevelExtrude(
      magGroup,
      [
        [-0.018, 0.01],
        [0.018, 0.01],
        [0.010, -0.095],
        [-0.010, -0.165],
        [-0.040, -0.155],
        [-0.022, -0.088],
      ],
      0.018,
      0.0025,
      mats.steelDark,
      0,
      0,
      0
    );
    root.add(magGroup);
  } else if (id === 'ak105') {
    // Milled AK receiver & B-33 hinged dust cover
    addBox(root, 0.036, 0.050, 0.25, 0, 0.004, 0.01, mats.steelDark);
    addBox(root, 0.034, 0.022, 0.22, 0, 0.033, 0.02, mats.anodized);
    addPicatinnyRail(root, 0, 0.045, 0.115, -0.195, 0.022, mats.anodized);
    // B-30 tactical lower handguard (olive drab accent)
    addBox(root, 0.042, 0.042, 0.20, 0, 0.002, -0.195, mats.olive);
    addPicatinnyRail(root, 0.024, 0.002, -0.11, -0.28, 0.016, mats.anodized, -Math.PI / 2);
    // Gas tube & barrel
    addCylZ(root, 0.010, 0.010, 0.18, 0, 0.028, -0.195, mats.steelDark, 14);
    addCylZ(root, 0.009, 0.0105, 0.28, 0, 0.010, -0.255, mats.steelDark, 16);
    // Bulgarian booster cone flash hider
    addCylZ(root, 0.018, 0.013, 0.072, 0, 0.012, -0.46, mats.steelDark, 18);
    // AK grip & trigger
    addBox(root, 0.012, 0.004, 0.044, 0, -0.040, 0.036, mats.steelDark);
    addBevelExtrude(
      root,
      [
        [-0.018, 0],
        [0.016, 0],
        [0.040, -0.095],
        [0.008, -0.102],
      ],
      0.024,
      0.004,
      mats.polymer,
      0,
      -0.022,
      0.088
    );
    // Animated AK bolt carrier handle
    boltGroup.position.set(0.024, 0.018, -0.018);
    addBox(boltGroup, 0.008, 0.014, 0.068, 0, 0, 0, mats.steelChrome);
    addCylZ(boltGroup, 0.006, 0.006, 0.026, 0.012, 0, 0.014, mats.steelDark, 10).rotation.z = Math.PI / 2;
    root.add(boltGroup);
    // PT-1 folding skeleton stock
    addBox(root, 0.028, 0.016, 0.21, 0, 0.016, 0.235, mats.anodized);
    addBox(root, 0.028, 0.016, 0.19, 0, -0.022, 0.228, mats.anodized, -0.22, 0, 0);
    addBox(root, 0.032, 0.108, 0.016, 0, -0.014, 0.342, mats.rubber);
    // RK-1 vertical grip
    addCylZ(root, 0.012, 0.013, 0.088, 0, -0.058, -0.215, mats.polymer, 14).rotation.x = Math.PI / 2;
    // Iconic deeply curved 5.45 magazine
    magGroup.position.set(0, -0.024, -0.065);
    addBevelExtrude(
      magGroup,
      [
        [-0.028, 0.02],
        [0.024, 0.02],
        [0.014, -0.075],
        [-0.018, -0.165],
        [-0.070, -0.145],
        [-0.042, -0.065],
      ],
      0.025,
      0.003,
      mats.olive,
      0,
      0,
      0
    );
    root.add(magGroup);
    add1p87Collimator(root, tex, mats, 0.045, 0.015, reticleMeshes, extraMats);
    addCantedRmr(root, tex, mats, 0.022, -0.055, reticleMeshes, extraMats);
    addPeq15(root, mats, 0.0, 0.052, -0.24, mats.anodized);
    addScoutLight(root, mats, 0.036, 0.008, -0.26, mats.anodized);
  } else if (id === 'mcx_rattler') {
    // Compact monolithic SIG MCX tungsten grey receiver + tucked suppressor
    addBox(root, 0.036, 0.054, 0.21, 0, 0.010, -0.005, mats.tungsten);
    addBox(root, 0.034, 0.042, 0.16, 0, -0.028, -0.015, mats.tungsten);
    // Wide M-LOK handguard tucking suppressor inside
    addBox(root, 0.044, 0.052, 0.175, 0, 0.012, -0.185, mats.tungsten);
    addPicatinnyRail(root, 0, 0.040, 0.09, -0.265, 0.022, mats.anodized);
    addSuppressor(root, mats, 0.012, -0.32, 0.20, 0.022, mats.anodized);
    // Minimalist folding stock
    addBox(root, 0.018, 0.014, 0.195, 0, 0.012, 0.195, mats.steelDark);
    addBox(root, 0.026, 0.098, 0.016, 0, -0.016, 0.292, mats.rubber);
    // Grip
    addBevelExtrude(
      root,
      [
        [-0.020, 0],
        [0.014, 0],
        [0.030, -0.092],
        [0.0, -0.098],
      ],
      0.024,
      0.004,
      mats.polymer,
      0,
      -0.034,
      0.045
    );
    // Animated bolt
    boltGroup.position.set(0.0185, 0.016, -0.012);
    addBox(boltGroup, 0.004, 0.016, 0.058, 0, 0, 0, mats.steelChrome);
    root.add(boltGroup);
    // 300 BLK magazine
    magGroup.position.set(0, -0.068, -0.068);
    addBevelExtrude(
      magGroup,
      [
        [-0.026, 0.035],
        [0.024, 0.035],
        [0.016, -0.048],
        [0.0, -0.105],
        [-0.048, -0.098],
        [-0.035, -0.038],
      ],
      0.024,
      0.003,
      mats.polymer,
      0,
      0,
      0
    );
    root.add(magGroup);
    addMicroT2(root, tex, mats, 0.046, 0.015, reticleMeshes, extraMats);
    addPeq15(root, mats, 0.0, 0.054, -0.20, mats.anodized);
    addScoutLight(root, mats, 0.032, 0.012, -0.20, mats.anodized);
  } else {
    // G19X Tactical Sidearm
    // Coyote stippled polymer frame
    addBox(root, 0.028, 0.024, 0.165, 0, 0.002, -0.042, mats.polymerTan);
    addBevelExtrude(
      root,
      [
        [-0.022, 0],
        [0.020, 0],
        [0.040, -0.102],
        [-0.004, -0.108],
      ],
      0.027,
      0.004,
      mats.polymerTan,
      0,
      -0.006,
      0.012
    );
    // Trigger guard
    addBox(root, 0.014, 0.004, 0.044, 0, -0.032, -0.022, mats.polymerTan);
    addBox(root, 0.005, 0.018, 0.008, 0, -0.020, -0.018, mats.steelDark, 0.25, 0, 0);
    // Animated DLC slide
    boltGroup.position.set(0, 0.024, -0.042);
    addBox(boltGroup, 0.0265, 0.024, 0.172, 0, 0, 0, mats.anodized);
    // Milled open-emitter RMR riding on slide
    addBox(boltGroup, 0.025, 0.006, 0.038, 0, 0.015, 0.052, mats.fde);
    addBox(boltGroup, 0.003, 0.019, 0.014, -0.011, 0.024, 0.047, mats.fde);
    addBox(boltGroup, 0.003, 0.019, 0.014, 0.011, 0.024, 0.047, mats.fde);
    addBox(boltGroup, 0.025, 0.003, 0.014, 0, 0.033, 0.047, mats.fde);
    const rmrGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.019, 0.016), mats.lensTint);
    rmrGlass.position.set(0, 0.024, 0.044);
    boltGroup.add(rmrGlass);
    const rmrRet = createReticleMesh(tex, 'rmr', 0.014, 0, 0.024, 0.048, extraMats);
    boltGroup.add(rmrRet);
    reticleMeshes.push(rmrRet);
    root.add(boltGroup);
    // Threaded match barrel tip
    addCylZ(root, 0.0068, 0.0068, 0.042, 0, 0.024, -0.140, mats.steelChrome, 14);
    // Compact pistol light
    addBox(root, 0.028, 0.022, 0.068, 0, -0.019, -0.105, mats.anodized);
    const pLens = new THREE.Mesh(
      new THREE.CircleGeometry(0.009, 14),
      new THREE.MeshBasicMaterial({ color: 0xfff0d0 })
    );
    pLens.position.set(0, -0.019, -0.1395);
    pLens.rotation.y = Math.PI;
    root.add(pLens);
    // Extended magazine
    magGroup.position.set(0, -0.065, 0.030);
    addBox(magGroup, 0.020, 0.068, 0.034, 0, -0.025, 0.008, mats.polymerTan, 0.2, 0, 0);
    root.add(magGroup);
  }

  // Anchors driven directly from WeaponSpec so beams, flashes, and casings match model geometry
  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.position.set(...spec.muzzleOffset);
  root.add(muzzleAnchor);

  const lightAnchor = new THREE.Object3D();
  lightAnchor.position.set(...spec.lightOffset);
  root.add(lightAnchor);

  const laserAnchor = new THREE.Object3D();
  laserAnchor.position.set(...spec.laserOffset);
  root.add(laserAnchor);

  const ejectionAnchor = new THREE.Object3D();
  ejectionAnchor.position.set(...spec.ejectionOffset);
  root.add(ejectionAnchor);

  return {
    id,
    group: root,
    boltGroup,
    magGroup,
    muzzleAnchor,
    lightAnchor,
    laserAnchor,
    ejectionAnchor,
    reticleMeshes,
    dispose: () => {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      });
      for (const m of mats.all) m.dispose();
      for (const m of extraMats) m.dispose();
    },
  };
}
