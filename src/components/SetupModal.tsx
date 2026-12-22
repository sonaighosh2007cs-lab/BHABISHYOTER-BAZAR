import React, { useEffect, useRef, useState } from 'react';
import { Check, Play, Sparkles, X } from 'lucide-react';
import {
  BASIC_POWER_ORDER,
  BASIC_POWERS,
  BasicPowerId,
  PlayerGender,
  PlayerSetup,
  SPECIAL_POWER_ORDER,
  SPECIAL_POWERS,
  SpecialPowerId,
} from '../types/game';
import { dealRandomSpecialPowers } from '../utils/gameLogic';
import { CharacterAvatar } from './CharacterAvatar';
import { BasicPowerIcon, SpecialPowerIcon } from './ItemIcon';
import { marketAudio } from '../utils/audio';

interface SetupModalProps {
  setup: PlayerSetup;
  onChange: (next: PlayerSetup) => void;
  onStart: (finalSetup: PlayerSetup) => void;
  onClose: () => void;
}

export const SetupModal: React.FC<SetupModalProps> = ({
  setup,
  onChange,
  onStart,
  onClose,
}) => {
  const [stage, setStage] = useState<'basic' | 'shuffling' | 'revealed'>('basic');
  const [highlightedSpecial, setHighlightedSpecial] = useState<SpecialPowerId>('deceiver');
  const [pendingSetup, setPendingSetup] = useState<PlayerSetup | null>(null);
  const timerRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (intervalRef.current !== null) window.clearInterval(intervalRef.current);
    };
  }, []);

  const selectGender = (gender: PlayerGender) => {
    marketAudio.playSelect();
    onChange({ ...setup, gender });
  };

  const selectBasicPower = (basicPower: BasicPowerId) => {
    marketAudio.playSelect();
    onChange({ ...setup, basicPower });
  };

  const confirmBasicAndAssignSpecial = () => {
    marketAudio.unlock();
    marketAudio.playClick();

    // Randomly assign one Special Power independently to every player (equal 25% chance each)
    const dealtSpecial = dealRandomSpecialPowers();
    const finalSetup: PlayerSetup = {
      gender: setup.gender,
      basicPower: setup.basicPower,
      dealtSpecialPowers: dealtSpecial,
    };
    setPendingSetup(finalSetup);
    setStage('shuffling');

    let step = 0;
    const totalTicks = 12;
    intervalRef.current = window.setInterval(() => {
      step += 1;
      const nextIdx = (step + Math.floor(Math.random() * 2)) % SPECIAL_POWER_ORDER.length;
      setHighlightedSpecial(SPECIAL_POWER_ORDER[nextIdx]);
      marketAudio.playTick(step >= totalTicks - 2);
    }, 105);

    timerRef.current = window.setTimeout(() => {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      setHighlightedSpecial(dealtSpecial.player);
      setStage('revealed');
      marketAudio.playRecharge();
    }, 1450);
  };

  const startMatch = () => {
    marketAudio.playPower();
    const finalSetup = pendingSetup ?? {
      gender: setup.gender,
      basicPower: setup.basicPower,
      dealtSpecialPowers: dealRandomSpecialPowers(),
    };
    onStart(finalSetup);
  };

  const assignedSpecialId = pendingSetup?.dealtSpecialPowers?.player ?? highlightedSpecial;
  const assignedSpecial = SPECIAL_POWERS[assignedSpecialId];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="ক্ষমতা নির্বাচন ও বরাদ্দ"
      onClick={stage === 'shuffling' ? undefined : onClose}
    >
      <div
        className="board-card anim-modal market-scroll relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-y-auto rounded-2xl p-4 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3 border-b-2 border-[#2b1f1a]/15 pb-3">
          <div>
            <h2 className="font-display text-xl font-bold leading-tight text-[#2b1f1a] sm:text-2xl">
              {stage === 'basic'
                ? 'ধাপ ১: মৌলিক ক্ষমতা বেছে নিন'
                : 'ধাপ ২: আপনার বিশেষ ক্ষমতা'}
            </h2>
            <p className="text-xs text-[#5c4334] sm:text-sm">
              {stage === 'basic'
                ? 'আপনার পছন্দের ১টি মৌলিক ক্ষমতা বেছে নিয়ে নিশ্চিত করুন।'
                : 'বিশেষ ক্ষমতা সবার জন্য সমান সুযোগে সম্পূর্ণ র‍্যান্ডমভাবে নির্ধারিত হয়।'}
            </p>
          </div>
          {stage !== 'shuffling' && (
            <button
              type="button"
              onClick={() => {
                marketAudio.playClick();
                onClose();
              }}
              aria-label="বন্ধ করুন"
              className="game-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f4e2c2] text-[#2b1f1a]"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {stage === 'basic' ? (
          <>
            {/* Character Gender Selector */}
            <div className="mb-4 flex flex-col items-center gap-3 rounded-xl border-2 border-[#2b1f1a]/15 bg-[#f7ebd4] p-3 sm:flex-row sm:justify-between sm:px-5">
              <div className="flex items-center gap-3">
                <div className="h-18 w-16 shrink-0">
                  <CharacterAvatar id="player" gender={setup.gender} mood="happy" className="h-full w-full" />
                </div>
                <div>
                  <div className="font-display text-base font-bold text-[#2b1f1a] sm:text-lg">
                    আপনি (টিল কুর্তা)
                  </div>
                  <div className="text-xs text-[#5c4334]">ছেলে বা মেয়ে বেছে নিন</div>
                </div>
              </div>
              <div className="flex gap-2">
                {(['boy', 'girl'] as PlayerGender[]).map((g) => {
                  const active = setup.gender === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => selectGender(g)}
                      className={`game-btn min-h-[42px] rounded-xl px-5 py-2 text-sm font-bold whitespace-nowrap ${
                        active ? 'bg-[#0f766e] text-[#fff8ee]' : 'bg-[#fffaf0] text-[#2b1f1a]'
                      }`}
                    >
                      {g === 'boy' ? 'ছেলে' : 'মেয়ে'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section 1: Basic Power Manual Selection */}
            <div className="mb-4">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h3 className="font-display text-base font-bold text-[#2b1f1a] sm:text-lg">
                  মৌলিক ক্ষমতা (১টি বেছে নিন)
                </h3>
                <span className="text-xs font-semibold text-[#0f766e]">নিজের পছন্দ</span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {BASIC_POWER_ORDER.map((pid) => {
                  const def = BASIC_POWERS[pid];
                  const selected = setup.basicPower === pid;
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => selectBasicPower(pid)}
                      className={`game-btn relative flex items-start gap-3 rounded-xl p-3 text-left transition-colors ${
                        selected
                          ? 'bg-[#e6f7f4] ring-2 ring-[#0f766e]'
                          : 'bg-[#fffbf2]'
                      }`}
                    >
                      {selected && (
                        <span className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#0f766e] text-white">
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                      )}
                      <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-[#2b1f1a]/20 bg-white">
                        <BasicPowerIcon powerId={pid} className="h-6 w-6" />
                      </div>
                      <div className="min-w-0 pr-5">
                        <div className="font-display text-base font-bold leading-snug text-[#2b1f1a]">
                          {def.name}
                        </div>
                        <p className="text-xs leading-snug text-[#5c4334]">{def.shortDesc}</p>
                        <div className="mt-1 text-[10.5px] font-bold text-[#0f766e]">
                          {def.timing === 'post_lock' ? 'বাছাইয়ের পরে কাজ করে' : 'বাছাইয়ের আগে কাজ করে'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mb-4 rounded-xl border-2 border-dashed border-[#2b1f1a]/20 bg-[#f7ebd4]/70 px-3.5 py-2.5 text-center text-xs text-[#4a3529]">
              <strong>বিশেষ ক্ষমতা:</strong> ধোঁকাবাজ, তালা, ক্রেতা আকর্ষণ ও পাকা কান—এর যেকোনো ১টি পরের ধাপে সবার জন্য র‍্যান্ডমভাবে বরাদ্দ হবে।
            </div>

            <div className="mt-auto flex flex-col-reverse gap-2.5 border-t-2 border-[#2b1f1a]/15 pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => {
                  marketAudio.playClick();
                  onClose();
                }}
                className="game-btn min-h-[46px] rounded-xl bg-[#f4e2c2] px-6 py-2.5 text-sm font-bold text-[#2b1f1a]"
              >
                ফিরে যান
              </button>
              <button
                type="button"
                onClick={confirmBasicAndAssignSpecial}
                className="game-btn flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#0f766e] px-7 py-2.5 font-display text-base font-bold text-[#fff8ee] sm:text-lg"
              >
                <Sparkles className="h-5 w-5" />
                <span>নিশ্চিত করুন ও বিশেষ ক্ষমতা দেখুন</span>
              </button>
            </div>
          </>
        ) : (
          /* STAGE 2: Separate Special Power Random Assignment & Reveal Animation (NO reroll, NO manual choice!) */
          <div className="flex flex-col items-center py-2 text-center">
            {/* 4 Possible Special Powers Grid with Live Shuffle Highlight */}
            <div className="mb-4 grid w-full grid-cols-2 gap-2.5 sm:grid-cols-4">
              {SPECIAL_POWER_ORDER.map((sid) => {
                const def = SPECIAL_POWERS[sid];
                const isActiveHighlight = highlightedSpecial === sid;
                const isFinalAssigned = stage === 'revealed' && assignedSpecialId === sid;
                return (
                  <div
                    key={sid}
                    className={`flex flex-col items-center rounded-2xl border-3 p-3 transition-all duration-150 ${
                      isFinalAssigned
                        ? 'scale-105 border-[#0f766e] bg-[#dcfce7] shadow-[0_5px_0_#0f766e]'
                        : isActiveHighlight && stage === 'shuffling'
                          ? 'scale-105 border-[#ca8a04] bg-[#fef3c7] shadow-[0_4px_0_#ca8a04]'
                          : stage === 'revealed'
                            ? 'border-[#2b1f1a]/15 bg-[#f5efe6] opacity-45'
                            : 'border-[#2b1f1a]/20 bg-[#fffbf2]'
                    }`}
                  >
                    <SpecialPowerIcon powerId={sid} className="h-10 w-10 sm:h-11 sm:w-11" />
                    <div className="mt-1.5 font-display text-sm font-bold text-[#2b1f1a]">
                      {def.name}
                    </div>
                  </div>
                );
              })}
            </div>

            {stage === 'shuffling' ? (
              <div className="my-4 space-y-1.5">
                <div className="font-display text-2xl font-extrabold text-[#2b1f1a] sm:text-3xl">
                  বিশেষ ক্ষমতা বাছাই হচ্ছে...
                </div>
                <p className="text-sm text-[#5c4334]">
                  সবার জন্য সমান সুযোগে ১টি বিশেষ ক্ষমতা নির্ধারণ করা হচ্ছে।
                </p>
              </div>
            ) : (
              <div className="anim-reveal my-2 flex w-full max-w-md flex-col items-center rounded-2xl border-3 border-[#2b1f1a] bg-[#fffdf7] p-4 shadow-[0_4px_0_#2b1f1a]">
                <div className="mb-1 rounded-lg bg-[#0f766e] px-3 py-0.5 text-xs font-extrabold text-[#fff8ee]">
                  বিশেষ ক্ষমতা নির্ধারিত হয়েছে!
                </div>
                <div className="my-2 flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#2b1f1a] bg-[#fef3c7]">
                  <SpecialPowerIcon powerId={assignedSpecialId} className="h-10 w-10" />
                </div>
                <div className="font-display text-2xl font-extrabold text-[#2b1f1a]">
                  {assignedSpecial.name}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#4a3529] sm:text-sm">
                  {assignedSpecial.shortDesc}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold">
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#e6f7f4] px-2 py-0.5 text-[#0f766e]">
                    <BasicPowerIcon powerId={setup.basicPower} className="h-3.5 w-3.5" />
                    <span>মৌলিক: {BASIC_POWERS[setup.basicPower].name}</span>
                  </span>
                  <span className="rounded-md bg-[#fef3c7] px-2 py-0.5 text-[#78350f]">
                    {assignedSpecialId === 'paka_kan'
                      ? 'ঘোষণার নিচে বাটন চেপে ব্যবহারযোগ্য'
                      : assignedSpecialId === 'tala'
                        ? 'স্বয়ংক্রিয় রক্ষা (১ বার চুরি আটকায়)'
                        : assignedSpecialId === 'deceiver'
                          ? '১ রাউন্ডে অন্যদের লাভ নিজের করে নিন'
                          : '১ রাউন্ডের জন্য সক্রিয়যোগ্য'}
                  </span>
                </div>
              </div>
            )}

            <div className="mt-4 flex w-full justify-center border-t-2 border-[#2b1f1a]/15 pt-4">
              <button
                type="button"
                disabled={stage === 'shuffling'}
                onClick={startMatch}
                className="game-btn flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#0f766e] px-8 py-2.5 font-display text-lg font-bold text-[#fff8ee]"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>বাজারে নামুন</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
