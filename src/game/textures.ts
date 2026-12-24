import * as THREE from 'three';
import type { OpticType } from '../shared/weapons.ts';
import type { SurfaceMaterial } from '../shared/maps.ts';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finishTex(canvas: HTMLCanvasElement, isColor: boolean, maxAniso: number, repeat = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(8, Math.max(1, maxAniso));
  tex.needsUpdate = true;
  return tex;
}

export interface TextureBundle {
  map: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
  bumpMap?: THREE.CanvasTexture;
}

export class ProceduralTextureLibrary {
  private maxAniso: number;
  private surfaceCache = new Map<SurfaceMaterial, THREE.MeshStandardMaterial>();
  private reticleCache = new Map<string, THREE.CanvasTexture>();
  private disposableTextures: THREE.Texture[] = [];
  private disposableMaterials: THREE.Material[] = [];

  // Shared PBR weapon micro-detail textures
  public readonly metalBump: THREE.CanvasTexture;
  public readonly polymerBump: THREE.CanvasTexture;
  public readonly woodGrain: THREE.CanvasTexture;
  public readonly contactShadowTex: THREE.CanvasTexture;

  constructor(maxAniso: number) {
    this.maxAniso = maxAniso;
    this.metalBump = this.buildMetalMicroTex();
    this.polymerBump = this.buildPolymerStippleTex();
    this.woodGrain = this.buildWoodTex().map;
    this.contactShadowTex = this.buildContactShadowTex();
  }

  private trackTex(t: THREE.CanvasTexture): THREE.CanvasTexture {
    this.disposableTextures.push(t);
    return t;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.disposableMaterials.push(m);
    return m;
  }

  private buildMetalMicroTex(): THREE.CanvasTexture {
    const size = 256;
    const [c, ctx] = makeCanvas(size);
    const rng = mulberry32(4109);
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    // Fine horizontal brushed lines
    for (let y = 0; y < size; y++) {
      const v = 116 + Math.floor(rng() * 24);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, size, 1);
    }
    // Micro grain
    for (let i = 0; i < 3200; i++) {
      const x = Math.floor(rng() * size);
      const y = Math.floor(rng() * size);
      const v = 100 + Math.floor(rng() * 55);
      ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
      ctx.fillRect(x, y, 2, 1);
    }
    return this.trackTex(finishTex(c, false, this.maxAniso));
  }

  private buildPolymerStippleTex(): THREE.CanvasTexture {
    const size = 256;
    const [c, ctx] = makeCanvas(size);
    const rng = mulberry32(8221);
    ctx.fillStyle = '#6c6c6c';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 6500; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 0.8 + rng() * 1.4;
      const v = rng() > 0.5 ? 160 + Math.floor(rng() * 55) : 50 + Math.floor(rng() * 45);
      ctx.fillStyle = `rgba(${v},${v},${v},0.55)`;
      ctx.fillRect(x, y, r, r);
    }
    return this.trackTex(finishTex(c, false, this.maxAniso));
  }

  private buildContactShadowTex(): THREE.CanvasTexture {
    const size = 256;
    const [c, ctx] = makeCanvas(size);
    const g = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.68)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.28)');
    g.addColorStop(1, 'rgba(0,0,0,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return this.trackTex(finishTex(c, true, 1, false));
  }

  private buildConcreteTex(dark: boolean): TextureBundle {
    const size = 256;
    const [c, ctx] = makeCanvas(size);
    const [b, bctx] = makeCanvas(size);
    const rng = mulberry32(dark ? 9123 : 2047);

    const base = dark ? 76 : 148;
    ctx.fillStyle = `rgb(${base},${base - 2},${base - 4})`;
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, size, size);

    // Mottled mineral blotches
    for (let i = 0; i < 180; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 12 + rng() * 34;
      const dv = (rng() - 0.5) * (dark ? 28 : 34);
      const col = Math.max(20, Math.min(220, Math.round(base + dv)));
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, `rgba(${col},${col - 1},${col - 3},0.25)`);
      g.addColorStop(1, `rgba(${col},${col - 1},${col - 3},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // Aggregate speckle
    for (let i = 0; i < 4200; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const v = Math.round(base + (rng() - 0.5) * 46);
      ctx.fillStyle = `rgba(${v},${v},${v},0.32)`;
      ctx.fillRect(x, y, 1.8, 1.8);
      const bv = Math.round(128 + (rng() - 0.5) * 90);
      bctx.fillStyle = `rgba(${bv},${bv},${bv},0.45)`;
      bctx.fillRect(x, y, 2, 2);
    }

    // Formwork panel seams
    ctx.strokeStyle = dark ? 'rgba(20,22,25,0.45)' : 'rgba(70,68,64,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, size - 2, size - 2);
    ctx.beginPath();
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.stroke();

    // Tie-rod holes
    const holes = [
      [32, 32],
      [size - 32, 32],
      [32, size - 32],
      [size - 32, size - 32],
    ];
    for (const [hx, hy] of holes) {
      ctx.fillStyle = 'rgba(25,25,28,0.45)';
      ctx.beginPath();
      ctx.arc(hx, hy, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    return {
      map: this.trackTex(finishTex(c, true, this.maxAniso)),
      bumpMap: this.trackTex(finishTex(b, false, this.maxAniso)),
    };
  }

  private buildPlywoodTex(): TextureBundle {
    const size = 256;
    const [c, ctx] = makeCanvas(size);
    const [b, bctx] = makeCanvas(size);
    const rng = mulberry32(3311);
    ctx.fillStyle = '#a88a62';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 2) {
      const wave = Math.sin(y * 0.11) * 14 + Math.cos(y * 0.04) * 9;
      const r = Math.min(255, Math.max(80, Math.round(166 + wave + (rng() - 0.5) * 18)));
      const g = Math.min(255, Math.max(60, Math.round(136 + wave * 0.85 + (rng() - 0.5) * 15)));
      const bl = Math.min(255, Math.max(40, Math.round(94 + wave * 0.65 + (rng() - 0.5) * 12)));
      ctx.fillStyle = `rgb(${r},${g},${bl})`;
      ctx.fillRect(0, y, size, 2);
      const bv = Math.round(128 + wave * 1.6);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(0, y, size, 2);
    }

    // Subtle knots
    for (let k = 0; k < 3; k++) {
      const kx = 30 + rng() * (size - 60);
      const ky = 30 + rng() * (size - 60);
      const g = ctx.createRadialGradient(kx, ky, 1, kx, ky, 14);
      g.addColorStop(0, 'rgba(68,46,28,0.65)');
      g.addColorStop(0.6, 'rgba(96,68,40,0.28)');
      g.addColorStop(1, 'rgba(96,68,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(kx, ky, 18, 8, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sheet framing border & nail marks
    ctx.strokeStyle = 'rgba(55,40,25,0.45)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, size - 4, size - 4);
    ctx.fillStyle = 'rgba(40,35,30,0.55)';
    for (let i = 16; i < size; i += 48) {
      ctx.fillRect(i, 7, 3, 3);
      ctx.fillRect(i, size - 10, 3, 3);
    }

    return {
      map: this.trackTex(finishTex(c, true, this.maxAniso)),
      bumpMap: this.trackTex(finishTex(b, false, this.maxAniso)),
    };
  }

  private buildWoodTex(): TextureBundle {
    const size = 256;
    const [c, ctx] = makeCanvas(size);
    const rng = mulberry32(5513);
    ctx.fillStyle = '#5c4632';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y++) {
      const w = Math.sin(y * 0.17) * 9 + (rng() - 0.5) * 10;
      ctx.fillStyle = `rgb(${Math.round(92 + w)},${Math.round(70 + w * 0.8)},${Math.round(50 + w * 0.6)})`;
      ctx.fillRect(0, y, size, 1);
    }
    return { map: this.trackTex(finishTex(c, true, this.maxAniso)) };
  }

  private buildBrickTex(): TextureBundle {
    const size = 256;
    const [c, ctx] = makeCanvas(size);
    const [b, bctx] = makeCanvas(size);
    const rng = mulberry32(7719);

    ctx.fillStyle = '#524e4a';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#383838';
    bctx.fillRect(0, 0, size, size);

    const rows = 8;
    const cols = 4;
    const rh = size / rows;
    const cw = size / cols;

    for (let r = 0; r < rows; r++) {
      const off = r % 2 === 0 ? 0 : cw / 2;
      for (let col = -1; col <= cols; col++) {
        const bx = col * cw + off;
        const by = r * rh;
        const v = (rng() - 0.5) * 26;
        const cr = Math.round(94 + v);
        const cg = Math.round(76 + v * 0.8);
        const cb = Math.round(68 + v * 0.7);
        ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
        ctx.fillRect(bx + 2, by + 2, cw - 4, rh - 4);
        bctx.fillStyle = `rgb(${190 + Math.round(v)},${190 + Math.round(v)},${190 + Math.round(v)})`;
        bctx.fillRect(bx + 2, by + 2, cw - 4, rh - 4);
      }
    }

    return {
      map: this.trackTex(finishTex(c, true, this.maxAniso)),
      bumpMap: this.trackTex(finishTex(b, false, this.maxAniso)),
    };
  }

  private buildCorrugatedTex(): TextureBundle {
    const size = 256;
    const [c, ctx] = makeCanvas(size);
    const [b, bctx] = makeCanvas(size);
    const rng = mulberry32(6421);

    const stripes = 16;
    const sw = size / stripes;
    for (let i = 0; i < stripes; i++) {
      const x = i * sw;
      const g = ctx.createLinearGradient(x, 0, x + sw, 0);
      g.addColorStop(0, '#969696');
      g.addColorStop(0.25, '#dcdcdc');
      g.addColorStop(0.75, '#d0d0d0');
      g.addColorStop(1, '#787878');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, sw, size);

      const bg = bctx.createLinearGradient(x, 0, x + sw, 0);
      bg.addColorStop(0, '#404040');
      bg.addColorStop(0.5, '#f0f0f0');
      bg.addColorStop(1, '#404040');
      bctx.fillStyle = bg;
      bctx.fillRect(x, 0, sw, size);
    }
    // Subtle weathering scratches
    for (let i = 0; i < 650; i++) {
      const x = rng() * size;
      const y = rng() * size;
      ctx.fillStyle = rng() > 0.7 ? 'rgba(110,65,45,0.18)' : 'rgba(255,255,255,0.08)';
      ctx.fillRect(x, y, 2, 6 + rng() * 14);
    }

    return {
      map: this.trackTex(finishTex(c, true, this.maxAniso)),
      bumpMap: this.trackTex(finishTex(b, false, this.maxAniso)),
    };
  }

  private buildTileTex(): TextureBundle {
    const size = 256;
    const [c, ctx] = makeCanvas(size);
    const [b, bctx] = makeCanvas(size);
    const rng = mulberry32(1291);
    ctx.fillStyle = '#9aa0a6';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#dcdcdc';
    bctx.fillRect(0, 0, size, size);

    const n = 4;
    const step = size / n;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const shade = Math.round(166 + (rng() - 0.5) * 14);
        ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
        ctx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
      }
    }
    ctx.strokeStyle = 'rgba(70,74,80,0.45)';
    ctx.lineWidth = 2;
    bctx.strokeStyle = '#3a3a3a';
    bctx.lineWidth = 3;
    for (let i = 0; i <= n; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
      bctx.beginPath();
      bctx.moveTo(p, 0);
      bctx.lineTo(p, size);
      bctx.moveTo(0, p);
      bctx.lineTo(size, p);
      bctx.stroke();
    }

    return {
      map: this.trackTex(finishTex(c, true, this.maxAniso)),
      bumpMap: this.trackTex(finishTex(b, false, this.maxAniso)),
    };
  }

  private buildAsphaltTex(): TextureBundle {
    const size = 256;
    const [c, ctx] = makeCanvas(size);
    const [r, rctx] = makeCanvas(size);
    const rng = mulberry32(4481);

    ctx.fillStyle = '#2d3035';
    ctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#9a9a9a';
    rctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 6500; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const v = Math.round(34 + rng() * 34);
      ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
      ctx.fillRect(x, y, 2, 2);
      const rv = Math.round(80 + rng() * 140);
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(x, y, 3, 3);
    }

    // Damp patches (lower roughness)
    for (let i = 0; i < 12; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const rad = 18 + rng() * 44;
      const rg = rctx.createRadialGradient(x, y, 2, x, y, rad);
      rg.addColorStop(0, 'rgba(35,35,35,0.65)');
      rg.addColorStop(1, 'rgba(140,140,140,0)');
      rctx.fillStyle = rg;
      rctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }

    return {
      map: this.trackTex(finishTex(c, true, this.maxAniso)),
      roughnessMap: this.trackTex(finishTex(r, false, this.maxAniso)),
    };
  }

  private buildDrywallTex(): TextureBundle {
    const size = 256;
    const [c, ctx] = makeCanvas(size);
    const rng = mulberry32(8191);
    ctx.fillStyle = '#c5c7c4';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 2800; i++) {
      const v = Math.round(192 + (rng() - 0.5) * 18);
      ctx.fillStyle = `rgb(${v},${v + 1},${v})`;
      ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }
    // Lower baseboard trim line
    ctx.fillStyle = '#4f5459';
    ctx.fillRect(0, size - 14, size, 14);
    return { map: this.trackTex(finishTex(c, true, this.maxAniso)) };
  }

  private buildCarpetTex(): TextureBundle {
    const size = 128;
    const [c, ctx] = makeCanvas(size);
    const rng = mulberry32(5527);
    ctx.fillStyle = '#454c54';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 2) {
      for (let x = 0; x < size; x += 2) {
        const v = Math.round(64 + (rng() - 0.5) * 20);
        ctx.fillStyle = `rgb(${v},${v + 5},${v + 12})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
    return { map: this.trackTex(finishTex(c, true, this.maxAniso)) };
  }

  private buildServerTex(): TextureBundle {
    const size = 256;
    const [c, ctx] = makeCanvas(size);
    ctx.fillStyle = '#1d2126';
    ctx.fillRect(0, 0, size, size);
    for (let y = 12; y < size - 12; y += 18) {
      ctx.fillStyle = '#111418';
      ctx.fillRect(14, y, size - 28, 12);
      ctx.fillStyle = '#2d333b';
      ctx.fillRect(18, y + 3, size - 78, 6);
      // Tiny realistic status LEDs on hardware rack
      ctx.fillStyle = y % 36 === 12 ? '#4ade80' : '#d4a14c';
      ctx.fillRect(size - 48, y + 4, 6, 4);
      ctx.fillStyle = '#60a5fa';
      ctx.fillRect(size - 36, y + 4, 4, 4);
    }
    return { map: this.trackTex(finishTex(c, true, this.maxAniso)) };
  }

  private buildSandbagTex(): TextureBundle {
    const size = 128;
    const [c, ctx] = makeCanvas(size);
    const rng = mulberry32(3191);
    ctx.fillStyle = '#8b7e66';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const alt = (x + y) % 8 === 0 ? 12 : -10;
        const v = Math.round(134 + alt + (rng() - 0.5) * 16);
        ctx.fillStyle = `rgb(${v},${Math.round(v * 0.91)},${Math.round(v * 0.74)})`;
        ctx.fillRect(x, y, 4, 4);
      }
    }
    // Horizontal seams representing stacked bags
    ctx.fillStyle = 'rgba(42,36,28,0.55)';
    for (let y = 32; y < size; y += 32) {
      ctx.fillRect(0, y, size, 4);
    }
    return { map: this.trackTex(finishTex(c, true, this.maxAniso)) };
  }

  private buildCrateTex(): TextureBundle {
    const size = 256;
    const [c, ctx] = makeCanvas(size);
    ctx.fillStyle = '#736044';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#473a28';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, size - 14, size - 14);
    // Diagonal brace
    ctx.beginPath();
    ctx.moveTo(14, 14);
    ctx.lineTo(size - 14, size - 14);
    ctx.stroke();
    // Stencil markings
    ctx.fillStyle = 'rgba(220,210,190,0.45)';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('5.56 M855', 28, 48);
    return { map: this.trackTex(finishTex(c, true, this.maxAniso)) };
  }

  public getSurfaceMaterial(mat: SurfaceMaterial): THREE.MeshStandardMaterial {
    const cached = this.surfaceCache.get(mat);
    if (cached) return cached;

    let result: THREE.MeshStandardMaterial;
    switch (mat) {
      case 'concrete': {
        const b = this.buildConcreteTex(false);
        result = new THREE.MeshStandardMaterial({
          map: b.map,
          bumpMap: b.bumpMap,
          bumpScale: 0.02,
          roughness: 0.88,
          metalness: 0.04,
        });
        break;
      }
      case 'concrete_dark': {
        const b = this.buildConcreteTex(true);
        result = new THREE.MeshStandardMaterial({
          map: b.map,
          bumpMap: b.bumpMap,
          bumpScale: 0.025,
          roughness: 0.84,
          metalness: 0.06,
        });
        break;
      }
      case 'plywood': {
        const b = this.buildPlywoodTex();
        result = new THREE.MeshStandardMaterial({
          map: b.map,
          bumpMap: b.bumpMap,
          bumpScale: 0.015,
          roughness: 0.82,
          metalness: 0.02,
        });
        break;
      }
      case 'steel': {
        result = new THREE.MeshStandardMaterial({
          color: 0x3f444a,
          bumpMap: this.metalBump,
          bumpScale: 0.01,
          roughness: 0.42,
          metalness: 0.82,
        });
        break;
      }
      case 'steel_rust': {
        const b = this.buildCorrugatedTex();
        result = new THREE.MeshStandardMaterial({
          map: b.map,
          bumpMap: b.bumpMap,
          bumpScale: 0.045,
          roughness: 0.58,
          metalness: 0.65,
        });
        break;
      }
      case 'drywall': {
        const b = this.buildDrywallTex();
        result = new THREE.MeshStandardMaterial({
          map: b.map,
          roughness: 0.9,
          metalness: 0.0,
        });
        break;
      }
      case 'tile': {
        const b = this.buildTileTex();
        result = new THREE.MeshStandardMaterial({
          map: b.map,
          bumpMap: b.bumpMap,
          bumpScale: 0.01,
          roughness: 0.34,
          metalness: 0.08,
        });
        break;
      }
      case 'carpet': {
        const b = this.buildCarpetTex();
        result = new THREE.MeshStandardMaterial({
          map: b.map,
          roughness: 0.96,
          metalness: 0.0,
        });
        break;
      }
      case 'asphalt': {
        const b = this.buildAsphaltTex();
        result = new THREE.MeshStandardMaterial({
          map: b.map,
          roughnessMap: b.roughnessMap,
          roughness: 0.72,
          metalness: 0.1,
        });
        break;
      }
      case 'brick': {
        const b = this.buildBrickTex();
        result = new THREE.MeshStandardMaterial({
          map: b.map,
          bumpMap: b.bumpMap,
          bumpScale: 0.035,
          roughness: 0.9,
          metalness: 0.02,
        });
        break;
      }
      case 'wood': {
        result = new THREE.MeshStandardMaterial({
          map: this.woodGrain,
          roughness: 0.52,
          metalness: 0.04,
        });
        break;
      }
      case 'glass': {
        result = new THREE.MeshStandardMaterial({
          color: 0xaec8dc,
          roughness: 0.1,
          metalness: 0.1,
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
        });
        break;
      }
      case 'sandbag': {
        const b = this.buildSandbagTex();
        result = new THREE.MeshStandardMaterial({
          map: b.map,
          roughness: 0.95,
          metalness: 0.0,
        });
        break;
      }
      case 'crate': {
        const b = this.buildCrateTex();
        result = new THREE.MeshStandardMaterial({
          map: b.map,
          roughness: 0.78,
          metalness: 0.06,
        });
        break;
      }
      case 'server': {
        const b = this.buildServerTex();
        result = new THREE.MeshStandardMaterial({
          map: b.map,
          roughness: 0.44,
          metalness: 0.65,
        });
        break;
      }
      case 'ceiling': {
        const b = this.buildTileTex();
        result = new THREE.MeshStandardMaterial({
          map: b.map,
          color: 0xbabcb8,
          roughness: 0.92,
          metalness: 0.0,
        });
        break;
      }
      case 'trim':
      default: {
        result = new THREE.MeshStandardMaterial({
          color: 0x383c42,
          roughness: 0.65,
          metalness: 0.3,
        });
      }
    }

    this.surfaceCache.set(mat, result);
    this.trackMat(result);
    return result;
  }

  public getReticleTexture(type: OpticType): THREE.CanvasTexture {
    const cached = this.reticleCache.get(type);
    if (cached) return cached;

    const size = 256;
    const [c, ctx] = makeCanvas(size);
    const cx = size / 2;
    const cy = size / 2;
    ctx.clearRect(0, 0, size, size);

    if (type === 'holo') {
      // Authentic EOTech 68-MOA dashed ring + 4 cardinal ticks + crisp 1-MOA dot
      ctx.strokeStyle = '#ff2a2a';
      ctx.lineWidth = 4;
      ctx.shadowColor = '#ff1a1a';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(cx, cy, 58, 0, Math.PI * 2);
      ctx.stroke();

      // Clear tiny gaps at cardinals for authentic holographic crispness
      ctx.clearRect(cx - 5, cy - 66, 10, 18);
      ctx.clearRect(cx - 5, cy + 48, 10, 18);
      ctx.clearRect(cx - 66, cy - 5, 18, 10);
      ctx.clearRect(cx + 48, cy - 5, 18, 10);

      // Ticks
      ctx.fillStyle = '#ff2a2a';
      ctx.fillRect(cx - 2, cy - 70, 4, 24);
      ctx.fillRect(cx - 2, cy + 46, 4, 24);
      ctx.fillRect(cx - 70, cy - 2, 24, 4);
      ctx.fillRect(cx + 46, cy - 2, 24, 4);

      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'lpvo') {
      // Razor-style etched crosshair + illuminated center dot + BDC stadia
      ctx.strokeStyle = 'rgba(15,15,15,0.92)';
      ctx.lineWidth = 2.5;
      // Horizontal
      ctx.beginPath();
      ctx.moveTo(10, cy);
      ctx.lineTo(cx - 12, cy);
      ctx.moveTo(cx + 12, cy);
      ctx.lineTo(size - 10, cy);
      // Thick outer posts
      ctx.stroke();

      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(0, cy);
      ctx.lineTo(52, cy);
      ctx.moveTo(size - 52, cy);
      ctx.lineTo(size, cy);
      ctx.moveTo(cx, size - 52);
      ctx.lineTo(cx, size);
      ctx.stroke();

      // Vertical stadia
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 12);
      ctx.lineTo(cx, size - 10);
      ctx.stroke();

      for (const drop of [26, 46, 68]) {
        ctx.fillStyle = 'rgba(15,15,15,0.9)';
        ctx.fillRect(cx - 10, cy + drop, 20, 2);
      }

      // Glowing fiber-optic center dot
      ctx.shadowColor = '#ff2a18';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#ff3b24';
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'collimator') {
      // 1P87 Russian collimator look
      ctx.strokeStyle = '#ff3a24';
      ctx.lineWidth = 3.5;
      ctx.shadowColor = '#ff2010';
      ctx.shadowBlur = 9;
      ctx.beginPath();
      ctx.arc(cx, cy, 44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ff3a24';
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - 2, cy - 58, 4, 24);
      ctx.fillRect(cx - 2, cy + 34, 4, 24);
      ctx.fillRect(cx - 58, cy - 2, 22, 4);
      ctx.fillRect(cx + 36, cy - 2, 22, 4);
    } else if (type === 'rmr') {
      ctx.shadowColor = '#ff3018';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#ff3b20';
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Aimpoint Micro T-2 dot
      ctx.shadowColor = '#ff1c1c';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#ff2c24';
      ctx.beginPath();
      ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = this.trackTex(finishTex(c, true, 1, false));
    this.reticleCache.set(type, tex);
    return tex;
  }

  public dispose(): void {
    for (const t of this.disposableTextures) t.dispose();
    for (const m of this.disposableMaterials) m.dispose();
    this.surfaceCache.clear();
    this.reticleCache.clear();
    this.disposableTextures = [];
    this.disposableMaterials = [];
  }
}
