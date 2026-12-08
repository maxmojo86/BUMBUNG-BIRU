import { SimSoundCue } from '../sim/types';
import {
  DEFAULT_MUSIC_VOLUME,
  loadAudioSettings,
  MusicController,
  PersistedAudioSettings,
} from './musicController';
import { MusicDirective, MusicLoopId } from './musicRouting';

// Unified Web Audio clinic ambience, crisp PA/tactical SFX, and calibrated MP3 music controller
export class ClinicSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private fanGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private music: MusicController;
  private muted: boolean;
  private initialized = false;
  private rainIntensity = 0;
  private ambientActive = false;

  constructor(initialSettings?: PersistedAudioSettings) {
    const settings = initialSettings ?? loadAudioSettings();
    this.muted = settings.muted;
    this.music = new MusicController({ initialSettings: settings });
  }

  public getMusicController(): MusicController {
    return this.music;
  }

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.music.unlock(this.ctx);
      return;
    }
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.85;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Dedicated SFX & PA bus boosted clearly above the background music bus
      const sfxBus = ctx.createGain();
      sfxBus.gain.value = 1.45;
      sfxBus.connect(master);
      this.sfxGain = sfxBus;

      // 1. Subtle ceiling fan ambient whoosh (filtered pink-ish noise + gentle LFO)
      const noiseBuf = this.createNoiseBuffer(ctx, 2.0);
      const fanSrc = ctx.createBufferSource();
      fanSrc.buffer = noiseBuf;
      fanSrc.loop = true;

      const fanFilter = ctx.createBiquadFilter();
      fanFilter.type = 'lowpass';
      fanFilter.frequency.value = 170;

      const fanGain = ctx.createGain();
      fanGain.gain.value = this.ambientActive ? 0.022 : 0;
      this.fanGain = fanGain;

      const fanLfo = ctx.createOscillator();
      fanLfo.frequency.value = 2.4;
      const fanLfoDepth = ctx.createGain();
      fanLfoDepth.gain.value = 0.007;
      fanLfo.connect(fanLfoDepth);
      fanLfoDepth.connect(fanGain.gain);

      fanSrc.connect(fanFilter);
      fanFilter.connect(fanGain);
      fanGain.connect(master);
      fanSrc.start();
      fanLfo.start();

      // 2. Rain on cobalt-blue corrugated metal roof (bandpass noise, gain controlled by rainIntensity)
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noiseBuf;
      rainSrc.loop = true;

      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1450;
      rainFilter.Q.value = 0.65;

      const rainGain = ctx.createGain();
      rainGain.gain.value = 0;
      this.rainGain = rainGain;

      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(master);
      rainSrc.start();

      this.initialized = true;
      this.setRainIntensity(this.rainIntensity);
      this.setAmbientActive(this.ambientActive);
      this.music.unlock(ctx);
    } catch {
      // AudioContext may be blocked until user gesture
    }
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.18) * 0.5;
    }
    return buffer;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, this.ctx.currentTime, 0.05);
    }
    this.music.setMuted(muted, this.ctx);
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getMusicVolume(): number {
    return this.music.getMusicVolume();
  }

  public setMusicVolume(volume: number): void {
    this.music.setMusicVolume(volume);
  }

  public applyMusicDirective(directive: MusicDirective): void {
    this.music.applyDirective(directive);
  }

  public getActiveMusicLoop(): MusicLoopId | null {
    return this.music.getActiveLoopId();
  }

  public setRainIntensity(intensity: number): void {
    this.rainIntensity = Math.max(0, Math.min(1, intensity));
    if (this.rainGain && this.ctx) {
      this.rainGain.gain.setTargetAtTime(this.rainIntensity * 0.14, this.ctx.currentTime, 0.35);
    }
  }

  public setAmbientActive(active: boolean): void {
    this.ambientActive = active;
    if (this.fanGain && this.ctx) {
      this.fanGain.gain.setTargetAtTime(active ? 0.02 : 0.0, this.ctx.currentTime, 0.2);
    }
  }

  public playCue(kind: SimSoundCue['kind']): void {
    if (this.muted || !this.ctx || !this.sfxGain) return;
    if (this.ctx.state === 'suspended') return;
    const now = this.ctx.currentTime;
    const dest = this.sfxGain;

    switch (kind) {
      case 'pa_chime': {
        // Duck music slightly so Malaysian clinic PA chime always reads cleanly above the mix
        this.music.duckForSfx(0.85, 0.68);
        // Classic 3-tone Malaysian clinic PA chime (C5 -> E5 -> G5)
        const notes = [523.25, 659.25, 783.99];
        notes.forEach((freq, idx) => {
          const osc = this.ctx!.createOscillator();
          const gain = this.ctx!.createGain();
          osc.type = 'triangle';
          osc.frequency.value = freq;
          const t = now + idx * 0.14;
          gain.gain.setValueAtTime(0.001, t);
          gain.gain.linearRampToValueAtTime(0.14, t + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
          osc.connect(gain);
          gain.connect(dest);
          osc.start(t);
          osc.stop(t + 0.48);
        });
        break;
      }

      case 'build': {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(88, now + 0.09);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + 0.14);
        break;
      }

      case 'error': {
        [0, 0.1].forEach((offset) => {
          const osc = this.ctx!.createOscillator();
          const gain = this.ctx!.createGain();
          osc.type = 'sawtooth';
          osc.frequency.value = 155;
          gain.gain.setValueAtTime(0.07, now + offset);
          gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.07);
          osc.connect(gain);
          gain.connect(dest);
          osc.start(now + offset);
          osc.stop(now + offset + 0.08);
        });
        break;
      }

      case 'patient_arrive': {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(210, now + 0.06);
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + 0.08);
        break;
      }

      case 'mop_done': {
        const notes = [440, 587.33];
        notes.forEach((freq, idx) => {
          const osc = this.ctx!.createOscillator();
          const gain = this.ctx!.createGain();
          osc.type = 'sine';
          osc.frequency.value = freq;
          const t = now + idx * 0.09;
          gain.gain.setValueAtTime(0.1, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
          osc.connect(gain);
          gain.connect(dest);
          osc.start(t);
          osc.stop(t + 0.24);
        });
        break;
      }

      case 'rain_start': {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(920, now);
        osc.frequency.exponentialRampToValueAtTime(480, now + 0.14);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + 0.18);
        break;
      }

      case 'shift_end': {
        this.music.duckForSfx(1.1, 0.65);
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, idx) => {
          const osc = this.ctx!.createOscillator();
          const gain = this.ctx!.createGain();
          osc.type = 'triangle';
          osc.frequency.value = freq;
          const t = now + idx * 0.15;
          gain.gain.setValueAtTime(0.13, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
          osc.connect(gain);
          gain.connect(dest);
          osc.start(t);
          osc.stop(t + 0.58);
        });
        break;
      }

      case 'bius_deploy': {
        // Subtle tactile confirmation blip that complements the Classic -> BIUS! MP3 transition cue
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(740, now + 0.12);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + 0.16);
        break;
      }

      case 'bius_action': {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(860, now + 0.09);
        gain.gain.setValueAtTime(0.13, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + 0.13);
        break;
      }

      case 'bius_hit': {
        this.music.duckForSfx(0.4, 0.78);
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(170, now);
        osc.frequency.exponentialRampToValueAtTime(55, now + 0.18);
        gain.gain.setValueAtTime(0.17, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + 0.24);
        break;
      }

      case 'bius_victory': {
        this.music.duckForSfx(0.95, 0.68);
        const notes = [440, 554.37, 659.25, 880];
        notes.forEach((freq, idx) => {
          const osc = this.ctx!.createOscillator();
          const gain = this.ctx!.createGain();
          osc.type = 'triangle';
          osc.frequency.value = freq;
          const t = now + idx * 0.11;
          gain.gain.setValueAtTime(0.13, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.44);
          osc.connect(gain);
          gain.connect(dest);
          osc.start(t);
          osc.stop(t + 0.46);
        });
        break;
      }
    }
  }

  public dispose(): void {
    this.music.dispose();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.initialized = false;
    }
  }
}

export { DEFAULT_MUSIC_VOLUME, loadAudioSettings };
