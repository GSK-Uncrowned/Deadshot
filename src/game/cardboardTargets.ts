import * as THREE from 'three';
import type { MapId } from '../shared/maps.ts';

export interface TargetPlacement {
  x: number;
  z: number;
  yaw: number;
  /** Optional stand height offset if placed on a slight curb/sidewalk */
  y?: number;
}

export interface PracticeTargetRig {
  id: number;
  root: THREE.Group;
  pivot: THREE.Group;
  hitMeshes: THREE.Object3D[];
  holes: THREE.Mesh[];
  hp: number;
  down: boolean;
  downTimer: number;
  angle: number;
  wobble: number;
  wobbleVel: number;
}

export interface PracticeTargetSet {
  group: THREE.Group;
  targets: PracticeTargetRig[];
  hitMeshes: THREE.Object3D[];
  holeGeo: THREE.CircleGeometry;
  holeMat: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export const TARGET_PLACEMENTS: Record<MapId, TargetPlacement[]> = {
  killhouse: [
    // Near Alpha entry & west breach rooms (instant visual feedback!)
    { x: -8.6, z: -6.0, yaw: -Math.PI * 0.5 },
    { x: -9.8, z: -0.2, yaw: -Math.PI * 0.52 },
    { x: -6.8, z: 2.2, yaw: -Math.PI * 0.58 },
    { x: -7.8, z: 6.6, yaw: -Math.PI * 0.72 },
    // Center doorways & courtyard
    { x: -2.4, z: -6.4, yaw: -Math.PI * 0.42 },
    { x: 1.6, z: -2.2, yaw: -Math.PI * 0.35 },
    { x: -1.8, z: 2.6, yaw: -Math.PI * 0.65 },
    { x: 2.4, z: 6.4, yaw: -Math.PI * 0.75 },
    // East breach corridor
    { x: 6.8, z: -5.8, yaw: -Math.PI * 0.5 },
    { x: 6.9, z: 0.2, yaw: -Math.PI * 0.5 },
    { x: 6.8, z: 6.0, yaw: -Math.PI * 0.5 },
    { x: 11.4, z: -2.6, yaw: -Math.PI * 0.5 },
  ],
  warehouse: [
    { x: -9.2, z: -6.5, yaw: -Math.PI * 0.5 },
    { x: -5.0, z: -9.5, yaw: -Math.PI * 0.45 },
    { x: -4.2, z: -4.8, yaw: -Math.PI * 0.55 },
    { x: -3.2, z: 2.0, yaw: -Math.PI * 0.65 },
    { x: 0.0, z: -3.6, yaw: -Math.PI * 0.5 },
    { x: 3.4, z: 0.4, yaw: -Math.PI * 0.5 },
    { x: 4.5, z: -5.4, yaw: -Math.PI * 0.42 },
    { x: 4.5, z: 6.2, yaw: -Math.PI * 0.68 },
    { x: 9.8, z: -2.2, yaw: -Math.PI * 0.5 },
    { x: 12.2, z: 4.8, yaw: -Math.PI * 0.55 },
  ],
  office: [
    { x: -8.6, z: -3.2, yaw: -Math.PI * 0.5 },
    { x: -8.6, z: 3.2, yaw: -Math.PI * 0.5 },
    { x: -5.6, z: -4.0, yaw: -Math.PI * 0.5 },
    { x: -2.4, z: -7.0, yaw: -Math.PI * 0.35 },
    { x: 0.0, z: -3.6, yaw: -Math.PI * 0.5 },
    { x: 0.0, z: 3.6, yaw: -Math.PI * 0.5 },
    { x: 5.6, z: -3.8, yaw: -Math.PI * 0.5 },
    { x: 5.6, z: 3.8, yaw: -Math.PI * 0.5 },
    { x: 9.2, z: -2.8, yaw: -Math.PI * 0.5 },
    { x: 9.2, z: 2.8, yaw: -Math.PI * 0.5 },
  ],
  motel: [
    { x: -9.8, z: -3.6, yaw: -Math.PI * 0.5 },
    { x: -6.2, z: -4.8, yaw: -Math.PI * 0.5, y: 0.12 },
    { x: -3.8, z: 0.0, yaw: -Math.PI * 0.5 },
    { x: 0.0, z: -4.6, yaw: -Math.PI * 0.5, y: 0.12 },
    { x: 0.0, z: 4.6, yaw: -Math.PI * 0.5, y: 0.12 },
    { x: 3.8, z: 0.0, yaw: -Math.PI * 0.5 },
    { x: 6.4, z: -3.4, yaw: -Math.PI * 0.5 },
    { x: 6.4, z: 3.4, yaw: -Math.PI * 0.5 },
    { x: 10.2, z: -4.8, yaw: -Math.PI * 0.5, y: 0.12 },
    { x: 10.2, z: 4.8, yaw: -Math.PI * 0.5, y: 0.12 },
  ],
};

function makeCardboardTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 768;
  const ctx = c.getContext('2d')!;

  // Base corrugated kraft tan
  ctx.fillStyle = '#bd9a68';
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle horizontal corrugation flutes
  for (let y = 0; y < c.height; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? 'rgba(72, 48, 22, 0.09)' : 'rgba(255, 240, 210, 0.05)';
    ctx.fillRect(0, y, c.width, 3);
  }

  // Soft fiber grain specks
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * c.width;
    const y = Math.random() * c.height;
    ctx.fillStyle = Math.random() < 0.5 ? 'rgba(60, 42, 20, 0.12)' : 'rgba(255, 236, 200, 0.09)';
    ctx.fillRect(x, y, 2, 1);
  }

  // Slight edge shading
  ctx.strokeStyle = 'rgba(58, 40, 20, 0.5)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, c.width - 10, c.height - 10);

  // Perforated IPSC scoring zone outlines
  ctx.strokeStyle = 'rgba(66, 46, 24, 0.58)';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);

  // D-zone outer contour
  ctx.strokeRect(32, 32, c.width - 64, c.height - 64);

  // C-zone inner torso
  ctx.beginPath();
  ctx.moveTo(148, 96);
  ctx.lineTo(364, 96);
  ctx.lineTo(416, 220);
  ctx.lineTo(416, 610);
  ctx.lineTo(332, 690);
  ctx.lineTo(180, 690);
  ctx.lineTo(96, 610);
  ctx.lineTo(96, 220);
  ctx.closePath();
  ctx.stroke();

  // A-zone center vital rectangle (bold enough to read downrange through optics)
  ctx.setLineDash([8, 5]);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(52, 36, 18, 0.78)';
  ctx.strokeRect(166, 200, 180, 320);

  // Subtle center crosshair dot for zeroing optics
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(138, 36, 28, 0.85)';
  ctx.beginPath();
  ctx.arc(256, 330, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(138, 36, 28, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(256, 330, 44, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp stenciled zone marks
  ctx.fillStyle = 'rgba(58, 40, 22, 0.65)';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('A', 256, 256);
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('C', 256, 162);
  ctx.fillText('D', 64, 82);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeHeadCardboardTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#bd9a68';
  ctx.fillRect(0, 0, c.width, c.height);
  for (let y = 0; y < c.height; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? 'rgba(72, 48, 22, 0.09)' : 'rgba(255, 240, 210, 0.05)';
    ctx.fillRect(0, y, c.width, 3);
  }
  ctx.strokeStyle = 'rgba(58, 40, 20, 0.5)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, c.width - 10, c.height - 10);

  // Head A-zone box
  ctx.strokeStyle = 'rgba(52, 36, 18, 0.78)';
  ctx.lineWidth = 4;
  ctx.setLineDash([8, 6]);
  ctx.strokeRect(48, 40, 160, 170);
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(138, 36, 28, 0.85)';
  ctx.beginPath();
  ctx.arc(128, 120, 10, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createCardboardTargetSet(
  mapId: MapId,
  isSoftwareGl: boolean
): PracticeTargetSet {
  const group = new THREE.Group();
  group.name = `practice_targets_${mapId}`;

  const torsoTex = makeCardboardTexture();
  const headTex = makeHeadCardboardTexture();

  const cardFrontMat = new THREE.MeshStandardMaterial({
    map: torsoTex,
    roughness: 0.92,
    metalness: 0.0,
  });
  const headFrontMat = new THREE.MeshStandardMaterial({
    map: headTex,
    roughness: 0.92,
    metalness: 0.0,
  });
  const cardBackMat = new THREE.MeshStandardMaterial({
    color: 0x9b7a4e,
    roughness: 0.95,
    metalness: 0.0,
  });
  const cardEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x7c5f3a,
    roughness: 0.96,
    metalness: 0.0,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x9e7d52,
    roughness: 0.88,
    metalness: 0.0,
  });
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x26292e,
    roughness: 0.62,
    metalness: 0.55,
  });
  const holeGeo = new THREE.CircleGeometry(0.022, 8);
  const holeMat = new THREE.MeshBasicMaterial({
    color: 0x16100a,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  // Shared geometries
  const hRailGeo = new THREE.BoxGeometry(0.66, 0.045, 0.06);
  const hFootGeo = new THREE.BoxGeometry(0.06, 0.04, 0.56);
  const socketGeo = new THREE.BoxGeometry(0.065, 0.22, 0.065);
  const stickGeo = new THREE.BoxGeometry(0.042, 1.38, 0.024);
  const torsoGeo = new THREE.BoxGeometry(0.46, 0.68, 0.022);
  const headGeo = new THREE.BoxGeometry(0.18, 0.22, 0.022);

  const torsoMats = [
    cardEdgeMat,
    cardEdgeMat,
    cardEdgeMat,
    cardEdgeMat,
    cardFrontMat,
    cardBackMat,
  ];
  const headMats = [
    cardEdgeMat,
    cardEdgeMat,
    cardEdgeMat,
    cardEdgeMat,
    headFrontMat,
    cardBackMat,
  ];

  const targets: PracticeTargetRig[] = [];
  const allHitMeshes: THREE.Object3D[] = [];
  const placements = TARGET_PLACEMENTS[mapId];

  placements.forEach((pl, idx) => {
    const root = new THREE.Group();
    root.position.set(pl.x, pl.y ?? 0, pl.z);
    root.rotation.y = pl.yaw;

    // Heavy steel H-stand base
    const centerBar = new THREE.Mesh(hRailGeo, baseMat);
    centerBar.position.set(0, 0.022, 0);
    root.add(centerBar);

    const leftFoot = new THREE.Mesh(hFootGeo, baseMat);
    leftFoot.position.set(-0.29, 0.02, 0);
    root.add(leftFoot);

    const rightFoot = new THREE.Mesh(hFootGeo, baseMat);
    rightFoot.position.set(0.29, 0.02, 0);
    root.add(rightFoot);

    // Side upright steel sockets
    const leftSock = new THREE.Mesh(socketGeo, baseMat);
    leftSock.position.set(-0.20, 0.13, 0);
    root.add(leftSock);

    const rightSock = new THREE.Mesh(socketGeo, baseMat);
    rightSock.position.set(0.20, 0.13, 0);
    root.add(rightSock);

    // Hinged pivot group for knockdown tip-over physics
    const pivot = new THREE.Group();
    pivot.position.set(0, 0.22, 0);
    root.add(pivot);

    // Twin 1x2 wooden furring sticks
    const leftStick = new THREE.Mesh(stickGeo, woodMat);
    leftStick.position.set(-0.20, 0.69, -0.015);
    leftStick.castShadow = !isSoftwareGl;
    pivot.add(leftStick);

    const rightStick = new THREE.Mesh(stickGeo, woodMat);
    rightStick.position.set(0.20, 0.69, -0.015);
    rightStick.castShadow = !isSoftwareGl;
    pivot.add(rightStick);

    // Corrugated cardboard torso silhouette
    const torso = new THREE.Mesh(torsoGeo, torsoMats);
    torso.position.set(0, 1.02, 0.008);
    torso.castShadow = !isSoftwareGl;
    torso.receiveShadow = true;
    torso.userData = { targetId: idx, zone: 'torso' };
    pivot.add(torso);

    // Corrugated cardboard head box
    const head = new THREE.Mesh(headGeo, headMats);
    head.position.set(0, 1.47, 0.008);
    head.castShadow = !isSoftwareGl;
    head.receiveShadow = true;
    head.userData = { targetId: idx, zone: 'head' };
    pivot.add(head);

    group.add(root);
    const rig: PracticeTargetRig = {
      id: idx,
      root,
      pivot,
      hitMeshes: [torso, head],
      holes: [],
      hp: 2,
      down: false,
      downTimer: 0,
      angle: 0,
      wobble: 0,
      wobbleVel: 0,
    };
    targets.push(rig);
    allHitMeshes.push(torso, head);
  });

  return {
    group,
    targets,
    hitMeshes: allHitMeshes,
    holeGeo,
    holeMat,
    dispose: () => {
      torsoTex.dispose();
      headTex.dispose();
      cardFrontMat.dispose();
      headFrontMat.dispose();
      cardBackMat.dispose();
      cardEdgeMat.dispose();
      woodMat.dispose();
      baseMat.dispose();
      holeGeo.dispose();
      holeMat.dispose();
      hRailGeo.dispose();
      hFootGeo.dispose();
      socketGeo.dispose();
      stickGeo.dispose();
      torsoGeo.dispose();
      headGeo.dispose();
    },
  };
}
