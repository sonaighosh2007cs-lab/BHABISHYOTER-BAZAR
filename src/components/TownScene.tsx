import React, { useCallback, useEffect, useRef, useState } from 'react';
import { EventId, ITEM_ORDER, ItemId, ITEMS } from '../types/game';
import { marketAudio } from '../utils/audio';
import { NpcVoiceKey, voiceEngine } from '../utils/voice';
import { SeasonId, SEASONS, WeatherId, WEATHERS } from '../utils/weather';
import { WeatherCanvas } from './WeatherCanvas';

interface TownSceneProps {
  round?: number;
  event: EventId;
  blockedItem: ItemId | null;
  highlightItem?: ItemId | null;
  activeItems?: ItemId[] | null;
  initialCycleOffset?: number;
  playAmbientBell?: boolean;
  season?: SeasonId;
  weather?: WeatherId;
  reducedMotion?: boolean;
}

// Continuous cycle duration: ~60s Day + ~60s Night = 120s loop
const CYCLE_DURATION_MS = 120_000;

type RGB = [number, number, number];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerpRGBTuple(a: RGB, b: RGB, t: number): RGB {
  const c = clamp(t, 0, 1);
  return [
    Math.round(lerp(a[0], b[0], c)),
    Math.round(lerp(a[1], b[1], c)),
    Math.round(lerp(a[2], b[2], c)),
  ];
}

function rgbStr(c: RGB): string {
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

function tintRGB(base: RGB, warmth: number, cloudDark: number): RGB {
  // Subtle seasonal warm/cool shift
  let r = base[0] + warmth * 14;
  let g = base[1] + warmth * 4;
  let b = base[2] - warmth * 14;
  // Smooth overcast darkening (keeps atmospheric clarity)
  const stormTone: RGB = [34, 44, 64];
  const d = clamp(cloudDark * 0.56, 0, 0.65);
  r = lerp(r, stormTone[0], d);
  g = lerp(g, stormTone[1], d);
  b = lerp(b, stormTone[2], d);
  return [clamp(Math.round(r), 0, 255), clamp(Math.round(g), 0, 255), clamp(Math.round(b), 0, 255)];
}

const SKY_STOPS: { at: number; top: RGB; mid: RGB; bot: RGB; cloud: RGB }[] = [
  { at: 0.0, top: [46, 86, 148], mid: [132, 168, 212], bot: [232, 238, 252], cloud: [244, 248, 255] },
  { at: 0.1, top: [46, 118, 192], mid: [136, 196, 238], bot: [232, 246, 255], cloud: [255, 255, 255] },
  { at: 0.25, top: [34, 106, 184], mid: [118, 186, 236], bot: [222, 242, 255], cloud: [255, 255, 255] },
  { at: 0.4, top: [48, 92, 162], mid: [148, 156, 206], bot: [238, 224, 222], cloud: [248, 242, 246] },
  { at: 0.49, top: [26, 48, 108], mid: [78, 86, 150], bot: [168, 146, 184], cloud: [198, 192, 220] },
  { at: 0.56, top: [12, 26, 68], mid: [26, 52, 108], bot: [58, 84, 142], cloud: [92, 116, 164] },
  { at: 0.75, top: [10, 22, 58], mid: [22, 44, 96], bot: [46, 74, 128], cloud: [72, 96, 146] },
  { at: 0.93, top: [18, 34, 80], mid: [44, 68, 124], bot: [104, 118, 162], cloud: [128, 142, 178] },
  { at: 1.0, top: [46, 86, 148], mid: [132, 168, 212], bot: [232, 238, 252], cloud: [244, 248, 255] },
];

function sampleSky(p: number) {
  let left = SKY_STOPS[0];
  let right = SKY_STOPS[SKY_STOPS.length - 1];
  for (let i = 0; i < SKY_STOPS.length - 1; i++) {
    if (p >= SKY_STOPS[i].at && p <= SKY_STOPS[i + 1].at) {
      left = SKY_STOPS[i];
      right = SKY_STOPS[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, right.at - left.at);
  const t = (p - left.at) / span;
  return {
    top: lerpRGBTuple(left.top, right.top, t),
    mid: lerpRGBTuple(left.mid, right.mid, t),
    bot: lerpRGBTuple(left.bot, right.bot, t),
    cloud: lerpRGBTuple(left.cloud, right.cloud, t),
  };
}

const STARS = [
  { x: 95, y: 42, r: 2.1, d: '0s' },
  { x: 210, y: 74, r: 1.5, d: '0.6s' },
  { x: 340, y: 38, r: 2, d: '1.1s' },
  { x: 465, y: 58, r: 1.7, d: '0.3s' },
  { x: 560, y: 28, r: 2.2, d: '1.4s' },
  { x: 670, y: 52, r: 1.6, d: '0.8s' },
  { x: 765, y: 35, r: 2.1, d: '1.9s' },
  { x: 840, y: 65, r: 1.4, d: '0.5s' },
  { x: 960, y: 34, r: 2, d: '1.2s' },
  { x: 1090, y: 60, r: 1.8, d: '0.9s' },
  { x: 1145, y: 32, r: 2.1, d: '1.6s' },
  { x: 140, y: 115, r: 1.4, d: '1.3s' },
  { x: 410, y: 108, r: 1.5, d: '0.2s' },
  { x: 710, y: 105, r: 1.6, d: '1.5s' },
  { x: 1020, y: 120, r: 1.5, d: '0.7s' },
  { x: 280, y: 92, r: 1.3, d: '1.0s' },
  { x: 612, y: 88, r: 1.4, d: '0.4s' },
  { x: 912, y: 84, r: 1.6, d: '1.7s' },
  { x: -120, y: 54, r: 1.8, d: '0.8s' },
  { x: -290, y: 76, r: 1.5, d: '1.5s' },
  { x: 1320, y: 48, r: 1.9, d: '0.4s' },
  { x: 1490, y: 82, r: 1.6, d: '1.1s' },
];

const SHOP_POSITIONS = [68, 286, 504, 722, 940];

// Spaced street lamps spanning full widescreen view (between shops + outer sides)
const LAMP_POSITIONS = [-170, 56, 273, 491, 709, 927, 1144, 1365];

// Rich, clearly distinguishable Bengali neighborhood houses behind the shops (spanning widescreen!)
interface HouseSpec {
  x: number;
  w: number;
  h: number;
  wall: string;
  trim: string;
  roof: string;
  roofType: 'flat' | 'gable' | 'hip';
  balcony?: boolean;
  tank?: boolean;
  doorSide?: 'left' | 'right' | 'center';
  windows: { rx: number; ry: number; rw: number; rh: number; lit: boolean; warmColor?: string; arched?: boolean }[];
}

const NEIGHBORHOOD_HOUSES: HouseSpec[] = [
  {
    x: -440,
    w: 118,
    h: 124,
    wall: '#8B9AA8',
    trim: '#C9D3DC',
    roof: '#5A6776',
    roofType: 'flat',
    tank: true,
    windows: [
      { rx: 16, ry: 22, rw: 22, rh: 28, lit: true, warmColor: '#FFD97D' },
      { rx: 52, ry: 22, rw: 22, rh: 28, lit: false },
      { rx: 84, ry: 22, rw: 20, rh: 28, lit: true, warmColor: '#FFCE73' },
      { rx: 20, ry: 68, rw: 24, rh: 30, lit: true, warmColor: '#FFE4A3' },
    ],
  },
  {
    x: -312,
    w: 132,
    h: 140,
    wall: '#C9967D',
    trim: '#EAD3C4',
    roof: '#7E4A36',
    roofType: 'gable',
    balcony: true,
    windows: [
      { rx: 18, ry: 24, rw: 24, rh: 30, lit: true, arched: true, warmColor: '#FFE08A' },
      { rx: 56, ry: 24, rw: 22, rh: 30, lit: true, arched: true, warmColor: '#FFD170' },
      { rx: 92, ry: 24, rw: 22, rh: 30, lit: false, arched: true },
      { rx: 22, ry: 72, rw: 22, rh: 28, lit: true, warmColor: '#FFDE91' },
      { rx: 84, ry: 72, rw: 24, rh: 28, lit: false },
    ],
  },
  {
    x: -168,
    w: 112,
    h: 118,
    wall: '#7C9D8B',
    trim: '#D1E0D7',
    roof: '#496354',
    roofType: 'flat',
    tank: true,
    windows: [
      { rx: 16, ry: 18, rw: 22, rh: 26, lit: true, warmColor: '#FFE39C' },
      { rx: 48, ry: 18, rw: 22, rh: 26, lit: false },
      { rx: 80, ry: 18, rw: 20, rh: 26, lit: true, warmColor: '#FFCE73' },
      { rx: 32, ry: 60, rw: 26, rh: 26, lit: true, warmColor: '#FFD880' },
    ],
  },
  {
    x: -44,
    w: 116,
    h: 132,
    wall: '#D1AD7C',
    trim: '#EFE0C6',
    roof: '#8D5B34',
    roofType: 'hip',
    balcony: true,
    windows: [
      { rx: 16, ry: 20, rw: 22, rh: 28, lit: true, warmColor: '#FFE08A' },
      { rx: 48, ry: 20, rw: 22, rh: 28, lit: true, warmColor: '#FFC96B' },
      { rx: 80, ry: 20, rw: 20, rh: 28, lit: false },
      { rx: 22, ry: 66, rw: 22, rh: 28, lit: true, warmColor: '#FFE6A8' },
    ],
  },
  {
    x: 84,
    w: 126,
    h: 146,
    wall: '#B88472',
    trim: '#E8CFC4',
    roof: '#6E3E31',
    roofType: 'flat',
    balcony: true,
    tank: true,
    windows: [
      { rx: 16, ry: 20, rw: 24, rh: 28, lit: true, arched: true, warmColor: '#FFE08A' },
      { rx: 52, ry: 20, rw: 24, rh: 28, lit: false, arched: true },
      { rx: 88, ry: 20, rw: 24, rh: 28, lit: true, arched: true, warmColor: '#FFD274' },
      { rx: 20, ry: 66, rw: 22, rh: 26, lit: true, warmColor: '#FFDE91' },
      { rx: 78, ry: 66, rw: 24, rh: 26, lit: true, warmColor: '#FFD070' },
    ],
  },
  {
    x: 224,
    w: 108,
    h: 126,
    wall: '#7C8FA4',
    trim: '#CCD7E3',
    roof: '#495A6E',
    roofType: 'gable',
    windows: [
      { rx: 16, ry: 22, rw: 22, rh: 26, lit: true, warmColor: '#FFE49E' },
      { rx: 46, ry: 22, rw: 20, rh: 26, lit: true, warmColor: '#FFD170' },
      { rx: 76, ry: 22, rw: 20, rh: 26, lit: false },
    ],
  },
  {
    x: 346,
    w: 128,
    h: 138,
    wall: '#C8A57E',
    trim: '#EDE0CE',
    roof: '#7E5434',
    roofType: 'flat',
    balcony: true,
    windows: [
      { rx: 16, ry: 18, rw: 24, rh: 28, lit: true, warmColor: '#FFDC80' },
      { rx: 52, ry: 18, rw: 24, rh: 28, lit: true, warmColor: '#FFE6A8' },
      { rx: 88, ry: 18, rw: 24, rh: 28, lit: false },
      { rx: 24, ry: 64, rw: 24, rh: 26, lit: false },
      { rx: 78, ry: 64, rw: 24, rh: 26, lit: true, warmColor: '#FFD172' },
    ],
  },
  {
    x: 484,
    w: 84,
    h: 112,
    wall: '#9088A3',
    trim: '#D8D3E3',
    roof: '#5A526B',
    roofType: 'hip',
    windows: [
      { rx: 16, ry: 18, rw: 20, rh: 24, lit: true, warmColor: '#FFE39C' },
      { rx: 48, ry: 18, rw: 20, rh: 24, lit: false },
    ],
  },
  // Clock tower sits cleanly at x=546..654 rising above the middle shops
  {
    x: 644,
    w: 94,
    h: 118,
    wall: '#8AA096',
    trim: '#D1DFD8',
    roof: '#4B6359',
    roofType: 'flat',
    tank: true,
    windows: [
      { rx: 14, ry: 18, rw: 22, rh: 26, lit: true, warmColor: '#FFE08A' },
      { rx: 52, ry: 18, rw: 24, rh: 26, lit: false },
    ],
  },
  {
    x: 748,
    w: 126,
    h: 142,
    wall: '#C88D7B',
    trim: '#ECD2C8',
    roof: '#7E4537',
    roofType: 'gable',
    balcony: true,
    windows: [
      { rx: 16, ry: 22, rw: 22, rh: 28, lit: true, arched: true, warmColor: '#FFE291' },
      { rx: 50, ry: 22, rw: 24, rh: 28, lit: true, arched: true, warmColor: '#FFD170' },
      { rx: 86, ry: 22, rw: 22, rh: 28, lit: true, arched: true, warmColor: '#FFEBAA' },
      { rx: 24, ry: 68, rw: 24, rh: 26, lit: true, warmColor: '#FFD880' },
    ],
  },
  {
    x: 886,
    w: 118,
    h: 128,
    wall: '#8197AD',
    trim: '#CFDCE8',
    roof: '#495D70',
    roofType: 'flat',
    tank: true,
    windows: [
      { rx: 16, ry: 18, rw: 22, rh: 26, lit: false },
      { rx: 48, ry: 18, rw: 22, rh: 26, lit: true, warmColor: '#FFE294' },
      { rx: 80, ry: 18, rw: 22, rh: 26, lit: true, warmColor: '#FFD06E' },
    ],
  },
  {
    x: 1018,
    w: 130,
    h: 144,
    wall: '#D1AA7D',
    trim: '#F0DEC5',
    roof: '#835430',
    roofType: 'hip',
    balcony: true,
    windows: [
      { rx: 18, ry: 20, rw: 24, rh: 28, lit: true, warmColor: '#FFE08A' },
      { rx: 54, ry: 20, rw: 24, rh: 28, lit: false },
      { rx: 90, ry: 20, rw: 22, rh: 28, lit: true, warmColor: '#FFD274' },
      { rx: 26, ry: 66, rw: 24, rh: 28, lit: true, warmColor: '#FFE6A8' },
      { rx: 82, ry: 66, rw: 24, rh: 28, lit: false },
    ],
  },
  {
    x: 1162,
    w: 114,
    h: 122,
    wall: '#9A849A',
    trim: '#DFD2DF',
    roof: '#5C4A5C',
    roofType: 'flat',
    tank: true,
    windows: [
      { rx: 16, ry: 18, rw: 22, rh: 26, lit: true, warmColor: '#FFE49E' },
      { rx: 48, ry: 18, rw: 22, rh: 26, lit: true, warmColor: '#FFD274' },
      { rx: 80, ry: 18, rw: 20, rh: 26, lit: false },
      { rx: 32, ry: 60, rw: 24, rh: 26, lit: true, warmColor: '#FFE08A' },
    ],
  },
  {
    x: 1290,
    w: 128,
    h: 138,
    wall: '#7C9D8B',
    trim: '#CEE0D5',
    roof: '#496354',
    roofType: 'gable',
    balcony: true,
    windows: [
      { rx: 18, ry: 22, rw: 24, rh: 28, lit: true, warmColor: '#FFDC80' },
      { rx: 54, ry: 22, rw: 22, rh: 28, lit: false },
      { rx: 88, ry: 22, rw: 22, rh: 28, lit: true, warmColor: '#FFD070' },
      { rx: 28, ry: 68, rw: 22, rh: 28, lit: true, warmColor: '#FFE6A8' },
    ],
  },
  {
    x: 1432,
    w: 122,
    h: 128,
    wall: '#C38E76',
    trim: '#EBD3C8',
    roof: '#764633',
    roofType: 'flat',
    windows: [
      { rx: 18, ry: 18, rw: 22, rh: 26, lit: true, warmColor: '#FFE08A' },
      { rx: 52, ry: 18, rw: 22, rh: 26, lit: true, warmColor: '#FFD170' },
      { rx: 86, ry: 18, rw: 20, rh: 26, lit: false },
      { rx: 22, ry: 62, rw: 24, rh: 28, lit: true, warmColor: '#FFE4A3' },
    ],
  },
];

// Roadside grass tufts along the upper & lower curb edges
const GRASS_TUFTS = [-240, -110, 18, 256, 476, 696, 914, 1134, 1275, 1410];

// === STRICT HORIZONTAL MID ROAD CONSTANTS (UNCHANGED!) ===
const OFF_LEFT = -140;
const OFF_RIGHT = 1340;
const WALKER_Y = 324; // Fixed vertical coordinate on upper sidewalk/lane, never changes
const CYCLE_Y = 342; // Fixed vertical coordinate for cyclists, never changes
const VEHICLE_Y = 356; // Fixed vertical coordinate for rickshaw/auto, never changes

const BUMP_DIALOGUES: { lines: [string, string]; voices: [NpcVoiceKey, NpcVoiceKey] }[] = [
  { lines: ['আরে ভাই, দেখে চালাও!', 'তুমিই তো সামনে এলে!'], voices: ['npc_man', 'npc_elder_man'] },
  { lines: ['ওরে, ব্রেক মারো!', 'দুঃখিত ভাই, ঘণ্টি দিইনি!'], voices: ['npc_elder_woman', 'npc_man'] },
  { lines: ['একটু আস্তে চালাও!', 'হা হা, ঠিক আছে দিদি!'], voices: ['npc_young_woman', 'npc_man'] },
  { lines: ['ইশ, ধাক্কা লেগে গেল!', 'সরি বাবা, সাবধানে যাও!'], voices: ['npc_child', 'npc_woman'] },
];

type RoadKind = 'walker' | 'cycle' | 'rickshaw' | 'auto';

interface RoadActor {
  id: number;
  kind: RoadKind;
  npcVoice: NpcVoiceKey;
  dir: 1 | -1; // 1 = left->right, -1 = right->left
  x: number;
  y: number;
  speed: number; // px/sec
  baseSpeed: number;
  wheelAngle: number;
  shirtColor: string;
  bodyColor: string;
  bumpRole: 'none' | 'left' | 'right';
  passedBump: boolean;
  bubbleText: string | null;
}

const WALKER_VOICES: NpcVoiceKey[] = [
  'npc_man',
  'npc_elder_man',
  'npc_woman',
  'npc_elder_woman',
  'npc_young_woman',
  'npc_child',
];
const DRIVER_VOICES: NpcVoiceKey[] = ['npc_man', 'npc_elder_man'];

const SHIRTS = ['#2563EB', '#EC4899', '#16A34A', '#9333EA', '#EA580C', '#0284C7'];
const BIKE_FRAMES = ['#0F766E', '#D97706', '#2563EB', '#B91C1C'];

type OutagePhase = 'on' | 'pre_flicker' | 'off' | 'recovering';

// Reusable Christmas SVG decorations (lightweight, crisp storybook vector art)
const ChristmasTreeSVG: React.FC<{ x: number; y: number; scale?: number; delay?: string }> = ({
  x,
  y,
  scale = 1,
  delay = '0s',
}) => (
  <g transform={`translate(${x}, ${y}) scale(${scale})`}>
    {/* Trunk */}
    <rect x="-7" y="42" width="14" height="22" rx="2" fill="#5C3A21" stroke="#2B1F1A" strokeWidth="1.8" />
    {/* Bottom pine tier */}
    <path
      d="M-40 44 L0 -2 L40 44 Q20 39 0 46 Q-20 39 -40 44 Z"
      fill="#14532D"
      stroke="#0D2B19"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    {/* Snow puffs on bottom tier */}
    <path
      d="M-38 42 Q-26 32 -14 40 Q0 34 14 41 Q26 33 38 42 Q22 46 0 44 Q-22 46 -38 42 Z"
      fill="#F4F9FF"
      opacity="0.92"
    />
    {/* Middle pine tier */}
    <path
      d="M-31 18 L0 -24 L31 18 Q16 14 0 20 Q-16 14 -31 18 Z"
      fill="#166534"
      stroke="#0D2B19"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    {/* Snow puffs on middle tier */}
    <path
      d="M-29 17 Q-18 8 -8 15 Q0 10 10 16 Q20 9 29 17 Q14 21 0 19 Q-14 21 -29 17 Z"
      fill="#F4F9FF"
      opacity="0.93"
    />
    {/* Top pine tier */}
    <path
      d="M-22 -8 L0 -46 L22 -8 Q10 -12 0 -6 Q-10 -12 -22 -8 Z"
      fill="#15803D"
      stroke="#0D2B19"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    {/* Snow cap on top tier */}
    <path d="M-19 -9 Q-8 -18 0 -12 Q8 -18 19 -9 Q8 -6 0 -7 Q-8 -6 -19 -9 Z" fill="#FFFFFF" opacity="0.94" />
    {/* Soft tinsel garland lines */}
    <path d="M-26 32 Q0 42 26 32" fill="none" stroke="#FDE047" strokeWidth="1.7" strokeOpacity="0.85" />
    <path d="M-19 8 Q0 16 19 8" fill="none" stroke="#FDE047" strokeWidth="1.5" strokeOpacity="0.85" />
    {/* Colorful baubles & glowing fairy lights */}
    <circle cx="-18" cy="30" r="3.4" fill="#EF4444" stroke="#7F1D1D" strokeWidth="0.9" />
    <circle cx="16" cy="32" r="3.4" fill="#FACC15" stroke="#854D0E" strokeWidth="0.9" />
    <circle cx="-2" cy="35" r="3.2" fill="#38BDF8" stroke="#0C4A6E" strokeWidth="0.9" />
    <circle cx="-12" cy="6" r="3" fill="#FACC15" stroke="#854D0E" strokeWidth="0.9" />
    <circle cx="11" cy="7" r="3" fill="#EF4444" stroke="#7F1D1D" strokeWidth="0.9" />
    <circle cx="-5" cy="-16" r="2.6" fill="#F8FAFC" />
    <circle cx="7" cy="-18" r="2.6" fill="#EF4444" />
    <circle cx="-24" cy="28" r="2.2" fill="#FEF08A" className="anim-xmas-twinkle" style={{ animationDelay: delay }} />
    <circle cx="24" cy="29" r="2.2" fill="#7DD3FC" className="anim-xmas-twinkle" style={{ animationDelay: '0.7s' }} />
    <circle cx="0" cy="14" r="2.2" fill="#FCA5A5" className="anim-xmas-twinkle" style={{ animationDelay: '1.2s' }} />
    <circle cx="-14" cy="-1" r="2" fill="#86EFAC" className="anim-xmas-twinkle" style={{ animationDelay: '0.4s' }} />
    <circle cx="14" cy="-2" r="2" fill="#FEF08A" className="anim-xmas-twinkle" style={{ animationDelay: '1.5s' }} />
    {/* Glowing Golden Star Topper */}
    <g transform="translate(0, -50)" className="anim-xmas-star" style={{ animationDelay: delay }}>
      <circle cx="0" cy="0" r="14" fill="url(#xmas-star-halo)" />
      <polygon
        points="0,-9 2.6,-2.8 9,-2.2 4,2 5.6,8.4 0,4.8 -5.6,8.4 -4,2 -9,-2.2 -2.6,-2.8"
        fill="#FDE047"
        stroke="#B45309"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </g>
  </g>
);

const ChristmasWreathSVG: React.FC<{ x: number; y: number; scale?: number }> = ({ x, y, scale = 1 }) => (
  <g transform={`translate(${x}, ${y}) scale(${scale})`}>
    <circle cx="0" cy="0" r="11" fill="none" stroke="#166534" strokeWidth="5.5" />
    <circle cx="0" cy="0" r="11" fill="none" stroke="#22C55E" strokeWidth="1.8" strokeDasharray="3 4" opacity="0.7" />
    <circle cx="-9" cy="-4" r="1.8" fill="#EF4444" />
    <circle cx="9" cy="-3" r="1.8" fill="#EF4444" />
    <circle cx="-6" cy="9" r="1.7" fill="#FDE047" />
    <circle cx="6" cy="9" r="1.7" fill="#FDE047" />
    <circle cx="0" cy="-11" r="1.8" fill="#EF4444" />
    {/* Red bow at bottom */}
    <path d="M0 -11 L-6 -16 L-3 -10 Z M0 -11 L6 -16 L3 -10 Z" fill="#DC2626" stroke="#7F1D1D" strokeWidth="0.8" />
    <circle cx="0" cy="-11" r="2.2" fill="#EF4444" stroke="#7F1D1D" strokeWidth="0.8" />
    {/* Tiny gold bell in center */}
    <path d="M-3 3 C-3 -2 3 -2 3 3 L4 6 H-4 Z" fill="#FACC15" stroke="#92400E" strokeWidth="0.7" />
    <circle cx="0" cy="6.5" r="1.1" fill="#FEF08A" />
  </g>
);

const ChristmasBellSVG: React.FC<{ x: number; y: number; delay?: string }> = ({ x, y, delay = '0s' }) => (
  <g transform={`translate(${x}, ${y})`}>
    <g className="anim-xmas-bell" style={{ animationDelay: delay }}>
      <circle cx="0" cy="10" r="13" fill="url(#xmas-star-halo)" opacity="0.45" />
      <path d="M-7 13 C-7 5 -4 3 0 3 C4 3 7 5 7 13 L9 16 H-9 Z" fill="#FACC15" stroke="#92400E" strokeWidth="1.2" strokeLinejoin="round" />
      <ellipse cx="0" cy="16" rx="9" ry="2" fill="#EAB308" stroke="#92400E" strokeWidth="1" />
      <circle cx="0" cy="18.2" r="2" fill="#FEF08A" stroke="#92400E" strokeWidth="0.8" />
      {/* Red ribbon bow at top */}
      <path d="M0 3 L-7 -2 L-4 5 Z M0 3 L7 -2 L4 5 Z" fill="#DC2626" stroke="#7F1D1D" strokeWidth="0.9" />
      <circle cx="0" cy="3" r="2.3" fill="#EF4444" stroke="#7F1D1D" strokeWidth="0.9" />
    </g>
  </g>
);

const SkyStarSVG: React.FC<{ x: number; y: number; r: number; delay?: string }> = ({ x, y, r, delay = '0s' }) => (
  <g transform={`translate(${x}, ${y})`} className="anim-xmas-star" style={{ animationDelay: delay }}>
    <circle cx="0" cy="0" r={r * 2.2} fill="url(#xmas-star-halo)" opacity="0.65" />
    <path
      d={`M0 ${-r} L${r * 0.28} ${-r * 0.28} L${r} 0 L${r * 0.28} ${r * 0.28} L0 ${r} L${-r * 0.28} ${r * 0.28} L${-r} 0 L${-r * 0.28} ${-r * 0.28} Z`}
      fill="#FFFBEB"
    />
  </g>
);

// Animated Santa Claus riding a crimson-and-gold sleigh pulled by 2 prancing winter horses
const SantaHorseSleighSVG: React.FC = () => (
  <g className="anim-santa-fly" opacity="0">
    <g className="anim-santa-bob">
      {/* Sparkling golden stardust trail drifting behind the sleigh */}
      <g opacity="0.9">
        <circle cx="-42" cy="30" r="3" fill="#FDE047" className="anim-stardust" />
        <circle cx="-62" cy="24" r="2.2" fill="#FFFFFF" className="anim-stardust" style={{ animationDelay: '0.3s' }} />
        <circle cx="-80" cy="33" r="2.6" fill="#FDE047" className="anim-stardust" style={{ animationDelay: '0.6s' }} />
        <circle cx="-102" cy="22" r="1.9" fill="#BAE6FD" className="anim-stardust" style={{ animationDelay: '0.9s' }} />
        <circle cx="-122" cy="29" r="2.1" fill="#FEF08A" className="anim-stardust" style={{ animationDelay: '1.1s' }} />
      </g>

      {/* Golden reins linking sleigh to both horses */}
      <path d="M22 14 Q74 10 124 8" fill="none" stroke="#FACC15" strokeWidth="1.6" />
      <path d="M22 18 Q98 16 178 10" fill="none" stroke="#FDE047" strokeWidth="1.4" opacity="0.9" />

      {/* Back prancing horse (chestnut brown with red Christmas harness) */}
      <g transform="translate(116, 12)">
        {/* Flowing tail */}
        <path d="M-20 4 Q-32 2 -36 12 Q-26 12 -20 8 Z" fill="#451A03" />
        {/* Animated legs */}
        <g className="anim-horse-leg-b">
          <path d="M-12 12 L-18 26 L-14 27 L-8 14 Z" fill="#78350F" />
        </g>
        <g className="anim-horse-leg-a">
          <path d="M8 12 L18 24 L22 21 L12 10 Z" fill="#78350F" />
        </g>
        {/* Body */}
        <ellipse cx="0" cy="6" rx="22" ry="10" fill="#92400E" stroke="#451A03" strokeWidth="1.2" />
        {/* Festive red saddle blanket & gold trim */}
        <path d="M-8 -3 L8 -3 L6 11 L-6 11 Z" fill="#DC2626" stroke="#FACC15" strokeWidth="1" />
        {/* Neck & head */}
        <path d="M12 2 L24 -12 L34 -10 L35 -4 L26 -4 L18 8 Z" fill="#92400E" stroke="#451A03" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M21 -12 L23 -18 L26 -11 Z" fill="#78350F" />
        <path d="M16 -4 Q20 -12 24 -11" fill="none" stroke="#451A03" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="29" cy="-8" r="1.3" fill="#FEF08A" />
        {/* Golden sleigh bell on collar */}
        <circle cx="20" cy="3" r="2.2" fill="#FACC15" />
      </g>

      {/* Lead prancing horse (frost-white winter steed with festive crimson harness) */}
      <g transform="translate(174, 8)">
        {/* Flowing tail */}
        <path d="M-20 4 Q-33 1 -38 11 Q-27 12 -20 8 Z" fill="#CBD5E1" />
        {/* Animated legs */}
        <g className="anim-horse-leg-a">
          <path d="M-12 12 L-20 26 L-16 27 L-8 14 Z" fill="#E2E8F0" />
        </g>
        <g className="anim-horse-leg-b">
          <path d="M9 12 L20 24 L23 20 L13 10 Z" fill="#E2E8F0" />
        </g>
        {/* Body */}
        <ellipse cx="0" cy="6" rx="23" ry="10.5" fill="#F8FAFC" stroke="#475569" strokeWidth="1.2" />
        {/* Festive red & green harness blanket */}
        <path d="M-9 -3 L9 -3 L7 12 L-7 12 Z" fill="#B91C1C" stroke="#FACC15" strokeWidth="1.1" />
        <line x1="-8" y1="6" x2="8" y2="6" stroke="#22C55E" strokeWidth="2" />
        {/* Neck & head */}
        <path d="M12 2 L24 -13 L36 -10 L36 -4 L27 -3 L19 9 Z" fill="#F8FAFC" stroke="#475569" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M21 -12 L23 -19 L27 -11 Z" fill="#E2E8F0" />
        <path d="M16 -4 Q20 -13 24 -11" fill="none" stroke="#CBD5E1" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="30" cy="-8" r="1.4" fill="#1E293B" />
        {/* Red ribbon collar & glowing brass bell */}
        <path d="M16 4 Q21 1 25 -2" fill="none" stroke="#DC2626" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="22" cy="4" r="2.6" fill="#FACC15" stroke="#92400E" strokeWidth="0.7" />
      </g>

      {/* Ornate Crimson & Gold Christmas Sleigh */}
      <g transform="translate(0, 6)">
        {/* Golden curled runners */}
        <path
          d="M-38 28 H34 Q46 28 48 16 Q49 12 44 12 Q42 15 41 20 Q39 24 31 24 H-34"
          fill="none"
          stroke="#FACC15"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <line x1="-22" y1="16" x2="-22" y2="26" stroke="#FACC15" strokeWidth="2.2" />
        <line x1="16" y1="16" x2="16" y2="26" stroke="#FACC15" strokeWidth="2.2" />

        {/* Gift sack overflowing behind Santa */}
        <path d="M-34 8 C-38 -10 -18 -14 -12 4 Z" fill="#15803D" stroke="#052E16" strokeWidth="1.3" />
        <rect x="-29" y="-12" width="10" height="9" rx="1.5" fill="#3B82F6" stroke="#1E3A8A" strokeWidth="0.9" />
        <line x1="-24" y1="-12" x2="-24" y2="-3" stroke="#FDE047" strokeWidth="1.5" />
        <rect x="-20" y="-15" width="9" height="9" rx="1.5" fill="#FACC15" stroke="#92400E" strokeWidth="0.9" />
        <line x1="-15.5" y1="-15" x2="-15.5" y2="-6" stroke="#DC2626" strokeWidth="1.5" />

        {/* Jolly Santa Claus */}
        <g transform="translate(4, -2)">
          {/* Waving arm */}
          <g className="anim-santa-wave">
            <path d="M4 -2 L12 -15" stroke="#DC2626" strokeWidth="6" strokeLinecap="round" />
            <circle cx="13" cy="-16" r="3.4" fill="#FFFFFF" />
          </g>
          {/* Red coat torso */}
          <path d="M-10 8 C-10 -8 10 -8 10 8 Z" fill="#DC2626" stroke="#7F1D1D" strokeWidth="1.2" />
          <path d="M-8 6 H8" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
          <rect x="-2" y="1" width="4" height="4" fill="#FACC15" />
          {/* Head & fluffy white beard */}
          <circle cx="1" cy="-9" r="6.8" fill="#FCD6B5" stroke="#7C2D12" strokeWidth="0.9" />
          <path d="M-5 -7 Q1 4 7 -7 Q4 -3 1 -3 Q-2 -3 -5 -7 Z" fill="#FFFFFF" />
          <circle cx="3.2" cy="-10.2" r="1" fill="#1E293B" />
          <circle cx="4.5" cy="-8.2" r="1.4" fill="#FB7185" opacity="0.7" />
          {/* Santa pointed hat & white pom-pom */}
          <path d="M-6 -12 Q-2 -25 -12 -21 Q-1 -17 7 -12 Z" fill="#DC2626" stroke="#7F1D1D" strokeWidth="0.9" />
          <rect x="-7" y="-14" width="15" height="3.6" rx="1.8" fill="#FFFFFF" />
          <circle cx="-13" cy="-21" r="3.1" fill="#FFFFFF" />
        </g>

        {/* Sleigh crimson body with gold filigree rim */}
        <path
          d="M-36 16 L-40 2 Q-38 -3 -26 2 Q-10 10 16 10 Q32 10 38 0 Q42 -2 41 6 Q36 22 18 22 H-24 Q-33 22 -36 16 Z"
          fill="#B91C1C"
          stroke="#FACC15"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        {/* Decorative golden star on sleigh side */}
        <polygon points="-6,13 -4.5,16 -1,16 -3.8,18 -2.8,21 -6,19.2 -9.2,21 -8.2,18 -11,16 -7.5,16" fill="#FDE047" />
        {/* Warm golden lantern hanging at front bow of sleigh */}
        <circle cx="39" cy="3" r="6" fill="url(#xmas-star-halo)" opacity="0.9" />
        <circle cx="39" cy="3" r="2.2" fill="#FFFBEB" />
      </g>
    </g>
  </g>
);

export const TownScene: React.FC<TownSceneProps> = ({
  event,
  blockedItem,
  highlightItem = null,
  activeItems = null,
  initialCycleOffset = 0.14,
  playAmbientBell = false,
  season = 'autumn',
  weather = 'clear',
  reducedMotion = false,
}) => {
  const isLoadshedding = event === 'loadshedding';
  const isPujo = event === 'pujo';
  const isRoadblock = event === 'roadblock';
  const seasonMeta = SEASONS[season];
  const weatherMeta = WEATHERS[weather];

  // Continuous Day/Night & Lighting refs
  const skyTopRef = useRef<SVGStopElement | null>(null);
  const skyMidRef = useRef<SVGStopElement | null>(null);
  const skyBotRef = useRef<SVGStopElement | null>(null);
  const starsRef = useRef<SVGGElement | null>(null);
  const sunGroupRef = useRef<SVGGElement | null>(null);
  const moonGroupRef = useRef<SVGGElement | null>(null);
  const moonCutRef = useRef<SVGCircleElement | null>(null);
  const cloudPathsRef = useRef<(SVGPathElement | null)[]>([]);
  const birdsGroupRef = useRef<SVGGElement | null>(null);

  // Parallax & architectural layer refs
  const farSkylineRef = useRef<SVGGElement | null>(null);
  const farSilhouetteRef = useRef<SVGPathElement | null>(null);
  const midHousesRef = useRef<SVGGElement | null>(null);
  const midNightWashRef = useRef<SVGRectElement | null>(null);
  const midWindowRefs = useRef<(SVGRectElement | null)[]>([]);
  const distantWindowRef = useRef<SVGGElement | null>(null);
  const palmFrondRefs = useRef<(SVGGElement | null)[]>([]);
  const treeCrownRefs = useRef<(SVGGElement | null)[]>([]);
  const grassTuftRefs = useRef<(SVGGElement | null)[]>([]);
  const stringGroupRef = useRef<SVGGElement | null>(null);

  // Street lamps, cones, road pools, wet reflections & shop windows
  const lampGlowRefs = useRef<(SVGCircleElement | null)[]>([]);
  const lampConeRefs = useRef<(SVGPolygonElement | null)[]>([]);
  const lampBulbRefs = useRef<(SVGPathElement | null)[]>([]);
  const lampPoolRefs = useRef<(SVGEllipseElement | null)[]>([]);
  const wetReflectRefs = useRef<(SVGRectElement | null)[]>([]);
  const shopWetReflectRefs = useRef<(SVGRectElement | null)[]>([]);
  const shopWindowRefs = useRef<(SVGRectElement | null)[]>([]);
  const shopLanternRefs = useRef<(SVGGElement | null)[]>([]);
  const hourHandRef = useRef<SVGGElement | null>(null);
  const minuteHandRef = useRef<SVGGElement | null>(null);
  const stringGlowRefs = useRef<(SVGCircleElement | null)[]>([]);
  const stringBulbRefs = useRef<(SVGCircleElement | null)[]>([]);
  const nightVeilRef = useRef<HTMLDivElement | null>(null);
  const lightningOverlayRef = useRef<HTMLDivElement | null>(null);

  // Back-road simulation refs (pure SVG transform updates via rAF — zero CSS transform-origin bugs!)
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const boundsRef = useRef<{ left: number; right: number }>({ left: OFF_LEFT, right: OFF_RIGHT });
  const actorsRef = useRef<RoadActor[]>([]);
  const actorGroupRefs = useRef<Map<number, SVGGElement>>(new Map());
  const wheelRefs = useRef<Map<string, SVGGElement>>(new Map());
  const nextIdRef = useRef(1);
  const bumpPhaseRef = useRef<'idle' | 'approaching' | 'arguing' | 'resuming'>('idle');
  const bumpTimerRef = useRef(0);
  const nextBumpAtRef = useRef(54 + Math.random() * 20);
  const bumpElapsedRef = useRef(0);

  // Dynamic atmosphere refs (smoothly lerped inside rAF)
  const seasonRef = useRef(season);
  const weatherRef = useRef(weather);
  const eventRef = useRef(event);
  const reducedMotionRef = useRef(reducedMotion);
  const playAmbientBellRef = useRef(playAmbientBell);
  const pointerTargetRef = useRef(0);
  const parallaxXRef = useRef(0);
  const lightningFlashRef = useRef(0);
  const wetRoadSmoothRef = useRef(weatherMeta.wetRoad);
  const cloudDarkSmoothRef = useRef(weatherMeta.cloudDark);
  const windSmoothRef = useRef(weatherMeta.wind);
  const warmthSmoothRef = useRef(seasonMeta.skyWarmth);

  // Organic nighttime power outage state machine
  const outagePhaseRef = useRef<OutagePhase>('on');
  const outageTimerRef = useRef(0);
  const nextOutageInRef = useRef(36 + Math.random() * 26);

  // Keep latest props in refs without restarting the 60fps loop
  useEffect(() => {
    eventRef.current = event;
  }, [event]);
  useEffect(() => {
    seasonRef.current = season;
  }, [season]);
  useEffect(() => {
    weatherRef.current = weather;
  }, [weather]);
  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);
  useEffect(() => {
    playAmbientBellRef.current = playAmbientBell;
  }, [playAmbientBell]);

  // Synchronize ambient weather audio (rain & wind) softly; respects mute button
  useEffect(() => {
    const w = WEATHERS[weather];
    marketAudio.setWeatherAmbience({
      rainLevel: w.rain,
      windLevel: w.wind,
    });
  }, [weather]);

  useEffect(() => {
    return () => {
      marketAudio.setWeatherAmbience({ rainLevel: 0, windLevel: 0 });
    };
  }, []);

  // Trigger brief natural lightning illumination + delayed distant thunder boom
  const handleLightning = useCallback((intensity: number) => {
    lightningFlashRef.current = Math.max(lightningFlashRef.current, intensity);
    const thunderDelay = 190 + Math.random() * 340;
    window.setTimeout(() => {
      marketAudio.playThunder(intensity);
    }, thunderDelay);
  }, []);

  // Subtle pointer parallax on desktop (falls back to gentle ambient drift on mobile/touch)
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || reducedMotionRef.current) return;
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      pointerTargetRef.current = clamp(nx, -1, 1);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, []);

  // Trigger lightweight React render only when actors spawn/despawn or speech bubbles toggle
  const [, setVersion] = useState(0);

  // Keep SVG viewBox matched to exact container aspect ratio with full height 0..680 always visible!
  useEffect(() => {
    const el = containerRef.current;
    const svg = svgRef.current;
    if (!el || !svg) return;

    const updateViewBox = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const viewH = 680;
      const viewW = Math.round(viewH * (rect.width / rect.height));
      const viewX = Math.round(600 - viewW / 2);
      svg.setAttribute('viewBox', `${viewX} 0 ${viewW} ${viewH}`);
      boundsRef.current = {
        left: Math.min(OFF_LEFT, viewX - 140),
        right: Math.max(OFF_RIGHT, viewX + viewW + 140),
      };
    };

    updateViewBox();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateViewBox);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateViewBox);
    return () => window.removeEventListener('resize', updateViewBox);
  }, []);

  // Seed initial street life smoothly spaced across the road strip (all strictly horizontal!)
  useEffect(() => {
    const initial: RoadActor[] = [
      {
        id: nextIdRef.current++,
        kind: 'walker',
        npcVoice: 'npc_elder_man',
        dir: 1,
        x: 180,
        y: WALKER_Y,
        speed: 36,
        baseSpeed: 36,
        wheelAngle: 0,
        shirtColor: '#2563EB',
        bodyColor: '#0F766E',
        bumpRole: 'none',
        passedBump: false,
        bubbleText: null,
      },
      {
        id: nextIdRef.current++,
        kind: 'walker',
        npcVoice: 'npc_young_woman',
        dir: -1,
        x: 920,
        y: WALKER_Y,
        speed: 34,
        baseSpeed: 34,
        wheelAngle: 0,
        shirtColor: '#EC4899',
        bodyColor: '#FACC15',
        bumpRole: 'none',
        passedBump: false,
        bubbleText: null,
      },
      {
        id: nextIdRef.current++,
        kind: 'cycle',
        npcVoice: 'npc_man',
        dir: 1,
        x: 340,
        y: CYCLE_Y,
        speed: 68,
        baseSpeed: 68,
        wheelAngle: 0,
        shirtColor: '#14B8A6',
        bodyColor: '#0F766E',
        bumpRole: 'none',
        passedBump: false,
        bubbleText: null,
      },
      {
        id: nextIdRef.current++,
        kind: 'auto',
        npcVoice: 'npc_man',
        dir: -1,
        x: 1120,
        y: VEHICLE_Y,
        speed: 62,
        baseSpeed: 62,
        wheelAngle: 0,
        shirtColor: '#16A34A',
        bodyColor: '#FACC15',
        bumpRole: 'none',
        passedBump: false,
        bubbleText: null,
      },
    ];
    actorsRef.current = initial;
    setVersion((v) => v + 1);
  }, []);

  // Flatten window refs indexing cleanly for houses
  const windowLitFlags = useRef<boolean[]>(
    NEIGHBORHOOD_HOUSES.flatMap((h) => h.windows.map((w) => w.lit))
  );
  const windowWarmColors = useRef<string[]>(
    NEIGHBORHOOD_HOUSES.flatMap((h) => h.windows.map((w) => w.warmColor ?? '#FFE08A'))
  );

  // Main 60fps simulation loop: day/night, weather lighting, parallax, sway, outages, road traffic
  useEffect(() => {
    const startTime = performance.now();
    let lastTime = startTime;
    let spawnCooldown = 1.6;
    let rafId = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const elapsed = now - startTime;
      const tSec = elapsed / 1000;
      const p = (elapsed / CYCLE_DURATION_MS + initialCycleOffset) % 1;
      const ev = eventRef.current;
      const sMeta = SEASONS[seasonRef.current];
      const wMeta = WEATHERS[weatherRef.current];
      const loadshed = ev === 'loadshedding';
      const pujo = ev === 'pujo';
      const calmMotion = reducedMotionRef.current;

      // Smoothly transition weather parameters
      const weatherLerp = Math.min(1, dt * 0.9);
      wetRoadSmoothRef.current = lerp(wetRoadSmoothRef.current, wMeta.wetRoad, Math.min(1, dt * 0.45));
      cloudDarkSmoothRef.current = lerp(cloudDarkSmoothRef.current, wMeta.cloudDark, weatherLerp);
      windSmoothRef.current = lerp(windSmoothRef.current, wMeta.wind, weatherLerp);
      warmthSmoothRef.current = lerp(warmthSmoothRef.current, sMeta.skyWarmth, weatherLerp);

      const cloudDark = cloudDarkSmoothRef.current;
      const wetRoad = wetRoadSmoothRef.current;
      const wind = windSmoothRef.current;

      // Decay lightning illumination smoothly
      if (lightningFlashRef.current > 0.005) {
        lightningFlashRef.current *= Math.pow(0.03, dt);
      } else {
        lightningFlashRef.current = 0;
      }
      const flash = lightningFlashRef.current;

      // === 1. DAY/NIGHT SKY WITH WEATHER & SEASON TINTING ===
      const sky = sampleSky(p);
      const topC = loadshed ? ([24, 34, 54] as RGB) : tintRGB(sky.top, warmthSmoothRef.current, cloudDark);
      const midC = loadshed ? ([38, 52, 76] as RGB) : tintRGB(sky.mid, warmthSmoothRef.current * 0.8, cloudDark);
      const botC = loadshed ? ([60, 72, 94] as RGB) : tintRGB(sky.bot, warmthSmoothRef.current * 0.7, cloudDark * 0.88);
      const cloudC = loadshed ? ([90, 102, 122] as RGB) : tintRGB(sky.cloud, warmthSmoothRef.current * 0.4, cloudDark * 0.8);

      if (skyTopRef.current) skyTopRef.current.setAttribute('stop-color', rgbStr(topC));
      if (skyMidRef.current) skyMidRef.current.setAttribute('stop-color', rgbStr(midC));
      if (skyBotRef.current) skyBotRef.current.setAttribute('stop-color', rgbStr(botC));

      cloudPathsRef.current.forEach((el) => {
        if (el) el.setAttribute('fill', rgbStr(cloudC));
      });

      let nightFactor = 0;
      if (p >= 0.56 && p <= 0.92) nightFactor = 1;
      else if (p > 0.46 && p < 0.56) nightFactor = (p - 0.46) / 0.1;
      else if (p > 0.92) nightFactor = 1 - (p - 0.92) / 0.08;
      if (loadshed) nightFactor = Math.max(nightFactor, 0.76);

      // Stars softly dim under overcast/storm clouds
      const starOpacity = clamp(nightFactor * (1 - cloudDark * 0.74), 0, 1);
      if (starsRef.current) starsRef.current.setAttribute('opacity', starOpacity.toFixed(2));

      // Birds retreat naturally in heavy rain/storms/snowfall
      if (birdsGroupRef.current) {
        const birdAlpha = clamp(1 - wMeta.rain * 1.15 - wMeta.snow * 0.85, 0, 0.88);
        birdsGroupRef.current.setAttribute('opacity', birdAlpha.toFixed(2));
      }

      const bLeft = boundsRef.current.left;
      const bRight = boundsRef.current.right;

      if (sunGroupRef.current) {
        if (p <= 0.5 && !loadshed) {
          const t = p / 0.5;
          const x = lerp(bLeft + 80, bRight - 80, t);
          const y = 198 - Math.sin(t * Math.PI) * 142;
          sunGroupRef.current.setAttribute('transform', `translate(${x.toFixed(1)}, ${y.toFixed(1)})`);
          sunGroupRef.current.setAttribute('opacity', clamp(1 - cloudDark * 0.78, 0.16, 1).toFixed(2));
        } else {
          sunGroupRef.current.setAttribute('opacity', '0');
        }
      }

      if (moonGroupRef.current) {
        if (p >= 0.5 || loadshed) {
          const t = p >= 0.5 ? (p - 0.5) / 0.5 : 0.45;
          const x = lerp(bLeft + 84, bRight - 84, t);
          const y = 186 - Math.sin(t * Math.PI) * 124;
          moonGroupRef.current.setAttribute('transform', `translate(${x.toFixed(1)}, ${y.toFixed(1)})`);
          moonGroupRef.current.setAttribute('opacity', clamp(1 - cloudDark * 0.55, 0.35, 1).toFixed(2));
          if (moonCutRef.current) moonCutRef.current.setAttribute('fill', rgbStr(topC));
        } else {
          moonGroupRef.current.setAttribute('opacity', '0');
        }
      }

      // === 2. ORGANIC NIGHTTIME POWER OUTAGE STATE MACHINE ===
      let ambientPowerMul = 1;
      if (loadshed) {
        outagePhaseRef.current = 'off';
        ambientPowerMul = 0;
      } else if (nightFactor > 0.52 && !pujo) {
        if (outagePhaseRef.current === 'on') {
          nextOutageInRef.current -= dt * (0.65 + wMeta.blackoutChance * 0.9);
          if (nextOutageInRef.current <= 0) {
            outagePhaseRef.current = 'pre_flicker';
            outageTimerRef.current = 1.5;
          }
        } else if (outagePhaseRef.current === 'pre_flicker') {
          outageTimerRef.current -= dt;
          const pulse = Math.sin(tSec * 29) * Math.sin(tSec * 13);
          ambientPowerMul = pulse > -0.15 ? 0.95 : 0.14;
          if (outageTimerRef.current <= 0) {
            outagePhaseRef.current = 'off';
            outageTimerRef.current = 8.5 + Math.random() * 4;
            marketAudio.playPowerTransition('off');
          }
        } else if (outagePhaseRef.current === 'off') {
          outageTimerRef.current -= dt;
          ambientPowerMul = 0;
          if (outageTimerRef.current <= 0) {
            outagePhaseRef.current = 'recovering';
            outageTimerRef.current = 1.7;
            marketAudio.playPowerTransition('on');
          }
        } else if (outagePhaseRef.current === 'recovering') {
          outageTimerRef.current -= dt;
          const prog = clamp(1 - outageTimerRef.current / 1.7, 0, 1);
          const sputter = Math.sin(tSec * 23) > -0.35 ? 1 : 0.28;
          ambientPowerMul = clamp(prog * sputter + prog * 0.35, 0, 1);
          if (outageTimerRef.current <= 0) {
            outagePhaseRef.current = 'on';
            nextOutageInRef.current = 68 + Math.random() * 42;
          }
        }
      } else {
        // Morning/day or pujo smoothly restores grid power
        if (outagePhaseRef.current === 'off') {
          marketAudio.playPowerTransition('on');
        }
        outagePhaseRef.current = 'on';
        ambientPowerMul = 1;
      }

      const isPowerOut = loadshed || outagePhaseRef.current === 'off';
      const baseDemand = pujo ? Math.max(0.75, nightFactor) : Math.max(nightFactor, cloudDark * 0.42);
      const lightsLevel = clamp(baseDemand * ambientPowerMul, 0, 1);

      // Update distant snow-capped mountain ridge color (frosty winter blue day & crisp indigo night)
      if (farSilhouetteRef.current) {
        const dayFar: RGB = [152, 184, 214];
        const nightFar: RGB = [42, 62, 102];
        const c = lerpRGBTuple(dayFar, nightFar, nightFactor * 0.85 + cloudDark * 0.22);
        const litBoost = Math.round(flash * 60);
        farSilhouetteRef.current.setAttribute(
          'fill',
          `rgb(${clamp(c[0] + litBoost, 0, 255)}, ${clamp(c[1] + litBoost, 0, 255)}, ${clamp(c[2] + litBoost + 8, 0, 255)})`
        );
      }

      // Subtle atmospheric darkness overlay on mid-layer houses (preserves details, silhouettes & warm lights!)
      if (midNightWashRef.current) {
        const baseShade = isPowerOut
          ? 0.34
          : clamp(nightFactor * 0.28 + cloudDark * 0.14 - flash * 0.28, 0, 0.36);
        midNightWashRef.current.setAttribute('opacity', baseShade.toFixed(2));
      }

      // Update warm house interior windows
      midWindowRefs.current.forEach((el, idx) => {
        if (!el) return;
        const shouldBeLit = windowLitFlags.current[idx];
        if (!shouldBeLit) {
          el.setAttribute('fill', nightFactor > 0.35 ? '#3A465C' : '#586A7D');
          return;
        }
        if (isPowerOut) {
          // A few cozy households light tiny warm oil lamps/candles even during a blackout!
          if (idx % 9 === 1) {
            const flicker = 0.72 + Math.sin(tSec * 7.5 + idx) * 0.16;
            el.setAttribute('fill', '#E8A84C');
            el.setAttribute('opacity', flicker.toFixed(2));
          } else {
            el.setAttribute('fill', '#343D4F');
            el.setAttribute('opacity', '1');
          }
          return;
        }
        el.setAttribute('opacity', '1');
        if (lightsLevel > 0.26) {
          el.setAttribute('fill', windowWarmColors.current[idx]);
        } else {
          el.setAttribute('fill', '#7A8E9E');
        }
      });

      if (distantWindowRef.current) {
        distantWindowRef.current.setAttribute('opacity', (lightsLevel * 0.92).toFixed(2));
      }

      // === 3. STREET LAMPS, LIGHT CONES, ROAD POOLS & WET REFLECTIONS ===
      const flickerStrength = wMeta.lampFlicker;
      LAMP_POSITIONS.forEach((_, idx) => {
        // Subtle per-lamp storm/power flicker
        let lampMul = 1;
        if (lightsLevel > 0.12 && flickerStrength > 0.1 && (idx === 1 || idx === 4 || idx === 6)) {
          const wave = Math.sin(tSec * (11 + idx * 3.7) + idx * 2.1);
          const spike = Math.sin(tSec * 3.2 + idx * 5.3);
          if (spike > 0.76 && wave < -0.25) {
            lampMul = 0.35 + (1 - flickerStrength) * 0.45;
          }
        }
        const lv = lightsLevel * lampMul;

        const glowEl = lampGlowRefs.current[idx];
        if (glowEl) glowEl.setAttribute('opacity', (lv * 0.88).toFixed(2));

        const coneEl = lampConeRefs.current[idx];
        if (coneEl) coneEl.setAttribute('opacity', (lv * 0.24).toFixed(2));

        const poolEl = lampPoolRefs.current[idx];
        if (poolEl) poolEl.setAttribute('opacity', (lv * 0.44).toFixed(2));

        const bulbEl = lampBulbRefs.current[idx];
        if (bulbEl) bulbEl.setAttribute('fill', lv > 0.2 ? '#FEF08A' : '#94A3B8');

        const wetEl = wetReflectRefs.current[idx];
        if (wetEl) wetEl.setAttribute('opacity', (lv * wetRoad * 0.48).toFixed(2));
      });

      // Shop windows & wet-road warm reflections under each shop
      shopWindowRefs.current.forEach((el) => {
        if (el) {
          el.setAttribute('fill', isPowerOut ? '#2A303E' : lightsLevel > 0.28 ? '#FFDC94' : '#6B4E3D');
        }
      });
      shopLanternRefs.current.forEach((el) => {
        if (el) el.setAttribute('opacity', isPowerOut ? '1' : '0');
      });
      shopWetReflectRefs.current.forEach((el) => {
        if (el) {
          const shopGlow = isPowerOut ? 0.06 : Math.max(0.14, lightsLevel * 0.45);
          el.setAttribute('opacity', (wetRoad * shopGlow).toFixed(2));
        }
      });

      // Christmas string lights sway & stay festively glowing (brighter at dusk/night!)
      const xmasGlowLevel = isPowerOut ? 0 : Math.max(0.26, lightsLevel);
      stringGlowRefs.current.forEach((el) => {
        if (el) el.setAttribute('opacity', (xmasGlowLevel * 0.48).toFixed(2));
      });
      const bulbColors = ['#EF4444', '#22C55E', '#FACC15', '#38BDF8', '#FFFFFF'];
      stringBulbRefs.current.forEach((el, i) => {
        if (el) el.setAttribute('fill', isPowerOut ? '#475569' : bulbColors[i % bulbColors.length]);
      });

      // Subtle atmospheric moonlight/blackout veil + lightning illumination overlay
      if (nightVeilRef.current) {
        if (isPowerOut) {
          nightVeilRef.current.style.opacity = '1';
          nightVeilRef.current.style.background =
            'radial-gradient(circle at 50% 42%, rgba(92,126,184,0.14) 0%, rgba(16,24,42,0.52) 100%)';
        } else if (nightFactor > 0.2) {
          nightVeilRef.current.style.opacity = String((nightFactor * 0.24).toFixed(2));
          nightVeilRef.current.style.background =
            'radial-gradient(circle at 50% 45%, rgba(56,78,128,0.06) 0%, rgba(12,18,38,0.34) 100%)';
        } else {
          nightVeilRef.current.style.opacity = '0';
        }
      }

      if (lightningOverlayRef.current) {
        lightningOverlayRef.current.style.opacity = (flash * 0.42).toFixed(3);
      }

      // === 4. SUBTLE PARALLAX & WIND-SWAYING VEGETATION ===
      const autoDrift = calmMotion ? 0 : Math.sin(tSec * 0.28) * 0.35;
      const targetParallax = calmMotion ? 0 : pointerTargetRef.current * 0.8 + autoDrift * 0.4;
      parallaxXRef.current = lerp(parallaxXRef.current, targetParallax, Math.min(1, dt * 1.8));
      const px = parallaxXRef.current;

      if (farSkylineRef.current) {
        farSkylineRef.current.setAttribute('transform', `translate(${(px * 6).toFixed(1)}, 0)`);
      }
      if (midHousesRef.current) {
        midHousesRef.current.setAttribute('transform', `translate(${(px * 12).toFixed(1)}, 0)`);
      }

      if (!calmMotion) {
        const gustSpeed = 1.4 + wind * 2.8;
        const baseBend = wind * 5.2;
        palmFrondRefs.current.forEach((el, idx) => {
          if (!el) return;
          const ang = baseBend + Math.sin(tSec * gustSpeed + idx * 1.9) * (1.8 + wind * 5.5);
          el.setAttribute('transform', `rotate(${ang.toFixed(1)} 20 4)`);
        });
        treeCrownRefs.current.forEach((el, idx) => {
          if (!el) return;
          const ang = baseBend * 0.75 + Math.sin(tSec * (gustSpeed * 0.9) + idx * 1.3) * (1.2 + wind * 4.2);
          el.setAttribute('transform', `rotate(${ang.toFixed(1)} 0 0)`);
        });
        grassTuftRefs.current.forEach((el, idx) => {
          if (!el) return;
          const skew = baseBend * 1.6 + Math.sin(tSec * (gustSpeed * 1.25) + idx * 0.9) * (2.5 + wind * 9);
          el.setAttribute('transform', `skewX(${skew.toFixed(1)})`);
        });
        if (stringGroupRef.current) {
          const sway = Math.sin(tSec * (1.1 + wind * 2.2)) * (0.4 + wind * 1.2);
          stringGroupRef.current.setAttribute('transform', `translate(0, ${sway.toFixed(1)})`);
        }
      }

      const hourDeg = p * 720;
      const minDeg = p * 720 * 12;
      if (hourHandRef.current) hourHandRef.current.setAttribute('transform', `rotate(${hourDeg.toFixed(1)} 54 108)`);
      if (minuteHandRef.current) minuteHandRef.current.setAttribute('transform', `rotate(${minDeg.toFixed(1)} 54 108)`);

      // === 5. STRICT HORIZONTAL BACK-ROAD TRAFFIC (UNCHANGED MECHANICS!) ===
      let needsRender = false;
      const list = actorsRef.current;

      // Schedule harmless cartoon bump every 60–90 seconds
      bumpElapsedRef.current += dt;
      if (bumpPhaseRef.current === 'idle' && bumpElapsedRef.current >= nextBumpAtRef.current) {
        const leftClear = !list.some((a) => a.dir === 1 && a.kind !== 'walker' && a.x < 180);
        const rightClear = !list.some((a) => a.dir === -1 && a.kind !== 'walker' && a.x > 1020);
        if (leftClear && rightClear) {
          const leftKind: RoadKind = Math.random() < 0.5 ? 'rickshaw' : 'cycle';
          const rightKind: RoadKind = Math.random() < 0.5 ? 'auto' : 'cycle';
          list.push({
            id: nextIdRef.current++,
            kind: leftKind,
            npcVoice: 'npc_man',
            dir: 1,
            x: OFF_LEFT,
            y: VEHICLE_Y,
            speed: 74,
            baseSpeed: 74,
            wheelAngle: 0,
            shirtColor: '#0284C7',
            bodyColor: '#E11D48',
            bumpRole: 'left',
            passedBump: false,
            bubbleText: null,
          });
          list.push({
            id: nextIdRef.current++,
            kind: rightKind,
            npcVoice: 'npc_elder_man',
            dir: -1,
            x: OFF_RIGHT,
            y: VEHICLE_Y,
            speed: 74,
            baseSpeed: 74,
            wheelAngle: 0,
            shirtColor: '#EA580C',
            bodyColor: '#FACC15',
            bumpRole: 'right',
            passedBump: false,
            bubbleText: null,
          });
          bumpPhaseRef.current = 'approaching';
          needsRender = true;
        }
      }

      if (bumpPhaseRef.current === 'approaching') {
        const leftV = list.find((a) => a.bumpRole === 'left');
        const rightV = list.find((a) => a.bumpRole === 'right');
        if (!leftV || !rightV) {
          bumpPhaseRef.current = 'idle';
          nextBumpAtRef.current = bumpElapsedRef.current + 65 + Math.random() * 22;
        } else if (rightV.x - leftV.x <= 78) {
          leftV.speed = 0;
          rightV.speed = 0;
          const scenario = BUMP_DIALOGUES[Math.floor(Math.random() * BUMP_DIALOGUES.length)];
          leftV.npcVoice = scenario.voices[0];
          rightV.npcVoice = scenario.voices[1];
          leftV.bubbleText = scenario.lines[0];
          rightV.bubbleText = scenario.lines[1];
          bumpPhaseRef.current = 'arguing';
          bumpTimerRef.current = 3.8;
          marketAudio.playGentleBump();
          if (playAmbientBellRef.current) {
            voiceEngine.speakNpc(scenario.voices[0], scenario.lines[0]);
            window.setTimeout(() => {
              if (bumpPhaseRef.current === 'arguing') {
                voiceEngine.speakNpc(scenario.voices[1], scenario.lines[1]);
              }
            }, 950);
          }
          needsRender = true;
        }
      } else if (bumpPhaseRef.current === 'arguing') {
        bumpTimerRef.current -= dt;
        if (bumpTimerRef.current <= 0) {
          list.forEach((a) => {
            if (a.bumpRole === 'left' || a.bumpRole === 'right') {
              a.bubbleText = null;
              a.speed = a.baseSpeed;
              a.passedBump = true;
              a.bumpRole = 'none';
            }
          });
          bumpPhaseRef.current = 'idle';
          nextBumpAtRef.current = bumpElapsedRef.current + 52 + Math.random() * 24;
          needsRender = true;
        }
      }

      for (let i = list.length - 1; i >= 0; i--) {
        const a = list[i];
        a.x += a.dir * a.speed * dt;
        if (a.kind !== 'walker' && a.speed > 0) {
          const degPerSec = a.kind === 'cycle' ? 240 : 210;
          a.wheelAngle = (a.wheelAngle + degPerSec * dt) % 360;
        }

        const groupEl = actorGroupRefs.current.get(a.id);
        if (groupEl) {
          groupEl.setAttribute(
            'transform',
            `translate(${a.x.toFixed(1)}, ${a.y}) scale(${a.dir}, 1)`
          );
        }
        if (a.kind !== 'walker') {
          const w1 = wheelRefs.current.get(`${a.id}-w1`);
          const w2 = wheelRefs.current.get(`${a.id}-w2`);
          const rot = `rotate(${a.wheelAngle.toFixed(1)} 0 0)`;
          if (w1) w1.setAttribute('transform', rot);
          if (w2) w2.setAttribute('transform', rot);
        }

        if ((a.dir === 1 && a.x > bRight) || (a.dir === -1 && a.x < bLeft)) {
          list.splice(i, 1);
          actorGroupRefs.current.delete(a.id);
          wheelRefs.current.delete(`${a.id}-w1`);
          wheelRefs.current.delete(`${a.id}-w2`);
          needsRender = true;
        }
      }

      spawnCooldown -= dt;
      if (spawnCooldown <= 0 && list.length < 6 && bumpPhaseRef.current === 'idle') {
        spawnCooldown = 2.6 + Math.random() * 2.2;
        const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
        const roll = Math.random();
        const kind: RoadKind =
          roll < 0.36 ? 'walker' : roll < 0.68 ? 'cycle' : roll < 0.85 ? 'rickshaw' : 'auto';
        const y = kind === 'walker' ? WALKER_Y : kind === 'cycle' ? CYCLE_Y : VEHICLE_Y;
        const spawnX = dir === 1 ? bLeft : bRight;

        const blocked = list.some(
          (a) => a.dir === dir && a.kind === kind && Math.abs(a.x - spawnX) < 280
        );
        if (!blocked) {
          const baseSpeed =
            kind === 'walker'
              ? 32 + Math.random() * 10
              : kind === 'cycle'
                ? 62 + Math.random() * 18
                : 54 + Math.random() * 14;
          list.push({
            id: nextIdRef.current++,
            kind,
            npcVoice:
              kind === 'walker'
                ? WALKER_VOICES[Math.floor(Math.random() * WALKER_VOICES.length)]
                : DRIVER_VOICES[Math.floor(Math.random() * DRIVER_VOICES.length)],
            dir,
            x: spawnX,
            y,
            speed: baseSpeed,
            baseSpeed,
            wheelAngle: 0,
            shirtColor: SHIRTS[Math.floor(Math.random() * SHIRTS.length)],
            bodyColor:
              kind === 'cycle'
                ? BIKE_FRAMES[Math.floor(Math.random() * BIKE_FRAMES.length)]
                : kind === 'rickshaw'
                  ? '#E11D48'
                  : '#FACC15',
            bumpRole: 'none',
            passedBump: false,
            bubbleText: null,
          });
          needsRender = true;
        }
      }

      if (needsRender) {
        setVersion((v) => v + 1);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [initialCycleOffset]);

  // Occasional soft bicycle bell when cyclists ride past
  useEffect(() => {
    if (!playAmbientBell) return;
    let cancelled = false;
    let timerId = 0;

    const scheduleNextBell = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        const hasCycle = actorsRef.current.some(
          (a) => a.kind === 'cycle' && a.x > 60 && a.x < 1140
        );
        if (hasCycle) {
          marketAudio.playBicycleBell();
        }
        scheduleNextBell(11000 + Math.random() * 9000);
      }, delayMs);
    };

    scheduleNextBell(6500);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [playAmbientBell]);

  // Render a single grouped road entity (all coords local to (0,0), bottom wheel/feet touch y=0!)
  const renderRoadActor = (a: RoadActor) => {
    const commonTransform = `translate(${a.x.toFixed(1)}, ${a.y}) scale(${a.dir}, 1)`;

    return (
      <g
        key={a.id}
        ref={(el) => {
          if (el) actorGroupRefs.current.set(a.id, el);
          else actorGroupRefs.current.delete(a.id);
        }}
        transform={commonTransform}
      >
        {a.kind === 'walker' && (
          <g>
            <ellipse cx="0" cy="0" rx="8" ry="2.2" fill="rgba(26,18,14,0.3)" />
            <line x1="-3" y1="-10" x2="-4" y2="0" stroke="#2B1F1A" strokeWidth="2.8" strokeLinecap="round" />
            <line x1="3" y1="-10" x2="4" y2="0" stroke="#2B1F1A" strokeWidth="2.8" strokeLinecap="round" />
            <rect x="-6" y="-24" width="12" height="15" rx="4" fill={a.shirtColor} stroke="#2B1F1A" strokeWidth="1.9" />
            <circle cx="0" cy="-31" r="6.5" fill="#F2C49A" stroke="#2B1F1A" strokeWidth="1.9" />
            <path d="M-6.5 -32c0-5 13-5 13 0Z" fill="#2B1F1A" />
            <circle cx="3" cy="-30.8" r="1" fill="#2B1F1A" />
          </g>
        )}

        {a.kind === 'cycle' && (
          <g>
            <ellipse cx="0" cy="0" rx="26" ry="2.8" fill="rgba(26,18,14,0.3)" />
            <g transform="translate(-16, -10)">
              <g
                ref={(el) => {
                  if (el) wheelRefs.current.set(`${a.id}-w1`, el);
                  else wheelRefs.current.delete(`${a.id}-w1`);
                }}
              >
                <circle cx="0" cy="0" r="10" fill="none" stroke="#2B1F1A" strokeWidth="2.4" />
                <line x1="-9" y1="0" x2="9" y2="0" stroke="#CBD5E1" strokeWidth="1.2" />
                <line x1="0" y1="-9" x2="0" y2="9" stroke="#CBD5E1" strokeWidth="1.2" />
                <circle cx="0" cy="0" r="2" fill="#FACC15" stroke="#2B1F1A" strokeWidth="1" />
              </g>
            </g>
            <g transform="translate(16, -10)">
              <g
                ref={(el) => {
                  if (el) wheelRefs.current.set(`${a.id}-w2`, el);
                  else wheelRefs.current.delete(`${a.id}-w2`);
                }}
              >
                <circle cx="0" cy="0" r="10" fill="none" stroke="#2B1F1A" strokeWidth="2.4" />
                <line x1="-9" y1="0" x2="9" y2="0" stroke="#CBD5E1" strokeWidth="1.2" />
                <line x1="0" y1="-9" x2="0" y2="9" stroke="#CBD5E1" strokeWidth="1.2" />
                <circle cx="0" cy="0" r="2" fill="#FACC15" stroke="#2B1F1A" strokeWidth="1" />
              </g>
            </g>
            <path
              d="M-16 -10 L-4 -22 L10 -22 L16 -10 M-4 -22 L1 -10 M10 -22 L11 -30 L17 -30"
              fill="none"
              stroke={a.bodyColor}
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M-8 -22 L-3 -33 L4 -33 L8 -24" fill={a.shirtColor} stroke="#2B1F1A" strokeWidth="1.8" strokeLinejoin="round" />
            <line x1="2" y1="-30" x2="12" y2="-28" stroke="#2B1F1A" strokeWidth="2.1" strokeLinecap="round" />
            <circle cx="1" cy="-39" r="6" fill="#F2C49A" stroke="#2B1F1A" strokeWidth="1.9" />
            <path d="M-5 -40c0-4.5 12-4.5 12 0Z" fill="#2B1F1A" />
            <circle cx="3.8" cy="-38.8" r="1" fill="#2B1F1A" />
          </g>
        )}

        {a.kind === 'rickshaw' && (
          <g>
            <ellipse cx="0" cy="0" rx="34" ry="3.2" fill="rgba(26,18,14,0.3)" />
            <g transform="translate(-20, -12)">
              <g
                ref={(el) => {
                  if (el) wheelRefs.current.set(`${a.id}-w1`, el);
                  else wheelRefs.current.delete(`${a.id}-w1`);
                }}
              >
                <circle cx="0" cy="0" r="12" fill="none" stroke="#2B1F1A" strokeWidth="2.6" />
                <line x1="-10.5" y1="0" x2="10.5" y2="0" stroke="#94A3B8" strokeWidth="1.3" />
                <line x1="0" y1="-10.5" x2="0" y2="10.5" stroke="#94A3B8" strokeWidth="1.3" />
                <circle cx="0" cy="0" r="2.2" fill="#FACC15" stroke="#2B1F1A" strokeWidth="1.1" />
              </g>
            </g>
            <g transform="translate(22, -11)">
              <g
                ref={(el) => {
                  if (el) wheelRefs.current.set(`${a.id}-w2`, el);
                  else wheelRefs.current.delete(`${a.id}-w2`);
                }}
              >
                <circle cx="0" cy="0" r="11" fill="none" stroke="#2B1F1A" strokeWidth="2.5" />
                <line x1="-9.5" y1="0" x2="9.5" y2="0" stroke="#94A3B8" strokeWidth="1.2" />
                <line x1="0" y1="-9.5" x2="0" y2="9.5" stroke="#94A3B8" strokeWidth="1.2" />
                <circle cx="0" cy="0" r="2" fill="#FACC15" stroke="#2B1F1A" strokeWidth="1.1" />
              </g>
            </g>
            <path d="M-20 -12 L0 -18 L18 -18 L22 -11" fill="none" stroke="#2B1F1A" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M-30 -18c0-15 8-22 20-22 6 0 11 4 13 10L-8 -18H-30Z" fill="#E11D48" stroke="#2B1F1A" strokeWidth="2" strokeLinejoin="round" />
            <path d="M-28 -25h22" stroke="#FACC15" strokeWidth="2.4" />
            <rect x="-26" y="-18" width="24" height="6.5" rx="2" fill="#F59E0B" stroke="#2B1F1A" strokeWidth="1.8" />
            <path d="M7 -18 L10 -31 L18 -31 L20 -18Z" fill="#0EA5E9" stroke="#2B1F1A" strokeWidth="1.8" strokeLinejoin="round" />
            <circle cx="14" cy="-37" r="5.8" fill="#E3AE88" stroke="#2B1F1A" strokeWidth="1.9" />
            <path d="M8.5 -38c0-4 11-4 11 0Z" fill="#FACC15" stroke="#2B1F1A" strokeWidth="1.3" />
          </g>
        )}

        {a.kind === 'auto' && (
          <g>
            <ellipse cx="0" cy="0" rx="31" ry="3.2" fill="rgba(26,18,14,0.3)" />
            <g transform="translate(-17, -9)">
              <g
                ref={(el) => {
                  if (el) wheelRefs.current.set(`${a.id}-w1`, el);
                  else wheelRefs.current.delete(`${a.id}-w1`);
                }}
              >
                <circle cx="0" cy="0" r="9" fill="#334155" stroke="#2B1F1A" strokeWidth="2.2" />
                <line x1="-6" y1="0" x2="6" y2="0" stroke="#FACC15" strokeWidth="1.8" />
                <circle cx="0" cy="0" r="2.2" fill="#E2E8F0" />
              </g>
            </g>
            <g transform="translate(18, -9)">
              <g
                ref={(el) => {
                  if (el) wheelRefs.current.set(`${a.id}-w2`, el);
                  else wheelRefs.current.delete(`${a.id}-w2`);
                }}
              >
                <circle cx="0" cy="0" r="9" fill="#334155" stroke="#2B1F1A" strokeWidth="2.2" />
                <line x1="-6" y1="0" x2="6" y2="0" stroke="#FACC15" strokeWidth="1.8" />
                <circle cx="0" cy="0" r="2.2" fill="#E2E8F0" />
              </g>
            </g>
            <path d="M-26 -10 L-26 -29 L18 -29 L26 -19 L26 -10 Z" fill="#16A34A" stroke="#2B1F1A" strokeWidth="2.1" strokeLinejoin="round" />
            <rect x="-28" y="-33" width="48" height="6" rx="3" fill="#FACC15" stroke="#2B1F1A" strokeWidth="2" />
            <rect x="-21" y="-26" width="16" height="10" rx="2" fill="#FEF3C7" stroke="#2B1F1A" strokeWidth="1.5" />
            <rect x="0" y="-26" width="14" height="10" rx="2" fill="#BAE6FD" stroke="#2B1F1A" strokeWidth="1.5" />
            <circle cx="6" cy="-21" r="4" fill="#E3AE88" stroke="#2B1F1A" strokeWidth="1.2" />
            <circle cx="25" cy="-14" r="2.8" fill="#FEF08A" stroke="#2B1F1A" strokeWidth="1.2" />
          </g>
        )}

        {/* Harmless cartoon bump speech bubble (unflipped & staggered with crisp mobile readability) */}
        {a.bubbleText && (
          <g transform={`translate(-28, ${a.dir === 1 ? -82 : -52}) scale(${a.dir}, 1)`}>
            <rect
              x="-74"
              y="-21"
              width="148"
              height="27"
              rx="9"
              fill="#FFFDF5"
              stroke="#2B1F1A"
              strokeWidth="2.2"
            />
            <path
              d={a.dir === 1 ? 'M23 6 L28 12 L33 6 Z' : 'M-33 6 L-28 12 L-23 6 Z'}
              fill="#FFFDF5"
              stroke="#2B1F1A"
              strokeWidth="2"
            />
            <text
              x="0"
              y="-3.5"
              textAnchor="middle"
              fill="#2B1F1A"
              fontSize="11.5"
              fontWeight="700"
              fontFamily="'Hind Siliguri', sans-serif"
            >
              {a.bubbleText}
            </text>
          </g>
        )}
      </g>
    );
  };

  let runningWinIdx = 0;

  return (
    <div ref={containerRef} className="pointer-events-none absolute inset-0 overflow-hidden select-none" aria-hidden="true">
      <svg
        ref={svgRef}
        viewBox="0 0 1200 680"
        preserveAspectRatio="xMidYMid meet"
        className="h-full w-full"
      >
        <defs>
          <linearGradient id="notunganj-sky" x1="0" y1="0" x2="0" y2="1">
            <stop ref={skyTopRef} offset="0%" stopColor="#4698E0" />
            <stop ref={skyMidRef} offset="56%" stopColor="#98D4F5" />
            <stop ref={skyBotRef} offset="100%" stopColor="#FFF1CA" />
          </linearGradient>
          <radialGradient id="sun-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFE875" stopOpacity="0.95" />
            <stop offset="55%" stopColor="#FFD24C" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#FFD24C" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="moon-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFF8D6" stopOpacity="0.92" />
            <stop offset="55%" stopColor="#CBD5E1" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#CBD5E1" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="lamp-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFE98A" stopOpacity="0.9" />
            <stop offset="48%" stopColor="#F59E0B" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="lamp-cone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFE88A" stopOpacity="0.72" />
            <stop offset="68%" stopColor="#F59E0B" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="lamp-pool" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFE580" stopOpacity="0.82" />
            <stop offset="55%" stopColor="#F59E0B" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="wet-streak" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFE580" stopOpacity="0.78" />
            <stop offset="55%" stopColor="#F59E0B" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="xmas-star-halo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFF5B0" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#FACC15" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#FACC15" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="xmas-aurora" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#22C55E" stopOpacity="0" />
            <stop offset="30%" stopColor="#34D399" stopOpacity="0.24" />
            <stop offset="60%" stopColor="#38BDF8" stopOpacity="0.26" />
            <stop offset="85%" stopColor="#FDE047" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="plaza-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#D7E6F5" />
            <stop offset="32%" stopColor="#ABC3DC" />
            <stop offset="100%" stopColor="#6D88AA" />
          </linearGradient>
          <linearGradient id="snow-cap-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#D6E6F7" />
          </linearGradient>
        </defs>

        {/* LAYER 1: SKY */}
        <rect x="-1200" y="0" width="3600" height="680" fill="url(#notunganj-sky)" />

        {/* LAYER 2: STARS, SUN & MOON */}
        <g id="layer-celestial">
          <g ref={starsRef} opacity="0">
            {/* Subtle magical winter aurora ribbon */}
            <path
              className="anim-aurora"
              d="M-300 105 Q 120 35 480 95 T 1280 70 T 1700 92 L 1700 155 Q 1260 120 820 148 T -300 160 Z"
              fill="url(#xmas-aurora)"
            />
            {STARS.map((s, idx) => (
              <circle
                key={idx}
                cx={s.x}
                cy={s.y}
                r={s.r}
                fill="#FFF8DC"
                className="anim-twinkle"
                style={{ animationDelay: s.d }}
              />
            ))}
            {/* Prominent sparkling 4-point Christmas sky stars */}
            <SkyStarSVG x={175} y={48} r={9} delay="0s" />
            <SkyStarSVG x={420} y={36} r={7.5} delay="0.6s" />
            <SkyStarSVG x={655} y={44} r={10.5} delay="1.2s" />
            <SkyStarSVG x={885} y={38} r={8.5} delay="0.3s" />
            <SkyStarSVG x={1075} y={56} r={9} delay="1.5s" />
          </g>

          <g ref={sunGroupRef} transform="translate(220, 110)" opacity="1">
            <circle cx="0" cy="0" r="82" fill="url(#sun-glow)" />
            <circle cx="0" cy="0" r="32" fill="#FFE875" stroke="#FFF9D6" strokeWidth="2.5" />
          </g>

          <g ref={moonGroupRef} transform="translate(-80, 160)" opacity="0">
            <circle cx="0" cy="0" r="78" fill="url(#moon-glow)" />
            <circle cx="0" cy="0" r="24" fill="#FFF8D6" />
            <circle ref={moonCutRef} cx="10" cy="-6" r="20" fill="#182242" />
          </g>
        </g>

        {/* LAYER 3: CLOUDS AND BIRDS */}
        <g id="layer-clouds-birds">
          <g className="anim-cloud-1" opacity="0.9">
            <path
              ref={(el) => {
                cloudPathsRef.current[0] = el;
              }}
              d="M20 112c0-14 14-24 30-22 8-14 28-16 40-6 14-4 32 4 36 18 14 2 22 12 20 22H10c-8-4-6-12 10-12Z"
              fill="#FFFDF7"
            />
          </g>
          <g className="anim-cloud-2" opacity="0.86">
            <path
              ref={(el) => {
                cloudPathsRef.current[1] = el;
              }}
              d="M40 162c0-10 10-18 22-17 6-11 22-12 31-4 10-3 24 3 26 14 10 1 16 9 14 16H32c-6-2-4-9 8-9Z"
              fill="#FFFFFF"
            />
          </g>
          <g className="anim-cloud-3" opacity="0.82">
            <path
              ref={(el) => {
                cloudPathsRef.current[2] = el;
              }}
              d="M15 74c0-12 11-20 25-18 8-12 24-13 34-4 11-3 24 4 27 14 12 2 18 10 16 18H8c-7-3-5-10 7-10Z"
              fill="#FFF8EA"
            />
          </g>

          <g ref={birdsGroupRef} opacity="0.85">
            <g className="anim-bird-1">
              <g transform="translate(0, 118)">
                <path className="anim-wing" d="M0 0c5-6 10-6 14 0 4-6 9-6 14 0" fill="none" stroke="#2B1F1A" strokeWidth="2.4" strokeLinecap="round" />
              </g>
              <g transform="translate(34, 134) scale(0.8)">
                <path className="anim-wing" d="M0 0c5-6 10-6 14 0 4-6 9-6 14 0" fill="none" stroke="#2B1F1A" strokeWidth="2.4" strokeLinecap="round" />
              </g>
            </g>
            <g className="anim-bird-2" opacity="0.85">
              <g transform="translate(0, 166) scale(0.75)">
                <path className="anim-wing" d="M0 0c5-6 10-6 14 0 4-6 9-6 14 0" fill="none" stroke="#2B1F1A" strokeWidth="2.5" strokeLinecap="round" />
              </g>
            </g>
            <g className="anim-bird-rl" opacity="0.88">
              <g transform="translate(0, 96) scale(0.7)">
                <path className="anim-wing" d="M0 0c5-6 10-6 14 0 4-6 9-6 14 0" fill="none" stroke="#2B1F1A" strokeWidth="2.5" strokeLinecap="round" />
              </g>
            </g>
          </g>
        </g>

        {/* LAYER 3B: ANIMATED SANTA CLAUS ON HORSE-DRAWN CHRISTMAS SLEIGH (behind village & UI!) */}
        <g id="layer-santa-sleigh">
          <SantaHorseSleighSVG />
        </g>

        {/* LAYER 4A: FAR PARALLAX SNOW-CAPPED WINTER MOUNTAIN RIDGE & DISTANT VILLAGE */}
        <g id="layer-far-skyline" ref={farSkylineRef}>
          <path
            ref={farSilhouetteRef}
            d="M-1200 220 V158 L-1040 120 L-880 154 L-700 108 L-520 152 L-340 112 L-160 150 L40 104 L210 148 L390 98 L580 142 L770 102 L960 146 L1150 108 L1340 150 L1540 116 L1760 158 L1960 126 L2200 162 L2400 140 V240 Z"
            fill="#98B8D6"
            stroke="#EAF4FF"
            strokeWidth="1.5"
            strokeOpacity="0.55"
          />
          {/* Crisp white snow caps along the mountain peaks */}
          <g fill="#F0F7FF" opacity="0.72">
            <path d="M-745 119 L-700 108 L-654 119 Q-680 127 -700 122 Q-720 127 -745 119 Z" />
            <path d="M-388 123 L-340 112 L-294 123 Q-320 130 -340 125 Q-360 130 -388 123 Z" />
            <path d="M-14 116 L40 104 L92 117 Q65 124 40 119 Q12 124 -14 116 Z" />
            <path d="M336 111 L390 98 L442 111 Q415 118 390 113 Q365 118 336 111 Z" />
            <path d="M718 114 L770 102 L824 114 Q795 122 770 116 Q744 122 718 114 Z" />
            <path d="M1098 119 L1150 108 L1202 119 Q1176 126 1150 121 Q1124 126 1098 119 Z" />
            <path d="M1492 127 L1540 116 L1588 127 Q1564 134 1540 129 Q1516 134 1492 127 Z" />
          </g>
          <g ref={distantWindowRef} fill="#FFE28A" opacity="0">
            <rect x="-240" y="156" width="7" height="9" rx="1" />
            <rect x="-220" y="156" width="7" height="9" rx="1" />
            <rect x="92" y="152" width="7" height="9" rx="1" />
            <rect x="112" y="152" width="7" height="9" rx="1" />
            <rect x="206" y="148" width="8" height="9" rx="1" />
            <rect x="230" y="148" width="8" height="9" rx="1" />
            <rect x="742" y="152" width="7" height="9" rx="1" />
            <rect x="766" y="152" width="7" height="9" rx="1" />
            <rect x="896" y="150" width="8" height="9" rx="1" />
            <rect x="920" y="150" width="8" height="9" rx="1" />
            <rect x="1290" y="154" width="7" height="9" rx="1" />
            <rect x="1312" y="154" width="7" height="9" rx="1" />
          </g>
        </g>

        {/* LAYER 4B: DETAILED MID-LAYER NEIGHBORHOOD HOUSES (parallax + roofs, windows, balconies, water tanks, warm lights!) */}
        <g id="layer-mid-houses" ref={midHousesRef}>
          {/* Tall decorated snowy Christmas pine trees framing the village */}
          <ChristmasTreeSVG x={38} y={136} scale={1.15} delay="0s" />
          <ChristmasTreeSVG x={1162} y={134} scale={1.18} delay="0.8s" />
          <g ref={(el) => { palmFrondRefs.current[0] = el; }} opacity="0" />
          <g ref={(el) => { palmFrondRefs.current[1] = el; }} opacity="0" />

          {/* Distinct Bengali small-town houses rising clearly above the shops */}
          {NEIGHBORHOOD_HOUSES.map((h, hi) => {
            const topY = 204 - h.h;
            return (
              <g key={hi} transform={`translate(${h.x}, ${topY})`}>
                {/* Rooftop water tank */}
                {h.tank && (
                  <g transform={`translate(${h.w - 30}, -15)`}>
                    <rect x="0" y="2" width="18" height="14" rx="2" fill="#475569" stroke="#2B1F1A" strokeWidth="1.4" />
                    <rect x="-1" y="0" width="20" height="4" rx="1.5" fill="#64748B" stroke="#2B1F1A" strokeWidth="1.2" />
                  </g>
                )}

                {/* Main wall */}
                <rect
                  x="0"
                  y="0"
                  width={h.w}
                  height={h.h + 18}
                  fill={h.wall}
                  stroke="#2B1F1A"
                  strokeWidth="2"
                />
                {/* Soft sunlit/moonlit side highlight */}
                <rect x="2" y="2" width="7" height={h.h + 14} fill="#FFFFFF" opacity="0.14" />

                {/* Distinct architectural roof with plush white snow cap */}
                {h.roofType === 'flat' && (
                  <g>
                    <rect x="-4" y="-8" width={h.w + 8} height="10" rx="2" fill={h.roof} stroke="#2B1F1A" strokeWidth="1.8" />
                    <path
                      d={`M-6 -6 Q${h.w * 0.25} -15 ${h.w * 0.5} -10 Q${h.w * 0.78} -15 ${h.w + 6} -6 L${h.w + 5} -1 Q${h.w * 0.7} 2 ${h.w * 0.45} -2 Q${h.w * 0.2} 2 -5 -1 Z`}
                      fill="url(#snow-cap-grad)"
                      stroke="#94B6D8"
                      strokeWidth="0.9"
                    />
                    <rect x="0" y="2" width={h.w} height="5" fill={h.trim} opacity="0.7" />
                  </g>
                )}
                {h.roofType === 'gable' && (
                  <g>
                    <polygon
                      points={`-8,2 ${h.w / 2},-24 ${h.w + 8},2`}
                      fill={h.roof}
                      stroke="#2B1F1A"
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />
                    <path
                      d={`M-10 3 L${h.w / 2} -27 L${h.w + 10} 3 L${h.w + 3} 5 L${h.w / 2} -18 L-3 5 Z`}
                      fill="url(#snow-cap-grad)"
                      stroke="#94B6D8"
                      strokeWidth="0.9"
                      strokeLinejoin="round"
                    />
                  </g>
                )}
                {h.roofType === 'hip' && (
                  <g>
                    <polygon
                      points={`-6,2 14,-16 ${h.w - 14},-16 ${h.w + 6},2`}
                      fill={h.roof}
                      stroke="#2B1F1A"
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />
                    <path
                      d={`M-8 3 L12 -18 L${h.w - 12} -18 L${h.w + 8} 3 L${h.w + 1} 4 L${h.w - 14} -11 L14 -11 L-1 4 Z`}
                      fill="url(#snow-cap-grad)"
                      stroke="#94B6D8"
                      strokeWidth="0.9"
                      strokeLinejoin="round"
                    />
                  </g>
                )}

                {/* Floor divider band */}
                <rect x="-2" y="54" width={h.w + 4} height="5" fill={h.trim} stroke="#2B1F1A" strokeWidth="1.2" />

                {/* Iron-railed balcony on selected homes */}
                {h.balcony && (
                  <g transform={`translate(10, 42)`}>
                    <rect x="0" y="10" width={h.w - 20} height="5" fill={h.trim} stroke="#2B1F1A" strokeWidth="1.4" />
                    <line x1="2" y1="2" x2={h.w - 22} y2="2" stroke="#2B1F1A" strokeWidth="1.6" />
                    {Array.from({ length: Math.floor((h.w - 24) / 10) }, (_, bi) => (
                      <line
                        key={bi}
                        x1={4 + bi * 10}
                        y1="2"
                        x2={4 + bi * 10}
                        y2="10"
                        stroke="#2B1F1A"
                        strokeWidth="1.1"
                      />
                    ))}
                  </g>
                )}

                {/* Windows (warm glowing interior panes at dusk/night, dark during outages!) */}
                {h.windows.map((w, wi) => {
                  const idx = runningWinIdx++;
                  return (
                    <g key={wi} transform={`translate(${w.rx}, ${w.ry})`}>
                      {w.arched ? (
                        <path
                          d={`M-2 ${w.rh + 2} V${w.rw / 2} A${w.rw / 2 + 2} ${w.rw / 2 + 2} 0 0 1 ${w.rw + 2} ${w.rw / 2} V${w.rh + 2} Z`}
                          fill={h.trim}
                          stroke="#2B1F1A"
                          strokeWidth="1.3"
                        />
                      ) : (
                        <rect
                          x="-2"
                          y="-2"
                          width={w.rw + 4}
                          height={w.rh + 4}
                          rx="2"
                          fill={h.trim}
                          stroke="#2B1F1A"
                          strokeWidth="1.3"
                        />
                      )}
                      <rect
                        ref={(el) => {
                          midWindowRefs.current[idx] = el;
                        }}
                        x="0"
                        y="0"
                        width={w.rw}
                        height={w.rh}
                        rx={w.arched ? w.rw / 3 : 1.5}
                        fill={w.lit ? w.warmColor ?? '#FFE08A' : '#586A7D'}
                      />
                      {/* Window mullions */}
                      <line x1={w.rw / 2} y1="0" x2={w.rw / 2} y2={w.rh} stroke="#2B1F1A" strokeWidth="1.2" opacity="0.7" />
                      <line x1="0" y1={w.rh / 2} x2={w.rw} y2={w.rh / 2} stroke="#2B1F1A" strokeWidth="1.2" opacity="0.7" />
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Subtle night atmospheric shading over mid-houses (keeps details crystal clear!) */}
          <rect
            ref={midNightWashRef}
            x="-1200"
            y="0"
            width="3600"
            height="245"
            fill="#141F38"
            opacity="0"
          />

          {/* Side neighborhood snowy Christmas trees */}
          {[-235, -35, 1188, 1380].map((tx, ti) => (
            <ChristmasTreeSVG key={tx} x={tx} y={144} scale={ti % 2 === 0 ? 1.02 : 0.94} delay={`${ti * 0.45}s`} />
          ))}

          {/* Clock Tower (ঘড়িঘর) dressed with snow caps, Christmas wreath & festive lights */}
          <g transform="translate(546, 12)">
            <path d="M54 0 60 24h-12Z" fill="#7D3B2A" stroke="#2B1F1A" strokeWidth="2.4" strokeLinejoin="round" />
            {/* Glowing star atop the clock tower spire */}
            <SkyStarSVG x={54} y={0} r={8.5} delay="0.4s" />
            <path d="M22 52c0-18 14-31 32-31s32 13 32 31Z" fill="#B91C1C" stroke="#2B1F1A" strokeWidth="2.5" />
            {/* Snow blanket across tower dome */}
            <path d="M22 46 Q36 22 54 22 Q72 22 86 46 Q74 39 54 45 Q34 39 22 46 Z" fill="url(#snow-cap-grad)" opacity="0.94" />
            <rect x="16" y="52" width="76" height="8" rx="3" fill="#F2E0C4" stroke="#2B1F1A" strokeWidth="2.2" />
            <rect x="14" y="49" width="80" height="5" rx="2.5" fill="#FFFFFF" opacity="0.92" />
            <rect x="22" y="60" width="64" height="108" fill="#E8C9A2" stroke="#2B1F1A" strokeWidth="2.5" />
            <rect x="30" y="68" width="48" height="92" fill="#F5DFBE" />
            <rect x="18" y="128" width="72" height="7" rx="2" fill="#B8563A" stroke="#2B1F1A" strokeWidth="2" />
            {/* Festive green garland & lights across tower ledge */}
            <path d="M18 130 Q54 140 90 130" fill="none" stroke="#166534" strokeWidth="4" />
            <circle cx="28" cy="133" r="2.2" fill="#EF4444" className="anim-xmas-twinkle" />
            <circle cx="42" cy="135" r="2.2" fill="#FACC15" className="anim-xmas-twinkle" style={{ animationDelay: '0.5s' }} />
            <circle cx="54" cy="136" r="2.2" fill="#38BDF8" className="anim-xmas-twinkle" style={{ animationDelay: '0.9s' }} />
            <circle cx="66" cy="135" r="2.2" fill="#EF4444" className="anim-xmas-twinkle" style={{ animationDelay: '1.3s' }} />
            <circle cx="80" cy="133" r="2.2" fill="#22C55E" className="anim-xmas-twinkle" style={{ animationDelay: '0.2s' }} />
            {/* Christmas wreath centered beneath clock face */}
            <ChristmasWreathSVG x={54} y={66} scale={0.78} />
            <g transform="translate(0, -8)">
              <circle cx="54" cy="108" r="20" fill="#FFFBF0" stroke="#2B1F1A" strokeWidth="2.6" />
              <circle cx="54" cy="108" r="16.5" fill="none" stroke="#B87A0B" strokeWidth="1.3" />
              {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((d) => (
                <line
                  key={d}
                  x1={54 + Math.cos((d * Math.PI) / 180) * 13}
                  y1={108 + Math.sin((d * Math.PI) / 180) * 13}
                  x2={54 + Math.cos((d * Math.PI) / 180) * 16}
                  y2={108 + Math.sin((d * Math.PI) / 180) * 16}
                  stroke="#2B1F1A"
                  strokeWidth={d % 90 === 0 ? 2 : 1.1}
                />
              ))}
              <g ref={hourHandRef}>
                <line x1="54" y1="108" x2="54" y2="97" stroke="#2B1F1A" strokeWidth="2.6" strokeLinecap="round" />
              </g>
              <g ref={minuteHandRef}>
                <line x1="54" y1="108" x2="54" y2="93" stroke="#B91C1C" strokeWidth="1.8" strokeLinecap="round" />
              </g>
              <circle cx="54" cy="108" r="2.4" fill="#2B1F1A" />
            </g>
          </g>
        </g>

        {/* LAYER 5: FIVE COLOURFUL SHOPS, STRING LIGHTS, PUJO DECOR & LAMPS (behind the road!) */}
        <g id="layer-shops">
          {ITEM_ORDER.map((itemId, idx) => {
            const item = ITEMS[itemId];
            const x = SHOP_POSITIONS[idx];
            const demandRevealed = Array.isArray(activeItems) && activeItems.length > 0;
            const isShopActive = demandRevealed && activeItems!.includes(itemId);
            const isShopInactive = demandRevealed && !activeItems!.includes(itemId);
            const isBlocked = isRoadblock && blockedItem === itemId;
            const isHighlighted = highlightItem === itemId;
            const wallColors = ['#FDE9CE', '#FCE6D2', '#E5F0FA', '#EEF5E4', '#F6E6D0'];
            const wall = wallColors[idx];

            return (
              <g
                key={itemId}
                transform={`translate(${x}, 148) scale(1, 0.87)`}
                opacity={isShopInactive ? 0.68 : 1}
              >
                {(isHighlighted || isShopActive) && (
                  <rect
                    x="-8"
                    y="-6"
                    width="208"
                    height="182"
                    rx="12"
                    fill={isShopActive ? 'rgba(34, 197, 94, 0.22)' : 'rgba(250, 204, 21, 0.28)'}
                    stroke={isShopActive ? '#4ADE80' : '#FACC15'}
                    strokeWidth={isShopActive ? '5' : '4'}
                  />
                )}

                <rect x="6" y="0" width="180" height="16" rx="3" fill="#C97856" stroke="#2B1F1A" strokeWidth="2.5" />
                {/* Plush snowy drift along every shop roof */}
                <path
                  d="M2 2 Q32 -8 64 -1 Q96 -9 128 -1 Q160 -8 190 2 L188 10 Q158 14 130 8 Q96 15 62 8 Q32 14 4 10 Z"
                  fill="url(#snow-cap-grad)"
                  stroke="#94B6D8"
                  strokeWidth="1.1"
                />
                <rect x="0" y="14" width="192" height="156" fill={wall} stroke="#2B1F1A" strokeWidth="2.6" />
                {/* Small festive Christmas wreaths flanking each shop signboard */}
                <ChristmasWreathSVG x={9} y={38} scale={0.72} />
                <ChristmasWreathSVG x={183} y={38} scale={0.72} />

                <rect x="18" y="22" width="156" height="32" rx="6" fill={item.signBg} stroke="#2B1F1A" strokeWidth="2.4" />
                <rect x="22" y="26" width="148" height="24" rx="4" fill="none" stroke="#FCD34D" strokeWidth="1.2" opacity="0.7" />
                <text
                  x="96"
                  y="45"
                  textAnchor="middle"
                  fill="#FFF8E6"
                  fontSize="19"
                  fontWeight="700"
                  fontFamily="'Baloo Da 2', 'Hind Siliguri', sans-serif"
                >
                  {item.name}
                </text>

                <rect
                  ref={(el) => {
                    shopWindowRefs.current[idx] = el;
                  }}
                  x="18"
                  y="84"
                  width="156"
                  height="62"
                  rx="4"
                  fill="#6B4E3D"
                  stroke="#2B1F1A"
                  strokeWidth="2.4"
                />
                {itemId === 'mishti' && (
                  <g>
                    <rect x="28" y="118" width="40" height="14" rx="3" fill="#FFF7EE" stroke="#2B1F1A" strokeWidth="1.8" />
                    <circle cx="38" cy="116" r="6" fill="#FFFFFF" stroke="#2B1F1A" strokeWidth="1.5" />
                    <circle cx="50" cy="116" r="6" fill="#FCD685" stroke="#2B1F1A" strokeWidth="1.5" />
                    <circle cx="62" cy="116" r="6" fill="#FFFFFF" stroke="#2B1F1A" strokeWidth="1.5" />
                    <rect x="82" y="118" width="42" height="14" rx="3" fill="#F7C6AD" stroke="#2B1F1A" strokeWidth="1.8" />
                    <circle cx="94" cy="116" r="5.5" fill="#FDE047" stroke="#2B1F1A" strokeWidth="1.5" />
                    <circle cx="107" cy="116" r="5.5" fill="#FFFFFF" stroke="#2B1F1A" strokeWidth="1.5" />
                  </g>
                )}
                {itemId === 'phul' && (
                  <g>
                    {[42, 74, 106, 138].map((gx, gi) => (
                      <g key={gx}>
                        <line x1={gx} y1="86" x2={gx} y2="128" stroke="#2B1F1A" strokeWidth="1" />
                        {[94, 106, 118].map((gy) => (
                          <circle
                            key={gy}
                            cx={gx}
                            cy={gy}
                            r="6.2"
                            fill={(gi + gy) % 2 === 0 ? '#F59E0B' : '#FB923C'}
                            stroke="#2B1F1A"
                            strokeWidth="1.4"
                          />
                        ))}
                      </g>
                    ))}
                  </g>
                )}
                {itemId === 'khelna' && (
                  <g>
                    <path d="M52 94l16 14-16 16-16-16Z" fill="#EF4444" stroke="#2B1F1A" strokeWidth="1.8" />
                    <path d="M52 94l16 14H52Z" fill="#FACC15" stroke="#2B1F1A" strokeWidth="1.5" />
                    <rect x="96" y="102" width="24" height="28" rx="4" fill="#3B82F6" stroke="#2B1F1A" strokeWidth="1.8" />
                    <circle cx="108" cy="114" r="6" fill="#FDE047" stroke="#2B1F1A" strokeWidth="1.5" />
                    <circle cx="144" cy="108" r="10" fill="#F97316" stroke="#2B1F1A" strokeWidth="1.8" />
                  </g>
                )}
                {itemId === 'mudi' && (
                  <g>
                    <rect x="28" y="104" width="32" height="36" rx="10" fill="#E3BC88" stroke="#2B1F1A" strokeWidth="2" />
                    <rect x="66" y="110" width="32" height="30" rx="10" fill="#CFA06A" stroke="#2B1F1A" strokeWidth="2" />
                    <rect x="108" y="96" width="20" height="22" rx="4" fill="#F59E0B" stroke="#2B1F1A" strokeWidth="1.8" />
                    <rect x="134" y="96" width="20" height="22" rx="4" fill="#4D8B55" stroke="#2B1F1A" strokeWidth="1.8" />
                  </g>
                )}
                {itemId === 'cha' && (
                  <g>
                    <ellipse cx="64" cy="124" rx="16" ry="12" fill="#B8C0CC" stroke="#2B1F1A" strokeWidth="2" />
                    <path d="M48 122l-10-6M80 120c8 0 10 8 4 12" fill="none" stroke="#2B1F1A" strokeWidth="2.4" strokeLinecap="round" />
                    <path className="anim-steam" d="M62 108c-3-6 3-10 0-16" fill="none" stroke="#FFFDF7" strokeWidth="2.5" strokeLinecap="round" />
                    <path className="anim-steam" style={{ animationDelay: '0.8s' }} d="M70 108c-3-5 3-9 0-14" fill="none" stroke="#FFFDF7" strokeWidth="2" strokeLinecap="round" />
                    {[104, 122, 140].map((cx) => (
                      <path key={cx} d={`M${cx - 5} 124h10l-2 12h-6Z`} fill="#C97343" stroke="#2B1F1A" strokeWidth="1.6" />
                    ))}
                  </g>
                )}

                <rect x="10" y="138" width="172" height="14" rx="3" fill="#8C5835" stroke="#2B1F1A" strokeWidth="2.3" />
                <rect x="0" y="152" width="192" height="18" fill="#B3896A" stroke="#2B1F1A" strokeWidth="2.4" />

                <g>
                  <path d="M-4 58h200l-8 26H4Z" fill={item.awningMain} stroke="#2B1F1A" strokeWidth="2.4" strokeLinejoin="round" />
                  {[0, 1, 2, 3, 4].map((s) => (
                    <path key={s} d={`M${14 + s * 38} 58h19l-2 26h-19Z`} fill={item.awningStripe} opacity="0.92" />
                  ))}
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((s) => (
                    <circle
                      key={s}
                      cx={14 + s * 18.2}
                      cy="84"
                      r="9.2"
                      fill={s % 2 === 0 ? item.awningMain : item.awningStripe}
                      stroke="#2B1F1A"
                      strokeWidth="2"
                    />
                  ))}
                </g>

                {/* Emergency tiny oil lantern glowing softly during power outage */}
                <g
                  ref={(el) => {
                    shopLanternRefs.current[idx] = el;
                  }}
                  opacity="0"
                  className="anim-flicker"
                  transform="translate(96, 128)"
                >
                  <circle cx="0" cy="0" r="36" fill="url(#lamp-glow)" />
                  <circle cx="0" cy="0" r="4.5" fill="#FFE066" />
                </g>

                {itemId === 'cha' && (
                  <g transform="translate(22, 146)">
                    <rect x="0" y="6" width="144" height="9" rx="2" fill="#8B5A2B" stroke="#2B1F1A" strokeWidth="2.2" />
                    <rect x="12" y="15" width="9" height="14" fill="#5D3A1A" stroke="#2B1F1A" strokeWidth="2" />
                    <rect x="123" y="15" width="9" height="14" fill="#5D3A1A" stroke="#2B1F1A" strokeWidth="2" />
                    <rect x="8" y="0" width="128" height="5" rx="2" fill="#A06A38" stroke="#2B1F1A" strokeWidth="1.8" />
                  </g>
                )}

                {isBlocked && (
                  <g transform="translate(12, 118)">
                    <rect x="12" y="34" width="10" height="36" fill="#2B1F1A" />
                    <rect x="146" y="34" width="10" height="36" fill="#2B1F1A" />
                    <rect x="0" y="16" width="168" height="24" rx="4" fill="#FACC15" stroke="#2B1F1A" strokeWidth="2.8" />
                    {[10, 38, 66, 94, 122, 148].map((rx) => (
                      <path key={rx} d={`M${rx} 40l14-24h10l-14 24Z`} fill="#DC2626" />
                    ))}
                    <rect x="44" y="-8" width="80" height="22" rx="5" fill="#DC2626" stroke="#2B1F1A" strokeWidth="2.2" />
                    <text
                      x="84"
                      y="7"
                      textAnchor="middle"
                      fill="#FFF7EA"
                      fontSize="12.5"
                      fontWeight="700"
                      fontFamily="'Hind Siliguri', sans-serif"
                    >
                      রাস্তা বন্ধ
                    </text>
                  </g>
                )}

                {/* Active demand / No Sales sign revealed ONLY after selection lock */}
                {isShopActive && (
                  <g transform="translate(44, -22)">
                    <rect x="0" y="0" width="104" height="24" rx="8" fill="#16A34A" stroke="#2B1F1A" strokeWidth="2.4" />
                    <text
                      x="52"
                      y="16.5"
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="13.5"
                      fontWeight="700"
                      fontFamily="'Hind Siliguri', sans-serif"
                    >
                      ★ চালু ব্যবসা
                    </text>
                  </g>
                )}
                {isShopInactive && !isBlocked && (
                  <g transform="translate(44, -22)">
                    <rect x="0" y="0" width="104" height="24" rx="8" fill="#991B1B" stroke="#2B1F1A" strokeWidth="2.2" />
                    <text
                      x="52"
                      y="16.5"
                      textAnchor="middle"
                      fill="#FEE2E2"
                      fontSize="13"
                      fontWeight="700"
                      fontFamily="'Hind Siliguri', sans-serif"
                    >
                      বিক্রি নেই
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Lush Evergreen Christmas Garland + Vibrant Glowing Bulbs draped across shops */}
          <g ref={stringGroupRef}>
            <path d="M40 156 Q 320 202 600 158 Q 880 202 1160 156" fill="none" stroke="#14532D" strokeWidth="6.5" strokeLinecap="round" />
            <path d="M40 156 Q 320 202 600 158 Q 880 202 1160 156" fill="none" stroke="#22C55E" strokeWidth="2.2" strokeDasharray="5 7" opacity="0.65" />
            {Array.from({ length: 22 }, (_, i) => {
              const t = i / 21;
              const x = 40 + t * 1120;
              const seg = t < 0.5 ? t * 2 : (t - 0.5) * 2;
              const y = 156 + Math.sin(seg * Math.PI) * 24;
              const glowColors = ['#EF4444', '#22C55E', '#FACC15', '#38BDF8', '#FFFFFF'];
              return (
                <g key={i} transform={`translate(${x}, ${y})`}>
                  <circle
                    ref={(el) => {
                      stringGlowRefs.current[i] = el;
                    }}
                    cx="0"
                    cy="5"
                    r={isPujo ? 13 : 11}
                    fill={glowColors[i % glowColors.length]}
                    opacity="0.28"
                  />
                  <circle
                    ref={(el) => {
                      stringBulbRefs.current[i] = el;
                    }}
                    cx="0"
                    cy="5"
                    r={isPujo ? 4.6 : 4}
                    fill={glowColors[i % glowColors.length]}
                    stroke="#2B1F1A"
                    strokeWidth="1.2"
                  />
                </g>
              );
            })}
            {/* Golden swinging Christmas bells hanging between shops */}
            {[272, 490, 708, 926].map((bx, bi) => (
              <ChristmasBellSVG key={bx} x={bx} y={168} delay={`${bi * 0.6}s`} />
            ))}
          </g>

          {/* Durga Puja garlands & buntings */}
          {isPujo && (
            <g>
              <path d="M0 152 Q 300 188 600 152 Q 900 188 1200 152" fill="none" stroke="#2B1F1A" strokeWidth="2" />
              {Array.from({ length: 28 }, (_, i) => {
                const t = i / 27;
                const x = t * 1200;
                const seg = t < 0.5 ? t * 2 : (t - 0.5) * 2;
                const y = 152 + Math.sin(seg * Math.PI) * 18;
                const fill = i % 3 === 0 ? '#DC2626' : i % 3 === 1 ? '#FACC15' : '#FB923C';
                return (
                  <path key={i} d={`M${x - 10} ${y}L${x + 10} ${y}L${x} ${y + 18}Z`} fill={fill} stroke="#2B1F1A" strokeWidth="1.3" />
                );
              })}
            </g>
          )}

          {/* Snow-capped Street Lamps with festive red ribbon bows */}
          {LAMP_POSITIONS.map((lx, idx) => (
            <g key={lx} transform={`translate(${lx}, 178)`}>
              {/* Downward light cone */}
              <polygon
                ref={(el) => {
                  lampConeRefs.current[idx] = el;
                }}
                points="-9,18 9,18 58,136 -58,136"
                fill="url(#lamp-cone)"
                opacity="0"
              />
              {/* Halo around bulb */}
              <circle
                ref={(el) => {
                  lampGlowRefs.current[idx] = el;
                }}
                cx="0"
                cy="12"
                r="66"
                fill="url(#lamp-glow)"
                opacity="0"
              />
              <rect x="-3.5" y="18" width="7" height="104" fill="#334155" stroke="#2B1F1A" strokeWidth="1.8" />
              <rect x="-8.5" y="114" width="17" height="10" rx="3" fill="#475569" stroke="#2B1F1A" strokeWidth="1.8" />
              {/* Festive red bow & pine sprig wrapped on lamp post */}
              <path d="M-8 34 Q0 42 8 34" fill="none" stroke="#166534" strokeWidth="3.5" strokeLinecap="round" />
              <path d="M0 36 L-6 32 L-5 40 Z M0 36 L6 32 L5 40 Z" fill="#DC2626" stroke="#7F1D1D" strokeWidth="0.9" />
              <circle cx="0" cy="36" r="2" fill="#FACC15" />
              <path
                ref={(el) => {
                  lampBulbRefs.current[idx] = el;
                }}
                d="M-10 18h20l-4-14h-12Z"
                fill="#94A3B8"
                stroke="#2B1F1A"
                strokeWidth="2"
              />
              <path d="M-14 4h28l-14-9Z" fill="#1E293B" stroke="#2B1F1A" strokeWidth="1.8" />
              {/* White snow cap on top of lamp hood */}
              <path d="M-14 3 Q-6 -4 0 -6 Q6 -4 14 3 Q6 5 0 3 Q-6 5 -14 3 Z" fill="#FFFFFF" opacity="0.95" />
            </g>
          ))}
        </g>

        {/* LAYER 6: SNOW-COVERED HORIZONTAL WINTER ROAD (exact actor lanes preserved!) */}
        <g id="layer-mid-road">
          {/* Upper snow-dusted sidewalk curb */}
          <rect x="-1200" y="296" width="3600" height="14" fill="#DCE9F7" stroke="#2B1F1A" strokeWidth="2" />
          <rect x="-1200" y="295" width="3600" height="5" fill="#FFFFFF" opacity="0.92" />
          {/* Frosted winter slate-blue road surface */}
          <rect x="-1200" y="310" width="3600" height="56" fill="#526278" stroke="#2B1F1A" strokeWidth="2.2" />
          {/* Soft snow drifts hugging upper and lower edges of the road */}
          <path
            d="M-1200 310 H2400 V315 Q2200 319 1950 313 T1400 315 T850 312 T300 316 T-250 313 T-800 316 T-1200 313 Z"
            fill="#ECF5FF"
            opacity="0.72"
          />
          <path
            d="M-1200 366 H2400 V360 Q2180 356 1900 362 T1320 359 T760 363 T220 358 T-340 362 T-900 359 T-1200 361 Z"
            fill="#ECF5FF"
            opacity="0.72"
          />

          {/* Wet road reflections under glowing shop windows */}
          {SHOP_POSITIONS.map((sx, idx) => (
            <rect
              key={`sw-${sx}`}
              ref={(el) => {
                shopWetReflectRefs.current[idx] = el;
              }}
              x={sx + 26}
              y="310"
              width="140"
              height="48"
              rx="12"
              fill="url(#wet-streak)"
              opacity="0"
            />
          ))}

          {/* Golden street lamp pools & wet-road vertical reflections RIGHT ON the road below actors! */}
          {LAMP_POSITIONS.map((lx, idx) => (
            <g key={`lp-${lx}`}>
              <ellipse
                ref={(el) => {
                  lampPoolRefs.current[idx] = el;
                }}
                cx={lx}
                cy="330"
                rx="64"
                ry="18"
                fill="url(#lamp-pool)"
                opacity="0"
              />
              <rect
                ref={(el) => {
                  wetReflectRefs.current[idx] = el;
                }}
                x={lx - 14}
                y="311"
                width="28"
                height="53"
                rx="10"
                fill="url(#wet-streak)"
                opacity="0"
              />
            </g>
          ))}

          {/* Crisp snow-dusted dashed lane divider */}
          <line x1="-1200" y1="338" x2="2400" y2="338" stroke="#EAF4FF" strokeWidth="2.5" strokeDasharray="24 20" opacity="0.62" />

          {/* Small snow mounds & frost-tipped pine sprigs along the upper curb */}
          {GRASS_TUFTS.map((gx, gi) => (
            <g key={gx} transform={`translate(${gx}, 298)`}>
              <g
                ref={(el) => {
                  grassTuftRefs.current[gi] = el;
                }}
              >
                <ellipse cx="0" cy="1" rx="9" ry="4" fill="#FFFFFF" opacity="0.92" />
                <path
                  d="M-5 0 L-3 -7 M0 0 L0 -9 M5 0 L4 -6"
                  stroke="#166534"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle cx="0" cy="-9" r="1.4" fill="#FFFFFF" />
              </g>
            </g>
          ))}

          {/* Road Actors strictly sorted by fixed Y (walkers -> cyclists -> vehicles), strictly horizontal */}
          {actorsRef.current
            .filter((a) => a.kind === 'walker')
            .map(renderRoadActor)}
          {actorsRef.current
            .filter((a) => a.kind === 'cycle')
            .map(renderRoadActor)}
          {actorsRef.current
            .filter((a) => a.kind === 'rickshaw' || a.kind === 'auto')
            .map(renderRoadActor)}
        </g>

        {/* LAYER 7: CALM FROSTY SNOW-COVERED MARKET FORECOURT PLAZA */}
        <g id="layer-market-plaza">
          <rect x="-1200" y="366" width="3600" height="16" fill="#E3EFFB" stroke="#2B1F1A" strokeWidth="2.2" />
          <rect x="-1200" y="365" width="3600" height="5" fill="#FFFFFF" opacity="0.92" />
          <rect x="-1200" y="382" width="3600" height="298" fill="url(#plaza-grad)" />
          <line x1="-1200" y1="440" x2="2400" y2="440" stroke="#FFFFFF" strokeWidth="2" opacity="0.28" />
          {/* Gentle subtle snow bank highlights */}
          <ellipse cx="140" cy="402" rx="180" ry="18" fill="#FFFFFF" opacity="0.18" />
          <ellipse cx="620" cy="412" rx="220" ry="20" fill="#FFFFFF" opacity="0.15" />
          <ellipse cx="1060" cy="398" rx="190" ry="16" fill="#FFFFFF" opacity="0.18" />
        </g>
      </svg>

      {/* DYNAMIC 2D WEATHER CANVAS (rain, wind, snow accumulation, puddles, fog, leaves, lightning bolts) */}
      <WeatherCanvas
        season={season}
        weather={weather}
        reducedMotion={reducedMotion}
        onLightning={handleLightning}
      />

      {/* SOFT MOONLIGHT / NIGHT / BLACKOUT VEIL (keeps road, houses & characters clearly playable!) */}
      <div
        ref={nightVeilRef}
        className="pointer-events-none absolute inset-0 transition-opacity duration-700"
        style={{ opacity: 0 }}
      />

      {/* BRIEF NATURAL LIGHTNING ILLUMINATION FLASH */}
      <div
        ref={lightningOverlayRef}
        className="pointer-events-none absolute inset-0 bg-[#E0F2FE]"
        style={{ opacity: 0 }}
      />
    </div>
  );
};
