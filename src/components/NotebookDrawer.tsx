import React from 'react';
import { BookOpen, CheckCircle2, X, XCircle } from 'lucide-react';
import { EVENTS, formatMoney, ITEMS, RoundRecord, SPECIAL_POWERS, toBn } from '../types/game';
import { EventIcon, ItemIcon } from './ItemIcon';
import { marketAudio } from '../utils/audio';
import { getPlayerCalculationLines } from '../utils/gameLogic';

interface NotebookDrawerProps {
  open: boolean;
  history: RoundRecord[];
  onClose: () => void;
}

export const NotebookDrawer: React.FC<NotebookDrawerProps> = ({
  open,
  history,
  onClose,
}) => {
  if (!open) return null;
  const lastThree = history.slice(-3).reverse();

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-label="বাজারের খাতা"
      onClick={onClose}
    >
      <div
        className="anim-modal market-scroll flex h-full w-full max-w-md flex-col border-l-4 border-[#2b1f1a] bg-[#fff7e8] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b-2 border-[#2b1f1a] bg-[#f4e2c2] px-4 py-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-[#6e4128]" />
            <div>
              <h2 className="font-display text-xl font-bold leading-none text-[#2b1f1a]">
                বাজারের খাতা
              </h2>
              <p className="text-xs text-[#6b4f3f]">শেষ ৩ রাউন্ডের বাজার রিপোর্ট ও হিসাব</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              marketAudio.playClick();
              onClose();
            }}
            aria-label="খাতা বন্ধ করুন"
            className="game-btn flex h-10 w-10 items-center justify-center rounded-xl bg-[#fff8ee] text-[#2b1f1a]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="market-scroll flex-1 space-y-4 overflow-y-auto p-4">
          {lastThree.length === 0 ? (
            <div className="rounded-xl border-2 border-dashed border-[#2b1f1a]/25 bg-[#fffdf7] p-6 text-center text-sm text-[#6b4f3f]">
              এখনও কোনো রাউন্ড শেষ হয়নি। প্রথম রাউন্ড শেষ হলেই এখানে সব হিসাব লেখা থাকবে!
            </div>
          ) : (
            lastThree.map((rec) => {
              const ev = EVENTS[rec.event];
              return (
                <div
                  key={rec.round}
                  className="rounded-xl border-2 border-[#2b1f1a] bg-[#fffdf8] p-3 shadow-[0_3px_0_rgba(43,31,26,0.2)]"
                >
                  <div className="mb-1.5 flex items-center justify-between border-b border-[#2b1f1a]/15 pb-2">
                    <span className="font-display text-lg font-bold text-[#2b1f1a] tabular-nums">
                      রাউন্ড {toBn(rec.round)}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5c4334]">
                      <EventIcon eventId={rec.event} className="h-4 w-4" />
                      <span>
                        {ev.name}
                        {rec.blockedItem ? ` (${ITEMS[rec.blockedItem].name})` : ''}
                      </span>
                    </span>
                  </div>

                  {/* Active vs Inactive Market Report */}
                  <div className="mb-2 space-y-1 rounded-lg bg-[#f7ebd4]/80 p-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5 font-bold text-[#14532d]">
                      <span>★ চালু:</span>
                      {rec.activeItems.map((id) => (
                        <span key={id} className="inline-flex items-center gap-0.5">
                          <ItemIcon itemId={id} className="h-3.5 w-3.5" />
                          <span>{ITEMS[id].name}</span>
                        </span>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[#991b1b]">
                      <span>✕ নিষ্ক্রিয়:</span>
                      {rec.inactiveItems.map((id) => (
                        <span key={id}>{ITEMS[id].name}</span>
                      ))}
                    </div>
                    {rec.activatedBonusItems.length > 0 && (
                      <div className="font-bold text-[#a16207]">
                        ✦ বোনাস চালু:{' '}
                        {rec.activatedBonusItems
                          .map(
                            (b) =>
                              `${ITEMS[b.itemId].name} (${b.kind === 'double_profit' ? '২× ঘোষণা বোনাস' : '+৫০% সুযোগ বোনাস'})`
                          )
                          .join(', ')}
                      </div>
                    )}
                  </div>

                  {/* Announcement Truth Log */}
                  {rec.announcements.length > 0 && (
                    <div className="mb-2 space-y-1">
                      {rec.announcements.map((ann) => (
                        <div
                          key={ann.id}
                          className={`flex items-start gap-1.5 rounded-lg border px-2 py-1 text-[10.5px] leading-snug ${
                            ann.isTrue
                              ? 'border-[#166534]/35 bg-[#dcfce7]/70 text-[#14532d]'
                              : 'border-[#991b1b]/30 bg-[#fee2e2]/70 text-[#7f1d1d]'
                          }`}
                        >
                          {ann.isTrue ? (
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          )}
                          <div>
                            <strong>
                              ঘোষণা {toBn(ann.slot)}: {ann.isTrue ? 'সত্য' : 'মিথ্যা'} —{' '}
                            </strong>
                            {ann.text}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Results table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#2b1f1a]/15 text-[#6b4f3f]">
                          <th className="py-1 font-semibold">দোকানদার</th>
                          <th className="py-1 font-semibold">বাছাই</th>
                          <th className="py-1 text-right font-semibold">খরচ</th>
                          <th className="py-1 text-right font-semibold">নিট</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rec.results.map((r) => (
                          <tr key={r.playerId} className="border-b border-[#2b1f1a]/10 last:border-b-0">
                            <td className="py-1.5 font-semibold text-[#2b1f1a]">
                              <div>
                                {r.name}
                                {r.bluffed && (
                                  <span className="ml-1 text-[10px] font-bold text-[#b91c1c]">
                                    (ব্লাফ)
                                  </span>
                                )}
                              </div>
                              {(r.switchedByDalal || r.recharged) && (
                                <div className="mt-0.5 flex flex-wrap gap-1 text-[9.5px] font-bold">
                                  {r.switchedByDalal && (
                                    <span className="text-[#6d28d9]">দালাল</span>
                                  )}
                                  {r.recharged && (
                                    <span className="text-[#b45309]">রিচার্জ!</span>
                                  )}
                                </div>
                              )}
                              <div className="mt-0.5 space-y-0.5 text-[9.5px] font-normal text-[#4a3529] tabular-nums">
                                {getPlayerCalculationLines(r)
                                  .filter((line) => line.key !== 'final_received' && line.key !== 'investment')
                                  .map((line) => (
                                    <div
                                      key={line.key}
                                      className={`flex items-center justify-between gap-2 ${
                                        line.tone === 'multiplier'
                                          ? 'font-bold text-[#92400e]'
                                          : line.tone === 'positive'
                                            ? 'font-semibold text-[#0f766e]'
                                            : line.tone === 'negative'
                                              ? 'font-semibold text-[#b91c1c]'
                                              : 'text-[#4a3529]'
                                      }`}
                                    >
                                      <span>{line.label}</span>
                                      <span>{line.value}</span>
                                    </div>
                                  ))}
                                <div className="text-[#6b4f3f]">
                                  ব্যালেন্স {formatMoney(r.coinsAfter)}
                                </div>
                              </div>
                            </td>
                            <td className="py-1.5">
                              <span className="inline-flex items-center gap-1 font-semibold text-[#2b1f1a]">
                                <ItemIcon itemId={r.pick} className="h-4 w-4" />
                                <span className={!r.isActive ? 'text-[#991b1b] line-through' : ''}>
                                  {ITEMS[r.pick].name}
                                </span>
                              </span>
                            </td>
                            <td className="py-1.5 text-right text-[#6b4f3f] tabular-nums">
                              {formatMoney(r.investmentCost)}
                            </td>
                            <td
                              className={`py-1.5 text-right font-bold tabular-nums ${
                                r.finalAwardedPoints > 0
                                  ? 'text-[#0f766e]'
                                  : r.finalAwardedPoints < 0
                                    ? 'text-[#b91c1c]'
                                    : 'text-[#5c4334]'
                              }`}
                            >
                              {r.finalAwardedPoints > 0
                                ? `+${formatMoney(r.finalAwardedPoints)}`
                                : formatMoney(r.finalAwardedPoints)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {rec.refillLeaderId && rec.refillSpecialPowerId && (
                    <div className="mt-2 rounded-lg bg-[#fef9c3] px-2 py-1 text-[11px] font-bold text-[#713f12]">
                      ★ রাউন্ড ৫ লিডার বোনাস: {SPECIAL_POWERS[rec.refillSpecialPowerId].name} রিফিল হয়েছে!
                    </div>
                  )}

                  {rec.powerLogs.length > 0 && (
                    <div className="mt-2 space-y-1 border-t border-[#2b1f1a]/10 pt-2 text-[11px] text-[#5c4334]">
                      {rec.powerLogs.map((log, i) => (
                        <div key={i}>• {log.description}</div>
                      ))}
                    </div>
                  )}

                  {rec.transactions && rec.transactions.length > 0 && (
                    <details className="mt-2 rounded-lg border border-[#2b1f1a]/15 bg-[#f7ebd4]/55 p-2 text-[10.5px] text-[#4a3529]">
                      <summary className="cursor-pointer font-bold text-[#2b1f1a]">
                        লেনদেনের বিস্তারিত ({toBn(rec.transactions.length)}টি)
                      </summary>
                      <div className="mt-1.5 space-y-1">
                        {rec.transactions.map((tx) => (
                          <div key={tx.id} className="border-t border-[#2b1f1a]/10 pt-1 tabular-nums">
                            <div>• {tx.description}</div>
                            <div className="text-[9.5px] text-[#6b4f3f]">
                              মূল: {formatMoney(tx.originalAmount)}
                              {tx.percentageApplied !== null ? ` · ${toBn(tx.percentageApplied)}%` : ''}
                              {' · '}ট্রান্সফার: {formatMoney(tx.amountTransferred)}
                              {' · '}বাকি: {formatMoney(tx.remainingAmount)}
                              {tx.finalBalance !== null ? ` · ব্যালেন্স: ${formatMoney(tx.finalBalance)}` : ''}
                            </div>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
