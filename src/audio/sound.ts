import {
  DEFAULT_AUDIO_SETTINGS,
  type AudioSettings,
  type SoundEngine,
} from '../types';

type AudioContextConstructor = typeof AudioContext;

interface WebkitWindow extends Window {
  AudioContext?: AudioContextConstructor;
  webkitAudioContext?: AudioContextConstructor;
}

/**
 * Gentle C-major pentatonic music-box melody (Hz) for the storybook background loop.
 * Uses soft pauses (0) so the melody feels airy, calm, and never repetitive or loud.
 */
const MUSIC_BOX_MELODY: readonly number[] = [
  523.25, // C5
  659.25, // E5
  783.99, // G5
  1046.5, // C6
  880.0, // A5
  783.99, // G5
  659.25, // E5
  0,
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0, // A5
  783.99, // G5
  659.25, // E5
  523.25, // C5
  0,
];

const MUSIC_STEP_MS = 520;

export class WebSoundEngine implements SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private settings: AudioSettings;
  private readonly onSettingsChange?: (settings: AudioSettings) => void;

  private musicTimerId: number | null = null;
  private musicWantsPlay = false;
  private musicStepIndex = 0;
  private unlockListenersBound = false;
  private visibilityListenerBound = false;

  constructor(
    initialSettings: AudioSettings = { ...DEFAULT_AUDIO_SETTINGS },
    onSettingsChange?: (settings: AudioSettings) => void,
  ) {
    this.settings = { ...initialSettings };
    this.onSettingsChange = onSettingsChange;
    this.bindAutoUnlock();
    this.bindVisibilityHandler();
  }

  private getAudioContextConstructor(): AudioContextConstructor | null {
    if (typeof window === 'undefined') return null;
    const win = window as WebkitWindow;
    return win.AudioContext ?? win.webkitAudioContext ?? null;
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = this.getAudioContextConstructor();
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.max(1, Math.floor(ctx.sampleRate * 0.2));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      channel[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private bindAutoUnlock(): void {
    if (this.unlockListenersBound || typeof window === 'undefined') return;
    this.unlockListenersBound = true;

    const handleGesture = () => {
      this.unlock();
      if (this.ctx && this.ctx.state === 'running') {
        window.removeEventListener('pointerdown', handleGesture, true);
        window.removeEventListener('touchstart', handleGesture, true);
      }
    };

    window.addEventListener('pointerdown', handleGesture, true);
    window.addEventListener('touchstart', handleGesture, true);
  }

  private bindVisibilityHandler(): void {
    if (this.visibilityListenerBound || typeof document === 'undefined') return;
    this.visibilityListenerBound = true;

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.clearMusicTimer();
      } else if (this.musicWantsPlay && this.settings.musicEnabled) {
        this.scheduleMusicLoop();
      }
    });
  }

  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      // Play a silent 1-sample buffer to unlock iOS Safari Web Audio output.
      const silent = ctx.createBuffer(1, 1, ctx.sampleRate);
      const source = ctx.createBufferSource();
      source.buffer = silent;
      source.connect(ctx.destination);
      source.start(0);
    } catch {
      // Safe no-op on restricted browsers.
    }

    if (this.musicWantsPlay && this.settings.musicEnabled) {
      this.scheduleMusicLoop();
    }
  }

  private readyContextForSfx(): AudioContext | null {
    if (!this.settings.sfxEnabled) return null;
    const ctx = this.ensureContext();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  }

  private playTone(
    ctx: AudioContext,
    opts: {
      type: OscillatorType;
      freqStart: number;
      freqEnd?: number;
      startOffset?: number;
      duration: number;
      volume: number;
    },
  ): void {
    const startTime = ctx.currentTime + (opts.startOffset ?? 0);
    const endTime = startTime + opts.duration;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.freqStart, startTime);
    if (opts.freqEnd !== undefined && opts.freqEnd !== opts.freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.freqEnd),
        endTime,
      );
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(opts.volume, startTime + Math.min(0.015, opts.duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(endTime + 0.02);
  }

  playTap(): void {
    const ctx = this.readyContextForSfx();
    if (!ctx) return;

    this.playTone(ctx, {
      type: 'sine',
      freqStart: 580,
      freqEnd: 460,
      duration: 0.08,
      volume: 0.14,
    });
    this.playTone(ctx, {
      type: 'triangle',
      freqStart: 870,
      freqEnd: 740,
      duration: 0.05,
      volume: 0.06,
    });
  }

  playSparkle(): void {
    const ctx = this.readyContextForSfx();
    if (!ctx) return;

    const notes = [1046.5, 1318.5, 1567.98, 1975.53, 2093.0];
    notes.forEach((freq, idx) => {
      this.playTone(ctx, {
        type: 'sine',
        freqStart: freq,
        startOffset: idx * 0.045,
        duration: 0.22,
        volume: 0.09,
      });
      this.playTone(ctx, {
        type: 'triangle',
        freqStart: freq * 1.5,
        startOffset: idx * 0.045,
        duration: 0.14,
        volume: 0.035,
      });
    });
  }

  playCrunch(): void {
    const ctx = this.readyContextForSfx();
    if (!ctx) return;

    // Two playful crisp bites ("crunch-munch!")
    const bites = [0, 0.085];
    for (const offset of bites) {
      const startTime = ctx.currentTime + offset;
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1600 + offset * 2500, startTime);
      filter.Q.setValueAtTime(2.2, startTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(0.22, startTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.07);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      noise.start(startTime);
      noise.stop(startTime + 0.08);

      // Little cheerful pop underneath the crunch
      this.playTone(ctx, {
        type: 'triangle',
        freqStart: 420 + offset * 900,
        freqEnd: 260,
        startOffset: offset,
        duration: 0.06,
        volume: 0.1,
      });
    }
  }

  playJump(): void {
    const ctx = this.readyContextForSfx();
    if (!ctx) return;

    this.playTone(ctx, {
      type: 'sine',
      freqStart: 310,
      freqEnd: 720,
      duration: 0.18,
      volume: 0.16,
    });
    this.playTone(ctx, {
      type: 'triangle',
      freqStart: 465,
      freqEnd: 1020,
      duration: 0.14,
      volume: 0.06,
    });
  }

  playBoing(): void {
    const ctx = this.readyContextForSfx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(460, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.32);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(22, now);
    lfoGain.gain.setValueAtTime(32, now);
    lfoGain.gain.exponentialRampToValueAtTime(4, now + 0.32);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    osc.connect(gain);
    gain.connect(ctx.destination);

    lfo.start(now);
    osc.start(now);
    lfo.stop(now + 0.36);
    osc.stop(now + 0.36);
  }

  playStar(): void {
    const ctx = this.readyContextForSfx();
    if (!ctx) return;

    const chime = [880, 1318.51, 1760];
    chime.forEach((freq, idx) => {
      this.playTone(ctx, {
        type: 'sine',
        freqStart: freq,
        startOffset: idx * 0.055,
        duration: 0.28,
        volume: 0.12,
      });
      this.playTone(ctx, {
        type: 'triangle',
        freqStart: freq * 2,
        startOffset: idx * 0.055,
        duration: 0.15,
        volume: 0.04,
      });
    });
  }

  playFanfare(): void {
    const ctx = this.readyContextForSfx();
    if (!ctx) return;

    const sequence: Array<{ freq: number; at: number; dur: number; vol: number }> = [
      { freq: 523.25, at: 0.0, dur: 0.18, vol: 0.14 }, // C5
      { freq: 659.25, at: 0.12, dur: 0.18, vol: 0.14 }, // E5
      { freq: 783.99, at: 0.24, dur: 0.18, vol: 0.15 }, // G5
      { freq: 1046.5, at: 0.36, dur: 0.32, vol: 0.17 }, // C6
      { freq: 783.99, at: 0.54, dur: 0.16, vol: 0.12 }, // G5
      { freq: 1046.5, at: 0.68, dur: 0.55, vol: 0.18 }, // C6
      { freq: 1318.51, at: 0.7, dur: 0.52, vol: 0.11 }, // E6 harmony
      { freq: 1567.98, at: 0.72, dur: 0.5, vol: 0.09 }, // G6 sparkle
    ];

    for (const note of sequence) {
      this.playTone(ctx, {
        type: 'triangle',
        freqStart: note.freq,
        startOffset: note.at,
        duration: note.dur,
        volume: note.vol,
      });
      this.playTone(ctx, {
        type: 'sine',
        freqStart: note.freq * 2,
        startOffset: note.at,
        duration: note.dur * 0.65,
        volume: note.vol * 0.3,
      });
    }
  }

  playGiggle(): void {
    const ctx = this.readyContextForSfx();
    if (!ctx) return;

    const chirps = [
      { start: 680, end: 940, at: 0.0 },
      { start: 780, end: 1120, at: 0.09 },
      { start: 860, end: 1240, at: 0.18 },
    ];

    for (const chirp of chirps) {
      this.playTone(ctx, {
        type: 'sine',
        freqStart: chirp.start,
        freqEnd: chirp.end,
        startOffset: chirp.at,
        duration: 0.085,
        volume: 0.12,
      });
    }
  }

  speak(text: string): void {
    if (!this.settings.voiceEnabled) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      typeof SpeechSynthesisUtterance === 'undefined'
    ) {
      return;
    }

    try {
      const synth = window.speechSynthesis;
      synth.cancel();

      const utterance = new SpeechSynthesisUtterance(trimmed);
      utterance.lang = 'en-US';
      utterance.rate = 0.96;
      utterance.pitch = 1.18;
      utterance.volume = 0.95;

      const voices = synth.getVoices();
      const friendlyVoice =
        voices.find(
          (v) =>
            v.lang.toLowerCase().startsWith('en') &&
            /samantha|karen|victoria|google us english|aria|ava|zira/i.test(v.name),
        ) ?? voices.find((v) => v.lang.toLowerCase().startsWith('en'));

      if (friendlyVoice) {
        utterance.voice = friendlyVoice;
      }

      synth.speak(utterance);
    } catch {
      // Safe fallback when SpeechSynthesis is unavailable or blocked.
    }
  }

  getSettings(): AudioSettings {
    return { ...this.settings };
  }

  updateSettings(partial: Partial<AudioSettings>): void {
    const prev = this.settings;
    this.settings = {
      sfxEnabled: partial.sfxEnabled ?? prev.sfxEnabled,
      musicEnabled: partial.musicEnabled ?? prev.musicEnabled,
      voiceEnabled: partial.voiceEnabled ?? prev.voiceEnabled,
    };

    if (!this.settings.voiceEnabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancellation errors.
      }
    }

    if (!this.settings.musicEnabled) {
      this.clearMusicTimer();
    } else if (this.musicWantsPlay) {
      this.scheduleMusicLoop();
    }

    this.onSettingsChange?.({ ...this.settings });
  }

  startMusic(): void {
    this.musicWantsPlay = true;
    if (!this.settings.musicEnabled) return;
    this.scheduleMusicLoop();
  }

  stopMusic(): void {
    this.musicWantsPlay = false;
    this.clearMusicTimer();
  }

  private clearMusicTimer(): void {
    if (this.musicTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimerId);
    }
    this.musicTimerId = null;
  }

  private scheduleMusicLoop(): void {
    if (typeof window === 'undefined') return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (this.musicTimerId !== null) return;

    this.musicTimerId = window.setInterval(() => {
      this.playNextMusicBoxNote();
    }, MUSIC_STEP_MS);
  }

  private playNextMusicBoxNote(): void {
    if (!this.settings.musicEnabled || !this.musicWantsPlay) {
      this.clearMusicTimer();
      return;
    }

    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') {
      // Wait quietly until user gesture unlocks Web Audio.
      return;
    }

    const freq = MUSIC_BOX_MELODY[this.musicStepIndex % MUSIC_BOX_MELODY.length];
    this.musicStepIndex = (this.musicStepIndex + 1) % MUSIC_BOX_MELODY.length;

    if (freq <= 0) return;

    this.playTone(ctx, {
      type: 'sine',
      freqStart: freq,
      duration: 0.48,
      volume: 0.032,
    });
    this.playTone(ctx, {
      type: 'sine',
      freqStart: freq * 2,
      duration: 0.24,
      volume: 0.012,
    });
  }
}

export function createSoundEngine(
  initialSettings?: AudioSettings,
  onSettingsChange?: (settings: AudioSettings) => void,
): SoundEngine {
  return new WebSoundEngine(initialSettings, onSettingsChange);
}
