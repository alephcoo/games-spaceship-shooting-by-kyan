/**
 * Procedural Web Audio API synthesizer with zero external asset dependencies.
 * Routes all SFX and ambient sci-fi synth drone through a master compressor
 * to keep intense combat punchy without clipping.
 */
export class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Ambient drone nodes
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private droneSub: OscillatorNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneLfo: OscillatorNode | null = null;
  private droneStarted = false;
  private arpTimer: number | null = null;
  private arpStep = 0;

  private muted = false;
  private intensity = 0.2;
  private isOverdrive = false;
  private isBossActive = false;

  private lastLaserTime = 0;
  private lastHitTime = 0;

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.82;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.24;

      this.sfxGain.connect(this.compressor);
      this.musicGain.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 1.5);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (!this.droneStarted && this.ctx) {
      this.startAmbientDrone();
    }
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Slight pink/brown warmth mixed with white noise
      lastOut = (lastOut + 0.08 * white) / 1.08;
      data[i] = white * 0.6 + lastOut * 1.4;
    }
    return buffer;
  }

  private startAmbientDrone(): void {
    if (!this.ctx || !this.musicGain || this.droneStarted) return;
    this.droneStarted = true;
    const now = this.ctx.currentTime;

    this.droneFilter = this.ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.setValueAtTime(220, now);
    this.droneFilter.Q.setValueAtTime(3.2, now);

    const droneOut = this.ctx.createGain();
    droneOut.gain.setValueAtTime(0.001, now);
    droneOut.gain.linearRampToValueAtTime(0.42, now + 2.0);

    // Rich detuned D-minor / Phrygian sci-fi pad
    this.droneOsc1 = this.ctx.createOscillator();
    this.droneOsc1.type = 'sawtooth';
    this.droneOsc1.frequency.setValueAtTime(73.42, now); // D2
    this.droneOsc1.detune.setValueAtTime(-7, now);

    this.droneOsc2 = this.ctx.createOscillator();
    this.droneOsc2.type = 'sawtooth';
    this.droneOsc2.frequency.setValueAtTime(110.0, now); // A2 (fifth)
    this.droneOsc2.detune.setValueAtTime(8, now);

    this.droneSub = this.ctx.createOscillator();
    this.droneSub.type = 'triangle';
    this.droneSub.frequency.setValueAtTime(36.71, now); // D1 sub

    this.droneLfo = this.ctx.createOscillator();
    this.droneLfo.type = 'sine';
    this.droneLfo.frequency.setValueAtTime(0.18, now);
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.setValueAtTime(110, now);
    this.droneLfo.connect(lfoGain);
    lfoGain.connect(this.droneFilter.frequency);

    this.droneOsc1.connect(this.droneFilter);
    this.droneOsc2.connect(this.droneFilter);
    this.droneSub.connect(droneOut);
    this.droneFilter.connect(droneOut);
    droneOut.connect(this.musicGain);

    this.droneOsc1.start(now);
    this.droneOsc2.start(now);
    this.droneSub.start(now);
    this.droneLfo.start(now);

    // Subtle pulsing synthwave bass/arp sequencer
    const scaleHz = [73.42, 73.42, 110.0, 87.31, 73.42, 130.81, 110.0, 98.0];
    const bossScaleHz = [73.42, 77.78, 110.0, 116.54, 73.42, 146.83, 116.54, 103.83];

    this.arpTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.ctx.state !== 'running' || this.muted) return;
      if (this.intensity < 0.22) return;

      const t = this.ctx.currentTime;
      const notes = this.isBossActive ? bossScaleHz : scaleHz;
      const freq = notes[this.arpStep % notes.length] * (this.isOverdrive ? 2 : 1);
      this.arpStep++;

      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);

      filter.type = 'lowpass';
      const cutoff = 320 + this.intensity * 900 + (this.isOverdrive ? 700 : 0);
      filter.frequency.setValueAtTime(cutoff, t);
      filter.frequency.exponentialRampToValueAtTime(160, t + 0.19);
      filter.Q.value = 4;

      const amp = 0.08 + this.intensity * 0.1;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(amp, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.21);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);

      osc.start(t);
      osc.stop(t + 0.23);
    }, 220);
  }

  setMusicState(intensity: number, isBoss: boolean, isOverdrive: boolean): void {
    this.intensity = Math.max(0, Math.min(1, intensity));
    this.isBossActive = isBoss;
    this.isOverdrive = isOverdrive;

    if (!this.ctx || !this.droneFilter) return;
    const now = this.ctx.currentTime;
    const targetCutoff = 190 + this.intensity * 320 + (isBoss ? 140 : 0) + (isOverdrive ? 260 : 0);
    this.droneFilter.frequency.setTargetAtTime(targetCutoff, now, 0.25);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, now, 0.03);
  }

  isMuted(): boolean {
    return this.muted;
  }

  private panNode(xNorm: number): AudioNode | null {
    if (!this.ctx || !this.sfxGain) return null;
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, xNorm));
      panner.connect(this.sfxGain);
      return panner;
    }
    return this.sfxGain;
  }

  playLaser(overdrive: boolean, panX = 0): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastLaserTime < 0.045) return;
    this.lastLaserTime = now;

    const dest = this.panNode(panX);
    if (!dest) return;

    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    const jitter = 0.95 + Math.random() * 0.1;
    osc.type = overdrive ? 'sawtooth' : 'triangle';
    osc2.type = 'sine';

    const startHz = (overdrive ? 1180 : 880) * jitter;
    const endHz = (overdrive ? 280 : 190) * jitter;

    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(endHz, now + 0.075);

    osc2.frequency.setValueAtTime(startHz * 1.5, now);
    osc2.frequency.exponentialRampToValueAtTime(endHz * 0.8, now + 0.065);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(overdrive ? 1900 : 1400, now);
    filter.Q.value = 1.4;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(overdrive ? 0.14 : 0.095, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.095);
    osc2.stop(now + 0.095);
  }

  playEnemyHit(panX = 0, critical = false): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastHitTime < 0.025) return;
    this.lastHitTime = now;

    const dest = this.panNode(panX);
    if (!dest) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = critical ? 'sawtooth' : 'square';
    const base = critical ? 620 : 410;
    osc.frequency.setValueAtTime(base + Math.random() * 90, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.045);

    gain.gain.setValueAtTime(critical ? 0.09 : 0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playTelegraph(panX = 0): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    const dest = this.panNode(panX);
    if (!dest) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.24);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  playShieldDeflect(panX = 0): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    const dest = this.panNode(panX);
    if (!dest) return;

    // Crystalline metallic ring + filtered splash
    const freqs = [920, 1380, 2040];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.55, now + 0.22);
      g.gain.setValueAtTime(0.075, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + 0.25);
    }

    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2800, now);
      filter.frequency.exponentialRampToValueAtTime(650, now + 0.18);
      filter.Q.value = 3;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.16, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      noise.connect(filter);
      filter.connect(ng);
      ng.connect(dest);
      noise.start(now);
      noise.stop(now + 0.22);
    }
  }

  playShieldRecharge(): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(580, now + 0.36);
    osc2.frequency.setValueAtTime(360, now);
    osc2.frequency.exponentialRampToValueAtTime(870, now + 0.36);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.44);
    osc2.stop(now + 0.44);
  }

  playHullImpact(): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(160, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.28);
    subGain.gain.setValueAtTime(0.45, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.32);

    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(180, now + 0.25);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.35, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      noise.connect(filter);
      filter.connect(ng);
      ng.connect(this.sfxGain);
      noise.start(now);
      noise.stop(now + 0.28);
    }
  }

  playExplosion(size: 'small' | 'medium' | 'boss', panX = 0): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    const dest = this.panNode(panX);
    if (!dest) return;

    const dur = size === 'boss' ? 1.25 : size === 'medium' ? 0.55 : 0.34;
    const amp = size === 'boss' ? 0.55 : size === 'medium' ? 0.3 : 0.19;

    // Bassy boom drop
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(size === 'boss' ? 115 : 135, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + dur * 0.85);
    subGain.gain.setValueAtTime(amp * 1.1, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    sub.connect(subGain);
    subGain.connect(dest);
    sub.start(now);
    sub.stop(now + dur + 0.04);

    // Filtered explosion roar
    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(size === 'boss' ? 2600 : 1900, now);
      filter.frequency.exponentialRampToValueAtTime(110, now + dur);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(amp, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
      noise.connect(filter);
      filter.connect(ng);
      ng.connect(dest);
      noise.start(now);
      noise.stop(now + dur + 0.04);
    }

    if (size === 'boss') {
      // Secondary staggered crackles
      for (let i = 1; i <= 3; i++) {
        const delay = i * 0.16;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(150 - i * 25, now + delay);
        osc.frequency.exponentialRampToValueAtTime(28, now + delay + 0.42);
        g.gain.setValueAtTime(0.24, now + delay);
        g.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.44);
        osc.connect(g);
        g.connect(dest);
        osc.start(now + delay);
        osc.stop(now + delay + 0.46);
      }
    }
  }

  playEmpOverdrive(): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // Deep EMP time-dilation sub drop
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(220, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.75);
    subGain.gain.setValueAtTime(0.5, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.85);

    // Rising turbine hyper-chord
    const chord = [293.66, 440, 587.33, 880];
    chord.forEach((hz, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(hz * 0.5, now);
      osc.frequency.exponentialRampToValueAtTime(hz * 1.4, now + 0.45);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.08, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.68);
    });
  }

  playPickup(combo = 1): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const pitchScale = 1 + Math.min(combo, 12) * 0.035;
    const notes = [587.33, 880, 1174.66];
    notes.forEach((hz, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + i * 0.038;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz * pitchScale, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  playWaveBanner(isBoss: boolean): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    if (isBoss) {
      // Dramatic twin low brass warning pulse
      for (let i = 0; i < 2; i++) {
        const t = now + i * 0.34;
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(110, t);
        osc.frequency.linearRampToValueAtTime(92, t + 0.28);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(720, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.18, t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        osc.connect(filter);
        filter.connect(g);
        g.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.32);
      }
    } else {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.18);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.26);
    }
  }

  playUiClick(): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(1240, now + 0.06);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playGraze(): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1480, now);
    osc.frequency.exponentialRampToValueAtTime(2420, now + 0.045);
    g.gain.setValueAtTime(0.055, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  dispose(): void {
    if (this.arpTimer !== null) {
      window.clearInterval(this.arpTimer);
      this.arpTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.droneStarted = false;
  }
}

