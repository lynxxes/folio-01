import { AudioLevel, MusicPreset, ScreenThemeId } from '../types/folio';

interface AudioConfig {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  screenHumLevel: AudioLevel;
  musicEnabled: boolean;
  musicVolume: Exclude<AudioLevel, 'off'>;
  musicPreset: MusicPreset;
  screenTheme: ScreenThemeId;
  isSleeping: boolean;
}

const HUM_GAIN_BY_LEVEL: Record<AudioLevel, number> = {
  off: 0,
  low: 0.048,
  med: 0.088,
  high: 0.145,
};

const MUSIC_GAIN_BY_LEVEL: Record<Exclude<AudioLevel, 'off'>, number> = {
  low: 0.09,
  med: 0.16,
  high: 0.25,
};

// Warm contemplative jazz/ambient chord voicings (MIDI note numbers)
const CHORD_PROGRESSIONS: number[][] = [
  [53, 57, 60, 64, 67], // Fmaj9
  [52, 55, 59, 62, 67], // Em7(9)
  [50, 53, 57, 60, 64], // Dm9
  [48, 52, 55, 59, 62], // Cmaj9
  [57, 60, 64, 67, 71], // Am9
  [53, 57, 60, 64, 69], // Fmaj7(13)
  [50, 55, 59, 62, 64], // G6/9 over D
  [48, 52, 55, 59, 64], // Cmaj7
];

const PENTATONIC_HIGH = [72, 74, 76, 79, 81, 84, 86, 88]; // C major pentatonic

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class FolioAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private unlocked = false;
  private isTabHidden = false;
  private hasPlayedBoot = false;

  // Ambient screen hum nodes
  private humMasterGain: GainNode | null = null;
  private humOsc60: OscillatorNode | null = null;
  private humOsc120: OscillatorNode | null = null;
  private humOsc180: OscillatorNode | null = null;
  private humOscCrt: OscillatorNode | null = null;
  private humCrtGain: GainNode | null = null;
  private humAirGain: GainNode | null = null;
  private humAirSource: AudioBufferSourceNode | null = null;

  // Ambient reading music nodes
  private musicMasterGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private musicCrackleGain: GainNode | null = null;
  private musicRainGain: GainNode | null = null;
  private musicRainSource: AudioBufferSourceNode | null = null;
  private musicTimer: number | null = null;
  private crackleTimer: number | null = null;
  private chordIndex = 0;

  private lastWhirTime = 0;

  private config: AudioConfig = {
    soundEnabled: true,
    hapticsEnabled: true,
    screenHumLevel: 'low',
    musicEnabled: false,
    musicVolume: 'med',
    musicPreset: 'lofi-pad',
    screenTheme: 'eink-paper',
    isSleeping: false,
  };

  constructor() {
    if (typeof document !== 'undefined') {
      this.isTabHidden = document.hidden;
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  private handleVisibilityChange = (): void => {
    this.isTabHidden = document.hidden;
    this.updateAmbientGains();
  };

  public configure(partial: Partial<AudioConfig>): void {
    const prevMusic = this.config.musicEnabled;
    const prevPreset = this.config.musicPreset;
    this.config = { ...this.config, ...partial };

    if (this.ctx && this.unlocked) {
      this.ensureHumGraph();
      this.updateAmbientGains();

      if (this.config.musicEnabled && !prevMusic) {
        this.startMusicLoop();
      } else if (!this.config.musicEnabled && prevMusic) {
        this.stopMusicLoop();
      } else if (this.config.musicEnabled && prevPreset !== this.config.musicPreset) {
        this.updateMusicTexture();
      }
    }
  }

  /**
   * Unlocks Web Audio API cleanly on first user gesture and switches iOS/iPadOS Safari
   * to the Playback audio session so sound works even when the hardware ringer switch is muted.
   */
  public unlock(triggerInitialBoot = false): boolean {
    if (typeof window === 'undefined') return false;

    // 1. iOS 17+ / Safari 17+ Audio Session API: bypass hardware silent/ringer switch
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav.audioSession && nav.audioSession.type !== 'playback') {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // ignore on browsers without AudioSession API
    }

    // 2. Fallback for older iOS Safari: play a tiny silent WAV via HTML5 <audio>
    //    inside the user gesture to promote AVAudioSession to Playback category.
    if (!this.unlocked) {
      try {
        const silentWav =
          'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
        const el = document.createElement('audio');
        el.src = silentWav;
        el.setAttribute('playsinline', 'true');
        el.volume = 0.01;
        const p = el.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch {
        // ignore
      }
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.buildNoiseBuffers(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.unlocked) {
      try {
        const silent = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = silent;
        src.connect(this.ctx.destination);
        src.start(0);
      } catch {
        // ignore
      }
      this.unlocked = true;
      this.ensureHumGraph();
      this.updateAmbientGains();
      if (this.config.musicEnabled) {
        this.startMusicLoop();
      }
      if (triggerInitialBoot && !this.hasPlayedBoot) {
        this.hasPlayedBoot = true;
        this.playStartup();
      }
    }

    return true;
  }

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  /**
   * Attempts to start AudioContext immediately on app load without a gesture
   * (succeeds in installed PWAs or engaged desktop contexts); falls back gracefully
   * to first-gesture unlock if suspended by browser autoplay policy.
   */
  public tryAutoStart(): boolean {
    if (typeof window === 'undefined' || this.unlocked) return this.unlocked;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this.buildNoiseBuffers(this.ctx);
      }
      if (this.ctx.state === 'running') {
        this.unlocked = true;
        this.ensureHumGraph();
        this.updateAmbientGains();
        if (this.config.musicEnabled) {
          this.startMusicLoop();
        }
        if (!this.hasPlayedBoot) {
          this.hasPlayedBoot = true;
          this.playStartup();
        }
        return true;
      }
    } catch {
      // Blocked until user gesture
    }
    return false;
  }

  private buildNoiseBuffers(ctx: AudioContext): void {
    // 2-second white noise buffer
    const length = ctx.sampleRate * 2;
    const white = ctx.createBuffer(1, length, ctx.sampleRate);
    const wData = white.getChannelData(0);
    for (let i = 0; i < length; i++) {
      wData[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = white;

    // 3-second pink noise buffer (Voss-McCartney approximation)
    const pLen = ctx.sampleRate * 3;
    const pink = ctx.createBuffer(1, pLen, ctx.sampleRate);
    const pData = pink.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < pLen; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.05;
      b6 = w * 0.115926;
    }
    this.pinkNoiseBuffer = pink;
  }

  private ensureContext(): AudioContext | null {
    if (!this.unlocked) {
      this.unlock(false);
    }
    if (!this.ctx) return null;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public vibrate(pattern: number | number[]): void {
    if (!this.config.hapticsEnabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // unsupported
      }
    }
  }

  // =========================================================================
  // 1. DEVICE STARTUP SEQUENCE (OLD MONITOR FLASH-ON + DEGAUSS + HUM SWELL)
  // =========================================================================
  public playStartup(): void {
    if (!this.config.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // A) Heavy mechanical power switch clunk + relay snap
    const switchThump = ctx.createOscillator();
    const switchGain = ctx.createGain();
    switchThump.type = 'sine';
    switchThump.frequency.setValueAtTime(145, now);
    switchThump.frequency.exponentialRampToValueAtTime(48, now + 0.045);
    switchGain.gain.setValueAtTime(0.24, now);
    switchGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    switchThump.connect(switchGain).connect(ctx.destination);
    switchThump.start(now);
    switchThump.stop(now + 0.065);

    if (this.noiseBuffer) {
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2600, now);
      bp.Q.setValueAtTime(3.2, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(0.28, now + 0.002);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);
      nSrc.connect(bp).connect(nGain).connect(ctx.destination);
      nSrc.start(now);
      nSrc.stop(now + 0.032);
    }

    const relayPing = ctx.createOscillator();
    const relayGain = ctx.createGain();
    relayPing.type = 'triangle';
    relayPing.frequency.setValueAtTime(1420, now);
    relayPing.frequency.exponentialRampToValueAtTime(380, now + 0.018);
    relayGain.gain.setValueAtTime(0.16, now);
    relayGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);
    relayPing.connect(relayGain).connect(ctx.destination);
    relayPing.start(now);
    relayPing.stop(now + 0.03);

    // B) Vintage CRT degauss coil thrum (warm 120Hz + 60Hz magnetic pulse decaying into hum)
    const dgFilter = ctx.createBiquadFilter();
    dgFilter.type = 'lowpass';
    dgFilter.frequency.setValueAtTime(340, now + 0.035);
    dgFilter.frequency.exponentialRampToValueAtTime(160, now + 0.52);

    const dgGain = ctx.createGain();
    dgGain.gain.setValueAtTime(0.0001, now + 0.035);
    dgGain.gain.linearRampToValueAtTime(0.18, now + 0.075);
    dgGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.54);
    dgFilter.connect(dgGain).connect(ctx.destination);

    const dg60 = ctx.createOscillator();
    dg60.type = 'sine';
    dg60.frequency.setValueAtTime(60, now + 0.035);
    dg60.connect(dgFilter);
    dg60.start(now + 0.035);
    dg60.stop(now + 0.56);

    const dg120 = ctx.createOscillator();
    dg120.type = 'sawtooth';
    dg120.frequency.setValueAtTime(120, now + 0.035);
    const dg120G = ctx.createGain();
    dg120G.gain.setValueAtTime(0.45, now + 0.035);
    dg120.connect(dg120G).connect(dgFilter);
    dg120.start(now + 0.035);
    dg120.stop(now + 0.56);

    // C) Electrostatic glass flash crackle (timed to the horizontal CRT beam snap at ~85ms)
    if (this.noiseBuffer) {
      const staticSrc = ctx.createBufferSource();
      staticSrc.buffer = this.noiseBuffer;
      const staticBp = ctx.createBiquadFilter();
      staticBp.type = 'bandpass';
      staticBp.frequency.setValueAtTime(3600, now + 0.075);
      staticBp.frequency.exponentialRampToValueAtTime(1400, now + 0.34);
      staticBp.Q.setValueAtTime(1.4, now + 0.075);
      const staticGain = ctx.createGain();
      staticGain.gain.setValueAtTime(0.0001, now + 0.075);
      staticGain.gain.linearRampToValueAtTime(0.085, now + 0.11);
      staticGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
      staticSrc.connect(staticBp).connect(staticGain).connect(ctx.destination);
      staticSrc.start(now + 0.075);
      staticSrc.stop(now + 0.4);
    }

    // D) Flyback / cathode rail warm-up sweep (115 Hz -> 520 Hz over ~480ms)
    const capOsc = ctx.createOscillator();
    const capFilter = ctx.createBiquadFilter();
    const capGain = ctx.createGain();
    capOsc.type = 'sine';
    capOsc.frequency.setValueAtTime(115, now + 0.04);
    capOsc.frequency.exponentialRampToValueAtTime(520, now + 0.5);
    capFilter.type = 'lowpass';
    capFilter.frequency.setValueAtTime(720, now + 0.04);
    capGain.gain.setValueAtTime(0.0001, now + 0.04);
    capGain.gain.linearRampToValueAtTime(0.065, now + 0.16);
    capGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
    capOsc.connect(capFilter).connect(capGain).connect(ctx.destination);
    capOsc.start(now + 0.04);
    capOsc.stop(now + 0.55);

    // E) Minimal 2-note warm Rhodes/analog ready chime as image locks in (D4 -> A4)
    const notes = [
      { freq: 293.66, start: now + 0.34, dur: 0.65, peak: 0.075 },
      { freq: 440.0, start: now + 0.49, dur: 0.92, peak: 0.08 },
    ];
    for (const note of notes) {
      const fund = ctx.createOscillator();
      const tine = ctx.createOscillator();
      const lpf = ctx.createBiquadFilter();
      const g = ctx.createGain();
      const tineG = ctx.createGain();

      fund.type = 'sine';
      fund.frequency.setValueAtTime(note.freq, note.start);

      tine.type = 'triangle';
      tine.frequency.setValueAtTime(note.freq * 2.002, note.start);

      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(1400, note.start);
      lpf.frequency.exponentialRampToValueAtTime(520, note.start + note.dur);

      g.gain.setValueAtTime(0.0001, note.start);
      g.gain.linearRampToValueAtTime(note.peak, note.start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, note.start + note.dur);

      tineG.gain.setValueAtTime(0.0001, note.start);
      tineG.gain.linearRampToValueAtTime(note.peak * 0.25, note.start + 0.008);
      tineG.gain.exponentialRampToValueAtTime(0.0001, note.start + 0.18);

      fund.connect(lpf);
      tine.connect(tineG).connect(lpf);
      lpf.connect(g).connect(ctx.destination);

      fund.start(note.start);
      tine.start(note.start);
      fund.stop(note.start + note.dur + 0.05);
      tine.stop(note.start + 0.22);
    }

    // Swell the continuous low-level monitor hum cleanly out of the power-on bloom
    this.ensureHumGraph();
    if (this.humMasterGain) {
      this.humMasterGain.gain.cancelScheduledValues(now);
      this.humMasterGain.gain.setValueAtTime(0.00001, now);
      const levelGain = HUM_GAIN_BY_LEVEL[this.config.screenHumLevel];
      const themeMult = this.getThemeHumMultiplier(this.config.screenTheme);
      const target =
        !this.isTabHidden && !this.config.isSleeping ? levelGain * themeMult.base : 0.00001;
      this.humMasterGain.gain.setTargetAtTime(Math.max(0.00001, target), now + 0.14, 0.32);
    }

    this.vibrate([16, 28, 10]);
  }

  public playPowerOff(): void {
    if (!this.config.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Classic CRT flyback discharge whistle-down + electrostatic collapse snap
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.28);
    g.gain.setValueAtTime(0.065, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);

    if (this.noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2400, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.07, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
      n.connect(hp).connect(ng).connect(ctx.destination);
      n.start(now);
      n.stop(now + 0.05);
    }

    this.playModeClick();
  }

  // =========================================================================
  // 2. LOW-LEVEL AMBIENT MONITOR / SCREEN HUM
  // =========================================================================
  private ensureHumGraph(): void {
    if (!this.ctx || this.humMasterGain) return;
    const ctx = this.ctx;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.connect(ctx.destination);
    this.humMasterGain = master;

    // Warm transformer / CRT mains hum filter (passes 60Hz, 120Hz, 180Hz warmly for phone & headphones)
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(290, ctx.currentTime);
    lp.Q.setValueAtTime(0.9, ctx.currentTime);
    lp.connect(master);

    // 60 Hz mains fundamental (deep warmth on headphones & speakers)
    const osc60 = ctx.createOscillator();
    osc60.type = 'sine';
    osc60.frequency.setValueAtTime(60, ctx.currentTime);
    const g60 = ctx.createGain();
    g60.gain.setValueAtTime(0.55, ctx.currentTime);
    osc60.connect(g60).connect(lp);
    osc60.start();
    this.humOsc60 = osc60;

    // 120 Hz transformer harmonic
    const osc120 = ctx.createOscillator();
    osc120.type = 'triangle';
    osc120.frequency.setValueAtTime(120, ctx.currentTime);
    const g120 = ctx.createGain();
    g120.gain.setValueAtTime(0.38, ctx.currentTime);
    osc120.connect(g120).connect(lp);
    osc120.start();
    this.humOsc120 = osc120;

    // 180 Hz 3rd harmonic — ensures authentic warm monitor hum is clearly felt on phone/iPad speakers
    const osc180 = ctx.createOscillator();
    osc180.type = 'sine';
    osc180.frequency.setValueAtTime(180, ctx.currentTime);
    const g180 = ctx.createGain();
    g180.gain.setValueAtTime(0.24, ctx.currentTime);
    osc180.connect(g180).connect(lp);
    osc180.start();
    this.humOsc180 = osc180;

    // Subtle 240 Hz CRT deflection / LCD regulator harmonic
    const oscCrt = ctx.createOscillator();
    oscCrt.type = 'sine';
    oscCrt.frequency.setValueAtTime(240, ctx.currentTime);
    const crtGain = ctx.createGain();
    crtGain.gain.setValueAtTime(0.08, ctx.currentTime);
    oscCrt.connect(crtGain).connect(master);
    oscCrt.start();
    this.humOscCrt = oscCrt;
    this.humCrtGain = crtGain;

    // Soft electrostatic powered-glass air floor
    if (this.noiseBuffer) {
      const airSrc = ctx.createBufferSource();
      airSrc.buffer = this.noiseBuffer;
      airSrc.loop = true;
      const airFilter = ctx.createBiquadFilter();
      airFilter.type = 'bandpass';
      airFilter.frequency.setValueAtTime(2600, ctx.currentTime);
      airFilter.Q.setValueAtTime(1.1, ctx.currentTime);
      const airGain = ctx.createGain();
      airGain.gain.setValueAtTime(0.07, ctx.currentTime);
      airSrc.connect(airFilter).connect(airGain).connect(master);
      airSrc.start();
      this.humAirSource = airSrc;
      this.humAirGain = airGain;
    }
  }

  private getThemeHumMultiplier(theme: ScreenThemeId): { base: number; crt: number; air: number } {
    switch (theme) {
      case 'amber-phosphor':
      case 'green-phosphor':
        return { base: 1.45, crt: 0.26, air: 0.13 };
      case 'dmg-olive':
        return { base: 1.25, crt: 0.18, air: 0.1 };
      case 'crimson-night':
      case 'night-obsidian':
        return { base: 1.0, crt: 0.11, air: 0.08 };
      default:
        // E-Ink Paper / Vellum / Parchment / Slate — gentle, cozy low-level hardware monitor hum
        return { base: 0.85, crt: 0.08, air: 0.07 };
    }
  }

  private updateAmbientGains(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const active = !this.isTabHidden && !this.config.isSleeping;

    if (this.humMasterGain) {
      const levelGain = HUM_GAIN_BY_LEVEL[this.config.screenHumLevel];
      const themeMult = this.getThemeHumMultiplier(this.config.screenTheme);
      const target = active ? levelGain * themeMult.base : 0.00001;
      this.humMasterGain.gain.cancelScheduledValues(now);
      this.humMasterGain.gain.setTargetAtTime(Math.max(0.00001, target), now, 0.25);

      if (this.humCrtGain) {
        this.humCrtGain.gain.setTargetAtTime(Math.max(0.00001, themeMult.crt), now, 0.25);
      }
      if (this.humAirGain) {
        this.humAirGain.gain.setTargetAtTime(Math.max(0.00001, themeMult.air), now, 0.25);
      }
    }

    if (this.musicMasterGain) {
      const targetMusic =
        active && this.config.musicEnabled ? MUSIC_GAIN_BY_LEVEL[this.config.musicVolume] : 0.00001;
      this.musicMasterGain.gain.cancelScheduledValues(now);
      this.musicMasterGain.gain.setTargetAtTime(Math.max(0.00001, targetMusic), now, 0.45);
    }
  }

  // =========================================================================
  // 3. TOGGLEABLE PROCEDURAL AMBIENT READING MUSIC
  // =========================================================================
  private ensureMusicGraph(): void {
    if (!this.ctx || this.musicMasterGain) return;
    const ctx = this.ctx;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.00001, ctx.currentTime);
    master.connect(ctx.destination);
    this.musicMasterGain = master;

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(780, ctx.currentTime);
    lpf.Q.setValueAtTime(0.6, ctx.currentTime);
    lpf.connect(master);
    this.musicFilter = lpf;

    // Gentle pink-noise vinyl/rain bed
    if (this.pinkNoiseBuffer) {
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = this.pinkNoiseBuffer;
      rainSrc.loop = true;
      const rainLp = ctx.createBiquadFilter();
      rainLp.type = 'bandpass';
      rainLp.frequency.setValueAtTime(1100, ctx.currentTime);
      rainLp.Q.setValueAtTime(0.45, ctx.currentTime);
      const rainGain = ctx.createGain();
      rainGain.gain.setValueAtTime(0.04, ctx.currentTime);
      rainSrc.connect(rainLp).connect(rainGain).connect(master);
      rainSrc.start();
      this.musicRainSource = rainSrc;
      this.musicRainGain = rainGain;
    }

    const crackleGain = ctx.createGain();
    crackleGain.gain.setValueAtTime(0.08, ctx.currentTime);
    crackleGain.connect(master);
    this.musicCrackleGain = crackleGain;

    this.updateMusicTexture();
  }

  private updateMusicTexture(): void {
    if (!this.ctx || !this.musicFilter) return;
    const now = this.ctx.currentTime;
    const preset = this.config.musicPreset;

    if (preset === 'lofi-pad') {
      this.musicFilter.frequency.setTargetAtTime(820, now, 0.3);
      this.musicRainGain?.gain.setTargetAtTime(0.035, now, 0.3);
      this.musicCrackleGain?.gain.setTargetAtTime(0.09, now, 0.3);
    } else if (preset === 'tape-rain') {
      this.musicFilter.frequency.setTargetAtTime(660, now, 0.3);
      this.musicRainGain?.gain.setTargetAtTime(0.14, now, 0.3);
      this.musicCrackleGain?.gain.setTargetAtTime(0.05, now, 0.3);
    } else {
      // warm-drone
      this.musicFilter.frequency.setTargetAtTime(480, now, 0.3);
      this.musicRainGain?.gain.setTargetAtTime(0.02, now, 0.3);
      this.musicCrackleGain?.gain.setTargetAtTime(0.03, now, 0.3);
    }
  }

  private startMusicLoop(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.ensureMusicGraph();
    this.updateAmbientGains();

    if (this.musicTimer !== null) return;

    const triggerChord = () => {
      if (!this.ctx || !this.musicFilter || !this.config.musicEnabled) return;
      if (this.isTabHidden || this.config.isSleeping) return;

      const now = this.ctx.currentTime;
      const chord = CHORD_PROGRESSIONS[this.chordIndex % CHORD_PROGRESSIONS.length];
      this.chordIndex++;

      const chordDur = this.config.musicPreset === 'warm-drone' ? 8.2 : 6.4;

      // Render warm detuned sine + triangle pad voicing
      chord.forEach((midi, idx) => {
        if (!this.ctx || !this.musicFilter) return;
        const baseFreq = midiToFreq(midi);
        const detune = (idx % 2 === 0 ? 1 : -1) * (3.5 + idx * 0.6);

        const oscA = this.ctx.createOscillator();
        const oscB = this.ctx.createOscillator();
        const voiceGain = this.ctx.createGain();

        oscA.type = 'sine';
        oscA.frequency.setValueAtTime(baseFreq, now);
        oscB.type = 'triangle';
        oscB.frequency.setValueAtTime(baseFreq, now);
        oscB.detune.setValueAtTime(detune, now);

        const oscBGain = this.ctx.createGain();
        oscBGain.gain.setValueAtTime(0.28, now);

        const peak = 0.085 / Math.sqrt(chord.length);
        voiceGain.gain.setValueAtTime(0.0001, now);
        voiceGain.gain.linearRampToValueAtTime(peak, now + 1.8);
        voiceGain.gain.setValueAtTime(peak * 0.9, now + chordDur - 2.0);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + chordDur + 0.8);

        oscA.connect(voiceGain);
        oscB.connect(oscBGain).connect(voiceGain);
        voiceGain.connect(this.musicFilter);

        oscA.start(now);
        oscB.start(now);
        oscA.stop(now + chordDur + 0.9);
        oscB.stop(now + chordDur + 0.9);
      });

      // Sparse generative felt-piano / Rhodes droplet (in lofi-pad & tape-rain)
      if (this.config.musicPreset !== 'warm-drone' && Math.random() < 0.72) {
        const dropletCount = Math.random() < 0.45 ? 2 : 1;
        for (let d = 0; d < dropletCount; d++) {
          const delay = 1.1 + d * 1.9 + Math.random() * 1.2;
          const noteMidi = PENTATONIC_HIGH[Math.floor(Math.random() * PENTATONIC_HIGH.length)];
          const start = now + delay;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(midiToFreq(noteMidi), start);
          g.gain.setValueAtTime(0.0001, start);
          g.gain.linearRampToValueAtTime(0.032, start + 0.03);
          g.gain.exponentialRampToValueAtTime(0.0001, start + 2.4);
          osc.connect(g).connect(this.musicFilter);
          osc.start(start);
          osc.stop(start + 2.5);
        }
      }
    };

    triggerChord();
    this.musicTimer = window.setInterval(triggerChord, 5800);

    // Subtle vinyl/tape dust crackle scheduler
    this.crackleTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicCrackleGain || !this.config.musicEnabled) return;
      if (this.isTabHidden || this.config.isSleeping) return;
      if (Math.random() > 0.48) return;

      const now = this.ctx.currentTime + Math.random() * 0.25;
      const osc = this.ctx.createOscillator();
      const hp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1800 + Math.random() * 3400, now);
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2200, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.02 + Math.random() * 0.03, now + 0.001);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.007);
      osc.connect(hp).connect(g).connect(this.musicCrackleGain);
      osc.start(now);
      osc.stop(now + 0.01);
    }, 340);
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.crackleTimer !== null) {
      clearInterval(this.crackleTimer);
      this.crackleTimer = null;
    }
    this.updateAmbientGains();
  }

  // =========================================================================
  // 4. TACTILE HARDWARE FOLEY
  // =========================================================================

  /** Weighted mechanical detent tick on the horizontal knurled roller */
  public playRollerTick(velocity = 1): void {
    if (!this.config.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const clampedV = Math.min(4, Math.max(0.5, velocity));

    // Mechanical pawl body resonance
    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(520 + clampedV * 75, now);
    body.frequency.exponentialRampToValueAtTime(145, now + 0.022);
    bodyGain.gain.setValueAtTime(0.14 * Math.min(1.25, 0.7 + clampedV * 0.15), now);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
    body.connect(bodyGain).connect(ctx.destination);
    body.start(now);
    body.stop(now + 0.032);

    // Brass/machined high click
    if (this.noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2400 + clampedV * 280, now);
      bp.Q.setValueAtTime(4.5, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.11, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.012);
      n.connect(bp).connect(ng).connect(ctx.destination);
      n.start(now);
      n.stop(now + 0.016);
    }

    this.vibrate(6);
  }

  /** Fast-scrub mechanical whirring when flicking rapidly */
  public playRollerWhir(speed: number): void {
    if (!this.config.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastWhirTime < 0.038) return;
    this.lastWhirTime = now;

    const pitch = Math.min(1800, 680 + speed * 42);
    const osc = ctx.createOscillator();
    const bp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(pitch, now);
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.Q.setValueAtTime(2.8, now);
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    osc.connect(bp).connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.038);
  }

  /** Damped mechanical switch clack on PREV / NEXT paddles */
  public playPaddle(direction: 'prev' | 'next'): void {
    if (!this.config.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const basePitch = direction === 'next' ? 235 : 210;

    // Low damped housing thud
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(basePitch, now);
    thud.frequency.exponentialRampToValueAtTime(68, now + 0.045);
    thudGain.gain.setValueAtTime(0.22, now);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.052);
    thud.connect(thudGain).connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.06);

    // Crisp micro-switch snap
    if (this.noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(direction === 'next' ? 1950 : 1720, now);
      bp.Q.setValueAtTime(2.6, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.18, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);
      n.connect(bp).connect(ng).connect(ctx.destination);
      n.start(now);
      n.stop(now + 0.026);
    }

    // Subtle return spring settle 28ms later
    const ret = ctx.createOscillator();
    const retGain = ctx.createGain();
    ret.type = 'triangle';
    ret.frequency.setValueAtTime(760, now + 0.028);
    ret.frequency.exponentialRampToValueAtTime(290, now + 0.046);
    retGain.gain.setValueAtTime(0.055, now + 0.028);
    retGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.052);
    ret.connect(retGain).connect(ctx.destination);
    ret.start(now + 0.028);
    ret.stop(now + 0.056);

    this.vibrate(10);
  }

  /** Soft rubber-dome chicklet key tap */
  public playKeyTap(variant: 'char' | 'space' | 'action' = 'char'): void {
    if (!this.config.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const jitter = (Math.random() - 0.5) * 35;
    const bodyFreq =
      variant === 'space' ? 185 + jitter * 0.4 : variant === 'action' ? 240 + jitter : 310 + jitter;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(bodyFreq, now);
    osc.frequency.exponentialRampToValueAtTime(88, now + 0.028);
    g.gain.setValueAtTime(variant === 'space' ? 0.14 : 0.1, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.036);

    if (this.noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.setValueAtTime(variant === 'space' ? 1150 : 1850 + jitter * 4, now);
      lp.Q.setValueAtTime(2.0, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.075, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.015);
      n.connect(lp).connect(ng).connect(ctx.destination);
      n.start(now);
      n.stop(now + 0.02);
    }

    this.vibrate(5);
  }

  /** Crisp metallic latch snick on the backlit amber MARK button */
  public playMarkSnick(bookmarked: boolean): void {
    if (!this.config.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Bright metallic latch resonance
    const ping = ctx.createOscillator();
    const ping2 = ctx.createOscillator();
    const g = ctx.createGain();
    ping.type = 'triangle';
    ping2.type = 'sine';
    ping.frequency.setValueAtTime(bookmarked ? 2350 : 1780, now);
    ping.frequency.exponentialRampToValueAtTime(bookmarked ? 1480 : 1020, now + 0.035);
    ping2.frequency.setValueAtTime(bookmarked ? 3640 : 2540, now);
    ping2.frequency.exponentialRampToValueAtTime(bookmarked ? 2100 : 1400, now + 0.026);

    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

    ping.connect(g);
    ping2.connect(g);
    g.connect(ctx.destination);
    ping.start(now);
    ping2.start(now);
    ping.stop(now + 0.055);
    ping2.stop(now + 0.055);

    // Tight mechanical click
    if (this.noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2800, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.13, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.014);
      n.connect(hp).connect(ng).connect(ctx.destination);
      n.start(now);
      n.stop(now + 0.018);
    }

    this.vibrate(bookmarked ? [8, 18, 12] : 8);
  }

  /** Solid recessed hardware toggle click for LIB / SYS buttons */
  public playModeClick(): void {
    if (!this.config.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.025);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.036);

    this.vibrate(8);
  }

  /** Tactile plunger travel thock on pointerdown for the separate LIB (brown) and SYS (gray) push switches */
  public playPushButtonDown(variant: 'lib' | 'sys'): void {
    if (!this.config.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Warm bakelite/polymer body for brown LIB; crisper cool slate housing for gray SYS
    const startFreq = variant === 'lib' ? 275 : 345;
    const endFreq = variant === 'lib' ? 82 : 108;

    const body = ctx.createOscillator();
    const bodyG = ctx.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime(startFreq, now);
    body.frequency.exponentialRampToValueAtTime(endFreq, now + 0.026);
    bodyG.gain.setValueAtTime(0.16, now);
    bodyG.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    body.connect(bodyG).connect(ctx.destination);
    body.start(now);
    body.stop(now + 0.038);

    // Subtle plunger-in-socket friction click
    if (this.noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(variant === 'lib' ? 1450 : 2050, now);
      bp.Q.setValueAtTime(2.6, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.12, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.015);
      n.connect(bp).connect(ng).connect(ctx.destination);
      n.start(now);
      n.stop(now + 0.02);
    }

    this.vibrate(7);
  }

  /** Realistic latching pushbutton click-snick when LIB or SYS locks IN or pops OUT */
  public playPushButtonLatch(variant: 'lib' | 'sys', engaged: boolean): void {
    if (!this.config.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const basePitch = variant === 'lib' ? (engaged ? 780 : 940) : engaged ? 980 : 1180;

    // Primary mechanical switch leaf snap
    const snap = ctx.createOscillator();
    const snapG = ctx.createGain();
    snap.type = 'triangle';
    snap.frequency.setValueAtTime(basePitch, now);
    snap.frequency.exponentialRampToValueAtTime(basePitch * 0.28, now + 0.024);
    snapG.gain.setValueAtTime(0.18, now);
    snapG.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
    snap.connect(snapG).connect(ctx.destination);
    snap.start(now);
    snap.stop(now + 0.035);

    // Metallic contact transient
    if (this.noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(variant === 'lib' ? 2350 : 2950, now);
      bp.Q.setValueAtTime(3.6, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.19, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);
      n.connect(bp).connect(ng).connect(ctx.destination);
      n.start(now);
      n.stop(now + 0.02);
    }

    // Secondary mechanical latch catch (15ms later when locking IN) or upward spring return pop (when releasing)
    const catchDelay = engaged ? 0.016 : 0.02;
    const catchOsc = ctx.createOscillator();
    const catchG = ctx.createGain();
    catchOsc.type = 'sine';
    catchOsc.frequency.setValueAtTime(
      engaged ? (variant === 'lib' ? 1320 : 1580) : variant === 'lib' ? 1680 : 1960,
      now + catchDelay
    );
    catchOsc.frequency.exponentialRampToValueAtTime(
      engaged ? 420 : 620,
      now + catchDelay + 0.022
    );
    catchG.gain.setValueAtTime(0.11, now + catchDelay);
    catchG.gain.exponentialRampToValueAtTime(0.0001, now + catchDelay + 0.028);
    catchOsc.connect(catchG).connect(ctx.destination);
    catchOsc.start(now + catchDelay);
    catchOsc.stop(now + catchDelay + 0.032);

    this.vibrate(engaged ? [10, 14, 7] : 9);
  }

  /** Subtle electrostatic flutter during e-ink screen refresh */
  public playEInkRefresh(): void {
    if (!this.config.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3400, now);
    bp.Q.setValueAtTime(1.8, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.018, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    n.connect(bp).connect(g).connect(ctx.destination);
    n.start(now);
    n.stop(now + 0.09);
  }

  /** Warm 2-note mechanical confirmation chime when a Gutenberg book or EPUB finishes saving */
  public playDownloadComplete(): void {
    if (!this.config.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [
      { freq: 392.0, start: now, dur: 0.28 },
      { freq: 587.33, start: now + 0.11, dur: 0.45 },
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, n.start);
      g.gain.setValueAtTime(0.0001, n.start);
      g.gain.linearRampToValueAtTime(0.08, n.start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, n.start + n.dur);
      osc.connect(g).connect(ctx.destination);
      osc.start(n.start);
      osc.stop(n.start + n.dur + 0.04);
    }
    this.vibrate([10, 22, 14]);
  }
}

export const audioEngine = new FolioAudioEngine();
