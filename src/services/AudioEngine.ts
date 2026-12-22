import { AudioLevel, MusicPreset, ScreenThemeId } from '../types/folio';

export interface MusicStationInfo {
  id: MusicPreset;
  index: string;
  freq: string;
  name: string;
  shortName: string;
  tagline: string;
  stepMs: number;
  stepsPerBar: number;
}

export const MUSIC_STATIONS: MusicStationInfo[] = [
  {
    id: 'lofi-study',
    index: '01',
    freq: '88.3 FM',
    name: 'MIDNIGHT LO-FI',
    shortName: 'LO-FI',
    tagline: 'Dusty swung beats, Rhodes 9ths & vinyl',
    stepMs: 192, // ~78 BPM 16th-note pulse
    stepsPerBar: 16,
  },
  {
    id: 'chiptune-8bit',
    index: '02',
    freq: '89.9 CH',
    name: 'POCKET 8-BIT',
    shortName: '8-BIT',
    tagline: '1989 Game Boy pulse arps & triangle bass',
    stepMs: 145, // ~103 BPM chill 8-bit town loop
    stepsPerBar: 16,
  },
  {
    id: 'rain-vinyl',
    index: '03',
    freq: '91.5 FM',
    name: 'RAINY BOOKSHOP',
    shortName: 'RAIN',
    tagline: 'Soft felt piano & steady window rainfall',
    stepMs: 230, // ~65 BPM
    stepsPerBar: 16,
  },
  {
    id: 'warm-drone',
    index: '04',
    freq: '93.1 SW',
    name: 'CATHEDRAL DRONE',
    shortName: 'DRONE',
    tagline: 'Deep breathing analog pads & bowed glass',
    stepMs: 720, // slow meditative swells
    stepsPerBar: 8,
  },
  {
    id: 'synthwave-84',
    index: '05',
    freq: '95.7 FM',
    name: "NEON DRIVE '84",
    shortName: 'SYNTH',
    tagline: 'Juno analog bassline, chorus pads & lead',
    stepMs: 162, // ~92 BPM
    stepsPerBar: 16,
  },
  {
    id: 'music-box',
    index: '06',
    freq: '97.3 FM',
    name: 'CLOCKWORK BELLS',
    shortName: 'BELLS',
    tagline: 'Antique celesta & 3/4 music-box waltz',
    stepMs: 235, // ~85 BPM 3/4 waltz (12 steps)
    stepsPerBar: 12,
  },
  {
    id: 'bossa-cafe',
    index: '07',
    freq: '99.1 FM',
    name: 'CAFÉ BOSSA',
    shortName: 'BOSSA',
    tagline: 'Syncopated rim clave, upright bass & Rhodes',
    stepMs: 156, // ~96 BPM
    stepsPerBar: 16,
  },
  {
    id: 'cyber-terminal',
    index: '08',
    freq: '101.4 SW',
    name: 'TERMINAL PULSE',
    shortName: 'CYBER',
    tagline: 'Dark 80s sci-fi modular arp & brass swells',
    stepMs: 168, // ~89 BPM
    stepsPerBar: 16,
  },
  {
    id: 'zen-koto',
    index: '09',
    freq: '104.2 FM',
    name: 'KYOTO GARDEN',
    shortName: 'KOTO',
    tagline: 'Hirajoshi plucked koto & temple bowl',
    stepMs: 215, // ~70 BPM
    stepsPerBar: 16,
  },
  {
    id: 'deep-space',
    index: '10',
    freq: '107.9 SW',
    name: 'DEEP ORBIT',
    shortName: 'ORBIT',
    tagline: 'Cosmic shimmer pads & pulsar echo bells',
    stepMs: 260, // ~58 BPM floating pulse
    stepsPerBar: 16,
  },
];

export function getMusicStation(id: MusicPreset): MusicStationInfo {
  return MUSIC_STATIONS.find((s) => s.id === id) ?? MUSIC_STATIONS[0];
}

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
  low: 0.24,
  med: 0.42,
  high: 0.66,
};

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

  // 10-Station Procedural Reading Radio nodes
  private musicMasterGain: GainNode | null = null;
  private musicCompressor: DynamicsCompressorNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private musicDirectBus: GainNode | null = null;
  private musicDelayNode: DelayNode | null = null;
  private musicDelayFeedback: GainNode | null = null;
  private musicDelayFilter: BiquadFilterNode | null = null;
  private musicDelayReturn: GainNode | null = null;
  private musicCrackleGain: GainNode | null = null;
  private musicRainGain: GainNode | null = null;
  private musicRainFilter: BiquadFilterNode | null = null;
  private musicRainSource: AudioBufferSourceNode | null = null;
  private musicTimer: number | null = null;
  private crackleTimer: number | null = null;
  private stepIndex = 0;
  private barIndex = 0;

  private lastWhirTime = 0;

  private config: AudioConfig = {
    soundEnabled: true,
    hapticsEnabled: true,
    screenHumLevel: 'low',
    musicEnabled: false,
    musicVolume: 'med',
    musicPreset: 'lofi-study',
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
        this.startMusicLoop(false);
      } else if (!this.config.musicEnabled && prevMusic) {
        this.stopMusicLoop();
      } else if (this.config.musicEnabled && prevPreset !== this.config.musicPreset) {
        // Immediately retune into the newly selected procedural station!
        this.stopMusicLoop();
        this.playRadioTune();
        this.startMusicLoop(true);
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

  private iosHapticLabel: HTMLLabelElement | null = null;
  private lastHapticTime = 0;
  private lastRollerHapticTime = 0;

  private ensureIosHapticSwitch(): HTMLLabelElement | null {
    if (typeof document === 'undefined' || !document.body) return null;
    if (this.iosHapticLabel && document.body.contains(this.iosHapticLabel)) {
      return this.iosHapticLabel;
    }
    try {
      const wrap = document.createElement('div');
      wrap.setAttribute('aria-hidden', 'true');
      wrap.style.cssText =
        'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0.001;pointer-events:none;overflow:hidden;z-index:-1;';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.id = 'folio-ios-taptic-switch';
      input.setAttribute('switch', '');
      input.tabIndex = -1;
      input.setAttribute('aria-hidden', 'true');
      const label = document.createElement('label');
      label.htmlFor = input.id;
      label.setAttribute('aria-hidden', 'true');
      wrap.appendChild(input);
      wrap.appendChild(label);
      document.body.appendChild(wrap);
      this.iosHapticLabel = label;
      return label;
    } catch {
      return null;
    }
  }

  public triggerHaptic(
    kind:
      | 'rollerTick'
      | 'rollerWhir'
      | 'paddleDown'
      | 'paddlePrev'
      | 'paddleNext'
      | 'pushDown'
      | 'pushLatchIn'
      | 'pushLatchOut'
      | 'markDown'
      | 'markOn'
      | 'markOff'
      | 'okDown'
      | 'okConfirm'
      | 'dpad'
      | 'keyChar'
      | 'keySpace'
      | 'keyAction'
      | 'modeClick'
      | 'radioTune'
      | 'powerDown'
      | 'powerOn'
      | 'powerOff'
      | 'downloadComplete'
      | 'einkRefresh'
  ): void {
    if (!this.config.hapticsEnabled) return;
    if (typeof window === 'undefined') return;

    const now = performance.now();

    // Prevent soft refresh pulses from colliding with the button/roller haptic that just triggered them
    if (kind === 'einkRefresh' && now - this.lastHapticTime < 70) {
      return;
    }

    // Smooth rate-limiting on rapid roller scrubbing so ticks feel like crisp machined ridges
    if (kind === 'rollerWhir' || kind === 'rollerTick') {
      const minGap = kind === 'rollerWhir' ? 38 : 24;
      if (now - this.lastRollerHapticTime < minGap) return;
      this.lastRollerHapticTime = now;
    }

    // Avoid overlapping double-fires on the exact same frame
    if (now - this.lastHapticTime < 18 && kind !== 'pushLatchIn' && kind !== 'pushLatchOut') {
      return;
    }
    this.lastHapticTime = now;

    // 1. Android / Chromium: rich custom per-switch millisecond vibration signatures
    const patterns: Record<typeof kind, number | number[]> = {
      rollerTick: 6,
      rollerWhir: 4,
      paddleDown: 7,
      paddlePrev: [13, 12, 6],
      paddleNext: [15, 10, 7],
      pushDown: 10,
      pushLatchIn: [16, 16, 10],
      pushLatchOut: [11, 10, 6],
      markDown: 8,
      markOn: [10, 16, 22],
      markOff: [12, 10],
      okDown: 11,
      okConfirm: [18, 12, 10],
      dpad: 9,
      keyChar: 5,
      keySpace: 10,
      keyAction: 12,
      modeClick: 9,
      radioTune: [7, 14, 7],
      powerDown: 12,
      powerOn: [20, 34, 14, 24, 36],
      powerOff: [26, 16, 10],
      downloadComplete: [14, 38, 22],
      einkRefresh: 4,
    };

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(patterns[kind]);
        return;
      } catch {
        // fall through to iOS Taptic Engine switch
      }
    }

    // 2. iPhone / iPad Safari & Home Screen PWA (iOS 17.4+): native Taptic Engine via <input type="checkbox" switch>
    const label = this.ensureIosHapticSwitch();
    if (label) {
      try {
        label.click();
      } catch {
        // ignore if unsupported
      }
    }
  }

  public vibrate(pattern: number | number[]): void {
    if (!this.config.hapticsEnabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
        return;
      } catch {
        // unsupported
      }
    }
    const label = this.ensureIosHapticSwitch();
    if (label) {
      try {
        label.click();
      } catch {
        // ignore
      }
    }
  }

  // =========================================================================
  // 1. DEVICE STARTUP SEQUENCE (OLD MONITOR FLASH-ON + DEGAUSS + HUM SWELL)
  // =========================================================================
  public playStartup(): void {
    this.triggerHaptic('powerOn');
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

    // E) Iconic FOLIO-01 Handheld Computer Startup Jingle
    //    Charming ascending pocket-computer arpeggio (F4 -> A4 -> C5 -> E5 -> G5)
    //    resolving into a warm Fmaj9 Rhodes/bell chime timed to the animated FOLIO-01 logo!
    const jingleNotes = [
      { freq: 349.23, start: now + 0.42, dur: 0.42, peak: 0.085, bell: 0.28 }, // F4
      { freq: 440.0, start: now + 0.56, dur: 0.44, peak: 0.09, bell: 0.3 },    // A4
      { freq: 523.25, start: now + 0.70, dur: 0.48, peak: 0.095, bell: 0.34 }, // C5
      { freq: 659.25, start: now + 0.84, dur: 0.56, peak: 0.095, bell: 0.36 }, // E5
      { freq: 783.99, start: now + 0.99, dur: 1.15, peak: 0.105, bell: 0.42 }, // G5 (hero lock-in!)
      // Warm resolving lower harmony chord under the final G5 lock-in
      { freq: 349.23, start: now + 0.99, dur: 1.05, peak: 0.055, bell: 0.14 }, // F4
      { freq: 523.25, start: now + 1.01, dur: 1.05, peak: 0.052, bell: 0.16 }, // C5
    ];

    for (const note of jingleNotes) {
      const fund = ctx.createOscillator();
      const tine = ctx.createOscillator();
      const shimmer = ctx.createOscillator();
      const lpf = ctx.createBiquadFilter();
      const g = ctx.createGain();
      const tineG = ctx.createGain();
      const shimmerG = ctx.createGain();

      fund.type = 'sine';
      fund.frequency.setValueAtTime(note.freq, note.start);

      tine.type = 'triangle';
      tine.frequency.setValueAtTime(note.freq * 2.001, note.start);

      // Subtle retro handheld square-wave ping on attack for nostalgic pocket-computer sparkle
      shimmer.type = 'square';
      shimmer.frequency.setValueAtTime(note.freq * 2.0, note.start);

      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(2200, note.start);
      lpf.frequency.exponentialRampToValueAtTime(640, note.start + note.dur);

      g.gain.setValueAtTime(0.0001, note.start);
      g.gain.linearRampToValueAtTime(note.peak, note.start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, note.start + note.dur);

      tineG.gain.setValueAtTime(0.0001, note.start);
      tineG.gain.linearRampToValueAtTime(note.peak * note.bell, note.start + 0.008);
      tineG.gain.exponentialRampToValueAtTime(0.0001, note.start + Math.min(0.32, note.dur * 0.55));

      shimmerG.gain.setValueAtTime(0.0001, note.start);
      shimmerG.gain.linearRampToValueAtTime(note.peak * 0.09, note.start + 0.004);
      shimmerG.gain.exponentialRampToValueAtTime(0.0001, note.start + 0.055);

      fund.connect(lpf);
      tine.connect(tineG).connect(lpf);
      shimmer.connect(shimmerG).connect(lpf);
      lpf.connect(g).connect(ctx.destination);

      fund.start(note.start);
      tine.start(note.start);
      shimmer.start(note.start);
      fund.stop(note.start + note.dur + 0.05);
      tine.stop(note.start + Math.min(0.36, note.dur * 0.6));
      shimmer.stop(note.start + 0.07);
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
      this.humMasterGain.gain.setTargetAtTime(Math.max(0.00001, target), now + 0.25, 0.36);
    }
  }

  public playPowerOff(): void {
    this.triggerHaptic('powerOff');
    if (!this.config.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Heavy mechanical power switch release pop
    const sw = ctx.createOscillator();
    const swG = ctx.createGain();
    sw.type = 'triangle';
    sw.frequency.setValueAtTime(420, now);
    sw.frequency.exponentialRampToValueAtTime(95, now + 0.032);
    swG.gain.setValueAtTime(0.18, now);
    swG.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);
    sw.connect(swG).connect(ctx.destination);
    sw.start(now);
    sw.stop(now + 0.044);

    // 2. Classic handheld 2-tone power-down chime sigh (C5 -> F4)
    const downNotes = [
      { freq: 523.25, start: now + 0.02, dur: 0.16, peak: 0.06 },
      { freq: 349.23, start: now + 0.11, dur: 0.26, peak: 0.052 },
    ];
    for (const dn of downNotes) {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(dn.freq, dn.start);
      o.frequency.exponentialRampToValueAtTime(dn.freq * 0.96, dn.start + dn.dur);
      og.gain.setValueAtTime(0.0001, dn.start);
      og.gain.linearRampToValueAtTime(dn.peak, dn.start + 0.01);
      og.gain.exponentialRampToValueAtTime(0.0001, dn.start + dn.dur);
      o.connect(og).connect(ctx.destination);
      o.start(dn.start);
      o.stop(dn.start + dn.dur + 0.03);
    }

    // 3. CRT flyback / rail capacitor discharge whistle-down + electrostatic screen collapse snap
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, now + 0.03);
    osc.frequency.exponentialRampToValueAtTime(54, now + 0.42);
    g.gain.setValueAtTime(0.0001, now + 0.03);
    g.gain.linearRampToValueAtTime(0.075, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);
    osc.connect(g).connect(ctx.destination);
    osc.start(now + 0.03);
    osc.stop(now + 0.46);

    if (this.noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2600, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.095, now + 0.04);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      n.connect(hp).connect(ng).connect(ctx.destination);
      n.start(now + 0.04);
      n.stop(now + 0.13);
    }
  }

  /** Dry acoustic plastic key tap when pressing buttons while the device is powered OFF */
  public playDeadSwitchClick(): void {
    this.triggerHaptic('keyChar');
    if (!this.config.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.018);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.026);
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
  // 3. 10-STATION PROCEDURAL READING RADIO (WEB AUDIO SYNTH + SEQUENCER)
  // =========================================================================
  private ensureMusicGraph(): void {
    if (!this.ctx || this.musicMasterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.00001, now);
    master.connect(ctx.destination);
    this.musicMasterGain = master;

    // Gentle mastering compressor so rich chords, drums & arps sit warmly with zero clipping
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-16, now);
    comp.knee.setValueAtTime(18, now);
    comp.ratio.setValueAtTime(3.2, now);
    comp.attack.setValueAtTime(0.012, now);
    comp.release.setValueAtTime(0.18, now);
    comp.connect(master);
    this.musicCompressor = comp;

    // Warm main tone bus (filtered per station)
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(2200, now);
    lpf.Q.setValueAtTime(0.65, now);
    lpf.connect(comp);
    this.musicFilter = lpf;

    // Crisp direct bus (for bright 8-bit chiptune pulses, music-box bells & percussion)
    const direct = ctx.createGain();
    direct.gain.setValueAtTime(0.92, now);
    direct.connect(comp);
    this.musicDirectBus = direct;

    // Lush analog tape-echo / ambient space bus
    const delay = ctx.createDelay(1.2);
    delay.delayTime.setValueAtTime(0.34, now);
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.setValueAtTime(1850, now);
    const feedback = ctx.createGain();
    feedback.gain.setValueAtTime(0.36, now);
    const delayReturn = ctx.createGain();
    delayReturn.gain.setValueAtTime(0.32, now);

    delay.connect(delayFilter);
    delayFilter.connect(feedback);
    feedback.connect(delay);
    delayFilter.connect(delayReturn);
    delayReturn.connect(comp);

    this.musicDelayNode = delay;
    this.musicDelayFilter = delayFilter;
    this.musicDelayFeedback = feedback;
    this.musicDelayReturn = delayReturn;

    // Station-tuned pink-noise atmospheric bed (rainfall / vinyl floor / shortwave air)
    if (this.pinkNoiseBuffer) {
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = this.pinkNoiseBuffer;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.setValueAtTime(1200, now);
      rainFilter.Q.setValueAtTime(0.45, now);
      const rainGain = ctx.createGain();
      rainGain.gain.setValueAtTime(0.0001, now);
      rainSrc.connect(rainFilter).connect(rainGain).connect(comp);
      rainSrc.start();
      this.musicRainSource = rainSrc;
      this.musicRainFilter = rainFilter;
      this.musicRainGain = rainGain;
    }

    const crackleGain = ctx.createGain();
    crackleGain.gain.setValueAtTime(0.0001, now);
    crackleGain.connect(comp);
    this.musicCrackleGain = crackleGain;

    this.updateMusicTexture();
  }

  private updateMusicTexture(): void {
    if (!this.ctx || !this.musicFilter) return;
    const now = this.ctx.currentTime;
    const p = this.config.musicPreset;

    const presets: Record<
      MusicPreset,
      {
        cutoff: number;
        delayTime: number;
        feedback: number;
        delayWet: number;
        rainFreq: number;
        rainGain: number;
        crackle: number;
      }
    > = {
      'lofi-study': {
        cutoff: 1450,
        delayTime: 0.38,
        feedback: 0.34,
        delayWet: 0.26,
        rainFreq: 1100,
        rainGain: 0.045,
        crackle: 0.14,
      },
      'chiptune-8bit': {
        cutoff: 5200,
        delayTime: 0.21,
        feedback: 0.24,
        delayWet: 0.2,
        rainFreq: 2000,
        rainGain: 0.0001,
        crackle: 0.0001,
      },
      'rain-vinyl': {
        cutoff: 1600,
        delayTime: 0.46,
        feedback: 0.42,
        delayWet: 0.36,
        rainFreq: 950,
        rainGain: 0.26,
        crackle: 0.08,
      },
      'warm-drone': {
        cutoff: 920,
        delayTime: 0.62,
        feedback: 0.56,
        delayWet: 0.48,
        rainFreq: 680,
        rainGain: 0.035,
        crackle: 0.02,
      },
      'synthwave-84': {
        cutoff: 2400,
        delayTime: 0.32,
        feedback: 0.4,
        delayWet: 0.34,
        rainFreq: 1400,
        rainGain: 0.012,
        crackle: 0.0001,
      },
      'music-box': {
        cutoff: 4400,
        delayTime: 0.35,
        feedback: 0.46,
        delayWet: 0.42,
        rainFreq: 1600,
        rainGain: 0.015,
        crackle: 0.04,
      },
      'bossa-cafe': {
        cutoff: 2100,
        delayTime: 0.31,
        feedback: 0.28,
        delayWet: 0.22,
        rainFreq: 1200,
        rainGain: 0.02,
        crackle: 0.05,
      },
      'cyber-terminal': {
        cutoff: 2600,
        delayTime: 0.33,
        feedback: 0.48,
        delayWet: 0.42,
        rainFreq: 2400,
        rainGain: 0.03,
        crackle: 0.0001,
      },
      'zen-koto': {
        cutoff: 3200,
        delayTime: 0.43,
        feedback: 0.44,
        delayWet: 0.4,
        rainFreq: 1800,
        rainGain: 0.055,
        crackle: 0.0001,
      },
      'deep-space': {
        cutoff: 1750,
        delayTime: 0.58,
        feedback: 0.58,
        delayWet: 0.52,
        rainFreq: 520,
        rainGain: 0.05,
        crackle: 0.0001,
      },
    };

    const cfg = presets[p] ?? presets['lofi-study'];
    this.musicFilter.frequency.setTargetAtTime(cfg.cutoff, now, 0.22);
    this.musicDelayNode?.delayTime.setTargetAtTime(cfg.delayTime, now, 0.18);
    this.musicDelayFeedback?.gain.setTargetAtTime(cfg.feedback, now, 0.2);
    this.musicDelayReturn?.gain.setTargetAtTime(cfg.delayWet, now, 0.2);
    this.musicRainFilter?.frequency.setTargetAtTime(cfg.rainFreq, now, 0.25);
    this.musicRainGain?.gain.setTargetAtTime(cfg.rainGain, now, 0.25);
    this.musicCrackleGain?.gain.setTargetAtTime(cfg.crackle, now, 0.2);
  }

  /** Authentic vintage FM/shortwave radio dial tuning static & carrier sweep */
  public playRadioTune(): void {
    this.triggerHaptic('radioTune');
    if (!this.config.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(900, now);
      bp.frequency.exponentialRampToValueAtTime(2800, now + 0.08);
      bp.frequency.exponentialRampToValueAtTime(1200, now + 0.14);
      bp.Q.setValueAtTime(2.4, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      src.connect(bp).connect(g).connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.16);
    }

    // Brief analog heterodyne whistle lock-in
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1480, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.09);
    og.gain.setValueAtTime(0.0001, now);
    og.gain.linearRampToValueAtTime(0.035, now + 0.02);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    osc.connect(og).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  // ---- Modular Web Audio Instrument Voices for the 10 Stations ----

  private playSynthVoice(
    midi: number,
    opts: {
      wave?: OscillatorType;
      wave2?: OscillatorType;
      detune?: number;
      attack?: number;
      dur: number;
      gain: number;
      filterFreq?: number;
      filterPeak?: number;
      sendDelay?: number;
      startOffset?: number;
      direct?: boolean;
    }
  ): void {
    if (!this.ctx || !this.musicFilter || !this.musicDirectBus) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + (opts.startOffset ?? 0);
    const freq = midiToFreq(midi);
    const atk = opts.attack ?? 0.02;
    const dur = opts.dur;

    const osc = ctx.createOscillator();
    osc.type = opts.wave ?? 'triangle';
    osc.frequency.setValueAtTime(freq, t);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(opts.gain, t + atk);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    let outNode: AudioNode = env;
    if (opts.filterFreq) {
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.Q.setValueAtTime(1.2, t);
      flt.frequency.setValueAtTime(opts.filterPeak ?? opts.filterFreq * 2.2, t);
      flt.frequency.exponentialRampToValueAtTime(Math.max(120, opts.filterFreq), t + Math.min(dur, 0.45));
      osc.connect(flt).connect(env);
      outNode = env;
      if (opts.wave2) {
        const osc2 = ctx.createOscillator();
        osc2.type = opts.wave2;
        osc2.frequency.setValueAtTime(freq, t);
        osc2.detune.setValueAtTime(opts.detune ?? 6, t);
        const g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.55, t);
        osc2.connect(g2).connect(flt);
        osc2.start(t);
        osc2.stop(t + dur + 0.06);
      }
    } else {
      osc.connect(env);
      if (opts.wave2) {
        const osc2 = ctx.createOscillator();
        osc2.type = opts.wave2;
        osc2.frequency.setValueAtTime(freq, t);
        osc2.detune.setValueAtTime(opts.detune ?? 5, t);
        const g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.5, t);
        osc2.connect(g2).connect(env);
        osc2.start(t);
        osc2.stop(t + dur + 0.06);
      }
    }

    const dest = opts.direct ? this.musicDirectBus : this.musicFilter;
    outNode.connect(dest);

    if (opts.sendDelay && this.musicDelayNode) {
      const send = ctx.createGain();
      send.gain.setValueAtTime(opts.sendDelay, t);
      outNode.connect(send).connect(this.musicDelayNode);
    }

    osc.start(t);
    osc.stop(t + dur + 0.06);
  }

  /** Plucked bell / celesta / koto voice with metallic or woody overtone transient */
  private playPluckVoice(
    midi: number,
    opts: {
      dur: number;
      gain: number;
      overtoneRatio: number;
      overtoneGain: number;
      sendDelay?: number;
      startOffset?: number;
      wave?: OscillatorType;
    }
  ): void {
    if (!this.ctx || !this.musicDirectBus) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + (opts.startOffset ?? 0);
    const freq = midiToFreq(midi);

    const fund = ctx.createOscillator();
    fund.type = opts.wave ?? 'sine';
    fund.frequency.setValueAtTime(freq, t);

    const over = ctx.createOscillator();
    over.type = 'triangle';
    over.frequency.setValueAtTime(freq * opts.overtoneRatio, t);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(opts.gain, t + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);

    const overEnv = ctx.createGain();
    overEnv.gain.setValueAtTime(0.0001, t);
    overEnv.gain.linearRampToValueAtTime(opts.gain * opts.overtoneGain, t + 0.004);
    overEnv.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(opts.dur * 0.45, 0.35));

    fund.connect(env);
    over.connect(overEnv).connect(env);
    env.connect(this.musicDirectBus);

    if (opts.sendDelay && this.musicDelayNode) {
      const send = ctx.createGain();
      send.gain.setValueAtTime(opts.sendDelay, t);
      env.connect(send).connect(this.musicDelayNode);
    }

    fund.start(t);
    over.start(t);
    fund.stop(t + opts.dur + 0.05);
    over.stop(t + Math.min(opts.dur * 0.5, 0.4));
  }

  /** Synthesized drums & percussion (lo-fi boom-bap, 8-bit noise, 80s gated snare, bossa rim/shaker) */
  private playDrum(
    kind: 'kick' | 'snare' | 'hat' | 'rim' | 'shaker' | 'chip-hat' | 'chip-snare' | 'tick',
    gain: number,
    startOffset = 0
  ): void {
    if (!this.ctx || !this.musicDirectBus) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + startOffset;

    if (kind === 'kick') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(128, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(g).connect(this.musicDirectBus);
      osc.start(t);
      osc.stop(t + 0.24);
      return;
    }

    if (kind === 'rim' || kind === 'tick') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(kind === 'rim' ? 880 : 1950, t);
      osc.frequency.exponentialRampToValueAtTime(kind === 'rim' ? 320 : 900, t + 0.025);
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
      osc.connect(g).connect(this.musicDirectBus);
      osc.start(t);
      osc.stop(t + 0.04);
      return;
    }

    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = ctx.createBiquadFilter();
    const g = ctx.createGain();

    if (kind === 'snare') {
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(1650, t);
      flt.Q.setValueAtTime(0.9, t);
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      // Warm snare body tone
      const body = ctx.createOscillator();
      const bg = ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(195, t);
      body.frequency.exponentialRampToValueAtTime(125, t + 0.06);
      bg.gain.setValueAtTime(gain * 0.55, t);
      bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      body.connect(bg).connect(this.musicDirectBus);
      body.start(t);
      body.stop(t + 0.09);
    } else if (kind === 'chip-snare') {
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(2400, t);
      flt.Q.setValueAtTime(1.5, t);
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    } else if (kind === 'hat' || kind === 'chip-hat') {
      flt.type = 'highpass';
      flt.frequency.setValueAtTime(kind === 'chip-hat' ? 5200 : 6200, t);
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'chip-hat' ? 0.03 : 0.045));
    } else {
      // shaker
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(4800, t);
      flt.Q.setValueAtTime(1.8, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
    }

    src.connect(flt).connect(g).connect(this.musicDirectBus);
    src.start(t);
    src.stop(t + 0.16);
  }

  // ---- Per-Station Procedural Music Step Engine ----
  private runStationStep(station: MusicPreset, step: number, bar: number): void {
    // ------------------------------------------------------------------
    // 01 · 88.3 FM · MIDNIGHT LO-FI (Dusty swung Rhodes, sub bass & beat)
    // ------------------------------------------------------------------
    if (station === 'lofi-study') {
      const chords = [
        [53, 57, 60, 64, 67], // Fmaj9
        [52, 55, 59, 62, 67], // Em7(9)
        [50, 53, 57, 60, 64], // Dm9
        [48, 52, 55, 59, 62], // Cmaj9
      ];
      const chord = chords[bar % chords.length];
      const root = chord[0] - 12;
      const swing = step % 2 === 1 ? 0.024 : 0;

      // Warm Rhodes chord strum on beat 1 and gentle syncopated push on step 10
      if (step === 0) {
        chord.forEach((m, i) =>
          this.playSynthVoice(m, {
            wave: 'sine',
            wave2: 'triangle',
            detune: (i % 2 ? 1 : -1) * 5,
            attack: 0.025,
            dur: 2.3,
            gain: 0.11,
            sendDelay: 0.25,
            startOffset: i * 0.022,
          })
        );
      } else if (step === 10) {
        chord.slice(1, 4).forEach((m, i) =>
          this.playSynthVoice(m, {
            wave: 'sine',
            attack: 0.02,
            dur: 0.9,
            gain: 0.065,
            sendDelay: 0.22,
            startOffset: swing + i * 0.015,
          })
        );
      }

      // Warm muted sub bass
      if (step === 0 || step === 7 || step === 10) {
        const bassNote = step === 7 ? root + 7 : root;
        this.playSynthVoice(bassNote, {
          wave: 'sine',
          attack: 0.02,
          dur: 0.55,
          gain: 0.22,
          startOffset: swing,
        });
      }

      // Soft dusty boom-bap drums
      if (step === 0 || step === 9 || (bar % 2 === 1 && step === 14)) {
        this.playDrum('kick', 0.24, swing);
      }
      if (step === 4 || step === 12) {
        this.playDrum('snare', 0.13, swing);
      }
      if (step % 2 === 0) {
        this.playDrum('hat', step % 4 === 0 ? 0.055 : 0.032, swing);
      }

      // Sleepy upper pentatonic piano lick
      const lofiScale = [72, 74, 76, 79, 81, 84];
      if ((step === 6 || step === 14) && Math.random() < 0.72) {
        const note = lofiScale[(bar * 3 + step + Math.floor(Math.random() * 2)) % lofiScale.length];
        this.playPluckVoice(note, {
          dur: 1.15,
          gain: 0.09,
          overtoneRatio: 2.0,
          overtoneGain: 0.25,
          sendDelay: 0.35,
          startOffset: swing,
        });
      }
      return;
    }

    // ------------------------------------------------------------------
    // 02 · 89.9 CH · POCKET 8-BIT (Nostalgic Game Boy / NES Chiptune)
    // ------------------------------------------------------------------
    if (station === 'chiptune-8bit') {
      const prog = [
        { bass: 48, arp: [60, 64, 67, 71], mel: [76, 0, 79, 76, 72, 0, 74, 76] }, // Cmaj7
        { bass: 45, arp: [57, 60, 64, 67], mel: [72, 0, 76, 74, 72, 0, 69, 72] }, // Am7
        { bass: 41, arp: [53, 57, 60, 64], mel: [74, 0, 76, 79, 76, 0, 72, 69] }, // Fmaj7
        { bass: 43, arp: [55, 59, 62, 67], mel: [74, 0, 71, 74, 79, 0, 74, 71] }, // G6
      ];
      const p = prog[bar % prog.length];

      // Sparkling 8-bit square-wave chord arpeggio every 2 steps
      if (step % 2 === 0) {
        const arpNote = p.arp[(step / 2 + bar) % p.arp.length];
        this.playSynthVoice(arpNote, {
          wave: 'square',
          attack: 0.004,
          dur: 0.16,
          gain: 0.052,
          filterFreq: 3400,
          direct: true,
          sendDelay: 0.18,
        });
      }

      // Nostalgic square-wave lead melody
      if (step % 2 === 0) {
        const melIdx = (step / 2) % p.mel.length;
        const melNote = p.mel[melIdx];
        if (melNote > 0 && (bar % 2 === 0 || melIdx !== 6)) {
          const octShift = bar % 4 === 3 && melIdx === 4 ? 12 : 0;
          this.playSynthVoice(melNote + octShift, {
            wave: 'square',
            attack: 0.006,
            dur: 0.24,
            gain: 0.072,
            filterFreq: 3800,
            direct: true,
            sendDelay: 0.24,
          });
        }
      }

      // Warm NES triangle walking bass
      const bassPattern = [0, 0, 7, 12, 0, 7, 5, 7];
      if (step % 2 === 0) {
        const offset = bassPattern[(step / 2) % bassPattern.length];
        this.playSynthVoice(p.bass + offset, {
          wave: 'triangle',
          attack: 0.006,
          dur: 0.23,
          gain: 0.19,
          direct: true,
        });
      }

      // Crisp Game Boy noise percussion
      if (step === 0 || step === 8) this.playDrum('kick', 0.15);
      if (step === 4 || step === 12) this.playDrum('chip-snare', 0.085);
      if (step % 4 === 2) this.playDrum('chip-hat', 0.045);
      return;
    }

    // ------------------------------------------------------------------
    // 03 · 91.5 FM · RAINY BOOKSHOP (Intimate Felt Piano & Window Rain)
    // ------------------------------------------------------------------
    if (station === 'rain-vinyl') {
      const chords = [
        [50, 57, 60, 64, 65], // Dm9
        [46, 53, 57, 60, 62], // Bbmaj7
        [43, 50, 53, 57, 58], // Gm9
        [45, 52, 55, 57, 61], // A7
      ];
      const chord = chords[bar % chords.length];

      // Expressive felt-piano broken arpeggio across bar
      const arpSteps = [0, 2, 4, 7, 10, 12];
      const idx = arpSteps.indexOf(step);
      if (idx !== -1) {
        const note = chord[idx % chord.length] + (idx >= 4 ? 12 : 0);
        this.playPluckVoice(note, {
          dur: 2.4,
          gain: idx === 0 ? 0.15 : 0.105,
          overtoneRatio: 2.002,
          overtoneGain: 0.18,
          sendDelay: 0.42,
        });
      }

      // Lyrical upper felt-piano melody phrase
      const melody = [74, 72, 69, 65, 67, 69, 72, 77];
      if ((step === 6 || step === 14) && Math.random() < 0.78) {
        const mNote = melody[(bar * 2 + (step === 14 ? 1 : 0)) % melody.length];
        this.playPluckVoice(mNote, {
          dur: 2.6,
          gain: 0.1,
          overtoneRatio: 2.0,
          overtoneGain: 0.14,
          sendDelay: 0.48,
        });
      }
      return;
    }

    // ------------------------------------------------------------------
    // 04 · 93.1 SW · CATHEDRAL DRONE (Deep Evolving Analog Pad & Glass)
    // ------------------------------------------------------------------
    if (station === 'warm-drone') {
      const drones = [
        [36, 43, 50, 52, 59], // Cmaj9 open cathedral voicing
        [41, 48, 55, 57, 64], // Fmaj9
        [33, 40, 47, 48, 55], // Am9
        [38, 45, 52, 55, 62], // Dsus4/9
      ];
      const chord = drones[bar % drones.length];

      if (step === 0) {
        chord.forEach((m, i) =>
          this.playSynthVoice(m, {
            wave: i === 0 ? 'sine' : 'triangle',
            wave2: 'sawtooth',
            detune: (i % 2 ? 1 : -1) * (5 + i * 1.4),
            attack: 2.1,
            dur: 6.4,
            gain: i === 0 ? 0.16 : 0.082,
            filterFreq: 520,
            filterPeak: 1100,
            sendDelay: 0.48,
          })
        );
      }

      // Shimmering bowed-glass overtone swell mid-bar
      if (step === 4) {
        const glassNote = chord[chord.length - 1] + 12;
        this.playSynthVoice(glassNote, {
          wave: 'sine',
          wave2: 'triangle',
          detune: 4,
          attack: 1.5,
          dur: 4.2,
          gain: 0.065,
          sendDelay: 0.6,
        });
      }
      return;
    }

    // ------------------------------------------------------------------
    // 05 · 95.7 FM · NEON DRIVE '84 (Juno Analog Bass, Pads & 80s Lead)
    // ------------------------------------------------------------------
    if (station === 'synthwave-84') {
      const prog = [
        { bass: 45, pad: [57, 60, 64, 67], lead: [76, 0, 79, 0, 81, 0, 79, 76] }, // Am7
        { bass: 41, pad: [53, 57, 60, 64], lead: [72, 0, 76, 0, 79, 0, 76, 72] }, // Fmaj7
        { bass: 48, pad: [55, 60, 64, 67], lead: [79, 0, 81, 0, 84, 0, 79, 76] }, // C
        { bass: 43, pad: [55, 59, 62, 67], lead: [74, 0, 76, 0, 79, 0, 74, 71] }, // G
      ];
      const p = prog[bar % prog.length];

      // Rolling 8th-note Juno analog saw bass
      if (step % 2 === 0) {
        const oct = step % 4 === 2 ? 12 : 0;
        this.playSynthVoice(p.bass + oct, {
          wave: 'sawtooth',
          attack: 0.008,
          dur: 0.24,
          gain: 0.145,
          filterFreq: 420,
          filterPeak: 1450,
          sendDelay: 0.16,
        });
      }

      // Warm chorus Juno pad on beat 1
      if (step === 0) {
        p.pad.forEach((m, i) =>
          this.playSynthVoice(m, {
            wave: 'sawtooth',
            wave2: 'triangle',
            detune: (i % 2 ? 1 : -1) * 9,
            attack: 0.35,
            dur: 2.5,
            gain: 0.055,
            filterFreq: 1050,
            filterPeak: 1800,
            sendDelay: 0.35,
          })
        );
      }

      // Nostalgic 80s synth lead on alternating bars
      if (bar % 2 === 1 && step % 2 === 0) {
        const lNote = p.lead[(step / 2) % p.lead.length];
        if (lNote > 0) {
          this.playSynthVoice(lNote, {
            wave: 'square',
            wave2: 'sawtooth',
            detune: 6,
            attack: 0.02,
            dur: 0.42,
            gain: 0.055,
            filterFreq: 1900,
            sendDelay: 0.45,
          });
        }
      }

      // Mellow 80s pulse drums
      if (step % 4 === 0) this.playDrum('kick', 0.2);
      if (step === 4 || step === 12) this.playDrum('snare', 0.14);
      if (step % 2 === 1) this.playDrum('hat', 0.038);
      return;
    }

    // ------------------------------------------------------------------
    // 06 · 97.3 FM · CLOCKWORK BELLS (3/4 Antique Music Box & Celesta)
    // ------------------------------------------------------------------
    if (station === 'music-box') {
      // 12 steps per 3/4 waltz measure
      const prog = [
        [67, 71, 74, 79, 83, 74], // G major
        [64, 67, 71, 76, 79, 71], // Em
        [60, 64, 67, 72, 76, 67], // C major
        [62, 66, 69, 74, 78, 69], // D major
      ];
      const chord = prog[bar % prog.length];

      // Delicate music-box waltz pattern (steps 0, 2, 4, 6, 8, 10)
      if (step % 2 === 0) {
        const note = chord[(step / 2) % chord.length];
        this.playPluckVoice(note, {
          dur: 1.65,
          gain: step === 0 ? 0.13 : 0.095,
          overtoneRatio: 2.756, // authentic metallic music-box tine harmonic
          overtoneGain: 0.32,
          sendDelay: 0.46,
        });
      }

      // Soft lullaby counter-note on beat 2 & 3
      if ((step === 4 || step === 8) && Math.random() < 0.65) {
        this.playPluckVoice(chord[3] + 12, {
          dur: 1.8,
          gain: 0.06,
          overtoneRatio: 2.756,
          overtoneGain: 0.25,
          sendDelay: 0.55,
        });
      }

      // Soft low music-box bass bell + subtle clockwork escapement tick
      if (step === 0) {
        this.playSynthVoice(chord[0] - 12, {
          wave: 'sine',
          attack: 0.04,
          dur: 2.4,
          gain: 0.1,
          sendDelay: 0.25,
        });
      }
      if (step % 4 === 0) {
        this.playDrum('tick', 0.025);
      }
      return;
    }

    // ------------------------------------------------------------------
    // 07 · 99.1 FM · CAFÉ BOSSA (Bossa Clave, Upright Bass & Warm Rhodes)
    // ------------------------------------------------------------------
    if (station === 'bossa-cafe') {
      const prog = [
        { bass: 48, fifth: 55, chord: [60, 64, 67, 71], mel: 76 }, // Cmaj7
        { bass: 45, fifth: 52, chord: [57, 61, 64, 67], mel: 73 }, // A7
        { bass: 50, fifth: 57, chord: [62, 65, 69, 72], mel: 77 }, // Dm7
        { bass: 43, fifth: 50, chord: [59, 62, 64, 69], mel: 74 }, // G13
      ];
      const p = prog[bar % prog.length];

      // Classic bossa nova syncopated comping rhythm (steps 0, 3, 6, 10, 14)
      if (step === 0 || step === 3 || step === 6 || step === 10) {
        p.chord.forEach((m, i) =>
          this.playSynthVoice(m, {
            wave: 'sine',
            wave2: 'triangle',
            detune: 3,
            attack: 0.015,
            dur: step === 6 ? 0.65 : 0.42,
            gain: 0.075,
            sendDelay: 0.22,
            startOffset: i * 0.01,
          })
        );
      }

      // Warm plucked upright bass (1 - & - 3 - &)
      if (step === 0 || step === 6 || step === 8 || step === 14) {
        const bNote = step === 8 || step === 14 ? p.fifth : p.bass;
        this.playSynthVoice(bNote, {
          wave: 'triangle',
          attack: 0.01,
          dur: 0.48,
          gain: 0.21,
          filterFreq: 380,
        });
      }

      // Classic bossa clave rim-click + breezy shaker
      if (step === 0 || step === 3 || step === 6 || step === 10 || step === 12) {
        this.playDrum('rim', 0.085);
      }
      if (step % 2 === 0) {
        this.playDrum('shaker', step % 4 === 0 ? 0.048 : 0.03);
      }
      if (step === 0 || step === 6 || step === 8 || step === 14) {
        this.playDrum('kick', 0.14);
      }

      // Mellow breathy flute-like phrase
      if (bar % 2 === 1 && (step === 4 || step === 10)) {
        this.playSynthVoice(p.mel + (step === 10 ? 2 : 0), {
          wave: 'sine',
          attack: 0.08,
          dur: 0.72,
          gain: 0.085,
          sendDelay: 0.35,
        });
      }
      return;
    }

    // ------------------------------------------------------------------
    // 08 · 101.4 SW · TERMINAL PULSE (80s Sci-Fi Modular Arp & CS-80 Swells)
    // ------------------------------------------------------------------
    if (station === 'cyber-terminal') {
      const prog = [
        { root: 36, arp: [48, 55, 58, 60, 63, 60, 58, 55], pad: [60, 63, 67, 70] }, // Cm7
        { root: 32, arp: [44, 51, 55, 56, 60, 56, 55, 51], pad: [56, 60, 63, 67] }, // Abmaj7
        { root: 41, arp: [53, 56, 60, 63, 65, 63, 60, 56], pad: [53, 60, 63, 67] }, // Fm9
        { root: 43, arp: [55, 60, 62, 65, 67, 65, 62, 60], pad: [55, 62, 65, 67] }, // Gsus4
      ];
      const p = prog[bar % prog.length];

      // Hypnotic 16th-note modular analog arpeggiator with moving filter cutoff
      const arpNote = p.arp[step % p.arp.length];
      const filterSweep = 600 + Math.sin((bar * 16 + step) * 0.18) * 420 + 500;
      this.playSynthVoice(arpNote, {
        wave: 'sawtooth',
        attack: 0.006,
        dur: 0.22,
        gain: 0.095,
        filterFreq: filterSweep,
        filterPeak: filterSweep * 2.4,
        sendDelay: 0.36,
      });

      // Massive warm CS-80 brassy pad swell on bar start
      if (step === 0) {
        p.pad.forEach((m, i) =>
          this.playSynthVoice(m, {
            wave: 'sawtooth',
            wave2: 'triangle',
            detune: (i % 2 ? 1 : -1) * 10,
            attack: 0.9,
            dur: 2.9,
            gain: 0.055,
            filterFreq: 850,
            filterPeak: 1650,
            sendDelay: 0.45,
          })
        );
        // Deep sub pulse
        this.playSynthVoice(p.root, {
          wave: 'sine',
          attack: 0.04,
          dur: 1.6,
          gain: 0.22,
        });
      }

      // Echoing CRT data sonar ping
      if (step === 12 && bar % 2 === 1) {
        this.playPluckVoice(p.pad[3] + 12, {
          dur: 1.4,
          gain: 0.07,
          overtoneRatio: 3.0,
          overtoneGain: 0.18,
          sendDelay: 0.62,
        });
      }
      return;
    }

    // ------------------------------------------------------------------
    // 09 · 104.2 FM · KYOTO GARDEN (Hirajoshi Plucked Koto & Temple Bowl)
    // ------------------------------------------------------------------
    if (station === 'zen-koto') {
      // D Hirajoshi Japanese pentatonic scale: D, E, F, A, Bb
      const hirajoshi = [50, 52, 53, 57, 58, 62, 64, 65, 69, 70, 74, 76, 77];

      // Deep resonant bronze temple singing bowl every 2 bars
      if (step === 0 && bar % 2 === 0) {
        const bowlRoot = bar % 4 === 0 ? 50 : 57;
        this.playPluckVoice(bowlRoot, {
          dur: 5.8,
          gain: 0.13,
          overtoneRatio: 2.71,
          overtoneGain: 0.22,
          sendDelay: 0.45,
        });
      }

      // Spacious organic koto plucked motifs
      const activeSteps = [0, 3, 5, 8, 11, 14];
      if (activeSteps.includes(step) && (step === 0 || Math.random() < 0.72)) {
        const idx = (bar * 3 + step + Math.floor(Math.random() * 3)) % hirajoshi.length;
        const note = hirajoshi[idx];
        this.playPluckVoice(note, {
          wave: 'triangle',
          dur: 1.5,
          gain: 0.125,
          overtoneRatio: 3.01,
          overtoneGain: 0.34,
          sendDelay: 0.42,
        });

        // Graceful koto grace-note flourish occasionally
        if (Math.random() < 0.28 && idx + 1 < hirajoshi.length) {
          this.playPluckVoice(hirajoshi[idx + 1], {
            wave: 'triangle',
            dur: 1.1,
            gain: 0.075,
            overtoneRatio: 3.01,
            overtoneGain: 0.28,
            sendDelay: 0.45,
            startOffset: 0.085,
          });
        }
      }
      return;
    }

    // ------------------------------------------------------------------
    // 10 · 107.9 SW · DEEP ORBIT (Cosmic Shimmer Pads & Pulsar Echoes)
    // ------------------------------------------------------------------
    if (station === 'deep-space') {
      const chords = [
        [51, 58, 62, 65, 70], // Ebmaj9
        [48, 55, 58, 62, 67], // Cm9
        [44, 51, 55, 58, 63], // Abmaj9
        [46, 53, 58, 62, 65], // Bb6/9
      ];
      const chord = chords[bar % chords.length];

      if (step === 0) {
        chord.forEach((m, i) =>
          this.playSynthVoice(m, {
            wave: 'sine',
            wave2: 'triangle',
            detune: (i % 2 ? 1 : -1) * 7,
            attack: 1.35,
            dur: 4.6,
            gain: i === 0 ? 0.13 : 0.07,
            sendDelay: 0.55,
          })
        );
      }

      // Floating high crystalline pulsar bell echoes
      if (step === 4 || step === 10 || step === 14) {
        if (Math.random() < 0.76) {
          const note = chord[(step + bar) % chord.length] + 12;
          this.playPluckVoice(note, {
            dur: 2.2,
            gain: 0.085,
            overtoneRatio: 2.0,
            overtoneGain: 0.22,
            sendDelay: 0.65,
          });
        }
      }
    }
  }

  private startMusicLoop(resetCounters = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.ensureMusicGraph();
    this.updateMusicTexture();
    this.updateAmbientGains();

    if (this.musicTimer !== null) return;
    if (resetCounters) {
      this.stepIndex = 0;
      this.barIndex = 0;
    }

    const stationInfo = getMusicStation(this.config.musicPreset);

    const tick = () => {
      if (!this.ctx || !this.musicFilter || !this.config.musicEnabled) return;
      if (this.isTabHidden || this.config.isSleeping) return;

      const currentStation = this.config.musicPreset;
      this.runStationStep(currentStation, this.stepIndex, this.barIndex);

      this.stepIndex++;
      if (this.stepIndex >= stationInfo.stepsPerBar) {
        this.stepIndex = 0;
        this.barIndex++;
      }
    };

    tick();
    this.musicTimer = window.setInterval(tick, stationInfo.stepMs);

    // Subtle vinyl/tape dust crackle scheduler (gain controlled per station)
    this.crackleTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicCrackleGain || !this.config.musicEnabled) return;
      if (this.isTabHidden || this.config.isSleeping) return;
      if (Math.random() > 0.45) return;

      const now = this.ctx.currentTime + Math.random() * 0.22;
      const osc = this.ctx.createOscillator();
      const hp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1800 + Math.random() * 3400, now);
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2200, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.024 + Math.random() * 0.032, now + 0.001);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.007);
      osc.connect(hp).connect(g).connect(this.musicCrackleGain);
      osc.start(now);
      osc.stop(now + 0.01);
    }, 320);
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
  // 4. TACTILE HARDWARE FOLEY & PER-SWITCH HAPTIC SIGNATURES
  // =========================================================================

  /** Weighted mechanical detent tick on the horizontal knurled roller */
  public playRollerTick(velocity = 1): void {
    this.triggerHaptic('rollerTick');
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
  }

  /** Fast-scrub mechanical whirring when flicking rapidly */
  public playRollerWhir(speed: number): void {
    this.triggerHaptic('rollerWhir');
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

  /** Subtle pre-travel compression feel on PREV / NEXT paddle pointerdown */
  public playPaddleDown(): void {
    this.triggerHaptic('paddleDown');
  }

  /** Damped mechanical switch clack on PREV / NEXT paddles */
  public playPaddle(direction: 'prev' | 'next'): void {
    this.triggerHaptic(direction === 'next' ? 'paddleNext' : 'paddlePrev');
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
  }

  /** Tactile directional step click for 4-way D-Pad arrows */
  public playDpadStep(): void {
    this.triggerHaptic('dpad');
    if (!this.config.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.022);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.03);

    if (this.noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2150, now);
      bp.Q.setValueAtTime(3.0, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.095, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.013);
      n.connect(bp).connect(ng).connect(ctx.destination);
      n.start(now);
      n.stop(now + 0.018);
    }
  }

  /** Pre-travel press feel for the giant burnt-orange primary OK button */
  public playOkDown(): void {
    this.triggerHaptic('okDown');
  }

  /** Deep, reassuring mechanical thump + crisp contact snap for the burnt-orange OK / CONFIRM button */
  public playPrimaryOk(): void {
    this.triggerHaptic('okConfirm');
    if (!this.config.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const thud = ctx.createOscillator();
    const thudG = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(260, now);
    thud.frequency.exponentialRampToValueAtTime(76, now + 0.042);
    thudG.gain.setValueAtTime(0.22, now);
    thudG.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);
    thud.connect(thudG).connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.054);

    const click = ctx.createOscillator();
    const clickG = ctx.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(1120, now);
    click.frequency.exponentialRampToValueAtTime(360, now + 0.02);
    clickG.gain.setValueAtTime(0.14, now);
    clickG.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);
    click.connect(clickG).connect(ctx.destination);
    click.start(now);
    click.stop(now + 0.03);

    if (this.noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2300, now);
      bp.Q.setValueAtTime(3.0, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.14, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);
      n.connect(bp).connect(ng).connect(ctx.destination);
      n.start(now);
      n.stop(now + 0.022);
    }
  }

  /** Soft rubber-dome chicklet key tap */
  public playKeyTap(variant: 'char' | 'space' | 'action' = 'char'): void {
    this.triggerHaptic(
      variant === 'space' ? 'keySpace' : variant === 'action' ? 'keyAction' : 'keyChar'
    );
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
  }

  /** Pre-travel press feel on backlit amber MARK button pointerdown */
  public playMarkDown(): void {
    this.triggerHaptic('markDown');
  }

  /** Crisp metallic latch snick on the backlit amber MARK button */
  public playMarkSnick(bookmarked: boolean): void {
    this.triggerHaptic(bookmarked ? 'markOn' : 'markOff');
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
  }

  /** Solid recessed hardware toggle click for odometer / mode buttons */
  public playModeClick(): void {
    this.triggerHaptic('modeClick');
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
  }

  /** Pre-travel feel on PWR button pointerdown */
  public playPowerDown(): void {
    this.triggerHaptic('powerDown');
  }

  /** Tactile plunger travel thock on pointerdown for the separate LIB (brown) and SYS (gray) push switches */
  public playPushButtonDown(variant: 'lib' | 'sys'): void {
    this.triggerHaptic('pushDown');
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
  }

  /** Realistic latching pushbutton click-snick when LIB or SYS locks IN or pops OUT */
  public playPushButtonLatch(variant: 'lib' | 'sys', engaged: boolean): void {
    this.triggerHaptic(engaged ? 'pushLatchIn' : 'pushLatchOut');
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
  }

  /** Subtle electrostatic flutter during e-ink screen refresh */
  public playEInkRefresh(): void {
    this.triggerHaptic('einkRefresh');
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

  /** Warm 2-note mechanical confirmation chime when a book or EPUB finishes saving */
  public playDownloadComplete(): void {
    this.triggerHaptic('downloadComplete');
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
  }
}

export const audioEngine = new FolioAudioEngine();
