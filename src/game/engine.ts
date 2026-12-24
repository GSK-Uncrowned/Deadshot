import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MAPS, type MapId } from '../shared/maps.ts';
import {
  EYE_HEIGHT_CROUCH,
  EYE_HEIGHT_STAND,
  LEAN_OFFSET_MAX,
  PLAYER_HEIGHT_CROUCH,
  PLAYER_HEIGHT_STAND,
  PLAYER_RADIUS,
  clamp,
  raycastMap,
  resolvePlayerCollisions,
} from '../shared/physics.ts';
import type { PlayerSnapshot, RoomSnapshot, ServerMessage, Stance } from '../shared/protocol.ts';
import { SIDEARM_ID, WEAPONS, type PrimaryWeaponId, type WeaponId } from '../shared/weapons.ts';
import { TacticalAudio } from './audio.ts';
import { createCardboardTargetSet, type PracticeTargetSet } from './cardboardTargets.ts';
import { buildMapScene, type BuiltMap } from './mapBuilder.ts';
import { createRemoteOperator, type RemoteOperatorRig } from './operatorModel.ts';
import { detectTouchDevice, type PlayerPrefs } from './storage.ts';
import { ProceduralTextureLibrary } from './textures.ts';
import { buildWeaponModel, type BuiltWeapon } from './weaponModels.ts';

export type EngineMode = 'armory' | 'match';

export interface MatchHudState {
  pointerLocked: boolean;
  touchMode: boolean;
  gyroEnabled: boolean;
  paused: boolean;
  soloMode: boolean;
  soloHits: number;
  soloHeadshots: number;
  soloTargetsDown: number;
  soloTotalTargets: number;
  alive: boolean;
  health: number;
  ammo: number;
  magCap: number;
  reserveMags: number;
  reloading: boolean;
  fireMode: 'auto' | 'semi';
  weaponId: WeaponId;
  activeSlot: 'primary' | 'secondary';
  stance: Stance;
  ads: boolean;
  canted: boolean;
  crouching: boolean;
  leanDir: -1 | 0 | 1;
  flashlightOn: boolean;
  laserOn: boolean;
  nvgOn: boolean;
  wallTucked: boolean;
  checkMagActive: boolean;
  hitMarker: 'body' | 'head' | null;
  damageFlash: number;
}

export interface EngineCallbacks {
  onHudUpdate: (state: MatchHudState) => void;
  onPointerLockChange: (locked: boolean) => void;
  onInputEmit: (payload: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    lean: number;
    crouch: number;
    stance: Stance;
    ads: boolean;
    canted: boolean;
    activeSlot: 'primary' | 'secondary';
    flashlightOn: boolean;
    laserOn: boolean;
    seq: number;
  }) => void;
  onFireEmit: (payload: {
    shotId: string;
    origin: [number, number, number];
    dir: [number, number, number];
    weaponId: WeaponId;
  }) => void;
  onReloadEmit: () => void;
  onContextLost: () => void;
}

interface CasingParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  life: number;
}

interface ImpactBurst {
  points: THREE.Points;
  vels: Float32Array;
  life: number;
}

interface TracerLine {
  line: THREE.Line;
  life: number;
}

// Reusable scratch math objects (zero GC in tick loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

export class BreachlineEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private tex: ProceduralTextureLibrary;
  private audio = new TacticalAudio();
  private callbacks: EngineCallbacks;
  private prefs: PlayerPrefs;
  private isSoftwareGl: boolean;

  private mode: EngineMode = 'armory';
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private emitTimer = 0;
  private hudTimer = 0;
  private seq = 0;

  // Armory turntable scene objects
  private armoryGroup = new THREE.Group();
  private armoryWeapon: BuiltWeapon | null = null;
  private armoryWeaponId: WeaponId = 'mk18';
  private armoryYaw = 0.65;
  private armoryPitch = 0.14;
  private armoryDist = 1.05;
  private armoryTargetYaw = 0.65;
  private armoryTargetPitch = 0.14;
  private armoryTargetDist = 1.05;
  private isDraggingArmory = false;
  private dragX = 0;
  private dragY = 0;
  private armoryIdleSpin = true;
  private activeArmoryPointers = new Map<number, { x: number; y: number }>();
  private lastPinchDist = 0;

  // Match world objects
  private builtMap: BuiltMap | null = null;
  private activeMapId: MapId = 'killhouse';
  private youId: string | null = null;
  private soloMode = false;
  private practiceTargets: PracticeTargetSet | null = null;
  private targetRaycaster = new THREE.Raycaster();
  private soloHits = 0;
  private soloHeadshots = 0;
  private soloTargetsDown = 0;
  private remoteOps = new Map<string, RemoteOperatorRig>();
  private remoteTargets = new Map<string, PlayerSnapshot>();

  // First-person viewmodel & attachments
  private viewRoot = new THREE.Group();
  private viewPivot = new THREE.Group();
  private viewWeapon: BuiltWeapon | null = null;
  private primaryWeaponId: PrimaryWeaponId = 'mk18';
  private activeSlot: 'primary' | 'secondary' = 'primary';
  private fpSpotLight: THREE.SpotLight;
  private fpSpotTarget = new THREE.Object3D();
  private fpLaserLine: THREE.Line;
  private fpLaserDot: THREE.Mesh;
  private muzzleLight: THREE.PointLight;
  private muzzleFlashMesh: THREE.Mesh;
  private muzzleFlashTimer = 0;

  // VFX pools
  private casings: CasingParticle[] = [];
  private casingGeo: THREE.CylinderGeometry;
  private casingMat: THREE.MeshStandardMaterial;
  private impacts: ImpactBurst[] = [];
  private tracers: TracerLine[] = [];
  private bulletHoles: THREE.Mesh[] = [];
  private holeGeo: THREE.CircleGeometry;
  private holeMat: THREE.MeshBasicMaterial;
  private holeIdx = 0;
  private readonly MAX_HOLES = 48;

  // Player physical state
  private px = 0;
  private py = 0;
  private pz = 0;
  private vy = 0;
  private grounded = true;
  private yaw = 0;
  private pitch = 0;
  private leanTarget = 0;
  private leanCur = 0;
  private crouchTarget = 0;
  private crouchCur = 0;
  private stance: Stance = 'tactical';
  private ads = false;
  private adsCur = 0;
  private canted = false;
  private cantedCur = 0;
  private wallTuckCur = 0;
  private bobPhase = 0;
  private footstepAccum = 0;
  private flashlightOn = false;
  private laserOn = false;
  private nvgOn = false;
  private health = 100;
  private alive = true;
  private magAmmo: Record<'primary' | 'secondary', number> = { primary: 30, secondary: 17 };
  private reserveMags: Record<'primary' | 'secondary', number> = { primary: 4, secondary: 3 };
  private fireMode: 'auto' | 'semi' = 'auto';
  private reloading = false;
  private reloadTimer = 0;
  private checkMagTimer = 0;
  private nextShotAt = 0;
  private firingHeld = false;
  private triggerPulledThisPress = false;

  // Recoil springs
  private recPitch = 0;
  private recYaw = 0;
  private recZ = 0;
  private recRoll = 0;
  private boltKick = 0;

  // Hit & damage feedback
  private hitMarker: 'body' | 'head' | null = null;
  private hitMarkerTimer = 0;
  private damageFlash = 0;

  // Input keys & mobile touch state
  private keys = new Set<string>();
  private pointerLocked = false;
  private touchMode = false;
  private paused = false;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchSprint = false;
  private gyroEnabled = false;
  private gyroHasPrev = false;
  private gyroPrevQuat = new THREE.Quaternion();
  private gyroCurrQuat = new THREE.Quaternion();
  private gyroDeltaQuat = new THREE.Quaternion();
  private gyroCamAdj = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
  private gyroScreenAdj = new THREE.Quaternion();
  private gyroZee = new THREE.Vector3(0, 0, 1);
  private gyroFwd = new THREE.Vector3();
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, prefs: PlayerPrefs, callbacks: EngineCallbacks) {
    this.container = container;
    this.prefs = prefs;
    this.touchMode = prefs.touchControls ?? detectTouchDevice();
    this.gyroEnabled = Boolean(prefs.gyroEnabled);
    this.primaryWeaponId = prefs.primaryWeapon;
    this.armoryWeaponId = prefs.primaryWeapon;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c0e10);

    // Zero-dependency PMREM studio reflections for realistic anodized metal & glass optics
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(prefs.fov, w / h, 0.025, 180);
    this.scene.add(this.camera);

    this.tex = new ProceduralTextureLibrary(this.renderer.capabilities.getMaxAnisotropy());
    this.audio.setVolume(prefs.volume);

    // Shared VFX assets
    this.casingGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.032, 6);
    this.casingGeo.rotateZ(Math.PI / 2);
    this.casingMat = new THREE.MeshStandardMaterial({ color: 0xd4aa4d, metalness: 0.9, roughness: 0.28 });
    this.holeGeo = new THREE.CircleGeometry(0.028, 8);
    this.holeMat = new THREE.MeshBasicMaterial({
      color: 0x0e0f10,
      transparent: true,
      opacity: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    // First-person viewmodel hierarchy mounted under camera
    this.viewRoot.visible = false;
    this.camera.add(this.viewRoot);
    this.viewRoot.add(this.viewPivot);

    this.fpSpotLight = new THREE.SpotLight(0xfff2dc, 0, 26, Math.PI / 5.2, 0.52, 1.35);
    this.fpSpotLight.castShadow = false;
    this.viewPivot.add(this.fpSpotLight);
    this.viewPivot.add(this.fpSpotTarget);
    this.fpSpotLight.target = this.fpSpotTarget;

    const laserGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -10),
    ]);
    const laserMat = new THREE.LineBasicMaterial({
      color: 0x4ade80,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.fpLaserLine = new THREE.Line(laserGeo, laserMat);
    this.fpLaserLine.visible = false;
    this.scene.add(this.fpLaserLine);

    this.fpLaserDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0x76ff9e })
    );
    this.fpLaserDot.visible = false;
    this.scene.add(this.fpLaserDot);

    this.muzzleLight = new THREE.PointLight(0xffb55a, 0, 8, 2);
    this.viewPivot.add(this.muzzleLight);

    const flashGeo = new THREE.PlaneGeometry(0.22, 0.22);
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffd28a,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.muzzleFlashMesh = new THREE.Mesh(flashGeo, flashMat);
    this.muzzleFlashMesh.visible = false;
    this.viewPivot.add(this.muzzleFlashMesh);

    this.buildArmoryStage();
    this.setArmoryWeapon(this.armoryWeaponId);
    this.bindEvents();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.lastTime = performance.now();
    this.scheduleNext();
  }

  private buildArmoryStage(): void {
    this.armoryGroup.name = 'armory_stage';
    // Dark matte gunsmith studio lighting rig
    const key = new THREE.DirectionalLight(0xffe7c2, 3.0);
    key.position.set(2.4, 3.2, 2.0);
    key.castShadow = !this.isSoftwareGl;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.2;
    key.shadow.camera.far = 10;
    const d = 1.6;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0005;
    this.armoryGroup.add(key);

    const rim = new THREE.DirectionalLight(0x8bb6e8, 1.9);
    rim.position.set(-2.5, 1.8, -2.2);
    this.armoryGroup.add(rim);

    const hemi = new THREE.HemisphereLight(0x9fb0c2, 0x1e1d1a, 0.72);
    this.armoryGroup.add(hemi);

    // Subtle brushed steel bench pedestal underneath weapon
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.12, 1.1),
      new THREE.MeshStandardMaterial({
        color: 0x1a1e23,
        roughness: 0.62,
        metalness: 0.45,
        bumpMap: this.tex.metalBump,
        bumpScale: 0.003,
      })
    );
    bench.position.set(0, -0.29, 0);
    bench.receiveShadow = true;
    this.armoryGroup.add(bench);

    // Soft mat pad
    const matPad = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 0.012, 0.62),
      new THREE.MeshStandardMaterial({ color: 0x121417, roughness: 0.96, metalness: 0.0 })
    );
    matPad.position.set(0, -0.224, 0);
    matPad.receiveShadow = true;
    this.armoryGroup.add(matPad);

    // Soft contact shadow directly under weapon silhouette
    const cs = new THREE.Mesh(
      new THREE.PlaneGeometry(1.25, 0.42),
      new THREE.MeshBasicMaterial({
        map: this.tex.contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.65,
      })
    );
    cs.rotation.x = -Math.PI / 2;
    cs.position.set(0, -0.214, -0.08);
    this.armoryGroup.add(cs);

    // Background steel pegboard wall far behind
    const backWall = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 5),
      new THREE.MeshStandardMaterial({ color: 0x111418, roughness: 0.92, metalness: 0.2 })
    );
    backWall.position.set(0, 1.1, -2.5);
    this.armoryGroup.add(backWall);

    this.scene.add(this.armoryGroup);
  }

  public setArmoryWeapon(id: WeaponId): void {
    this.armoryWeaponId = id;
    if (this.armoryWeapon) {
      this.armoryGroup.remove(this.armoryWeapon.group);
      this.armoryWeapon.dispose();
    }
    const built = buildWeaponModel(id, this.tex, this.isSoftwareGl);
    built.group.position.set(0, -0.02, 0.04);
    built.group.rotation.y = Math.PI / 2; // Present broadside cleanly on load
    // Slightly scale pistol up so it fills showcase frame attractively
    const sc = id === 'g19x' ? 1.85 : 1.15;
    built.group.scale.setScalar(sc);
    this.armoryGroup.add(built.group);
    this.armoryWeapon = built;
    this.armoryTargetDist = id === 'g19x' ? 0.85 : 1.12;
  }

  public setPrefs(prefs: PlayerPrefs): void {
    this.prefs = prefs;
    this.touchMode = prefs.touchControls ?? detectTouchDevice();
    if (Boolean(prefs.gyroEnabled) !== this.gyroEnabled) {
      this.gyroEnabled = Boolean(prefs.gyroEnabled);
      this.gyroHasPrev = false;
    }
    this.audio.setVolume(prefs.volume);
    this.primaryWeaponId = prefs.primaryWeapon;
    if (this.mode === 'match' && this.activeSlot === 'primary') {
      this.equipViewWeapon(prefs.primaryWeapon);
    }
    this.emitHud();
  }

  public async requestGyroPermission(): Promise<boolean> {
    if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') {
      return false;
    }
    const devOri = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof devOri.requestPermission === 'function') {
      try {
        const result = await devOri.requestPermission();
        return result === 'granted';
      } catch {
        return false;
      }
    }
    return true;
  }

  public setGyroEnabled(enabled: boolean): void {
    this.gyroEnabled = enabled;
    this.gyroHasPrev = false;
    this.emitHud();
  }

  private isPlaying(): boolean {
    return this.pointerLocked || (this.touchMode && !this.paused);
  }

  private resetTouchInputs(): void {
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchSprint = false;
    this.firingHeld = false;
    this.triggerPulledThisPress = false;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.resetTouchInputs();
      this.gyroHasPrev = false;
      this.ads = false;
      this.exitPointerLock();
    } else {
      this.gyroHasPrev = false;
      this.audio.unlock();
    }
    this.emitHud();
  }

  public setTouchMove(x: number, y: number, sprint = false): void {
    this.touchMoveX = clamp(x, -1, 1);
    this.touchMoveY = clamp(y, -1, 1);
    this.touchSprint = sprint;
  }

  public applyTouchLook(dx: number, dy: number): void {
    if (this.mode !== 'match' || !this.isPlaying() || !this.alive) return;
    const adsSensScale = this.ads ? 0.55 : 1.0;
    const sens = 0.0052 * this.prefs.sensitivity * adsSensScale;
    this.yaw -= dx * sens;
    this.pitch = clamp(this.pitch - dy * sens, -1.46, 1.46);
  }

  public setTouchFire(held: boolean): void {
    this.audio.unlock();
    if (held) {
      this.firingHeld = true;
      this.triggerPulledThisPress = false;
      this.tryFire();
    } else {
      this.firingHeld = false;
      this.triggerPulledThisPress = false;
    }
  }

  public toggleAds(): void {
    this.audio.unlock();
    if (!this.alive || this.reloading) return;
    this.ads = !this.ads;
    this.emitHud();
  }

  public setTouchAds(active: boolean): void {
    this.audio.unlock();
    this.ads = active && this.alive && !this.reloading;
    this.emitHud();
  }

  public toggleLean(dir: -1 | 1): void {
    this.audio.unlock();
    this.leanTarget = this.leanTarget === dir ? 0 : dir;
    this.emitHud();
  }

  public toggleCrouch(): void {
    this.audio.unlock();
    this.crouchTarget = this.crouchTarget > 0.5 ? 0 : 1;
    this.emitHud();
  }

  public cycleStance(): void {
    this.audio.unlock();
    this.stance =
      this.stance === 'tactical'
        ? 'low_ready'
        : this.stance === 'low_ready'
          ? 'high_ready'
          : 'tactical';
    this.audio.playSwitchClick(0.9);
    this.emitHud();
  }

  public toggleCanted(): void {
    this.audio.unlock();
    const spec = WEAPONS[this.activeSlot === 'primary' ? this.primaryWeaponId : SIDEARM_ID];
    if (spec.hasCanted) {
      this.canted = !this.canted;
      this.audio.playSwitchClick(1.2);
      this.emitHud();
    }
  }

  public toggleFlashlight(): void {
    this.audio.unlock();
    this.flashlightOn = !this.flashlightOn;
    this.audio.playSwitchClick(1.05);
    this.emitHud();
  }

  public toggleLaser(): void {
    this.audio.unlock();
    this.laserOn = !this.laserOn;
    this.audio.playSwitchClick(1.35);
    this.emitHud();
  }

  public toggleNvg(): void {
    this.audio.unlock();
    this.nvgOn = !this.nvgOn;
    this.audio.playNvgToggle(this.nvgOn);
    this.emitHud();
  }

  public toggleFireMode(): void {
    this.audio.unlock();
    const spec = WEAPONS[this.activeSlot === 'primary' ? this.primaryWeaponId : SIDEARM_ID];
    if (spec.allowModeToggle) {
      this.fireMode = this.fireMode === 'auto' ? 'semi' : 'auto';
      this.audio.playSwitchClick(0.8);
      this.emitHud();
    }
  }

  public triggerReload(): void {
    this.audio.unlock();
    this.startReload();
    this.emitHud();
  }

  public triggerCheckMag(): void {
    this.audio.unlock();
    this.checkMagTimer = 2.6;
    this.emitHud();
  }

  public toggleWeaponSlot(): void {
    this.audio.unlock();
    if (this.activeSlot === 'primary') {
      this.activeSlot = 'secondary';
      this.reloading = false;
      this.reloadTimer = 0;
      this.equipViewWeapon(SIDEARM_ID);
      this.audio.playSwitchClick(1.1);
    } else {
      this.activeSlot = 'primary';
      this.reloading = false;
      this.reloadTimer = 0;
      this.equipViewWeapon(this.primaryWeaponId);
      this.audio.playSwitchClick(0.85);
    }
    this.emitHud();
  }

  public triggerJump(): void {
    this.audio.unlock();
    if (this.grounded && this.alive && this.isPlaying()) {
      this.vy = 4.3;
      this.grounded = false;
    }
  }

  public enterArmory(): void {
    this.mode = 'armory';
    this.soloMode = false;
    this.paused = false;
    this.resetTouchInputs();
    this.activeArmoryPointers.clear();
    this.lastPinchDist = 0;
    this.exitPointerLock();
    this.viewRoot.visible = false;
    this.fpLaserLine.visible = false;
    this.fpLaserDot.visible = false;
    this.fpSpotLight.intensity = 0;
    this.clearMatchObjects();
    this.armoryGroup.visible = true;
    this.scene.background = new THREE.Color(0x0c0e10);
    this.scene.fog = new THREE.FogExp2(0x0c0e10, 0.12);
    this.renderer.toneMappingExposure = 1.1;
    this.camera.fov = 42;
    this.camera.updateProjectionMatrix();
    this.setArmoryWeapon(this.armoryWeaponId);
  }

  public enterSoloRange(mapId: MapId = 'killhouse'): void {
    this.mode = 'match';
    this.soloMode = true;
    this.youId = 'solo';
    this.paused = false;
    this.resetTouchInputs();
    this.activeArmoryPointers.clear();
    this.lastPinchDist = 0;
    this.armoryGroup.visible = false;
    this.viewRoot.visible = true;
    this.clearRemoteOps();
    this.soloHits = 0;
    this.soloHeadshots = 0;
    this.soloTargetsDown = 0;
    this.loadMap(mapId);
    this.loadPracticeTargets(mapId);

    const sp =
      mapId === 'killhouse'
        ? { x: -10.8, y: 0, z: -6.0, yaw: -Math.PI * 0.5 }
        : MAPS[mapId].alphaSpawns[0];
    this.px = sp.x;
    this.py = sp.y;
    this.pz = sp.z;
    this.yaw = sp.yaw;
    this.pitch = 0;
    this.leanTarget = 0;
    this.leanCur = 0;
    this.crouchTarget = 0;
    this.crouchCur = 0;
    this.health = 100;
    this.alive = true;
    this.primaryWeaponId = this.prefs.primaryWeapon;
    this.activeSlot = 'primary';
    this.flashlightOn = MAPS[mapId].atmosphere.nvgDefault;
    this.laserOn = MAPS[mapId].atmosphere.nvgDefault;
    this.nvgOn = MAPS[mapId].atmosphere.nvgDefault;
    this.resetLocalAmmo();
    this.equipViewWeapon(this.primaryWeaponId);
    this.camera.fov = this.prefs.fov;
    this.camera.updateProjectionMatrix();
    this.emitHud();
  }

  public setSoloMap(mapId: MapId): void {
    if (!this.soloMode) return;
    this.enterSoloRange(mapId);
  }

  public resetPracticeTargets(): void {
    if (!this.practiceTargets) return;
    for (const rig of this.practiceTargets.targets) {
      rig.hp = 2;
      rig.down = false;
      rig.downTimer = 0;
      rig.wobble = 0;
      rig.wobbleVel = 0;
      for (const hole of rig.holes) rig.pivot.remove(hole);
      rig.holes = [];
    }
    this.soloHits = 0;
    this.soloHeadshots = 0;
    this.soloTargetsDown = 0;
    this.emitHud();
  }

  private clearPracticeTargets(): void {
    if (!this.practiceTargets) return;
    this.scene.remove(this.practiceTargets.group);
    this.practiceTargets.dispose();
    this.practiceTargets = null;
  }

  private loadPracticeTargets(mapId: MapId): void {
    this.clearPracticeTargets();
    this.practiceTargets = createCardboardTargetSet(mapId, this.isSoftwareGl);
    this.scene.add(this.practiceTargets.group);
  }

  private clearRemoteOps(): void {
    for (const rig of this.remoteOps.values()) {
      this.scene.remove(rig.root);
      rig.dispose();
    }
    this.remoteOps.clear();
    this.remoteTargets.clear();
  }

  public enterMatch(room: RoomSnapshot, youId: string): void {
    this.mode = 'match';
    this.soloMode = false;
    this.youId = youId;
    this.paused = false;
    this.resetTouchInputs();
    this.activeArmoryPointers.clear();
    this.lastPinchDist = 0;
    this.clearPracticeTargets();
    this.armoryGroup.visible = false;
    this.viewRoot.visible = true;
    this.loadMap(room.mapId);
    this.applyRoomSnapshot(room);
    const me = room.players.find((p) => p.id === youId);
    if (me) {
      this.primaryWeaponId = me.primaryWeapon;
      this.activeSlot = me.activeSlot;
      this.px = me.x;
      this.py = me.y;
      this.pz = me.z;
      this.yaw = me.yaw;
      this.pitch = me.pitch;
      this.health = me.health;
      this.alive = me.alive;
      this.flashlightOn = me.flashlightOn;
      this.laserOn = me.laserOn;
      this.nvgOn = MAPS[room.mapId].atmosphere.nvgDefault;
      this.resetLocalAmmo();
    }
    this.equipViewWeapon(this.activeSlot === 'primary' ? this.primaryWeaponId : SIDEARM_ID);
    this.camera.fov = this.prefs.fov;
    this.camera.updateProjectionMatrix();
    this.emitHud();
  }

  private resetLocalAmmo(): void {
    this.magAmmo.primary = WEAPONS[this.primaryWeaponId].magCapacity;
    this.reserveMags.primary = WEAPONS[this.primaryWeaponId].reserveMags;
    this.magAmmo.secondary = WEAPONS[SIDEARM_ID].magCapacity;
    this.reserveMags.secondary = WEAPONS[SIDEARM_ID].reserveMags;
    this.reloading = false;
    this.reloadTimer = 0;
  }

  private loadMap(mapId: MapId): void {
    if (this.builtMap && this.builtMap.id === mapId) return;
    if (this.builtMap) {
      this.scene.remove(this.builtMap.group);
      this.builtMap.dispose();
      this.builtMap = null;
    }
    this.clearBulletHoles();
    this.activeMapId = mapId;
    const def = MAPS[mapId];
    this.builtMap = buildMapScene(mapId, this.tex, this.isSoftwareGl);
    this.scene.add(this.builtMap.group);
    this.scene.background = new THREE.Color(def.atmosphere.skyColor);
    this.scene.fog = new THREE.FogExp2(def.atmosphere.fogColor, def.atmosphere.fogDensity);
    this.renderer.toneMappingExposure = def.atmosphere.exposure;
  }

  private equipViewWeapon(id: WeaponId): void {
    if (this.viewWeapon) {
      this.viewPivot.remove(this.viewWeapon.group);
      this.viewWeapon.dispose();
      this.viewWeapon = null;
    }
    const built = buildWeaponModel(id, this.tex, this.isSoftwareGl);
    this.viewPivot.add(built.group);
    this.viewWeapon = built;
    const spec = WEAPONS[id];
    this.fireMode = spec.fireMode;
    this.canted = false;
    this.fpSpotLight.position.set(...spec.lightOffset);
    this.fpSpotTarget.position.set(spec.lightOffset[0], spec.lightOffset[1], spec.lightOffset[2] - 8);
    this.muzzleLight.position.set(...spec.muzzleOffset);
    this.muzzleFlashMesh.position.set(spec.muzzleOffset[0], spec.muzzleOffset[1], spec.muzzleOffset[2] - 0.04);
  }

  public requestPointerLock(): void {
    this.audio.unlock();
    if (this.touchMode) {
      this.paused = false;
      this.emitHud();
      return;
    }
    const el = this.renderer.domElement;
    if (document.pointerLockElement !== el && el.requestPointerLock) {
      try {
        el.requestPointerLock();
      } catch {
        // Ignore if blocked by browser policy
      }
    }
  }

  public exitPointerLock(): void {
    if (document.pointerLockElement && document.exitPointerLock) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore
      }
    }
  }

  public handleServerMessage(msg: ServerMessage): void {
    if (this.mode !== 'match') return;

    switch (msg.type) {
      case 'world:snapshot': {
        this.applyRoomSnapshot(msg.room);
        break;
      }
      case 'weapon:fired': {
        const spec = WEAPONS[msg.weaponId];
        if (msg.shooterId !== this.youId) {
          const dist = Math.hypot(
            msg.origin[0] - this.px,
            msg.origin[1] - (this.py + 1.5),
            msg.origin[2] - this.pz
          );
          this.audio.playGunshot(spec, dist);
          this.spawnTracer(msg.origin, msg.hitPoint, spec.suppressed ? 0xffe4b8 : 0xffbd66);
        } else {
          this.spawnTracer(msg.origin, msg.hitPoint, spec.suppressed ? 0xffe4b8 : 0xffbd66);
        }
        if (msg.hitSurface === 'world') {
          this.spawnImpact(msg.hitPoint, 0xbab3a6, true);
        } else if (msg.hitSurface === 'body' || msg.hitSurface === 'head') {
          this.spawnImpact(msg.hitPoint, 0xb8382e, false);
        }
        break;
      }
      case 'player:hit': {
        if (msg.attackerId === this.youId) {
          this.hitMarker = msg.headshot ? 'head' : 'body';
          this.hitMarkerTimer = 0.22;
          this.audio.playHitConfirm(msg.headshot);
        }
        if (msg.victimId === this.youId) {
          this.health = msg.remainingHealth;
          this.damageFlash = Math.min(1, this.damageFlash + 0.65);
        }
        break;
      }
      case 'player:killed': {
        if (msg.entry.victimId === this.youId) {
          this.alive = false;
          this.ads = false;
          this.firingHeld = false;
          this.damageFlash = 1;
        }
        break;
      }
      case 'player:respawned': {
        if (msg.playerId === this.youId) {
          this.px = msg.x;
          this.py = msg.y;
          this.pz = msg.z;
          this.yaw = msg.yaw;
          this.pitch = 0;
          this.leanTarget = 0;
          this.leanCur = 0;
          this.crouchTarget = 0;
          this.health = 100;
          this.alive = true;
          this.damageFlash = 0;
          this.resetLocalAmmo();
        }
        break;
      }
      case 'weapon:reloaded': {
        if (msg.playerId === this.youId) {
          this.magAmmo[this.activeSlot] = msg.ammo;
          this.reserveMags[this.activeSlot] = msg.reserveMags;
          this.reloading = false;
          this.reloadTimer = 0;
        }
        break;
      }
    }
  }

  private applyRoomSnapshot(room: RoomSnapshot): void {
    if (room.mapId !== this.activeMapId) {
      this.loadMap(room.mapId);
    }

    const activeIds = new Set<string>();
    for (const p of room.players) {
      if (p.id === this.youId) {
        this.health = p.health;
        this.alive = p.alive;
        if (p.primaryWeapon !== this.primaryWeaponId) {
          this.primaryWeaponId = p.primaryWeapon;
          if (this.activeSlot === 'primary') {
            this.equipViewWeapon(p.primaryWeapon);
            this.magAmmo.primary = p.ammo;
            this.reserveMags.primary = p.reserveMags;
          }
        }
        continue;
      }
      activeIds.add(p.id);
      this.remoteTargets.set(p.id, p);

      let rig = this.remoteOps.get(p.id);
      const desiredWeapon = p.activeSlot === 'secondary' ? SIDEARM_ID : p.primaryWeapon;
      if (!rig || rig.team !== p.team || rig.weaponId !== desiredWeapon) {
        if (rig) {
          this.scene.remove(rig.root);
          rig.dispose();
        }
        rig = createRemoteOperator(p, this.tex, this.isSoftwareGl);
        this.remoteOps.set(p.id, rig);
        this.scene.add(rig.root);
      }
    }

    // Remove disconnected operators
    for (const [id, rig] of this.remoteOps) {
      if (!activeIds.has(id)) {
        this.scene.remove(rig.root);
        rig.dispose();
        this.remoteOps.delete(id);
        this.remoteTargets.delete(id);
      }
    }
  }

  private clearMatchObjects(): void {
    this.clearRemoteOps();
    this.clearPracticeTargets();
    if (this.builtMap) {
      this.scene.remove(this.builtMap.group);
      this.builtMap.dispose();
      this.builtMap = null;
    }
    this.clearBulletHoles();
  }

  private clearBulletHoles(): void {
    for (const h of this.bulletHoles) this.scene.remove(h);
    this.bulletHoles = [];
    this.holeIdx = 0;
  }

  private spawnTracer(origin: [number, number, number], hit: [number, number, number], color: number): void {
    const start = new THREE.Vector3(...origin);
    const end = new THREE.Vector3(...hit);
    // Offset start slightly forward/down so local tracers read cleanly from muzzle
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.055 });
  }

  private spawnImpact(point: [number, number, number], color: number, addHole: boolean): void {
    const count = 8;
    const pos = new Float32Array(count * 3);
    const vels = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = point[0];
      pos[i * 3 + 1] = point[1];
      pos[i * 3 + 2] = point[2];
      vels[i * 3] = (Math.random() - 0.5) * 3.2;
      vels[i * 3 + 1] = Math.random() * 2.4 + 0.5;
      vels[i * 3 + 2] = (Math.random() - 0.5) * 3.2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color,
      size: 0.055,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    this.impacts.push({ points: pts, vels, life: 0.35 });

    if (addHole) {
      const mesh = new THREE.Mesh(this.holeGeo, this.holeMat);
      mesh.position.set(point[0], point[1], point[2]);
      // Face camera slightly for readable crisp dark bullet impact mark without complex face UV math
      mesh.lookAt(this.camera.position);
      mesh.translateZ(0.012);
      if (this.bulletHoles.length < this.MAX_HOLES) {
        this.bulletHoles.push(mesh);
        this.scene.add(mesh);
      } else {
        const old = this.bulletHoles[this.holeIdx % this.MAX_HOLES];
        old.position.copy(mesh.position);
        old.quaternion.copy(mesh.quaternion);
        this.holeIdx++;
      }
    }
  }

  private spawnBrassCasing(): void {
    if (!this.viewWeapon) return;
    this.viewWeapon.ejectionAnchor.getWorldPosition(_v1);
    const mesh = new THREE.Mesh(this.casingGeo, this.casingMat);
    mesh.position.copy(_v1);
    this.scene.add(mesh);

    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    const spd = 1.6 + Math.random() * 0.9;
    this.casings.push({
      mesh,
      vx: rightX * spd + (Math.random() - 0.5) * 0.4,
      vy: 1.5 + Math.random() * 0.7,
      vz: rightZ * spd + (Math.random() - 0.5) * 0.4,
      rx: (Math.random() - 0.5) * 20,
      ry: (Math.random() - 0.5) * 20,
      life: 3.2,
    });
    if (this.casings.length > 24) {
      const oldest = this.casings.shift()!;
      this.scene.remove(oldest.mesh);
    }
  }

  private tryFire(): void {
    if (!this.alive || !this.isPlaying() || this.reloading) return;
    const now = performance.now();
    if (now < this.nextShotAt) return;

    const weaponId = this.activeSlot === 'primary' ? this.primaryWeaponId : SIDEARM_ID;
    const spec = WEAPONS[weaponId];

    if (this.fireMode === 'semi' && this.triggerPulledThisPress) return;
    this.triggerPulledThisPress = true;

    if (this.magAmmo[this.activeSlot] <= 0) {
      this.audio.playDryClick();
      this.nextShotAt = now + 180;
      return;
    }

    this.nextShotAt = now + 60_000 / spec.rpm;
    this.magAmmo[this.activeSlot] -= 1;

    // Calculate physicalized optical aim ray with subtle realistic spread
    this.camera.getWorldPosition(_v1);
    this.camera.getWorldDirection(_v2);
    const moving =
      this.keys.has('KeyW') ||
      this.keys.has('KeyA') ||
      this.keys.has('KeyS') ||
      this.keys.has('KeyD') ||
      Math.hypot(this.touchMoveX, this.touchMoveY) > 0.12;
    const spread = (this.ads ? spec.spreadAds : spec.spreadHip) + (moving ? spec.spreadMove * (this.ads ? 0.35 : 1) : 0);
    _v2.x += (Math.random() - 0.5) * spread * 2;
    _v2.y += (Math.random() - 0.5) * spread * 2;
    _v2.z += (Math.random() - 0.5) * spread * 2;
    _v2.normalize();

    if (this.soloMode) {
      this.resolveSoloShot(_v1, _v2, spec.suppressed ? 0xffe4b8 : 0xffbd66);
    } else {
      this.callbacks.onFireEmit({
        shotId: `s_${now.toFixed(0)}_${Math.random().toString(36).slice(2, 6)}`,
        origin: [_v1.x, _v1.y, _v1.z],
        dir: [_v2.x, _v2.y, _v2.z],
        weaponId,
      });
    }

    // Instant tactile audio + recoil + muzzle flash + brass casing
    this.audio.playGunshot(spec, 0);
    this.recPitch += spec.recoilVert * (this.ads ? 0.85 : 1.15);
    this.recYaw += (Math.random() - 0.5) * 2 * spec.recoilHoriz;
    this.recZ += spec.recoilKickZ;
    this.recRoll += (Math.random() - 0.5) * 2 * spec.recoilRoll;
    this.boltKick = 1.0;

    // Camera subtle upward kick for realistic weight
    this.pitch = clamp(this.pitch + spec.recoilVert * 0.42, -1.48, 1.48);
    this.yaw += (Math.random() - 0.5) * spec.recoilHoriz * 0.35;

    this.muzzleFlashTimer = spec.suppressed ? 0.025 : 0.045;
    this.muzzleLight.intensity = spec.suppressed ? 2.4 : 8.5;
    this.muzzleFlashMesh.visible = true;
    this.muzzleFlashMesh.scale.setScalar(spec.suppressed ? 0.42 : 0.95 + Math.random() * 0.45);
    this.muzzleFlashMesh.rotation.z = Math.random() * Math.PI * 2;
    this.spawnBrassCasing();
  }

  private resolveSoloShot(origin: THREE.Vector3, dir: THREE.Vector3, tracerColor: number): void {
    const map = MAPS[this.activeMapId];
    const worldHit = raycastMap(map, origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, 100);
    const maxWorldDist = worldHit ? worldHit.distance : 100;

    let hitTarget = false;
    if (this.practiceTargets && this.practiceTargets.hitMeshes.length > 0) {
      this.targetRaycaster.set(origin, dir);
      this.targetRaycaster.near = 0.05;
      this.targetRaycaster.far = maxWorldDist;
      const hits = this.targetRaycaster.intersectObjects(this.practiceTargets.hitMeshes, false);
      if (hits.length > 0) {
        const h = hits[0];
        const tId = Number(h.object.userData.targetId);
        const zone = h.object.userData.zone === 'head' ? 'head' : 'torso';
        const rig = this.practiceTargets.targets[tId];
        if (rig && !rig.down) {
          hitTarget = true;
          const pt = h.point;
          this.spawnTracer([origin.x, origin.y, origin.z], [pt.x, pt.y, pt.z], tracerColor);
          this.spawnImpact([pt.x, pt.y, pt.z], 0xc9ab78, false);

          // Stamp bullet puncture directly onto the cardboard pivot so it tips backward with it
          const localPt = rig.pivot.worldToLocal(pt.clone());
          const hole = new THREE.Mesh(this.practiceTargets.holeGeo, this.practiceTargets.holeMat);
          hole.position.set(localPt.x, localPt.y, localPt.z + (localPt.z >= 0 ? 0.004 : -0.004));
          rig.pivot.add(hole);
          rig.holes.push(hole);
          if (rig.holes.length > 16) {
            const old = rig.holes.shift()!;
            rig.pivot.remove(old);
          }

          rig.wobbleVel -= zone === 'head' ? 7.5 : 5.2;
          this.soloHits += 1;
          if (zone === 'head') {
            this.soloHeadshots += 1;
            rig.hp = 0;
            this.hitMarker = 'head';
            this.audio.playHitConfirm(true);
          } else {
            rig.hp = Math.max(0, rig.hp - 1);
            this.hitMarker = 'body';
            this.audio.playHitConfirm(false);
          }
          this.hitMarkerTimer = 0.22;

          if (rig.hp <= 0) {
            rig.down = true;
            rig.downTimer = 3.5;
            this.soloTargetsDown += 1;
          }
          this.emitHud();
        }
      }
    }

    if (!hitTarget) {
      if (worldHit) {
        this.spawnTracer([origin.x, origin.y, origin.z], worldHit.point, tracerColor);
        this.spawnImpact(worldHit.point, 0xbab3a6, true);
      } else {
        const end: [number, number, number] = [
          origin.x + dir.x * 75,
          origin.y + dir.y * 75,
          origin.z + dir.z * 75,
        ];
        this.spawnTracer([origin.x, origin.y, origin.z], end, tracerColor);
      }
    }
  }

  private startReload(): void {
    if (this.reloading || !this.alive) return;
    const weaponId = this.activeSlot === 'primary' ? this.primaryWeaponId : SIDEARM_ID;
    const spec = WEAPONS[weaponId];
    if (this.soloMode && this.reserveMags[this.activeSlot] <= 0) {
      this.reserveMags[this.activeSlot] = 4;
    }
    if (this.reserveMags[this.activeSlot] <= 0 || this.magAmmo[this.activeSlot] >= spec.magCapacity) return;
    this.reloading = true;
    this.reloadTimer = spec.reloadTimeSec;
    this.ads = false;
    this.audio.playReloadSequence();
    if (!this.soloMode) {
      this.callbacks.onReloadEmit();
    }
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private bindEvents(): void {
    const canvas = this.renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      this.audio.unlock();
      if (this.mode === 'armory') {
        this.activeArmoryPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        this.armoryIdleSpin = false;
        if (this.activeArmoryPointers.size === 1) {
          this.isDraggingArmory = true;
          this.dragX = e.clientX;
          this.dragY = e.clientY;
        } else if (this.activeArmoryPointers.size === 2) {
          const pts = Array.from(this.activeArmoryPointers.values());
          this.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          this.isDraggingArmory = false;
        }
        return;
      }
      if (this.touchMode) {
        return;
      }
      if (!this.pointerLocked) {
        this.requestPointerLock();
        return;
      }
      if (e.button === 0) {
        this.firingHeld = true;
        this.triggerPulledThisPress = false;
        this.tryFire();
      } else if (e.button === 2) {
        this.ads = true;
      } else if (e.button === 1) {
        e.preventDefault();
        const spec = WEAPONS[this.activeSlot === 'primary' ? this.primaryWeaponId : SIDEARM_ID];
        if (spec.hasCanted) {
          this.canted = !this.canted;
          this.audio.playSwitchClick(1.15);
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      this.activeArmoryPointers.delete(e.pointerId);
      if (this.activeArmoryPointers.size === 1) {
        const remaining = Array.from(this.activeArmoryPointers.values())[0];
        this.dragX = remaining.x;
        this.dragY = remaining.y;
        this.isDraggingArmory = true;
        this.lastPinchDist = 0;
      } else if (this.activeArmoryPointers.size === 0) {
        this.isDraggingArmory = false;
        this.lastPinchDist = 0;
      }
      if (this.touchMode) return;
      if (e.button === 0) {
        this.firingHeld = false;
        this.triggerPulledThisPress = false;
      } else if (e.button === 2) {
        this.ads = false;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (this.mode === 'armory') {
        if (!this.activeArmoryPointers.has(e.pointerId)) return;
        this.activeArmoryPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.activeArmoryPointers.size >= 2) {
          const pts = Array.from(this.activeArmoryPointers.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          if (this.lastPinchDist > 0) {
            const delta = this.lastPinchDist - dist;
            this.armoryTargetDist = clamp(this.armoryTargetDist + delta * 0.0042, 0.62, 1.85);
          }
          this.lastPinchDist = dist;
          return;
        }
        if (!this.isDraggingArmory) return;
        const dx = e.clientX - this.dragX;
        const dy = e.clientY - this.dragY;
        this.dragX = e.clientX;
        this.dragY = e.clientY;
        this.armoryTargetYaw -= dx * 0.008;
        this.armoryTargetPitch = clamp(this.armoryTargetPitch + dy * 0.006, -0.35, 0.72);
        return;
      }
      if (!this.pointerLocked || !this.alive) return;
      const adsSensScale = this.ads ? 0.56 : 1.0;
      const sens = 0.0021 * this.prefs.sensitivity * adsSensScale;
      this.yaw -= e.movementX * sens;
      this.pitch = clamp(this.pitch - e.movementY * sens, -1.46, 1.46);
    };

    const onWheel = (e: WheelEvent) => {
      if (this.mode === 'armory') {
        this.armoryTargetDist = clamp(this.armoryTargetDist + e.deltaY * 0.001, 0.62, 1.85);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      this.keys.add(e.code);
      if (this.mode !== 'match') return;

      if (e.code === 'KeyQ') {
        if (this.prefs.leanToggle) {
          this.leanTarget = this.leanTarget < -0.5 ? 0 : -1;
        } else {
          this.leanTarget = -1;
        }
      } else if (e.code === 'KeyE') {
        if (this.prefs.leanToggle) {
          this.leanTarget = this.leanTarget > 0.5 ? 0 : 1;
        } else {
          this.leanTarget = 1;
        }
      } else if (e.code === 'KeyC') {
        if (!e.repeat) this.crouchTarget = this.crouchTarget > 0.5 ? 0 : 1;
      } else if (e.code === 'KeyV') {
        if (!e.repeat) {
          this.stance =
            this.stance === 'tactical'
              ? 'low_ready'
              : this.stance === 'low_ready'
                ? 'high_ready'
                : 'tactical';
          this.audio.playSwitchClick(0.9);
        }
      } else if (e.code === 'KeyT') {
        const spec = WEAPONS[this.activeSlot === 'primary' ? this.primaryWeaponId : SIDEARM_ID];
        if (!e.repeat && spec.hasCanted) {
          this.canted = !this.canted;
          this.audio.playSwitchClick(1.2);
        }
      } else if (e.code === 'KeyF') {
        if (!e.repeat) {
          this.flashlightOn = !this.flashlightOn;
          this.audio.playSwitchClick(1.05);
        }
      } else if (e.code === 'KeyL') {
        if (!e.repeat) {
          this.laserOn = !this.laserOn;
          this.audio.playSwitchClick(1.35);
        }
      } else if (e.code === 'KeyN') {
        if (!e.repeat) {
          this.nvgOn = !this.nvgOn;
          this.audio.playNvgToggle(this.nvgOn);
        }
      } else if (e.code === 'KeyB') {
        const spec = WEAPONS[this.activeSlot === 'primary' ? this.primaryWeaponId : SIDEARM_ID];
        if (!e.repeat && spec.allowModeToggle) {
          this.fireMode = this.fireMode === 'auto' ? 'semi' : 'auto';
          this.audio.playSwitchClick(0.8);
        }
      } else if (e.code === 'KeyR') {
        if (!e.repeat) this.startReload();
      } else if (e.code === 'KeyG') {
        if (!e.repeat && this.soloMode) this.resetPracticeTargets();
      } else if (e.code === 'KeyM' || e.code === 'KeyH') {
        if (!e.repeat) this.checkMagTimer = 2.6;
      } else if (e.code === 'Digit1') {
        if (!e.repeat && this.activeSlot !== 'primary') {
          this.activeSlot = 'primary';
          this.reloading = false;
          this.reloadTimer = 0;
          this.equipViewWeapon(this.primaryWeaponId);
          this.audio.playSwitchClick(0.85);
        }
      } else if (e.code === 'Digit2') {
        if (!e.repeat && this.activeSlot !== 'secondary') {
          this.activeSlot = 'secondary';
          this.reloading = false;
          this.reloadTimer = 0;
          this.equipViewWeapon(SIDEARM_ID);
          this.audio.playSwitchClick(1.1);
        }
      } else if (e.code === 'Space') {
        if (this.grounded && this.alive && this.isPlaying()) {
          this.vy = 4.3;
          this.grounded = false;
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
      if (this.mode !== 'match') return;
      if (!this.prefs.leanToggle) {
        if (e.code === 'KeyQ' && this.leanTarget < 0) {
          this.leanTarget = this.keys.has('KeyE') ? 1 : 0;
        } else if (e.code === 'KeyE' && this.leanTarget > 0) {
          this.leanTarget = this.keys.has('KeyQ') ? -1 : 0;
        }
      }
    };

    const onPointerLockChange = () => {
      this.pointerLocked = document.pointerLockElement === canvas;
      if (!this.pointerLocked) {
        this.firingHeld = false;
        this.ads = false;
        this.keys.clear();
      }
      this.callbacks.onPointerLockChange(this.pointerLocked);
    };

    const onDeviceOrientation = (e: DeviceOrientationEvent) => {
      if (
        !this.gyroEnabled ||
        this.mode !== 'match' ||
        !this.isPlaying() ||
        !this.alive ||
        e.alpha === null ||
        e.beta === null ||
        e.gamma === null
      ) {
        this.gyroHasPrev = false;
        return;
      }

      const degToRad = Math.PI / 180;
      const alpha = e.alpha * degToRad;
      const beta = e.beta * degToRad;
      const gamma = e.gamma * degToRad;
      const screenAngle =
        typeof screen !== 'undefined' && screen.orientation && typeof screen.orientation.angle === 'number'
          ? screen.orientation.angle
          : typeof (window as unknown as { orientation?: number }).orientation === 'number'
            ? (window as unknown as { orientation: number }).orientation
            : 0;
      const orient = screenAngle * degToRad;

      _euler.set(beta, alpha, -gamma, 'YXZ');
      this.gyroCurrQuat.setFromEuler(_euler);
      this.gyroCurrQuat.multiply(this.gyroCamAdj);
      this.gyroScreenAdj.setFromAxisAngle(this.gyroZee, -orient);
      this.gyroCurrQuat.multiply(this.gyroScreenAdj);

      if (!this.gyroHasPrev) {
        this.gyroPrevQuat.copy(this.gyroCurrQuat);
        this.gyroHasPrev = true;
        return;
      }

      // Compute relative rotation in the previous camera frame (gimbal-lock free across portrait/landscape)
      this.gyroDeltaQuat.copy(this.gyroPrevQuat).invert().multiply(this.gyroCurrQuat);
      this.gyroPrevQuat.copy(this.gyroCurrQuat);

      this.gyroFwd.set(0, 0, -1).applyQuaternion(this.gyroDeltaQuat).normalize();
      const rawYaw = Math.atan2(-this.gyroFwd.x, -this.gyroFwd.z);
      const rawPitch = Math.asin(clamp(this.gyroFwd.y, -1, 1));

      // Guard against rare compass jump spikes
      if (Math.abs(rawYaw) > 0.35 || Math.abs(rawPitch) > 0.35) return;

      const adsSensScale = this.ads ? 0.55 : 1.0;
      const scale = this.prefs.gyroSensitivity * adsSensScale;
      this.yaw += rawYaw * scale;
      this.pitch = clamp(this.pitch + rawPitch * scale, -1.46, 1.46);
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();
    const onContextLost = (e: Event) => {
      e.preventDefault();
      this.callbacks.onContextLost();
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    window.addEventListener('deviceorientation', onDeviceOrientation);
    canvas.addEventListener('contextmenu', onContextMenu);
    canvas.addEventListener('webglcontextlost', onContextLost);

    this.cleanupListeners = () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      window.removeEventListener('deviceorientation', onDeviceOrientation);
      canvas.removeEventListener('contextmenu', onContextMenu);
      canvas.removeEventListener('webglcontextlost', onContextLost);
    };
  }

  private cleanupListeners: () => void = () => {};

  private scheduleNext(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(() => this.tick(), 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const dt = clamp((now - this.lastTime) / 1000, 0.001, 0.06);
    this.lastTime = now;

    if (this.mode === 'armory') {
      this.updateArmory(dt);
    } else {
      this.updateMatch(dt);
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNext();
  }

  private updateArmory(dt: number): void {
    if (this.armoryIdleSpin) {
      this.armoryTargetYaw += dt * 0.22;
    }
    this.armoryYaw = THREE.MathUtils.damp(this.armoryYaw, this.armoryTargetYaw, 8, dt);
    this.armoryPitch = THREE.MathUtils.damp(this.armoryPitch, this.armoryTargetPitch, 8, dt);
    this.armoryDist = THREE.MathUtils.damp(this.armoryDist, this.armoryTargetDist, 8, dt);

    const cx = Math.sin(this.armoryYaw) * Math.cos(this.armoryPitch) * this.armoryDist;
    const cy = Math.sin(this.armoryPitch) * this.armoryDist + 0.08;
    const cz = Math.cos(this.armoryYaw) * Math.cos(this.armoryPitch) * this.armoryDist;
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(0, -0.02, 0.0);
  }

  private updateMatch(dt: number): void {
    const map = MAPS[this.activeMapId];
    const weaponId = this.activeSlot === 'primary' ? this.primaryWeaponId : SIDEARM_ID;
    const spec = WEAPONS[weaponId];

    // Update reload & feedback timers
    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloading = false;
        this.reloadTimer = 0;
        if (this.soloMode) {
          this.magAmmo[this.activeSlot] = spec.magCapacity;
          if (this.reserveMags[this.activeSlot] > 1) {
            this.reserveMags[this.activeSlot] -= 1;
          } else {
            this.reserveMags[this.activeSlot] = 4;
          }
        }
      }
    }
    if (this.checkMagTimer > 0) this.checkMagTimer = Math.max(0, this.checkMagTimer - dt);
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0) this.hitMarker = null;
    }
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 1.8);

    // Continuous auto-fire
    if (this.firingHeld && spec.fireMode === 'auto' && this.fireMode === 'auto') {
      this.tryFire();
    }

    // Smooth movement & physics
    let moveMag = 0;
    const sprinting =
      (this.keys.has('ShiftLeft') || this.touchSprint) &&
      !this.ads &&
      this.crouchTarget < 0.5 &&
      this.alive;
    if (this.alive && this.isPlaying()) {
      let fwd = this.touchMoveY;
      let str = this.touchMoveX;
      if (this.keys.has('KeyW')) fwd += 1;
      if (this.keys.has('KeyS')) fwd -= 1;
      if (this.keys.has('KeyD')) str += 1;
      if (this.keys.has('KeyA')) str -= 1;

      const baseSpeed = this.crouchTarget > 0.5 ? 2.4 : sprinting ? 5.2 : this.ads ? 2.7 : 3.8;
      const len = Math.hypot(fwd, str);
      if (len > 0.08) {
        const norm = len > 1 ? 1 / len : 1;
        fwd *= norm;
        str *= norm;
        const sin = Math.sin(this.yaw);
        const cos = Math.cos(this.yaw);
        const dx = (-sin * fwd + cos * str) * baseSpeed * dt;
        const dz = (-cos * fwd - sin * str) * baseSpeed * dt;
        const height = PLAYER_HEIGHT_STAND + (PLAYER_HEIGHT_CROUCH - PLAYER_HEIGHT_STAND) * this.crouchCur;
        const next = resolvePlayerCollisions(map, { x: this.px + dx, y: this.py, z: this.pz + dz }, PLAYER_RADIUS, height);
        this.px = next.x;
        this.pz = next.z;
        moveMag = 1;
        this.bobPhase += dt * (sprinting ? 13 : this.ads ? 6.5 : 9.2);
        this.footstepAccum += dt * (sprinting ? 1.5 : this.crouchTarget > 0.5 ? 0.55 : 1.0);
        if (this.footstepAccum >= 0.44) {
          this.footstepAccum = 0;
          this.audio.playFootstep(sprinting);
        }
      }
    }

    // Vertical gravity step
    if (!this.grounded) {
      this.vy -= 13.5 * dt;
      this.py += this.vy * dt;
      if (this.py <= 0) {
        this.py = 0;
        this.vy = 0;
        this.grounded = true;
      }
    }

    // Smooth lean, crouch, ADS, cant transitions
    this.leanCur = THREE.MathUtils.damp(this.leanCur, this.leanTarget, 11, dt);
    this.crouchCur = THREE.MathUtils.damp(this.crouchCur, this.crouchTarget, 10, dt);
    this.adsCur = THREE.MathUtils.damp(this.adsCur, this.ads && !this.reloading ? 1 : 0, 12, dt);
    this.cantedCur = THREE.MathUtils.damp(this.cantedCur, this.canted && spec.hasCanted ? 1 : 0, 12, dt);

    // Camera placement with lean lateral shift & roll
    const eyeY = this.py + EYE_HEIGHT_STAND + (EYE_HEIGHT_CROUCH - EYE_HEIGHT_STAND) * this.crouchCur;
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    const leanX = this.px + rightX * this.leanCur * LEAN_OFFSET_MAX;
    const leanZ = this.pz + rightZ * this.leanCur * LEAN_OFFSET_MAX;

    this.camera.position.set(leanX, eyeY, leanZ);
    _euler.set(this.pitch, this.yaw, -this.leanCur * 0.22, 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);

    // Smooth ADS FOV shift
    const targetFov = this.ads
      ? this.canted && spec.hasCanted
        ? spec.cantedFov
        : spec.adsFov
      : this.prefs.fov;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 11, dt);
      this.camera.updateProjectionMatrix();
    }

    // NVG exposure boost on night/dusk maps
    const baseExp = map.atmosphere.exposure;
    this.renderer.toneMappingExposure = this.nvgOn ? Math.max(2.05, baseExp * 2.2) : baseExp;

    // Wall-proximity barrel tuck raycast
    this.camera.getWorldDirection(_v2);
    const wallHit = raycastMap(map, leanX, eyeY, leanZ, _v2.x, _v2.y, _v2.z, spec.barrelCheckLength);
    const wantTuck = wallHit ? clamp((spec.barrelCheckLength - wallHit.distance) / 0.34, 0, 1) : 0;
    this.wallTuckCur = THREE.MathUtils.damp(this.wallTuckCur, wantTuck, 14, dt);

    // Recoil decay springs
    this.recPitch = THREE.MathUtils.damp(this.recPitch, 0, spec.recoilRecover, dt);
    this.recYaw = THREE.MathUtils.damp(this.recYaw, 0, spec.recoilRecover, dt);
    this.recZ = THREE.MathUtils.damp(this.recZ, 0, 14, dt);
    this.recRoll = THREE.MathUtils.damp(this.recRoll, 0, 12, dt);
    this.boltKick = THREE.MathUtils.damp(this.boltKick, 0, 24, dt);

    // Viewmodel pose composition
    if (this.viewWeapon) {
      const bobX = moveMag * Math.cos(this.bobPhase) * (this.ads ? 0.0025 : 0.0085);
      const bobY = moveMag * Math.abs(Math.sin(this.bobPhase)) * (this.ads ? 0.002 : 0.009);

      const leanAbs = Math.abs(this.leanCur);
      const hipX = THREE.MathUtils.lerp(0.145, 0.02, leanAbs);
      const hipY = THREE.MathUtils.lerp(-0.145, -0.122, leanAbs);
      const hipZ = THREE.MathUtils.lerp(-0.27, -0.255, leanAbs);

      // Primary vs canted eye alignment (compensate for +45° roll rotation around Z)
      const rollAngle = this.cantedCur * (Math.PI / 4);
      let targetX = -spec.opticEyeOffset[0];
      let targetY = -spec.opticEyeOffset[1];
      let targetZ = -spec.opticEyeOffset[2];
      if (spec.hasCanted && this.cantedCur > 0.001) {
        const cx = spec.cantedEyeOffset[0];
        const cy = spec.cantedEyeOffset[1];
        const cz = spec.cantedEyeOffset[2];
        const cosR = Math.cos(rollAngle);
        const sinR = Math.sin(rollAngle);
        const rotX = -(cx * cosR - cy * sinR);
        const rotY = -(cx * sinR + cy * cosR);
        targetX = THREE.MathUtils.lerp(targetX, rotX, this.cantedCur);
        targetY = THREE.MathUtils.lerp(targetY, rotY, this.cantedCur);
        targetZ = THREE.MathUtils.lerp(targetZ, -cz, this.cantedCur);
      }

      const tx = THREE.MathUtils.lerp(hipX, targetX, this.adsCur) + bobX;
      const ty = THREE.MathUtils.lerp(hipY, targetY, this.adsCur) - bobY;
      const tz = THREE.MathUtils.lerp(hipZ, targetZ, this.adsCur) + this.recZ + this.wallTuckCur * 0.14;

      // Stance offsets
      let stancePitch = 0;
      let stanceY = 0;
      if (this.adsCur < 0.35 && !this.reloading) {
        if (this.stance === 'low_ready') {
          stancePitch = -0.34;
          stanceY = -0.055;
        } else if (this.stance === 'high_ready') {
          stancePitch = 0.48;
          stanceY = 0.025;
        }
      }
      if (this.reloading) {
        stancePitch = -0.32;
        stanceY = -0.09;
      }

      const roll = this.cantedCur * (Math.PI / 4) + this.recRoll;
      this.viewPivot.position.set(tx, ty + stanceY, tz);
      this.viewPivot.rotation.set(
        stancePitch + this.recPitch * 1.4 + this.wallTuckCur * 0.72,
        this.recYaw * 0.7,
        roll + (this.reloading ? 0.25 : 0)
      );

      // Animate bolt carrier reciprocation & magazine reload dip
      this.viewWeapon.boltGroup.position.z =
        (weaponId === 'mp5a3' ? -0.145 : weaponId === 'g19x' ? -0.042 : -0.012) + this.boltKick * 0.048;
      const magDrop = this.reloading ? Math.sin((1 - clamp(this.reloadTimer / spec.reloadTimeSec, 0, 1)) * Math.PI) * 0.18 : 0;
      this.viewWeapon.magGroup.position.y =
        (weaponId === 'mp5a3' || weaponId === 'ak105' ? -0.024 : -0.070) - magDrop;

      // Flashlight real SpotLight toggle
      this.fpSpotLight.intensity = this.flashlightOn ? (this.nvgOn ? 46 : 30) : 0;

      // Laser beam raycast
      if (this.laserOn && spec.hasLaser && this.alive) {
        this.viewWeapon.laserAnchor.getWorldPosition(_v1);
        this.viewPivot.getWorldQuaternion(_quat);
        _v2.set(0, 0, -1).applyQuaternion(_quat).normalize();
        const lHit = raycastMap(map, _v1.x, _v1.y, _v1.z, _v2.x, _v2.y, _v2.z, 45);
        if (lHit) _v3.set(...lHit.point);
        else _v3.copy(_v1).addScaledVector(_v2, 45);
        const posAttr = this.fpLaserLine.geometry.attributes.position as THREE.BufferAttribute;
        posAttr.setXYZ(0, _v1.x, _v1.y, _v1.z);
        posAttr.setXYZ(1, _v3.x, _v3.y, _v3.z);
        posAttr.needsUpdate = true;
        this.fpLaserLine.visible = true;
        this.fpLaserDot.visible = Boolean(lHit);
        this.fpLaserDot.position.copy(_v3);
        const lMat = this.fpLaserLine.material as THREE.LineBasicMaterial;
        lMat.opacity = this.nvgOn ? 0.92 : 0.45;
      } else {
        this.fpLaserLine.visible = false;
        this.fpLaserDot.visible = false;
      }
    }

    // Decay muzzle flash
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        this.muzzleFlashMesh.visible = false;
        this.muzzleLight.intensity = 0;
      }
    }

    // Update rain streaks on Motel map
    if (this.builtMap?.rainPoints) {
      const attr = this.builtMap.rainPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let ry = attr.getY(i) - 18 * dt;
        if (ry < 0) ry = 14;
        attr.setY(i, ry);
      }
      attr.needsUpdate = true;
    }

    // Update brass casings
    for (let i = this.casings.length - 1; i >= 0; i--) {
      const c = this.casings[i];
      c.life -= dt;
      c.vy -= 9.8 * dt;
      c.mesh.position.x += c.vx * dt;
      c.mesh.position.y += c.vy * dt;
      c.mesh.position.z += c.vz * dt;
      c.mesh.rotation.x += c.rx * dt;
      c.mesh.rotation.y += c.ry * dt;
      if (c.mesh.position.y < 0.01) {
        c.mesh.position.y = 0.01;
        c.vy = -c.vy * 0.35;
        c.vx *= 0.65;
        c.vz *= 0.65;
      }
      if (c.life <= 0) {
        this.scene.remove(c.mesh);
        this.casings.splice(i, 1);
      }
    }

    // Update impact bursts
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const im = this.impacts[i];
      im.life -= dt;
      const attr = im.points.geometry.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < attr.count; k++) {
        im.vels[k * 3 + 1] -= 9.0 * dt;
        attr.setXYZ(
          k,
          attr.getX(k) + im.vels[k * 3] * dt,
          attr.getY(k) + im.vels[k * 3 + 1] * dt,
          attr.getZ(k) + im.vels[k * 3 + 2] * dt
        );
      }
      attr.needsUpdate = true;
      (im.points.material as THREE.PointsMaterial).opacity = clamp(im.life / 0.35, 0, 1);
      if (im.life <= 0) {
        this.scene.remove(im.points);
        im.points.geometry.dispose();
        (im.points.material as THREE.Material).dispose();
        this.impacts.splice(i, 1);
      }
    }

    // Update tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.line);
        tr.line.geometry.dispose();
        (tr.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      }
    }

    // Interpolate remote multiplayer operators
    for (const [id, rig] of this.remoteOps) {
      const target = this.remoteTargets.get(id);
      if (!target) continue;
      rig.root.visible = target.alive;
      if (!target.alive) continue;

      rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, target.x, 12, dt);
      rig.root.position.y = THREE.MathUtils.damp(rig.root.position.y, target.y, 12, dt);
      rig.root.position.z = THREE.MathUtils.damp(rig.root.position.z, target.z, 12, dt);
      rig.root.rotation.y = THREE.MathUtils.damp(rig.root.rotation.y, target.yaw, 14, dt);

      rig.upperPivot.position.y = THREE.MathUtils.damp(rig.upperPivot.position.y, 0.84 - target.crouch * 0.42, 10, dt);
      rig.upperPivot.rotation.z = THREE.MathUtils.damp(rig.upperPivot.rotation.z, -target.lean * 0.32, 11, dt);
      rig.upperPivot.position.x = THREE.MathUtils.damp(rig.upperPivot.position.x, target.lean * 0.25, 11, dt);
      rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, target.pitch * 0.6, 12, dt);
      rig.weaponMount.rotation.x = THREE.MathUtils.damp(rig.weaponMount.rotation.x, target.pitch, 12, dt);

      rig.flashlightCone.visible = target.flashlightOn;
      rig.spotLight.intensity = target.flashlightOn ? 18 : 0;
      rig.laserLine.visible = target.laserOn;
      rig.laserDot.visible = target.laserOn;
      if (target.laserOn) {
        rig.weaponMount.getWorldPosition(_v1);
        rig.weaponMount.getWorldQuaternion(_quat);
        _v2.set(0, 0, -1).applyQuaternion(_quat).normalize();
        const hit = raycastMap(map, _v1.x, _v1.y, _v1.z, _v2.x, _v2.y, _v2.z, 25);
        const dist = hit ? hit.distance : 25;
        const posAttr = rig.laserLine.geometry.attributes.position as THREE.BufferAttribute;
        posAttr.setXYZ(0, 0.02, 0.05, -0.5);
        posAttr.setXYZ(1, 0.02, 0.05, -dist);
        posAttr.needsUpdate = true;
        rig.laserDot.position.set(0.02, 0.05, -dist);
      }
    }

    // Animate cardboard practice targets (spring wobble + knockdown/pop-up)
    if (this.practiceTargets) {
      for (const rig of this.practiceTargets.targets) {
        if (rig.down) {
          rig.downTimer -= dt;
          rig.angle = THREE.MathUtils.damp(rig.angle, -Math.PI * 0.48, 12, dt);
          if (rig.downTimer <= 0) {
            rig.down = false;
            rig.hp = 2;
            rig.wobbleVel = 3.2;
            for (const hole of rig.holes) rig.pivot.remove(hole);
            rig.holes = [];
          }
        } else {
          rig.angle = THREE.MathUtils.damp(rig.angle, 0, 8, dt);
        }
        // Damped recoil spring wobble when hit
        rig.wobbleVel += -rig.wobble * 90 * dt;
        rig.wobbleVel *= Math.exp(-8.5 * dt);
        rig.wobble += rig.wobbleVel * dt;
        rig.pivot.rotation.x = rig.angle + (rig.down ? 0 : rig.wobble);
      }
    }

    // 20 Hz input broadcast to server (online multiplayer only)
    if (!this.soloMode) {
      this.emitTimer += dt;
      if (this.emitTimer >= 0.05) {
        this.emitTimer = 0;
        this.seq += 1;
        this.callbacks.onInputEmit({
          x: this.px,
          y: this.py,
          z: this.pz,
          yaw: this.yaw,
          pitch: this.pitch,
          lean: this.leanCur,
          crouch: this.crouchCur,
          stance: this.stance,
          ads: this.ads,
          canted: this.canted,
          activeSlot: this.activeSlot,
          flashlightOn: this.flashlightOn,
          laserOn: this.laserOn,
          seq: this.seq,
        });
      }
    }

    // 10 Hz HUD state sync
    this.hudTimer += dt;
    if (this.hudTimer >= 0.08) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private emitHud(): void {
    const weaponId = this.activeSlot === 'primary' ? this.primaryWeaponId : SIDEARM_ID;
    const spec = WEAPONS[weaponId];
    this.callbacks.onHudUpdate({
      pointerLocked: this.pointerLocked,
      touchMode: this.touchMode,
      gyroEnabled: this.gyroEnabled,
      paused: this.paused,
      soloMode: this.soloMode,
      soloHits: this.soloHits,
      soloHeadshots: this.soloHeadshots,
      soloTargetsDown: this.soloTargetsDown,
      soloTotalTargets: this.practiceTargets?.targets.length ?? 0,
      alive: this.alive,
      health: this.health,
      ammo: this.magAmmo[this.activeSlot],
      magCap: spec.magCapacity,
      reserveMags: this.reserveMags[this.activeSlot],
      reloading: this.reloading,
      fireMode: this.fireMode,
      weaponId,
      activeSlot: this.activeSlot,
      stance: this.stance,
      ads: this.ads,
      canted: this.canted,
      crouching: this.crouchTarget > 0.5,
      leanDir: this.leanTarget < -0.5 ? -1 : this.leanTarget > 0.5 ? 1 : 0,
      flashlightOn: this.flashlightOn,
      laserOn: this.laserOn,
      nvgOn: this.nvgOn,
      wallTucked: this.wallTuckCur > 0.2,
      checkMagActive: this.checkMagTimer > 0,
      hitMarker: this.hitMarker,
      damageFlash: this.damageFlash,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.cleanupListeners();
    this.exitPointerLock();
    this.clearMatchObjects();
    if (this.armoryWeapon) this.armoryWeapon.dispose();
    if (this.viewWeapon) this.viewWeapon.dispose();
    this.casingGeo.dispose();
    this.casingMat.dispose();
    this.holeGeo.dispose();
    this.holeMat.dispose();
    this.tex.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
