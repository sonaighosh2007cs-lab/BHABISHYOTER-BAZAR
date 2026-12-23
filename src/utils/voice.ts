import { PlayerGender, PlayerId } from '../types/game';
import { marketAudio } from './audio';

export type NpcVoiceKey =
  | 'npc_man'
  | 'npc_elder_man'
  | 'npc_woman'
  | 'npc_elder_woman'
  | 'npc_young_woman'
  | 'npc_child';

export type VoiceKey =
  | 'player_male'
  | 'player_female'
  | 'ratanda'
  | 'mitali'
  | 'bablu'
  | 'gopal'
  | NpcVoiceKey;

interface FallbackParams {
  pitch: number;
  rate: number;
  gender: 'male' | 'female' | 'child';
  age: 'child' | 'young' | 'adult' | 'elder';
}

const FALLBACK_PROFILES: Record<VoiceKey, FallbackParams> = {
  player_male: { pitch: 0.96, rate: 1.0, gender: 'male', age: 'young' },
  player_female: { pitch: 1.16, rate: 1.02, gender: 'female', age: 'young' },
  ratanda: { pitch: 0.68, rate: 0.78, gender: 'male', age: 'elder' }, // older wise slower
  mitali: { pitch: 1.24, rate: 1.1, gender: 'female', age: 'young' }, // lively young woman
  bablu: { pitch: 1.56, rate: 1.18, gender: 'child', age: 'child' }, // boy child
  gopal: { pitch: 0.84, rate: 1.04, gender: 'male', age: 'adult' }, // hearty trader
  npc_man: { pitch: 0.92, rate: 1.04, gender: 'male', age: 'adult' },
  npc_elder_man: { pitch: 0.66, rate: 0.8, gender: 'male', age: 'elder' },
  npc_woman: { pitch: 1.12, rate: 0.98, gender: 'female', age: 'adult' },
  npc_elder_woman: { pitch: 0.98, rate: 0.82, gender: 'female', age: 'elder' },
  npc_young_woman: { pitch: 1.28, rate: 1.08, gender: 'female', age: 'young' },
  npc_child: { pitch: 1.6, rate: 1.18, gender: 'child', age: 'child' },
};

const MALE_VOICE_HINTS = /male|bashkar|pradeep|ravi|arjun|hemant|madhur|man|boy/i;
const FEMALE_VOICE_HINTS = /female|tanishaa|nabanita|lekha|kalpana|swara|woman|girl/i;

export function getVoiceKey(playerId: PlayerId, gender: PlayerGender): VoiceKey {
  if (playerId === 'player') {
    return gender === 'girl' ? 'player_female' : 'player_male';
  }
  return playerId;
}

/**
 * Removes emoji glyphs and extra whitespace so spoken Bengali matches the bubble cleanly.
 */
export function cleanSpokenText(raw: string): string {
  return raw
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

interface QueuedSpeech {
  voiceKey: VoiceKey;
  text: string;
  volumeScale: number;
}

class CharacterVoiceEngine {
  private muted = false;
  private volume = 0.72;
  private queue: QueuedSpeech[] = [];
  private speaking = false;
  private runToken = 0;
  private lastSpokenKey = '';
  private lastSpokenAt = 0;

  // Client-side cache of fetched WAV buffers keyed by `${voiceKey}::${text}`
  private wavCache = new Map<string, ArrayBuffer>();
  private inFlight = new Map<string, Promise<ArrayBuffer | null>>();

  // If server reports Gemini TTS unavailable (503/429), temporarily skip network calls
  private serverUnavailableUntil = 0;
  private activeAbort: AbortController | null = null;
  private voicesLoaded = false;

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        // Trigger voice list load early on Chrome/Android/Safari
        window.speechSynthesis.getVoices();
        window.speechSynthesis.addEventListener?.('voiceschanged', () => {
          this.voicesLoaded = true;
        });
      } catch {
        // ignore
      }
    }
  }

  public configure(opts: { muted: boolean; volume: number }): void {
    const wasMuted = this.muted;
    this.muted = opts.muted;
    this.volume = Math.max(0, Math.min(1, opts.volume));
    if (this.muted && !wasMuted) {
      this.stopAll();
    }
  }

  public stopAll(): void {
    this.runToken += 1;
    this.queue = [];
    this.speaking = false;
    if (this.activeAbort) {
      try {
        this.activeAbort.abort();
      } catch {
        // ignore
      }
      this.activeAbort = null;
    }
    marketAudio.stopVoice();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    marketAudio.setDucking(false);
  }

  public speak(
    playerId: PlayerId,
    rawText: string,
    gender: PlayerGender,
    opts?: { interrupt?: boolean; allowRepeat?: boolean }
  ): void {
    if (this.muted || this.volume <= 0.01) return;
    const text = cleanSpokenText(rawText);
    if (!text) return;

    const voiceKey = getVoiceKey(playerId, gender);
    const dedupKey = `${voiceKey}::${text}`;
    const now = Date.now();
    if (!opts?.allowRepeat && dedupKey === this.lastSpokenKey && now - this.lastSpokenAt < 10_000) {
      return;
    }
    this.lastSpokenKey = dedupKey;
    this.lastSpokenAt = now;

    if (opts?.interrupt) {
      this.stopAll();
      this.queue.push({ voiceKey, text, volumeScale: 1 });
    } else {
      const last = this.queue[this.queue.length - 1];
      if (last && last.voiceKey === voiceKey && last.text === text) {
        return;
      }
      if (this.queue.length >= 2) {
        this.queue.shift();
      }
      this.queue.push({ voiceKey, text, volumeScale: 1 });
    }

    if (!this.speaking) {
      void this.drainQueue();
    }
  }

  /**
   * Event-only background NPC voice (e.g. minor road accident reaction).
   * Plays softly without interrupting active main dialogue.
   */
  public speakNpc(voiceKey: NpcVoiceKey, rawText: string): void {
    if (this.muted || this.volume <= 0.01) return;
    const text = cleanSpokenText(rawText);
    if (!text) return;
    // Never pile onto or interrupt main character dialogue
    if (this.speaking && this.queue.some((q) => q.volumeScale >= 0.99)) return;
    const dedupKey = `${voiceKey}::${text}`;
    const now = Date.now();
    if (dedupKey === this.lastSpokenKey && now - this.lastSpokenAt < 6_000) return;
    this.lastSpokenKey = dedupKey;
    this.lastSpokenAt = now;

    if (this.queue.length >= 2) return;
    this.queue.push({ voiceKey, text, volumeScale: 0.62 });
    if (!this.speaking) {
      void this.drainQueue();
    }
  }

  private async drainQueue(): Promise<void> {
    if (this.speaking) return;
    this.speaking = true;
    const myToken = this.runToken;

    try {
      while (this.queue.length > 0 && myToken === this.runToken && !this.muted) {
        const next = this.queue.shift()!;
        marketAudio.setDucking(true);

        const playedGemini = await this.tryPlayGemini(next.voiceKey, next.text, myToken);
        if (myToken !== this.runToken || this.muted) break;

        if (!playedGemini) {
          await this.playFallbackSpeech(next.voiceKey, next.text, myToken, next.volumeScale);
        }

        // Tiny natural pause between back-to-back lines
        if (this.queue.length > 0 && myToken === this.runToken && !this.muted) {
          await new Promise((r) => window.setTimeout(r, 140));
        }
      }
    } finally {
      if (myToken === this.runToken) {
        this.speaking = false;
        marketAudio.setDucking(false);
      }
    }
  }

  private async fetchGeminiWav(voiceKey: VoiceKey, text: string): Promise<ArrayBuffer | null> {
    const cacheKey = `${voiceKey}::${text}`;
    const cached = this.wavCache.get(cacheKey);
    if (cached) return cached;

    if (Date.now() < this.serverUnavailableUntil) {
      return null;
    }

    const existing = this.inFlight.get(cacheKey);
    if (existing) return existing;

    const promise = (async (): Promise<ArrayBuffer | null> => {
      const controller = new AbortController();
      this.activeAbort = controller;
      const timeoutId = window.setTimeout(() => controller.abort(), 6500);
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ voiceKey, text }),
          signal: controller.signal,
        });
        const contentType = res.headers.get('content-type') ?? '';
        if (contentType.includes('application/json')) {
          let retryMs = 60_000;
          try {
            const data = (await res.json()) as { retryAfterMs?: number };
            if (typeof data?.retryAfterMs === 'number' && data.retryAfterMs > 0) {
              retryMs = Math.min(data.retryAfterMs, 24 * 60 * 60 * 1000);
            }
          } catch {
            // ignore JSON parse failure
          }
          this.serverUnavailableUntil = Date.now() + retryMs;
          return null;
        }
        if (res.status === 503) {
          this.serverUnavailableUntil = Date.now() + 120_000;
          return null;
        }
        if (res.status === 429) {
          let retryMs = 60 * 60 * 1000;
          try {
            const data = (await res.json()) as { retryAfterMs?: number };
            if (typeof data?.retryAfterMs === 'number' && data.retryAfterMs > 0) {
              retryMs = Math.min(data.retryAfterMs, 24 * 60 * 60 * 1000);
            }
          } catch {
            // ignore JSON parse failure
          }
          this.serverUnavailableUntil = Date.now() + retryMs;
          return null;
        }
        if (!res.ok) {
          return null;
        }
        const buf = await res.arrayBuffer();
        if (buf.byteLength <= 44) return null;
        if (this.wavCache.size > 160) {
          const oldest = this.wavCache.keys().next().value;
          if (oldest) this.wavCache.delete(oldest);
        }
        this.wavCache.set(cacheKey, buf);
        return buf;
      } catch {
        return null;
      } finally {
        window.clearTimeout(timeoutId);
        if (this.activeAbort === controller) {
          this.activeAbort = null;
        }
        this.inFlight.delete(cacheKey);
      }
    })();

    this.inFlight.set(cacheKey, promise);
    return promise;
  }

  private async tryPlayGemini(
    voiceKey: VoiceKey,
    text: string,
    token: number
  ): Promise<boolean> {
    if (typeof fetch === 'undefined') return false;
    const wav = await this.fetchGeminiWav(voiceKey, text);
    if (!wav || token !== this.runToken || this.muted || this.volume <= 0.01) {
      return token !== this.runToken || this.muted;
    }
    return marketAudio.playVoiceBuffer(wav);
  }

  private pickBengaliVoice(profile: FallbackParams): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;

    const bnVoices = voices.filter(
      (v) => v.lang?.toLowerCase().startsWith('bn') || /bengali|bangla/i.test(v.name)
    );
    const pool = bnVoices.length > 0 ? bnVoices : voices.filter((v) => v.lang?.toLowerCase().startsWith('hi') || v.lang?.toLowerCase().startsWith('en-in'));

    if (pool.length === 0) return bnVoices[0] ?? null;

    if (profile.gender === 'female' || profile.gender === 'child') {
      const fMatch = pool.find((v) => FEMALE_VOICE_HINTS.test(v.name));
      if (fMatch) return fMatch;
    } else {
      const mMatch = pool.find((v) => MALE_VOICE_HINTS.test(v.name));
      if (mMatch) return mMatch;
    }
    return pool[0] ?? null;
  }

  private playFallbackSpeech(
    voiceKey: VoiceKey,
    text: string,
    token: number,
    volumeScale = 1
  ): Promise<void> {
    return new Promise<void>((resolve) => {
      if (
        typeof window === 'undefined' ||
        !('speechSynthesis' in window) ||
        token !== this.runToken ||
        this.muted ||
        this.volume <= 0.01
      ) {
        resolve();
        return;
      }

      const profile = FALLBACK_PROFILES[voiceKey];
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(safetyTimer);
        resolve();
      };

      // Safety timeout so a stalled browser speech engine never blocks the queue
      const safetyTimer = window.setTimeout(done, 7000);

      try {
        // Ensure voicesLoaded flag stays updated without delaying playback
        void this.voicesLoaded;
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'bn-BD';
        const chosen = this.pickBengaliVoice(profile);
        if (chosen) {
          utter.voice = chosen;
          if (chosen.lang) utter.lang = chosen.lang;
        }
        utter.pitch = profile.pitch;
        utter.rate = profile.rate;
        utter.volume = Math.max(0.12, Math.min(1, this.volume * volumeScale));
        utter.onend = done;
        utter.onerror = done;

        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utter);
      } catch {
        done();
      }
    });
  }
}

export const voiceEngine = new CharacterVoiceEngine();
