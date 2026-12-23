import React, { useEffect, useMemo, useState } from 'react';
import { formatMoney, ItemId, PlayerId, RoundPlayerResult } from '../types/game';
import { CoinIcon, ItemIcon } from './ItemIcon';

interface CustomerCrowdProps {
  results: RoundPlayerResult[];
  activeItems: ItemId[];
  onCoinBurst?: (playerId: PlayerId, amount: number) => void;
}

const SHIRT_COLORS = ['#2563EB', '#EC4899', '#16A34A', '#9333EA', '#EA580C', '#0891B2'];

function getCrowdSize(r: RoundPlayerResult): number {
  if (!r.isActive) return 0;
  if (r.attractionTriggered && r.attractionBonus > 0) return 6;
  if (r.exclusiveBonus) return 5;
  if (r.redirectedLoss > 0) return 1;
  if (r.sellersCount === 2) return 3;
  if (r.sellersCount === 3) return 2;
  return 1;
}

const CuteCustomer: React.FC<{
  shirt: string;
  walking: boolean;
  facingLeft: boolean;
  holdingItem: ItemId | null;
}> = ({ shirt, walking, facingLeft, holdingItem }) => {
  return (
    <div
      className="relative flex flex-col items-center"
      style={{ transform: facingLeft ? 'scaleX(-1)' : 'scaleX(1)' }}
    >
      {holdingItem && (
        <div
          className="anim-bubble absolute -top-2 -right-2.5 z-10 flex h-5 w-5 items-center justify-center rounded-full border border-[#2b1f1a] bg-[#fffdf7] shadow-sm sm:h-6 sm:w-6"
          style={{ transform: facingLeft ? 'scaleX(-1)' : 'scaleX(1)' }}
        >
          <ItemIcon itemId={holdingItem} className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        </div>
      )}
      <svg
        viewBox="0 0 36 48"
        className={`h-8 w-6 sm:h-11 sm:w-8 ${walking ? 'anim-step' : ''}`}
        aria-hidden="true"
      >
        <ellipse cx="18" cy="45" rx="9" ry="2.6" fill="rgba(43,31,26,0.22)" />
        <line x1="14" y1="34" x2="12" y2="44" stroke="#2B1F1A" strokeWidth="3.2" strokeLinecap="round" />
        <line x1="22" y1="34" x2="24" y2="44" stroke="#2B1F1A" strokeWidth="3.2" strokeLinecap="round" />
        <rect x="9" y="19" width="18" height="16" rx="6" fill={shirt} stroke="#2B1F1A" strokeWidth="2.2" />
        <circle cx="18" cy="11.5" r="8.2" fill="#F2C49A" stroke="#2B1F1A" strokeWidth="2.2" />
        <path d="M10 10c0-6 16-6 16 0Z" fill="#2B1F1A" />
        <circle cx="21.5" cy="12" r="1.3" fill="#2B1F1A" />
        <path d="M19 15.2c1.5.8 3 .5 3.6-.3" fill="none" stroke="#2B1F1A" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    </div>
  );
};

export const CustomerCrowd: React.FC<CustomerCrowdProps> = ({
  results,
  onCoinBurst,
}) => {
  // Stages: 'enter' -> 'walk_in' -> 'redirect' (customers visibly turn & walk to magnet shop!) -> 'buy' -> 'walk_out'
  const [stage, setStage] = useState<'enter' | 'walk_in' | 'redirect' | 'buy' | 'walk_out'>('enter');

  const attractorIndices = useMemo(
    () =>
      results
        .map((r, i) => (r.attractionTriggered && r.attractionBonus > 0 ? i : -1))
        .filter((i) => i >= 0),
    [results]
  );

  const hasAttraction = attractorIndices.length > 0;

  // Redirected roving customers that visibly switch lanes across the 5 shops toward the attractor!
  const redirectedWalkers = useMemo(() => {
    if (!hasAttraction) return [] as { id: string; fromIdx: number; toIdx: number; shirt: string; item: ItemId }[];
    const list: { id: string; fromIdx: number; toIdx: number; shirt: string; item: ItemId }[] = [];
    results.forEach((r, idx) => {
      if (r.redirectedLoss > 0) {
        const toIdx = attractorIndices[list.length % attractorIndices.length];
        list.push({
          id: `redir-${r.playerId}-a`,
          fromIdx: idx,
          toIdx,
          shirt: SHIRT_COLORS[idx % SHIRT_COLORS.length],
          item: results[toIdx].pick,
        });
        if (r.redirectedLoss >= 10) {
          const toIdx2 = attractorIndices[(list.length + 1) % attractorIndices.length];
          list.push({
            id: `redir-${r.playerId}-b`,
            fromIdx: idx,
            toIdx: toIdx2,
            shirt: SHIRT_COLORS[(idx + 2) % SHIRT_COLORS.length],
            item: results[toIdx2].pick,
          });
        }
      }
    });
    return list;
  }, [attractorIndices, hasAttraction, results]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setStage('walk_in');
    });

    const tRedir = window.setTimeout(() => {
      if (hasAttraction) setStage('redirect');
    }, 850);

    const tBuy = window.setTimeout(() => {
      setStage('buy');
      results.forEach((r) => {
        if (r.grossEarnings > 0 && onCoinBurst) {
          onCoinBurst(r.playerId, r.finalAwardedPoints);
        }
      });
    }, hasAttraction ? 1850 : 1200);

    const tOut = window.setTimeout(() => {
      setStage('walk_out');
    }, hasAttraction ? 3350 : 2650);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(tRedir);
      window.clearTimeout(tBuy);
      window.clearTimeout(tOut);
    };
  }, [hasAttraction, onCoinBurst, results]);

  const crowds = useMemo(
    () =>
      results.map((r, pIdx) => {
        const size = getCrowdSize(r);
        const customers = Array.from({ length: size }, (_, cIdx) => {
          const fromLeft = (pIdx + cIdx) % 2 === 0;
          const spread = size === 1 ? 0 : (cIdx - (size - 1) / 2) * (size >= 5 ? 10 : 14);
          return {
            id: `${r.playerId}-${cIdx}`,
            fromLeft,
            spread,
            shirt: SHIRT_COLORS[(pIdx * 2 + cIdx) % SHIRT_COLORS.length],
            zRow: cIdx % 2,
          };
        });
        return { result: r, customers };
      }),
    [results]
  );

  return (
    <div
      className="pointer-events-none relative mx-auto grid w-full max-w-5xl grid-cols-5 gap-1 sm:gap-3 lg:max-w-[1280px] xl:max-w-[1440px] 2xl:max-w-[1680px]"
      aria-label="ক্রেতাদের ভিড়"
    >
      {/* Cross-shop redirected customers visibly changing direction toward Customer Attraction shop! */}
      {redirectedWalkers.map((w) => {
        const startLeftPct = (w.fromIdx + 0.5) * 20;
        const targetLeftPct = (w.toIdx + 0.5) * 20;
        const currentLeftPct =
          stage === 'enter' || stage === 'walk_in' ? startLeftPct : targetLeftPct;
        const facingLeft = targetLeftPct < startLeftPct;
        return (
          <div
            key={w.id}
            className="absolute bottom-1 z-30 -translate-x-1/2 transition-[left,opacity] duration-900 ease-in-out"
            style={{
              left: `${currentLeftPct}%`,
              opacity: stage === 'walk_out' ? 0 : stage === 'enter' ? 0 : 1,
            }}
          >
            <CuteCustomer
              shirt={w.shirt}
              walking={stage !== 'buy'}
              facingLeft={facingLeft}
              holdingItem={stage === 'buy' || stage === 'walk_out' ? w.item : null}
            />
          </div>
        );
      })}

      {crowds.map(({ result, customers }) => (
        <div
          key={result.playerId}
          className="relative flex h-14 items-end justify-center overflow-visible sm:h-16"
        >
          {/* Ground lane line */}
          <div
            className={`absolute inset-x-0.5 bottom-0 h-2 rounded-full ${
              result.attractionTriggered && result.attractionBonus > 0
                ? 'bg-[#0f766e]/55 ring-2 ring-[#facc15]'
                : 'bg-[#2b1f1a]/18'
            }`}
          />

          {/* Inactive shop label */}
          {!result.isActive && (
            <div className="mb-2.5 rounded-md bg-[#7f1d1d]/90 px-1.5 py-0.5 text-[11px] font-bold text-[#fee2e2] shadow sm:text-xs">
              বিক্রি নেই
            </div>
          )}

          {/* Solo Market Bonus badge */}
          {result.exclusiveBonus && stage === 'buy' && (
            <div className="anim-bubble absolute -top-5 z-40 rounded-lg border-2 border-[#2b1f1a] bg-[#facc15] px-1.5 py-0.5 text-[10px] font-extrabold text-[#2b1f1a] shadow sm:text-xs whitespace-nowrap">
              একা: ×{result.soloMultiplier} বোনাস!
            </div>
          )}

          {/* Customer Attraction bonus badge */}
          {result.attractionTriggered && result.attractionBonus > 0 && stage === 'buy' && (
            <div className="anim-bubble absolute -top-11 z-40 rounded-lg border-2 border-[#2b1f1a] bg-[#ccfbf1] px-1.5 py-0.5 text-[10px] font-extrabold text-[#0f766e] shadow sm:text-xs whitespace-nowrap">
              +{formatMoney(result.attractionBonus)} আকর্ষণ!
            </div>
          )}

          {/* Coins flying up during 'buy' */}
          {stage === 'buy' && result.grossEarnings > 0 && (
            <>
              <div className="anim-coin-arc absolute bottom-6 left-1/2 z-30">
                <CoinIcon className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              {(result.exclusiveBonus || result.attractionBonus > 0) && (
                <>
                  <div
                    className="anim-coin-arc absolute bottom-6 left-[34%] z-30"
                    style={{ animationDelay: '0.14s' }}
                  >
                    <CoinIcon className="h-4 w-4 sm:h-5 sm:w-5" />
                  </div>
                  <div
                    className="anim-coin-arc absolute bottom-6 left-[66%] z-30"
                    style={{ animationDelay: '0.26s' }}
                  >
                    <CoinIcon className="h-4 w-4 sm:h-5 sm:w-5" />
                  </div>
                </>
              )}
            </>
          )}

          {/* Local customers */}
          {customers.map((c) => {
            const enterX = c.fromLeft ? -72 : 72;
            const exitX = c.fromLeft ? -90 : 90;
            const translateX =
              stage === 'enter'
                ? `${enterX}px`
                : stage === 'walk_in' || stage === 'redirect' || stage === 'buy'
                  ? `${c.spread}px`
                  : `${exitX}px`;

            const facingLeft =
              stage === 'enter' || stage === 'walk_in'
                ? !c.fromLeft
                : stage === 'walk_out'
                  ? c.fromLeft
                  : !c.fromLeft;

            return (
              <div
                key={c.id}
                className="absolute bottom-0.5 transition-[transform,opacity] duration-900 ease-in-out"
                style={{
                  transform: `translateX(${translateX})`,
                  opacity: stage === 'enter' ? 0.25 : stage === 'walk_out' ? 0 : 1,
                  zIndex: c.zRow === 0 ? 2 : 3,
                }}
              >
                <div
                  style={{
                    transform: `translateY(${c.zRow === 0 ? '-4px' : '0px'})`,
                  }}
                >
                  <CuteCustomer
                    shirt={c.shirt}
                    walking={stage !== 'buy'}
                    facingLeft={facingLeft}
                    holdingItem={stage === 'enter' || stage === 'walk_in' || stage === 'redirect' ? null : result.pick}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
};
