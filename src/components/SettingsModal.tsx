import React from 'react';
import { Volume2, VolumeX, Music, X } from 'lucide-react';
import { AISpeed, GameSettings, PlayerGender, toBn } from '../types/game';
import { CharacterAvatar } from './CharacterAvatar';
import { marketAudio } from '../utils/audio';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onClose,
}) => {
  const update = (patch: Partial<GameSettings>) => {
    const next = { ...settings, ...patch };
    onChange(next);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="সেটিংস"
      onClick={onClose}
    >
      <div
        className="board-card anim-modal market-scroll max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between border-b-2 border-[#2b1f1a]/15 pb-3">
          <h2 className="font-display text-2xl font-bold text-[#2b1f1a]">সেটিংস</h2>
          <button
            type="button"
            onClick={() => {
              marketAudio.playClick();
              onClose();
            }}
            aria-label="বন্ধ করুন"
            className="game-btn flex h-10 w-10 items-center justify-center rounded-xl bg-[#f4e2c2] text-[#2b1f1a]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Avatar Gender */}
          <div className="flex items-center justify-between gap-3 rounded-xl border-2 border-[#2b1f1a]/15 bg-[#f7ebd4] p-3">
            <div className="flex items-center gap-2.5">
              <div className="h-14 w-12 shrink-0">
                <CharacterAvatar id="player" gender={settings.gender} mood="idle" className="h-full w-full" />
              </div>
              <div className="font-display text-base font-bold text-[#2b1f1a]">আপনার চরিত্র</div>
            </div>
            <div className="flex gap-1.5">
              {(['boy', 'girl'] as PlayerGender[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    marketAudio.playSelect();
                    update({ gender: g });
                  }}
                  className={`game-btn min-h-[40px] rounded-lg px-3.5 text-sm font-bold ${
                    settings.gender === g ? 'bg-[#0f766e] text-[#fff8ee]' : 'bg-white text-[#2b1f1a]'
                  }`}
                >
                  {g === 'boy' ? 'ছেলে' : 'মেয়ে'}
                </button>
              ))}
            </div>
          </div>

          {/* Music & SFX Toggles */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                marketAudio.unlock();
                update({ musicMuted: !settings.musicMuted });
              }}
              className={`game-btn flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold ${
                settings.musicMuted ? 'bg-[#e7e5e4] text-[#57534e]' : 'bg-[#fef3c7] text-[#2b1f1a]'
              }`}
            >
              <Music className="h-4 w-4 shrink-0" />
              <span>{settings.musicMuted ? 'সুর বন্ধ' : 'সুর চালু'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const nextMuted = !settings.sfxMuted;
                update({ sfxMuted: nextMuted });
                if (!nextMuted) {
                  marketAudio.configure({ ...settings, sfxMuted: false });
                  marketAudio.playSelect();
                }
              }}
              className={`game-btn flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold ${
                settings.sfxMuted ? 'bg-[#e7e5e4] text-[#57534e]' : 'bg-[#dcfce7] text-[#2b1f1a]'
              }`}
            >
              {settings.sfxMuted ? <VolumeX className="h-4 w-4 shrink-0" /> : <Volume2 className="h-4 w-4 shrink-0" />}
              <span>{settings.sfxMuted ? 'সাউন্ড বন্ধ' : 'সাউন্ড চালু'}</span>
            </button>
          </div>

          {/* Volume Slider */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-sm font-semibold text-[#4a3529]">
              <span>আওয়াজের মাত্রা</span>
              <span className="tabular-nums">{toBn(Math.round(settings.volume * 100))}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.volume * 100)}
              onChange={(e) => update({ volume: Number(e.target.value) / 100 })}
              className="h-2.5 w-full cursor-pointer appearance-none rounded-full bg-[#e3d1b2] accent-[#0f766e]"
            />
          </div>

          {/* AI Pace */}
          <div>
            <div className="mb-1.5 text-sm font-semibold text-[#4a3529]">প্রতিপক্ষের খেলার গতি</div>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'slow', label: 'ধীর' },
                { id: 'normal', label: 'স্বাভাবিক' },
                { id: 'fast', label: 'দ্রুত' },
              ] as { id: AISpeed; label: string }[]).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    marketAudio.playSelect();
                    update({ aiSpeed: opt.id });
                  }}
                  className={`game-btn min-h-[42px] rounded-xl text-sm font-bold ${
                    settings.aiSpeed === opt.id ? 'bg-[#0f766e] text-[#fff8ee]' : 'bg-white text-[#2b1f1a]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Reduced Motion */}
          <button
            type="button"
            onClick={() => {
              marketAudio.playSelect();
              update({ reducedMotion: !settings.reducedMotion });
            }}
            className="game-btn flex min-h-[46px] w-full items-center justify-between rounded-xl bg-[#fffaf0] px-4 py-2 text-sm font-semibold text-[#2b1f1a]"
          >
            <span>কম অ্যানিমেশন</span>
            <span className={settings.reducedMotion ? 'text-[#0f766e]' : 'text-[#6b4f3f]'}>
              {settings.reducedMotion ? 'চালু' : 'বন্ধ'}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            marketAudio.playClick();
            onClose();
          }}
          className="game-btn mt-5 min-h-[46px] w-full rounded-xl bg-[#d45b38] font-display text-lg font-bold text-[#fff8ee]"
        >
          ঠিক আছে
        </button>
      </div>
    </div>
  );
};
