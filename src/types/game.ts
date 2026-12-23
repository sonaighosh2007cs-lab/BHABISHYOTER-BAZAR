export type ItemId = 'mishti' | 'phul' | 'khelna' | 'mudi' | 'cha';
export type BasicPowerId = 'goyenda' | 'chor' | 'ghoshok' | 'dalal';
export type SpecialPowerId = 'deceiver' | 'tala' | 'akarshon' | 'paka_kan';
export type EventId = 'normal' | 'loadshedding' | 'pujo' | 'roadblock';
export type PlayerId = 'player' | 'ratanda' | 'mitali' | 'bablu' | 'gopal';
export type PlayerGender = 'boy' | 'girl';
export type CharacterMood =
  | 'idle'
  | 'thinking'
  | 'happy'
  | 'sad'
  | 'surprised'
  | 'laugh'
  | 'cry'
  | 'angry';
export type AISpeed = 'slow' | 'normal' | 'fast';

export type ScreenMode = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';

export type RoundPhase =
  | 'EVENT'
  | 'RUMOUR'
  | 'CLAIM'
  | 'POWER'
  | 'PICK'
  | 'POST_LOCK'
  | 'REVEAL'
  | 'CUSTOMERS'
  | 'SUMMARY'
  | 'REFILL';

export type EmojiId = 'laugh' | 'happy' | 'cry' | 'angry' | 'surprised';

export interface EmojiOption {
  id: EmojiId;
  emoji: string;
  label: string;
  mood: CharacterMood;
}

export const EMOJI_OPTIONS: EmojiOption[] = [
  { id: 'laugh', emoji: '😂', label: 'হাসি', mood: 'laugh' },
  { id: 'happy', emoji: '😄', label: 'খুশি', mood: 'happy' },
  { id: 'cry', emoji: '😭', label: 'কান্না', mood: 'cry' },
  { id: 'angry', emoji: '😠', label: 'রাগ', mood: 'angry' },
  { id: 'surprised', emoji: '😲', label: 'অবাক', mood: 'surprised' },
];

export const QUICK_MESSAGES: string[] = [
  'সবাইকে বোকা বানালাম!',
  'আজ খুব বাজে লস হয়ে গেল',
  'আমার মন পড়তে পারবে না',
  'কে আমার কয়েন নিল?',
  'দারুণ চাল ছিল!',
  'পরের বার দেখে নেব',
];

export interface ItemDef {
  id: ItemId;
  name: string;
  investmentCost: number;
  normalProfit: number;
  basePrice: number;
  awningMain: string;
  awningStripe: string;
  accentBg: string;
  accentBorder: string;
  signBg: string;
  keyNum: string;
}

export interface BasicPowerDef {
  id: BasicPowerId;
  name: string;
  shortDesc: string;
  needsTarget: boolean;
  needsItem: boolean;
  timing: 'pre_lock' | 'post_lock';
  color: string;
}

export interface SpecialPowerDef {
  id: SpecialPowerId;
  name: string;
  shortDesc: string;
  activationType: 'passive' | 'active';
  color: string;
}

export interface EventDef {
  id: EventId;
  name: string;
  shortDesc: string;
  color: string;
}

export interface CharacterDef {
  id: PlayerId;
  name: string;
  roleLabel: string;
  bio: string;
  accent: string;
}

export type AnnouncementCategory =
  | 'no_sales_three'
  | 'active_two'
  | 'double_profit'
  | 'recession'
  | 'preference'
  | 'risk_warning'
  | 'opportunity'
  | 'mysterious'
  | 'history_rumor';

export type AnnouncementClaim =
  | { kind: 'inactive_set'; items: ItemId[] }
  | { kind: 'active_set'; items: ItemId[] }
  | { kind: 'double_profit'; item: ItemId }
  | { kind: 'opportunity'; item: ItemId }
  | { kind: 'item_active'; item: ItemId }
  | { kind: 'item_inactive'; item: ItemId }
  | { kind: 'recession' };

export interface MarketAnnouncement {
  id: string;
  slot: 1 | 2;
  category: AnnouncementCategory;
  templateKey: string;
  text: string;
  mentionedItems: ItemId[];
  claim: AnnouncementClaim;
  // Strictly HIDDEN until Keen Hearing investigates OR end-of-round Market Report!
  isTrue: boolean;
  // Whether this announcement activates a real bonus when true & item is active
  bonusKind?: 'double_profit' | 'opportunity';
  bonusItem?: ItemId;
  // Human verification status via Keen Hearing (Paka Kan)
  verifiedForPlayer?: boolean;
  // Optional factual note about previous round (for history-based rumors)
  historyFact?: string;
}

export interface RoundAnnouncementState {
  announcements: MarketAnnouncement[];
  doubleProfitItems: ItemId[];
  opportunityBonusItems: ItemId[];
}

export interface Rumour {
  id: string;
  text: string;
  itemId: ItemId;
  isTrue: boolean;
  isFakeByPower?: boolean;
  sourceName?: string;
  sourceId?: PlayerId;
  kind: 'crowded' | 'quiet' | 'demand';
  targetPlayerId?: PlayerId;
  warnedForPlayer?: boolean;
  targetRound?: number;
}

export interface PlayerState {
  id: PlayerId;
  name: string;
  isHuman: boolean;
  coins: number;
  // Basic Power (manual selection for player, 2-profitable-round refill system)
  basicPower: BasicPowerId;
  basicPowerCharges: number;
  basicPowerReadyRound: number;
  basicPowerUsedRound: number | null;
  profitableRoundsSinceBasicUse: number;
  basicPowerRevealed: boolean;
  streak: number;
  // Special Power (randomly assigned with equal chance; each power has its own duration/activation rule!)
  specialPower: SpecialPowerId;
  specialPowerCharges: number;
  specialPowerUsed: boolean;
  specialPowerRefilled: boolean;
  specialPowerRevealed: boolean;
  specialPowerCooldownUntilRound: number | null;
  // Round state
  lastPowerTarget: PlayerId | null;
  lastRoundEarned: number;
  lastRoundDelta: number;
  totalEarnedIncome: number;
  soloEarnCounts: Partial<Record<ItemId, number>>;
  claim: ItemId | null;
  pick: ItemId | null;
  switchedByDalal: boolean;
  mood: CharacterMood;
  bubbleText: string | null;
  bubbleTone: 'normal' | 'bluff' | 'alert' | 'happy';
  armedBasicPower: boolean;
  armedTargetId: PlayerId | null;
  attractionActiveThisRound: boolean;
  deceiverActiveThisRound: boolean;
  keenHearingActiveThisRound: boolean;
}

export interface PowerLogEntry {
  actorId: PlayerId;
  actorName: string;
  powerKind: 'basic' | 'special';
  powerId: BasicPowerId | SpecialPowerId;
  targetId?: PlayerId;
  targetName?: string;
  blockedBy?: SpecialPowerId;
  amount?: number;
  itemId?: ItemId;
  description: string;
}

export interface RoundPlayerResult {
  playerId: PlayerId;
  name: string;
  claim: ItemId;
  pick: ItemId;
  bluffed: boolean;
  switchedByDalal: boolean;
  isActive: boolean;
  sellersCount: number;
  investmentCost: number;
  normalProfit: number;
  normalShare: number;
  exclusiveBonus: boolean;
  exclusiveBonusAmount: number;
  soloMultiplier: number;
  soloEarnCount: number;
  announcementBonusKind: 'double_profit' | 'opportunity' | null;
  announcementBonusAmount: number;
  baseProfit: number; // normalShare + exclusiveBonusAmount + announcementBonusAmount
  attractionTriggered: boolean;
  attractionFailed: boolean;
  attractionBonus: number;
  redirectedLoss: number;
  grossEarnings: number;
  businessProfit: number; // grossEarnings - investmentCost (exact revenue minus expense)
  stealDelta: number;
  deceiverActive: boolean;
  deceiverGain: number;
  deceiverLost: number;
  declaredItemActive: boolean;
  honestyBonus: number;
  brokerActive: boolean;
  brokerProfitCollected: number;
  brokerLossPaid: number;
  brokerShareDelta: number;
  netDelta: number;
  finalAwardedPoints: number;
  coinsAfter: number;
  recharged: boolean;
  usedBasicPower: BasicPowerId | null;
  usedSpecialPower: SpecialPowerId | null;
}

export type TransactionType =
  | 'investment'
  | 'market_sale'
  | 'solo_bonus'
  | 'honesty_bonus'
  | 'thief_transfer'
  | 'attraction_transfer'
  | 'deceiver_transfer'
  | 'broker_commission'
  | 'broker_loss_comp';

export interface FinancialTransaction {
  id: string;
  round: number;
  type: TransactionType;
  initiatorId: PlayerId | 'market';
  initiatorName: string;
  recipientId: PlayerId | 'market';
  recipientName: string;
  originalAmount: number;
  percentageApplied: number | null;
  amountTransferred: number;
  remainingAmount: number;
  finalBalance: number | null;
  description: string;
}

export interface PointCalculationAuditEntry {
  round: number;
  playerId: PlayerId;
  playerName: string;
  coinsBefore: number;
  actualEarnedPoints: number;
  applicableBonusPoints: number;
  deductedPoints: number;
  calculatedNetDelta: number;
  finalAwardedPoints: number;
  coinsAfter: number;
  breakdown: {
    normalShare: number;
    exclusiveBonusAmount: number;
    announcementBonusAmount: number;
    attractionBonus: number;
    honestyBonus: number;
    stealGain: number;
    deceiverGain: number;
    brokerProfitShareIn: number;
    investmentCost: number;
    redirectedLoss: number;
    stealLoss: number;
    deceiverLost: number;
    brokerLossShareOut: number;
  };
}

export interface RoundRecord {
  round: number;
  event: EventId;
  activeItems: ItemId[];
  inactiveItems: ItemId[];
  blockedItem: ItemId | null;
  announcements: MarketAnnouncement[];
  activatedBonusItems: { itemId: ItemId; kind: 'double_profit' | 'opportunity' }[];
  rumours: Rumour[];
  results: RoundPlayerResult[];
  powerLogs: PowerLogEntry[];
  pointAudit?: PointCalculationAuditEntry[];
  transactions?: FinancialTransaction[];
  refillLeaderId?: PlayerId | null;
  refillSpecialPowerId?: SpecialPowerId | null;
}

export interface MarketIntelReport {
  activatedAtRound: number;
  entries: { round: number; activeItems: ItemId[] }[];
}

export interface GameSettings {
  gender: PlayerGender;
  musicMuted: boolean;
  sfxMuted: boolean;
  volume: number;
  aiSpeed: AISpeed;
  reducedMotion: boolean;
}

export interface PlayerSetup {
  gender: PlayerGender;
  basicPower: BasicPowerId;
  dealtSpecialPowers?: Record<PlayerId, SpecialPowerId>;
}

export const TOTAL_ROUNDS = 8;
export const STARTING_COINS = 50;
export const PICK_TIMER_SECONDS = 30;
export const POST_LOCK_TIMER_SECONDS = 15;
export const ACTIVE_CATEGORIES_PER_ROUND = 2;

export const ITEM_ORDER: ItemId[] = ['mishti', 'phul', 'khelna', 'mudi', 'cha'];

export const ITEMS: Record<ItemId, ItemDef> = {
  mishti: {
    id: 'mishti',
    name: 'মিষ্টি',
    investmentCost: 5,
    normalProfit: 30,
    basePrice: 30,
    awningMain: '#d95b5b',
    awningStripe: '#fff1e6',
    accentBg: '#ffe8e6',
    accentBorder: '#d95b5b',
    signBg: '#a63838',
    keyNum: '1',
  },
  phul: {
    id: 'phul',
    name: 'ফুল',
    investmentCost: 5,
    normalProfit: 30,
    basePrice: 30,
    awningMain: '#e59417',
    awningStripe: '#fff7dc',
    accentBg: '#fff3cf',
    accentBorder: '#d98a10',
    signBg: '#9a5a0c',
    keyNum: '2',
  },
  khelna: {
    id: 'khelna',
    name: 'খেলনা',
    investmentCost: 3,
    normalProfit: 20,
    basePrice: 20,
    awningMain: '#2f6db0',
    awningStripe: '#eef6ff',
    accentBg: '#e4f0ff',
    accentBorder: '#2f6db0',
    signBg: '#204d7d',
    keyNum: '3',
  },
  mudi: {
    id: 'mudi',
    name: 'মুদি',
    investmentCost: 10,
    normalProfit: 60,
    basePrice: 60,
    awningMain: '#4d8b55',
    awningStripe: '#eff7ee',
    accentBg: '#e4f3e5',
    accentBorder: '#4d8b55',
    signBg: '#2e5d34',
    keyNum: '4',
  },
  cha: {
    id: 'cha',
    name: 'চা',
    investmentCost: 2,
    normalProfit: 15,
    basePrice: 15,
    awningMain: '#8f5932',
    awningStripe: '#fbf0e1',
    accentBg: '#f6e8d5',
    accentBorder: '#8f5932',
    signBg: '#5c341a',
    keyNum: '5',
  },
};

export const BASIC_POWER_ORDER: BasicPowerId[] = ['goyenda', 'chor', 'ghoshok', 'dalal'];

export const BASIC_POWER_UNLOCK_ROUND: Record<BasicPowerId, number> = {
  goyenda: 3, // Available after Round 2 ends
  ghoshok: 1, // Available from Round 1
  chor: 1,
  dalal: 1,
};

export const BASIC_POWER_REFILL_PROFIT_ROUNDS = 2;

export const BASIC_POWER_COOLDOWN_ROUNDS: Record<BasicPowerId, number> = {
  goyenda: 0,
  ghoshok: 0,
  chor: 0,
  dalal: 0,
};

export function getBasicPowerCooldownRemaining(
  player: Pick<PlayerState, 'basicPower' | 'basicPowerCharges' | 'basicPowerReadyRound'>,
  currentRound: number
): number {
  const minUnlock = BASIC_POWER_UNLOCK_ROUND[player.basicPower];
  if (currentRound < minUnlock) return minUnlock - currentRound;
  return 0;
}

export function isBasicPowerAvailable(
  player: Pick<PlayerState, 'basicPower' | 'basicPowerCharges' | 'basicPowerReadyRound'>,
  currentRound: number,
  event: EventId
): boolean {
  if (event === 'loadshedding') return false;
  if (player.basicPowerCharges <= 0) return false;
  return currentRound >= BASIC_POWER_UNLOCK_ROUND[player.basicPower];
}

export const BASIC_POWERS: Record<BasicPowerId, BasicPowerDef> = {
  goyenda: {
    id: 'goyenda',
    name: 'মার্কেট ইন্টেলিজেন্স',
    shortDesc: 'রাউন্ড ৩ থেকে চালু: শুধু বর্তমান রাউন্ডের আসল ২টি চালু ব্যবসা গোপনে দেখুন (কোনো অতিরিক্ত আয় নেই)। (২টি লাভজনক রাউন্ডে রিফিল)',
    needsTarget: false,
    needsItem: false,
    timing: 'pre_lock',
    color: '#2563eb',
  },
  chor: {
    id: 'chor',
    name: 'চোর',
    shortDesc: 'একজনের বর্তমান ব্যালেন্সের ২৫% (₹১৫০ বা কম হলে) অথবা ৫০% (₹১৫০-এর বেশি হলে) চুরি করুন। (২টি লাভজনক রাউন্ডে রিফিল)',
    needsTarget: true,
    needsItem: false,
    timing: 'pre_lock',
    color: '#b91c1c',
  },
  ghoshok: {
    id: 'ghoshok',
    name: 'Future Predict',
    shortDesc: 'রাউন্ড ১ থেকে চালু: পরবর্তী রাউন্ডে কোন ২টি ব্যবসা চালু হতে পারে তার পূর্বাভাস দেখুন (কোনো অতিরিক্ত আয় নেই)। (২টি লাভজনক রাউন্ডে রিফিল)',
    needsTarget: false,
    needsItem: true,
    timing: 'pre_lock',
    color: '#c2410c',
  },
  dalal: {
    id: 'dalal',
    name: 'দালাল',
    shortDesc: 'সবাই বেছে নেওয়ার পর আপনার ব্যবসাটি কতজন নিয়েছে জেনে বদলানোর সুযোগ নিন। সাথে শুধু সেই রাউন্ডে অন্যদের লাভের ৫০% পাবেন ও ক্ষতির ২৫% ক্ষতিপূরণ দেবেন। (২টি লাভজনক রাউন্ডে রিফিল)',
    needsTarget: false,
    needsItem: false,
    timing: 'post_lock',
    color: '#7c3aed',
  },
};

export const SPECIAL_POWER_ORDER: SpecialPowerId[] = ['deceiver', 'tala', 'akarshon', 'paka_kan'];

export const SPECIAL_POWERS: Record<SpecialPowerId, SpecialPowerDef> = {
  deceiver: {
    id: 'deceiver',
    name: 'ধোঁকাবাজ',
    shortDesc: 'যেকোনো ১টি রাউন্ডে চালু করুন: সেই রাউন্ডে অন্য সব লাভবান খেলোয়াড়ের ইনকামের ৭৫% আপনি পাবেন (তারা বাকি ২৫% পাবে)।',
    activationType: 'active',
    color: '#6d28d9',
  },
  tala: {
    id: 'tala',
    name: 'তালা',
    shortDesc: 'স্বয়ংক্রিয়ভাবে সক্রিয়: অন্য কেউ চুরি করতে এলে তা আটকে দেয় এবং একবার আটকালেই ব্যবহৃত হয়।',
    activationType: 'passive',
    color: '#475569',
  },
  akarshon: {
    id: 'akarshon',
    name: 'ক্রেতা আকর্ষণ',
    shortDesc: 'নিজের সময়মতো ১ রাউন্ডের জন্য চালু করুন: প্রতিদ্বন্দ্বী দোকানের ৫০% ক্রেতা টেনে আনে (নিষ্ক্রিয় হলেও খরচ হয়)।',
    activationType: 'active',
    color: '#0f766e',
  },
  paka_kan: {
    id: 'paka_kan',
    name: 'পাকা কান',
    shortDesc: 'ঘোষণার নিচে বাটন চেপে চালু করুন: এই রাউন্ডের বাজার ঘোষণার সত্য/মিথ্যা শুধু আপনাকেই জানাবে! (১ বার ব্যবহারযোগ্য)',
    activationType: 'active',
    color: '#b45309',
  },
};

export type SpecialPowerStatus = 'active' | 'ready' | 'consumed' | 'cooldown' | 'refilled';

export const SPECIAL_POWER_STATUS_LABELS: Record<SpecialPowerStatus, string> = {
  active: 'সক্রিয়',
  ready: 'ব্যবহারের জন্য প্রস্তুত',
  consumed: 'ব্যবহৃত',
  cooldown: 'কুলডাউন',
  refilled: 'রিফিল হয়েছে',
};

export function getSpecialPowerStatus(
  player: Pick<
    PlayerState,
    | 'specialPower'
    | 'specialPowerCharges'
    | 'specialPowerRefilled'
    | 'specialPowerCooldownUntilRound'
    | 'keenHearingActiveThisRound'
    | 'deceiverActiveThisRound'
    | 'attractionActiveThisRound'
  >,
  currentRound?: number
): SpecialPowerStatus {
  if (
    player.keenHearingActiveThisRound ||
    player.deceiverActiveThisRound ||
    player.attractionActiveThisRound
  ) {
    return 'active';
  }
  if (player.specialPowerCharges <= 0) {
    if (
      player.specialPower === 'paka_kan' &&
      player.specialPowerCooldownUntilRound !== null &&
      currentRound !== undefined &&
      currentRound < player.specialPowerCooldownUntilRound
    ) {
      return 'cooldown';
    }
    return 'consumed';
  }
  if (player.specialPowerRefilled) return 'refilled';
  return player.specialPower === 'tala' ? 'active' : 'ready';
}

export const EVENTS: Record<EventId, EventDef> = {
  normal: {
    id: 'normal',
    name: 'স্বাভাবিক দিন',
    shortDesc: 'নতুনগঞ্জের বাজারে আজ শান্ত আবহাওয়া, ৫টির মধ্যে ২টি ব্যবসা চালু থাকবে।',
    color: '#0f766e',
  },
  loadshedding: {
    id: 'loadshedding',
    name: 'লোডশেডিং',
    shortDesc: 'বিদ্যুৎ নেই! এই রাউন্ডে কোনো ক্ষমতা কাজ করবে না।',
    color: '#334155',
  },
  pujo: {
    id: 'pujo',
    name: 'পুজোর ভিড়',
    shortDesc: 'উৎসবের দিন! বাজারে আনন্দের আমেজ, তবে সব ব্যবসার লাভ স্বাভাবিক (1x) থাকবে।',
    color: '#c2410c',
  },
  roadblock: {
    id: 'roadblock',
    name: 'রাস্তা বন্ধ',
    shortDesc: 'বৃষ্টি ও যানজটে বাজার উত্তপ্ত! ফলাফল প্রকাশের পর বন্ধ দোকান দেখা যাবে।',
    color: '#b91c1c',
  },
};

export const CHARACTERS: Record<PlayerId, CharacterDef> = {
  player: {
    id: 'player',
    name: 'আপনি',
    roleLabel: 'তরুণ দোকানদার',
    bio: 'নতুনগঞ্জের নতুন তারকা—বুদ্ধি আর ব্লাফিংয়ে সবাইকে চমকে দিন!',
    accent: '#0f766e',
  },
  ratanda: {
    id: 'ratanda',
    name: 'রতনদা',
    roleLabel: 'হিসাবি প্রবীণ',
    bio: 'চশমার আড়ালে সব হিসাব কষে রাখেন, হুট করে ঝুঁকি নেন না।',
    accent: '#475569',
  },
  mitali: {
    id: 'mitali',
    name: 'মিতালি',
    roleLabel: 'ব্লাফিং ওস্তাদ',
    bio: 'মিষ্টি হেসে উল্টো কথা বলতেই ওস্তাদ, ওর কথায় সহজে ভুলবেন না!',
    accent: '#ca8a04',
  },
  bablu: {
    id: 'bablu',
    name: 'বাবলু',
    roleLabel: 'দুরন্ত ছোকরা',
    bio: 'কখন কী করবে নিজেও জানে না—খেয়ালি, মজার আর অপ্রত্যাশিত!',
    accent: '#dc2626',
  },
  gopal: {
    id: 'gopal',
    name: 'গোপাল',
    roleLabel: 'সাহসী ব্যবসায়ী',
    bio: 'বড় বিনিয়োগে ভরসা রাখে, একাই বাজার জেতার ঝুঁকি নিতে ভালোবাসে!',
    accent: '#15803d',
  },
};

export const PLAYER_ORDER: PlayerId[] = ['player', 'ratanda', 'mitali', 'bablu', 'gopal'];

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBn(value: number | string): string {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

/**
 * Exact integer-paise currency primitives.
 * All financial calculations run strictly in integer paise (₹1 = 100 paise)
 * to eliminate IEEE 754 floating-point drift and rounding creation/loss of money.
 */
export function toPaise(rupees: number): number {
  return Math.round((rupees + Number.EPSILON) * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

/**
 * Computes exact integer-paise percentage using consistent half-up rounding.
 * Caller always assigns (originalPaise - takenPaise) as the remaining share
 * so total distributed ALWAYS equals originalPaise.
 */
export function percentOfPaise(amountPaise: number, percent: number): number {
  const safe = Math.round(amountPaise);
  const abs = Math.abs(safe);
  const res = Math.floor((abs * percent + 50) / 100);
  return safe < 0 ? -res : res;
}

/**
 * Thief (চোর) steal calculation from the victim's current balance (in integer paise):
 * - Current balance <= ₹150 (15000 paise) -> 25%
 * - Current balance > ₹150 (15000 paise) -> 50%
 * Exact boundary: ₹150.00 belongs to the 25% tier (₹37.50).
 */
export const THIEF_HIGH_BALANCE_THRESHOLD_PAISE = 15000;

export function calculateThiefStealFromPaise(currentBalancePaise: number): {
  currentBalancePaise: number;
  percentage: 25 | 50;
  stolenPaise: number;
  remainingPaise: number;
} {
  const safeBalancePaise = Math.max(0, Math.round(currentBalancePaise));
  const percentage: 25 | 50 = safeBalancePaise > THIEF_HIGH_BALANCE_THRESHOLD_PAISE ? 50 : 25;
  const stolenPaise = Math.min(safeBalancePaise, percentOfPaise(safeBalancePaise, percentage));
  return {
    currentBalancePaise: safeBalancePaise,
    percentage,
    stolenPaise,
    remainingPaise: safeBalancePaise - stolenPaise,
  };
}

/**
 * Splits totalPaise across `parts` recipients so the sum equals totalPaise EXACTLY.
 * Any remainder paise (at most parts - 1) are distributed +1 paisa each to the first recipients.
 */
export function splitPaiseEqually(totalPaise: number, parts: number): number[] {
  if (parts <= 0) return [];
  const sign = totalPaise < 0 ? -1 : 1;
  const abs = Math.abs(Math.round(totalPaise));
  const base = Math.floor(abs / parts);
  const remainder = abs - base * parts;
  return Array.from({ length: parts }, (_, idx) => sign * (base + (idx < remainder ? 1 : 0)));
}

export function roundMoney(val: number): number {
  return fromPaise(toPaise(val));
}

export function formatMoney(val: number): string {
  const rounded = roundMoney(val);
  const abs = Math.abs(rounded);
  const isWhole = Math.abs(abs - Math.round(abs)) < 0.001;
  const pretty = isWhole ? String(Math.round(abs)) : abs.toFixed(2);
  const bn = toBn(pretty);
  return rounded < 0 ? `-₹${bn}` : `₹${bn}`;
}

export function getEffectiveNormalProfit(itemId: ItemId, _event: EventId): number {
  return ITEMS[itemId].normalProfit;
}

export function getSoloMultiplier(soloEarnCount: number): number {
  if (soloEarnCount === 1) return 1.5;
  if (soloEarnCount === 2) return 1.3;
  return 1;
}

export function calculateItemPayout(
  itemId: ItemId,
  sellersCount: number,
  event: EventId,
  isActive: boolean,
  soloStage = 1
): number {
  if (!isActive || sellersCount <= 0) {
    return 0;
  }
  const normal = getEffectiveNormalProfit(itemId, event);
  if (sellersCount === 1) {
    return roundMoney(normal * getSoloMultiplier(soloStage));
  }
  return roundMoney(normal / sellersCount);
}
