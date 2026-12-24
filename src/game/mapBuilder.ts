import * as THREE from 'three';
import type { MapDefinition, MapId } from '../shared/maps.ts';
import { MAPS } from '../shared/maps.ts';
import type { ProceduralTextureLibrary } from './textures.ts';

export interface BuiltMap {
  id: MapId;
  group: THREE.Group;
  rainPoints: THREE.Points | null;
  lights: THREE.Light[];
  dispose: () => void;
}

export function buildMapScene(
  mapId: MapId,
  tex: ProceduralTextureLibrary,
  isSoftwareGl: boolean
): BuiltMap {
  const def: MapDefinition = MAPS[mapId];
  const group = new THREE.Group();
  group.name = `map_${mapId}`;
  const lights: THREE.Light[] = [];
  const localGeos: THREE.BufferGeometry[] = [];
  const localMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    localGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMats.push(m);
    return m;
  };

  // Lighting rig tailored to map mood
  const atm = def.atmosphere;
  const keyLight = new THREE.DirectionalLight(atm.sunColor, atm.sunIntensity);
  keyLight.position.set(...atm.sunPos);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = isSoftwareGl ? 512 : 2048;
  keyLight.shadow.mapSize.height = isSoftwareGl ? 512 : 2048;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 70;
  const d = 22;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.025;
  group.add(keyLight);
  lights.push(keyLight);

  const hemi = new THREE.HemisphereLight(atm.hemiSky, atm.hemiGround, atm.hemiIntensity);
  group.add(hemi);
  lights.push(hemi);

  const fill = new THREE.DirectionalLight(atm.fillColor, atm.fillIntensity);
  fill.position.set(...atm.fillPos);
  group.add(fill);
  lights.push(fill);

  // Build world boxes with properly scaled UV repeats
  for (const b of def.boxes) {
    const geo = trackGeo(new THREE.BoxGeometry(b.w, b.h, b.d));
    const scale = b.tileScale ?? 0.5;
    const baseMat = tex.getSurfaceMaterial(b.material);

    let mat: THREE.MeshStandardMaterial = baseMat;
    if (b.color !== undefined || scale !== 0.5) {
      mat = baseMat.clone();
      trackMat(mat);
      if (b.color !== undefined) mat.color.setHex(b.color);
      if (mat.map && b.tileScale !== undefined) {
        const clonedMap = mat.map.clone();
        clonedMap.needsUpdate = true;
        clonedMap.repeat.set(Math.max(1, Math.round(Math.max(b.w, b.d) * scale)), Math.max(1, Math.round(Math.max(b.h, Math.min(b.w, b.d)) * scale)));
        mat.map = clonedMap;
        if (mat.bumpMap) {
          const cb = mat.bumpMap.clone();
          cb.needsUpdate = true;
          cb.repeat.copy(clonedMap.repeat);
          mat.bumpMap = cb;
        }
        if (mat.roughnessMap) {
          const cr = mat.roughnessMap.clone();
          cr.needsUpdate = true;
          cr.repeat.copy(clonedMap.repeat);
          mat.roughnessMap = cr;
        }
      }
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(b.x, b.y, b.z);
    mesh.castShadow = !isSoftwareGl && (b.castShadow ?? true);
    mesh.receiveShadow = true;
    mesh.userData.boxId = b.id;
    group.add(mesh);
  }

  // Fixture lamps / fluorescent tubes
  for (const fl of def.lights) {
    const pl = new THREE.PointLight(fl.color, fl.intensity, fl.distance, 1.65);
    pl.position.set(fl.x, fl.y, fl.z);
    group.add(pl);
    lights.push(pl);

    const emissiveMat = trackMat(
      new THREE.MeshBasicMaterial({ color: fl.color })
    );
    if (fl.type === 'strip') {
      const bar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.06, 0.24)), emissiveMat);
      bar.position.set(fl.x, fl.y + 0.16, fl.z);
      group.add(bar);
      const housing = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(2.35, 0.08, 0.34)),
        tex.getSurfaceMaterial('steel')
      );
      housing.position.set(fl.x, fl.y + 0.22, fl.z);
      group.add(housing);
    } else if (fl.type === 'neon') {
      const bar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.8, 0.12, 0.12)), emissiveMat);
      bar.position.set(fl.x, fl.y, fl.z);
      group.add(bar);
    } else {
      const dome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.14, 12, 10)), emissiveMat);
      dome.position.set(fl.x, fl.y + 0.08, fl.z);
      group.add(dome);
      const shade = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(0.28, 0.16, 12)),
        tex.getSurfaceMaterial('steel')
      );
      shade.position.set(fl.x, fl.y + 0.18, fl.z);
      group.add(shade);
    }
  }

  // Killhouse steel silhouette targets (reactive visual props)
  if (def.steelTargets) {
    const steelMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xd9d4c7, roughness: 0.55, metalness: 0.35 })
    );
    const frameMat = tex.getSurfaceMaterial('steel');
    for (const st of def.steelTargets) {
      const tg = new THREE.Group();
      tg.position.set(st.x, st.y, st.z);
      tg.rotation.y = st.yaw;
      const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.65, 0.06, 0.48)), frameMat);
      base.position.y = 0.03;
      tg.add(base);
      const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 1.0, 0.06)), frameMat);
      post.position.y = 0.52;
      tg.add(post);
      const torso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.62, 0.04)), steelMat);
      torso.position.y = 1.24;
      torso.castShadow = !isSoftwareGl;
      tg.add(torso);
      const head = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 14)), steelMat);
      head.rotation.x = Math.PI / 2;
      head.position.y = 1.68;
      head.castShadow = !isSoftwareGl;
      tg.add(head);
      // Red aiming ring decal on chest
      const ring = new THREE.Mesh(
        trackGeo(new THREE.RingGeometry(0.06, 0.085, 20)),
        trackMat(new THREE.MeshBasicMaterial({ color: 0xb83c32, side: THREE.DoubleSide }))
      );
      ring.position.set(0, 1.28, 0.025);
      tg.add(ring);
      group.add(tg);
    }
  }

  // Motel reflective rain puddles
  if (def.puddles) {
    const pudMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1d2633,
        roughness: 0.06,
        metalness: 0.85,
        transparent: true,
        opacity: 0.72,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    for (const p of def.puddles) {
      const m = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(p.r, 24)), pudMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(p.x, 0.008, p.z);
      m.receiveShadow = true;
      group.add(m);
    }
  }

  // Motel courtyard rain particles
  let rainPoints: THREE.Points | null = null;
  if (atm.rain) {
    const count = isSoftwareGl ? 320 : 900;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 34;
      positions[i * 3 + 1] = Math.random() * 14;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 28;
    }
    const rGeo = trackGeo(new THREE.BufferGeometry());
    rGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const rMat = trackMat(
      new THREE.PointsMaterial({
        color: 0xaec2d8,
        size: 0.06,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    rainPoints = new THREE.Points(rGeo, rMat);
    group.add(rainPoints);
  }

  return {
    id: mapId,
    group,
    rainPoints,
    lights,
    dispose: () => {
      for (const g of localGeos) g.dispose();
      for (const m of localMats) m.dispose();
    },
  };
}
