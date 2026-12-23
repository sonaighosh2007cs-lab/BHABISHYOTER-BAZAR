import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Maximize2, Minimize2, Play, Settings, Users, Volume2, VolumeX } from 'lucide-react';
import {
  GameSettings,
  PlayerSetup,
  PlayerState,
  RoundRecord,
  ScreenMode,
} from './types/game';
import { marketAudio } from './utils/audio';
import { voiceEngine } from './utils/voice';
import { useFullscreen } from './utils/fullscreen';
import { TownScene } from './components/TownScene';
import { CharacterAvatar } from './components/CharacterAvatar';
import { SetupModal } from './components/SetupModal';
import { TutorialModal } from './components/TutorialModal';
import { SettingsModal } from './components/SettingsModal';
import { GameBoard } from './components/GameBoard';
import { VictoryScreen } from './components/VictoryScreen';
import { MusicPlayerPrefs, YouTubeMusicPlayer } from './components/YouTubeMusicPlayer';

const SETTINGS_KEY = 'bhobishyot_bazar_settings_v1';
const MUSIC_SESSION_KEY = 'bhobishyot_bazar_music_session_v2';

const DEFAULT_MUSIC_PREFS: MusicPlayerPrefs = {
  minimized: true,
  url: '',
  volume: 60,
  muted: false,
  selectedArtist: 'talwinder',
};

function loadMusicPrefs(): MusicPlayerPrefs {
  try {
    const raw = sessionStorage.getItem(MUSIC_SESSION_KEY);
    if (!raw) return DEFAULT_MUSIC_PREFS;
    const parsed = JSON.parse(raw) as Partial<MusicPlayerPrefs>;
    return {
      minimized: parsed.minimized === undefined ? true : Boolean(parsed.minimized),
      url: typeof parsed.url === 'string' ? parsed.url : '',
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(100, Math.round(parsed.volume)))
          : DEFAULT_MUSIC_PREFS.volume,
      muted: Boolean(parsed.muted),
      selectedArtist: parsed.selectedArtist === 'nfak' ? 'nfak' : 'talwinder',
    };
  } catch {
    return DEFAULT_MUSIC_PREFS;
  }
}

const DEFAULT_SETTINGS: GameSettings = {
  gender: 'boy',
  musicMuted: false,
  sfxMuted: false,
  volume: 0.72,
  aiSpeed: 'normal',
  reducedMotion: false,
};

function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [screen, setScreen] = useState<ScreenMode>('TITLE_MENU');
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [setup, setSetup] = useState<PlayerSetup>(() => ({
    gender: loadSettings().gender,
    basicPower: 'goyenda',
  }));

  const { supported: fsSupported, isFullscreen, toggleFullscreen } = useFullscreen();
  const [showSetup, setShowSetup] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [gameKey, setGameKey] = useState(0);

  const [finalPlayers, setFinalPlayers] = useState<PlayerState[]>([]);
  const [finalHistory, setFinalHistory] = useState<RoundRecord[]>([]);
  const [musicPrefs, setMusicPrefs] = useState<MusicPlayerPrefs>(() => loadMusicPrefs());

  // Remember player's music panel preferences for the current session only (not synced across players)
  useEffect(() => {
    try {
      sessionStorage.setItem(MUSIC_SESSION_KEY, JSON.stringify(musicPrefs));
    } catch {
      // ignore storage errors
    }
  }, [musicPrefs]);

  const handleUpdateMusicPrefs = useCallback((patch: Partial<MusicPlayerPrefs>) => {
    setMusicPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  // Persist settings & sync audio engine
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
    marketAudio.configure({
      musicMuted: settings.musicMuted,
      sfxMuted: settings.sfxMuted,
      volume: settings.volume,
    });
    voiceEngine.configure({
      muted: settings.sfxMuted,
      volume: settings.volume,
    });
    document.documentElement.classList.toggle('reduced-motion', settings.reducedMotion);
  }, [settings]);

  // Unlock Web Audio on first user interaction
  useEffect(() => {
    const unlockOnce = () => {
      marketAudio.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce);
    window.addEventListener('keydown', unlockOnce);
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, []);

  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    setSetup((prev) => ({ ...prev, gender: next.gender }));
  }, []);

  const handleSetupChange = useCallback((next: PlayerSetup) => {
    setSetup(next);
    setSettings((prev) => ({ ...prev, gender: next.gender }));
  }, []);

  const handleToggleMute = useCallback(() => {
    setSettings((prev) => {
      const bothMuted = prev.musicMuted && prev.sfxMuted;
      return {
        ...prev,
        musicMuted: !bothMuted,
        sfxMuted: !bothMuted,
      };
    });
  }, []);

  const startGame = useCallback((finalSetup: PlayerSetup) => {
    setSetup(finalSetup);
    setSettings((prev) => ({ ...prev, gender: finalSetup.gender }));
    setShowSetup(false);
    setShowTutorial(false);
    setGameKey((k) => k + 1);
    setScreen('PLAYING');
  }, []);

  const handleGameComplete = useCallback((players: PlayerState[], history: RoundRecord[]) => {
    voiceEngine.stopAll();
    marketAudio.setWeatherAmbience({ rainLevel: 0, windLevel: 0 });
    marketAudio.playVictory();
    setFinalPlayers(players);
    setFinalHistory(history);
    setScreen('GAME_OVER');
  }, []);

  const audioMuted = settings.musicMuted && settings.sfxMuted;

  return (
    <div className="fixed inset-0 h-full w-full overflow-hidden bg-[#2b1f1a] font-body">
      {/* === TITLE MENU === */}
      {screen === 'TITLE_MENU' && (
        <div className="relative flex h-full w-full flex-col overflow-hidden">
          {/* Live animated নতুনগঞ্জ background (continuous day/night cycle) */}
          <TownScene
            event="normal"
            blockedItem={null}
            initialCycleOffset={0.14}
            playAmbientBell={true}
            season="autumn"
            weather="clear"
            reducedMotion={settings.reducedMotion}
          />

          {/* Soft sky scrim behind title lockup for crystal contrast */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[48%]"
            style={{
              background:
                'linear-gradient(to bottom, rgba(35,26,22,0.28) 0%, rgba(35,26,22,0) 100%)',
            }}
          />

          {/* Quiet corner audio & fullscreen toggles */}
          <div className="relative z-20 flex justify-end gap-2 p-3 sm:p-5">
            {fsSupported && (
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'ফুলস্ক্রিন বন্ধ করুন' : 'ফুলস্ক্রিন করুন'}
                title={isFullscreen ? 'ফুলস্ক্রিন বন্ধ করুন' : 'ফুলস্ক্রিন করুন'}
                className="game-btn flex h-11 w-11 items-center justify-center rounded-xl bg-[#fff7ea] text-[#2b1f1a]"
              >
                {isFullscreen ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={audioMuted ? 'শব্দ চালু করুন' : 'শব্দ বন্ধ করুন'}
              className="game-btn flex h-11 w-11 items-center justify-center rounded-xl bg-[#fff7ea] text-[#2b1f1a]"
            >
              {audioMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
          </div>

          {/* Main Centered Title & Menu Stack */}
          <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center px-4 pb-6">
            {/* Bespoke SVG Signboard Title Lockup */}
            <div className="mb-4 w-full max-w-[460px] sm:mb-6 lg:max-w-[540px]">
              <svg
                viewBox="0 0 520 156"
                className="h-auto w-full drop-shadow-[0_6px_0_rgba(43,31,26,0.55)]"
                role="img"
                aria-label="ভবিষ্যৎ বাজার"
              >
                {/* Hanging ropes */}
                <line x1="92" y1="0" x2="92" y2="28" stroke="#2B1F1A" strokeWidth="5" />
                <line x1="428" y1="0" x2="428" y2="28" stroke="#2B1F1A" strokeWidth="5" />
                {/* Wooden market signboard */}
                <rect x="20" y="20" width="480" height="122" rx="22" fill="#FFF4DE" stroke="#2B1F1A" strokeWidth="6" />
                <rect x="31" y="31" width="458" height="100" rx="14" fill="#B94B2F" stroke="#2B1F1A" strokeWidth="3.5" />
                <rect x="38" y="38" width="444" height="86" rx="10" fill="none" stroke="#FCD34D" strokeWidth="2.5" strokeDasharray="8 6" />
                {/* Brass corner nails */}
                <circle cx="48" cy="48" r="4" fill="#FACC15" stroke="#2B1F1A" strokeWidth="1.8" />
                <circle cx="472" cy="48" r="4" fill="#FACC15" stroke="#2B1F1A" strokeWidth="1.8" />
                <circle cx="48" cy="114" r="4" fill="#FACC15" stroke="#2B1F1A" strokeWidth="1.8" />
                <circle cx="472" cy="114" r="4" fill="#FACC15" stroke="#2B1F1A" strokeWidth="1.8" />
                {/* Bengali Title */}
                <text
                  x="260"
                  y="93"
                  textAnchor="middle"
                  fill="#FFF8EB"
                  stroke="#2B1F1A"
                  strokeWidth="6"
                  paintOrder="stroke"
                  fontSize="56"
                  fontWeight="800"
                  fontFamily="'Baloo Da 2', 'Hind Siliguri', sans-serif"
                >
                  ভবিষ্যৎ বাজার
                </text>
                <text
                  x="260"
                  y="120"
                  textAnchor="middle"
                  fill="#FFE699"
                  fontSize="16"
                  fontWeight="700"
                  fontFamily="'Hind Siliguri', sans-serif"
                >
                  নতুনগঞ্জের কৌশল ও ব্লাফিং খেলা
                </text>
              </svg>
            </div>

            {/* 4 Menu Buttons */}
            <div className="flex w-full max-w-xs flex-col gap-2.5 sm:max-w-sm sm:gap-3 lg:max-w-md">
              <button
                type="button"
                onClick={() => {
                  marketAudio.playClick();
                  setShowSetup(true);
                }}
                className="game-btn flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#0f766e] px-5 py-3 font-display text-lg font-bold text-[#fff8ee] sm:text-xl whitespace-nowrap"
              >
                <Play className="h-5 w-5 shrink-0 fill-current" />
                <span>কম্পিউটারের সাথে খেলুন</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  marketAudio.playClick();
                  setShowTutorial(true);
                }}
                className="game-btn flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#fff7ea] px-5 py-2.5 font-display text-base font-bold text-[#2b1f1a] sm:text-lg whitespace-nowrap"
              >
                <BookOpen className="h-5 w-5 shrink-0 text-[#b45309]" />
                <span>কীভাবে খেলবেন</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  marketAudio.playClick();
                  setShowSettings(true);
                }}
                className="game-btn flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#f4e2c2] px-5 py-2.5 font-display text-base font-bold text-[#2b1f1a] sm:text-lg whitespace-nowrap"
              >
                <Settings className="h-5 w-5 shrink-0 text-[#6e4128]" />
                <span>সেটিংস</span>
              </button>

              <button
                type="button"
                disabled
                className="game-btn flex min-h-[48px] w-full items-center justify-between gap-2 rounded-2xl bg-[#e7e5e4] px-5 py-2.5 text-sm font-bold text-[#57534e] sm:text-base whitespace-nowrap"
              >
                <span className="inline-flex items-center gap-2">
                  <Users className="h-4 w-4 shrink-0" />
                  <span>মাল্টিপ্লেয়ার</span>
                </span>
                <span className="rounded-md bg-[#2b1f1a]/10 px-2 py-0.5 text-[11px] font-bold">
                  Coming Soon
                </span>
              </button>
            </div>

            {/* Expressive cast peek along bottom on taller screens */}
            <div className="pointer-events-none mt-4 hidden items-end justify-center gap-2 sm:flex lg:gap-4">
              {(['player', 'ratanda', 'mitali', 'bablu', 'gopal'] as const).map((cid) => (
                <div key={cid} className="h-22 w-18 md:h-26 md:w-22 lg:h-30 lg:w-26">
                  <CharacterAvatar
                    id={cid}
                    gender={settings.gender}
                    mood={cid === 'mitali' ? 'happy' : 'idle'}
                    className="h-full w-full drop-shadow-[0_3px_0_rgba(43,31,26,0.35)]"
                  />
                </div>
              ))}
            </div>

            <p className="mt-2 text-center text-[13px] font-semibold text-[#fff8ee] drop-shadow-[0_1px_3px_rgba(0,0,0,0.92)] sm:text-sm">
              ক্লিক বা ট্যাপ · কীবোর্ড: ১–৫ বাছাই · N খাতা · M শব্দ
            </p>
          </div>
        </div>
      )}

      {/* === ACTIVE GAMEPLAY === */}
      {screen === 'PLAYING' && (
        <GameBoard
          key={gameKey}
          setup={setup}
          settings={settings}
          onToggleMute={handleToggleMute}
          onOpenSettings={() => setShowSettings(true)}
          onExitToMenu={() => {
            voiceEngine.stopAll();
            marketAudio.setWeatherAmbience({ rainLevel: 0, windLevel: 0 });
            setScreen('TITLE_MENU');
          }}
          onGameComplete={handleGameComplete}
        />
      )}

      {/* === VICTORY / GAME OVER === */}
      {screen === 'GAME_OVER' && (
        <div className="relative h-full w-full">
          <TownScene
            event="pujo"
            blockedItem={null}
            initialCycleOffset={0.68}
            playAmbientBell={false}
            season="autumn"
            weather="clear"
            reducedMotion={settings.reducedMotion}
          />
          <VictoryScreen
            players={finalPlayers}
            history={finalHistory}
            gender={settings.gender}
            onReplay={() => {
              setSetup((prev) => ({ ...prev, dealtSpecialPowers: undefined }));
              setGameKey((k) => k + 1);
              setScreen('PLAYING');
            }}
            onMainMenu={() => setScreen('TITLE_MENU')}
          />
        </div>
      )}

      {/* === MODALS === */}
      {showSetup && (
        <SetupModal
          setup={setup}
          onChange={handleSetupChange}
          onStart={startGame}
          onClose={() => setShowSetup(false)}
        />
      )}
      {showTutorial && (
        <TutorialModal
          onClose={() => setShowTutorial(false)}
          onStartGame={() => {
            setShowTutorial(false);
            setShowSetup(true);
          }}
        />
      )}
      {showSettings && (
        <SettingsModal
          settings={settings}
          onChange={handleSettingsChange}
          onClose={() => setShowSettings(false)}
        />
      )}

      {/* === INDEPENDENT FLOATING YOUTUBE MUSIC PLAYER === */}
      <YouTubeMusicPlayer
        prefs={musicPrefs}
        onChangePrefs={handleUpdateMusicPrefs}
      />
    </div>
  );
}
