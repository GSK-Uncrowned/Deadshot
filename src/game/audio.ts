import type { WeaponSpec } from '../shared/weapons.ts';

/**
 * 100% procedural Web Audio tactical sound synthesizer.
 * Zero external MP3/WAV fetches.
 */
export class TacticalAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private volume = 0.7;

  public unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
      this.buildNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 1.2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  public playGunshot(spec: WeaponSpec, distance = 0): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const atten = distance <= 1 ? 1 : Math.max(0.06, 1 / (1 + distance * 0.14));

    // Noise burst transient
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    if (spec.suppressed) {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(spec.caliber.startsWith('9') ? 950 : 1200, t);
      filter.frequency.exponentialRampToValueAtTime(320, t + 0.085);
      filter.Q.value = 1.4;
      env.gain.setValueAtTime(0.45 * atten, t);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
    } else {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(spec.caliber.startsWith('9') ? 3200 : 4800, t);
      filter.frequency.exponentialRampToValueAtTime(380, t + 0.22);
      env.gain.setValueAtTime(0.85 * atten, t);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    }

    noise.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);
    noise.start(t);
    noise.stop(t + 0.28);

    // Low-end breech punch
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const startFreq = spec.suppressed ? 160 : spec.caliber.startsWith('9') ? 210 : 190;
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + (spec.suppressed ? 0.06 : 0.11));
    const oEnv = this.ctx.createGain();
    oEnv.gain.setValueAtTime((spec.suppressed ? 0.35 : 0.65) * atten, t);
    oEnv.gain.exponentialRampToValueAtTime(0.001, t + (spec.suppressed ? 0.07 : 0.12));
    osc.connect(oEnv);
    oEnv.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.14);

    // Crisp mechanical bolt clack
    if (distance < 6) {
      const bolt = this.ctx.createOscillator();
      bolt.type = 'square';
      bolt.frequency.setValueAtTime(1400, t + 0.018);
      bolt.frequency.exponentialRampToValueAtTime(420, t + 0.04);
      const bEnv = this.ctx.createGain();
      bEnv.gain.setValueAtTime(0.055 * atten, t + 0.018);
      bEnv.gain.exponentialRampToValueAtTime(0.001, t + 0.048);
      bolt.connect(bEnv);
      bEnv.connect(this.masterGain);
      bolt.start(t + 0.018);
      bolt.stop(t + 0.055);
    }

    // Delayed brass casing clink for shooter
    if (distance === 0) {
      const clinkTime = t + 0.26 + Math.random() * 0.09;
      const clink = this.ctx.createOscillator();
      clink.type = 'sine';
      clink.frequency.setValueAtTime(3400 + Math.random() * 1100, clinkTime);
      const cEnv = this.ctx.createGain();
      cEnv.gain.setValueAtTime(0.025, clinkTime);
      cEnv.gain.exponentialRampToValueAtTime(0.0008, clinkTime + 0.055);
      clink.connect(cEnv);
      cEnv.connect(this.masterGain);
      clink.start(clinkTime);
      clink.stop(clinkTime + 0.06);
    }
  }

  public playDryClick(): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1850, t);
    osc.frequency.exponentialRampToValueAtTime(600, t + 0.022);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.11, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + 0.026);
    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.03);
  }

  public playSwitchClick(pitch = 1): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1250 * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(520 * pitch, t + 0.028);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.09, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.036);
  }

  public playNvgToggle(on: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(on ? 480 : 2800, t);
    osc.frequency.exponentialRampToValueAtTime(on ? 3600 : 320, t + 0.18);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, t);
    env.gain.linearRampToValueAtTime(0.07, t + 0.04);
    env.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  public playReloadSequence(): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const hits = [
      { dt: 0.12, f: 420, g: 0.12 },
      { dt: 0.78, f: 560, g: 0.15 },
      { dt: 1.25, f: 880, g: 0.18 },
    ];
    for (const h of hits) {
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(h.f, t + h.dt);
      osc.frequency.exponentialRampToValueAtTime(h.f * 0.45, t + h.dt + 0.045);
      const env = this.ctx.createGain();
      env.gain.setValueAtTime(h.g, t + h.dt);
      env.gain.exponentialRampToValueAtTime(0.001, t + h.dt + 0.055);
      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(t + h.dt);
      osc.stop(t + h.dt + 0.06);
    }
  }

  public playFootstep(sprinting: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(sprinting ? 460 : 320, t);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(sprinting ? 0.14 : 0.075, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    src.connect(f);
    f.connect(env);
    env.connect(this.masterGain);
    src.start(t);
    src.stop(t + 0.09);
  }

  public playHitConfirm(headshot: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = headshot ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(headshot ? 1680 : 620, t);
    osc.frequency.exponentialRampToValueAtTime(headshot ? 920 : 280, t + 0.06);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(headshot ? 0.2 : 0.13, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
