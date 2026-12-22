import {
  AnnouncementCategory,
  ITEM_ORDER,
  ItemId,
  ITEMS,
  MarketAnnouncement,
  RoundAnnouncementState,
  RoundRecord,
} from '../types/game';
import { randomPick, shuffleArray } from './gameLogic';

function joinBn(items: ItemId[]): string {
  const names = items.map((id) => ITEMS[id].name);
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} ও ${names[1]}`;
  return `${names[0]}, ${names[1]} এবং ${names[2]}`;
}

function sameItemSet(a: ItemId[], b: ItemId[]): boolean {
  if (a.length !== b.length) return false;
  const sb = new Set(b);
  return a.every((x) => sb.has(x));
}

function getBestSellingPrevItem(lastRound: RoundRecord): ItemId {
  // Rank active businesses from previous round by total gross sales earned
  const sales: Partial<Record<ItemId, number>> = {};
  lastRound.activeItems.forEach((id) => {
    sales[id] = 0;
  });
  lastRound.results.forEach((r) => {
    if (r.isActive) {
      sales[r.pick] = (sales[r.pick] ?? 0) + r.grossEarnings;
    }
  });
  const sorted = [...lastRound.activeItems].sort((a, b) => (sales[b] ?? 0) - (sales[a] ?? 0));
  return sorted[0] ?? lastRound.activeItems[0];
}

function pickWrongSetOfSize(
  all: ItemId[],
  actual: ItemId[],
  size: number
): ItemId[] {
  let candidate = shuffleArray(all).slice(0, size);
  let tries = 0;
  while (sameItemSet(candidate, actual) && tries < 25) {
    candidate = shuffleArray(all).slice(0, size);
    tries += 1;
  }
  return candidate;
}

/**
 * Generates EXACTLY 2 distinct, verifiable dynamic market announcements
 * strictly AFTER the secret 2 active & 3 inactive categories have been determined.
 *
 * Truth values are computed mathematically from the actual round state:
 * - Balanced mixture of (T,T), (T,F), (F,T), (F,F) — never predictable!
 * - Bonus announcements (double_profit / opportunity) activate real gameplay bonuses
 *   ONLY when `isTrue === true` and the business is active.
 * - Round 2+ mixes in history-based rumors referencing REAL previous-round sales!
 */
export function generateRoundAnnouncements(params: {
  round: number;
  activeItems: ItemId[];
  history: RoundRecord[];
  recentTemplateKeys: string[];
}): RoundAnnouncementState {
  const { round, activeItems, history, recentTemplateKeys } = params;
  const activeSet = new Set<ItemId>(activeItems);
  const inactiveItems = ITEM_ORDER.filter((id) => !activeSet.has(id));
  const lastRound = history.length > 0 ? history[history.length - 1] : null;
  const recentSet = new Set(recentTemplateKeys.slice(-6));

  const announcements: MarketAnnouncement[] = [];
  const doubleProfitItems: ItemId[] = [];
  const opportunityBonusItems: ItemId[] = [];
  const usedCategories = new Set<AnnouncementCategory>();

  const chooseCategory = (slot: 1 | 2): AnnouncementCategory => {
    const weighted: AnnouncementCategory[] = [
      'no_sales_three',
      'no_sales_three',
      'active_two',
      'active_two',
      'double_profit',
      'double_profit',
      'preference',
      'preference',
      'risk_warning',
      'opportunity',
      'mysterious',
    ];
    if (lastRound) {
      weighted.push('history_rumor', 'history_rumor', 'history_rumor');
    }
    // Recession rumor is intentionally uncommon (~8% slot chance)
    if (Math.random() < 0.08 && !usedCategories.has('recession')) {
      return 'recession';
    }
    const candidates = weighted.filter((c) => !usedCategories.has(c));
    const pool = candidates.length > 0 ? candidates : weighted;
    // Slight preference to include a history rumor in Round 2+
    if (lastRound && slot === 2 && !usedCategories.has('history_rumor') && Math.random() < 0.55) {
      return 'history_rumor';
    }
    return randomPick(pool);
  };

  for (const slot of [1, 2] as const) {
    const category = chooseCategory(slot);
    usedCategories.add(category);

    // Independent fair ~50% truth roll so (T,T), (T,F), (F,T), (F,F) all happen naturally
    const wantTrue = category === 'recession' ? false : Math.random() < 0.5;
    let built: MarketAnnouncement;

    if (category === 'no_sales_three') {
      const items = wantTrue
        ? shuffleArray(inactiveItems)
        : pickWrongSetOfSize(ITEM_ORDER, inactiveItems, 3);
      const templates: { key: string; fn: (list: string) => string }[] = [
        { key: 'ns_1', fn: (l) => `বাজার খবর: আজ ${l}-এর দোকানে কোনো বিক্রি হবে না!` },
        { key: 'ns_2', fn: (l) => `ব্যবসায়ীদের ধারণা: আজ ${l} ক্রেতাশূন্য থাকবে।` },
        { key: 'ns_3', fn: (l) => `আজ তিনটি ব্যবসা একদম নিষ্ক্রিয় থাকতে পারে: ${l}।` },
      ];
      const fresh = templates.filter((t) => !recentSet.has(t.key));
      const tpl = randomPick(fresh.length > 0 ? fresh : templates);
      built = {
        id: `ann-${round}-${slot}`,
        slot,
        category,
        templateKey: tpl.key,
        text: tpl.fn(joinBn(items)),
        mentionedItems: items,
        claim: { kind: 'inactive_set', items },
        isTrue: sameItemSet(items, inactiveItems),
      };
    } else if (category === 'active_two') {
      const items = wantTrue
        ? shuffleArray(activeItems)
        : pickWrongSetOfSize(ITEM_ORDER, activeItems, 2);
      const templates: { key: string; fn: (list: string) => string }[] = [
        { key: 'act_1', fn: (l) => `বাজার পূর্বাভাস: আজ ${l} দারুণ বিক্রি হবে!` },
        { key: 'act_2', fn: (l) => `আজ ক্রেতারা শুধু ${l}-এর দোকানেই ভিড় করবে বলে শোনা যাচ্ছে।` },
        { key: 'act_3', fn: (l) => `আজকের সবচেয়ে সম্ভাবনাময় দুটি ব্যবসা: ${l}।` },
      ];
      const fresh = templates.filter((t) => !recentSet.has(t.key));
      const tpl = randomPick(fresh.length > 0 ? fresh : templates);
      built = {
        id: `ann-${round}-${slot}`,
        slot,
        category,
        templateKey: tpl.key,
        text: tpl.fn(joinBn(items)),
        mentionedItems: items,
        claim: { kind: 'active_set', items },
        isTrue: sameItemSet(items, activeItems),
      };
    } else if (category === 'double_profit') {
      // Pick from activeItems when TRUE (activates real separate 2× bonus),
      // and from inactiveItems when FALSE so truth is 100% unambiguous to players!
      const item = wantTrue
        ? randomPick(activeItems)
        : randomPick(inactiveItems);
      const isActuallyTrue = activeSet.has(item);
      if (isActuallyTrue && !doubleProfitItems.includes(item)) {
        doubleProfitItems.push(item);
      }
      const templates: { key: string; fn: (name: string) => string }[] = [
        { key: 'dp_1', fn: (n) => `সুখবর! আজ ${n} বিক্রি করলে দ্বিগুণ লাভের সুযোগ থাকতে পারে!` },
        { key: 'dp_2', fn: (n) => `বিশেষ বাজার বার্তা: আজ ${n} ব্যবসায় ২× বোনাস লাভ মিলতে পারে।` },
        { key: 'dp_3', fn: (n) => `হঠাৎ চাহিদা বাড়ায় আজ ${n} বিক্রেতারা দ্বিগুণ লাভ পেতে পারেন!` },
      ];
      const fresh = templates.filter((t) => !recentSet.has(t.key));
      const tpl = randomPick(fresh.length > 0 ? fresh : templates);
      built = {
        id: `ann-${round}-${slot}`,
        slot,
        category,
        templateKey: tpl.key,
        text: tpl.fn(ITEMS[item].name),
        mentionedItems: [item],
        claim: { kind: 'double_profit', item },
        isTrue: isActuallyTrue,
        bonusKind: 'double_profit',
        bonusItem: item,
      };
    } else if (category === 'recession') {
      const templates: { key: string; text: string }[] = [
        { key: 'rec_1', text: 'বাজারের গুজব: আজ নাকি বাজারে কোনো ক্রেতাই আসবে না!' },
        { key: 'rec_2', text: 'হঠাৎ খবর: নতুনগঞ্জের বাজার আজ ফাঁকা থাকতে পারে, সবার লোকসান হতে পারে!' },
        { key: 'rec_3', text: 'স্থানীয় ব্যবসায়ীদের আশঙ্কা: আজ নাকি কোনো দোকানেই কেনাকাটা হবে না!' },
      ];
      const fresh = templates.filter((t) => !recentSet.has(t.key));
      const tpl = randomPick(fresh.length > 0 ? fresh : templates);
      built = {
        id: `ann-${round}-${slot}`,
        slot,
        category,
        templateKey: tpl.key,
        text: tpl.text,
        mentionedItems: [],
        claim: { kind: 'recession' },
        isTrue: false, // Always false because exactly 2 businesses remain active every round
      };
    } else if (category === 'preference') {
      const positive = Math.random() < 0.5;
      const item = positive
        ? wantTrue
          ? randomPick(activeItems)
          : randomPick(inactiveItems)
        : wantTrue
          ? randomPick(inactiveItems)
          : randomPick(activeItems);
      const isActuallyTrue = positive ? activeSet.has(item) : !activeSet.has(item);
      const tplKey = positive ? `pref_pos_${item}` : `pref_neg_${item}`;
      const text = positive
        ? `ক্রেতাদের আগ্রহ: আজ ${ITEMS[item].name}-এর প্রতি ক্রেতাদের বিশেষ ঝোঁক দেখা যাচ্ছে।`
        : `ক্রেতা প্রবণতা: আজ বেশিরভাগ ক্রেতা ${ITEMS[item].name}-এর দোকান এড়িয়ে যেতে পারে।`;
      built = {
        id: `ann-${round}-${slot}`,
        slot,
        category,
        templateKey: tplKey,
        text,
        mentionedItems: [item],
        claim: { kind: positive ? 'item_active' : 'item_inactive', item },
        isTrue: isActuallyTrue,
      };
    } else if (category === 'risk_warning') {
      const isSafeClaim = Math.random() < 0.45;
      const item = isSafeClaim
        ? wantTrue
          ? randomPick(activeItems)
          : randomPick(inactiveItems)
        : wantTrue
          ? randomPick(inactiveItems)
          : randomPick(activeItems);
      const isActuallyTrue = isSafeClaim ? activeSet.has(item) : !activeSet.has(item);
      const text = isSafeClaim
        ? `নিরাপদ পরামর্শ: আজকের বাজারে ${ITEMS[item].name} তুলনামূলক নিরাপদ পছন্দ হতে পারে।`
        : `সতর্কতা: আজ ${ITEMS[item].name}-এ বিনিয়োগ করা ঝুঁকিপূর্ণ হতে পারে!`;
      built = {
        id: `ann-${round}-${slot}`,
        slot,
        category,
        templateKey: isSafeClaim ? 'risk_safe' : 'risk_warn',
        text,
        mentionedItems: [item],
        claim: { kind: isSafeClaim ? 'item_active' : 'item_inactive', item },
        isTrue: isActuallyTrue,
      };
    } else if (category === 'opportunity') {
      // Pick from activeItems when TRUE (+50% opportunity bonus),
      // and from inactiveItems when FALSE so truth is 100% unambiguous!
      const item = wantTrue ? randomPick(activeItems) : randomPick(inactiveItems);
      const isActuallyTrue = activeSet.has(item);
      if (isActuallyTrue && !opportunityBonusItems.includes(item)) {
        opportunityBonusItems.push(item);
      }
      const templates: { key: string; fn: (n: string) => string }[] = [
        { key: 'opp_1', fn: (n) => `অপ্রত্যাশিত সুযোগ: আজ ${n} বিক্রেতারা +৫০% বাড়তি লাভ পেতে পারেন!` },
        { key: 'opp_2', fn: (n) => `বিশেষ চাহিদা: আজ ${n}-এর দোকানে অতিরিক্ত ৫০% বোনাসের সম্ভাবনা আছে।` },
      ];
      const tpl = randomPick(templates);
      built = {
        id: `ann-${round}-${slot}`,
        slot,
        category,
        templateKey: tpl.key,
        text: tpl.fn(ITEMS[item].name),
        mentionedItems: [item],
        claim: { kind: 'opportunity', item },
        isTrue: isActuallyTrue,
        bonusKind: 'opportunity',
        bonusItem: item,
      };
    } else if (category === 'mysterious') {
      const mode = randomPick(['pair', 'single_inactive'] as const);
      if (mode === 'pair') {
        const items = wantTrue
          ? shuffleArray(activeItems)
          : pickWrongSetOfSize(ITEM_ORDER, activeItems, 2);
        built = {
          id: `ann-${round}-${slot}`,
          slot,
          category,
          templateKey: 'mys_pair',
          text: `এক অচেনা ব্যবসায়ী দাবি করেছেন: আজ ${joinBn(items)} বাজারে রাজত্ব করবে।`,
          mentionedItems: items,
          claim: { kind: 'active_set', items },
          isTrue: sameItemSet(items, activeItems),
        };
      } else {
        const item = wantTrue ? randomPick(inactiveItems) : randomPick(activeItems);
        built = {
          id: `ann-${round}-${slot}`,
          slot,
          category,
          templateKey: 'mys_single',
          text: `গোপন সূত্রের দাবি: আজ ${ITEMS[item].name}-এর দোকানে একজনও ক্রেতা যাবে না।`,
          mentionedItems: [item],
          claim: { kind: 'item_inactive', item },
          isTrue: !activeSet.has(item),
        };
      }
    } else {
      // category === 'history_rumor' (Round 2+ ONLY — uses REAL previous-round sales data!)
      const prev = lastRound!;
      const topPrev = getBestSellingPrevItem(prev);
      const prevInactive = prev.inactiveItems.length > 0
        ? prev.inactiveItems
        : ITEM_ORDER.filter((id) => !prev.activeItems.includes(id));
      const comebackItem = randomPick(prevInactive);
      const variant = randomPick([
        'top_stays',
        'top_drops',
        'both_repeat',
        'both_drop',
        'comeback',
      ] as const);

      if (variant === 'top_stays') {
        built = {
          id: `ann-${round}-${slot}`,
          slot,
          category,
          templateKey: 'hist_top_stays',
          text: `গত রাউন্ডে ${ITEMS[topPrev].name} সবচেয়ে বেশি বিক্রি হয়েছে—আজও ${ITEMS[topPrev].name}-এ ক্রেতা আসতে পারে!`,
          mentionedItems: [topPrev],
          claim: { kind: 'item_active', item: topPrev },
          isTrue: activeSet.has(topPrev),
          historyFact: `গত রাউন্ডে সেরা বিক্রি: ${ITEMS[topPrev].name}`,
        };
      } else if (variant === 'top_drops') {
        built = {
          id: `ann-${round}-${slot}`,
          slot,
          category,
          templateKey: 'hist_top_drops',
          text: `গত রাউন্ডে ${ITEMS[topPrev].name} জনপ্রিয় ছিল, তবে আজ ক্রেতারা অন্যদিকে ঝুঁকবে—${ITEMS[topPrev].name} বিক্রি হবে না।`,
          mentionedItems: [topPrev],
          claim: { kind: 'item_inactive', item: topPrev },
          isTrue: !activeSet.has(topPrev),
          historyFact: `গত রাউন্ডে সেরা বিক্রি: ${ITEMS[topPrev].name}`,
        };
      } else if (variant === 'both_repeat') {
        const pair = [...prev.activeItems];
        built = {
          id: `ann-${round}-${slot}`,
          slot,
          category,
          templateKey: 'hist_both_repeat',
          text: `গত রাউন্ডের চালু দুই ব্যবসা (${joinBn(pair)}) আজও চালু থাকতে পারে বলে শোনা যাচ্ছে।`,
          mentionedItems: pair,
          claim: { kind: 'active_set', items: pair },
          isTrue: sameItemSet(pair, activeItems),
          historyFact: `গত রাউন্ডে চালু ছিল: ${joinBn(pair)}`,
        };
      } else if (variant === 'both_drop') {
        const pair = [...prev.activeItems];
        const bothInactiveNow = pair.every((id) => !activeSet.has(id));
        built = {
          id: `ann-${round}-${slot}`,
          slot,
          category,
          templateKey: 'hist_both_drop',
          text: `ব্যবসায়ীরা বলছে গত রাউন্ডের সফল দুই ব্যবসা (${joinBn(pair)}) আজ একদম ফাঁকা থাকবে!`,
          mentionedItems: pair,
          claim: { kind: 'inactive_set', items: pair },
          isTrue: bothInactiveNow,
          historyFact: `গত রাউন্ডে চালু ছিল: ${joinBn(pair)}`,
        };
      } else {
        built = {
          id: `ann-${round}-${slot}`,
          slot,
          category,
          templateKey: 'hist_comeback',
          text: `গত রাউন্ডে ${ITEMS[comebackItem].name} বিক্রি হয়নি—আজ ${ITEMS[comebackItem].name} ঘুরে দাঁড়াতে পারে!`,
          mentionedItems: [comebackItem],
          claim: { kind: 'item_active', item: comebackItem },
          isTrue: activeSet.has(comebackItem),
          historyFact: `গত রাউন্ডে নিষ্ক্রিয় ছিল: ${ITEMS[comebackItem].name}`,
        };
      }
    }

    announcements.push(built);
  }

  return {
    announcements,
    doubleProfitItems,
    opportunityBonusItems,
  };
}

/**
 * Strips hidden truth values & bonus secrets before passing announcements to blind AI opponents!
 */
export function getPublicAnnouncementsView(
  announcements: MarketAnnouncement[]
): Omit<MarketAnnouncement, 'isTrue' | 'bonusKind' | 'bonusItem'>[] {
  return announcements.map(({ isTrue: _t, bonusKind: _bk, bonusItem: _bi, ...pub }) => pub);
}
