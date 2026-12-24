import * as THREE from 'three';
import type { PlayerSnapshot, Team } from '../shared/protocol.ts';
import type { PrimaryWeaponId } from '../shared/weapons.ts';
import type { ProceduralTextureLibrary } from './textures.ts';
import { buildWeaponModel, type BuiltWeapon } from './weaponModels.ts';

export interface RemoteOperatorRig {
  id: string;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  upperPivot: THREE.Group;
  headGroup: THREE.Group;
  weaponMount: THREE.Group;
  weapon: BuiltWeapon;
  weaponId: PrimaryWeaponId | 'g19x';
  team: Team;
  flashlightCone: THREE.Mesh;
  spotLight: THREE.SpotLight;
  spotTarget: THREE.Object3D;
  laserLine: THREE.Line;
  laserDot: THREE.Mesh;
  dispose: () => void;
}

export function createRemoteOperator(
  snap: PlayerSnapshot,
  tex: ProceduralTextureLibrary,
  isSoftwareGl: boolean
): RemoteOperatorRig {
  const root = new THREE.Group();
  root.position.set(snap.x, snap.y, snap.z);

  const isAlpha = snap.team === 'alpha';
  const uniformColor = isAlpha ? 0x3b4236 : 0x5c4f41;
  const rigColor = isAlpha ? 0x262b23 : 0x3d352c;
  const helmetColor = isAlpha ? 0x2c3228 : 0x55483a;
  const patchColor = isAlpha ? 0xd4a14c : 0xc2493e;

  const uniformMat = new THREE.MeshStandardMaterial({ color: uniformColor, roughness: 0.9, metalness: 0.02 });
  const rigMat = new THREE.MeshStandardMaterial({ color: rigColor, roughness: 0.85, metalness: 0.05 });
  const gearMat = new THREE.MeshStandardMaterial({ color: 0x1c1f22, roughness: 0.72, metalness: 0.15 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: helmetColor, roughness: 0.56, metalness: 0.18 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x9b7a62, roughness: 0.85, metalness: 0.0 });
  const patchMat = new THREE.MeshStandardMaterial({
    color: patchColor,
    emissive: patchColor,
    emissiveIntensity: 0.45,
    roughness: 0.6,
  });

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Boots + legs
  const legGeo = new THREE.BoxGeometry(0.18, 0.80, 0.20);
  const legL = new THREE.Mesh(legGeo, uniformMat);
  legL.position.set(-0.13, 0.42, 0);
  legL.castShadow = true;
  bodyPivot.add(legL);
  const legR = new THREE.Mesh(legGeo, uniformMat);
  legR.position.set(0.13, 0.42, 0);
  legR.castShadow = true;
  bodyPivot.add(legR);

  // Kneepads & boots
  const padGeo = new THREE.BoxGeometry(0.14, 0.12, 0.06);
  const padL = new THREE.Mesh(padGeo, gearMat);
  padL.position.set(-0.13, 0.44, -0.105);
  bodyPivot.add(padL);
  const padR = new THREE.Mesh(padGeo, gearMat);
  padR.position.set(0.13, 0.44, -0.105);
  bodyPivot.add(padR);

  const bootGeo = new THREE.BoxGeometry(0.16, 0.14, 0.26);
  const bootL = new THREE.Mesh(bootGeo, gearMat);
  bootL.position.set(-0.13, 0.07, -0.04);
  bodyPivot.add(bootL);
  const bootR = new THREE.Mesh(bootGeo, gearMat);
  bootR.position.set(0.13, 0.07, -0.04);
  bodyPivot.add(bootR);

  // Lean & crouch upper body pivot (around waist y = 0.84)
  const upperPivot = new THREE.Group();
  upperPivot.position.set(0, 0.84, 0);
  bodyPivot.add(upperPivot);

  // Torso + ballistic plate carrier + mag pouches
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.56, 0.26), uniformMat);
  torso.position.set(0, 0.28, 0);
  torso.castShadow = true;
  upperPivot.add(torso);

  const carrier = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.42, 0.30), rigMat);
  carrier.position.set(0, 0.32, 0);
  carrier.castShadow = true;
  upperPivot.add(carrier);

  const pouchGeo = new THREE.BoxGeometry(0.08, 0.14, 0.07);
  for (let i = -1; i <= 1; i++) {
    const p = new THREE.Mesh(pouchGeo, gearMat);
    p.position.set(i * 0.105, 0.21, -0.17);
    upperPivot.add(p);
  }

  // Team IFF shoulder chem patches for instant CQB identification
  const patchGeo = new THREE.BoxGeometry(0.03, 0.05, 0.08);
  const patchL = new THREE.Mesh(patchGeo, patchMat);
  patchL.position.set(-0.245, 0.46, 0);
  upperPivot.add(patchL);
  const patchR = new THREE.Mesh(patchGeo, patchMat);
  patchR.position.set(0.245, 0.46, 0);
  upperPivot.add(patchR);

  // Head + Ops-Core high-cut helmet + NVG mount + ear pro + balaclava
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.68, 0);
  upperPivot.add(headGroup);

  const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.25, 0.23), gearMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);
  const eyesBand = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.06, 0.04), skinMat);
  eyesBand.position.set(0, 0.03, -0.105);
  headGroup.add(eyesBand);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.148, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), helmetMat);
  helmet.position.set(0, 0.03, 0.005);
  helmet.scale.set(0.95, 1.0, 1.08);
  helmet.castShadow = true;
  headGroup.add(helmet);
  // NVG shroud & goggles silhouette
  const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.04), gearMat);
  shroud.position.set(0, 0.095, -0.145);
  headGroup.add(shroud);
  // Comms earcups
  const cupGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.04, 10);
  cupGeo.rotateZ(Math.PI / 2);
  const cupL = new THREE.Mesh(cupGeo, gearMat);
  cupL.position.set(-0.135, 0.01, 0);
  headGroup.add(cupL);
  const cupR = new THREE.Mesh(cupGeo, gearMat);
  cupR.position.set(0.135, 0.01, 0);
  headGroup.add(cupR);

  // Arms aiming weapon forward (-Z)
  const armGeo = new THREE.BoxGeometry(0.11, 0.11, 0.44);
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0.16, 0.47, -0.12);
  upperPivot.add(weaponMount);

  const armR = new THREE.Mesh(armGeo, uniformMat);
  armR.position.set(0.03, -0.05, -0.12);
  weaponMount.add(armR);
  const armL = new THREE.Mesh(armGeo, uniformMat);
  armL.position.set(-0.22, -0.05, -0.22);
  armL.rotation.y = -0.35;
  weaponMount.add(armL);

  const weaponId = snap.activeSlot === 'secondary' ? 'g19x' : snap.primaryWeapon;
  const weapon = buildWeaponModel(weaponId, tex, isSoftwareGl);
  weapon.group.position.set(0, 0, -0.26);
  weaponMount.add(weapon.group);

  // Subtle volumetric-style flashlight cone
  const coneGeo = new THREE.ConeGeometry(0.95, 5.2, 16, 1, true);
  coneGeo.rotateX(Math.PI / 2);
  coneGeo.translate(0, 0, -2.6);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xffeacc,
    transparent: true,
    opacity: 0.075,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const flashlightCone = new THREE.Mesh(coneGeo, coneMat);
  flashlightCone.position.set(0.036, 0.012, -0.58);
  flashlightCone.visible = snap.flashlightOn;
  weaponMount.add(flashlightCone);

  const spotLight = new THREE.SpotLight(0xfff0d4, snap.flashlightOn ? 18 : 0, 18, Math.PI / 5.5, 0.5, 1.5);
  spotLight.position.set(0.036, 0.012, -0.58);
  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(0.036, 0.012, -6.0);
  weaponMount.add(spotLight);
  weaponMount.add(spotTarget);
  spotLight.target = spotTarget;

  // Remote IR/visible laser beam
  const laserGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, -10),
  ]);
  const laserMat = new THREE.LineBasicMaterial({
    color: 0x4ade80,
    transparent: true,
    opacity: 0.55,
  });
  const laserLine = new THREE.Line(laserGeo, laserMat);
  laserLine.visible = snap.laserOn;
  weaponMount.add(laserLine);

  const laserDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.03, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x6dff9e })
  );
  laserDot.visible = snap.laserOn;
  weaponMount.add(laserDot);

  // Soft grounded contact shadow blob
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 1.1),
    new THREE.MeshBasicMaterial({
      map: tex.contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.6,
    })
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.015;
  root.add(contact);

  const matsToDispose = [uniformMat, rigMat, gearMat, helmetMat, skinMat, patchMat, coneMat, laserMat];

  return {
    id: snap.id,
    root,
    bodyPivot,
    upperPivot,
    headGroup,
    weaponMount,
    weapon,
    weaponId,
    team: snap.team,
    flashlightCone,
    spotLight,
    spotTarget,
    laserLine,
    laserDot,
    dispose: () => {
      weapon.dispose();
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      });
      for (const m of matsToDispose) m.dispose();
      (laserDot.material as THREE.Material).dispose();
      (contact.material as THREE.Material).dispose();
    },
  };
}
