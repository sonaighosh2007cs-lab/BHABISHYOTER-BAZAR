import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import {
  BASIC_POWER_ORDER,
  BASIC_POWERS,
  calculateItemPayout,
  formatMoney,
  getSoloMultiplier,
  ITEM_ORDER,
  ITEMS,
  SPECIAL_POWER_ORDER,
  SPECIAL_POWERS,
  toBn,
} from '../types/game';
import { BasicPowerIcon, ItemIcon, SpecialPowerIcon } from './ItemIcon';
import { CharacterAvatar } from './CharacterAvatar';
import { marketAudio } from '../utils/audio';

interface TutorialModalProps {
  onClose: () => void;
  onStartGame: () => void;
}

export const TutorialModal: React.FC<TutorialModalProps> = ({ onClose, onStartGame }) => {
  const [step, setStep] = useState(0);
  const [simSellers, setSimSellers] = useState<number>(1);
  const [simSoloStage, setSimSoloStage] = useState<number>(1);
  const [simItem, setSimItem] = useState<'mishti' | 'mudi' | 'cha'>('mishti');
  const [guessMade, setGuessMade] = useState<'trust' | 'doubt' | null>(null);

  const simPay = calculateItemPayout(simItem, simSellers, 'normal', true, simSoloStage);
  const simSoloMult = getSoloMultiplier(simSoloStage);

  const steps = [
    {
      title: '১. বিনিয়োগ ও লাভ ভাগাভাগি',
      body: (
        <div className="space-y-3.5">
          <p className="text-sm leading-relaxed text-[#4a3529]">
            ৫ জন দোকানদার প্রতি রাউন্ডে গোপনে ১টি ব্যবসা বাছে ও তার <strong>বিনিয়োগ খরচ</strong> দেয়।
            ব্যবসাটি <strong>চালু</strong> থাকলে এবং আপনি একা হলে{' '}
            <strong className="text-[#0f766e]">১.৫× / ১.৩× / ১× (Solo Market Bonus)</strong>, আর একাধিকজন হলে স্বাভাবিক লাভ সমান ভাগে ভাগ হয়!
          </p>

          <div className="rounded-xl border-2 border-[#0f766e]/35 bg-[#e6fffa] p-3 text-xs leading-relaxed text-[#134e4a]">
            <div className="mb-1 font-display text-sm font-bold text-[#0f766e]">
              Solo Market Bonus (একক বাজার বোনাস)
            </div>
            <p>
              যদি কোনো খেলোয়াড় একাই কোনো একটি পণ্য নির্বাচন করে এবং সেই পণ্য থেকে লাভ করে, তাহলে সে প্রথমবার 1.5x, দ্বিতীয়বার 1.3x এবং এরপর স্বাভাবিক 1x লাভ পাবে। অন্য কেউ একই পণ্য নির্বাচন করলে এই বোনাস কার্যকর হবে না।
            </p>
            <div className="mt-2 grid grid-cols-4 gap-1 text-center text-[11px] font-bold">
              <div className="rounded-lg border border-[#0f766e]/25 bg-white px-1 py-1">
                <div className="text-[#5c4334]">১ম বার</div>
                <div className="text-[#0f766e]">1.5x</div>
              </div>
              <div className="rounded-lg border border-[#0f766e]/25 bg-white px-1 py-1">
                <div className="text-[#5c4334]">২য় বার</div>
                <div className="text-[#0f766e]">1.3x</div>
              </div>
              <div className="rounded-lg border border-[#0f766e]/25 bg-white px-1 py-1">
                <div className="text-[#5c4334]">৩য় বার</div>
                <div className="text-[#475569]">1x</div>
              </div>
              <div className="rounded-lg border border-[#0f766e]/25 bg-white px-1 py-1">
                <div className="text-[#5c4334]">পরবর্তী সববার</div>
                <div className="text-[#475569]">1x</div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-2">
            {(['mishti', 'mudi', 'cha'] as const).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  marketAudio.playSelect();
                  setSimItem(id);
                }}
                className={`game-btn flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold sm:text-sm ${
                  simItem === id ? 'bg-[#fef3c7]' : 'bg-white'
                }`}
              >
                <ItemIcon itemId={id} className="h-5 w-5" />
                <span>
                  {ITEMS[id].name} (খরচ {formatMoney(ITEMS[id].investmentCost)})
                </span>
              </button>
            ))}
          </div>

          <div className="rounded-xl border-2 border-[#2b1f1a]/15 bg-[#f7ebd4] p-3">
            <div className="mb-2 text-center text-xs font-semibold text-[#5c4334]">
              কতজন দোকানদার {ITEMS[simItem].name} বেছেছে? (স্বাভাবিক লাভ {formatMoney(ITEMS[simItem].normalProfit)})
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    marketAudio.playCoin(n === 1 ? 3 : 1);
                    setSimSellers(n);
                  }}
                  className={`game-btn min-h-[42px] rounded-xl text-xs font-bold tabular-nums sm:text-sm ${
                    simSellers === n ? 'bg-[#0f766e] text-[#fff8ee]' : 'bg-white text-[#2b1f1a]'
                  }`}
                >
                  {toBn(n)} জন
                </button>
              ))}
            </div>
            {simSellers === 1 && (
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
                {[
                  { stage: 1, label: '১ম বার (1.5x)' },
                  { stage: 2, label: '২য় বার (1.3x)' },
                  { stage: 3, label: '৩য়+ বার (1x)' },
                ].map((opt) => (
                  <button
                    key={opt.stage}
                    type="button"
                    onClick={() => {
                      marketAudio.playSelect();
                      setSimSoloStage(opt.stage);
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                      simSoloStage === opt.stage
                        ? 'border-[#0f766e] bg-[#0f766e] text-[#fff8ee]'
                        : 'border-[#2b1f1a]/20 bg-white text-[#4a3529]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
            <div className="mt-3 text-center font-display text-2xl font-bold text-[#2b1f1a] tabular-nums">
              বিক্রি: {formatMoney(simPay)}
            </div>
            <div className="text-center text-xs text-[#6b4f3f]">
              {simSellers === 1
                ? simSoloMult > 1
                  ? `একা (${simSoloStage === 1 ? '১ম বার' : '২য় বার'}): ${simSoloMult}x Solo Market Bonus!`
                  : 'একা (৩য় বা পরবর্তী বার): স্বাভাবিক 1x লাভ (কোনো অতিরিক্ত বোনাস নেই)'
                : `স্বাভাবিক লাভ (${formatMoney(ITEMS[simItem].normalProfit)}) ÷ ${toBn(simSellers)} জন (একা না হওয়ায় বোনাস নেই)`}
            </div>
          </div>

          <div className="grid grid-cols-5 gap-1 text-center text-[10.5px] font-bold text-[#4a3529] sm:text-xs">
            {ITEM_ORDER.map((id) => (
              <div key={id} className="rounded-lg border border-[#2b1f1a]/15 bg-[#fffaf0] p-1">
                <ItemIcon itemId={id} className="mx-auto h-5 w-5" />
                <div>{ITEMS[id].name}</div>
                <div className="text-[#9a5a0c] tabular-nums">{formatMoney(ITEMS[id].investmentCost)}</div>
              </div>
            ))}
          </div>
        </div>
      ),
    },
    {
      title: '২. গোপন চাহিদা ও ব্লাফিং',
      body: (
        <div className="space-y-4">
          <div className="rounded-xl border-2 border-[#166534]/35 bg-[#dcfce7] p-3 text-xs font-medium leading-relaxed text-[#14532d] sm:text-sm">
            <strong>র‍্যান্ডম চাহিদা ও ঘোষণা:</strong> প্রতি রাউন্ডে ৫টির মধ্যে মাত্র <strong>২টি ব্যবসা চালু</strong> থাকে (অন্য ৩টিতে বিক্রি নেই = ₹০)।
            বাছাইয়ের আগে <strong>২টি বাজারের ঘোষণা</strong> আসে—সত্য বা মিথ্যা হতে পারে! ঘোষণাগুলো শুধু তথ্যের ইঙ্গিত দেয়, কোনো অতিরিক্ত 2x বা +৫০% বোনাস দেয় না।
          </div>
          <div className="flex items-center gap-3 rounded-xl border-2 border-[#2b1f1a]/15 bg-[#fffaf0] p-3">
            <div className="h-20 w-18 shrink-0">
              <CharacterAvatar id="mitali" mood={guessMade === 'doubt' ? 'surprised' : 'happy'} className="h-full w-full" />
            </div>
            <div className="rounded-xl border-2 border-[#2b1f1a] bg-white px-3.5 py-2.5 text-sm font-medium text-[#2b1f1a]">
              "আমি তো আজ <strong className="text-[#a63838]">মিষ্টি</strong> নিয়েই বসছি—বিশ্বাস করলে করো!"
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                marketAudio.playSad();
                setGuessMade('trust');
              }}
              className={`game-btn min-h-[46px] rounded-xl px-4 py-2 text-sm font-bold ${
                guessMade === 'trust' ? 'bg-[#fee2e2] text-[#991b1b]' : 'bg-white text-[#2b1f1a]'
              }`}
            >
              মিতালিকে বিশ্বাস করি
            </button>
            <button
              type="button"
              onClick={() => {
                marketAudio.playPower();
                setGuessMade('doubt');
              }}
              className={`game-btn min-h-[46px] rounded-xl px-4 py-2 text-sm font-bold ${
                guessMade === 'doubt' ? 'bg-[#dcfce7] text-[#166534]' : 'bg-white text-[#2b1f1a]'
              }`}
            >
              মনে হচ্ছে ব্লাফ করছে!
            </button>
          </div>
          {guessMade && (
            <div
              className={`rounded-xl border-2 px-3.5 py-2 text-xs font-medium sm:text-sm ${
                guessMade === 'doubt'
                  ? 'border-[#166534] bg-[#dcfce7] text-[#14532d]'
                  : 'border-[#b45309] bg-[#fef3c7] text-[#78350f]'
              }`}
            >
              {guessMade === 'doubt'
                ? 'একদম ঠিক! অন্যদের দূরে সরিয়ে একা ১.৫×/১.৩× বোনাস লাভ নিতেই ব্লাফিং করা হয়!'
                : 'সাবধান! মিতালি কিন্তু দারুণ ব্লাফার। খাতায় ওর পুরোনো চাল দেখে বুঝে নিন!'}
            </div>
          )}
        </div>
      ),
    },
    {
      title: '৩. মৌলিক ক্ষমতা বনাম বিশেষ ক্ষমতা',
      body: (
        <div className="space-y-3">
          <div>
            <div className="mb-1.5 flex items-baseline justify-between">
              <span className="font-display text-sm font-bold text-[#2b1f1a]">
                মৌলিক ক্ষমতা (নিজের পছন্দ)
              </span>
              <span className="text-[11px] font-semibold text-[#0f766e]">
                টানা ২ রাউন্ড ভালো আয়ে রিচার্জ
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {BASIC_POWER_ORDER.map((pid) => (
                <div key={pid} className="flex items-start gap-2 rounded-xl border border-[#2b1f1a]/15 bg-[#e6f7f4]/60 p-2">
                  <BasicPowerIcon powerId={pid} className="mt-0.5 h-5 w-5 shrink-0" />
                  <div>
                    <div className="font-display text-xs font-bold text-[#2b1f1a]">{BASIC_POWERS[pid].name}</div>
                    <div className="text-[10.5px] leading-snug text-[#4a3529]">{BASIC_POWERS[pid].shortDesc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-baseline justify-between">
              <span className="font-display text-sm font-bold text-[#2b1f1a]">
                বিশেষ ক্ষমতা (র‍্যান্ডম বরাদ্দ)
              </span>
              <span className="text-[11px] font-semibold text-[#b45309]">
                নিজস্ব স্থায়িত্ব ও নিয়ম
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {SPECIAL_POWER_ORDER.map((sid) => (
                <div key={sid} className="flex items-start gap-2 rounded-xl border border-[#2b1f1a]/15 bg-[#f7ebd4] p-2">
                  <SpecialPowerIcon powerId={sid} className="mt-0.5 h-5 w-5 shrink-0" />
                  <div>
                    <div className="font-display text-xs font-bold text-[#2b1f1a]">{SPECIAL_POWERS[sid].name}</div>
                    <div className="text-[10.5px] leading-snug text-[#4a3529]">{SPECIAL_POWERS[sid].shortDesc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[#ca8a04] bg-[#fef9c3] px-3 py-2 text-xs leading-relaxed text-[#713f12]">
            <strong>রাউন্ড ৫ লিডার বোনাস:</strong> রাউন্ড ৫ শেষে সর্বোচ্চ ব্যালেন্সধারী (সমান হলে লটারি) যদি তার <strong>বিশেষ ক্ষমতা ব্যবহৃত হয়ে গিয়ে থাকে</strong>, তবে সেই একই বিশেষ ক্ষমতা আবার রিফিল পাবে! (সক্রিয় ক্ষমতা ডাবল হয় না।)
          </div>
        </div>
      ),
    },
    {
      title: '৪. ৮ রাউন্ড ও নতুনগঞ্জের ঘটনা',
      body: (
        <div className="space-y-3 text-sm text-[#4a3529]">
          <div className="rounded-xl border border-[#2b1f1a]/15 bg-[#fffaf0] p-3">
            <div className="mb-1.5 font-display text-base font-bold text-[#2b1f1a]">প্রতি রাউন্ডের ধাপ</div>
            <p className="text-xs leading-relaxed sm:text-sm">
              ঘটনা → বাজারের ঘোষণা (পাকা কান থাকলে বাটন চেপে সত্য/মিথ্যা দেখা যায়!) → দাবি → ক্ষমতা → ৩০ সেকেন্ডে গোপন বাছাই → চালু ব্যবসা প্রকাশ → ক্রেতা ভিড় → বাজার রিপোর্ট!
            </p>
          </div>
          <ul className="space-y-1.5 rounded-xl border border-[#2b1f1a]/15 bg-[#f7ebd4] p-3 text-xs sm:text-sm">
            <li>
              <strong>লোডশেডিং:</strong> কোনো ক্ষমতা কাজ করে না।
            </li>
            <li>
              <strong>পুজোর ভিড়:</strong> উৎসবের দিন! সব ব্যবসার লাভ স্বাভাবিক (1x) থাকে।
            </li>
            <li>
              <strong>রাস্তা বন্ধ:</strong> প্রকাশের পর একটি নিষ্ক্রিয় দোকানে ব্যারিকেড দেখানো হয়।
            </li>
          </ul>
          <p className="text-center text-xs text-[#6b4f3f]">
            সবাই ₹৫০ নিয়ে শুরু করে। ৮ রাউন্ড শেষে যার টাকা বেশি, সে-ই জিতবে!
          </p>
        </div>
      ),
    },
  ];

  const current = steps[step];
  const isLast = step === steps.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="কীভাবে খেলবেন"
      onClick={onClose}
    >
      <div
        className="board-card anim-modal market-scroll flex max-h-[92vh] w-full max-w-xl flex-col overflow-y-auto rounded-2xl p-4 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between border-b-2 border-[#2b1f1a]/15 pb-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#2b1f1a] sm:text-2xl">{current.title}</h2>
            <div className="text-xs text-[#6b4f3f] tabular-nums">
              ধাপ {toBn(step + 1)} / {toBn(steps.length)}
            </div>
          </div>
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

        <div className="min-h-[240px] flex-1 py-1">{current.body}</div>

        <div className="my-4 flex justify-center gap-2">
          {steps.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                marketAudio.playSelect();
                setStep(idx);
              }}
              aria-label={`ধাপ ${toBn(idx + 1)}`}
              className={`h-2.5 rounded-full transition-all ${
                idx === step ? 'w-7 bg-[#0f766e]' : 'w-2.5 bg-[#2b1f1a]/25'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center justify-between gap-3 border-t-2 border-[#2b1f1a]/15 pt-3">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => {
              marketAudio.playClick();
              setStep((s) => Math.max(0, s - 1));
            }}
            className="game-btn flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#f4e2c2] px-4 py-2 text-sm font-bold text-[#2b1f1a]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>আগের ধাপ</span>
          </button>

          {isLast ? (
            <button
              type="button"
              onClick={() => {
                marketAudio.playPower();
                onStartGame();
              }}
              className="game-btn flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0f766e] px-5 py-2 text-sm font-bold text-[#fff8ee]"
            >
              <Check className="h-4 w-4" />
              <span>খেলতে শুরু করুন</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                marketAudio.playClick();
                setStep((s) => Math.min(steps.length - 1, s + 1));
              }}
              className="game-btn flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#d45b38] px-5 py-2 text-sm font-bold text-[#fff8ee]"
            >
              <span>পরের ধাপ</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
