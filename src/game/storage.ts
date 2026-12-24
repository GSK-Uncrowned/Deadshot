import type { PrimaryWeaponId } from '../shared/weapons.ts';

export type NvgTint = 'white' | 'green';

export interface PlayerPrefs {
  callsign: string;
  primaryWeapon: PrimaryWeaponId;
  sensitivity: number; // 0.3 .. 2.5
  fov: number; // 65 .. 95
  volume: number; // 0 .. 1
  nvgTint: NvgTint;
  leanToggle: boolean;
  touchControls?: boolean;
  gyroEnabled: boolean;
  gyroSensitivity: number; // 0.2 .. 3.0
}

export function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  return coarse || (hasTouch && window.innerWidth < 1024);
}

const KEY = 'breachline_prefs_v1';

const DEFAULTS: PlayerPrefs = {
  callsign: 'Operator',
  primaryWeapon: 'mk18',
  sensitivity: 1.0,
  fov: 76,
  volume: 0.72,
  nvgTint: 'white',
  leanToggle: false,
  gyroEnabled: false,
  gyroSensitivity: 1.0,
};

export function loadPrefs(): PlayerPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<PlayerPrefs>;
    return {
      callsign: typeof parsed.callsign === 'string' && parsed.callsign.trim() ? parsed.callsign.slice(0, 18) : DEFAULTS.callsign,
      primaryWeapon: parsed.primaryWeapon ?? DEFAULTS.primaryWeapon,
      sensitivity: typeof parsed.sensitivity === 'number' ? Math.max(0.3, Math.min(2.5, parsed.sensitivity)) : DEFAULTS.sensitivity,
      fov: typeof parsed.fov === 'number' ? Math.max(65, Math.min(95, parsed.fov)) : DEFAULTS.fov,
      volume: typeof parsed.volume === 'number' ? Math.max(0, Math.min(1, parsed.volume)) : DEFAULTS.volume,
      nvgTint: parsed.nvgTint === 'green' ? 'green' : 'white',
      leanToggle: Boolean(parsed.leanToggle),
      touchControls: typeof parsed.touchControls === 'boolean' ? parsed.touchControls : undefined,
      gyroEnabled: Boolean(parsed.gyroEnabled),
      gyroSensitivity:
        typeof parsed.gyroSensitivity === 'number'
          ? Math.max(0.2, Math.min(3.0, parsed.gyroSensitivity))
          : DEFAULTS.gyroSensitivity,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function savePrefs(prefs: PlayerPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota issues
  }
}
