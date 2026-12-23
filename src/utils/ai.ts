import {
  EventId,
  getEffectiveNormalProfit,
  getSoloMultiplier,
  ITEM_ORDER,
  ItemId,
  ITEMS,
  MarketAnnouncement,
  PlayerId,
  PlayerState,
  RoundRecord,
  Rumour,
} from '../types/game';
import { getAffordableItems, getAvailablePowerTargets, randomPick } from './gameLogic';

// Strict fair-play public snapshot passed to AI decision makers.
// Never contains active demand items OR other players' hidden locked picks OR unverified announcement truth values!
export interface PublicGameSnapshot {
  round: number;
  event: EventId;
  rumours: Rumour[];
  history: RoundRecord[];
  publicClaims: Record<PlayerId, ItemId | null>;
  publicCoins: Record<PlayerId, number>;
  publicTotalEarned?: Record<PlayerId, number>;
  spiedPick?: { targetId: PlayerId; itemId: ItemId } | null;
  warnedFakeRumourIds?: string[];
  verifiedAnnouncement?: { claim: MarketAnnouncement['claim']; isTrue: boolean } | null;
  verifiedAnnouncements?: { claim: MarketAnnouncement['claim']; isTrue: boolean }[] | null;
  // Strictly private to an AI that activated Market Intelligence or Announcer for that round!
  privateMarketIntel?: Record<number, ItemId[]> | null;
}

interface PersonalityProfile {
  bluffRate: number;
  crowdAvoidance: number;
  riskAppetite: number;
  noise: number;
  useBasicBias: number;
  useSpecialBias: number;
  claimLines: string[];
  truthLines: string[];
  bluffRevealLines: string[];
  happyLines: string[];
  sadLines: string[];
  basicLines: {
    goyenda: string[];
    chor: string[];
    ghoshok: string[];
    dalal: string[];
  };
  attractionLines: string[];
}

const PROFILES: Record<Exclude<PlayerId, 'player'>, PersonalityProfile> = {
  ratanda: {
    bluffRate: 0.25,
    crowdAvoidance: 0.88,
    riskAppetite: 0.35,
    noise: 2.2,
    useBasicBias: 0.45,
    useSpecialBias: 0.34,
    claimLines: [
      'হিসাব বলছে আজ {item} ভালো যাবে।',
      'আমি {item} নিয়েই বসছি, দেখি কী হয়।',
      'অভিজ্ঞতা বলে আজ {item} মন্দ নয়।',
    ],
    truthLines: ['আমি কথার নড়চড় করি না।'],
    bluffRevealLines: ['হুঁ, বাজারে একটু কৌশল না করলে চলে না!'],
    happyLines: ['বাহ! হিসাবটা একদম মিলে গেছে!', 'ধীরে চললে লাভটা পাকা হয়।'],
    sadLines: ['ইশ! অঙ্কে একটু ভুল হয়ে গেল।', 'আজকের হাটটা জমে ওঠেনি।'],
    basicLines: {
      goyenda: ['একটু খোঁজ নিয়ে নিই কে কী ভাবছে...'],
      chor: ['ক্ষমা কোরো, ব্যবসার নিয়মেই নিলাম।'],
      ghoshok: ['একটা ছোট খবর ছড়িয়ে দিই...'],
      dalal: ['দালালের সাহায্য নিয়ে রাখলাম!'],
    },
    attractionLines: ['সঠিক সময়ে ক্রেতা টেনে নিই!'],
  },
  mitali: {
    bluffRate: 0.56,
    crowdAvoidance: 0.72,
    riskAppetite: 0.6,
    noise: 3.4,
    useBasicBias: 0.5,
    useSpecialBias: 0.4,
    claimLines: [
      'আজ কিন্তু {item} ছাড়া কিছু দেখছি না!',
      'আমি {item} নেব—বিশ্বাস করলে করো!',
      'সবাই শোনো, আমার পছন্দ {item}!',
    ],
    truthLines: ['মাঝে মাঝে সত্যিও বলি গো!'],
    bluffRevealLines: ['হা হা! আমার কথায় ভুলে গেলে নাকি?', 'চোখ কান খোলা রাখো!'],
    happyLines: ['দারুণ! ব্লাফিং কাকে বলে দেখলে তো?', 'জিতে গেলাম, মিষ্টি খাওয়াও!'],
    sadLines: ['উফ, আজ তোমরা ধরে ফেললে!', 'পরের রাউন্ডে বুঝিয়ে দেব!'],
    basicLines: {
      goyenda: ['দেখি তো কে লুকোচুরি খেলছে!'],
      chor: ['একটু ধার নিচ্ছি, পরে দেখা যাবে!'],
      ghoshok: ['একটা মিষ্টি গুজব ছাড়ছি, সামলে!'],
      dalal: ['শেষ মুহূর্তে পাল্টানোর সুযোগ রাখলাম!'],
    },
    attractionLines: ['সব ক্রেতা আজ আমার দোকানে!'],
  },
  bablu: {
    bluffRate: 0.44,
    crowdAvoidance: 0.46,
    riskAppetite: 0.5,
    noise: 5.5,
    useBasicBias: 0.55,
    useSpecialBias: 0.46,
    claimLines: [
      'ওরে বাপরে, আজ {item} জমবে!',
      'আমি তো {item} নেব ভাবছি, হা হা!',
      'ধুর, {item} নিয়েই নেমে পড়লাম!',
    ],
    truthLines: ['আরে, সত্যিই তো নিয়েছিলাম!'],
    bluffRevealLines: ['হি হি! বোকা বানালাম!', 'খেয়াল বদলে গেল ভাই!'],
    happyLines: ['ইয়েস! আজ তো জব্বর লাভ!', 'বাবলুর খেল দেখলে!'],
    sadLines: ['আরে ধুর! কপালটাই খারাপ!', 'সবাই আমার পেছনে লাগল নাকি!'],
    basicLines: {
      goyenda: ['উঁকি মেরে দেখি তো!', 'কী লুকাচ্ছো ভাই?'],
      chor: ['হাতসাফাইয়ের সময়! ধন্যবাদ!', 'টাকাটা ভালো লাগল!'],
      ghoshok: ['একটা চটকদার গুজব ছেড়ে দিই!'],
      dalal: ['দালালকে বলে রাখি, পরে দেখা যাবে!'],
    },
    attractionLines: ['আরে আসো আসো, আমার দোকানে দারুণ জিনিস!'],
  },
  gopal: {
    bluffRate: 0.34,
    crowdAvoidance: 0.65,
    riskAppetite: 0.85,
    noise: 3.0,
    useBasicBias: 0.48,
    useSpecialBias: 0.42,
    claimLines: [
      'বড় ঝুঁকি না নিলে বড় লাভ হয় না—{item} নিচ্ছি!',
      'আজ {item} নিয়েই খেলব!',
      'আমার মন বলছে {item} দারুণ জমবে!',
    ],
    truthLines: ['আমি যা বলি তাই করি!'],
    bluffRevealLines: ['ব্যবসায় একটু চমক থাকা দরকার!'],
    happyLines: ['জয় হোক! দারুণ লাভ হয়েছে!', 'বড় চাল, বড় পুরস্কার!'],
    sadLines: ['ওরে বাবা, বিনিয়োগটা ডুবে গেল!', 'পরের রাউন্ডে পুষিয়ে নেব!'],
    basicLines: {
      goyenda: ['আগে একটু জেনে নিই বাজারের হাল!'],
      chor: ['ব্যবসার কাজে একটু লাগবে, নিলাম!'],
      ghoshok: ['একটু হইচই ফেলে দিই বাজারে!'],
      dalal: ['ব্যবসার কৌশলে দালাল রাখলাম!'],
    },
    attractionLines: ['সবাই আমার দোকানের দিকে এসো!'],
  },
};

function computeExpectedScore(
  ai: PlayerState,
  item: ItemId,
  snap: PublicGameSnapshot
): number {
  const profile = PROFILES[ai.id as Exclude<PlayerId, 'player'>];
  const def = ITEMS[item];
  const normal = getEffectiveNormalProfit(item, snap.event);

  let estimatedOthers = 0;

  Object.entries(snap.publicClaims).forEach(([pid, claimed]) => {
    if (pid === ai.id || !claimed) return;
    if (snap.spiedPick && snap.spiedPick.targetId === pid) {
      if (snap.spiedPick.itemId === item) estimatedOthers += 1;
      return;
    }
    const trust =
      pid === 'ratanda' ? 0.65 : pid === 'mitali' ? 0.35 : pid === 'gopal' ? 0.56 : pid === 'bablu' ? 0.42 : 0.5;
    if (claimed === item) {
      estimatedOthers += trust * profile.crowdAvoidance;
    }
  });

  const recent = snap.history.slice(-2);
  if (recent.length > 0) {
    let pickCount = 0;
    let totalPicks = 0;
    recent.forEach((r) => {
      r.results.forEach((res) => {
        if (res.playerId === ai.id) return;
        totalPicks += 1;
        if (res.pick === item) pickCount += 1;
      });
    });
    const histShare = totalPicks > 0 ? pickCount / totalPicks : 0.2;
    estimatedOthers += histShare * 1.1 * profile.crowdAvoidance;
  }

  snap.rumours.forEach((rm) => {
    if (rm.itemId !== item || rm.sourceId === ai.id) return;
    if (snap.warnedFakeRumourIds?.includes(rm.id)) return;
    if (rm.kind === 'crowded') estimatedOthers += 0.26;
    else if (rm.kind === 'quiet') estimatedOthers -= 0.2;
  });

  const clampedSellers = Math.max(1, Math.min(5, 1 + Math.max(0, estimatedOthers)));
  let pActive = 0.4;

  // Use ONLY verified announcement info (from active Keen Hearing), never unverified truth!
  const verifiedList: { claim: MarketAnnouncement['claim']; isTrue: boolean }[] = [];
  if (snap.verifiedAnnouncements && snap.verifiedAnnouncements.length > 0) {
    verifiedList.push(...snap.verifiedAnnouncements);
  } else if (snap.verifiedAnnouncement) {
    verifiedList.push(snap.verifiedAnnouncement);
  }

  for (const v of verifiedList) {
    const c = v.claim;
    if (c.kind === 'active_set') {
      if (v.isTrue) {
        pActive = c.items.includes(item) ? 0.98 : 0.02;
      } else if (c.items.includes(item)) {
        pActive = Math.min(pActive, 0.25);
      }
    } else if (c.kind === 'inactive_set') {
      if (v.isTrue) {
        if (c.items.includes(item)) {
          pActive = 0.02;
        } else {
          // If 3 items are inactive, remaining 2 are definitely active (0.98).
          // If 2 items are inactive (history pair), 2 of the remaining 3 are active (~0.67).
          pActive = c.items.length >= 3 ? Math.max(pActive, 0.98) : Math.max(pActive, 0.67);
        }
      }
    } else if (c.kind === 'item_active' && c.item === item) {
      pActive = v.isTrue ? 0.98 : 0.02;
    } else if (c.kind === 'item_inactive' && c.item === item) {
      pActive = v.isTrue ? 0.02 : 0.98;
    } else if (c.kind === 'double_profit' && c.item === item && v.isTrue) {
      pActive = 0.98;
    } else if (c.kind === 'opportunity' && c.item === item && v.isTrue) {
      pActive = 0.98;
    }
  }

  // Private exact market intel (strictly only for owning AI that activated Market Intelligence or Announcer)
  const ownIntel = snap.privateMarketIntel?.[snap.round];
  if (ownIntel && ownIntel.length > 0) {
    pActive = ownIntel.includes(item) ? 0.99 : 0.01;
  }

  const nextSoloMult = getSoloMultiplier((ai.soloEarnCounts?.[item] ?? 0) + 1);
  const expectedIfActive =
    clampedSellers <= 1.25 ? normal * nextSoloMult : normal / clampedSellers;
  const ev = pActive * expectedIfActive - def.investmentCost;

  const riskNudge = (profile.riskAppetite - 0.5) * (def.investmentCost * 0.65);
  const jitter = (Math.random() * 2 - 1) * profile.noise;
  return ev + riskNudge + jitter;
}

export function aiChooseClaim(
  ai: PlayerState,
  snap: PublicGameSnapshot
): { claim: ItemId; plannedPick: ItemId; bubble: string } {
  const profile = PROFILES[ai.id as Exclude<PlayerId, 'player'>];
  const affordable = getAffordableItems(ai.coins);
  const scored = affordable
    .map((id) => ({ id, score: computeExpectedScore(ai, id, snap) }))
    .sort((a, b) => b.score - a.score);

  const plannedPick =
    scored.length > 1 && Math.random() < (ai.id === 'bablu' ? 0.35 : 0.16)
      ? scored[1].id
      : scored[0].id;

  const willBluff = Math.random() < profile.bluffRate;
  let claim: ItemId = plannedPick;

  if (willBluff) {
    const bluffPool = ITEM_ORDER.filter((id) => id !== plannedPick).sort(
      (a, b) => ITEMS[b].normalProfit - ITEMS[a].normalProfit
    );
    claim = bluffPool.length > 0 ? randomPick(bluffPool.slice(0, 3)) : plannedPick;
  }

  const template = randomPick(profile.claimLines);
  const bubble = template.replace('{item}', ITEMS[claim].name);

  return { claim, plannedPick, bubble };
}

export function aiChooseSecretPick(
  ai: PlayerState,
  snap: PublicGameSnapshot
): ItemId {
  const affordable = getAffordableItems(ai.coins);
  const scored = affordable
    .map((id) => ({ id, score: computeExpectedScore(ai, id, snap) }))
    .sort((a, b) => b.score - a.score);

  const mistakeChance = ai.id === 'bablu' ? 0.32 : ai.id === 'mitali' ? 0.18 : 0.14;
  if (scored.length > 1 && Math.random() < mistakeChance) {
    return scored[1].id;
  }
  return scored[0].id;
}

export function aiDecideBasicPower(
  ai: PlayerState,
  allPlayers: PlayerState[],
  snap: PublicGameSnapshot
): {
  useBasic: boolean;
  targetId?: PlayerId;
  fakeItemId?: ItemId;
  bubble?: string;
} {
  if (
    snap.event === 'loadshedding' ||
    ai.basicPowerCharges <= 0
  ) {
    return { useBasic: false };
  }

  const profile = PROFILES[ai.id as Exclude<PlayerId, 'player'>];
  const chance = snap.round === 8 ? 0.88 : ai.basicPower === 'goyenda' ? 0.72 : profile.useBasicBias;
  if (Math.random() > chance) {
    return { useBasic: false };
  }

  const targets = getAvailablePowerTargets(ai, allPlayers);

  if (ai.basicPower === 'chor') {
    if (targets.length === 0) return { useBasic: false };
    const earnedMap: Partial<Record<PlayerId, number>> = snap.publicTotalEarned ?? {};
    const richest = [...targets].sort(
      (a, b) => (earnedMap[b] ?? 0) - (earnedMap[a] ?? 0) || (snap.publicCoins[b] ?? 0) - (snap.publicCoins[a] ?? 0)
    )[0];
    if ((earnedMap[richest] ?? 0) < 4) return { useBasic: false };
    return {
      useBasic: true,
      targetId: richest,
      bubble: randomPick(profile.basicLines.chor),
    };
  }

  if (ai.basicPower === 'goyenda') {
    // Market Intelligence: unlocks Round 3+, no target needed!
    if (snap.round < 3) return { useBasic: false };
    return {
      useBasic: true,
      bubble: 'মার্কেট ইন্টেলিজেন্স চালু করলাম!',
    };
  }

  if (ai.basicPower === 'ghoshok') {
    // Upgraded Announcer: unlocks Round 1, reveals NEXT round (so skip in Round 8!)
    if (snap.round >= 8) return { useBasic: false };
    return {
      useBasic: true,
      fakeItemId: randomPick(ITEM_ORDER),
      bubble: randomPick(profile.basicLines.ghoshok),
    };
  }

  // dalal (Broker)
  return {
    useBasic: true,
    bubble: randomPick(profile.basicLines.dalal),
  };
}

export function aiDecideActiveSpecialPower(
  ai: PlayerState,
  snap: PublicGameSnapshot
): { useSpecial: boolean; investigateSlot?: 1 | 2; bubble?: string } {
  if (snap.event === 'loadshedding' || ai.specialPowerCharges <= 0) {
    return { useSpecial: false };
  }

  const profile = PROFILES[ai.id as Exclude<PlayerId, 'player'>];
  const chance =
    snap.round === 8 ? 0.95 : snap.round >= 6 ? 0.55 : profile.useSpecialBias;
  if (Math.random() > chance) {
    return { useSpecial: false };
  }

  if (ai.specialPower === 'akarshon') {
    return {
      useSpecial: true,
      bubble: randomPick(profile.attractionLines),
    };
  }
  if (ai.specialPower === 'deceiver') {
    return {
      useSpecial: true,
      bubble: 'আজকের সব লাভ আমার পকেটে!',
    };
  }
  if (ai.specialPower === 'paka_kan') {
    return {
      useSpecial: true,
      bubble: 'পাকা কান দিয়ে ঘোষণাটা যাচাই করে নিলাম!',
    };
  }
  // tala (Lock) is automatic/passive — never manually activated!
  return { useSpecial: false };
}

/**
 * Broker (দালাল) post-lock switch decision based strictly on own item's seller count
 * and affordable options (NEVER sees active demand!).
 */
export function aiDecideDalalSwitch(
  ai: PlayerState,
  currentItem: ItemId,
  sameCount: number,
  snap: PublicGameSnapshot
): ItemId | null {
  if (sameCount <= 1) return null; // Already alone — keep it!
  if (sameCount === 2 && Math.random() < 0.55) return null;
  const affordable = getAffordableItems(ai.coins).filter((id) => id !== currentItem);
  if (affordable.length === 0) return null;
  const bestAlt = affordable
    .map((id) => ({ id, score: computeExpectedScore(ai, id, snap) }))
    .sort((a, b) => b.score - a.score)[0];
  return bestAlt?.id ?? null;
}

export function getAIOutcomeReaction(
  aiId: Exclude<PlayerId, 'player'>,
  opts: {
    bluffed: boolean;
    isActive: boolean;
    exclusiveBonus: boolean;
    attractionBonus: number;
    netDelta: number;
  }
): string {
  const profile = PROFILES[aiId];
  if (!opts.isActive) return randomPick(profile.sadLines);
  if (opts.exclusiveBonus || opts.attractionBonus > 0) {
    return opts.bluffed ? randomPick(profile.bluffRevealLines) : randomPick(profile.happyLines);
  }
  if (opts.netDelta > 0) return randomPick(profile.happyLines);
  return randomPick(profile.sadLines);
}
