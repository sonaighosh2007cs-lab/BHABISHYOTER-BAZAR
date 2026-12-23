import {
  ACTIVE_CATEGORIES_PER_ROUND,
  BASIC_POWER_ORDER,
  BASIC_POWER_REFILL_PROFIT_ROUNDS,
  BASIC_POWER_UNLOCK_ROUND,
  BasicPowerId,
  calculateItemPayout,
  getSoloMultiplier,
  EventId,
  FinancialTransaction,
  formatMoney,
  fromPaise,
  getEffectiveNormalProfit,
  ITEM_ORDER,
  ItemId,
  ITEMS,
  MarketAnnouncement,
  percentOfPaise,
  PLAYER_ORDER,
  PlayerId,
  PlayerSetup,
  PlayerState,
  PointCalculationAuditEntry,
  PowerLogEntry,
  roundMoney,
  RoundPlayerResult,
  RoundRecord,
  Rumour,
  SPECIAL_POWER_ORDER,
  SpecialPowerId,
  splitPaiseEqually,
  STARTING_COINS,
  toBn,
  toPaise,
  TOTAL_ROUNDS,
} from '../types/game';

export function randomPick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Randomly assigns one Special Power independently to EACH of the 5 players
 * with equal probability (25% each). Duplicates across players ARE allowed!
 */
export function dealRandomSpecialPowers(): Record<PlayerId, SpecialPowerId> {
  return {
    player: randomPick(SPECIAL_POWER_ORDER),
    ratanda: randomPick(SPECIAL_POWER_ORDER),
    mitali: randomPick(SPECIAL_POWER_ORDER),
    bablu: randomPick(SPECIAL_POWER_ORDER),
    gopal: randomPick(SPECIAL_POWER_ORDER),
  };
}

/**
 * Assigns Basic Powers to the 4 AI opponents based on the human player's choice:
 * the other 3 Basic Powers are shuffled among 3 AIs, and the 4th AI gets 1 random Basic Power.
 */
export function dealAIBasicPowers(humanBasicPower: BasicPowerId): Record<Exclude<PlayerId, 'player'>, BasicPowerId> {
  const others = BASIC_POWER_ORDER.filter((p) => p !== humanBasicPower);
  const extra = randomPick(BASIC_POWER_ORDER);
  const pool = shuffleArray<BasicPowerId>([...others, extra]);
  return {
    ratanda: pool[0],
    mitali: pool[1],
    bablu: pool[2],
    gopal: pool[3],
  };
}

export function createInitialPlayers(setup: PlayerSetup): PlayerState[] {
  const specialMap: Record<PlayerId, SpecialPowerId> =
    setup.dealtSpecialPowers ?? dealRandomSpecialPowers();
  const aiBasics = dealAIBasicPowers(setup.basicPower);

  const names: Record<PlayerId, string> = {
    player: 'আপনি',
    ratanda: 'রতনদা',
    mitali: 'মিতালি',
    bablu: 'বাবলু',
    gopal: 'গোপাল',
  };

  return PLAYER_ORDER.map((id) => {
    const isHuman = id === 'player';
    return {
      id,
      name: names[id],
      isHuman,
      coins: STARTING_COINS,
      basicPower: isHuman ? setup.basicPower : aiBasics[id as Exclude<PlayerId, 'player'>],
      basicPowerCharges:
        BASIC_POWER_UNLOCK_ROUND[isHuman ? setup.basicPower : aiBasics[id as Exclude<PlayerId, 'player'>]] <= 1
          ? 1
          : 0,
      basicPowerReadyRound:
        BASIC_POWER_UNLOCK_ROUND[isHuman ? setup.basicPower : aiBasics[id as Exclude<PlayerId, 'player'>]],
      basicPowerUsedRound: null,
      profitableRoundsSinceBasicUse: 0,
      basicPowerRevealed: isHuman,
      streak: 0,
      specialPower: specialMap[id],
      specialPowerCharges: 1,
      specialPowerUsed: false,
      specialPowerRefilled: false,
      specialPowerRevealed: isHuman,
      specialPowerCooldownUntilRound: null,
      lastPowerTarget: null,
      lastRoundEarned: 0,
      lastRoundDelta: 0,
      totalEarnedIncome: 0,
      soloEarnCounts: {},
      claim: null,
      pick: null,
      switchedByDalal: false,
      mood: 'idle',
      bubbleText: null,
      bubbleTone: 'normal',
      armedBasicPower: false,
      armedTargetId: null,
      attractionActiveThisRound: false,
      deceiverActiveThisRound: false,
      keenHearingActiveThisRound: false,
    };
  });
}

/**
 * Randomly chooses exactly 2 of the 5 business categories as active selling categories.
 * Kept strictly hidden from all players and AI until selections are locked.
 */
export function pickActiveDemandItems(): ItemId[] {
  return shuffleArray(ITEM_ORDER).slice(0, ACTIVE_CATEGORIES_PER_ROUND);
}

/**
 * Generates the single authoritative hidden demand schedule for all 8 rounds
 * using the existing pickActiveDemandItems() market generator.
 * Market Intelligence and Announcer read strictly from this exact schedule.
 */
export function generateGameDemandSchedule(): Record<number, ItemId[]> {
  const schedule: Record<number, ItemId[]> = {};
  for (let r = 1; r <= TOTAL_ROUNDS; r += 1) {
    schedule[r] = pickActiveDemandItems();
  }
  return schedule;
}

/**
 * Market Intelligence (goyenda): reveals ONLY the exact 2 active businesses
 * for the CURRENT round, read strictly from the authoritative demandSchedule.
 * Never returns the next round or multiple rounds.
 */
export function getMarketIntelligenceIntel(
  demandSchedule: Record<number, ItemId[]>,
  currentRound: number
): { round: number; activeItems: ItemId[] } | null {
  if (currentRound < BASIC_POWER_UNLOCK_ROUND.goyenda || currentRound > TOTAL_ROUNDS) {
    return null;
  }
  const activeItems = demandSchedule[currentRound];
  if (!activeItems) return null;
  return { round: currentRound, activeItems: [...activeItems] };
}

/**
 * Announcer (ghoshok): reveals ONLY the exact 2 active businesses
 * for the immediately following NEXT round (currentRound + 1), read strictly
 * from the authoritative demandSchedule. Never returns currentRound or currentRound + 2.
 */
export function getAnnouncerIntel(
  demandSchedule: Record<number, ItemId[]>,
  currentRound: number
): { round: number; activeItems: ItemId[] } | null {
  const nextRound = currentRound + 1;
  if (currentRound < BASIC_POWER_UNLOCK_ROUND.ghoshok || nextRound > TOTAL_ROUNDS) {
    return null;
  }
  const activeItems = demandSchedule[nextRound];
  if (!activeItems) return null;
  return { round: nextRound, activeItems: [...activeItems] };
}

export function pickRoundEvent(round: number, history: RoundRecord[]): {
  event: EventId;
} {
  const seenEvents = new Set(history.map((h) => h.event));
  let event: EventId = 'normal';

  if (round === 1) {
    event = Math.random() < 0.35 ? 'pujo' : 'normal';
  } else if (round === 5) {
    event = Math.random() < 0.4 ? 'pujo' : 'normal';
  } else {
    const missing: EventId[] = (['pujo', 'roadblock', 'loadshedding'] as EventId[]).filter(
      (e) => !seenEvents.has(e)
    );
    const lastEvent = history[history.length - 1]?.event;

    if (missing.length > 0 && round >= 3 && Math.random() < 0.58) {
      event = randomPick(missing);
    } else if (Math.random() < 0.58) {
      const pool: EventId[] = (['pujo', 'roadblock', 'loadshedding'] as EventId[]).filter(
        (e) => e !== lastEvent && !(e === 'loadshedding' && round === 8)
      );
      event = randomPick(pool);
    } else {
      event = 'normal';
    }
  }

  return { event };
}

/**
 * Generates flavour rumours ONLY about rival player tendencies/past rounds.
 * Strictly NEVER hints at which 2 businesses are active in the current round's random demand!
 */
export function generateMarketRumours(
  round: number,
  event: EventId,
  history: RoundRecord[]
): Rumour[] {
  const rumours: Rumour[] = [];
  const firstItem = randomPick(ITEM_ORDER);
  const secondItem = randomPick(ITEM_ORDER.filter((i) => i !== firstItem));

  const lastRound = history[history.length - 1];
  const lastPopular = lastRound
    ? (() => {
        const counts: Record<ItemId, number> = { mishti: 0, phul: 0, khelna: 0, mudi: 0, cha: 0 };
        lastRound.results.forEach((r) => {
          counts[r.pick] += 1;
        });
        return ITEM_ORDER.reduce((a, b) => (counts[b] > counts[a] ? b : a));
      })()
    : firstItem;

  const isTrue1 = Math.random() < 0.55;

  if (isTrue1 && lastRound) {
    rumours.push({
      id: `r-${round}-1`,
      itemId: lastPopular,
      isTrue: true,
      kind: 'crowded',
      text: `গত রাউন্ডে ${ITEMS[lastPopular].name} নিয়ে সবচেয়ে বেশি ভিড় হয়েছিল—আজও কেউ কেউ সেটি নিতে পারে।`,
    });
  } else if (isTrue1) {
    rumours.push({
      id: `r-${round}-1`,
      itemId: firstItem,
      isTrue: true,
      kind: 'quiet',
      text: `আজ বাজারে ৫টির মধ্যে মাত্র ২টি ব্যবসা চালু হবে—কিন্তু কোন ২টি তা কেউ জানে না!`,
    });
  } else {
    const fakeTemplates = [
      `পাড়ায় কানাঘুষো চলছে: নাকি সবাই আজ ${ITEMS[firstItem].name}-এ ঝাঁপিয়ে পড়বে!`,
      `চায়ের দোকানে ফিসফাস: কেউ একজন আজ ${ITEMS[firstItem].name} নিয়ে ব্লাফ করতে পারে!`,
      `হাটের মুখে শোনা গেল: আজ ${ITEMS[firstItem].name} নাকি একদম ফাঁকা পড়ে থাকবে।`,
    ];
    rumours.push({
      id: `r-${round}-1`,
      itemId: firstItem,
      isTrue: false,
      kind: Math.random() < 0.5 ? 'crowded' : 'quiet',
      text: randomPick(fakeTemplates),
    });
  }

  if (Math.random() < 0.65) {
    const isTrue2 = Math.random() < 0.5;
    const text = isTrue2
      ? event === 'loadshedding'
        ? `অন্ধকার বাজারে আজ কেউই কোনো ক্ষমতা ব্যবহার করতে পারবে না।`
        : `নতুনগঞ্জের প্রবীণরা বলছে: প্রতিযোগিতা কম হলেই একা ১.৫× → ১.৩× → ১× (Solo Market Bonus) সুযোগ মেলে!`
      : `একজন ফেরিওয়ালা বলল: আজ নাকি তিনজন দোকানদার গোপনে ${ITEMS[secondItem].name} বাছবে!`;
    rumours.push({
      id: `r-${round}-2`,
      itemId: secondItem,
      isTrue: isTrue2,
      kind: isTrue2 ? 'quiet' : 'crowded',
      text,
    });
  }

  return rumours;
}

export function makePowerFakeRumour(
  round: number,
  sourceId: PlayerId,
  sourceName: string,
  itemId: ItemId,
  targetRound?: number
): Rumour {
  const label = targetRound ? `রাউন্ড ${toBn(targetRound)}` : 'আজ';
  const templates = [
    `ঘোষণা: ${label} সবাই নাকি ${ITEMS[itemId].name}-এ ভিড় করছে, সাবধান!`,
    `খবর রটেছে: ${label} দুজন দোকানদার গোপনে ${ITEMS[itemId].name} বেছে নিচ্ছে!`,
    `বাজারের গুজব: ${label} ${ITEMS[itemId].name} নাকি একদমই বিক্রি হবে না!`,
  ];
  return {
    id: `r-${round}-power-${sourceId}-${Math.floor(Math.random() * 1000)}`,
    itemId,
    isTrue: false,
    isFakeByPower: true,
    sourceId,
    sourceName,
    kind: 'crowded',
    text: randomPick(templates),
    targetRound: targetRound ?? round,
  };
}

export function detectItemsInBengaliText(text: string): ItemId[] {
  const lower = text.toLowerCase();
  const aliases: Record<ItemId, string[]> = {
    mishti: ['মিষ্টি', 'sweet', 'sweets'],
    phul: ['ফুল', 'flower', 'flowers'],
    khelna: ['খেলনা', 'toy', 'toys'],
    mudi: ['মুদি', 'grocery'],
    cha: ['চা', 'tea'],
  };
  return ITEM_ORDER.filter((id) => aliases[id].some((k) => lower.includes(k)));
}

export function makeCustomFalseRumour(
  round: number,
  sourceId: PlayerId,
  sourceName: string,
  customText: string,
  fallbackItemId: ItemId = 'mishti',
  targetRound?: number
): Rumour {
  const trimmed = customText.trim();
  const mentioned = detectItemsInBengaliText(trimmed);
  return {
    id: `r-${round}-announcer-${sourceId}-${Date.now()}`,
    itemId: mentioned[0] ?? fallbackItemId,
    isTrue: false,
    isFakeByPower: true,
    sourceId,
    sourceName,
    kind: /বন্ধ|নেই|ফাঁকা|চলবে না|not|no sales/i.test(trimmed) ? 'quiet' : 'crowded',
    text: trimmed,
    targetRound: targetRound ?? round,
  };
}

export function countSellers(players: PlayerState[]): Record<ItemId, number> {
  const counts: Record<ItemId, number> = {
    mishti: 0,
    phul: 0,
    khelna: 0,
    mudi: 0,
    cha: 0,
  };
  players.forEach((p) => {
    if (p.pick) counts[p.pick] += 1;
  });
  return counts;
}

export function getAffordableItems(coins: number): ItemId[] {
  const affordable = ITEM_ORDER.filter((id) => ITEMS[id].investmentCost <= coins);
  return affordable.length > 0 ? affordable : ['cha'];
}

export function getAvailablePowerTargets(actor: PlayerState, allPlayers: PlayerState[]): PlayerId[] {
  return allPlayers
    .filter((p) => p.id !== actor.id && p.id !== actor.lastPowerTarget)
    .map((p) => p.id);
}

/**
 * Exact round profit resolution:
 * 1. Deduct each player's investment cost once.
 * 2. Check random 2 active categories (inactive = ₹0 sales).
 * 3. Compute normalShare and Solo Market Bonus (1st: 1.5×, 2nd: 1.3×, 3rd+: 1× per player per item).
 *    No announcement 2×/+50% or event 2× multiplier is applied.
 * 4. Apply Customer Attraction Special Power BEFORE final profit total with STRICT conservation.
 * 5. Update Basic Power recharge streak (2 consecutive good active rounds -> +1 Basic charge, max 1).
 */
export function resolveRoundEnd(params: {
  round: number;
  event: EventId;
  activeItems: ItemId[];
  announcements: MarketAnnouncement[];
  doubleProfitItems: ItemId[];
  opportunityBonusItems: ItemId[];
  rumours: Rumour[];
  players: PlayerState[];
  stealDeltas: Record<PlayerId, number>;
  powerLogs: PowerLogEntry[];
  priorTransactions?: FinancialTransaction[];
}): {
  updatedPlayers: PlayerState[];
  record: RoundRecord;
  blockedItem: ItemId | null;
} {
  const {
    round,
    event,
    activeItems,
    announcements,
    rumours,
    players,
    stealDeltas,
    priorTransactions = [],
  } = params;
  const powerLogs = [...params.powerLogs];
  const transactions: FinancialTransaction[] = priorTransactions.map((t) => ({ ...t }));
  let txSeq = transactions.length + 1;
  const pushTx = (tx: Omit<FinancialTransaction, 'id' | 'round'>) => {
    transactions.push({
      id: `tx-${round}-${txSeq++}`,
      round,
      ...tx,
    });
  };

  const activeSet = new Set<ItemId>(activeItems);
  const inactiveItems = ITEM_ORDER.filter((id) => !activeSet.has(id));
  const counts = countSellers(players);
  const activatedBonusItems: { itemId: ItemId; kind: 'double_profit' | 'opportunity' }[] = [];

  // Visually place roadblock barricade ONLY on an inactive item after lock
  const blockedItem: ItemId | null =
    event === 'roadblock' && inactiveItems.length > 0 ? randomPick(inactiveItems) : null;

  // Step 1A: Split each active item's normalProfit EXACTLY in integer paise across its sellers.
  // Example: ₹20.00 (2000p) ÷ 3 => 667p, 667p, 666p (₹6.67, ₹6.67, ₹6.66 => exact ₹20.00!).
  const normalSharePaiseById = new Map<PlayerId, number>();
  ITEM_ORDER.forEach((itemId) => {
    if (!activeSet.has(itemId)) return;
    const sellers = players.filter((p) => (p.pick ?? 'cha') === itemId);
    if (sellers.length === 0) return;
    const totalPaise = toPaise(getEffectiveNormalProfit(itemId, event));
    const shares = splitPaiseEqually(totalPaise, sellers.length);
    sellers.forEach((s, idx) => {
      normalSharePaiseById.set(s.id, shares[idx]);
    });
  });

  const baseInfo = players.map((p) => {
    const pick = p.pick ?? 'cha';
    const claim = p.claim ?? pick;
    const isActive = activeSet.has(pick);
    const sellersCount = counts[pick] || 0;
    const coinsBeforePaise = toPaise(p.coins);
    const stealLossOnlyPaise = Math.min(0, toPaise(stealDeltas[p.id] ?? 0));
    const availableForInvestPaise = Math.max(0, coinsBeforePaise + stealLossOnlyPaise);
    const investmentCostPaise = Math.min(
      toPaise(ITEMS[pick].investmentCost),
      availableForInvestPaise
    );
    const normalProfitPaise = toPaise(getEffectiveNormalProfit(pick, event));
    const normalSharePaise = isActive ? (normalSharePaiseById.get(p.id) ?? 0) : 0;

    // Unauthorized 2x / +50% announcement bonuses are completely disabled.
    const announcementBonusKind: 'double_profit' | 'opportunity' | null = null;
    const announcementBonusPaise = 0;

    // Solo Market Bonus (per-player, per-item; counts ONLY when alone AND actually earning income):
    // 1st time: 1.5x | 2nd time: 1.3x | 3rd+ time: 1x (total of normalShare, NOT extra 1.5x)
    const isSoloEarning = isActive && sellersCount === 1 && normalSharePaise > 0;
    const prevSoloCount = p.soloEarnCounts?.[pick] ?? 0;
    const soloEarnCount = isSoloEarning ? prevSoloCount + 1 : prevSoloCount;
    const soloMultiplier = isSoloEarning ? getSoloMultiplier(soloEarnCount) : 1;
    const multTenths = Math.round(soloMultiplier * 10); // 15, 13, or 10
    const soloTotalPaise = isSoloEarning
      ? Math.floor((normalSharePaise * multTenths + 5) / 10)
      : normalSharePaise;
    const exclusiveBonusPaise = isSoloEarning ? soloTotalPaise - normalSharePaise : 0;
    const exclusiveBonus = isSoloEarning && soloMultiplier > 1;
    const nextSoloEarnCounts: Partial<Record<ItemId, number>> = isSoloEarning
      ? { ...(p.soloEarnCounts ?? {}), [pick]: soloEarnCount }
      : { ...(p.soloEarnCounts ?? {}) };

    const baseProfitPaise = isActive
      ? normalSharePaise + exclusiveBonusPaise + announcementBonusPaise
      : 0;
    const usedAttraction = p.attractionActiveThisRound && event !== 'loadshedding';
    return {
      player: p,
      pick,
      claim,
      isActive,
      sellersCount,
      coinsBeforePaise,
      investmentCostPaise,
      investmentCost: fromPaise(investmentCostPaise),
      normalProfitPaise,
      normalProfit: fromPaise(normalProfitPaise),
      normalSharePaise,
      normalShare: fromPaise(normalSharePaise),
      exclusiveBonus,
      exclusiveBonusPaise,
      exclusiveBonusAmount: fromPaise(exclusiveBonusPaise),
      soloMultiplier,
      soloEarnCount: isSoloEarning ? soloEarnCount : 0,
      nextSoloEarnCounts,
      announcementBonusKind,
      announcementBonusPaise,
      announcementBonusAmount: fromPaise(announcementBonusPaise),
      baseProfitPaise,
      baseProfit: fromPaise(baseProfitPaise),
      usedAttraction,
    };
  });

  // Step 2: Customer Attraction redirection (50%) with STRICT integer-paise conservation
  const eligibleAttractors = baseInfo.filter((b) => b.usedAttraction && b.isActive);
  let redirectPoolPaise = 0;
  const redirectedLossPaiseById = new Map<PlayerId, number>();
  const attractionBonusPaiseById = new Map<PlayerId, number>();

  if (eligibleAttractors.length > 0) {
    baseInfo.forEach((b) => {
      if (b.isActive && !b.usedAttraction && b.baseProfitPaise > 0) {
        const lostPaise = percentOfPaise(b.baseProfitPaise, 50);
        redirectedLossPaiseById.set(b.player.id, lostPaise);
        redirectPoolPaise += lostPaise;
      }
    });

    if (redirectPoolPaise > 0) {
      const shares = splitPaiseEqually(redirectPoolPaise, eligibleAttractors.length);
      eligibleAttractors.forEach((att, idx) => {
        const sharePaise = shares[idx];
        attractionBonusPaiseById.set(att.player.id, sharePaise);
        powerLogs.push({
          actorId: att.player.id,
          actorName: att.player.name,
          powerKind: 'special',
          powerId: 'akarshon',
          amount: fromPaise(sharePaise),
          itemId: att.pick,
          description: `${att.player.name} ক্রেতা আকর্ষণ দিয়ে অতিরিক্ত ${formatMoney(fromPaise(sharePaise))} লাভ করেছেন!`,
        });
        pushTx({
          type: 'attraction_transfer',
          initiatorId: att.player.id,
          initiatorName: att.player.name,
          recipientId: att.player.id,
          recipientName: att.player.name,
          originalAmount: fromPaise(redirectPoolPaise),
          percentageApplied: 50,
          amountTransferred: fromPaise(sharePaise),
          remainingAmount: fromPaise(redirectPoolPaise - sharePaise),
          finalBalance: null,
          description: `${att.player.name} ক্রেতা আকর্ষণ (৫০%) পুল থেকে ${formatMoney(fromPaise(sharePaise))} পেয়েছেন।`,
        });
      });
    } else {
      eligibleAttractors.forEach((att) => {
        powerLogs.push({
          actorId: att.player.id,
          actorName: att.player.name,
          powerKind: 'special',
          powerId: 'akarshon',
          amount: 0,
          itemId: att.pick,
          description: `${att.player.name} ক্রেতা আকর্ষণ চালু করেছেন, কিন্তু কোনো প্রতিদ্বন্দ্বী সক্রিয় দোকান ছিল না।`,
        });
      });
    }
  }

  baseInfo.forEach((b) => {
    if (b.usedAttraction && !b.isActive) {
      powerLogs.push({
        actorId: b.player.id,
        actorName: b.player.name,
        powerKind: 'special',
        powerId: 'akarshon',
        amount: 0,
        itemId: b.pick,
        description: `${b.player.name} ক্রেতা আকর্ষণ চালু করেছিলেন, কিন্তু ${ITEMS[b.pick].name} নিষ্ক্রিয় থাকায় অতিরিক্ত বিক্রি হয়নি।`,
      });
    }
  });

  // Step 3: Calculate pre-Deceiver business revenue & actual profit (in integer paise)
  const preDeceiverInfo = baseInfo.map((b) => {
    const p = b.player;
    const redirectedLossPaise = redirectedLossPaiseById.get(p.id) ?? 0;
    const attractionBonusPaise = attractionBonusPaiseById.get(p.id) ?? 0;
    const grossEarningsPaise = b.isActive
      ? b.baseProfitPaise - redirectedLossPaise + attractionBonusPaise
      : 0;
    const stealDeltaPaise = toPaise(stealDeltas[p.id] ?? 0);
    // Actual business profit/loss = Revenue - Expense (excludes prior balance & Thief transfers)
    const roundProfitPaise = grossEarningsPaise - b.investmentCostPaise;
    const usedDeceiver = p.deceiverActiveThisRound && event !== 'loadshedding';
    return {
      b,
      redirectedLossPaise,
      redirectedLoss: fromPaise(redirectedLossPaise),
      attractionBonusPaise,
      attractionBonus: fromPaise(attractionBonusPaise),
      grossEarningsPaise,
      grossEarnings: fromPaise(grossEarningsPaise),
      stealDeltaPaise,
      stealDelta: fromPaise(stealDeltaPaise),
      roundProfitPaise,
      roundProfit: fromPaise(roundProfitPaise),
      usedDeceiver,
    };
  });

  // Step 4: Deceiver (ধোঁকাবাজ) — exact 75% integer-paise transfer into common pool, split equally!
  const activeDeceivers = preDeceiverInfo.filter((x) => x.usedDeceiver);
  const deceiverGainPaiseById = new Map<PlayerId, number>();
  const deceiverLostPaiseById = new Map<PlayerId, number>();

  if (activeDeceivers.length > 0) {
    let stolenPoolPaise = 0;
    const activeDeceiverIds = new Set(activeDeceivers.map((d) => d.b.player.id));

    preDeceiverInfo.forEach((x) => {
      // Never include any active Deceiver owner's own profit/loss!
      if (activeDeceiverIds.has(x.b.player.id)) return;
      if (x.roundProfitPaise > 0) {
        const takePaise = percentOfPaise(x.roundProfitPaise, 75);
        deceiverLostPaiseById.set(x.b.player.id, takePaise);
        stolenPoolPaise += takePaise;
        if (activeDeceivers.length === 1) {
          pushTx({
            type: 'deceiver_transfer',
            initiatorId: activeDeceivers[0].b.player.id,
            initiatorName: activeDeceivers[0].b.player.name,
            recipientId: activeDeceivers[0].b.player.id,
            recipientName: activeDeceivers[0].b.player.name,
            originalAmount: fromPaise(x.roundProfitPaise),
            percentageApplied: 75,
            amountTransferred: fromPaise(takePaise),
            remainingAmount: fromPaise(x.roundProfitPaise - takePaise),
            finalBalance: null,
            description: `${x.b.player.name}-এর ব্যবসায়িক লাভ ${formatMoney(fromPaise(x.roundProfitPaise))}-এর ৭৫% (${formatMoney(fromPaise(takePaise))}) → ${activeDeceivers[0].b.player.name}; বাকি ২৫% (${formatMoney(fromPaise(x.roundProfitPaise - takePaise))}) ${x.b.player.name}-এর।`,
          });
        }
      }
    });

    if (stolenPoolPaise > 0) {
      const shares = splitPaiseEqually(stolenPoolPaise, activeDeceivers.length);
      activeDeceivers.forEach((dec, idx) => {
        const sharePaise = shares[idx];
        deceiverGainPaiseById.set(dec.b.player.id, sharePaise);
        powerLogs.push({
          actorId: dec.b.player.id,
          actorName: dec.b.player.name,
          powerKind: 'special',
          powerId: 'deceiver',
          amount: fromPaise(sharePaise),
          description:
            activeDeceivers.length > 1
              ? `${dec.b.player.name} ধোঁকাবাজ পুল (${formatMoney(fromPaise(stolenPoolPaise))} ÷ ${toBn(activeDeceivers.length)} জন) থেকে সমান ভাগে ${formatMoney(fromPaise(sharePaise))} পেয়েছেন!`
              : `${dec.b.player.name} ধোঁকাবাজ ব্যবহার করে অন্যদের এই রাউন্ডের লাভের ৭৫% (মোট ${formatMoney(fromPaise(sharePaise))}) নিজের কাছে নিয়ে নিয়েছেন!`,
        });
        if (activeDeceivers.length > 1) {
          pushTx({
            type: 'deceiver_transfer',
            initiatorId: dec.b.player.id,
            initiatorName: dec.b.player.name,
            recipientId: dec.b.player.id,
            recipientName: dec.b.player.name,
            originalAmount: fromPaise(stolenPoolPaise),
            percentageApplied: 75,
            amountTransferred: fromPaise(sharePaise),
            remainingAmount: fromPaise(stolenPoolPaise - sharePaise),
            finalBalance: null,
            description: `ধোঁকাবাজ কমন পুল (${formatMoney(fromPaise(stolenPoolPaise))} ÷ ${toBn(activeDeceivers.length)} জন) থেকে ${dec.b.player.name} সমান ভাগে ${formatMoney(fromPaise(sharePaise))} পেয়েছেন।`,
          });
        }
      });
    } else {
      activeDeceivers.forEach((dec) => {
        powerLogs.push({
          actorId: dec.b.player.id,
          actorName: dec.b.player.name,
          powerKind: 'special',
          powerId: 'deceiver',
          amount: 0,
          description: `${dec.b.player.name} ধোঁকাবাজ ব্যবহার করেছেন, কিন্তু এই রাউন্ডে অন্য কারও পজিটিভ লাভ ছিল না।`,
        });
      });
    }
  }

  // Step 5: Compute pre-Broker net in integer paise & apply Broker (দালাল) 50% profit / 25% loss sharing
  const preBrokerInfo = preDeceiverInfo.map((x) => {
    const { b, stealDeltaPaise } = x;
    const p = b.player;
    const deceiverGainPaise = deceiverGainPaiseById.get(p.id) ?? 0;
    const deceiverLostPaise = deceiverLostPaiseById.get(p.id) ?? 0;
    // Honesty Bonus (separate from normal business profit; strictly one bonus per round):
    // - Case 1: Honest (declared === picked) + active + positive business profit -> +₹5 (500p)
    // - Case 2: Honest (declared === picked) + inactive -> +₹2 (200p)
    // - Case 3: False declaration OR active with no positive profit -> ₹0
    const declaredItemActive = activeSet.has(b.claim);
    const isHonestDeclaration = b.claim === b.pick;
    const honestyBonusPaise = isHonestDeclaration
      ? b.isActive
        ? x.roundProfitPaise > 0
          ? 500
          : 0
        : 200
      : 0;
    const preBrokerNetPaise =
      x.grossEarningsPaise -
      b.investmentCostPaise +
      stealDeltaPaise +
      deceiverGainPaise -
      deceiverLostPaise +
      honestyBonusPaise;
    const usedBroker = p.basicPower === 'dalal' && p.armedBasicPower && event !== 'loadshedding';
    return {
      ...x,
      deceiverGainPaise,
      deceiverGain: fromPaise(deceiverGainPaise),
      deceiverLostPaise,
      deceiverLost: fromPaise(deceiverLostPaise),
      declaredItemActive,
      honestyBonusPaise,
      honestyBonus: fromPaise(honestyBonusPaise),
      preBrokerNetPaise,
      preBrokerNet: fromPaise(preBrokerNetPaise),
      usedBroker,
    };
  });

  const activeBrokers = preBrokerInfo.filter((x) => x.usedBroker);
  const brokerProfitCollectedPaiseById = new Map<PlayerId, number>();
  const brokerLossPaidPaiseById = new Map<PlayerId, number>();
  const brokerShareDeltaPaiseById = new Map<PlayerId, number>();

  if (activeBrokers.length > 0) {
    const activeBrokerIds = new Set(activeBrokers.map((br) => br.b.player.id));
    let totalProfitSharePoolPaise = 0;
    let totalLossCompPoolPaise = 0;

    preBrokerInfo.forEach((x) => {
      // Exclude Broker owner(s) and zero-net players
      if (activeBrokerIds.has(x.b.player.id)) return;
      if (x.preBrokerNetPaise > 0) {
        // Broker collects EXACT 50% integer-paise commission; original earner keeps remaining paise.
        const takePaise = percentOfPaise(x.preBrokerNetPaise, 50);
        brokerShareDeltaPaiseById.set(x.b.player.id, -takePaise);
        totalProfitSharePoolPaise += takePaise;
        pushTx({
          type: 'broker_commission',
          initiatorId: activeBrokers[0].b.player.id,
          initiatorName: activeBrokers.map((br) => br.b.player.name).join(', '),
          recipientId: x.b.player.id,
          recipientName: x.b.player.name,
          originalAmount: fromPaise(x.preBrokerNetPaise),
          percentageApplied: 50,
          amountTransferred: fromPaise(takePaise),
          remainingAmount: fromPaise(x.preBrokerNetPaise - takePaise),
          finalBalance: null,
          description: `দালাল কমিশন (৫০%): ${x.b.player.name}-এর নিট লাভ ${formatMoney(fromPaise(x.preBrokerNetPaise))} থেকে ${formatMoney(fromPaise(takePaise))} স্থানান্তর, বাকি ${formatMoney(fromPaise(x.preBrokerNetPaise - takePaise))} ${x.b.player.name}-এর।`,
        });
      } else if (x.preBrokerNetPaise < 0) {
        // Broker compensates EXACT 25% integer-paise of losing players' net loss.
        const absLossPaise = Math.abs(x.preBrokerNetPaise);
        const compPaise = percentOfPaise(absLossPaise, 25);
        brokerShareDeltaPaiseById.set(x.b.player.id, compPaise);
        totalLossCompPoolPaise += compPaise;
        pushTx({
          type: 'broker_loss_comp',
          initiatorId: activeBrokers[0].b.player.id,
          initiatorName: activeBrokers.map((br) => br.b.player.name).join(', '),
          recipientId: x.b.player.id,
          recipientName: x.b.player.name,
          originalAmount: fromPaise(absLossPaise),
          percentageApplied: 25,
          amountTransferred: fromPaise(compPaise),
          remainingAmount: fromPaise(absLossPaise - compPaise),
          finalBalance: null,
          description: `দালাল ক্ষতিপূরণ (২৫%): ${x.b.player.name}-এর ক্ষতি ${formatMoney(fromPaise(absLossPaise))}-এর ২৫% (${formatMoney(fromPaise(compPaise))}) প্রদান।`,
        });
      }
    });

    const profitShares = splitPaiseEqually(totalProfitSharePoolPaise, activeBrokers.length);
    const lossShares = splitPaiseEqually(totalLossCompPoolPaise, activeBrokers.length);

    activeBrokers.forEach((br, idx) => {
      const collectedPaise = profitShares[idx];
      const paidPaise = lossShares[idx];
      const brokerNetPaise = collectedPaise - paidPaise;

      brokerProfitCollectedPaiseById.set(br.b.player.id, collectedPaise);
      brokerLossPaidPaiseById.set(br.b.player.id, paidPaise);
      brokerShareDeltaPaiseById.set(br.b.player.id, brokerNetPaise);

      powerLogs.push({
        actorId: br.b.player.id,
        actorName: br.b.player.name,
        powerKind: 'basic',
        powerId: 'dalal',
        amount: fromPaise(brokerNetPaise),
        description: `${br.b.player.name} দালাল (৫০% লাভ / ২৫% ক্ষতি): লাভ সংগ্রহ +${formatMoney(fromPaise(collectedPaise))}, ক্ষতিপূরণ -${formatMoney(fromPaise(paidPaise))} (অতিরিক্ত মোট ${brokerNetPaise >= 0 ? `+${formatMoney(fromPaise(brokerNetPaise))}` : formatMoney(fromPaise(brokerNetPaise))})।`,
      });
    });
  }

  // Step 6: Single-source-of-truth integer-paise point audit, balance finalization & refill
  const results: RoundPlayerResult[] = [];
  const pointAudit: PointCalculationAuditEntry[] = [];
  const updatedPlayers: PlayerState[] = preBrokerInfo.map((x) => {
    const {
      b,
      redirectedLossPaise,
      redirectedLoss,
      attractionBonusPaise,
      attractionBonus,
      grossEarningsPaise,
      grossEarnings,
      stealDeltaPaise,
      stealDelta,
      roundProfitPaise,
      usedDeceiver,
      deceiverGainPaise,
      deceiverGain,
      deceiverLostPaise,
      deceiverLost,
      declaredItemActive,
      honestyBonusPaise,
      honestyBonus,
      preBrokerNetPaise,
      usedBroker,
    } = x;
    const p = b.player;
    const coinsBeforePaise = b.coinsBeforePaise;
    const brokerProfitCollectedPaise = brokerProfitCollectedPaiseById.get(p.id) ?? 0;
    const brokerLossPaidPaise = brokerLossPaidPaiseById.get(p.id) ?? 0;
    const brokerShareDeltaPaise = brokerShareDeltaPaiseById.get(p.id) ?? 0;

    // Exact integer-paise audit ledger (zero float drift)
    const actualEarnedPaise = b.normalSharePaise;
    const stealGainPaise = Math.max(0, stealDeltaPaise);
    const stealLossPaise = Math.max(0, -stealDeltaPaise);
    const brokerProfitShareInPaise = usedBroker
      ? brokerProfitCollectedPaise
      : Math.max(0, brokerShareDeltaPaise);
    const brokerLossShareOutPaise = usedBroker
      ? brokerLossPaidPaise
      : Math.max(0, -brokerShareDeltaPaise);

    const applicableBonusPaise =
      b.exclusiveBonusPaise +
      b.announcementBonusPaise +
      attractionBonusPaise +
      honestyBonusPaise +
      stealGainPaise +
      deceiverGainPaise +
      brokerProfitShareInPaise;
    const deductedPaise =
      b.investmentCostPaise +
      redirectedLossPaise +
      stealLossPaise +
      deceiverLostPaise +
      brokerLossShareOutPaise;

    const netDeltaPaise = actualEarnedPaise + applicableBonusPaise - deductedPaise;
    const expectedPaise = preBrokerNetPaise + brokerShareDeltaPaise;
    const reconciledNetPaise = netDeltaPaise === expectedPaise ? netDeltaPaise : expectedPaise;

    const coinsAfterPaise = Math.max(0, coinsBeforePaise + reconciledNetPaise);
    const finalAwardedPaise = coinsAfterPaise - coinsBeforePaise;

    const coinsBefore = fromPaise(coinsBeforePaise);
    const netDelta = fromPaise(reconciledNetPaise);
    const finalAwardedPoints = fromPaise(finalAwardedPaise);
    const coinsAfter = fromPaise(coinsAfterPaise);

    // Emit business & honesty transactions with exact amounts
    if (b.investmentCostPaise > 0) {
      pushTx({
        type: 'investment',
        initiatorId: p.id,
        initiatorName: p.name,
        recipientId: 'market',
        recipientName: 'বাজার',
        originalAmount: b.investmentCost,
        percentageApplied: null,
        amountTransferred: b.investmentCost,
        remainingAmount: fromPaise(Math.max(0, coinsBeforePaise - b.investmentCostPaise)),
        finalBalance: coinsAfter,
        description: `${p.name} ${ITEMS[b.pick].name} ব্যবসায় বিনিয়োগ খরচ ${formatMoney(b.investmentCost)}।`,
      });
    }
    if (b.normalSharePaise > 0) {
      pushTx({
        type: 'market_sale',
        initiatorId: 'market',
        initiatorName: 'বাজার',
        recipientId: p.id,
        recipientName: p.name,
        originalAmount: b.normalProfit,
        percentageApplied: b.sellersCount > 0 ? Math.round((10000 / b.sellersCount)) / 100 : null,
        amountTransferred: b.normalShare,
        remainingAmount: fromPaise(Math.max(0, b.normalProfitPaise - b.normalSharePaise)),
        finalBalance: coinsAfter,
        description: `${p.name} ${ITEMS[b.pick].name} বিক্রি থেকে স্বাভাবিক আয় ${formatMoney(b.normalShare)}।`,
      });
    }
    if (b.exclusiveBonusPaise > 0) {
      pushTx({
        type: 'solo_bonus',
        initiatorId: 'market',
        initiatorName: 'বাজার',
        recipientId: p.id,
        recipientName: p.name,
        originalAmount: b.normalShare,
        percentageApplied: Math.round(b.soloMultiplier * 100),
        amountTransferred: b.exclusiveBonusAmount,
        remainingAmount: 0,
        finalBalance: coinsAfter,
        description: `${p.name} Solo Market Bonus (${b.soloMultiplier}x): অতিরিক্ত ${formatMoney(b.exclusiveBonusAmount)}।`,
      });
    }
    if (honestyBonusPaise > 0) {
      pushTx({
        type: 'honesty_bonus',
        initiatorId: 'market',
        initiatorName: 'বাজার',
        recipientId: p.id,
        recipientName: p.name,
        originalAmount: honestyBonus,
        percentageApplied: null,
        amountTransferred: honestyBonus,
        remainingAmount: 0,
        finalBalance: coinsAfter,
        description: `${p.name} সততা বোনাস +${formatMoney(honestyBonus)}।`,
      });
    }

    pointAudit.push({
      round,
      playerId: p.id,
      playerName: p.name,
      coinsBefore,
      actualEarnedPoints: fromPaise(actualEarnedPaise),
      applicableBonusPoints: fromPaise(applicableBonusPaise),
      deductedPoints: fromPaise(deductedPaise),
      calculatedNetDelta: netDelta,
      finalAwardedPoints,
      coinsAfter,
      breakdown: {
        normalShare: b.normalShare,
        exclusiveBonusAmount: b.exclusiveBonusAmount,
        announcementBonusAmount: b.announcementBonusAmount,
        attractionBonus,
        honestyBonus,
        stealGain: fromPaise(stealGainPaise),
        deceiverGain,
        brokerProfitShareIn: fromPaise(brokerProfitShareInPaise),
        investmentCost: b.investmentCost,
        redirectedLoss,
        stealLoss: fromPaise(stealLossPaise),
        deceiverLost,
        brokerLossShareOut: fromPaise(brokerLossShareOutPaise),
      },
    });

    const earnedWell = b.isActive && reconciledNetPaise > 0;
    let nextStreak = earnedWell ? p.streak + 1 : 0;
    if (nextStreak >= 2) nextStreak = 1;

    const nextRoundNum = round + 1;
    let nextBasicCharges = p.basicPowerCharges;
    let nextProfitableCount = p.profitableRoundsSinceBasicUse;
    let nextUsedRound = p.basicPowerUsedRound;
    let recharged = false;

    if (p.basicPowerCharges <= 0) {
      if (nextUsedRound === null) {
        if (nextRoundNum >= BASIC_POWER_UNLOCK_ROUND[p.basicPower]) {
          nextBasicCharges = 1;
          nextProfitableCount = 0;
        }
      } else if (round > nextUsedRound && reconciledNetPaise > 0) {
        nextProfitableCount += 1;
        if (
          nextProfitableCount >= BASIC_POWER_REFILL_PROFIT_ROUNDS &&
          nextRoundNum >= BASIC_POWER_UNLOCK_ROUND[p.basicPower]
        ) {
          nextBasicCharges = 1;
          nextProfitableCount = 0;
          nextUsedRound = null;
          recharged = true;
        }
      }
    }

    let mood: PlayerState['mood'] = 'idle';
    if (!b.isActive && deceiverGainPaise <= 0) {
      mood = 'sad';
    } else if (
      deceiverGainPaise > 0 ||
      b.exclusiveBonus ||
      attractionBonusPaise > 0 ||
      reconciledNetPaise > 0
    ) {
      mood = 'happy';
    } else if (reconciledNetPaise < 0 || stealDeltaPaise < 0 || deceiverLostPaise > 0) {
      mood = 'sad';
    } else {
      mood = 'surprised';
    }

    results.push({
      playerId: p.id,
      name: p.name,
      claim: b.claim,
      pick: b.pick,
      bluffed: b.claim !== b.pick,
      switchedByDalal: p.switchedByDalal,
      isActive: b.isActive,
      sellersCount: b.sellersCount,
      investmentCost: b.investmentCost,
      normalProfit: b.normalProfit,
      normalShare: b.normalShare,
      exclusiveBonus: b.exclusiveBonus,
      exclusiveBonusAmount: b.exclusiveBonusAmount,
      soloMultiplier: b.soloMultiplier,
      soloEarnCount: b.soloEarnCount,
      announcementBonusKind: b.announcementBonusKind,
      announcementBonusAmount: b.announcementBonusAmount,
      baseProfit: b.baseProfit,
      attractionTriggered: b.usedAttraction && b.isActive,
      attractionFailed: b.usedAttraction && !b.isActive,
      attractionBonus,
      redirectedLoss,
      grossEarnings,
      businessProfit: fromPaise(roundProfitPaise),
      stealDelta,
      deceiverActive: usedDeceiver,
      deceiverGain,
      deceiverLost,
      declaredItemActive,
      honestyBonus,
      brokerActive: usedBroker,
      brokerProfitCollected: fromPaise(brokerProfitCollectedPaise),
      brokerLossPaid: fromPaise(brokerLossPaidPaise),
      brokerShareDelta: fromPaise(brokerShareDeltaPaise),
      netDelta,
      finalAwardedPoints,
      coinsAfter,
      recharged,
      usedBasicPower: p.armedBasicPower ? p.basicPower : null,
      usedSpecialPower: usedDeceiver
        ? 'deceiver'
        : p.attractionActiveThisRound
          ? 'akarshon'
          : p.keenHearingActiveThisRound
            ? 'paka_kan'
            : null,
    });

    return {
      ...p,
      coins: coinsAfter,
      streak: nextStreak,
      basicPowerCharges: nextBasicCharges,
      basicPowerUsedRound: nextUsedRound,
      profitableRoundsSinceBasicUse: nextProfitableCount,
      lastRoundEarned: grossEarnings,
      lastRoundDelta: finalAwardedPoints,
      totalEarnedIncome: fromPaise(toPaise(p.totalEarnedIncome ?? 0) + Math.max(0, grossEarningsPaise)),
      soloEarnCounts: b.nextSoloEarnCounts,
      mood,
    };
  });

  // Backfill finalBalance on transfer transactions where recipient is a player
  const finalBalanceById = new Map<PlayerId, number>();
  updatedPlayers.forEach((p) => finalBalanceById.set(p.id, p.coins));
  transactions.forEach((tx) => {
    if (tx.finalBalance === null && tx.recipientId !== 'market') {
      tx.finalBalance = finalBalanceById.get(tx.recipientId) ?? null;
    }
  });

  const record: RoundRecord = {
    round,
    event,
    activeItems: [...activeItems],
    inactiveItems,
    blockedItem,
    announcements: announcements.map((a) => ({ ...a })),
    activatedBonusItems,
    rumours,
    results,
    powerLogs,
    pointAudit,
    transactions,
  };

  return { updatedPlayers, record, blockedItem };
}

/**
 * Idempotent round commit guard:
 * Guarantees a RoundRecord for a given round number can NEVER be applied
 * to player balances or appended to history more than once.
 */
export function commitRoundRecordOnce(
  currentPlayers: PlayerState[],
  currentHistory: RoundRecord[],
  record: RoundRecord,
  resolvedPlayers?: PlayerState[]
): { players: PlayerState[]; history: RoundRecord[]; applied: boolean } {
  if (currentHistory.some((r) => r.round === record.round)) {
    return {
      players: currentPlayers,
      history: currentHistory,
      applied: false,
    };
  }
  const nextPlayers = resolvedPlayers
    ? resolvedPlayers
    : currentPlayers.map((p) => {
        const res = record.results.find((r) => r.playerId === p.id);
        if (!res) return p;
        const coinsAfter = Math.max(0, roundMoney(p.coins + res.netDelta));
        const finalDelta = roundMoney(coinsAfter - p.coins);
        return {
          ...p,
          coins: coinsAfter,
          lastRoundEarned: res.grossEarnings,
          lastRoundDelta: finalDelta,
        };
      });
  return {
    players: nextPlayers,
    history: [...currentHistory, record],
    applied: true,
  };
}

/**
 * One-time Round 5 leader bonus check (Special Power ONLY!).
 * Finds highest balance (fair random tie-breaker if tied).
 * Refills ONLY if the leader has already used their originally assigned Special Power.
 * NEVER lets the leader pick a different Special Power or refill Basic Power.
 */
export function evaluateRound5LeaderBonus(players: PlayerState[]): {
  leader: PlayerState;
  tiedNames: string[];
  canRefill: boolean;
  specialPowerId: SpecialPowerId;
} {
  const maxCoins = Math.max(...players.map((p) => p.coins));
  const tied = players.filter((p) => Math.abs(p.coins - maxCoins) < 0.005);
  const leader = randomPick(tied);
  const canRefill = leader.specialPowerUsed && leader.specialPowerCharges === 0;
  return {
    leader,
    tiedNames: tied.map((t) => t.name),
    canRefill,
    specialPowerId: leader.specialPower,
  };
}

export function getLeaderboard(players: PlayerState[]): {
  sorted: PlayerState[];
  winners: PlayerState[];
  isDraw: boolean;
} {
  const sorted = [...players].sort((a, b) => b.coins - a.coins);
  const topCoins = sorted[0]?.coins ?? 0;
  const winners = sorted.filter((p) => Math.abs(p.coins - topCoins) < 0.005);
  return {
    sorted,
    winners,
    isDraw: winners.length > 1,
  };
}

export function formatSellerLabel(count: number, isActive: boolean): string {
  if (!isActive) return 'বিক্রি নেই';
  if (count <= 1) return `${toBn(1)} জন (একা!)`;
  return `${toBn(count)} জন (ভাগ)`;
}

export interface CalculationBreakdownLine {
  key: string;
  label: string;
  value: string;
  tone: 'neutral' | 'positive' | 'negative' | 'multiplier' | 'total';
  amountPaise: number | null;
}

/**
 * Single source of truth for displaying a player's exact round profit breakdown.
 * Reads directly from the engine's verified RoundPlayerResult (zero independent
 * recalculation, zero rounding or approximation, exact paise precision).
 */
export function getPlayerCalculationLines(r: RoundPlayerResult): CalculationBreakdownLine[] {
  const lines: CalculationBreakdownLine[] = [];
  const hasMultiplier = r.exclusiveBonus && r.soloMultiplier > 1;
  const originalProfitPaise = toPaise(r.normalShare);
  const afterMultiplierPaise = toPaise(r.baseProfit);

  lines.push({
    key: 'original_profit',
    label: 'মূল লাভ',
    value: formatMoney(fromPaise(originalProfitPaise)),
    tone: originalProfitPaise > 0 ? 'neutral' : 'negative',
    amountPaise: originalProfitPaise,
  });

  if (hasMultiplier) {
    lines.push({
      key: 'multiplier',
      label: 'গুণিতক',
      value: `${toBn(r.soloMultiplier)}×`,
      tone: 'multiplier',
      amountPaise: null,
    });
    lines.push({
      key: 'after_multiplier',
      label: 'গুণিতকের পর লাভ',
      value: formatMoney(fromPaise(afterMultiplierPaise)),
      tone: 'positive',
      amountPaise: afterMultiplierPaise,
    });
  }

  if (r.announcementBonusAmount > 0) {
    const annPaise = toPaise(r.announcementBonusAmount);
    lines.push({
      key: 'announcement_bonus',
      label: r.announcementBonusKind === 'double_profit' ? 'ঘোষণা বোনাস' : 'সুযোগ বোনাস',
      value: `+${formatMoney(fromPaise(annPaise))}`,
      tone: 'positive',
      amountPaise: annPaise,
    });
  }

  if (r.investmentCost > 0) {
    const costPaise = toPaise(r.investmentCost);
    lines.push({
      key: 'investment',
      label: 'বিনিয়োগ খরচ',
      value: `-${formatMoney(fromPaise(costPaise))}`,
      tone: 'negative',
      amountPaise: -costPaise,
    });
  }

  if (r.attractionBonus > 0) {
    const attPaise = toPaise(r.attractionBonus);
    lines.push({
      key: 'attraction_bonus',
      label: 'ক্রেতা আকর্ষণ',
      value: `+${formatMoney(fromPaise(attPaise))}`,
      tone: 'positive',
      amountPaise: attPaise,
    });
  }

  if (r.redirectedLoss > 0) {
    const lossPaise = toPaise(r.redirectedLoss);
    lines.push({
      key: 'redirected_loss',
      label: 'ক্রেতা আকর্ষিত',
      value: `-${formatMoney(fromPaise(lossPaise))}`,
      tone: 'negative',
      amountPaise: -lossPaise,
    });
  }

  if (r.stealDelta !== 0) {
    const stealPaise = toPaise(r.stealDelta);
    lines.push({
      key: 'thief',
      label: 'চোর',
      value: stealPaise > 0 ? `+${formatMoney(fromPaise(stealPaise))}` : formatMoney(fromPaise(stealPaise)),
      tone: stealPaise > 0 ? 'positive' : 'negative',
      amountPaise: stealPaise,
    });
  }

  if (r.deceiverGain > 0) {
    const gainPaise = toPaise(r.deceiverGain);
    lines.push({
      key: 'deceiver_gain',
      label: 'ধোঁকাবাজ (প্রাপ্তি)',
      value: `+${formatMoney(fromPaise(gainPaise))}`,
      tone: 'positive',
      amountPaise: gainPaise,
    });
  }

  if (r.deceiverLost > 0) {
    const lostPaise = toPaise(r.deceiverLost);
    lines.push({
      key: 'deceiver_lost',
      label: 'ধোঁকাবাজ (কর্তন)',
      value: `-${formatMoney(fromPaise(lostPaise))}`,
      tone: 'negative',
      amountPaise: -lostPaise,
    });
  }

  if (r.honestyBonus > 0) {
    const honPaise = toPaise(r.honestyBonus);
    lines.push({
      key: 'honesty',
      label: 'সততা বোনাস',
      value: `+${formatMoney(fromPaise(honPaise))}`,
      tone: 'positive',
      amountPaise: honPaise,
    });
  }

  if (r.brokerActive) {
    if (r.brokerProfitCollected > 0) {
      const colPaise = toPaise(r.brokerProfitCollected);
      lines.push({
        key: 'broker_collected',
        label: 'দালাল সংগ্রহ',
        value: `+${formatMoney(fromPaise(colPaise))}`,
        tone: 'positive',
        amountPaise: colPaise,
      });
    }
    if (r.brokerLossPaid > 0) {
      const paidPaise = toPaise(r.brokerLossPaid);
      lines.push({
        key: 'broker_loss_paid',
        label: 'দালাল ক্ষতিপূরণ',
        value: `-${formatMoney(fromPaise(paidPaise))}`,
        tone: 'negative',
        amountPaise: -paidPaise,
      });
    }
  } else if (r.brokerShareDelta !== 0) {
    const brPaise = toPaise(r.brokerShareDelta);
    lines.push({
      key: brPaise < 0 ? 'broker_commission' : 'broker_comp',
      label: brPaise < 0 ? 'দালাল কমিশন' : 'দালাল ক্ষতিপূরণ',
      value: brPaise > 0 ? `+${formatMoney(fromPaise(brPaise))}` : formatMoney(fromPaise(brPaise)),
      tone: brPaise > 0 ? 'positive' : 'negative',
      amountPaise: brPaise,
    });
  }

  const finalPaise = toPaise(r.finalAwardedPoints);
  lines.push({
    key: 'final_received',
    label: 'চূড়ান্ত প্রাপ্তি',
    value: finalPaise > 0 ? `+${formatMoney(fromPaise(finalPaise))}` : formatMoney(fromPaise(finalPaise)),
    tone: 'total',
    amountPaise: finalPaise,
  });

  return lines;
}

export { BASIC_POWER_ORDER, SPECIAL_POWER_ORDER };
