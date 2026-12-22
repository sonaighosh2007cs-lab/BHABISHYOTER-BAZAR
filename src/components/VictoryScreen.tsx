import React, { useMemo } from 'react';
import { Home, RotateCcw, Trophy } from 'lucide-react';
import { formatMoney, PlayerGender, PlayerState, RoundRecord, toBn } from '../types/game';
import { getLeaderboard } from '../utils/gameLogic';
import { CharacterAvatar } from './CharacterAvatar';
import { marketAudio } from '../utils/audio';

interface VictoryScreenProps {
  players: PlayerState[];
  history: RoundRecord[];
  gender: PlayerGender;
  onReplay: () => void;
  onMainMenu: () => void;
}

export const VictoryScreen: React.FC<VictoryScreenProps> = ({
  players,
  history,
  gender,
  onReplay,
  onMainMenu,
}) => {
  const { sorted, winners, isDraw } = useMemo(() => getLeaderboard(players), [players]);
  const playerWon = winners.some((w) => w.id === 'player');

  const petals = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        left: `${(i * 13 + 4) % 98}%`,
        delay: `${(i * 0.28) % 3.6}s`,
        duration: `${4.2 + (i % 4) * 1.1}s`,
        color: i % 3 === 0 ? '#F59E0B' : i % 3 === 1 ? '#F97316' : '#FACC15',
        size: 10 + (i % 3) * 5,
      })),
    []
  );

  // Count how many times each player successfully bluffed on an active profitable round
  const bluffWins = useMemo(() => {
    const map: Record<string, number> = {};
    players.forEach((p) => (map[p.id] = 0));
    history.forEach((rec) => {
      rec.results.forEach((r) => {
        if (r.bluffed && r.isActive && r.netDelta > 0) {
          map[r.playerId] = (map[r.playerId] ?? 0) + 1;
        }
      });
    });
    return map;
  }, [history, players]);

  const titleText = isDraw
    ? 'জমজমাট ড্র!'
    : playerWon
      ? 'দারুণ জয়! আপনি সেরা মহাজন!'
      : `${winners[0].name} জিতে গেছেন!`;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center overflow-hidden bg-black/50 p-3 sm:p-5">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {petals.map((pt, idx) => (
          <span
            key={idx}
            className="anim-petal absolute top-0 block rounded-full border border-[#2b1f1a]/25"
            style={{
              left: pt.left,
              width: `${pt.size}px`,
              height: `${pt.size * 0.65}px`,
              backgroundColor: pt.color,
              animationDelay: pt.delay,
              animationDuration: pt.duration,
            }}
          />
        ))}
      </div>

      <div className="board-card anim-modal market-scroll relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-y-auto rounded-2xl p-4 sm:p-6">
        <div className="mb-4 text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#2b1f1a] bg-[#facc15] shadow-[0_3px_0_#2b1f1a]">
            <Trophy className="h-7 w-7 text-[#2b1f1a]" />
          </div>
          <h2 className="font-display text-2xl font-extrabold text-[#2b1f1a] sm:text-4xl">
            {titleText}
          </h2>
          <p className="mt-1 text-sm text-[#6b4f3f]">
            {isDraw
              ? `সর্বোচ্চ ${formatMoney(sorted[0].coins)} নিয়ে যৌথভাবে প্রথম!`
              : '৮ রাউন্ড শেষে নতুনগঞ্জের চূড়ান্ত ফলাফল'}
          </p>
        </div>

        {/* 5 Characters Celebration Row */}
        <div className="mb-4 grid grid-cols-5 items-end gap-1.5 rounded-xl border-2 border-[#2b1f1a]/15 bg-[#f7ebd4] px-2 pt-3 pb-2">
          {sorted.map((p, idx) => {
            const isTop = winners.some((w) => w.id === p.id);
            const rank = sorted.findIndex((other) => Math.abs(other.coins - p.coins) < 0.005) + 1;
            return (
              <div key={p.id} className="flex flex-col items-center text-center">
                <div className="mb-1 text-[11px] font-bold text-[#6b4f3f] tabular-nums sm:text-xs">
                  {isTop ? '১ম' : `${toBn(rank)}য়`}
                </div>
                <div className={isTop ? 'h-20 w-16 sm:h-24 sm:w-20' : 'h-16 w-14 sm:h-20 sm:w-16'}>
                  <CharacterAvatar
                    id={p.id}
                    gender={gender}
                    mood={isTop ? 'happy' : idx === sorted.length - 1 ? 'sad' : 'surprised'}
                    className="h-full w-full"
                  />
                </div>
                <div className="mt-0.5 truncate font-display text-xs font-bold text-[#2b1f1a] sm:text-sm">
                  {p.name}
                </div>
                <div className="text-[11px] font-extrabold text-[#0f766e] tabular-nums sm:text-xs">
                  {formatMoney(p.coins)}
                </div>
              </div>
            );
          })}
        </div>

        {/* Compact Score Table */}
        <div className="mb-5 overflow-x-auto rounded-xl border-2 border-[#2b1f1a]/15 bg-[#fffdf8]">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b-2 border-[#2b1f1a]/15 bg-[#f4e2c2]/60 text-[#4a3529]">
              <tr>
                <th className="px-3 py-2 font-bold">স্থান</th>
                <th className="px-3 py-2 font-bold">দোকানদার</th>
                <th className="px-3 py-2 text-center font-bold">সফল ব্লাফ</th>
                <th className="px-3 py-2 text-right font-bold">মোট ব্যালেন্স</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((p) => {
                const rank = sorted.findIndex((other) => Math.abs(other.coins - p.coins) < 0.005) + 1;
                return (
                  <tr key={p.id} className="border-b border-[#2b1f1a]/10 last:border-b-0">
                    <td className="px-3 py-2 font-bold tabular-nums">{toBn(rank)}</td>
                    <td className="px-3 py-2 font-semibold text-[#2b1f1a]">{p.name}</td>
                    <td className="px-3 py-2 text-center tabular-nums text-[#5c4334]">
                      {toBn(bluffWins[p.id] ?? 0)} বার
                    </td>
                    <td className="px-3 py-2 text-right font-display text-base font-bold text-[#0f766e] tabular-nums">
                      {formatMoney(p.coins)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => {
              marketAudio.playClick();
              onMainMenu();
            }}
            className="game-btn flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#f4e2c2] px-6 py-2.5 text-base font-bold text-[#2b1f1a]"
          >
            <Home className="h-5 w-5" />
            <span>মূল মেনু</span>
          </button>
          <button
            type="button"
            onClick={() => {
              marketAudio.playPower();
              onReplay();
            }}
            className="game-btn flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#0f766e] px-8 py-2.5 font-display text-lg font-bold text-[#fff8ee]"
          >
            <RotateCcw className="h-5 w-5" />
            <span>আবার খেলুন</span>
          </button>
        </div>
      </div>
    </div>
  );
};
