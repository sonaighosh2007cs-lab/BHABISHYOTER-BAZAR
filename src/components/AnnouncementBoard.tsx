import React, { useEffect, useState } from 'react';
import { CheckCircle2, Megaphone, X, XCircle } from 'lucide-react';
import { MarketAnnouncement, toBn } from '../types/game';
import { SpecialPowerIcon } from './ItemIcon';
import { marketAudio } from '../utils/audio';

interface AnnouncementBoardProps {
  round: number;
  announcements: MarketAnnouncement[];
  animateTypewriter?: boolean;
  autoVerifiedByKeenHearing?: boolean;
  canActivateKeenHearing?: boolean;
  keenHearingCooldownRemaining?: number;
  keenHearingPausedByLoadshedding?: boolean;
  onActivateKeenHearing?: () => void;
  onClose?: () => void;
  compact?: boolean;
}

/**
 * Dynamic Bengali Market Announcement Board.
 * - Plays smooth typewriter reveal for Announcement #1 then #2.
 * - Strictly neutral styling unless the owner MANUALLY activates Keen Hearing for this round!
 */
export const AnnouncementBoard: React.FC<AnnouncementBoardProps> = ({
  round,
  announcements,
  animateTypewriter = false,
  autoVerifiedByKeenHearing = false,
  canActivateKeenHearing = false,
  keenHearingCooldownRemaining = 0,
  keenHearingPausedByLoadshedding = false,
  onActivateKeenHearing,
  onClose,
  compact = false,
}) => {
  const a1Text = announcements[0]?.text ?? '';
  const a2Text = announcements[1]?.text ?? '';

  const [len1, setLen1] = useState(animateTypewriter ? 0 : a1Text.length);
  const [len2, setLen2] = useState(animateTypewriter ? 0 : a2Text.length);

  useEffect(() => {
    if (!animateTypewriter) {
      setLen1(a1Text.length);
      setLen2(a2Text.length);
      return;
    }
    setLen1(0);
    setLen2(0);
    let i1 = 0;
    let i2 = 0;
    let t2: number | null = null;

    const t1 = window.setInterval(() => {
      i1 += 2;
      if (i1 >= a1Text.length) {
        setLen1(a1Text.length);
        window.clearInterval(t1);
        t2 = window.setInterval(() => {
          i2 += 2;
          if (i2 >= a2Text.length) {
            setLen2(a2Text.length);
            if (t2 !== null) window.clearInterval(t2);
          } else {
            setLen2(i2);
          }
        }, 28);
      } else {
        setLen1(i1);
      }
    }, 28);

    return () => {
      window.clearInterval(t1);
      if (t2 !== null) window.clearInterval(t2);
    };
  }, [animateTypewriter, a1Text, a2Text]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#2b1f1a] bg-[#fef3c7]">
            <Megaphone className="h-4 w-4 text-[#9a5a0c]" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 font-display text-sm font-bold leading-none text-[#2b1f1a] sm:text-base">
              <span>বাজারের ঘোষণা · রাউন্ড {toBn(round)}</span>
              {autoVerifiedByKeenHearing && (
                <span className="inline-flex items-center gap-1 rounded-md bg-[#fef3c7] px-2 py-0.5 text-[10.5px] font-extrabold text-[#92400e] ring-1 ring-[#b45309]/40">
                  <SpecialPowerIcon powerId="paka_kan" className="h-3.5 w-3.5" />
                  <span>পাকা কান সক্রিয়</span>
                </span>
              )}
            </div>
            <div className="mt-0.5 text-[11px] font-semibold text-[#6b4f3f]">
              {autoVerifiedByKeenHearing
                ? 'আপনি পাকা কান চালু করেছেন—ঘোষণার আসল সত্য/মিথ্যা শুধু আপনার জন্য দেখানো হচ্ছে!'
                : keenHearingPausedByLoadshedding
                  ? 'লোডশেডিংয়ের কারণে এই রাউন্ডে পাকা কান কাজ করছে না—ক্ষমতাটি সংরক্ষিত আছে।'
                  : keenHearingCooldownRemaining > 0
                    ? `পাকা কান কুলডাউনে আছে (${toBn(keenHearingCooldownRemaining)} রাউন্ড বাকি)।`
                    : 'সব ঘোষণা সত্যি নাও হতে পারে—ভেবে সিদ্ধান্ত নিন!'}
            </div>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={() => {
              marketAudio.playClick();
              onClose();
            }}
            aria-label="বন্ধ করুন"
            className="game-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f4e2c2] text-[#2b1f1a]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {announcements.map((ann, idx) => {
          const shownText = idx === 0 ? a1Text.slice(0, len1) : a2Text.slice(0, len2);
          const verified = autoVerifiedByKeenHearing;
          // STRICT: Only the owner of active Keen Hearing sees TRUE/FALSE styling/labels!
          const cardClass = verified
            ? ann.isTrue
              ? 'anim-reveal border-[#166534] bg-[#dcfce7] text-[#14532d]'
              : 'anim-reveal border-[#991b1b] bg-[#fee2e2] text-[#7f1d1d]'
            : 'border-[#2b1f1a]/25 bg-[#fffdf7] text-[#2b1f1a]';

          return (
            <div
              key={ann.id}
              className={`flex flex-col justify-between gap-2 rounded-xl border-2 px-3 py-2.5 shadow-[0_2px_0_rgba(43,31,26,0.14)] ${cardClass}`}
            >
              <div>
                <div className="mb-1 flex items-center justify-between gap-1.5">
                  <span className="rounded-md bg-[#f4e2c2] px-2 py-0.5 text-[10.5px] font-extrabold text-[#4a3529]">
                    ঘোষণা {toBn(ann.slot)}
                  </span>
                  {verified && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-extrabold ${
                        ann.isTrue
                          ? 'bg-[#166534] text-white'
                          : 'bg-[#991b1b] text-white'
                      }`}
                    >
                      {ann.isTrue ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                      <span>{ann.isTrue ? 'সত্য' : 'মিথ্যা'}</span>
                    </span>
                  )}
                </div>
                <p
                  className={`${
                    compact ? 'text-[13px]' : 'text-[13.5px] sm:text-[15px]'
                  } min-h-[2.4rem] font-semibold leading-snug`}
                >
                  {shownText}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {canActivateKeenHearing && !autoVerifiedByKeenHearing && onActivateKeenHearing && (
        <div className="pt-0.5">
          <button
            type="button"
            onClick={onActivateKeenHearing}
            className="game-btn flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#b45309] px-4 py-2 font-display text-sm font-bold text-[#fff8ee] sm:w-auto sm:text-base"
          >
            <SpecialPowerIcon powerId="paka_kan" className="h-5 w-5 shrink-0" />
            <span>পাকা কান ব্যবহার করুন (USE KEEN HEARING)</span>
          </button>
        </div>
      )}
    </div>
  );
};
