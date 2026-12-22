import { EventId } from '../types/game';

export type SeasonId = 'summer' | 'monsoon' | 'winter' | 'autumn' | 'spring';

export type WeatherId =
  | 'clear'
  | 'cloudy'
  | 'light_rain'
  | 'heavy_rain'
  | 'thunderstorm'
  | 'snowfall'
  | 'windy'
  | 'severe_storm'
  | 'fog';

export interface SeasonMeta {
  id: SeasonId;
  name: string;
  weights: Partial<Record<WeatherId, number>>;
  tint: string; // subtle CSS ambient wash color
  tintOpacity: number;
  treeTint: string;
  skyWarmth: number; // -1 (cold winter) to +1 (warm summer)
}

export interface WeatherMeta {
  id: WeatherId;
  name: string;
  rain: number; // 0..1
  snow: number; // 0..1
  wind: number; // 0..1
  fog: number; // 0..1
  storm: number; // 0..1 (lightning + thunder + heavy cloud cover)
  cloudDark: number; // 0..1
  leaves: number; // 0..1
  heatHaze: number; // 0..1
  wetRoad: number; // 0..1
  lampFlicker: number; // 0..1
  blackoutChance: number; // ambient outage affinity during night
}

export const SEASON_ORDER: SeasonId[] = ['spring', 'summer', 'monsoon', 'autumn', 'winter'];

export const SEASONS: Record<SeasonId, SeasonMeta> = {
  summer: {
    id: 'summer',
    name: 'গ্রীষ্ম',
    tint: '#F59E0B',
    tintOpacity: 0.06,
    treeTint: '#4A7C3D',
    skyWarmth: 0.9,
    weights: {
      clear: 3,
      cloudy: 2,
      windy: 2,
      light_rain: 1,
      thunderstorm: 1,
      fog: 0.5,
    },
  },
  monsoon: {
    id: 'monsoon',
    name: 'বর্ষা',
    tint: '#3B82F6',
    tintOpacity: 0.06,
    treeTint: '#2E6E3B',
    skyWarmth: -0.25,
    weights: {
      light_rain: 3,
      heavy_rain: 3.5,
      thunderstorm: 2.5,
      severe_storm: 1.5,
      cloudy: 2,
      fog: 1,
      windy: 1.5,
      clear: 0.6,
    },
  },
  winter: {
    id: 'winter',
    name: 'শীত',
    tint: '#60A5FA',
    tintOpacity: 0.08,
    treeTint: '#4D6B59',
    skyWarmth: -0.9,
    weights: {
      snowfall: 3.5,
      fog: 3,
      clear: 2,
      cloudy: 2,
      windy: 1.2,
    },
  },
  autumn: {
    id: 'autumn',
    name: 'শরৎ',
    tint: '#D97706',
    tintOpacity: 0.06,
    treeTint: '#8C6239',
    skyWarmth: 0.3,
    weights: {
      windy: 3,
      clear: 2.5,
      cloudy: 2,
      fog: 1.8,
      light_rain: 1,
      severe_storm: 0.8,
    },
  },
  spring: {
    id: 'spring',
    name: 'বসন্ত',
    tint: '#34D399',
    tintOpacity: 0.04,
    treeTint: '#4D8E47',
    skyWarmth: 0.35,
    weights: {
      clear: 3,
      cloudy: 2,
      light_rain: 2,
      windy: 1.8,
      fog: 1,
      thunderstorm: 0.7,
    },
  },
};

export const WEATHER_LIST: WeatherId[] = [
  'clear',
  'cloudy',
  'light_rain',
  'heavy_rain',
  'thunderstorm',
  'snowfall',
  'windy',
  'severe_storm',
  'fog',
];

export const WEATHERS: Record<WeatherId, WeatherMeta> = {
  clear: {
    id: 'clear',
    name: 'পরিষ্কার',
    rain: 0,
    snow: 0,
    wind: 0.08,
    fog: 0.04,
    storm: 0,
    cloudDark: 0,
    leaves: 0.05,
    heatHaze: 0.35,
    wetRoad: 0,
    lampFlicker: 0.02,
    blackoutChance: 0.25,
  },
  cloudy: {
    id: 'cloudy',
    name: 'মেঘলা',
    rain: 0,
    snow: 0,
    wind: 0.2,
    fog: 0.14,
    storm: 0,
    cloudDark: 0.45,
    leaves: 0.12,
    heatHaze: 0.1,
    wetRoad: 0,
    lampFlicker: 0.04,
    blackoutChance: 0.25,
  },
  light_rain: {
    id: 'light_rain',
    name: 'হালকা বৃষ্টি',
    rain: 0.42,
    snow: 0,
    wind: 0.28,
    fog: 0.22,
    storm: 0.05,
    cloudDark: 0.55,
    leaves: 0.08,
    heatHaze: 0,
    wetRoad: 0.55,
    lampFlicker: 0.12,
    blackoutChance: 0.35,
  },
  heavy_rain: {
    id: 'heavy_rain',
    name: 'ভারী বৃষ্টি',
    rain: 0.85,
    snow: 0,
    wind: 0.55,
    fog: 0.38,
    storm: 0.22,
    cloudDark: 0.78,
    leaves: 0.22,
    heatHaze: 0,
    wetRoad: 0.95,
    lampFlicker: 0.3,
    blackoutChance: 0.48,
  },
  thunderstorm: {
    id: 'thunderstorm',
    name: 'বজ্রবৃষ্টি',
    rain: 0.92,
    snow: 0,
    wind: 0.68,
    fog: 0.35,
    storm: 0.88,
    cloudDark: 0.92,
    leaves: 0.38,
    heatHaze: 0,
    wetRoad: 1.0,
    lampFlicker: 0.55,
    blackoutChance: 0.65,
  },
  snowfall: {
    id: 'snowfall',
    name: 'তুষারপাত',
    rain: 0,
    snow: 0.85,
    wind: 0.26,
    fog: 0.34,
    storm: 0,
    cloudDark: 0.35,
    leaves: 0,
    heatHaze: 0,
    wetRoad: 0.2,
    lampFlicker: 0.08,
    blackoutChance: 0.3,
  },
  windy: {
    id: 'windy',
    name: 'ঝোড়ো হাওয়া',
    rain: 0,
    snow: 0,
    wind: 0.88,
    fog: 0.1,
    storm: 0.1,
    cloudDark: 0.3,
    leaves: 0.9,
    heatHaze: 0.15,
    wetRoad: 0,
    lampFlicker: 0.22,
    blackoutChance: 0.3,
  },
  severe_storm: {
    id: 'severe_storm',
    name: 'প্রবল ঝড়',
    rain: 1.0,
    snow: 0,
    wind: 1.0,
    fog: 0.46,
    storm: 1.0,
    cloudDark: 1.0,
    leaves: 1.0,
    heatHaze: 0,
    wetRoad: 1.0,
    lampFlicker: 0.85,
    blackoutChance: 0.8,
  },
  fog: {
    id: 'fog',
    name: 'কুয়াশা',
    rain: 0,
    snow: 0,
    wind: 0.12,
    fog: 0.86,
    storm: 0,
    cloudDark: 0.28,
    leaves: 0,
    heatHaze: 0,
    wetRoad: 0.18,
    lampFlicker: 0.06,
    blackoutChance: 0.32,
  },
};

export function pickInitialSeason(): SeasonId {
  // Choose a fresh season per gameplay session (avoid repeating exact last session if stored)
  let last: string | null = null;
  try {
    last = localStorage.getItem('bhobishyot_bazar_last_season');
  } catch {
    // ignore
  }
  const pool = SEASON_ORDER.filter((s) => s !== last);
  const chosen = pool[Math.floor(Math.random() * pool.length)] ?? 'spring';
  try {
    localStorage.setItem('bhobishyot_bazar_last_season', chosen);
  } catch {
    // ignore
  }
  return chosen;
}

/**
 * Balanced, non-repetitive weather picker aligned with both the current season
 * and the current round's market event.
 */
export function pickNextWeather(
  season: SeasonId,
  recentHistory: WeatherId[],
  event: EventId
): WeatherId {
  const prev = recentHistory[recentHistory.length - 1];
  const prev2 = recentHistory[recentHistory.length - 2];

  // Event-friendly atmospheric nudges while still preserving variety
  const baseWeights: Partial<Record<WeatherId, number>> = { ...SEASONS[season].weights };

  if (event === 'roadblock') {
    baseWeights.heavy_rain = (baseWeights.heavy_rain ?? 0.4) + 2.8;
    baseWeights.thunderstorm = (baseWeights.thunderstorm ?? 0.3) + 2.2;
    baseWeights.severe_storm = (baseWeights.severe_storm ?? 0.2) + 1.4;
    baseWeights.fog = (baseWeights.fog ?? 0.4) + 0.8;
  } else if (event === 'pujo') {
    baseWeights.clear = (baseWeights.clear ?? 0.8) + 2.5;
    baseWeights.cloudy = (baseWeights.cloudy ?? 0.8) + 1.2;
    baseWeights.windy = (baseWeights.windy ?? 0.5) + 0.8;
    baseWeights.severe_storm = 0;
  } else if (event === 'loadshedding') {
    baseWeights.thunderstorm = (baseWeights.thunderstorm ?? 0.3) + 1.6;
    baseWeights.fog = (baseWeights.fog ?? 0.5) + 1.5;
    baseWeights.cloudy = (baseWeights.cloudy ?? 0.8) + 1.2;
    baseWeights.clear = (baseWeights.clear ?? 0.8) + 1.0;
  }

  // Ensure every weather has at least a tiny seasonal-friendly chance for surprise variety
  const candidates: { id: WeatherId; weight: number }[] = WEATHER_LIST.map((id) => {
    let w = baseWeights[id] ?? (id === 'snowfall' && season === 'summer' ? 0 : 0.35);
    // Strongly avoid repeating the exact previous weather or recent two
    if (id === prev) w *= 0.05;
    else if (id === prev2) w *= 0.35;
    return { id, weight: Math.max(0, w) };
  }).filter((c) => c.weight > 0);

  const total = candidates.reduce((acc, c) => acc + c.weight, 0);
  if (total <= 0) return 'clear';
  let r = Math.random() * total;
  for (const c of candidates) {
    r -= c.weight;
    if (r <= 0) return c.id;
  }
  return candidates[candidates.length - 1].id;
}
