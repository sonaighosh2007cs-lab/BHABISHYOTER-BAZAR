// Procedural Web Audio API synthesizer for Future Market (ভবিষ্যৎ বাজার)
// Generates warm Bengali pentatonic background music, rain ambience, and crisp game SFX.

class MarketAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private activeVoiceSource: AudioBufferSourceNode | null = null;
  private rainNode: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private windNode: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;
  private rainLevel = 0;
  private windLevel = 0;
  private musicTimer: number | null = null;
  private musicStep = 0;

  private musicMuted = false;
  private sfxMuted = false;
  private ducked = false;
  private volume = 0.7;
  private unlocked = false;

  // Warm Raag Bhupali / Desh-inspired pentatonic frequencies (C4, D4, E4, G4, A4, C5, D5, E5)
  private readonly melodyNotes = [
    261.63, 293.66, 329.63, 392.0, 440.0, 392.0, 329.63, 293.66,
    261.63, 329.63, 392.0, 523.25, 440.0, 392.0, 329.63, 293.66,
  ];
  private readonly bassNotes = [130.81, 130.81, 146.83, 196.0];

  public unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.voiceGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.voiceGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.applyVolumes();
      this.unlocked = true;
      this.startMusicLoop();
    } catch {
      // Ignore Web Audio errors on restricted devices
    }
  }

  public configure(opts: { musicMuted: boolean; sfxMuted: boolean; volume: number }): void {
    this.musicMuted = opts.musicMuted;
    this.sfxMuted = opts.sfxMuted;
    this.volume = Math.max(0, Math.min(1, opts.volume));
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const duckMusic = this.ducked ? 0.25 : 1;
    const duckSfx = this.ducked ? 0.35 : 1;
    const duckRain = this.ducked ? 0.3 : 1;
    this.masterGain.gain.setTargetAtTime(this.volume, now, 0.05);
    this.musicGain.gain.setTargetAtTime(this.musicMuted ? 0 : 0.16 * duckMusic, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(this.sfxMuted ? 0 : 0.45 * duckSfx, now, 0.05);
    if (this.voiceGain) {
      this.voiceGain.gain.setTargetAtTime(this.sfxMuted ? 0 : 1.0, now, 0.04);
    }
    if (this.rainGain) {
      const targetRain = this.musicMuted ? 0 : 0.095 * this.rainLevel * duckRain;
      this.rainGain.gain.setTargetAtTime(targetRain, now, 0.18);
    }
    if (this.windGain) {
      const targetWind = this.musicMuted ? 0 : 0.075 * this.windLevel * duckRain;
      this.windGain.gain.setTargetAtTime(targetWind, now, 0.22);
    }
  }

  public setDucking(ducked: boolean): void {
    if (this.ducked === ducked) return;
    this.ducked = ducked;
    this.applyVolumes();
  }

  public stopVoice(): void {
    if (this.activeVoiceSource) {
      try {
        this.activeVoiceSource.onended = null;
        this.activeVoiceSource.stop();
        this.activeVoiceSource.disconnect();
      } catch {
        // ignore
      }
      this.activeVoiceSource = null;
    }
  }

  public async playVoiceBuffer(wavArrayBuffer: ArrayBuffer): Promise<boolean> {
    this.unlock();
    if (!this.ctx || !this.voiceGain || this.sfxMuted || this.volume <= 0.01) {
      return false;
    }
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        return false;
      }
    }
    try {
      // Slice/clone because decodeAudioData detaches the passed buffer
      const decoded = await this.ctx.decodeAudioData(wavArrayBuffer.slice(0));
      if (this.sfxMuted || this.volume <= 0.01) return false;
      this.stopVoice();
      return await new Promise<boolean>((resolve) => {
        if (!this.ctx || !this.voiceGain) {
          resolve(false);
          return;
        }
        const source = this.ctx.createBufferSource();
        source.buffer = decoded;
        source.connect(this.voiceGain);
        this.activeVoiceSource = source;
        source.onended = () => {
          if (this.activeVoiceSource === source) {
            this.activeVoiceSource = null;
          }
          try {
            source.disconnect();
          } catch {
            // ignore
          }
          resolve(true);
        };
        source.start(0);
      });
    } catch {
      return false;
    }
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return;
    const tick = () => {
      if (!this.ctx || !this.musicGain || this.ctx.state !== 'running') return;
      if (this.musicMuted || this.volume <= 0.01) return;

      const now = this.ctx.currentTime;
      const idx = this.musicStep % this.melodyNotes.length;
      const freq = this.melodyNotes[idx];

      // Plucked dotara-like note
      if (this.musicStep % 2 === 0 || idx % 4 === 3) {
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        env.gain.setValueAtTime(0.001, now);
        env.gain.exponentialRampToValueAtTime(0.18, now + 0.025);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
        osc.connect(env);
        env.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.65);
      }

      // Soft warm tanpura-like bass pulse every 4 steps
      if (this.musicStep % 4 === 0) {
        const bass = this.ctx.createOscillator();
        const bEnv = this.ctx.createGain();
        const bFreq = this.bassNotes[Math.floor(this.musicStep / 4) % this.bassNotes.length];
        bass.type = 'sine';
        bass.frequency.setValueAtTime(bFreq, now);
        bEnv.gain.setValueAtTime(0.001, now);
        bEnv.gain.exponentialRampToValueAtTime(0.15, now + 0.14);
        bEnv.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
        bass.connect(bEnv);
        bEnv.connect(this.musicGain);
        bass.start(now);
        bass.stop(now + 1.5);
      }

      this.musicStep += 1;
    };

    this.musicTimer = window.setInterval(tick, 440);
  }

  public setRain(active: boolean): void {
    this.setWeatherAmbience({ rainLevel: active ? 0.85 : 0, windLevel: active ? 0.4 : 0 });
  }

  public setWeatherAmbience(opts: { rainLevel: number; windLevel: number }): void {
    this.rainLevel = Math.max(0, Math.min(1, opts.rainLevel));
    this.windLevel = Math.max(0, Math.min(1, opts.windLevel));
    if (!this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const duck = this.ducked ? 0.3 : 1;

    // Rain loop
    if (this.rainLevel > 0.02) {
      if (!this.rainNode) {
        const sampleRate = this.ctx.sampleRate;
        const buffer = this.ctx.createBuffer(1, sampleRate * 2, sampleRate);
        const data = buffer.getChannelData(0);
        let last = 0;
        for (let i = 0; i < data.length; i++) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.07 * white) / 1.07;
          data[i] = last * 2.1;
        }
        const source = this.ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1150;
        filter.Q.value = 0.55;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        source.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        source.start();
        this.rainNode = source;
        this.rainGain = gain;
      }
      this.rainGain?.gain.setTargetAtTime(
        this.musicMuted ? 0 : 0.095 * this.rainLevel * duck,
        now,
        0.55
      );
    } else if (this.rainNode && this.rainGain) {
      const node = this.rainNode;
      const g = this.rainGain;
      this.rainNode = null;
      this.rainGain = null;
      try {
        g.gain.setTargetAtTime(0.0001, now, 0.3);
        window.setTimeout(() => {
          try {
            node.stop();
            node.disconnect();
          } catch {
            // ignore
          }
        }, 700);
      } catch {
        // ignore
      }
    }

    // Wind loop (soft low-passed air)
    if (this.windLevel > 0.12) {
      if (!this.windNode) {
        const sampleRate = this.ctx.sampleRate;
        const buffer = this.ctx.createBuffer(1, sampleRate * 3, sampleRate);
        const data = buffer.getChannelData(0);
        let b0 = 0;
        for (let i = 0; i < data.length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = b0 * 0.985 + white * 0.015;
          data[i] = b0 * 4.2;
        }
        const source = this.ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 340;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        source.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        source.start();
        this.windNode = source;
        this.windGain = gain;
      }
      this.windGain?.gain.setTargetAtTime(
        this.musicMuted ? 0 : 0.075 * this.windLevel * duck,
        now,
        0.7
      );
    } else if (this.windNode && this.windGain) {
      const node = this.windNode;
      const g = this.windGain;
      this.windNode = null;
      this.windGain = null;
      try {
        g.gain.setTargetAtTime(0.0001, now, 0.35);
        window.setTimeout(() => {
          try {
            node.stop();
            node.disconnect();
          } catch {
            // ignore
          }
        }, 800);
      } catch {
        // ignore
      }
    }
  }

  public playThunder(intensity = 0.8): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const dur = 1.6 + intensity * 1.1;
      const sampleRate = this.ctx.sampleRate;
      const buffer = this.ctx.createBuffer(1, Math.floor(sampleRate * dur), sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.045 * w) / 1.045;
        data[i] = last * 3.8;
      }
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(190, now);
      filter.frequency.exponentialRampToValueAtTime(65, now + dur);

      const gain = this.ctx.createGain();
      const peak = Math.min(0.45, 0.24 + intensity * 0.18);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.09);
      gain.gain.exponentialRampToValueAtTime(peak * 0.45, now + 0.45);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      source.start(now);
      source.stop(now + dur + 0.05);
    } catch {
      // ignore
    }
  }

  public playPowerTransition(state: 'off' | 'on'): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted || this.ctx.state !== 'running') return;
    if (state === 'off') {
      this.playTone(150, 0.34, 'sawtooth', 0.08, 0, 52);
    } else {
      this.playTone(90, 0.24, 'triangle', 0.07, 0, 180);
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    peak = 0.28,
    delay = 0,
    slideTo?: number
  ): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    env.gain.setValueAtTime(0.001, now);
    env.gain.exponentialRampToValueAtTime(peak, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playClick(): void {
    this.unlock();
    this.playTone(540, 0.065, 'triangle', 0.2, 0, 680);
  }

  public playSelect(): void {
    this.unlock();
    this.playTone(460, 0.08, 'sine', 0.24, 0, 620);
  }

  public playClaim(): void {
    this.unlock();
    this.playTone(392, 0.09, 'triangle', 0.22, 0);
    this.playTone(523.25, 0.14, 'triangle', 0.2, 0.06);
  }

  public playTick(urgent = false): void {
    this.playTone(urgent ? 920 : 660, 0.045, 'square', urgent ? 0.12 : 0.06, 0);
  }

  public playRumour(): void {
    this.playTone(310, 0.14, 'sine', 0.18, 0, 390);
    this.playTone(465, 0.18, 'sine', 0.14, 0.09, 415);
  }

  public playEvent(kind: 'normal' | 'loadshedding' | 'pujo' | 'roadblock'): void {
    if (kind === 'loadshedding') {
      this.playTone(320, 0.45, 'sawtooth', 0.16, 0, 95);
    } else if (kind === 'pujo') {
      // Festive dhak-like beat + bright bell
      this.playTone(135, 0.14, 'triangle', 0.35, 0, 80);
      this.playTone(135, 0.14, 'triangle', 0.32, 0.18, 80);
      this.playTone(659.25, 0.35, 'sine', 0.22, 0.12);
      this.playTone(783.99, 0.42, 'sine', 0.22, 0.26);
    } else if (kind === 'roadblock') {
      this.playTone(220, 0.18, 'square', 0.15, 0);
      this.playTone(185, 0.28, 'square', 0.14, 0.16);
    } else {
      this.playTone(523.25, 0.16, 'sine', 0.16, 0);
      this.playTone(659.25, 0.2, 'sine', 0.16, 0.08);
    }
  }

  public playPower(): void {
    this.unlock();
    this.playTone(440, 0.12, 'triangle', 0.25, 0);
    this.playTone(554.37, 0.14, 'triangle', 0.25, 0.07);
    this.playTone(659.25, 0.22, 'sine', 0.26, 0.14);
  }

  public playSteal(): void {
    try {
      this.unlock();
      this.playTone(300, 0.12, 'sawtooth', 0.14, 0, 460);
      this.playTone(620, 0.1, 'triangle', 0.16, 0.1, 290);
      this.playCoin(2);
    } catch {
      // ignore audio failures so gameplay/transactions continue
    }
  }

  /**
   * Mischievous synthesized "হিহিহি" (hi-hi-hi) laugh SFX for the Thief.
   * Pure Web Audio sound effect — no spoken voice dialogue.
   */
  public playThiefLaugh(): void {
    try {
      this.unlock();
      if (!this.ctx || !this.sfxGain || this.sfxMuted || this.volume <= 0.01) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      const bursts = [
        { t: 0.0, f1: 620, f2: 790, dur: 0.085, gain: 0.2 },
        { t: 0.105, f1: 670, f2: 850, dur: 0.085, gain: 0.22 },
        { t: 0.21, f1: 650, f2: 820, dur: 0.085, gain: 0.21 },
        { t: 0.315, f1: 700, f2: 880, dur: 0.09, gain: 0.2 },
        { t: 0.425, f1: 600, f2: 520, dur: 0.12, gain: 0.16 },
      ];
      bursts.forEach((b) => {
        if (!this.ctx || !this.sfxGain) return;
        const start = this.ctx.currentTime + b.t;
        const osc = this.ctx.createOscillator();
        const overtone = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const env = this.ctx.createGain();

        osc.type = 'triangle';
        overtone.type = 'sine';
        osc.frequency.setValueAtTime(b.f1, start);
        osc.frequency.exponentialRampToValueAtTime(b.f2, start + b.dur * 0.55);
        osc.frequency.exponentialRampToValueAtTime(b.f1 * 0.94, start + b.dur);
        overtone.frequency.setValueAtTime(b.f1 * 2, start);
        overtone.frequency.exponentialRampToValueAtTime(b.f2 * 1.9, start + b.dur * 0.55);

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1280, start);
        filter.Q.setValueAtTime(1.4, start);

        env.gain.setValueAtTime(0.001, start);
        env.gain.exponentialRampToValueAtTime(b.gain, start + 0.018);
        env.gain.exponentialRampToValueAtTime(0.001, start + b.dur);

        const overGain = this.ctx.createGain();
        overGain.gain.setValueAtTime(0.35, start);

        osc.connect(filter);
        overtone.connect(overGain);
        overGain.connect(filter);
        filter.connect(env);
        env.connect(this.sfxGain);

        osc.start(start);
        overtone.start(start);
        osc.stop(start + b.dur + 0.02);
        overtone.stop(start + b.dur + 0.02);
      });
    } catch {
      // ignore audio failures so gameplay/transactions continue
    }
  }

  public playBlock(): void {
    this.playTone(260, 0.1, 'square', 0.2, 0);
    this.playTone(195, 0.22, 'triangle', 0.28, 0.07, 140);
  }

  public playCoin(intensity = 1): void {
    const count = Math.max(1, Math.min(5, Math.round(intensity)));
    for (let i = 0; i < count; i++) {
      this.playTone(987.77 + i * 110, 0.14, 'sine', 0.2, i * 0.065, 1318.5 + i * 120);
    }
  }

  public playReveal(): void {
    this.playTone(392, 0.11, 'triangle', 0.22, 0);
    this.playTone(493.88, 0.12, 'triangle', 0.22, 0.08);
    this.playTone(587.33, 0.16, 'sine', 0.24, 0.16);
  }

  public playSad(): void {
    this.playTone(349.23, 0.18, 'triangle', 0.2, 0, 311.13);
    this.playTone(293.66, 0.28, 'triangle', 0.18, 0.15, 220);
  }

  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, 0.32 + i * 0.08, 'triangle', 0.26, i * 0.12);
    });
    this.playCoin(4);
  }

  public playRecharge(): void {
    this.playTone(523.25, 0.12, 'sine', 0.22, 0);
    this.playTone(659.25, 0.12, 'sine', 0.22, 0.08);
    this.playTone(1046.5, 0.28, 'sine', 0.24, 0.16);
  }

  public playBicycleBell(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted || this.ctx.state !== 'running') return;
    // Soft classic double-ring bicycle bell ("tring-tring!")
    this.playTone(2180, 0.22, 'sine', 0.085, 0);
    this.playTone(2860, 0.16, 'sine', 0.04, 0);
    this.playTone(2180, 0.28, 'sine', 0.085, 0.16);
    this.playTone(2860, 0.2, 'sine', 0.04, 0.16);
  }

  public playEmoji(): void {
    this.unlock();
    this.playTone(580, 0.09, 'sine', 0.18, 0, 790);
  }

  public playGentleBump(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted || this.ctx.state !== 'running') return;
    // Soft brake chirp + comical cartoon bump + tiny double honk
    this.playTone(920, 0.09, 'sawtooth', 0.045, 0, 520);
    this.playTone(165, 0.16, 'triangle', 0.25, 0.05, 84);
    this.playTone(520, 0.09, 'sine', 0.11, 0.16, 470);
    this.playTone(600, 0.12, 'sine', 0.1, 0.28, 535);
  }
}

export const marketAudio = new MarketAudioEngine();
