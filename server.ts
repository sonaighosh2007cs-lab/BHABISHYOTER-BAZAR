import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Persistent disk cache for generated TTS WAV clips so fixed lines are generated only once.
const CACHE_DIR = path.resolve(__dirname, '.cache', 'tts');
try {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
} catch {
  // Ignore if filesystem is read-only; in-memory cache still works.
}

const RATE_LIMIT_FILE = path.join(CACHE_DIR, 'rate_limit.json');
const memoryCache = new Map<string, Buffer>();
const inFlight = new Map<string, Promise<Buffer>>();
let rateLimitedUntil = 0;

function loadRateLimitState(): number {
  try {
    if (fs.existsSync(RATE_LIMIT_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(RATE_LIMIT_FILE, 'utf8')) as { until?: number };
      if (typeof parsed?.until === 'number' && parsed.until > Date.now()) {
        return parsed.until;
      }
    }
  } catch {
    // ignore malformed/unreadable state file
  }
  return 0;
}

function saveRateLimitState(until: number): void {
  rateLimitedUntil = until;
  try {
    fs.writeFileSync(RATE_LIMIT_FILE, JSON.stringify({ until }), 'utf8');
  } catch {
    // ignore if filesystem is read-only
  }
}

rateLimitedUntil = loadRateLimitState();

function extractErrorMessage(err: unknown): string {
  const parts: string[] = [];
  let cur: unknown = err;
  let depth = 0;
  while (cur && typeof cur === 'object' && depth < 4) {
    const e = cur as { message?: unknown; cause?: unknown };
    if (typeof e.message === 'string' && e.message) {
      parts.push(e.message);
    }
    cur = e.cause;
    depth += 1;
  }
  return parts.join(' | ') || 'TTS_ERROR';
}

function parseRetryDelayMs(message: string): number {
  const match = message.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/i);
  if (match && (match[1] || match[2] || match[3])) {
    const h = Number(match[1] || 0);
    const m = Number(match[2] || 0);
    const s = Number(match[3] || 0);
    const ms = ((h * 60 + m) * 60 + s) * 1000;
    if (ms > 0) {
      return Math.min(Math.max(ms, 60_000), 24 * 60 * 60 * 1000);
    }
  }
  return 60 * 60 * 1000; // default 1 hour backoff
}

function isRateLimitError(err: unknown): boolean {
  let cur: unknown = err;
  let depth = 0;
  while (cur && typeof cur === 'object' && depth < 4) {
    const e = cur as { status?: number; name?: string; message?: string; cause?: unknown };
    if (e.status === 429 || e.name === 'RateLimitError') return true;
    if (typeof e.message === 'string' && /429|rate limit|quota/i.test(e.message)) return true;
    cur = e.cause;
    depth += 1;
  }
  return false;
}

// Dedicated v1beta client for Gemini TTS (required for gemini-3.8-flash-lite-tts).
const rawKey = process.env.GEMINI_API_KEY?.trim() ?? '';
const hasGeminiKey = Boolean(rawKey && rawKey !== 'MY_GEMINI_API_KEY');
const audioAi = hasGeminiKey
  ? new GoogleGenAI({
      apiKey: rawKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

type VoiceKey =
  | 'player_male'
  | 'player_female'
  | 'ratanda'
  | 'mitali'
  | 'bablu'
  | 'gopal'
  | 'npc_man'
  | 'npc_elder_man'
  | 'npc_woman'
  | 'npc_elder_woman'
  | 'npc_young_woman'
  | 'npc_child';

interface VoiceProfile {
  voice: string;
  style: string;
}

const VOICE_PROFILES: Record<VoiceKey, VoiceProfile> = {
  player_male: {
    voice: 'Fenrir',
    style:
      'Natural young Bengali adult male shopkeeper, warm, clear, friendly, conversational pace in Bengali (bn-BD).',
  },
  player_female: {
    voice: 'Zephyr',
    style:
      'Natural young Bengali woman shopkeeper, warm, bright, articulate, friendly conversational pace in Bengali (bn-BD).',
  },
  ratanda: {
    voice: 'Charon',
    style:
      'Elderly, wise Bengali uncle shopkeeper (around 65 years old) with a deeper, calm, slightly gravelly, measured slower pace in Bengali (bn-BD).',
  },
  mitali: {
    voice: 'Kore',
    style:
      'Lively, expressive, confident Bengali young woman shopkeeper with bright, playful, energetic delivery in Bengali (bn-BD).',
  },
  bablu: {
    voice: 'Puck',
    style:
      'Cheerful, playful young Bengali boy child (around 9 years old), bright, higher-pitched, energetic and innocent in Bengali (bn-BD).',
  },
  gopal: {
    voice: 'Orus',
    style:
      'Bold, hearty middle-aged Bengali male market trader with resonant, confident voice in Bengali (bn-BD).',
  },
  npc_man: {
    voice: 'Sadachbia',
    style:
      'Everyday Bengali male street commuter or rickshaw driver reacting naturally to a minor road bump, brief brisk delivery in Bengali (bn-BD).',
  },
  npc_elder_man: {
    voice: 'Algenib',
    style:
      'Older Bengali man (60s) speaking calmly but startled after a gentle street bump, deeper slower raspy tone in Bengali (bn-BD).',
  },
  npc_woman: {
    voice: 'Aoede',
    style:
      'Natural adult Bengali woman passerby reacting briefly with mild surprise in Bengali (bn-BD).',
  },
  npc_elder_woman: {
    voice: 'Sulafat',
    style:
      'Elderly Bengali grandmotherly woman speaking gently with slower warm cadence in Bengali (bn-BD).',
  },
  npc_young_woman: {
    voice: 'Leda',
    style:
      'Youthful Bengali young woman reacting lightly and expressively in Bengali (bn-BD).',
  },
  npc_child: {
    voice: 'Puck',
    style:
      'Small Bengali child reacting playfully and quickly with high-pitched innocent energy in Bengali (bn-BD).',
  },
};

function isValidVoiceKey(value: unknown): value is VoiceKey {
  return typeof value === 'string' && value in VOICE_PROFILES;
}

function getCacheKey(voiceKey: VoiceKey, text: string): string {
  return crypto
    .createHash('sha256')
    .update(`gemini-3.8-flash-lite-tts::${voiceKey}::${text}`)
    .digest('hex')
    .slice(0, 32);
}

function readCachedWav(key: string): Buffer | null {
  const mem = memoryCache.get(key);
  if (mem) return mem;
  const filePath = path.join(CACHE_DIR, `${key}.wav`);
  try {
    if (fs.existsSync(filePath)) {
      const buf = fs.readFileSync(filePath);
      if (buf.length > 44) {
        memoryCache.set(key, buf);
        return buf;
      }
    }
  } catch {
    // ignore cache read errors
  }
  return null;
}

function writeCachedWav(key: string, wav: Buffer): void {
  if (memoryCache.size > 250) {
    const oldest = memoryCache.keys().next().value;
    if (oldest) memoryCache.delete(oldest);
  }
  memoryCache.set(key, wav);
  const filePath = path.join(CACHE_DIR, `${key}.wav`);
  try {
    fs.writeFileSync(filePath, wav);
  } catch {
    // ignore cache write errors on read-only fs
  }
}

async function generateTtsWav(voiceKey: VoiceKey, text: string): Promise<Buffer> {
  if (!audioAi) {
    throw new Error('TTS_UNAVAILABLE');
  }
  const profile = VOICE_PROFILES[voiceKey];
  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text,
        annotations: [
          {
            type: 'speech_metadata',
            style: profile.style,
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: 'bn-BD',
          voice: profile.voice,
        },
      ],
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error('EMPTY_AUDIO');
  }
  return Buffer.from(audio.data, 'base64');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/tts/status', (_req, res) => {
    const now = Date.now();
    const rateLimited = now < rateLimitedUntil;
    res.json({
      available: hasGeminiKey && !rateLimited,
      rateLimited,
      retryAfterMs: rateLimited ? rateLimitedUntil - now : 0,
    });
  });

  app.post('/api/tts', async (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const voiceKey = req.body?.voiceKey;

    if (!rawText || rawText.length > 200 || !isValidVoiceKey(voiceKey)) {
      res.status(400).json({ error: 'INVALID_REQUEST' });
      return;
    }

    const key = getCacheKey(voiceKey, rawText);
    const cached = readCachedWav(key);
    if (cached) {
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-TTS-Cache', 'HIT');
      res.send(cached);
      return;
    }

    if (!audioAi) {
      res.status(200).json({ fallback: true, error: 'TTS_UNAVAILABLE', retryAfterMs: 120_000 });
      return;
    }

    if (Date.now() < rateLimitedUntil) {
      const retryAfterMs = Math.max(60_000, rateLimitedUntil - Date.now());
      res.status(200).json({ fallback: true, error: 'TTS_RATE_LIMITED', retryAfterMs });
      return;
    }

    try {
      let pending = inFlight.get(key);
      if (!pending) {
        pending = (async () => {
          try {
            const buf = await generateTtsWav(voiceKey, rawText);
            writeCachedWav(key, buf);
            return buf;
          } finally {
            inFlight.delete(key);
          }
        })();
        inFlight.set(key, pending);
      }

      const wav = await pending;
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-TTS-Cache', 'MISS');
      res.send(wav);
    } catch (err) {
      const msg = extractErrorMessage(err);
      if (isRateLimitError(err)) {
        const retryAfterMs = parseRetryDelayMs(msg);
        saveRateLimitState(Date.now() + retryAfterMs);
        console.warn(
          `[TTS] Daily quota reached; pausing Gemini TTS for ${Math.ceil(retryAfterMs / 60_000)}m and using browser voice fallback.`
        );
        res.status(200).json({ fallback: true, error: 'TTS_RATE_LIMITED', retryAfterMs });
        return;
      }
      console.warn('[TTS]', voiceKey, msg);
      res.status(200).json({ fallback: true, error: 'TTS_FAILED', retryAfterMs: 30_000 });
    }
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT} (Gemini TTS: ${hasGeminiKey ? 'enabled' : 'fallback'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
