import {
  ACTIVE_CATEGORIES_PER_ROUND,
  BASIC_POWER_ORDER,
  BASIC_POWER_REFILL_PROFIT_ROUNDS,
  BASIC_POWER_UNLOCK_ROUND,
  BasicPowerId,
  calculateItemPayout,
  EventId,
  formatMoney,
  getEffectiveNormalProfit,
  ITEM_ORDER,
  ItemId,
  ITEMS,
  MarketAnnouncement,
  PLAYER_ORDER,
  PlayerId,
  PlayerSetup,
  PlayerState,
  PowerLogEntry,
  roundMoney,
  RoundPlayerResult,
  RoundRecord,
  Rumour,
  SPECIAL_POWER_ORDER,
  SpecialPowerId,
  STARTING_COINS,
  toBn,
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
        : `নতুনগঞ্জের প্রবীণরা বলছে: প্রতিযোগিতা কম হলেই একা ২× লাভের সুযোগ মেলে!`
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
 * 3. Compute normalShare, Exclusive Seller 2× bonus (+normalProfit if lone seller),
 *    AND separate TRUE Announcement Bonus (+normalShare for double_profit, +50% of normalShare for opportunity).
 *    NEVER activates an otherwise inactive business!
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
    doubleProfitItems,
    opportunityBonusItems,
    rumours,
    players,
    stealDeltas,
  } = params;
  const powerLogs = [...params.powerLogs];
  const activeSet = new Set<ItemId>(activeItems);
  const inactiveItems = ITEM_ORDER.filter((id) => !activeSet.has(id));
  const counts = countSellers(players);
  const doubleSet = new Set<ItemId>(doubleProfitItems.filter((id) => activeSet.has(id)));
  const oppSet = new Set<ItemId>(opportunityBonusItems.filter((id) => activeSet.has(id)));

  const activatedBonusItems: { itemId: ItemId; kind: 'double_profit' | 'opportunity' }[] = [];
  doubleSet.forEach((itemId) => activatedBonusItems.push({ itemId, kind: 'double_profit' }));
  oppSet.forEach((itemId) => {
    if (!doubleSet.has(itemId)) {
      activatedBonusItems.push({ itemId, kind: 'opportunity' });
    }
  });

  // Visually place roadblock barricade ONLY on an inactive item after lock
  const blockedItem: ItemId | null =
    event === 'roadblock' && inactiveItems.length > 0 ? randomPick(inactiveItems) : null;

  const baseInfo = players.map((p) => {
    const pick = p.pick ?? 'cha';
    const claim = p.claim ?? pick;
    const isActive = activeSet.has(pick);
    const sellersCount = counts[pick] || 0;
    const investmentCost = Math.min(ITEMS[pick].investmentCost, Math.max(0, p.coins));
    const normalProfit = getEffectiveNormalProfit(pick, event);
    const normalShare = isActive && sellersCount > 0 ? roundMoney(normalProfit / sellersCount) : 0;
    const exclusiveBonus = isActive && sellersCount === 1;
    const exclusiveBonusAmount = exclusiveBonus ? normalProfit : 0;

    // Separate Announced Bonus (never activates inactive businesses!)
    let announcementBonusKind: 'double_profit' | 'opportunity' | null = null;
    let announcementBonusAmount = 0;
    if (isActive && doubleSet.has(pick)) {
      announcementBonusKind = 'double_profit';
      announcementBonusAmount = normalShare;
    } else if (isActive && oppSet.has(pick)) {
      announcementBonusKind = 'opportunity';
      announcementBonusAmount = roundMoney(normalShare * 0.5);
    }

    // baseProfit = normalShare + exclusiveBonusAmount + announcementBonusAmount
    const baseProfit = isActive
      ? roundMoney(normalShare + exclusiveBonusAmount + announcementBonusAmount)
      : 0;
    const usedAttraction = p.attractionActiveThisRound && event !== 'loadshedding';
    return {
      player: p,
      pick,
      claim,
      isActive,
      sellersCount,
      investmentCost,
      normalProfit,
      normalShare,
      exclusiveBonus,
      exclusiveBonusAmount,
      announcementBonusKind,
      announcementBonusAmount,
      baseProfit,
      usedAttraction,
    };
  });

  // Step 2: Customer Attraction redirection with strict conservation
  const eligibleAttractors = baseInfo.filter((b) => b.usedAttraction && b.isActive);
  let redirectPool = 0;
  const redirectedLossById = new Map<PlayerId, number>();
  const attractionBonusById = new Map<PlayerId, number>();

  if (eligibleAttractors.length > 0) {
    baseInfo.forEach((b) => {
      if (b.isActive && !b.usedAttraction && b.baseProfit > 0) {
        const lost = roundMoney(b.baseProfit * 0.5);
        redirectedLossById.set(b.player.id, lost);
        redirectPool = roundMoney(redirectPool + lost);
      }
    });

    if (redirectPool > 0) {
      let remaining = redirectPool;
      eligibleAttractors.forEach((att, idx) => {
        const share =
          idx === eligibleAttractors.length - 1
            ? roundMoney(remaining)
            : roundMoney(redirectPool / eligibleAttractors.length);
        remaining = roundMoney(remaining - share);
        attractionBonusById.set(att.player.id, share);
        powerLogs.push({
          actorId: att.player.id,
          actorName: att.player.name,
          powerKind: 'special',
          powerId: 'akarshon',
          amount: share,
          itemId: att.pick,
          description: `${att.player.name} ক্রেতা আকর্ষণ দিয়ে অতিরিক্ত ${formatMoney(share)} লাভ করেছেন!`,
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

  // Step 3: Calculate pre-Deceiver round profit per player
  const preDeceiverInfo = baseInfo.map((b) => {
    const p = b.player;
    const redirectedLoss = redirectedLossById.get(p.id) ?? 0;
    const attractionBonus = attractionBonusById.get(p.id) ?? 0;
    const grossEarnings = b.isActive
      ? roundMoney(b.baseProfit - redirectedLoss + attractionBonus)
      : 0;
    const stealDelta = roundMoney(stealDeltas[p.id] ?? 0);
    // Current-round business profit ONLY (excludes prior balance and Thief stealDelta)
    const roundProfit = roundMoney(grossEarnings - b.investmentCost);
    const usedDeceiver = p.deceiverActiveThisRound && event !== 'loadshedding';
    return {
      b,
      redirectedLoss,
      attractionBonus,
      grossEarnings,
      stealDelta,
      roundProfit,
      usedDeceiver,
    };
  });

  // Step 4: Deceiver (ধোঁকাবাজ) transfers ONLY OTHER players' positive current-round profits!
  const activeDeceivers = preDeceiverInfo.filter((x) => x.usedDeceiver);
  const deceiverGainById = new Map<PlayerId, number>();
  const deceiverLostById = new Map<PlayerId, number>();

  if (activeDeceivers.length > 0) {
    let stolenPool = 0;
    const activeDeceiverIds = new Set(activeDeceivers.map((d) => d.b.player.id));

    preDeceiverInfo.forEach((x) => {
      // Never include the Deceiver owner's own profit/loss!
      if (activeDeceiverIds.has(x.b.player.id)) return;
      if (x.roundProfit > 0) {
        deceiverLostById.set(x.b.player.id, x.roundProfit);
        stolenPool = roundMoney(stolenPool + x.roundProfit);
      }
    });

    if (stolenPool > 0) {
      let remaining = stolenPool;
      activeDeceivers.forEach((dec, idx) => {
        const share =
          idx === activeDeceivers.length - 1
            ? roundMoney(remaining)
            : roundMoney(stolenPool / activeDeceivers.length);
        remaining = roundMoney(remaining - share);
        deceiverGainById.set(dec.b.player.id, share);
        powerLogs.push({
          actorId: dec.b.player.id,
          actorName: dec.b.player.name,
          powerKind: 'special',
          powerId: 'deceiver',
          amount: share,
          description: `${dec.b.player.name} ধোঁকাবাজ ব্যবহার করে অন্যদের এই রাউন্ডের মোট ${formatMoney(share)} লাভ নিজের কাছে নিয়ে নিয়েছেন!`,
        });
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

  // Step 5: Compute pre-Broker current-round net result & apply Broker (দালাল) 25% profit/loss sharing
  const preBrokerInfo = preDeceiverInfo.map((x) => {
    const { b, redirectedLoss, attractionBonus, grossEarnings, stealDelta, usedDeceiver } = x;
    const p = b.player;
    const deceiverGain = deceiverGainById.get(p.id) ?? 0;
    const deceiverLost = deceiverLostById.get(p.id) ?? 0;
    // Honesty Bonus (separate from normal business profit; strictly one bonus per round):
    // - Case 1: Declared === final selected business, active, and positive business profit -> +₹10
    // - Case 2: Declared === final selected business, and inactive -> +₹5
    // - Case 3: False declaration (declared !== selected) OR active with no positive profit -> ₹0
    const declaredItemActive = activeSet.has(b.claim);
    const isHonestDeclaration = b.claim === b.pick;
    const honestyBonus = isHonestDeclaration
      ? b.isActive
        ? x.roundProfit > 0
          ? 10
          : 0
        : 5
      : 0;
    const preBrokerNet = roundMoney(
      grossEarnings - b.investmentCost + stealDelta + deceiverGain - deceiverLost + honestyBonus
    );
    const usedBroker = p.basicPower === 'dalal' && p.armedBasicPower && event !== 'loadshedding';
    return {
      ...x,
      deceiverGain,
      deceiverLost,
      declaredItemActive,
      honestyBonus,
      preBrokerNet,
      usedBroker,
    };
  });

  const activeBrokers = preBrokerInfo.filter((x) => x.usedBroker);
  const brokerProfitCollectedById = new Map<PlayerId, number>();
  const brokerLossPaidById = new Map<PlayerId, number>();
  const brokerShareDeltaById = new Map<PlayerId, number>();

  if (activeBrokers.length > 0) {
    const activeBrokerIds = new Set(activeBrokers.map((br) => br.b.player.id));
    let totalProfitSharePool = 0;
    let totalLossCompPool = 0;

    preBrokerInfo.forEach((x) => {
      // Exclude Broker owner(s) and zero-net players
      if (activeBrokerIds.has(x.b.player.id)) return;
      if (x.preBrokerNet > 0) {
        const take = roundMoney(x.preBrokerNet * 0.25);
        brokerShareDeltaById.set(x.b.player.id, roundMoney(-take));
        totalProfitSharePool = roundMoney(totalProfitSharePool + take);
      } else if (x.preBrokerNet < 0) {
        const comp = roundMoney(Math.abs(x.preBrokerNet) * 0.25);
        brokerShareDeltaById.set(x.b.player.id, comp);
        totalLossCompPool = roundMoney(totalLossCompPool + comp);
      }
    });

    let remainingProfit = totalProfitSharePool;
    let remainingLoss = totalLossCompPool;
    activeBrokers.forEach((br, idx) => {
      const isLast = idx === activeBrokers.length - 1;
      const collected = isLast
        ? roundMoney(remainingProfit)
        : roundMoney(totalProfitSharePool / activeBrokers.length);
      const paid = isLast
        ? roundMoney(remainingLoss)
        : roundMoney(totalLossCompPool / activeBrokers.length);
      remainingProfit = roundMoney(remainingProfit - collected);
      remainingLoss = roundMoney(remainingLoss - paid);
      const brokerNet = roundMoney(collected - paid);

      brokerProfitCollectedById.set(br.b.player.id, collected);
      brokerLossPaidById.set(br.b.player.id, paid);
      brokerShareDeltaById.set(br.b.player.id, brokerNet);

      powerLogs.push({
        actorId: br.b.player.id,
        actorName: br.b.player.name,
        powerKind: 'basic',
        powerId: 'dalal',
        amount: brokerNet,
        description: `${br.b.player.name} দালাল (২৫% শেয়ার): লাভ সংগ্রহ +${formatMoney(collected)}, ক্ষতিপূরণ -${formatMoney(paid)} (অতিরিক্ত মোট ${brokerNet >= 0 ? `+${formatMoney(brokerNet)}` : formatMoney(brokerNet)})।`,
      });
    });
  }

  // Step 6: Finalize balances + Basic Power 2-profitable-round refill system
  const results: RoundPlayerResult[] = [];
  const updatedPlayers: PlayerState[] = preBrokerInfo.map((x) => {
    const {
      b,
      redirectedLoss,
      attractionBonus,
      grossEarnings,
      stealDelta,
      usedDeceiver,
      deceiverGain,
      deceiverLost,
      declaredItemActive,
      honestyBonus,
      preBrokerNet,
      usedBroker,
    } = x;
    const p = b.player;
    const brokerProfitCollected = brokerProfitCollectedById.get(p.id) ?? 0;
    const brokerLossPaid = brokerLossPaidById.get(p.id) ?? 0;
    const brokerShareDelta = brokerShareDeltaById.get(p.id) ?? 0;
    const netDelta = roundMoney(preBrokerNet + brokerShareDelta);
    const coinsAfter = Math.max(0, roundMoney(p.coins + netDelta));

    const earnedWell = b.isActive && netDelta > 0;
    let nextStreak = earnedWell ? p.streak + 1 : 0;
    if (nextStreak >= 2) nextStreak = 1;

    // Profit-based Basic Power refill system (completely separate from Special Power R5 refill!):
    // - After a Basic Power is used in round R, count every subsequent round (round > R) with netDelta > 0.
    // - Losses (netDelta < 0) and zero profit (netDelta === 0) NEVER count.
    // - Non-consecutive profitable rounds count; at 2 profitable rounds, restore 1 charge and reset counter.
    // - Respect Market Intelligence's Round 3 unlock restriction.
    const nextRoundNum = round + 1;
    let nextBasicCharges = p.basicPowerCharges;
    let nextProfitableCount = p.profitableRoundsSinceBasicUse;
    let nextUsedRound = p.basicPowerUsedRound;
    let recharged = false;

    if (p.basicPowerCharges <= 0) {
      if (nextUsedRound === null) {
        // Not yet used — initial unlock check (e.g. Market Intelligence unlocks Round 3)
        if (nextRoundNum >= BASIC_POWER_UNLOCK_ROUND[p.basicPower]) {
          nextBasicCharges = 1;
          nextProfitableCount = 0;
        }
      } else if (round > nextUsedRound && netDelta > 0) {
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
    if (!b.isActive && deceiverGain <= 0) {
      mood = 'sad';
    } else if (deceiverGain > 0 || b.exclusiveBonus || b.announcementBonusAmount > 0 || attractionBonus > 0 || netDelta > 0) {
      mood = 'happy';
    } else if (netDelta < 0 || stealDelta < 0 || deceiverLost > 0) {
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
      announcementBonusKind: b.announcementBonusKind,
      announcementBonusAmount: b.announcementBonusAmount,
      baseProfit: b.baseProfit,
      attractionTriggered: b.usedAttraction && b.isActive,
      attractionFailed: b.usedAttraction && !b.isActive,
      attractionBonus,
      redirectedLoss,
      grossEarnings,
      stealDelta,
      deceiverActive: usedDeceiver,
      deceiverGain,
      deceiverLost,
      declaredItemActive,
      honestyBonus,
      brokerActive: usedBroker,
      brokerProfitCollected,
      brokerLossPaid,
      brokerShareDelta,
      netDelta,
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
      lastRoundDelta: netDelta,
      mood,
    };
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
  };

  return { updatedPlayers, record, blockedItem };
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
  if (count <= 1) return `${toBn(1)} জন (২×!)`;
  return `${toBn(count)} জন (ভাগ)`;
}

export { BASIC_POWER_ORDER, SPECIAL_POWER_ORDER };
