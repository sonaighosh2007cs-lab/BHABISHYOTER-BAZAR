import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Clock,
  Crown,
  Home,
  Maximize2,
  Megaphone,
  Minimize2,
  Settings,
  Smile,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  BASIC_POWERS,
  calculateThiefStealFromPaise,
  EmojiOption,
  EventId,
  FinancialTransaction,
  formatMoney,
  fromPaise,
  GameSettings,
  getBasicPowerCooldownRemaining,
  getEffectiveNormalProfit,
  getSpecialPowerStatus,
  isBasicPowerAvailable,
  ITEM_ORDER,
  ItemId,
  ITEMS,
  MarketAnnouncement,
  MarketIntelReport,
  PICK_TIMER_SECONDS,
  PlayerId,
  PlayerSetup,
  PlayerState,
  POST_LOCK_TIMER_SECONDS,
  PowerLogEntry,
  RoundPhase,
  RoundRecord,
  roundMoney,
  Rumour,
  SPECIAL_POWER_STATUS_LABELS,
  SPECIAL_POWERS,
  SpecialPowerId,
  toBn,
  toPaise,
  TOTAL_ROUNDS,
} from '../types/game';
import {
  commitRoundRecordOnce,
  countSellers,
  createInitialPlayers,
  evaluateRound5LeaderBonus,
  formatSellerLabel,
  generateGameDemandSchedule,
  getAffordableItems,
  getAnnouncerIntel,
  getAvailablePowerTargets,
  getMarketIntelligenceIntel,
  getPlayerCalculationLines,
  makeCustomFalseRumour,
  makePowerFakeRumour,
  pickRoundEvent,
  resolveRoundEnd,
} from '../utils/gameLogic';
import { generateRoundAnnouncements } from '../utils/announcements';
import { voiceEngine } from '../utils/voice';
import { useFullscreen } from '../utils/fullscreen';
import {
  aiChooseClaim,
  aiChooseSecretPick,
  aiDecideActiveSpecialPower,
  aiDecideBasicPower,
  aiDecideDalalSwitch,
  getAIOutcomeReaction,
  PublicGameSnapshot,
} from '../utils/ai';
import { marketAudio } from '../utils/audio';
import {
  pickInitialSeason,
  pickNextWeather,
  SeasonId,
  SEASONS,
  WeatherId,
  WEATHERS,
} from '../utils/weather';
import { TownScene } from './TownScene';
import { CharacterAvatar } from './CharacterAvatar';
import { BasicPowerIcon, EventIcon, ItemIcon, SpecialPowerIcon } from './ItemIcon';
import { NotebookDrawer } from './NotebookDrawer';
import { CustomerCrowd } from './CustomerCrowd';
import { EmojiChatPopover } from './EmojiChatPopover';
import { AnnouncementBoard } from './AnnouncementBoard';

interface GameBoardProps {
  setup: PlayerSetup;
  settings: GameSettings;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onExitToMenu: () => void;
  onGameComplete: (players: PlayerState[], history: RoundRecord[]) => void;
}

const AI_IDS: Exclude<PlayerId, 'player'>[] = ['ratanda', 'mitali', 'bablu', 'gopal'];

const EMPTY_DELTAS: Record<PlayerId, number> = {
  player: 0,
  ratanda: 0,
  mitali: 0,
  bablu: 0,
  gopal: 0,
};

const EMPTY_BUBBLES: Record<PlayerId, string | null> = {
  player: null,
  ratanda: null,
  mitali: null,
  bablu: null,
  gopal: null,
};

const AI_EMOJI_REPLIES: Record<
  Exclude<PlayerId, 'player'>,
  { mood: PlayerState['mood']; text: string }[]
> = {
  ratanda: [
    { mood: 'laugh', text: '😂 হা হা, ভালো বলেছ!' },
    { mood: 'thinking', text: 'হুঁ, হিসাবটা কিন্তু মজার!' },
    { mood: 'happy', text: '😄 খেলা জমছে বেশ!' },
    { mood: 'surprised', text: '😲 ওরে বাবা!' },
  ],
  mitali: [
    { mood: 'laugh', text: '😂 আমার চাল ধরতে পারবে না!' },
    { mood: 'happy', text: '😄 ব্লাফিংয়ে আমি ওস্তাদ!' },
    { mood: 'surprised', text: '😲 সত্যি বলছ নাকি?' },
    { mood: 'angry', text: '😠 পরের বার বুঝবে!' },
  ],
  bablu: [
    { mood: 'laugh', text: '😂 হি হি, মজা লাগল!' },
    { mood: 'cry', text: '😭 আমারও কপাল খারাপ!' },
    { mood: 'surprised', text: '😲 ওরে বাপরে!' },
    { mood: 'happy', text: '😄 চলো, পরের রাউন্ডে দেখি!' },
  ],
  gopal: [
    { mood: 'happy', text: '😄 বড় ঝুঁকি, বড় খেলা!' },
    { mood: 'laugh', text: '😂 জমজমাট ব্যবসা হচ্ছে!' },
    { mood: 'surprised', text: '😲 বাহ, চমৎকার চাল!' },
    { mood: 'thinking', text: 'পরের রাউন্ডে হিসাব পাল্টে দেব!' },
  ],
};

function getDelayMs(speed: GameSettings['aiSpeed'], baseMs: number): number {
  if (speed === 'fast') return Math.round(baseMs * 0.45);
  if (speed === 'slow') return Math.round(baseMs * 1.45);
  return baseMs;
}

interface RefillBannerState {
  leader: PlayerState;
  tiedNames: string[];
  specialPowerId: SpecialPowerId;
}

export const GameBoard: React.FC<GameBoardProps> = ({
  setup,
  settings,
  onToggleMute,
  onOpenSettings,
  onExitToMenu,
  onGameComplete,
}) => {
  const { supported: fsSupported, isFullscreen, toggleFullscreen } = useFullscreen();
  const [round, setRound] = useState(1);
  const [phase, setPhase] = useState<RoundPhase>('EVENT');
  const [event, setEvent] = useState<EventId>('normal');
  const [season] = useState<SeasonId>(() => pickInitialSeason());
  const [weather, setWeather] = useState<WeatherId>('clear');
  const [activeItems, setActiveItems] = useState<ItemId[]>([]);
  const [blockedItem, setBlockedItem] = useState<ItemId | null>(null);
  const [rumours, setRumours] = useState<Rumour[]>([]);
  const [announcements, setAnnouncements] = useState<MarketAnnouncement[]>([]);
  const [doubleProfitItems, setDoubleProfitItems] = useState<ItemId[]>([]);
  const [opportunityBonusItems, setOpportunityBonusItems] = useState<ItemId[]>([]);
  const [players, setPlayers] = useState<PlayerState[]>(() => createInitialPlayers(setup));
  const [history, setHistory] = useState<RoundRecord[]>([]);
  const [powerLogs, setPowerLogs] = useState<PowerLogEntry[]>([]);
  const [stealDeltas, setStealDeltas] = useState<Record<PlayerId, number>>({ ...EMPTY_DELTAS });

  // UI Helpers
  const [notebookOpen, setNotebookOpen] = useState(false);
  const [announcementsOpen, setAnnouncementsOpen] = useState(false);
  const [hoveredItem, setHoveredItem] = useState<ItemId | null>(null);
  const [timer, setTimer] = useState(PICK_TIMER_SECONDS);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [powerMode, setPowerMode] = useState<'choose' | 'target' | 'item'>('choose');
  const [humanMarketIntel, setHumanMarketIntel] = useState<MarketIntelReport[]>([]);
  const [humanAnnouncerIntel, setHumanAnnouncerIntel] = useState<{
    round: number;
    activeItems: ItemId[];
    published: boolean;
  } | null>(null);
  const [customFalseText, setCustomFalseText] = useState('');
  const [postLockInfo, setPostLockInfo] = useState<{
    kind: 'goyenda' | 'dalal';
    targetName?: string;
    targetItem?: ItemId;
    blocked?: boolean;
    dalalCount?: number;
    playerItem?: ItemId;
  } | null>(null);
  const [refillState, setRefillState] = useState<RefillBannerState | null>(null);
  const [revealedIds, setRevealedIds] = useState<PlayerId[]>([]);
  const [floatingCoins, setFloatingCoins] = useState<Partial<Record<PlayerId, number>>>({});
  const [latestRecord, setLatestRecord] = useState<RoundRecord | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [chatCooldown, setChatCooldown] = useState(0);

  // Refs
  const timersRef = useRef<number[]>([]);
  const playersRef = useRef<PlayerState[]>(players);
  const historyRef = useRef<RoundRecord[]>(history);
  const eventRef = useRef<EventId>(event);
  const demandScheduleRef = useRef<Record<number, ItemId[]>>({});
  const privateIntelMapRef = useRef<Partial<Record<PlayerId, Record<number, ItemId[]>>>>({});
  const pendingNextRoundRumoursRef = useRef<Record<number, Rumour[]>>({});
  const activeItemsRef = useRef<ItemId[]>(activeItems);
  const rumoursRef = useRef<Rumour[]>(rumours);
  const announcementsRef = useRef<MarketAnnouncement[]>(announcements);
  const doubleProfitItemsRef = useRef<ItemId[]>(doubleProfitItems);
  const opportunityBonusItemsRef = useRef<ItemId[]>(opportunityBonusItems);
  const recentTemplateKeysRef = useRef<string[]>([]);
  const powerLogsRef = useRef<PowerLogEntry[]>(powerLogs);
  const stealDeltasRef = useRef<Record<PlayerId, number>>(stealDeltas);
  const pendingTransactionsRef = useRef<FinancialTransaction[]>([]);
  const roundRef = useRef<number>(round);
  const round5RefillDoneRef = useRef(false);
  const weatherHistoryRef = useRef<WeatherId[]>([]);
  const aiSpeedRef = useRef(settings.aiSpeed);
  const mountedRef = useRef(true);
  const pickLockedRef = useRef(false);
  const dalalDecisionLockedRef = useRef(false);
  const resolvedRoundsRef = useRef<Set<number>>(new Set());
  const appliedHistoryRoundsRef = useRef<Set<number>>(new Set());
  const stolenActorsThisRoundRef = useRef<Set<PlayerId>>(new Set());
  const customerDoneRef = useRef(false);
  const customerTimerRef = useRef<number | null>(null);
  const pendingSummaryRef = useRef<{
    players: PlayerState[];
    record: RoundRecord;
  } | null>(null);

  useEffect(() => {
    playersRef.current = players;
  }, [players]);
  useEffect(() => {
    historyRef.current = history;
  }, [history]);
  useEffect(() => {
    eventRef.current = event;
  }, [event]);
  useEffect(() => {
    activeItemsRef.current = activeItems;
  }, [activeItems]);
  useEffect(() => {
    rumoursRef.current = rumours;
  }, [rumours]);
  useEffect(() => {
    announcementsRef.current = announcements;
  }, [announcements]);
  useEffect(() => {
    doubleProfitItemsRef.current = doubleProfitItems;
  }, [doubleProfitItems]);
  useEffect(() => {
    opportunityBonusItemsRef.current = opportunityBonusItems;
  }, [opportunityBonusItems]);
  useEffect(() => {
    powerLogsRef.current = powerLogs;
  }, [powerLogs]);
  useEffect(() => {
    stealDeltasRef.current = stealDeltas;
  }, [stealDeltas]);
  useEffect(() => {
    roundRef.current = round;
  }, [round]);
  useEffect(() => {
    aiSpeedRef.current = settings.aiSpeed;
  }, [settings.aiSpeed]);

  // Automatic bubble speech removed: voice plays ONLY when the player selects an option (or on road bump NPC events).
  const prevBubblesRef = useRef<Record<PlayerId, string | null>>({ ...EMPTY_BUBBLES });
  useEffect(() => {
    if (phase === 'EVENT') {
      prevBubblesRef.current = { ...EMPTY_BUBBLES };
    }
  }, [phase]);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      if (mountedRef.current) fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const clearScheduled = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const ev = pickRoundEvent(1, []);
    const w1 = pickNextWeather(season, [], ev.event);
    const scheduleMap = generateGameDemandSchedule();
    demandScheduleRef.current = scheduleMap;
    privateIntelMapRef.current = {};
    pendingNextRoundRumoursRef.current = {};
    const hiddenDemand = scheduleMap[1];
    const annState = generateRoundAnnouncements({
      round: 1,
      activeItems: hiddenDemand,
      history: [],
      recentTemplateKeys: recentTemplateKeysRef.current,
    });
    recentTemplateKeysRef.current = [
      ...recentTemplateKeysRef.current,
      ...annState.announcements.map((a) => a.templateKey),
    ].slice(-12);
    weatherHistoryRef.current = [w1];
    activeItemsRef.current = hiddenDemand;
    announcementsRef.current = annState.announcements;
    doubleProfitItemsRef.current = annState.doubleProfitItems;
    opportunityBonusItemsRef.current = annState.opportunityBonusItems;
    setActiveItems(hiddenDemand);
    setAnnouncements(annState.announcements);
    setDoubleProfitItems(annState.doubleProfitItems);
    setOpportunityBonusItems(annState.opportunityBonusItems);
    setEvent(ev.event);
    setWeather(w1);
    setBlockedItem(null);
    setRumours([]);
    marketAudio.playEvent(ev.event);

    return () => {
      mountedRef.current = false;
      clearScheduled();
      voiceEngine.stopAll();
      marketAudio.setWeatherAmbience({ rainLevel: 0, windLevel: 0 });
    };
  }, [clearScheduled, season]);

  const flashNotice = useCallback(
    (msg: string, duration = 2700) => {
      setNoticeBanner(msg);
      schedule(() => {
        setNoticeBanner((curr) => (curr === msg ? null : curr));
      }, duration);
    },
    [schedule]
  );

  // Strict blind snapshot — NEVER includes activeItems or hidden picks!
  const buildPublicSnapshot = useCallback(
    (overrides?: Partial<PublicGameSnapshot>): PublicGameSnapshot => {
      const publicClaims: Record<PlayerId, ItemId | null> = {
        player: null,
        ratanda: null,
        mitali: null,
        bablu: null,
        gopal: null,
      };
      const publicCoins: Record<PlayerId, number> = {
        player: 50,
        ratanda: 50,
        mitali: 50,
        bablu: 50,
        gopal: 50,
      };
      const publicTotalEarned: Record<PlayerId, number> = {
        player: 0,
        ratanda: 0,
        mitali: 0,
        bablu: 0,
        gopal: 0,
      };
      playersRef.current.forEach((p) => {
        publicClaims[p.id] = p.claim;
        publicCoins[p.id] = Math.max(
          0,
          fromPaise(toPaise(p.coins) + toPaise(stealDeltasRef.current[p.id] ?? 0))
        );
        publicTotalEarned[p.id] = p.totalEarnedIncome ?? 0;
      });
      return {
        round: roundRef.current,
        event: eventRef.current,
        rumours: rumoursRef.current,
        history: historyRef.current,
        publicClaims,
        publicCoins,
        publicTotalEarned,
        ...overrides,
      };
    },
    []
  );

  // Strictly private snapshot for an AI owner:
  // Only an AI that MANUALLY activated Keen Hearing (paka_kan) this round sees verified announcements!
  const buildAISnapshot = useCallback(
    (ai: PlayerState): PublicGameSnapshot => {
      const hasActiveKeenHearing =
        ai.specialPower === 'paka_kan' &&
        ai.keenHearingActiveThisRound &&
        eventRef.current !== 'loadshedding';
      return buildPublicSnapshot({
        verifiedAnnouncements: hasActiveKeenHearing
          ? announcementsRef.current.map((a) => ({ claim: a.claim, isTrue: a.isTrue }))
          : null,
        privateMarketIntel: privateIntelMapRef.current[ai.id] ?? null,
      });
    },
    [buildPublicSnapshot]
  );

  const playerState = useMemo(
    () => players.find((p) => p.id === 'player') ?? players[0],
    [players]
  );

  // === PHASE TRANSITIONS ===

  const goToRumours = useCallback(() => {
    marketAudio.playRumour();
    setPhase('RUMOUR');
  }, []);

  const goToClaims = useCallback(() => {
    marketAudio.playClick();
    setPhase('CLAIM');
    setPlayers((prev) =>
      prev.map((p) => ({
        ...p,
        mood: p.isHuman ? 'thinking' : 'idle',
        bubbleText: null,
      }))
    );
  }, []);

  const startPowerPhase = useCallback(() => {
    setPowerMode('choose');
    setPhase('POWER');
    setPlayers((prev) => prev.map((p) => ({ ...p, mood: 'idle' })));
  }, []);

  // Player declares claim -> all 4 AIs declare one by one
  const handlePlayerClaim = useCallback(
    (itemId: ItemId) => {
      if (phase !== 'CLAIM' || aiBusy) return;
      marketAudio.playClaim();
      setAiBusy(true);

      const claimLine = `আমি আজ ${ITEMS[itemId].name} বিক্রি করব!`;
      voiceEngine.speak('player', claimLine, settings.gender, { interrupt: true });
      setPlayers((prev) =>
        prev.map((p) =>
          p.id === 'player'
            ? {
                ...p,
                claim: itemId,
                mood: 'idle',
                bubbleText: claimLine,
                bubbleTone: 'normal',
              }
            : p
        )
      );

      AI_IDS.forEach((aiId, idx) => {
        const delay = getDelayMs(aiSpeedRef.current, 580 + idx * 620);
        schedule(() => {
          const currentAi = playersRef.current.find((p) => p.id === aiId);
          if (!currentAi) return;
          const snap = buildAISnapshot(currentAi);
          const { claim, bubble } = aiChooseClaim(currentAi, snap);
          marketAudio.playClaim();
          setPlayers((prev) =>
            prev.map((p) =>
              p.id === aiId
                ? {
                    ...p,
                    claim,
                    mood: 'idle',
                    bubbleText: bubble,
                    bubbleTone: 'normal',
                  }
                : p
            )
          );
          if (idx === AI_IDS.length - 1) {
            schedule(() => {
              setAiBusy(false);
              startPowerPhase();
            }, getDelayMs(aiSpeedRef.current, 680));
          }
        }, delay);
      });
    },
    [aiBusy, buildAISnapshot, phase, schedule, settings.gender, startPowerPhase]
  );

  // Execute Basic Power: Thief (চোর) — countered by Special Power: Tala (তালা)!
  const executeSteal = useCallback(
    (actor: PlayerState, targetId: PlayerId) => {
      if (stolenActorsThisRoundRef.current.has(actor.id)) return;
      const target = playersRef.current.find((p) => p.id === targetId);
      if (!target) return;
      stolenActorsThisRoundRef.current.add(actor.id);

      const hasActiveTala =
        target.specialPower === 'tala' && target.specialPowerCharges > 0;
      const blocked = hasActiveTala && eventRef.current !== 'loadshedding';
      if (blocked) {
        marketAudio.playBlock();
        const log: PowerLogEntry = {
          actorId: actor.id,
          actorName: actor.name,
          powerKind: 'basic',
          powerId: 'chor',
          targetId,
          targetName: target.name,
          blockedBy: 'tala',
          description: `${actor.name} ${target.name}-এর কাছ থেকে চুরি করতে গিয়েছিলেন, কিন্তু তালা চুরি আটকে দিয়েছে—তালা এখন ব্যবহৃত হয়ে গেছে!`,
        };
        const nextLogs = [...powerLogsRef.current, log];
        powerLogsRef.current = nextLogs;
        setPowerLogs(nextLogs);
        const nextPlayers = playersRef.current.map((p) => {
          if (p.id === actor.id) {
            return {
              ...p,
              basicPowerCharges: 0,
              basicPowerUsedRound: roundRef.current,
              profitableRoundsSinceBasicUse: 0,
              basicPowerRevealed: true,
              armedBasicPower: true,
              lastPowerTarget: targetId,
              mood: 'surprised' as const,
              bubbleText: 'আরে! তালা মারা!',
              bubbleTone: 'alert' as const,
            };
          }
          if (p.id === targetId) {
            // Lock is consumed after successfully blocking a theft attempt!
            return {
              ...p,
              specialPowerCharges: 0,
              specialPowerUsed: true,
              specialPowerRevealed: true,
              mood: 'happy' as const,
              bubbleText: 'তালা চুরি আটকে দিয়েছে!',
              bubbleTone: 'happy' as const,
            };
          }
          return p;
        });
        playersRef.current = nextPlayers;
        setPlayers(nextPlayers);
        flashNotice(`${target.name}-এর তালা চুরি আটকে দিয়েছে—তালা এখন ব্যবহৃত হয়ে গেছে!`, 2800);
      } else {
        // Thief (চোর): steals from victim's CURRENT balance at the exact moment of theft:
        // - <= ₹150: 25% | > ₹150: 50% (exact integer paise; ₹150 belongs to 25% tier)
        const availPaise = Math.max(
          0,
          toPaise(target.coins) + toPaise(stealDeltasRef.current[targetId] ?? 0)
        );
        const { percentage: stealPercent, stolenPaise, remainingPaise } =
          calculateThiefStealFromPaise(availPaise);
        const stolen = fromPaise(stolenPaise);

        if (stolenPaise <= 0) {
          // Failed theft (victim has ₹0 earned income or ₹0 available balance): NO money transfer, NO laugh, NO victim voice!
          try {
            marketAudio.playSad();
          } catch {
            // ignore audio failures
          }
          const failLog: PowerLogEntry = {
            actorId: actor.id,
            actorName: actor.name,
            powerKind: 'basic',
            powerId: 'chor',
            targetId,
            targetName: target.name,
            amount: 0,
            description: `${actor.name} ${target.name}-এর কাছ থেকে চুরি করতে গিয়েছিলেন, কিন্তু নেওয়ার মতো টাকা ছিল না (₹০)।`,
          };
          const nextLogs = [...powerLogsRef.current, failLog];
          powerLogsRef.current = nextLogs;
          setPowerLogs(nextLogs);
          const nextPlayers = playersRef.current.map((p) => {
            if (p.id === actor.id) {
              return {
                ...p,
                basicPowerCharges: 0,
                basicPowerUsedRound: roundRef.current,
                profitableRoundsSinceBasicUse: 0,
                basicPowerRevealed: true,
                armedBasicPower: true,
                lastPowerTarget: targetId,
                mood: 'sad' as const,
                bubbleText: 'আরে! টাকা নেই!',
                bubbleTone: 'alert' as const,
              };
            }
            return p;
          });
          playersRef.current = nextPlayers;
          setPlayers(nextPlayers);
          flashNotice(`${actor.name}-এর চুরি ব্যর্থ — ${target.name}-এর নেওয়ার মতো টাকা নেই!`, 2600);
          return;
        }

        // Successful theft: apply exact atomic integer-paise transfer FIRST so audio issues can never block transactions.
        const log: PowerLogEntry = {
          actorId: actor.id,
          actorName: actor.name,
          powerKind: 'basic',
          powerId: 'chor',
          targetId,
          targetName: target.name,
          amount: stolen,
          description: `${actor.name} ${target.name}-এর বর্তমান ব্যালেন্স (${formatMoney(fromPaise(availPaise))})-এর ${toBn(stealPercent)}% (${formatMoney(stolen)}) চুরি করেছেন!`,
        };
        const nextLogs = [...powerLogsRef.current, log];
        powerLogsRef.current = nextLogs;
        setPowerLogs(nextLogs);
        // Record exact Thief transaction (victim -> thief) atomically in integer paise
        pendingTransactionsRef.current = [
          ...pendingTransactionsRef.current,
          {
            id: `tx-${roundRef.current}-thief-${pendingTransactionsRef.current.length + 1}`,
            round: roundRef.current,
            type: 'thief_transfer',
            initiatorId: target.id,
            initiatorName: target.name,
            recipientId: actor.id,
            recipientName: actor.name,
            originalAmount: fromPaise(availPaise),
            percentageApplied: stealPercent,
            amountTransferred: stolen,
            remainingAmount: fromPaise(remainingPaise),
            finalBalance: null,
            description: `${actor.name} ${target.name}-এর বর্তমান ব্যালেন্স (${formatMoney(fromPaise(availPaise))})-এর ${toBn(stealPercent)}% (${formatMoney(stolen)}) চুরি করেছেন।`,
          },
        ];
        // Update stealDeltasRef synchronously so back-to-back steals never read stale balances!
        const nextDeltas: Record<PlayerId, number> = {
          ...stealDeltasRef.current,
          [actor.id]: fromPaise(toPaise(stealDeltasRef.current[actor.id] ?? 0) + stolenPaise),
          [targetId]: fromPaise(toPaise(stealDeltasRef.current[targetId] ?? 0) - stolenPaise),
        };
        stealDeltasRef.current = nextDeltas;
        setStealDeltas(nextDeltas);
        setFloatingCoins({ [actor.id]: stolen, [targetId]: -stolen });
        schedule(() => setFloatingCoins({}), 1700);
        const nextPlayers = playersRef.current.map((p) => {
          if (p.id === actor.id) {
            return {
              ...p,
              basicPowerCharges: 0,
              basicPowerUsedRound: roundRef.current,
              profitableRoundsSinceBasicUse: 0,
              basicPowerRevealed: true,
              armedBasicPower: true,
              lastPowerTarget: targetId,
              mood: 'laugh' as const,
              bubbleText: `হিহিহি! +${formatMoney(stolen)}`,
              bubbleTone: 'happy' as const,
            };
          }
          if (p.id === targetId) {
            return {
              ...p,
              mood: 'sad' as const,
              bubbleText: `কে আমার টাকা চুরি করল? (-${formatMoney(stolen)})`,
              bubbleTone: 'alert' as const,
            };
          }
          return p;
        });
        playersRef.current = nextPlayers;
        setPlayers(nextPlayers);
        flashNotice(`${actor.name} ${target.name}-এর ${formatMoney(stolen)} চুরি করেছেন!`, 2800);

        // Two separate non-blocking sound events tied to the SAME successful theft:
        // 1) Thief: playful "হিহিহি" laugh SFX only (NO voice dialogue)
        // 2) Victim: clear Bengali voice "কে আমার টাকা চুরি করল?"
        try {
          marketAudio.playSteal();
          marketAudio.playThiefLaugh();
        } catch {
          // ignore audio failures so money transaction is never interrupted
        }
        schedule(() => {
          try {
            voiceEngine.speak(targetId, 'কে আমার টাকা চুরি করল?', settings.gender, {
              interrupt: true,
              allowRepeat: true,
            });
          } catch {
            // ignore voice failures so money transaction is never interrupted
          }
        }, 420);
      }
    },
    [flashNotice, schedule, settings.gender]
  );

  // Run all 4 AIs' Basic & Special Power decisions sequentially, then enter PICK
  const runAIPowersAndEnterPick = useCallback(() => {
    setAiBusy(true);
    const enterPick = () => {
      setAiBusy(false);
      pickLockedRef.current = false;
      setTimer(PICK_TIMER_SECONDS);
      setPhase('PICK');
      setPlayers((prev) =>
        prev.map((p) => ({
          ...p,
          mood: p.isHuman ? 'thinking' : 'idle',
        }))
      );
    };

    if (eventRef.current === 'loadshedding') {
      enterPick();
      return;
    }

    let stepIdx = 0;

    const processNextAI = () => {
      if (stepIdx >= AI_IDS.length) {
        schedule(enterPick, getDelayMs(aiSpeedRef.current, 500));
        return;
      }
      const aiId = AI_IDS[stepIdx];
      stepIdx += 1;
      const ai = playersRef.current.find((p) => p.id === aiId);
      if (!ai) {
        processNextAI();
        return;
      }
      const snap = buildAISnapshot(ai);

      // Check AI's active Special Power (Customer Attraction, Deceiver, or optional Keen Hearing)
      const spDecision = aiDecideActiveSpecialPower(ai, snap);
      if (spDecision.useSpecial && ai.specialPower === 'akarshon') {
        marketAudio.playPower();
        const nextPlayers = playersRef.current.map((p) =>
          p.id === ai.id
            ? {
                ...p,
                specialPowerCharges: 0,
                specialPowerUsed: true,
                specialPowerRevealed: true,
                attractionActiveThisRound: true,
                bubbleText: spDecision.bubble ?? 'ক্রেতা আকর্ষণ সক্রিয়!',
                bubbleTone: 'happy' as const,
              }
            : p
        );
        playersRef.current = nextPlayers;
        setPlayers(nextPlayers);
        flashNotice(`${ai.name}: ক্রেতা আকর্ষণ সক্রিয় (১ রাউন্ড)!`, 2200);
      } else if (spDecision.useSpecial && ai.specialPower === 'deceiver') {
        marketAudio.playPower();
        const nextPlayers = playersRef.current.map((p) =>
          p.id === ai.id
            ? {
                ...p,
                specialPowerCharges: 0,
                specialPowerUsed: true,
                specialPowerRevealed: true,
                deceiverActiveThisRound: true,
                bubbleText: spDecision.bubble ?? 'ধোঁকাবাজ সক্রিয়!',
                bubbleTone: 'bluff' as const,
              }
            : p
        );
        playersRef.current = nextPlayers;
        setPlayers(nextPlayers);
        flashNotice(`${ai.name}: ধোঁকাবাজ সক্রিয় করেছেন!`, 2200);
      } else if (spDecision.useSpecial && ai.specialPower === 'paka_kan') {
        const currentR = roundRef.current;
        marketAudio.playPower();
        const nextPlayers = playersRef.current.map((p) =>
          p.id === ai.id
            ? {
                ...p,
                specialPowerCharges: 0,
                specialPowerUsed: true,
                specialPowerRevealed: true,
                specialPowerCooldownUntilRound: currentR + 5,
                keenHearingActiveThisRound: true,
                bubbleText: spDecision.bubble ?? 'পাকা কান ব্যবহার করলাম!',
                bubbleTone: 'happy' as const,
              }
            : p
        );
        playersRef.current = nextPlayers;
        setPlayers(nextPlayers);
        flashNotice(`${ai.name} পাকা কান ব্যবহার করে ঘোষণা যাচাই করেছেন!`, 2200);
      }

      // Check AI's Basic Power
      const basicDecision = aiDecideBasicPower(ai, playersRef.current, snap);
      if (!basicDecision.useBasic) {
        schedule(processNextAI, getDelayMs(aiSpeedRef.current, spDecision.useSpecial ? 800 : 250));
        return;
      }

      if (ai.basicPower === 'chor' && basicDecision.targetId) {
        executeSteal(ai, basicDecision.targetId);
        schedule(processNextAI, getDelayMs(aiSpeedRef.current, 1050));
      } else if (ai.basicPower === 'ghoshok') {
        const currentR = roundRef.current;
        const intel = getAnnouncerIntel(demandScheduleRef.current, currentR);
        if (!intel) {
          processNextAI();
          return;
        }
        const nextR = intel.round;
        const nextActualActive = intel.activeItems;
        privateIntelMapRef.current[ai.id] = {
          ...(privateIntelMapRef.current[ai.id] ?? {}),
          [nextR]: [...nextActualActive],
        };
        const inactiveCandidates = ITEM_ORDER.filter((id) => !nextActualActive.includes(id));
        const fakeItemId =
          inactiveCandidates.length > 0
            ? inactiveCandidates[Math.floor(Math.random() * inactiveCandidates.length)]
            : (basicDecision.fakeItemId ?? ITEM_ORDER[0]);
        marketAudio.playRumour();
        const fake = makePowerFakeRumour(currentR, ai.id, ai.name, fakeItemId, nextR);
        pendingNextRoundRumoursRef.current[nextR] = [
          ...(pendingNextRoundRumoursRef.current[nextR] ?? []),
          fake,
        ];
        setPowerLogs((prev) => [
          ...prev,
          {
            actorId: ai.id,
            actorName: ai.name,
            powerKind: 'basic',
            powerId: 'ghoshok',
            itemId: fakeItemId,
            description: `${ai.name} Future Predict ব্যবহার করে রাউন্ড ${toBn(nextR)}-এর জন্য একটি পূর্বাভাস ঘোষণা প্রকাশ করেছেন!`,
          },
        ]);
        setPlayers((prev) =>
          prev.map((p) =>
            p.id === ai.id
              ? {
                  ...p,
                  basicPowerCharges: 0,
                  basicPowerUsedRound: currentR,
                  profitableRoundsSinceBasicUse: 0,
                  basicPowerRevealed: true,
                  armedBasicPower: true,
                  bubbleText: basicDecision.bubble ?? 'পরের রাউন্ডের খবর শুনুন!',
                  bubbleTone: 'bluff',
                }
              : p
          )
        );
        flashNotice(`${ai.name} পরের রাউন্ড (${toBn(nextR)}) নিয়ে একটি ঘোষণা প্রকাশ করেছেন!`, 2400);
        schedule(processNextAI, getDelayMs(aiSpeedRef.current, 1000));
      } else if (ai.basicPower === 'goyenda') {
        const currentR = roundRef.current;
        const intel = getMarketIntelligenceIntel(demandScheduleRef.current, currentR);
        if (!intel) {
          processNextAI();
          return;
        }
        const nextMap: Record<number, ItemId[]> = { ...(privateIntelMapRef.current[ai.id] ?? {}) };
        // Market Intelligence reveals ONLY the CURRENT round!
        nextMap[intel.round] = [...intel.activeItems];
        privateIntelMapRef.current[ai.id] = nextMap;
        setPowerLogs((prev) => [
          ...prev,
          {
            actorId: ai.id,
            actorName: ai.name,
            powerKind: 'basic',
            powerId: 'goyenda',
            description: `${ai.name} গোপনে মার্কেট ইন্টেলিজেন্স ব্যবহার করেছেন।`,
          },
        ]);
        setPlayers((prev) =>
          prev.map((p) =>
            p.id === ai.id
              ? {
                  ...p,
                  basicPowerCharges: 0,
                  basicPowerUsedRound: currentR,
                  profitableRoundsSinceBasicUse: 0,
                  basicPowerRevealed: true,
                  armedBasicPower: false,
                  bubbleText: basicDecision.bubble ?? 'বাজারের খবর পেয়ে গেছি!',
                }
              : p
          )
        );
        flashNotice(`${ai.name} মার্কেট ইন্টেলিজেন্স সক্রিয় করেছেন।`, 2000);
        schedule(processNextAI, getDelayMs(aiSpeedRef.current, 700));
      } else if (ai.basicPower === 'dalal') {
        const nextPlayers = playersRef.current.map((p) =>
          p.id === ai.id
            ? {
                ...p,
                armedBasicPower: true,
                bubbleText: basicDecision.bubble ?? null,
              }
            : p
        );
        playersRef.current = nextPlayers;
        setPlayers(nextPlayers);
        schedule(processNextAI, getDelayMs(aiSpeedRef.current, 550));
      } else {
        processNextAI();
      }
    };

    schedule(processNextAI, getDelayMs(aiSpeedRef.current, 400));
  }, [buildAISnapshot, executeSteal, flashNotice, schedule]);

  // Human activates their randomly assigned Customer Attraction Special Power (usable in POWER or PICK)
  const handleHumanActivateAttraction = useCallback(() => {
    if ((phase !== 'POWER' && phase !== 'PICK') || aiBusy || pickLockedRef.current) return;
    if (eventRef.current === 'loadshedding') return;
    const me = playersRef.current.find((p) => p.id === 'player');
    if (
      !me ||
      me.specialPower !== 'akarshon' ||
      me.specialPowerCharges <= 0 ||
      me.attractionActiveThisRound
    ) {
      return;
    }
    marketAudio.playPower();
    voiceEngine.speak('player', 'ক্রেতা আকর্ষণ সক্রিয়!', settings.gender, { interrupt: true });
    setPlayers((prev) =>
      prev.map((p) =>
        p.id === 'player'
          ? {
              ...p,
              specialPowerCharges: 0,
              specialPowerUsed: true,
              specialPowerRevealed: true,
              attractionActiveThisRound: true,
              bubbleText: 'ক্রেতা আকর্ষণ সক্রিয়!',
              bubbleTone: 'happy',
            }
          : p
      )
    );
    flashNotice('ক্রেতা আকর্ষণ সক্রিয়! সক্রিয় দোকান হলে ক্রেতারা আপনার দিকে আসবে।', 2800);
  }, [aiBusy, flashNotice, phase, settings.gender]);

  // Human manually activates Deceiver (ধোঁকাবাজ) during POWER or PICK (before lock)
  const handleHumanActivateDeceiver = useCallback(() => {
    if ((phase !== 'POWER' && phase !== 'PICK') || aiBusy || pickLockedRef.current) return;
    if (eventRef.current === 'loadshedding') return;
    const me = playersRef.current.find((p) => p.id === 'player');
    if (
      !me ||
      me.specialPower !== 'deceiver' ||
      me.specialPowerCharges <= 0 ||
      me.deceiverActiveThisRound
    ) {
      return;
    }
    marketAudio.playPower();
    voiceEngine.speak('player', 'ধোঁকাবাজ সক্রিয়! অন্যদের লাভের পঁচাত্তর শতাংশ আমার!', settings.gender, {
      interrupt: true,
    });
    setPlayers((prev) =>
      prev.map((p) =>
        p.id === 'player'
          ? {
              ...p,
              specialPowerCharges: 0,
              specialPowerUsed: true,
              specialPowerRevealed: true,
              deceiverActiveThisRound: true,
              bubbleText: 'ধোঁকাবাজ সক্রিয়—৭৫% লাভ আমার!',
              bubbleTone: 'bluff',
            }
          : p
      )
    );
    flashNotice('ধোঁকাবাজ সক্রিয়! এই রাউন্ডের ফলাফল শেষে অন্যদের পজিটিভ লাভের ৭৫% আপনার হবে।', 3000);
  }, [aiBusy, flashNotice, phase, settings.gender]);

  // Human manually activates Keen Hearing (পাকা কান) via the button below announcements
  const handleHumanActivateKeenHearing = useCallback(() => {
    if (eventRef.current === 'loadshedding') return;
    const me = playersRef.current.find((p) => p.id === 'player');
    const currentR = roundRef.current;
    if (
      !me ||
      me.specialPower !== 'paka_kan' ||
      me.specialPowerCharges <= 0 ||
      me.keenHearingActiveThisRound
    ) {
      return;
    }
    marketAudio.playPower();
    voiceEngine.speak('player', 'পাকা কান দিয়ে সত্য জেনে নিলাম!', settings.gender, { interrupt: true });
    setPlayers((prev) =>
      prev.map((p) =>
        p.id === 'player'
          ? {
              ...p,
              specialPowerCharges: 0,
              specialPowerUsed: true,
              specialPowerRevealed: true,
              specialPowerCooldownUntilRound: currentR + 5,
              keenHearingActiveThisRound: true,
              bubbleText: 'পাকা কান দিয়ে সত্য জেনে নিলাম!',
              bubbleTone: 'happy',
            }
          : p
      )
    );
    flashNotice('পাকা কান সক্রিয়! এই রাউন্ডের ঘোষণার আসল সত্য/মিথ্যা শুধু আপনার জন্য দেখানো হচ্ছে।', 3000);
  }, [flashNotice, settings.gender]);

  // Human Basic Power actions
  const handlePlayerSkipBasic = useCallback(() => {
    if (phase !== 'POWER' || aiBusy) return;
    marketAudio.playClick();
    runAIPowersAndEnterPick();
  }, [aiBusy, phase, runAIPowersAndEnterPick]);

  const handlePlayerArmDalal = useCallback(() => {
    if (phase !== 'POWER' || aiBusy) return;
    const me = playersRef.current.find((p) => p.id === 'player');
    if (!me || me.basicPower !== 'dalal' || !isBasicPowerAvailable(me, roundRef.current, eventRef.current)) return;

    marketAudio.playPower();
    voiceEngine.speak('player', 'দালাল প্রস্তুত!', settings.gender, { interrupt: true });
    setPlayers((prev) =>
      prev.map((p) =>
        p.id === 'player'
          ? {
              ...p,
              armedBasicPower: true,
              bubbleText: 'দালাল প্রস্তুত!',
              bubbleTone: 'happy',
            }
          : p
      )
    );
    flashNotice('দালাল সক্রিয়! বাছাইয়ের পর বদলানোর সুযোগ ও এই রাউন্ডে ৫০% লাভ / ২৫% ক্ষতি শেয়ার পাবেন।', 2800);
    runAIPowersAndEnterPick();
  }, [aiBusy, flashNotice, phase, runAIPowersAndEnterPick, settings.gender]);

  const handlePlayerTargetBasic = useCallback(
    (targetId: PlayerId) => {
      if (phase !== 'POWER' || aiBusy) return;
      const me = playersRef.current.find((p) => p.id === 'player');
      if (!me || !isBasicPowerAvailable(me, roundRef.current, eventRef.current)) return;

      if (me.basicPower === 'chor') {
        if (stolenActorsThisRoundRef.current.has(me.id)) return;
        setAiBusy(true);
        executeSteal(me, targetId);
        schedule(runAIPowersAndEnterPick, getDelayMs(aiSpeedRef.current, 1450));
      }
    },
    [aiBusy, executeSteal, phase, runAIPowersAndEnterPick, schedule]
  );

  // Human activates Market Intelligence (Round 3+, reveals ONLY current round, 2-profitable-round refill)
  const handleHumanActivateMarketIntel = useCallback(() => {
    if (phase !== 'POWER' || aiBusy) return;
    const me = playersRef.current.find((p) => p.id === 'player');
    const currentR = roundRef.current;
    if (!me || me.basicPower !== 'goyenda' || !isBasicPowerAvailable(me, currentR, eventRef.current)) {
      return;
    }

    const intel = getMarketIntelligenceIntel(demandScheduleRef.current, currentR);
    if (!intel) return;
    const nextPrivateMap: Record<number, ItemId[]> = {
      ...(privateIntelMapRef.current.player ?? {}),
      [intel.round]: [...intel.activeItems],
    };
    privateIntelMapRef.current.player = nextPrivateMap;
    setHumanMarketIntel([
      { activatedAtRound: intel.round, entries: [{ round: intel.round, activeItems: [...intel.activeItems] }] },
    ]);

    marketAudio.playPower();
    setPowerLogs((prev) => [
      ...prev,
      {
        actorId: 'player',
        actorName: 'আপনি',
        powerKind: 'basic',
        powerId: 'goyenda',
        description: `আপনি গোপনে মার্কেট ইন্টেলিজেন্স সক্রিয় করেছেন।`,
      },
    ]);
    setPlayers((prev) =>
      prev.map((p) =>
        p.id === 'player'
          ? {
              ...p,
              basicPowerCharges: 0,
              basicPowerUsedRound: currentR,
              profitableRoundsSinceBasicUse: 0,
              basicPowerRevealed: true,
              bubbleText: 'মার্কেট ইন্টেলিজেন্স সক্রিয়!',
              bubbleTone: 'happy',
            }
          : p
      )
    );
    flashNotice(`রাউন্ড ${toBn(currentR)}-এর সঠিক চালু ব্যবসা শুধু আপনার জন্য দেখানো হয়েছে!`, 2800);
  }, [aiBusy, flashNotice, phase]);

  // Human activates upgraded Announcer (Round 1+, reveals NEXT round ONLY, 2-profitable-round refill)
  const handleHumanActivateAnnouncer = useCallback(() => {
    if (phase !== 'POWER' || aiBusy) return;
    const me = playersRef.current.find((p) => p.id === 'player');
    const currentR = roundRef.current;
    const intel = getAnnouncerIntel(demandScheduleRef.current, currentR);
    if (!intel) return;
    const nextR = intel.round;
    if (!me || me.basicPower !== 'ghoshok' || !isBasicPowerAvailable(me, currentR, eventRef.current)) {
      return;
    }

    privateIntelMapRef.current.player = {
      ...(privateIntelMapRef.current.player ?? {}),
      [nextR]: [...intel.activeItems],
    };
    setHumanAnnouncerIntel({
      round: nextR,
      activeItems: [...intel.activeItems],
      published: false,
    });
    setCustomFalseText('');
    setPowerMode('item');

    marketAudio.playPower();
    voiceEngine.speak('player', 'ফিউচার প্রেডিক্ট সক্রিয়!', settings.gender, { interrupt: true });
    setPlayers((prev) =>
      prev.map((p) =>
        p.id === 'player'
          ? {
              ...p,
              basicPowerCharges: 0,
              basicPowerUsedRound: currentR,
              profitableRoundsSinceBasicUse: 0,
              basicPowerRevealed: true,
              bubbleText: 'Future Predict সক্রিয়—পরের রাউন্ডের পূর্বাভাস দেখছি!',
              bubbleTone: 'bluff',
            }
          : p
      )
    );
    flashNotice(`Future Predict: রাউন্ড ${toBn(nextR)}-এর পূর্বাভাস দেখানো হয়েছে (কোনো অতিরিক্ত আয় নেই)। এখন ১টি ঘোষণা লিখুন।`, 2800);
  }, [aiBusy, flashNotice, phase, settings.gender]);

  // Human publishes 1 custom false announcement for the NEXT round (R+1)
  const handleHumanPublishFalseAnnouncement = useCallback(() => {
    if (phase !== 'POWER' || aiBusy) return;
    if (!humanAnnouncerIntel || humanAnnouncerIntel.published) return;
    const trimmed = customFalseText.trim();
    if (!trimmed) {
      flashNotice('প্রকাশ করার আগে একটি ভুয়া ঘোষণা লিখুন।', 2200);
      return;
    }

    const currentR = roundRef.current;
    const targetR = humanAnnouncerIntel.round;
    if (targetR !== currentR + 1 || targetR > TOTAL_ROUNDS) return;
    const targetActive = demandScheduleRef.current[targetR] ?? [];
    const inactiveFallback =
      ITEM_ORDER.find((id) => !targetActive.includes(id)) ?? ITEM_ORDER[0];
    const fake = makeCustomFalseRumour(currentR, 'player', 'আপনি', trimmed, inactiveFallback, targetR);

    marketAudio.playRumour();
    pendingNextRoundRumoursRef.current[targetR] = [
      ...(pendingNextRoundRumoursRef.current[targetR] ?? []),
      fake,
    ];
    setHumanAnnouncerIntel((prev) => (prev ? { ...prev, published: true } : prev));
    setCustomFalseText('');
    setPowerLogs((prev) => [
      ...prev,
      {
        actorId: 'player',
        actorName: 'আপনি',
        powerKind: 'basic',
        powerId: 'ghoshok',
        itemId: fake.itemId,
        description: `আপনি Future Predict ব্যবহার করে রাউন্ড ${toBn(targetR)}-এর জন্য একটি ঘোষণা প্রকাশ করেছেন।`,
      },
    ]);
    setPlayers((prev) =>
      prev.map((p) =>
        p.id === 'player'
          ? {
              ...p,
              armedBasicPower: true,
              bubbleText: `রাউন্ড ${toBn(targetR)}-এর ঘোষণা দিলাম!`,
              bubbleTone: 'bluff',
            }
          : p
      )
    );
    flashNotice(`রাউন্ড ${toBn(targetR)}-এর জন্য আপনার ভুয়া ঘোষণা নির্ধারিত হয়েছে!`, 2600);
    schedule(runAIPowersAndEnterPick, getDelayMs(aiSpeedRef.current, 820));
  }, [
    aiBusy,
    customFalseText,
    flashNotice,
    humanAnnouncerIntel,
    phase,
    runAIPowersAndEnterPick,
    schedule,
  ]);

  // === REVEAL, CUSTOMERS & SUMMARY ===

  const runRevealSequence = useCallback(() => {
    const currentRound = roundRef.current;
    // Strict idempotency guard: NEVER resolve or apply the same round twice!
    if (resolvedRoundsRef.current.has(currentRound)) return;
    resolvedRoundsRef.current.add(currentRound);
    dalalDecisionLockedRef.current = true;

    setPostLockInfo(null);
    setPhase('REVEAL');
    setRevealedIds([]);
    setFloatingCoins({});

    const { updatedPlayers, record, blockedItem: nextBlocked } = resolveRoundEnd({
      round: currentRound,
      event: eventRef.current,
      activeItems: activeItemsRef.current,
      announcements: announcementsRef.current,
      doubleProfitItems: doubleProfitItemsRef.current,
      opportunityBonusItems: opportunityBonusItemsRef.current,
      rumours: rumoursRef.current,
      players: playersRef.current,
      stealDeltas: stealDeltasRef.current,
      powerLogs: powerLogsRef.current,
      priorTransactions: pendingTransactionsRef.current,
    });

    setBlockedItem(nextBlocked);

    const hasAttraction = record.results.some((r) => r.attractionTriggered && r.attractionBonus > 0);
    if (hasAttraction) {
      flashNotice('ক্রেতা আকর্ষণ সক্রিয়! প্রতিদ্বন্দ্বী দোকানের ৫০% ক্রেতা দিক বদলাচ্ছে!', 3200);
    }

    const order: PlayerId[] = ['ratanda', 'mitali', 'bablu', 'gopal', 'player'];
    order.forEach((pid, idx) => {
      schedule(() => {
        marketAudio.playReveal();
        setRevealedIds((prev) => (prev.includes(pid) ? prev : [...prev, pid]));
        const res = record.results.find((r) => r.playerId === pid);
        if (res) {
          setFloatingCoins((prev) => ({ ...prev, [pid]: res.finalAwardedPoints }));
          if (pid === 'player') {
            if (res.exclusiveBonus || res.attractionBonus > 0) {
              marketAudio.playCoin(4);
            } else if (res.finalAwardedPoints > 0) {
              marketAudio.playCoin(2);
            } else if (!res.isActive || res.finalAwardedPoints < 0) {
              marketAudio.playSad();
            } else {
              marketAudio.playCoin(1);
            }
            if (res.recharged) {
              schedule(() => {
                marketAudio.playRecharge();
                flashNotice('বাহ! পরপর ২ রাউন্ড ভালো আয়—মৌলিক ক্ষমতা রিচার্জ হলো!', 3200);
              }, 350);
            }
          }
        }
      }, getDelayMs(aiSpeedRef.current, 300 + idx * 420));
    });

    const finishCustomersToSummary = () => {
      if (customerDoneRef.current) return;
      customerDoneRef.current = true;
      if (customerTimerRef.current !== null) {
        window.clearTimeout(customerTimerRef.current);
        customerTimerRef.current = null;
      }
      pendingSummaryRef.current = null;
      setPhase('SUMMARY');
    };

    schedule(() => {
      const playersWithReactions = updatedPlayers.map((p) => {
        if (p.isHuman) return p;
        const res = record.results.find((r) => r.playerId === p.id);
        if (!res) return p;
        return {
          ...p,
          bubbleText: getAIOutcomeReaction(p.id as Exclude<PlayerId, 'player'>, {
            bluffed: res.bluffed,
            isActive: res.isActive,
            exclusiveBonus: res.exclusiveBonus,
            attractionBonus: res.attractionBonus,
            netDelta: res.finalAwardedPoints,
          }),
          bubbleTone:
            !res.isActive
              ? 'alert'
              : res.exclusiveBonus || res.attractionBonus > 0
                ? 'happy'
                : res.bluffed
                  ? 'bluff'
                  : 'normal',
        } as PlayerState;
      });

      // Commit the resolved round ONCE (single source of truth for balances & history)
      if (!appliedHistoryRoundsRef.current.has(record.round)) {
        const committed = commitRoundRecordOnce(
          playersRef.current,
          historyRef.current,
          record,
          playersWithReactions
        );
        if (committed.applied) {
          appliedHistoryRoundsRef.current.add(record.round);
          playersRef.current = committed.players;
          historyRef.current = committed.history;
          setPlayers(committed.players);
          setHistory(committed.history);
        }
      }

      pendingSummaryRef.current = {
        players: playersWithReactions,
        record,
      };
      customerDoneRef.current = false;
      setFloatingCoins({});
      setLatestRecord(record);
      setPhase('CUSTOMERS');

      customerTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) finishCustomersToSummary();
      }, hasAttraction ? 5000 : 4000);
      timersRef.current.push(customerTimerRef.current);
    }, getDelayMs(aiSpeedRef.current, 300 + order.length * 420 + 400));
  }, [flashNotice, schedule]);

  const skipCustomersToSummary = useCallback(() => {
    if (phase !== 'CUSTOMERS' || customerDoneRef.current) return;
    marketAudio.playClick();
    customerDoneRef.current = true;
    if (customerTimerRef.current !== null) {
      window.clearTimeout(customerTimerRef.current);
      customerTimerRef.current = null;
    }
    pendingSummaryRef.current = null;
    setPhase('SUMMARY');
  }, [phase]);

  // Cooldown tick for Emoji & Quick Chat
  useEffect(() => {
    if (chatCooldown <= 0) return;
    const id = window.setInterval(() => {
      setChatCooldown((c) => (c <= 1 ? 0 : c - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [chatCooldown]);

  const triggerAIReply = useCallback(
    (contextMood?: PlayerState['mood'], messageText?: string) => {
      if (Math.random() > 0.8) return;
      const responder = AI_IDS[Math.floor(Math.random() * AI_IDS.length)];

      schedule(() => {
        const pool = AI_EMOJI_REPLIES[responder];
        let reply = pool[Math.floor(Math.random() * pool.length)];

        if (messageText?.includes('বোকা')) {
          reply = { mood: 'surprised', text: '😲 সত্যি নাকি? দেখি পরের বার!' };
        } else if (messageText?.includes('কয়েন নিল')) {
          reply =
            responder === 'bablu'
              ? { mood: 'laugh', text: '😂 আমি কিন্তু কিছু দেখিনি!' }
              : { mood: 'happy', text: '😄 চোরের ওপর বাটপাড়ি!' };
        } else if (messageText?.includes('লস')) {
          reply = { mood: 'sad', text: 'ইশ, মন খারাপ কোরো না!' };
        } else if (messageText?.includes('দারুণ চাল')) {
          reply = { mood: 'happy', text: '😄 ধন্যবাদ, দারুণ খেলছ!' };
        } else if (contextMood === 'cry') {
          reply = { mood: 'laugh', text: '😂 আরে কেঁদো না, আরও রাউন্ড আছে!' };
        } else if (contextMood === 'angry') {
          reply = { mood: 'surprised', text: '😲 ওরে বাবা, রেগে গেল নাকি!' };
        }

        marketAudio.playEmoji();
        setPlayers((prev) =>
          prev.map((p) =>
            p.id === responder
              ? {
                  ...p,
                  mood: reply.mood,
                  bubbleText: reply.text,
                  bubbleTone:
                    reply.mood === 'angry'
                      ? 'alert'
                      : reply.mood === 'happy' || reply.mood === 'laugh'
                        ? 'happy'
                        : 'normal',
                }
              : p
          )
        );
      }, 750 + Math.random() * 550);
    },
    [schedule]
  );

  const handlePlayerEmoji = useCallback(
    (opt: EmojiOption) => {
      if (chatCooldown > 0) return;
      marketAudio.playEmoji();
      setEmojiOpen(false);
      setChatCooldown(4);
      const emojiLine = `${opt.emoji} ${opt.label}!`;
      voiceEngine.speak('player', emojiLine, settings.gender, { interrupt: true, allowRepeat: true });
      setPlayers((prev) =>
        prev.map((p) =>
          p.id === 'player'
            ? {
                ...p,
                mood: opt.mood,
                bubbleText: emojiLine,
                bubbleTone:
                  opt.mood === 'angry' || opt.mood === 'cry'
                    ? 'alert'
                    : opt.mood === 'happy' || opt.mood === 'laugh'
                      ? 'happy'
                      : 'normal',
              }
            : p
        )
      );
      triggerAIReply(opt.mood);
    },
    [chatCooldown, settings.gender, triggerAIReply]
  );

  const handlePlayerQuickMessage = useCallback(
    (msg: string) => {
      if (chatCooldown > 0) return;
      marketAudio.playEmoji();
      setEmojiOpen(false);
      setChatCooldown(4);
      const mood: PlayerState['mood'] = msg.includes('বোকা')
        ? 'laugh'
        : msg.includes('লস')
          ? 'cry'
          : msg.includes('কয়েন নিল')
            ? 'angry'
            : msg.includes('দারুণ') || msg.includes('মন পড়তে')
              ? 'happy'
              : 'angry';
      voiceEngine.speak('player', msg, settings.gender, { interrupt: true, allowRepeat: true });
      setPlayers((prev) =>
        prev.map((p) =>
          p.id === 'player'
            ? {
                ...p,
                mood,
                bubbleText: msg,
                bubbleTone:
                  mood === 'angry' || mood === 'cry'
                    ? 'alert'
                    : mood === 'happy' || mood === 'laugh'
                      ? 'happy'
                      : 'normal',
              }
            : p
        )
      );
      triggerAIReply(mood, msg);
    },
    [chatCooldown, settings.gender, triggerAIReply]
  );

  const handleCustomerCoinBurst = useCallback((pid: PlayerId, amount: number) => {
    setFloatingCoins((prev) => ({ ...prev, [pid]: amount }));
    if (pid === 'player' && amount > 0) {
      marketAudio.playCoin(amount >= 36 ? 4 : amount >= 20 ? 3 : amount >= 8 ? 2 : 1);
    }
  }, []);

  // Process locked picks & any armed Basic Powers (Goyenda / Dalal)
  const resolvePostLockAndProceed = useCallback(() => {
    const snap = buildPublicSnapshot();
    const currentPlayers = [...playersRef.current];
    const counts = countSellers(currentPlayers);
    const addedLogs: PowerLogEntry[] = [];
    const nextUpdates = new Map<PlayerId, Partial<PlayerState>>();
    let playerNeedsPostLock: typeof postLockInfo = null;

    currentPlayers.forEach((actor) => {
      if (!actor.armedBasicPower || eventRef.current === 'loadshedding') return;

      if (actor.basicPower === 'dalal' && actor.pick) {
        const sameCount = counts[actor.pick] ?? 1;
        if (actor.isHuman) {
          nextUpdates.set(actor.id, {
            basicPowerCharges: 0,
            basicPowerUsedRound: roundRef.current,
            profitableRoundsSinceBasicUse: 0,
            basicPowerRevealed: true,
          });
          addedLogs.push({
            actorId: actor.id,
            actorName: actor.name,
            powerKind: 'basic',
            powerId: 'dalal',
            description: `আপনি দালাল ক্ষমতা ব্যবহার করেছেন।`,
          });
          playerNeedsPostLock = {
            kind: 'dalal',
            dalalCount: sameCount,
            playerItem: actor.pick,
          };
        } else {
          const aiSnap = buildAISnapshot(actor);
          const switchTo = aiDecideDalalSwitch(actor, actor.pick, sameCount, aiSnap);
          nextUpdates.set(actor.id, {
            basicPowerCharges: 0,
            basicPowerUsedRound: roundRef.current,
            profitableRoundsSinceBasicUse: 0,
            basicPowerRevealed: true,
            pick: switchTo ?? actor.pick,
            switchedByDalal: Boolean(switchTo),
            bubbleText: switchTo ? 'শেষ মুহূর্তে পাল্টে দিলাম!' : null,
          });
          addedLogs.push({
            actorId: actor.id,
            actorName: actor.name,
            powerKind: 'basic',
            powerId: 'dalal',
            description: `${actor.name} দালাল ক্ষমতা ব্যবহার ${switchTo ? 'করে বাছাই বদলেছেন!' : 'করে আগের বাছাই রেখেছেন।'}`,
          });
        }
      }
    });

    if (addedLogs.length > 0) {
      setPowerLogs((prev) => [...prev, ...addedLogs]);
    }
    if (nextUpdates.size > 0) {
      const merged = playersRef.current.map((p) => {
        const patch = nextUpdates.get(p.id);
        return patch ? { ...p, ...patch } : p;
      });
      playersRef.current = merged;
      setPlayers(merged);
    }

    if (playerNeedsPostLock) {
      marketAudio.playPower();
      setPostLockInfo(playerNeedsPostLock);
      setTimer(POST_LOCK_TIMER_SECONDS);
      setPhase('POST_LOCK');
    } else {
      schedule(runRevealSequence, getDelayMs(aiSpeedRef.current, 500));
    }
  }, [buildAISnapshot, flashNotice, runRevealSequence, schedule]);

  // Human Broker (দালাল) post-lock switch handler
  const handleDalalDecision = useCallback(
    (switchTo: ItemId | null) => {
      if (
        phase !== 'POST_LOCK' ||
        dalalDecisionLockedRef.current ||
        resolvedRoundsRef.current.has(roundRef.current)
      ) {
        return;
      }
      dalalDecisionLockedRef.current = true;
      marketAudio.playSelect();
      if (switchTo) {
        const affordable = getAffordableItems(
          playersRef.current.find((p) => p.id === 'player')?.coins ?? 0
        );
        if (!affordable.includes(switchTo)) {
          dalalDecisionLockedRef.current = false;
          return;
        }
        const nextPlayers = playersRef.current.map((p) =>
          p.id === 'player'
            ? { ...p, pick: switchTo, switchedByDalal: true, bubbleText: 'নতুন বাছাই লক!' }
            : p
        );
        playersRef.current = nextPlayers;
        setPlayers(nextPlayers);
      }
      schedule(runRevealSequence, 260);
    },
    [phase, runRevealSequence, schedule]
  );

  // Player locks secret pick!
  const handlePlayerSecretPick = useCallback(
    (itemId: ItemId) => {
      if (phase !== 'PICK' || pickLockedRef.current) return;
      const affordable = getAffordableItems(
        playersRef.current.find((p) => p.id === 'player')?.coins ?? 0
      );
      if (!affordable.includes(itemId)) return;

      pickLockedRef.current = true;
      marketAudio.playSelect();

      const nextPlayers = playersRef.current.map((p) => {
        if (p.id === 'player') {
          return {
            ...p,
            pick: itemId,
            mood: 'idle' as const,
            bubbleText: 'আমার বাছাই লক!',
            bubbleTone: 'normal' as const,
          };
        }
        const aiSnap = buildAISnapshot(p);
        const aiPick = aiChooseSecretPick(p, aiSnap);
        return {
          ...p,
          pick: aiPick,
          mood: 'idle' as const,
          bubbleText: 'বাছাই হয়ে গেছে!',
          bubbleTone: 'normal' as const,
        };
      });
      playersRef.current = nextPlayers;
      setPlayers(nextPlayers);

      schedule(resolvePostLockAndProceed, getDelayMs(aiSpeedRef.current, 600));
    },
    [buildAISnapshot, phase, resolvePostLockAndProceed, schedule]
  );

  // Start next round cleanly (Rounds 2..8)
  const startNextRoundNow = useCallback(() => {
    const nextRound = roundRef.current + 1;
    const ev = pickRoundEvent(nextRound, historyRef.current);
    const nextWeather = pickNextWeather(season, weatherHistoryRef.current, ev.event);
    const hiddenDemand = demandScheduleRef.current[nextRound] ?? [];
    const annState = generateRoundAnnouncements({
      round: nextRound,
      activeItems: hiddenDemand,
      history: historyRef.current,
      recentTemplateKeys: recentTemplateKeysRef.current,
    });
    recentTemplateKeysRef.current = [
      ...recentTemplateKeysRef.current,
      ...annState.announcements.map((a) => a.templateKey),
    ].slice(-12);
    weatherHistoryRef.current = [...weatherHistoryRef.current, nextWeather];
    activeItemsRef.current = hiddenDemand;
    announcementsRef.current = annState.announcements;
    doubleProfitItemsRef.current = annState.doubleProfitItems;
    opportunityBonusItemsRef.current = annState.opportunityBonusItems;

    const scheduledRumours = pendingNextRoundRumoursRef.current[nextRound] ?? [];
    delete pendingNextRoundRumoursRef.current[nextRound];
    rumoursRef.current = scheduledRumours;

    roundRef.current = nextRound;
    powerLogsRef.current = [];
    stealDeltasRef.current = { ...EMPTY_DELTAS };
    pendingTransactionsRef.current = [];
    stolenActorsThisRoundRef.current.clear();
    dalalDecisionLockedRef.current = false;

    setRound(nextRound);
    setEvent(ev.event);
    setWeather(nextWeather);
    setActiveItems(hiddenDemand);
    setAnnouncements(annState.announcements);
    setDoubleProfitItems(annState.doubleProfitItems);
    setOpportunityBonusItems(annState.opportunityBonusItems);
    setBlockedItem(null);
    setRumours(scheduledRumours);
    setAnnouncementsOpen(false);
    setPowerLogs([]);
    setStealDeltas({ ...EMPTY_DELTAS });
    setRevealedIds([]);
    setFloatingCoins({});
    setLatestRecord(null);
    setPostLockInfo(null);
    setRefillState(null);
    setPowerMode('choose');
    setCustomFalseText('');
    setHumanAnnouncerIntel(null);
    setHumanMarketIntel([]);
    setEmojiOpen(false);
    customerDoneRef.current = false;
    pendingSummaryRef.current = null;
    pickLockedRef.current = false;

    const resetRoundPlayers = playersRef.current.map((p) => ({
      ...p,
      claim: null,
      pick: null,
      switchedByDalal: false,
      mood: 'idle' as const,
      bubbleText: null,
      armedBasicPower: false,
      armedTargetId: null,
      attractionActiveThisRound: false,
      deceiverActiveThisRound: false,
      keenHearingActiveThisRound: false,
    }));
    playersRef.current = resetRoundPlayers;
    setPlayers(resetRoundPlayers);

    marketAudio.playEvent(ev.event);
    setPhase('EVENT');
  }, [season]);

  // Advance from SUMMARY -> Round 5 one-time Leader Refill (SAME Special Power ONLY!) OR next round
  const handleNextRound = useCallback(() => {
    marketAudio.playClick();
    if (roundRef.current >= TOTAL_ROUNDS) {
      onGameComplete(playersRef.current, historyRef.current);
      return;
    }

    if (roundRef.current === 5 && !round5RefillDoneRef.current) {
      round5RefillDoneRef.current = true;
      const evaluation = evaluateRound5LeaderBonus(playersRef.current);

      if (!evaluation.canRefill) {
        flashNotice(
          `রাউন্ড ৫ লিডার ${evaluation.leader.name}, কিন্তু বিশেষ ক্ষমতা এখনও সক্রিয়—ডাবল রিফিল হবে না।`,
          3400
        );
        startNextRoundNow();
        return;
      }

      // Automatically restore the leader's SAME originally assigned Special Power!
      marketAudio.playRecharge();
      const targetId = evaluation.leader.id;
      const restoredPower = evaluation.specialPowerId;
      const refilledPlayers = playersRef.current.map((p) =>
        p.id === targetId
          ? {
              ...p,
              specialPowerCharges: 1,
              specialPowerUsed: false,
              specialPowerRefilled: true,
              specialPowerCooldownUntilRound: null,
              mood: 'happy' as const,
              bubbleText: 'বিশেষ ক্ষমতা রিফিল হয়েছে!',
              bubbleTone: 'happy' as const,
            }
          : p
      );
      playersRef.current = refilledPlayers;
      setPlayers(refilledPlayers);
      const updatedHistory = historyRef.current.map((rec) =>
        rec.round === 5
          ? {
              ...rec,
              refillLeaderId: targetId,
              refillSpecialPowerId: restoredPower,
            }
          : rec
      );
      historyRef.current = updatedHistory;
      setHistory(updatedHistory);
      flashNotice(
        `ক্ষমতা রিফিল হয়েছে! ${evaluation.leader.name}-এর ${SPECIAL_POWERS[restoredPower].name} আবার চালু!`,
        3400
      );
      setRefillState({
        leader: evaluation.leader,
        tiedNames: evaluation.tiedNames,
        specialPowerId: restoredPower,
      });
      setPhase('REFILL');
      return;
    }

    startNextRoundNow();
  }, [flashNotice, onGameComplete, startNextRoundNow]);

  // Countdown timer for PICK and POST_LOCK
  useEffect(() => {
    if (phase !== 'PICK' && phase !== 'POST_LOCK') return;
    if (phase === 'PICK' && pickLockedRef.current) return;

    const id = window.setInterval(() => {
      setTimer((t) => {
        if (t <= 1) {
          if (phase === 'PICK' && !pickLockedRef.current) {
            const me = playersRef.current.find((p) => p.id === 'player');
            const affordable = getAffordableItems(me?.coins ?? 0);
            const fallback =
              me?.claim && affordable.includes(me.claim) ? me.claim : affordable[0] ?? 'cha';
            window.setTimeout(() => handlePlayerSecretPick(fallback), 0);
          } else if (phase === 'POST_LOCK') {
            window.setTimeout(() => runRevealSequence(), 0);
          }
          return 0;
        }
        if (t <= 6) marketAudio.playTick(t <= 3);
        return t - 1;
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, [handlePlayerSecretPick, phase, runRevealSequence]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (announcementsOpen) {
        if (e.key === 'Escape') setAnnouncementsOpen(false);
        return;
      }
      if (notebookOpen) {
        if (e.key === 'Escape' || e.key.toLowerCase() === 'n') setNotebookOpen(false);
        return;
      }
      if (emojiOpen) {
        if (e.key === 'Escape') setEmojiOpen(false);
        return;
      }
      if (e.key.toLowerCase() === 'n') {
        marketAudio.playClick();
        setNotebookOpen(true);
        return;
      }
      if (e.key.toLowerCase() === 'm') {
        onToggleMute();
        return;
      }

      const numIdx = ['1', '2', '3', '4', '5'].indexOf(e.key);
      if (numIdx !== -1) {
        const itemId = ITEM_ORDER[numIdx];
        if (phase === 'CLAIM' && !aiBusy) {
          handlePlayerClaim(itemId);
        } else if (phase === 'PICK' && !pickLockedRef.current) {
          handlePlayerSecretPick(itemId);
        } else if (
          phase === 'POST_LOCK' &&
          postLockInfo?.kind === 'dalal' &&
          itemId !== postLockInfo.playerItem
        ) {
          handleDalalDecision(itemId);
        }
        return;
      }

      if ((e.key === 'Enter' || e.key === ' ') && !(e.target instanceof HTMLButtonElement)) {
        if (phase === 'EVENT') {
          e.preventDefault();
          goToRumours();
        } else if (phase === 'RUMOUR') {
          e.preventDefault();
          goToClaims();
        } else if (phase === 'CUSTOMERS') {
          e.preventDefault();
          skipCustomersToSummary();
        } else if (phase === 'SUMMARY') {
          e.preventDefault();
          handleNextRound();
        } else if (phase === 'POST_LOCK' && postLockInfo?.kind === 'goyenda') {
          e.preventDefault();
          runRevealSequence();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    aiBusy,
    announcementsOpen,
    emojiOpen,
    goToClaims,
    goToRumours,
    handleDalalDecision,
    handleNextRound,
    handlePlayerClaim,
    handlePlayerSecretPick,
    notebookOpen,
    onToggleMute,
    phase,
    postLockInfo,
    runRevealSequence,
    skipCustomersToSummary,
  ]);

  const audioMuted = settings.musicMuted && settings.sfxMuted;
  const eligibleTargets = getAvailablePowerTargets(playerState, players);
  const affordableSet = useMemo(
    () =>
      new Set<ItemId>(
        getAffordableItems(
          Math.max(0, fromPaise(toPaise(playerState.coins) + toPaise(stealDeltas[playerState.id] ?? 0)))
        )
      ),
    [playerState.coins, playerState.id, stealDeltas]
  );
  const demandRevealed = phase === 'REVEAL' || phase === 'CUSTOMERS' || phase === 'SUMMARY';
  const myBasic = BASIC_POWERS[playerState.basicPower];
  const myBasicCooldownRemaining = getBasicPowerCooldownRemaining(playerState, round);
  const myBasicAvailable =
    isBasicPowerAvailable(playerState, round, event) &&
    !(playerState.basicPower === 'ghoshok' && round >= TOTAL_ROUNDS);
  const mySpecial = SPECIAL_POWERS[playerState.specialPower];
  const mySpecialStatus = getSpecialPowerStatus(playerState, round);
  const humanKeenHearingCooldownRemaining =
    playerState.specialPower === 'paka_kan' &&
    playerState.specialPowerCharges <= 0 &&
    playerState.specialPowerCooldownUntilRound !== null &&
    round < playerState.specialPowerCooldownUntilRound
      ? playerState.specialPowerCooldownUntilRound - round
      : 0;
  const humanKeenHearingVerifiedThisRound =
    playerState.specialPower === 'paka_kan' &&
    playerState.keenHearingActiveThisRound &&
    event !== 'loadshedding';
  const humanCanActivateKeenHearing =
    playerState.specialPower === 'paka_kan' &&
    playerState.specialPowerCharges > 0 &&
    !playerState.keenHearingActiveThisRound &&
    event !== 'loadshedding';
  const humanKeenHearingPaused =
    playerState.specialPower === 'paka_kan' &&
    playerState.specialPowerCharges > 0 &&
    event === 'loadshedding';
  const humanCurrentRoundPrivateActive = privateIntelMapRef.current.player?.[round] ?? null;
  const humanUpcomingMarketIntelEntries = useMemo(() => {
    const map = new Map<number, ItemId[]>();
    humanMarketIntel.forEach((rep) => {
      rep.entries.forEach((e) => {
        if (e.round === round) map.set(e.round, e.activeItems);
      });
    });
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([r, items]) => ({ round: r, activeItems: items }));
  }, [humanMarketIntel, round]);

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#2b1f1a]">
      {/* LIVE ANIMATED NOTUNGANJ TOWN BACKGROUND */}
      <TownScene
        event={event}
        blockedItem={demandRevealed ? blockedItem : null}
        activeItems={demandRevealed ? activeItems : null}
        highlightItem={hoveredItem}
        initialCycleOffset={0.14}
        playAmbientBell={true}
        season={season}
        weather={weather}
        reducedMotion={settings.reducedMotion}
      />

      {/* TOP COMPACT HUD */}
      <header className="relative z-20 flex shrink-0 items-center justify-between gap-1.5 px-2 pt-1.5 sm:gap-2 sm:px-4 sm:pt-3">
        <div className="board-card-soft flex min-w-0 shrink items-center gap-1.5 rounded-xl px-2 py-1 sm:gap-2 sm:px-4 sm:py-2">
          <div className="min-w-0 leading-tight">
            <div className="font-display text-[12px] font-bold text-[#2b1f1a] tabular-nums sm:text-[17px] whitespace-nowrap">
              রাউন্ড {toBn(round)}/{toBn(TOTAL_ROUNDS)}
            </div>
            <div className="truncate text-[9.5px] font-semibold text-[#5c4334] sm:text-xs whitespace-nowrap">
              {SEASONS[season].name}
              <span className="hidden sm:inline"> · {WEATHERS[weather].name}</span>
            </div>
          </div>
          <span className="h-5 w-[1.5px] shrink-0 bg-[#2b1f1a]/15 sm:h-6" aria-hidden="true" />
          <div className="flex shrink-0 items-center gap-1">
            <EventIcon eventId={event} className="h-4 w-4 shrink-0 sm:h-6 sm:w-6" />
            <span className="hidden text-xs font-bold text-[#3f2c22] sm:inline sm:text-sm whitespace-nowrap">
              {event === 'roadblock'
                ? demandRevealed && blockedItem
                  ? `${ITEMS[blockedItem].name} বন্ধ`
                  : 'রাস্তা বন্ধ'
                : event === 'pujo'
                  ? 'পুজোর ভিড়'
                  : event === 'loadshedding'
                    ? 'লোডশেডিং'
                    : 'স্বাভাবিক দিন'}
            </span>
          </div>
        </div>

        {/* Utility & Navigation Icons (all guaranteed visible on small mobile screens) */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {(phase === 'CLAIM' || phase === 'POWER' || phase === 'PICK') && (
            <button
              type="button"
              onClick={() => {
                marketAudio.playClick();
                setAnnouncementsOpen(true);
              }}
              aria-label="বাজারের ঘোষণা দেখুন"
              className="game-btn flex h-8 w-8 items-center justify-center gap-1.5 rounded-lg bg-[#fef3c7] text-[13px] font-bold text-[#78350f] sm:h-11 sm:w-auto sm:rounded-xl sm:px-3.5 sm:text-sm whitespace-nowrap"
              title="বাজারের ঘোষণা দেখুন"
            >
              <Megaphone className="h-3.5 w-3.5 shrink-0 text-[#9a5a0c] sm:h-4 sm:w-4" />
              <span className="hidden sm:inline">ঘোষণা</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              marketAudio.playClick();
              setNotebookOpen(true);
            }}
            aria-label="বাজারের খাতা"
            className="game-btn flex h-8 w-8 items-center justify-center gap-1.5 rounded-lg bg-[#fff7ea] text-[13px] font-bold text-[#2b1f1a] sm:h-11 sm:w-auto sm:rounded-xl sm:px-3.5 sm:text-sm whitespace-nowrap"
            title="বাজারের খাতা (N)"
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#6e4128] sm:h-4 sm:w-4" />
            <span className="hidden sm:inline">খাতা</span>
          </button>

          {fsSupported && (
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'ফুলস্ক্রিন বন্ধ করুন' : 'ফুলস্ক্রিন করুন'}
              title={isFullscreen ? 'ফুলস্ক্রিন বন্ধ করুন' : 'ফুলস্ক্রিন করুন'}
              className="game-btn flex h-8 w-8 items-center justify-center rounded-lg bg-[#fff7ea] text-[#2b1f1a] sm:h-11 sm:w-11 sm:rounded-xl"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={audioMuted ? 'শব্দ চালু করুন' : 'শব্দ বন্ধ করুন'}
            title={audioMuted ? 'শব্দ চালু করুন' : 'শব্দ বন্ধ করুন'}
            className="game-btn flex h-8 w-8 items-center justify-center rounded-lg bg-[#fff7ea] text-[#2b1f1a] sm:h-11 sm:w-11 sm:rounded-xl"
          >
            {audioMuted ? (
              <VolumeX className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              marketAudio.playClick();
              onOpenSettings();
            }}
            aria-label="সেটিংস"
            title="সেটিংস"
            className="game-btn flex h-8 w-8 items-center justify-center rounded-lg bg-[#fff7ea] text-[#2b1f1a] sm:h-11 sm:w-11 sm:rounded-xl"
          >
            <Settings className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              marketAudio.playClick();
              onExitToMenu();
            }}
            aria-label="মূল মেনু"
            title="মূল মেনু"
            className="game-btn flex h-8 w-8 items-center justify-center rounded-lg bg-[#f4e2c2] text-[#2b1f1a] sm:h-11 sm:w-11 sm:rounded-xl"
          >
            <Home className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>
        </div>
      </header>

      {/* FLOATING NOTICE TOAST */}
      {noticeBanner && (
        <div className="pointer-events-none fixed top-[52px] left-1/2 z-30 w-[92%] max-w-md -translate-x-1/2 sm:top-20">
          <div className="board-card anim-bubble rounded-xl bg-[#fef3c7] px-4 py-2 text-center text-[12.5px] font-bold leading-snug text-[#78350f] sm:py-2.5 sm:text-[15px]">
            {noticeBanner}
          </div>
        </div>
      )}

      {/* MAIN PLAYFIELD: 5 SHOPKEEPERS */}
      <main className="relative z-10 flex min-h-0 flex-1 flex-col justify-end px-1.5 pb-2 sm:px-4 sm:pb-3 lg:px-6">
        <section
          aria-label="দোকানদারগণ"
          className="mx-auto mb-1.5 grid w-full max-w-6xl grid-cols-5 items-end gap-1 sm:mb-2.5 sm:gap-2.5 lg:max-w-[1320px] xl:max-w-[1480px] 2xl:max-w-[1680px]"
        >
          {players.map((p, idx) => {
            const isRevealed =
              (phase === 'REVEAL' && revealedIds.includes(p.id)) ||
              phase === 'CUSTOMERS' ||
              phase === 'SUMMARY';
            const showOwnSecretPick = p.isHuman && p.pick && (phase === 'PICK' || phase === 'POST_LOCK');
            const coinPop = floatingCoins[p.id];
            const isEdgeLeft = idx === 0;
            const isEdgeRight = idx === 4;
            const isPickActive = Boolean(p.pick && activeItems.includes(p.pick));
            const res = latestRecord?.results.find((r) => r.playerId === p.id);

            const liveDisplayCoins =
              phase === 'SUMMARY' || phase === 'CUSTOMERS' || phase === 'REFILL'
                ? p.coins
                : Math.max(0, roundMoney(p.coins + (stealDeltas[p.id] ?? 0)));

            return (
              <div key={p.id} className="relative flex flex-col items-center">
                {/* Floating Speech Bubble */}
                {p.bubbleText && phase !== 'EVENT' && (
                  <div
                    className={`anim-bubble pointer-events-none absolute z-20 max-w-[104px] rounded-xl border-2 border-[#2b1f1a] px-1.5 py-1 text-center text-[10.5px] leading-snug font-bold shadow-[0_3px_0_#2b1f1a,0_6px_14px_rgba(0,0,0,0.28)] sm:-top-12 sm:max-w-[180px] sm:px-2.5 sm:py-1.5 sm:text-[12.5px] ${
                      idx % 2 === 0 ? '-top-11' : '-top-[4.8rem]'
                    } ${
                      isEdgeLeft
                        ? 'left-0'
                        : isEdgeRight
                          ? 'right-0'
                          : 'left-1/2 -translate-x-1/2'
                    } ${
                      p.bubbleTone === 'alert'
                        ? 'bg-[#fee2e2] text-[#7f1d1d]'
                        : p.bubbleTone === 'happy'
                          ? 'bg-[#dcfce7] text-[#14532d]'
                          : p.bubbleTone === 'bluff'
                            ? 'bg-[#fef3c7] text-[#78350f]'
                            : 'bg-[#fffdf7] text-[#2b1f1a]'
                    }`}
                  >
                    {p.bubbleText}
                  </div>
                )}

                {/* Floating Money Burst */}
                {typeof coinPop === 'number' && coinPop !== 0 && (
                  <div
                    className={`anim-coin-pop pointer-events-none absolute top-1 z-30 flex items-center gap-0.5 rounded-full border-2 border-[#2b1f1a] px-1.5 py-0.5 font-display text-xs font-extrabold shadow-[0_2px_0_#2b1f1a] tabular-nums sm:px-2 sm:text-sm ${
                      coinPop > 0 ? 'bg-[#facc15] text-[#2b1f1a]' : 'bg-[#ef4444] text-white'
                    }`}
                  >
                    <span>{coinPop > 0 ? `+${formatMoney(coinPop)}` : formatMoney(coinPop)}</span>
                  </div>
                )}

                {/* Revealed Secret Pick Card */}
                {(isRevealed || showOwnSecretPick) && p.pick && (
                  <div
                    className={`anim-reveal mb-1 flex items-center gap-1 rounded-xl border-2 border-[#2b1f1a] px-1.5 py-0.5 shadow-[0_2px_0_#2b1f1a] sm:gap-1.5 sm:px-2 sm:py-1 ${
                      isRevealed && !isPickActive
                        ? 'bg-[#fee2e2]'
                        : isRevealed && res?.exclusiveBonus
                          ? 'bg-[#facc15]'
                          : isRevealed && isPickActive
                            ? 'bg-[#dcfce7]'
                            : 'bg-[#fffdf7]'
                    }`}
                  >
                    <ItemIcon itemId={p.pick} className="h-4 w-4 sm:h-5 sm:w-5" />
                    <div className="leading-tight">
                      <div className="text-[10.5px] font-bold text-[#2b1f1a] sm:text-xs whitespace-nowrap">
                        {ITEMS[p.pick].name}
                      </div>
                      {isRevealed && (
                        <div
                          className={`text-[9.5px] font-extrabold sm:text-[10.5px] whitespace-nowrap ${
                            !isPickActive
                              ? 'text-[#991b1b]'
                              : res?.exclusiveBonus
                                ? 'text-[#713f12]'
                                : 'text-[#166534]'
                          }`}
                        >
                          {!isPickActive ? 'বিক্রি নেই' : res?.exclusiveBonus ? `×${res.soloMultiplier} বোনাস!` : 'চালু'}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Character Avatar + Emoji Chat button */}
                <div className="relative flex h-[64px] w-14 items-end justify-center sm:h-22 sm:w-20 md:h-24 md:w-22">
                  <CharacterAvatar
                    id={p.id}
                    gender={settings.gender}
                    mood={p.mood}
                    className="h-full w-full drop-shadow-[0_3px_0_rgba(43,31,26,0.3)]"
                  />
                  {p.isHuman && (
                    <button
                      type="button"
                      onClick={() => {
                        marketAudio.playClick();
                        setEmojiOpen((v) => !v);
                      }}
                      aria-label="ইমোজি ও কুইক চ্যাট"
                      title="ইমোজি ও কুইক চ্যাট"
                      className="game-btn absolute -right-1 bottom-0 z-30 flex h-7 w-7 items-center justify-center rounded-full bg-[#fef3c7] text-[#2b1f1a] sm:-right-2 sm:bottom-1 sm:h-9 sm:w-9"
                    >
                      {chatCooldown > 0 ? (
                        <span className="text-[10px] font-bold text-[#b45309] tabular-nums">
                          {toBn(chatCooldown)}
                        </span>
                      ) : (
                        <Smile className="h-4 w-4 sm:h-5 sm:w-5" />
                      )}
                    </button>
                  )}
                </div>

                {/* Compact Nameplate with SEPARATED Basic Power & Special Power status */}
                <div
                  className={`board-card-soft flex w-full max-w-[164px] flex-col items-center rounded-xl px-1 py-1 text-center sm:max-w-[198px] sm:px-2 sm:py-1.5 lg:max-w-[232px] ${
                    p.isHuman ? 'bg-[#e6f7f4] ring-2 ring-[#0f766e]' : 'bg-[#fff7ea]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-0.5 sm:gap-1">
                    <span className="truncate font-display text-[11.5px] font-bold text-[#2b1f1a] sm:text-[14px]">
                      {p.name}
                    </span>
                    <span className="shrink-0 font-display text-[11.5px] font-extrabold text-[#9a5a0c] tabular-nums sm:text-[14px]">
                      {formatMoney(liveDisplayCoins)}
                    </span>
                  </div>

                  {p.claim && !isRevealed && (
                    <div className="mt-0.5 flex w-full items-center justify-center gap-1 border-t border-[#2b1f1a]/12 pt-0.5 text-[10px] font-semibold text-[#4a3529] sm:text-xs">
                      <ItemIcon itemId={p.claim} className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                      <span className="truncate">{ITEMS[p.claim].name}</span>
                    </div>
                  )}

                  {/* Separated Basic Power & Special Power Row */}
                  {(p.isHuman || p.basicPowerRevealed || p.specialPowerRevealed) && (
                    <div className="mt-0.5 flex w-full items-center justify-center gap-1 border-t border-[#2b1f1a]/10 pt-0.5 sm:gap-1.5">
                      {(p.isHuman || p.basicPowerRevealed) && (() => {
                        const cdRem = getBasicPowerCooldownRemaining(p, round);
                        const readyNow = isBasicPowerAvailable(p, round, event);
                        return (
                          <span
                            title={`মৌলিক: ${BASIC_POWERS[p.basicPower].name} (${
                              readyNow
                                ? 'উপলব্ধ'
                                : cdRem > 0
                                  ? `রাউন্ড ${toBn(round + cdRem)} থেকে চালু`
                                  : `রিফিল: ${toBn(p.profitableRoundsSinceBasicUse)}/২ লাভজনক রাউন্ড`
                            })`}
                            className={`inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[9.5px] font-bold tabular-nums ${
                              readyNow
                                ? 'bg-[#e6f7f4] text-[#0f766e]'
                                : 'bg-black/5 text-[#9ca3af] opacity-60 grayscale'
                            }`}
                          >
                            <BasicPowerIcon powerId={p.basicPower} className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                            <span>
                              {readyNow ? '১' : cdRem > 0 ? `র${toBn(round + cdRem)}` : `${toBn(p.profitableRoundsSinceBasicUse)}/২`}
                            </span>
                          </span>
                        );
                      })()}

                      {(p.isHuman || p.specialPowerRevealed) && (() => {
                        const spStatus = getSpecialPowerStatus(p, round);
                        return (
                          <span
                            title={`বিশেষ: ${SPECIAL_POWERS[p.specialPower].name} (${SPECIAL_POWER_STATUS_LABELS[spStatus]})`}
                            className={`inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[9px] font-bold ${
                              spStatus === 'refilled'
                                ? 'bg-[#fef9c3] text-[#854d0e] ring-1 ring-[#ca8a04]'
                                : spStatus === 'active' || spStatus === 'ready'
                                  ? 'bg-[#dcfce7] text-[#166534]'
                                  : spStatus === 'cooldown'
                                    ? 'bg-[#ffedd5] text-[#9a3412]'
                                    : 'bg-black/5 text-[#9ca3af] opacity-45 grayscale'
                            }`}
                          >
                            <SpecialPowerIcon powerId={p.specialPower} className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                            <span className="hidden sm:inline">
                              {spStatus === 'refilled'
                                ? 'রিফিল'
                                : spStatus === 'active'
                                  ? 'সক্রিয়'
                                  : spStatus === 'ready'
                                    ? 'প্রস্তুত'
                                    : spStatus === 'cooldown'
                                      ? 'কুলডাউন'
                                      : 'ব্যবহৃত'}
                            </span>
                          </span>
                        );
                      })()}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </section>

        {/* FOREGROUND CUSTOMER LANE */}
        {phase === 'CUSTOMERS' && latestRecord && (
          <div className="relative z-20 mb-1.5">
            <CustomerCrowd
              results={latestRecord.results}
              activeItems={latestRecord.activeItems}
              onCoinBurst={handleCustomerCoinBurst}
            />
          </div>
        )}

        {/* BOTTOM INTERACTIVE PHASE TRAY */}
        <section
          aria-label="খেলার নিয়ন্ত্রণ"
          className="board-card mx-auto w-full max-w-6xl rounded-2xl p-2.5 sm:p-4 lg:max-w-[1320px] xl:max-w-[1480px] 2xl:max-w-[1680px]"
        >
          {/* 1. EVENT PHASE */}
          {phase === 'EVENT' && (
            <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
              <div className="flex items-center gap-3 text-left">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#2b1f1a] bg-[#fef3c7] sm:h-14 sm:w-14">
                  <EventIcon eventId={event} className="h-8 w-8" />
                </div>
                <div>
                  <div className="text-xs font-bold text-[#6b4f3f] sm:text-[13px]">
                    রাউন্ড {toBn(round)}-এর ঘটনা · ৫টির মধ্যে ২টি ব্যবসা চালু হবে (গোপন)
                  </div>
                  <h2 className="font-display text-xl font-bold leading-tight text-[#2b1f1a] sm:text-2xl">
                    {event === 'loadshedding'
                      ? 'লোডশেডিং!'
                      : event === 'pujo'
                        ? 'পুজোর ভিড়!'
                        : event === 'roadblock'
                          ? 'রাস্তা বন্ধ!'
                          : 'স্বাভাবিক দিন'}
                  </h2>
                  <p className="text-[13px] leading-relaxed text-[#4a3529] sm:text-[15px]">
                    {event === 'roadblock'
                      ? 'আজ রাস্তায় কাজ চলছে—বাছাই লক হওয়ার পর জানা যাবে কোন ব্যবসা বন্ধ!'
                      : event === 'pujo'
                        ? 'উৎসবের আমেজ! আজ বাজারে আনন্দের দিন, তবে সব ব্যবসার লাভ স্বাভাবিক (1x) থাকবে!'
                        : event === 'loadshedding'
                          ? 'শহরে বিদ্যুৎ নেই! এই রাউন্ডে কোনো ক্ষমতা কাজ করবে না।'
                          : 'বিনিয়োগ বুঝে আর অন্যদের মন পড়ে সঠিক ব্যবসা বাছুন!'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={goToRumours}
                className="game-btn flex min-h-[46px] w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-[#d45b38] px-6 py-2.5 font-display text-base font-bold text-[#fff8ee] sm:w-auto sm:text-lg whitespace-nowrap"
              >
                <span>ঘোষণা শুনুন</span>
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>
          )}

          {/* 2. DYNAMIC MARKET ANNOUNCEMENTS PHASE */}
          {phase === 'RUMOUR' && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0 flex-1 space-y-2">
                <AnnouncementBoard
                  round={round}
                  announcements={announcements}
                  animateTypewriter={true}
                  autoVerifiedByKeenHearing={humanKeenHearingVerifiedThisRound}
                  canActivateKeenHearing={humanCanActivateKeenHearing}
                  keenHearingCooldownRemaining={humanKeenHearingCooldownRemaining}
                  keenHearingPausedByLoadshedding={humanKeenHearingPaused}
                  onActivateKeenHearing={handleHumanActivateKeenHearing}
                />
                {rumours.length > 0 && (
                  <div className="space-y-1">
                    {rumours.map((rm) => (
                      <div
                        key={rm.id}
                        className="flex items-start gap-2 rounded-lg border border-[#b45309]/35 bg-[#fef3c7]/80 px-2.5 py-1.5 text-xs font-medium text-[#78350f]"
                      >
                        <ItemIcon itemId={rm.itemId} className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>
                          <strong>Future Predict গুজব:</strong> {rm.text}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={goToClaims}
                className="game-btn flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0f766e] px-6 py-2.5 font-display text-base font-bold text-[#fff8ee] sm:text-lg whitespace-nowrap"
              >
                <span>দাবি জানান</span>
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>
          )}

          {/* 3. CLAIM PHASE */}
          {phase === 'CLAIM' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-base font-bold text-[#2b1f1a] sm:text-lg">
                  {aiBusy
                    ? 'সবাই ঘোষণা করছে...'
                    : 'আপনি কোন ব্যবসা করবেন বলে ঘোষণা দেবেন? (সত্যি বা ব্লাফ!)'}
                </h2>
                <span className="hidden text-xs text-[#6b4f3f] sm:inline">কীবোর্ড: ১–৫</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5">
                {ITEM_ORDER.map((itemId) => {
                  const item = ITEMS[itemId];
                  const isPujoBoost = event === 'pujo' && (itemId === 'mishti' || itemId === 'phul');
                  const effProfit = getEffectiveNormalProfit(itemId, event);
                  return (
                    <button
                      key={itemId}
                      type="button"
                      disabled={aiBusy}
                      onMouseEnter={() => setHoveredItem(itemId)}
                      onMouseLeave={() => setHoveredItem(null)}
                      onClick={() => handlePlayerClaim(itemId)}
                      className={`game-btn flex min-h-[72px] flex-col items-center justify-center rounded-xl px-1 py-1.5 text-center sm:min-h-[82px] sm:px-2 ${
                        isPujoBoost ? 'bg-[#fef3c7]' : 'bg-[#fffdf7]'
                      }`}
                    >
                      <ItemIcon itemId={itemId} className="h-6 w-6 sm:h-8 sm:w-8" />
                      <span className="font-display text-[12px] font-bold leading-tight text-[#2b1f1a] sm:text-[15px]">
                        {item.name}
                      </span>
                      <span className="text-[10.5px] font-bold text-[#9a5a0c] tabular-nums sm:text-xs">
                        খরচ {formatMoney(item.investmentCost)}
                      </span>
                      <span className="text-[10px] font-semibold text-[#0f766e] tabular-nums sm:text-[11px]">
                        লাভ {formatMoney(effProfit)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. POWER PHASE — TWO CLEARLY SEPARATED SECTIONS: Basic Power & Special Power */}
          {phase === 'POWER' && (
            <div className="space-y-2.5">
              {event === 'loadshedding' ? (
                <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
                  <div className="text-center text-sm font-semibold text-[#334155] sm:text-left">
                    লোডশেডিং চলছে—এই রাউন্ডে কারও মৌলিক বা বিশেষ ক্ষমতা কাজ করবে না।
                  </div>
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={handlePlayerSkipBasic}
                    className="game-btn flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0f766e] px-5 py-2 font-display text-base font-bold text-[#fff8ee] sm:w-auto"
                  >
                    <span>গোপন বাছাইয়ে যান</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              ) : aiBusy ? (
                <div className="py-3 text-center font-display text-base font-bold text-[#4a3529]">
                  অন্য দোকানদাররা ক্ষমতার সিদ্ধান্ত নিচ্ছে...
                </div>
              ) : powerMode === 'choose' ? (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {/* SECTION A: Basic Power (Manually Selected) */}
                  <div className="flex flex-col justify-between gap-2 rounded-xl border-2 border-[#0f766e]/40 bg-[#e6f7f4]/60 p-2.5">
                    <div className="flex items-start gap-2.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-[#2b1f1a]/25 bg-white">
                        <BasicPowerIcon powerId={playerState.basicPower} className="h-6 w-6" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="text-[10px] font-extrabold uppercase tracking-wide text-[#0f766e]">
                            {playerState.basicPower === 'goyenda'
                              ? 'MARKET INTELLIGENCE'
                              : playerState.basicPower === 'ghoshok'
                                ? 'FUTURE PREDICT'
                                : 'মৌলিক ক্ষমতা (নিজের পছন্দ)'}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                              myBasicAvailable
                                ? 'bg-[#dcfce7] text-[#166534]'
                                : 'bg-[#e7e5e4] text-[#57534e]'
                            }`}
                          >
                            {myBasicAvailable
                              ? 'উপলব্ধ'
                              : playerState.basicPower === 'goyenda' && round < 3
                                ? 'রাউন্ড ৩ থেকে চালু'
                                : playerState.basicPower === 'ghoshok' && round >= TOTAL_ROUNDS
                                  ? 'পরবর্তী রাউন্ড নেই'
                                  : `রিফিল: ${toBn(playerState.profitableRoundsSinceBasicUse)}/২ লাভজনক`}
                          </span>
                        </div>
                        <div className="font-display text-base font-bold leading-snug text-[#2b1f1a]">
                          {myBasic.name}
                        </div>
                        <p className="text-[11px] leading-snug text-[#4a3529]">{myBasic.shortDesc}</p>
                      </div>
                    </div>

                    {playerState.basicPower === 'goyenda' && humanUpcomingMarketIntelEntries.length > 0 && (
                      <div className="rounded-lg border-2 border-[#2563eb]/40 bg-[#eff6ff] p-2 text-[11px] text-[#1e3a8a]">
                        <div className="font-extrabold">🔒 শুধু আপনার জন্য — বর্তমান রাউন্ডের বাজার:</div>
                        <div className="mt-1 space-y-1">
                          {humanUpcomingMarketIntelEntries.map((entry) => (
                            <div key={entry.round} className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold">বর্তমান রাউন্ড {toBn(entry.round)}:</span>
                              {entry.activeItems.map((id) => (
                                <span
                                  key={id}
                                  className="inline-flex items-center gap-1 rounded border border-[#2563eb]/30 bg-white px-1.5 py-0.5 font-bold text-[#1e40af]"
                                >
                                  <ItemIcon itemId={id} className="h-3.5 w-3.5" />
                                  {ITEMS[id].name}
                                </span>
                              ))}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handlePlayerSkipBasic}
                        className="game-btn min-h-[40px] flex-1 rounded-xl bg-[#fff7ea] px-3 py-1.5 text-xs font-bold text-[#2b1f1a] sm:text-sm"
                      >
                        {playerState.basicPower === 'goyenda' &&
                        humanUpcomingMarketIntelEntries.length > 0
                          ? 'গোপন বাছাইয়ে যান →'
                          : 'এড়িয়ে যান →'}
                      </button>
                      <button
                        type="button"
                        disabled={!myBasicAvailable}
                        onClick={() => {
                          marketAudio.playSelect();
                          if (playerState.basicPower === 'dalal') {
                            handlePlayerArmDalal();
                          } else if (playerState.basicPower === 'goyenda') {
                            handleHumanActivateMarketIntel();
                          } else if (playerState.basicPower === 'ghoshok') {
                            handleHumanActivateAnnouncer();
                          } else if (myBasic.needsTarget) {
                            setPowerMode('target');
                          }
                        }}
                        className="game-btn min-h-[40px] flex-1 rounded-xl bg-[#d45b38] px-3 py-1.5 text-xs font-bold text-[#fff8ee] sm:text-sm"
                      >
                        {playerState.basicPower === 'goyenda'
                          ? 'তথ্য দেখুন'
                          : playerState.basicPower === 'ghoshok'
                            ? 'সক্রিয় করুন'
                            : 'ব্যবহার করুন'}
                      </button>
                    </div>
                  </div>

                  {/* SECTION B: Special Power (Randomly Assigned) */}
                  <div
                    className={`flex flex-col justify-between gap-2 rounded-xl border-2 p-2.5 ${
                      mySpecialStatus === 'refilled'
                        ? 'border-[#ca8a04] bg-[#fef9c3]'
                        : mySpecialStatus === 'active' || mySpecialStatus === 'ready'
                          ? 'border-[#b45309]/40 bg-[#fef3c7]/65'
                          : 'border-[#2b1f1a]/15 bg-[#f5efe6] opacity-75'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-[#2b1f1a]/25 bg-white">
                        <SpecialPowerIcon powerId={playerState.specialPower} className="h-6 w-6" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="text-[10px] font-extrabold uppercase tracking-wide text-[#9a5a0c]">
                            বিশেষ ক্ষমতা (র‍্যান্ডম)
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                              mySpecialStatus === 'refilled'
                                ? 'bg-[#facc15] text-[#422006]'
                                : mySpecialStatus === 'active' || mySpecialStatus === 'ready'
                                  ? 'bg-[#dcfce7] text-[#166534]'
                                  : 'bg-[#dc2626]/15 text-[#991b1b]'
                            }`}
                          >
                            {SPECIAL_POWER_STATUS_LABELS[mySpecialStatus]}
                          </span>
                        </div>
                        <div className="font-display text-base font-bold leading-snug text-[#2b1f1a]">
                          {mySpecial.name}
                        </div>
                        <p className="text-[11px] leading-snug text-[#4a3529]">{mySpecial.shortDesc}</p>
                      </div>
                    </div>

                    {playerState.specialPower === 'akarshon' ? (
                      playerState.attractionActiveThisRound ? (
                        <div className="rounded-lg bg-[#0f766e] px-3 py-2 text-center text-xs font-extrabold text-white">
                          ✓ এই রাউন্ডের জন্য ক্রেতা আকর্ষণ সক্রিয়!
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={playerState.specialPowerCharges <= 0}
                          onClick={handleHumanActivateAttraction}
                          className="game-btn min-h-[40px] w-full rounded-xl bg-[#0f766e] px-3 py-1.5 text-xs font-bold text-[#fff8ee] sm:text-sm"
                        >
                          {playerState.specialPowerCharges > 0
                            ? 'ক্রেতা আকর্ষণ সক্রিয় করুন (১ রাউন্ড)'
                            : 'ব্যবহৃত (রাউন্ড ৫ লিডার হলে রিফিল হবে)'}
                        </button>
                      )
                    ) : playerState.specialPower === 'deceiver' ? (
                      playerState.deceiverActiveThisRound ? (
                        <div className="rounded-lg bg-[#6d28d9] px-3 py-2 text-center text-xs font-extrabold text-white">
                          ✓ এই রাউন্ডে ধোঁকাবাজ সক্রিয়! অন্যদের লাভের ৭৫% আপনার হবে।
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={playerState.specialPowerCharges <= 0}
                          onClick={handleHumanActivateDeceiver}
                          className="game-btn min-h-[40px] w-full rounded-xl bg-[#6d28d9] px-3 py-1.5 text-xs font-bold text-[#fff8ee] sm:text-sm"
                        >
                          {playerState.specialPowerCharges > 0
                            ? 'ধোঁকাবাজ সক্রিয় করুন (১ রাউন্ড)'
                            : 'ব্যবহৃত (রাউন্ড ৫ লিডার হলে রিফিল হবে)'}
                        </button>
                      )
                    ) : playerState.specialPower === 'paka_kan' ? (
                      humanKeenHearingVerifiedThisRound ? (
                        <div className="rounded-lg bg-[#dcfce7] px-3 py-1.5 text-center text-[11px] font-bold text-[#14532d]">
                          ✓ এই রাউন্ডের ঘোষণা যাচাই করা হয়েছে!
                        </div>
                      ) : humanCanActivateKeenHearing ? (
                        <button
                          type="button"
                          onClick={handleHumanActivateKeenHearing}
                          className="game-btn min-h-[40px] w-full rounded-xl bg-[#b45309] px-3 py-1.5 text-xs font-bold text-[#fff8ee] sm:text-sm"
                        >
                          পাকা কান ব্যবহার করুন (USE KEEN HEARING)
                        </button>
                      ) : (
                        <div className="rounded-lg bg-[#fee2e2]/80 px-3 py-1.5 text-center text-[11px] font-bold text-[#7f1d1d]">
                          {humanKeenHearingCooldownRemaining > 0
                            ? `কুলডাউনে (${toBn(humanKeenHearingCooldownRemaining)} রাউন্ড বাকি · রাউন্ড ৫ লিডার হলে রিফিল)`
                            : 'ব্যবহৃত হয়ে গেছে (রাউন্ড ৫ লিডার হলে রিফিল হবে)'}
                        </div>
                      )
                    ) : (
                      <div
                        className={`rounded-lg px-3 py-1.5 text-center text-[11px] font-bold ${
                          mySpecialStatus === 'consumed'
                            ? 'bg-[#fee2e2]/80 text-[#7f1d1d]'
                            : 'bg-white/80 text-[#4a3529]'
                        }`}
                      >
                        {mySpecialStatus === 'consumed'
                          ? 'ব্যবহৃত হয়ে গেছে (রাউন্ড ৫ লিডার হলে রিফিল হবে)'
                          : 'স্বয়ংক্রিয়ভাবে সক্রিয় — একবার চুরি আটকে দিলে ব্যবহৃত হবে'}
                      </div>
                    )}
                  </div>
                </div>
              ) : powerMode === 'target' ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-[#2b1f1a] sm:text-base">
                      {myBasic.name}: কোন দোকানদারকে লক্ষ্য করবেন?
                    </span>
                    <button
                      type="button"
                      onClick={() => setPowerMode('choose')}
                      className="text-xs font-bold text-[#0f766e] underline"
                    >
                      ফিরে যান
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {players
                      .filter((p) => !p.isHuman)
                      .map((opp) => {
                        const allowed = eligibleTargets.includes(opp.id);
                        const oppBalancePaise = Math.max(
                          0,
                          toPaise(opp.coins) + toPaise(stealDeltas[opp.id] ?? 0)
                        );
                        const stealPreview = calculateThiefStealFromPaise(oppBalancePaise);
                        return (
                          <button
                            key={opp.id}
                            type="button"
                            disabled={!allowed}
                            onClick={() => handlePlayerTargetBasic(opp.id)}
                            className="game-btn flex min-h-[48px] flex-col items-center justify-center rounded-xl bg-[#fffdf7] px-2 py-1.5 text-center"
                          >
                            <span className="font-display text-sm font-bold text-[#2b1f1a]">
                              {opp.name}
                            </span>
                            <span className="text-[11px] font-semibold text-[#9a5a0c] tabular-nums">
                              {allowed
                                ? `ব্যালেন্স: ${formatMoney(fromPaise(oppBalancePaise))} (${toBn(stealPreview.percentage)}%: ${formatMoney(fromPaise(stealPreview.stolenPaise))})`
                                : 'আগের বার ছিল'}
                            </span>
                          </button>
                        );
                      })}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5 rounded-xl border-2 border-[#c2410c]/40 bg-[#fff7ed] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-[#9a3412] sm:text-base">
                      Future Predict: পরের রাউন্ডের পূর্বাভাস ও ১টি ঘোষণা লিখুন
                    </span>
                    <span className="rounded bg-[#fed7aa] px-2 py-0.5 text-[10px] font-extrabold text-[#7c2d12]">
                      পরের রাউন্ড: {toBn(humanAnnouncerIntel?.round ?? Math.min(TOTAL_ROUNDS, round + 1))}
                    </span>
                  </div>

                  {humanAnnouncerIntel && humanAnnouncerIntel.round === round + 1 && (
                    <div className="rounded-lg border-2 border-[#16a34a]/40 bg-[#dcfce7]/80 px-3 py-2 text-xs text-[#14532d]">
                      <div className="font-extrabold">
                        🔒 শুধু আপনার জন্য — পরবর্তী রাউন্ড ({toBn(humanAnnouncerIntel.round)})-এর আসল চালু ব্যবসা:
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        {humanAnnouncerIntel.activeItems.map((id) => (
                          <span
                            key={id}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#15803d]/35 bg-white px-2 py-1 text-xs font-bold text-[#14532d]"
                          >
                            <ItemIcon itemId={id} className="h-4 w-4" />
                            {ITEMS[id].name}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label
                      htmlFor="announcer-custom-input"
                      className="block text-[11px] font-bold text-[#7c2d12]"
                    >
                      পরের রাউন্ড ({toBn(humanAnnouncerIntel?.round ?? Math.min(TOTAL_ROUNDS, round + 1))}) সম্পর্কে ১টি ভুয়া ঘোষণা লিখুন:
                    </label>
                    <input
                      id="announcer-custom-input"
                      type="text"
                      maxLength={180}
                      value={customFalseText}
                      onChange={(e) => setCustomFalseText(e.target.value)}
                      placeholder="যেমন: পরের রাউন্ডে মিষ্টি ও ফুল একদমই বিক্রি হবে না!"
                      className="w-full rounded-xl border-2 border-[#c2410c]/40 bg-white px-3 py-2 text-xs font-semibold text-[#2b1f1a] outline-none focus:border-[#c2410c] sm:text-sm"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const realSet = new Set(humanAnnouncerIntel?.activeItems ?? []);
                          const sampleReal = ITEM_ORDER.find((id) => realSet.has(id)) ?? 'mishti';
                          const sampleFake = ITEM_ORDER.find((id) => !realSet.has(id)) ?? 'cha';
                          const targetR = humanAnnouncerIntel?.round ?? Math.min(TOTAL_ROUNDS, round + 1);
                          setCustomFalseText(
                            `রাউন্ড ${toBn(targetR)}-এ ${ITEMS[sampleFake].name}-এ দারুণ চাহিদা হবে, আর ${ITEMS[sampleReal].name} নাকি একদমই চলবে না!`
                          );
                        }}
                        className="rounded-lg border border-[#c2410c]/30 bg-white px-2.5 py-1 text-[11px] font-bold text-[#9a3412] hover:bg-[#ffedd5]"
                      >
                        উদাহরণ বসান
                      </button>
                      <button
                        type="button"
                        onClick={handleHumanPublishFalseAnnouncement}
                        disabled={!customFalseText.trim() || Boolean(humanAnnouncerIntel?.published)}
                        className="game-btn min-h-[40px] flex-1 rounded-xl bg-[#c2410c] px-4 py-1.5 text-xs font-bold text-[#fff8ee] sm:text-sm"
                      >
                        প্রকাশ করুন (Publish)
                      </button>
                      <button
                        type="button"
                        onClick={handlePlayerSkipBasic}
                        className="game-btn min-h-[40px] rounded-xl bg-[#fff7ea] px-3 py-1.5 text-xs font-bold text-[#2b1f1a]"
                      >
                        বাদ দিয়ে এগিয়ে যান
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 5. SECRET PICK PHASE */}
          {phase === 'PICK' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-[#2b1f1a] sm:text-lg">
                  {pickLockedRef.current
                    ? 'বাছাই লক হয়েছে! অপেক্ষা করুন...'
                    : 'গোপনে ব্যবসা বাছুন (বিনিয়োগ কেটে নেওয়া হবে)'}
                </h2>
                <div
                  className={`inline-flex shrink-0 items-center gap-1 rounded-lg border-2 border-[#2b1f1a] px-2.5 py-0.5 font-display text-sm font-bold tabular-nums ${
                    timer <= 7 ? 'bg-[#fee2e2] text-[#b91c1c]' : 'bg-[#fef3c7] text-[#2b1f1a]'
                  }`}
                >
                  <Clock className="h-4 w-4" />
                  <span>{toBn(timer)} সে.</span>
                </div>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-[#e3d1b2]">
                <div
                  className={`h-full transition-all duration-700 ${
                    timer <= 7 ? 'bg-[#dc2626]' : 'bg-[#0f766e]'
                  }`}
                  style={{ width: `${(timer / PICK_TIMER_SECONDS) * 100}%` }}
                />
              </div>

              {humanCurrentRoundPrivateActive && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border-2 border-[#2563eb]/40 bg-[#eff6ff] px-2.5 py-1.5 text-[11px] font-bold text-[#1e3a8a]">
                  <span>🔒 গোপন তথ্য (রাউন্ড {toBn(round)}-এর আসল চালু ব্যবসা):</span>
                  {humanCurrentRoundPrivateActive.map((id) => (
                    <span
                      key={id}
                      className="inline-flex items-center gap-1 rounded border border-[#2563eb]/30 bg-white px-1.5 py-0.5 text-[#1e40af]"
                    >
                      <ItemIcon itemId={id} className="h-3.5 w-3.5" />
                      {ITEMS[id].name}
                    </span>
                  ))}
                </div>
              )}

              {event !== 'loadshedding' &&
                !pickLockedRef.current &&
                playerState.specialPower === 'akarshon' &&
                playerState.specialPowerCharges > 0 &&
                !playerState.attractionActiveThisRound && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#0f766e]/40 bg-[#e6f7f4] px-2.5 py-1.5">
                    <span className="text-[11px] font-bold text-[#0f766e]">
                      ক্রেতা আকর্ষণ প্রস্তুত — বাছাইয়ের আগে চালু করতে পারেন:
                    </span>
                    <button
                      type="button"
                      onClick={handleHumanActivateAttraction}
                      className="game-btn rounded-lg bg-[#0f766e] px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      ক্রেতা আকর্ষণ সক্রিয় করুন
                    </button>
                  </div>
                )}

              {event !== 'loadshedding' &&
                !pickLockedRef.current &&
                playerState.specialPower === 'deceiver' &&
                playerState.specialPowerCharges > 0 &&
                !playerState.deceiverActiveThisRound && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#6d28d9]/40 bg-[#f3e8ff] px-2.5 py-1.5">
                    <span className="text-[11px] font-bold text-[#5b21b6]">
                      ধোঁকাবাজ প্রস্তুত — বাছাইয়ের আগে চালু করতে পারেন:
                    </span>
                    <button
                      type="button"
                      onClick={handleHumanActivateDeceiver}
                      className="game-btn rounded-lg bg-[#6d28d9] px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      ধোঁকাবাজ সক্রিয় করুন
                    </button>
                  </div>
                )}

              {rumours.length > 0 && (
                <div className="space-y-1">
                  {rumours.map((rm) => (
                    <div
                      key={rm.id}
                      className="flex items-start gap-1.5 rounded-lg border border-[#b45309]/35 bg-[#fef3c7]/80 px-2.5 py-1 text-[11px] font-medium text-[#78350f]"
                    >
                      <ItemIcon itemId={rm.itemId} className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        <strong>Future Predict ঘোষণা:</strong> {rm.text}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5">
                {ITEM_ORDER.map((itemId) => {
                  const item = ITEMS[itemId];
                  const affordable = affordableSet.has(itemId);
                  const isPujoBoost = event === 'pujo' && (itemId === 'mishti' || itemId === 'phul');
                  const isClaimedByPlayer = playerState.claim === itemId;
                  const pickedHere = playerState.pick === itemId;
                  const effProfit = getEffectiveNormalProfit(itemId, event);
                  return (
                    <button
                      key={itemId}
                      type="button"
                      disabled={pickLockedRef.current || !affordable}
                      onMouseEnter={() => setHoveredItem(itemId)}
                      onMouseLeave={() => setHoveredItem(null)}
                      onClick={() => handlePlayerSecretPick(itemId)}
                      className={`game-btn relative flex min-h-[76px] flex-col items-center justify-center rounded-xl px-1 py-1.5 text-center sm:min-h-[86px] sm:px-2 ${
                        pickedHere
                          ? 'bg-[#ccf5eb] ring-2 ring-[#0f766e]'
                          : !affordable
                            ? 'bg-[#e7e5e4] opacity-55'
                            : isPujoBoost
                              ? 'bg-[#fef3c7]'
                              : 'bg-[#fffdf7]'
                      }`}
                    >
                      {isClaimedByPlayer && (
                        <span className="absolute top-0.5 right-1 text-[9.5px] font-bold text-[#0f766e] sm:text-[10.5px]">
                          দাবি
                        </span>
                      )}
                      <ItemIcon itemId={itemId} className="h-6 w-6 sm:h-8 sm:w-8" />
                      <span className="font-display text-[12px] font-bold leading-tight text-[#2b1f1a] sm:text-[15px]">
                        {item.name}
                      </span>
                      <span className="text-[10.5px] font-bold text-[#9a5a0c] tabular-nums sm:text-xs">
                        {affordable ? `খরচ ${formatMoney(item.investmentCost)}` : 'টাকা কম'}
                      </span>
                      <span className="text-[10px] font-semibold text-[#0f766e] tabular-nums sm:text-[11px]">
                        লাভ {formatMoney(effProfit)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 6. POST-LOCK BASIC POWER REPORT (GOYENDA / DALAL) */}
          {phase === 'POST_LOCK' && postLockInfo && (
            <div className="space-y-2.5">
              {postLockInfo.kind === 'goyenda' ? (
                <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
                  <div className="flex items-center gap-3">
                    {postLockInfo.targetItem ? (
                      <ItemIcon itemId={postLockInfo.targetItem} className="h-11 w-11 shrink-0" />
                    ) : null}
                    <div>
                      <div className="font-display text-base font-bold text-[#2b1f1a] sm:text-lg">
                        মার্কেট রিপোর্ট
                      </div>
                      <p className="text-xs text-[#4a3529] sm:text-sm">
                        {`${postLockInfo.targetName ?? ''} গোপনে ${postLockInfo.targetItem ? ITEMS[postLockInfo.targetItem].name : ''} বেছেছেন!`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={runRevealSequence}
                    className="game-btn flex min-h-[44px] w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-[#d45b38] px-6 py-2 font-display text-base font-bold text-[#fff8ee] sm:w-auto"
                  >
                    <span>সবাইকে প্রকাশ করুন</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-display text-sm font-bold text-[#2b1f1a] sm:text-base">
                      দালাল রিপোর্ট: আপনার{' '}
                      <span className="text-[#0f766e]">
                        {postLockInfo.playerItem ? ITEMS[postLockInfo.playerItem].name : ''}
                      </span>{' '}
                      মোট <strong>{toBn(postLockInfo.dalalCount ?? 1)} জন</strong> বেছেছেন!
                    </div>
                    <span className="text-xs font-bold text-[#b45309] tabular-nums">
                      {toBn(timer)} সে.
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                    {ITEM_ORDER.map((itemId) => {
                      const isCurrent = itemId === postLockInfo.playerItem;
                      const affordable = affordableSet.has(itemId);
                      return (
                        <button
                          key={itemId}
                          type="button"
                          disabled={!isCurrent && !affordable}
                          onClick={() => handleDalalDecision(isCurrent ? null : itemId)}
                          className={`game-btn flex min-h-[62px] flex-col items-center justify-center rounded-xl px-1 py-1.5 ${
                            isCurrent
                              ? 'bg-[#ccf5eb] ring-2 ring-[#0f766e]'
                              : !affordable
                                ? 'bg-[#e7e5e4] opacity-50'
                                : 'bg-[#fffdf7]'
                          }`}
                        >
                          <ItemIcon itemId={itemId} className="h-6 w-6" />
                          <span className="text-[11px] font-bold text-[#2b1f1a]">
                            {isCurrent ? 'রাখুন' : ITEMS[itemId].name}
                          </span>
                          <span className="text-[9.5px] font-semibold text-[#6b4f3f] tabular-nums">
                            {formatMoney(ITEMS[itemId].investmentCost)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 7. REVEAL PHASE */}
          {phase === 'REVEAL' && (
            <div className="py-2 text-center">
              <div className="mb-1 inline-flex flex-wrap items-center justify-center gap-2 rounded-xl border-2 border-[#166534] bg-[#dcfce7] px-3 py-1 text-xs font-extrabold text-[#14532d] sm:text-sm">
                <span>★ আজকের চালু ব্যবসা:</span>
                {activeItems.map((id) => (
                  <span key={id} className="inline-flex items-center gap-1">
                    <ItemIcon itemId={id} className="h-4 w-4" />
                    <span>{ITEMS[id].name}</span>
                  </span>
                ))}
              </div>
              <p className="text-[12.5px] text-[#5c4334] sm:text-sm">
                বাকি ৩টি ব্যবসায় বিক্রি নেই · একা চালু ব্যবসায় ১.৫× / ১.৩× / ১× (Solo Market Bonus)!
              </p>
            </div>
          )}

          {/* 7B. CUSTOMERS PHASE */}
          {phase === 'CUSTOMERS' && (
            <div className="flex flex-col items-center justify-between gap-2.5 sm:flex-row">
              <div className="text-center sm:text-left">
                <div className="flex flex-wrap items-center justify-center gap-2 font-display text-base font-bold text-[#2b1f1a] sm:justify-start sm:text-lg">
                  <span>ক্রেতারা বাজারে কেনাকাটা করছে!</span>
                  {latestRecord?.results.some((r) => r.attractionTriggered && r.attractionBonus > 0) && (
                    <span className="rounded-lg bg-[#ccfbf1] px-2 py-0.5 text-xs font-extrabold text-[#0f766e]">
                      ক্রেতা আকর্ষণ সক্রিয়!
                    </span>
                  )}
                </div>
                <p className="text-[12.5px] text-[#5c4334] sm:text-sm">
                  চালু ব্যবসা: {activeItems.map((i) => ITEMS[i].name).join(' ও ')} · একা দোকানে বড় ভিড় · নিষ্ক্রিয় দোকানে বিক্রি নেই
                </p>
              </div>
              <button
                type="button"
                onClick={skipCustomersToSummary}
                className="game-btn flex min-h-[42px] w-full shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#f4e2c2] px-5 py-2 font-display text-sm font-bold text-[#2b1f1a] sm:w-auto sm:text-base whitespace-nowrap"
              >
                <span>এড়িয়ে যান</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* 8. END-OF-ROUND MARKET REPORT SUMMARY */}
          {phase === 'SUMMARY' && latestRecord && (
            <div className="space-y-1.5 sm:space-y-2">
              <div className="flex items-center justify-between gap-2 sm:flex-wrap">
                <div className="flex min-w-0 flex-wrap items-center gap-1 sm:gap-1.5">
                  <h2 className="font-display text-sm font-bold leading-tight text-[#2b1f1a] sm:text-lg whitespace-nowrap">
                    রাউন্ড {toBn(latestRecord.round)} রিপোর্ট
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#dcfce7] px-1.5 py-0.5 text-[10px] font-bold text-[#14532d] sm:rounded-lg sm:px-2 sm:text-[11px]">
                    ★ {latestRecord.activeItems.map((i) => ITEMS[i].name).join(', ')}
                  </span>
                  <span className="hidden items-center gap-1 rounded-lg bg-[#fee2e2] px-2 py-0.5 text-[11px] font-bold text-[#7f1d1d] sm:inline-flex">
                    ✕ নিষ্ক্রিয়: {latestRecord.inactiveItems.map((i) => ITEMS[i].name).join(', ')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleNextRound}
                  className="game-btn flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg bg-[#0f766e] px-3 py-1 font-display text-xs font-bold text-[#fff8ee] sm:min-h-[44px] sm:gap-1.5 sm:rounded-xl sm:px-6 sm:py-1.5 sm:text-base whitespace-nowrap"
                >
                  <span>
                    {round >= TOTAL_ROUNDS
                      ? 'চূড়ান্ত ফলাফল'
                      : round === 5 && !round5RefillDoneRef.current
                        ? 'লিডার বোনাস'
                        : 'পরের রাউন্ড'}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                </button>
              </div>

              {/* Mobile Compact Summary (All 5 players visible in bottom half of screen) */}
              <div className="space-y-1 sm:hidden" role="table" aria-label="রাউন্ড সংক্ষিপ্ত হিসাব">
                <div
                  className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 px-2 text-[9.5px] font-bold text-[#6b4f3f]"
                  role="row"
                >
                  <span role="columnheader">খেলোয়াড়</span>
                  <span className="text-right" role="columnheader">লাভ/ক্ষতি</span>
                  <span className="w-9 text-center" role="columnheader">গুণ.</span>
                  <span className="text-right" role="columnheader">চূড়ান্ত</span>
                </div>
                {latestRecord.results.map((r) => {
                  const hasMult = r.exclusiveBonus && r.soloMultiplier > 1;
                  return (
                    <div
                      key={r.playerId}
                      role="row"
                      className={`grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] leading-tight tabular-nums ${
                        r.playerId === 'player'
                          ? 'border-[#0f766e] bg-[#e6f7f4]'
                          : !r.isActive
                            ? 'border-[#991b1b]/30 bg-[#fee2e2]/65'
                            : 'border-[#2b1f1a]/15 bg-[#fffdf7]'
                      }`}
                    >
                      <span className="truncate font-bold text-[#2b1f1a]" role="cell">
                        {r.name}
                      </span>
                      <span
                        className={`text-right font-semibold ${
                          r.businessProfit > 0
                            ? 'text-[#0f766e]'
                            : r.businessProfit < 0
                              ? 'text-[#b91c1c]'
                              : 'text-[#5c4334]'
                        }`}
                        role="cell"
                      >
                        {r.businessProfit > 0
                          ? `+${formatMoney(r.businessProfit)}`
                          : formatMoney(r.businessProfit)}
                      </span>
                      <span className="w-9 text-center" role="cell">
                        {hasMult ? (
                          <span className="inline-block rounded bg-[#fef3c7] px-1 py-0.5 text-[9.5px] font-extrabold text-[#92400e]">
                            {toBn(r.soloMultiplier)}×
                          </span>
                        ) : (
                          <span className="text-[10px] text-[#8b7362]">—</span>
                        )}
                      </span>
                      <span
                        className={`text-right font-extrabold ${
                          r.finalAwardedPoints > 0
                            ? 'text-[#0f766e]'
                            : r.finalAwardedPoints < 0
                              ? 'text-[#b91c1c]'
                              : 'text-[#5c4334]'
                        }`}
                        role="cell"
                      >
                        {r.finalAwardedPoints > 0
                          ? `+${formatMoney(r.finalAwardedPoints)}`
                          : formatMoney(r.finalAwardedPoints)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Announcement Truth Verification Log (Desktop) */}
              <div className="hidden grid-cols-1 gap-1.5 sm:grid sm:grid-cols-2">
                {latestRecord.announcements.map((ann) => (
                  <div
                    key={ann.id}
                    className={`flex items-start justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                      ann.isTrue
                        ? 'border-[#166534]/40 bg-[#dcfce7]/85 text-[#14532d]'
                        : 'border-[#991b1b]/35 bg-[#fee2e2]/85 text-[#7f1d1d]'
                    }`}
                  >
                    <span className="leading-snug">
                      <strong>ঘোষণা {toBn(ann.slot)}:</strong> {ann.text}
                    </span>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-extrabold text-white ${
                        ann.isTrue ? 'bg-[#166534]' : 'bg-[#991b1b]'
                      }`}
                    >
                      {ann.isTrue ? 'সত্য' : 'মিথ্যা'}
                    </span>
                  </div>
                ))}
              </div>

              {latestRecord.activatedBonusItems.length > 0 && (
                <div className="hidden rounded-lg border border-[#ca8a04] bg-[#fef9c3] px-2.5 py-1 text-[11px] font-bold text-[#713f12] sm:block">
                  সক্রিয় ঘোষণা বোনাস:{' '}
                  {latestRecord.activatedBonusItems
                    .map(
                      (b) =>
                        `${ITEMS[b.itemId].name} (${b.kind === 'double_profit' ? 'দ্বিগুণ লাভ' : '+৫০% সুযোগ বোনাস'})`
                    )
                    .join(', ')}
                </div>
              )}

              {latestRecord.results.some((res) => res.deceiverActive) && (() => {
                const deceivers = latestRecord.results.filter((res) => res.deceiverActive);
                const poolTotal = fromPaise(deceivers.reduce((s, d) => s + toPaise(d.deceiverGain), 0));
                return (
                  <div className="hidden rounded-lg border border-[#6d28d9]/45 bg-[#f3e8ff] px-2.5 py-1.5 text-[11px] font-bold text-[#4c1d95] sm:block">
                    ধোঁকাবাজ ট্রান্সফার
                    {deceivers.length > 1 ? ` (কমন পুল ${formatMoney(poolTotal)} ÷ ${toBn(deceivers.length)} জন)` : ''}
                    :{' '}
                    {deceivers
                      .map((dec) => `${dec.name} +${formatMoney(dec.deceiverGain)}`)
                      .join(' · ')}
                    {latestRecord.results.some((res) => res.deceiverLost > 0) &&
                      ` (${latestRecord.results
                        .filter((res) => res.deceiverLost > 0)
                        .map((v) => `${v.name} -${formatMoney(v.deceiverLost)}`)
                        .join(', ')})`}
                  </div>
                );
              })()}

              {latestRecord.results.some((res) => res.brokerActive) && (
                <div className="hidden rounded-lg border border-[#7c3aed]/45 bg-[#f5f3ff] px-2.5 py-1.5 text-[11px] font-bold text-[#4c1d95] sm:block">
                  দালাল ৫০%/২৫% শেয়ার:{' '}
                  {latestRecord.results
                    .filter((res) => res.brokerActive)
                    .map(
                      (br) =>
                        `${br.name} (লাভ সংগ্রহ +${formatMoney(br.brokerProfitCollected)}, ক্ষতিপূরণ -${formatMoney(br.brokerLossPaid)}, অতিরিক্ত মোট ${br.brokerShareDelta >= 0 ? `+${formatMoney(br.brokerShareDelta)}` : formatMoney(br.brokerShareDelta)})`
                    )
                    .join(' · ')}
                  {latestRecord.results.some((res) => !res.brokerActive && res.brokerShareDelta !== 0) &&
                    ` (${latestRecord.results
                      .filter((res) => !res.brokerActive && res.brokerShareDelta !== 0)
                      .map(
                        (other) =>
                          `${other.name} ${other.brokerShareDelta > 0 ? `+${formatMoney(other.brokerShareDelta)}` : formatMoney(other.brokerShareDelta)}`
                      )
                      .join(', ')})`}
                </div>
              )}

              {/* Desktop Detailed Calculation Cards */}
              <div className="hidden grid-cols-5 gap-2 sm:grid">
                {latestRecord.results.map((r) => {
                  const breakdownLines = getPlayerCalculationLines(r);
                  return (
                    <div
                      key={r.playerId}
                      className={`rounded-xl border-2 px-2 py-1.5 text-[12px] ${
                        r.playerId === 'player'
                          ? 'border-[#0f766e] bg-[#e6f7f4]'
                          : !r.isActive
                            ? 'border-[#991b1b]/30 bg-[#fee2e2]/65'
                            : 'border-[#2b1f1a]/18 bg-[#fffdf7]'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold text-[#2b1f1a]">
                        <span className="truncate">{r.name}</span>
                        <span
                          className={`tabular-nums ${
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
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-1 text-[10.5px] text-[#4a3529]">
                        <span className="inline-flex items-center gap-1 truncate">
                          <ItemIcon itemId={r.pick} className="h-3.5 w-3.5 shrink-0" />
                          <span>{formatSellerLabel(r.sellersCount, r.isActive)}</span>
                        </span>
                        <span className="text-[10px] font-bold text-[#2b1f1a] tabular-nums">
                          {formatMoney(r.coinsAfter)}
                        </span>
                      </div>

                      <div className="mt-1 space-y-0.5 border-t border-[#2b1f1a]/12 pt-1 text-[10px] tabular-nums">
                        {breakdownLines.map((line) => (
                          <div
                            key={line.key}
                            className={`flex items-center justify-between gap-1 ${
                              line.tone === 'total'
                                ? 'mt-0.5 border-t border-[#2b1f1a]/12 pt-0.5 font-extrabold text-[#2b1f1a]'
                                : line.tone === 'multiplier'
                                  ? 'font-bold text-[#92400e]'
                                  : line.tone === 'positive'
                                    ? 'font-semibold text-[#0f766e]'
                                    : line.tone === 'negative'
                                      ? 'font-semibold text-[#b91c1c]'
                                      : 'font-semibold text-[#4a3529]'
                            }`}
                          >
                            <span className="truncate">{line.label}</span>
                            <span
                              className={`shrink-0 ${
                                line.tone === 'total'
                                  ? r.finalAwardedPoints > 0
                                    ? 'text-[#0f766e]'
                                    : r.finalAwardedPoints < 0
                                      ? 'text-[#b91c1c]'
                                      : 'text-[#5c4334]'
                                  : ''
                              }`}
                            >
                              {line.value}
                            </span>
                          </div>
                        ))}
                      </div>

                      {(r.attractionFailed || r.bluffed || r.recharged) && (
                        <div className="mt-1 flex flex-wrap gap-1 text-[9.5px] font-bold">
                          {r.attractionFailed && (
                            <span className="rounded bg-[#fee2e2] px-1 text-[#991b1b]">
                              আকর্ষণ নিষ্ক্রিয়
                            </span>
                          )}
                          {r.bluffed && <span className="text-[#b91c1c]">ব্লাফ</span>}
                          {r.recharged && (
                            <span className="rounded bg-[#fef3c7] px-1 text-[#92400e]">
                              মৌলিক রিফিল!
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 9. ONE-TIME ROUND 5 LEADER BONUS REFILL (Restores SAME originally assigned Special Power ONLY!) */}
          {phase === 'REFILL' && refillState && (
            <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
              <div className="flex items-center gap-3 text-left">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#2b1f1a] bg-[#facc15]">
                  <Crown className="h-6 w-6 text-[#422006]" />
                </div>
                <div>
                  <div className="font-display text-base font-bold text-[#2b1f1a] sm:text-lg">
                    রাউন্ড ৫ লিডার বোনাস: {refillState.leader.name}!
                  </div>
                  <p className="text-xs text-[#4a3529] sm:text-sm">
                    {refillState.tiedNames.length > 1
                      ? `সমান ব্যালেন্স (${refillState.tiedNames.join(', ')}) — লটারিতে ${refillState.leader.name} নির্বাচিত! `
                      : `সর্বোচ্চ ব্যালেন্স ${formatMoney(refillState.leader.coins)}! `}
                    আগের নির্ধারিত বিশেষ ক্ষমতা <strong>{SPECIAL_POWERS[refillState.specialPowerId].name}</strong> আবার ১ বার রিফিল হলো (রাউন্ড ৬–৮ এ ব্যবহারযোগ্য)।
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#ca8a04] bg-[#fef9c3]">
                  <SpecialPowerIcon powerId={refillState.specialPowerId} className="h-7 w-7" />
                </div>
                <button
                  type="button"
                  onClick={startNextRoundNow}
                  className="game-btn flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-[#0f766e] px-5 py-2 font-display text-base font-bold text-[#fff8ee] whitespace-nowrap"
                >
                  <span>রাউন্ড ৬ শুরু করুন</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </section>
      </main>

      {/* EMOJI & QUICK CHAT POPOVER */}
      <EmojiChatPopover
        open={emojiOpen}
        cooldownSec={chatCooldown}
        onSelectEmoji={handlePlayerEmoji}
        onSelectMessage={handlePlayerQuickMessage}
        onClose={() => setEmojiOpen(false)}
      />

      {/* QUICK-VIEW MARKET ANNOUNCEMENTS MODAL */}
      {announcementsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="বাজারের ঘোষণা"
          onClick={() => setAnnouncementsOpen(false)}
        >
          <div
            className="board-card anim-modal w-full max-w-2xl rounded-2xl p-4 sm:p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <AnnouncementBoard
              round={round}
              announcements={announcements}
              animateTypewriter={false}
              autoVerifiedByKeenHearing={humanKeenHearingVerifiedThisRound}
              canActivateKeenHearing={humanCanActivateKeenHearing}
              keenHearingCooldownRemaining={humanKeenHearingCooldownRemaining}
              keenHearingPausedByLoadshedding={humanKeenHearingPaused}
              onActivateKeenHearing={handleHumanActivateKeenHearing}
              onClose={() => setAnnouncementsOpen(false)}
            />
            {rumours.length > 0 && (
              <div className="mt-2.5 space-y-1">
                {rumours.map((rm) => (
                  <div
                    key={rm.id}
                    className="flex items-start gap-2 rounded-lg border border-[#b45309]/35 bg-[#fef3c7]/80 px-2.5 py-1.5 text-xs font-medium text-[#78350f]"
                  >
                    <ItemIcon itemId={rm.itemId} className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      <strong>Future Predict গুজব:</strong> {rm.text}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* NOTEBOOK DRAWER */}
      <NotebookDrawer
        open={notebookOpen}
        history={history}
        onClose={() => setNotebookOpen(false)}
      />
    </div>
  );
};
