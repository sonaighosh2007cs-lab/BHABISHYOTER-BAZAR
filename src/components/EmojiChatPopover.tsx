import React from 'react';
import { X } from 'lucide-react';
import { EMOJI_OPTIONS, EmojiOption, QUICK_MESSAGES, toBn } from '../types/game';
import { marketAudio } from '../utils/audio';

interface EmojiChatPopoverProps {
  open: boolean;
  cooldownSec: number;
  onSelectEmoji: (opt: EmojiOption) => void;
  onSelectMessage: (msg: string) => void;
  onClose: () => void;
}

export const EmojiChatPopover: React.FC<EmojiChatPopoverProps> = ({
  open,
  cooldownSec,
  onSelectEmoji,
  onSelectMessage,
  onClose,
}) => {
  if (!open) return null;
  const onCooldown = cooldownSec > 0;

  return (
    <div
      className="board-card anim-bubble fixed bottom-24 left-3 z-50 w-[min(92vw,310px)] rounded-2xl p-3 sm:bottom-auto sm:top-1/2 sm:left-6 sm:-translate-y-1/2"
      role="dialog"
      aria-label="ইমোজি ও কুইক চ্যাট"
    >
      <div className="mb-2 flex items-center justify-between border-b border-[#2b1f1a]/15 pb-1.5">
        <div className="font-display text-sm font-bold text-[#2b1f1a]">
          ইমোজি ও কুইক চ্যাট
          {onCooldown && (
            <span className="ml-2 text-xs font-semibold text-[#b45309] tabular-nums">
              ({toBn(cooldownSec)} সে.)
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            marketAudio.playClick();
            onClose();
          }}
          aria-label="বন্ধ করুন"
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#2b1f1a]/25 bg-[#f4e2c2] text-[#2b1f1a]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 5 Emoji Buttons */}
      <div className="mb-2.5 grid grid-cols-5 gap-1.5">
        {EMOJI_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            disabled={onCooldown}
            onClick={() => onSelectEmoji(opt)}
            className="game-btn flex min-h-[54px] flex-col items-center justify-center rounded-xl bg-[#fffdf7] px-1 py-1 text-center"
          >
            <span className="text-xl leading-none" aria-hidden="true">
              {opt.emoji}
            </span>
            <span className="mt-1 text-[10px] font-bold leading-none text-[#2b1f1a]">
              {opt.label}
            </span>
          </button>
        ))}
      </div>

      {/* 6 Quick Bengali Messages */}
      <div className="grid grid-cols-1 gap-1.5">
        {QUICK_MESSAGES.map((msg) => (
          <button
            key={msg}
            type="button"
            disabled={onCooldown}
            onClick={() => onSelectMessage(msg)}
            className="game-btn min-h-[38px] rounded-xl bg-[#f7ebd4] px-3 py-1.5 text-left text-xs font-semibold text-[#2b1f1a] hover:bg-[#fef3c7]"
          >
            {msg}
          </button>
        ))}
      </div>
    </div>
  );
};
