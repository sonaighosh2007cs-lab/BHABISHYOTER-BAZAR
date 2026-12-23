import React, { useEffect, useRef } from 'react';
import { SeasonId, SEASONS, WeatherId, WEATHERS } from '../utils/weather';

interface WeatherCanvasProps {
  season: SeasonId;
  weather: WeatherId;
  onLightning?: (intensity: number) => void;
  reducedMotion?: boolean;
}

interface Drop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

interface Flake {
  x: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
  drift: number;
}

interface Leaf {
  x: number;
  y: number;
  size: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  color: string;
  phase: number;
}

interface Ripple {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
}

interface FogBand {
  x: number;
  y: number;
  w: number;
  h: number;
  speed: number;
  alpha: number;
}

const LEAF_COLORS: Record<SeasonId, string[]> = {
  summer: ['#65A30D', '#4D7C0F', '#84CC16'],
  monsoon: ['#15803D', '#166534', '#22C55E'],
  winter: ['#94A3B8', '#CBD5E1', '#64748B'],
  autumn: ['#D97706', '#EA580C', '#B45309', '#DC2626', '#CA8A04'],
  spring: ['#F472B6', '#FB7185', '#4ADE80', '#FDE047'],
};

const SHOP_XS = [68, 286, 504, 722, 940];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export const WeatherCanvas: React.FC<WeatherCanvasProps> = ({
  season,
  weather,
  onLightning,
  reducedMotion = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const seasonRef = useRef(season);
  const weatherRef = useRef(weather);
  const onLightningRef = useRef(onLightning);
  const reducedRef = useRef(reducedMotion);

  useEffect(() => {
    seasonRef.current = season;
  }, [season]);
  useEffect(() => {
    weatherRef.current = weather;
  }, [weather]);
  useEffect(() => {
    onLightningRef.current = onLightning;
  }, [onLightning]);
  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cssW = 1200;
    let cssH = 680;
    let scale = 1;
    let viewX = 0;
    let viewW = 1200;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      cssW = rect.width;
      cssH = rect.height;
      // Cap DPR at 1.5 for smooth 60fps performance on high-DPI mobile devices
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      scale = cssH / 680;
      viewW = 680 * (cssW / cssH);
      viewX = 600 - viewW / 2;
    };

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (ro && canvas.parentElement) ro.observe(canvas.parentElement);
    else window.addEventListener('resize', resize);

    // Smoothly interpolated weather intensities
    const cur = {
      rain: WEATHERS[weatherRef.current].rain,
      snow: WEATHERS[weatherRef.current].snow,
      wind: WEATHERS[weatherRef.current].wind,
      fog: WEATHERS[weatherRef.current].fog,
      storm: WEATHERS[weatherRef.current].storm,
      leaves: WEATHERS[weatherRef.current].leaves,
      heatHaze: WEATHERS[weatherRef.current].heatHaze,
      wetRoad: WEATHERS[weatherRef.current].wetRoad,
      snowAccum: WEATHERS[weatherRef.current].snow > 0.3 ? 0.35 : 0,
    };

    // Lightweight fixed particle pools (reused, zero per-frame garbage!)
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 640;
    const maxDrops = isMobile ? 85 : 145;
    const maxFlakes = isMobile ? 55 : 95;
    const maxLeaves = isMobile ? 16 : 28;

    const drops: Drop[] = Array.from({ length: maxDrops }, () => ({
      x: Math.random() * 1800 - 300,
      y: Math.random() * 720,
      len: 12 + Math.random() * 14,
      speed: 520 + Math.random() * 260,
      alpha: 0.25 + Math.random() * 0.4,
    }));

    const flakes: Flake[] = Array.from({ length: maxFlakes }, () => ({
      x: Math.random() * 1800 - 300,
      y: Math.random() * 700,
      r: 1.4 + Math.random() * 2.8,
      speed: 26 + Math.random() * 34,
      phase: Math.random() * Math.PI * 2,
      drift: 10 + Math.random() * 18,
    }));

    const leaves: Leaf[] = Array.from({ length: maxLeaves }, (_, i) => ({
      x: Math.random() * 1800 - 300,
      y: 40 + Math.random() * 440,
      size: 4 + Math.random() * 4.5,
      vx: 38 + Math.random() * 55,
      vy: 14 + Math.random() * 22,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 4.5,
      color: LEAF_COLORS[seasonRef.current][i % LEAF_COLORS[seasonRef.current].length],
      phase: Math.random() * Math.PI * 2,
    }));

    const fogBands: FogBand[] = [
      { x: -200, y: 175, w: 680, h: 68, speed: 12, alpha: 0.28 },
      { x: 520, y: 192, w: 720, h: 74, speed: 9, alpha: 0.22 },
      { x: 180, y: 278, w: 760, h: 64, speed: 15, alpha: 0.24 },
      { x: -320, y: 318, w: 640, h: 62, speed: 18, alpha: 0.28 },
      { x: 760, y: 332, w: 700, h: 58, speed: 13, alpha: 0.22 },
      { x: 100, y: 408, w: 820, h: 72, speed: 10, alpha: 0.14 },
    ];

    const ripples: Ripple[] = [];
    let rippleCooldown = 0;

    // Lightning state
    let boltAlpha = 0;
    let flashAlpha = 0;
    let boltPoints: { x: number; y: number }[] = [];
    let nextLightningIn = 4.5 + Math.random() * 7;

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const toScreenX = (svgX: number) => (svgX - viewX) * scale;
    const toScreenY = (svgY: number) => svgY * scale;

    const spawnBolt = () => {
      const bx = viewX + viewW * (0.18 + Math.random() * 0.64);
      const pts: { x: number; y: number }[] = [{ x: bx, y: -10 }];
      let cx = bx;
      let cy = 0;
      for (let i = 0; i < 6; i++) {
        cx += (Math.random() - 0.5) * 48;
        cy += 24 + Math.random() * 20;
        pts.push({ x: cx, y: cy });
      }
      boltPoints = pts;
      boltAlpha = 0.95;
      flashAlpha = 0.34 + cur.storm * 0.16;
      onLightningRef.current?.(0.65 + cur.storm * 0.35);
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const meta = WEATHERS[weatherRef.current];
      const sMeta = SEASONS[seasonRef.current];

      // Smoothly transition all weather intensities
      const blend = Math.min(1, dt * 0.9);
      cur.rain = lerp(cur.rain, meta.rain, blend);
      cur.snow = lerp(cur.snow, meta.snow, blend);
      cur.wind = lerp(cur.wind, meta.wind, blend);
      cur.fog = lerp(cur.fog, meta.fog, blend);
      cur.storm = lerp(cur.storm, meta.storm, blend);
      cur.leaves = lerp(cur.leaves, meta.leaves, blend);
      cur.heatHaze = lerp(cur.heatHaze, sMeta.id === 'summer' ? Math.max(meta.heatHaze, 0.5) : meta.heatHaze, blend);
      cur.wetRoad = lerp(cur.wetRoad, meta.wetRoad, blend * 0.5);

      // Gradual snow accumulation when snowing; gentle melt when warm
      if (cur.snow > 0.2) {
        cur.snowAccum = Math.min(1, cur.snowAccum + dt * 0.045 * cur.snow);
      } else {
        cur.snowAccum = Math.max(0, cur.snowAccum - dt * 0.028);
      }

      ctx.clearRect(0, 0, cssW, cssH);

      // === 1. Subtle Seasonal Ambient Wash ===
      if (sMeta.tintOpacity > 0.005) {
        ctx.fillStyle = sMeta.tint;
        ctx.globalAlpha = sMeta.tintOpacity;
        ctx.fillRect(0, 0, cssW, cssH);
        ctx.globalAlpha = 1;
      }

      // === 2. Gradual Snow Accumulation on Rooftops, Awnings & Road Curbs ===
      if (cur.snowAccum > 0.02) {
        ctx.fillStyle = `rgba(241, 247, 255, ${(cur.snowAccum * 0.86).toFixed(2)})`;
        // Shop roofs
        SHOP_XS.forEach((sx) => {
          const rx = toScreenX(sx + 6);
          const ry = toScreenY(146);
          const rw = 180 * scale;
          const rh = (2.5 + cur.snowAccum * 5.5) * scale;
          ctx.beginPath();
          ctx.roundRect(rx, ry, rw, rh, 3 * scale);
          ctx.fill();
        });
        // Upper curb & lower curb snow drifts
        const curbH = (2 + cur.snowAccum * 5.5) * scale;
        ctx.fillStyle = `rgba(236, 245, 255, ${(cur.snowAccum * 0.72).toFixed(2)})`;
        ctx.fillRect(0, toScreenY(295), cssW, curbH);
        ctx.fillRect(0, toScreenY(365), cssW, curbH * 1.15);
      }

      // === 3. Wet Road Puddles & Rain Ripples ===
      if (cur.wetRoad > 0.15) {
        const puddles = [
          { x: 185, y: 332, rx: 38, ry: 7 },
          { x: 430, y: 350, rx: 48, ry: 8 },
          { x: 645, y: 329, rx: 42, ry: 7 },
          { x: 850, y: 352, rx: 44, ry: 7.5 },
          { x: 1055, y: 334, rx: 36, ry: 6.5 },
        ];
        ctx.fillStyle = `rgba(170, 205, 238, ${(cur.wetRoad * 0.24).toFixed(2)})`;
        puddles.forEach((p) => {
          ctx.beginPath();
          ctx.ellipse(toScreenX(p.x), toScreenY(p.y), p.rx * scale, p.ry * scale, 0, 0, Math.PI * 2);
          ctx.fill();
        });

        // Subtle ripples on wet road during rainfall
        if (cur.rain > 0.12 && !reducedRef.current) {
          rippleCooldown -= dt;
          if (rippleCooldown <= 0) {
            rippleCooldown = Math.max(0.055, 0.22 - cur.rain * 0.15);
            ripples.push({
              x: viewX + Math.random() * viewW,
              y: 316 + Math.random() * 44,
              r: 1.5,
              maxR: 9 + Math.random() * 9,
              alpha: 0.45 + cur.rain * 0.25,
            });
          }
        }
        for (let i = ripples.length - 1; i >= 0; i--) {
          const rp = ripples[i];
          rp.r += dt * 22;
          rp.alpha -= dt * 0.65;
          if (rp.alpha <= 0.02 || rp.r >= rp.maxR) {
            ripples.splice(i, 1);
            continue;
          }
          ctx.strokeStyle = `rgba(220, 238, 255, ${rp.alpha.toFixed(2)})`;
          ctx.lineWidth = Math.max(0.8, scale * 1.1);
          ctx.beginPath();
          ctx.ellipse(toScreenX(rp.x), toScreenY(rp.y), rp.r * scale, rp.r * 0.28 * scale, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // === 4. Summer Heat Haze Shimmer ===
      if (cur.heatHaze > 0.12 && !reducedRef.current) {
        ctx.save();
        for (let i = 0; i < 3; i++) {
          const hy = toScreenY(138 + i * 32 + Math.sin(elapsed * 1.4 + i) * 6);
          const grad = ctx.createLinearGradient(0, hy - 14, 0, hy + 14);
          grad.addColorStop(0, 'rgba(255,232,165,0)');
          grad.addColorStop(0.5, `rgba(255,232,165,${(cur.heatHaze * 0.08).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(255,232,165,0)');
          ctx.fillStyle = grad;
          ctx.fillRect(0, hy - 14, cssW, 28);
        }
        ctx.restore();
      }

      // === 5. Multi-layer Drifting Fog / Mist ===
      if (cur.fog > 0.05) {
        fogBands.forEach((f, idx) => {
          if (!reducedRef.current) {
            f.x += (f.speed + cur.wind * 18) * dt * (idx % 2 === 0 ? 1 : 0.72);
            if (f.x > viewX + viewW + 240) f.x = viewX - f.w - 120;
          }
          const sx = toScreenX(f.x);
          const sy = toScreenY(f.y);
          const sw = f.w * scale;
          const sh = f.h * scale;
          const g = ctx.createRadialGradient(
            sx + sw / 2,
            sy + sh / 2,
            sh * 0.15,
            sx + sw / 2,
            sy + sh / 2,
            sw * 0.55
          );
          const a = Math.min(0.46, f.alpha * cur.fog);
          g.addColorStop(0, `rgba(218, 228, 240, ${a.toFixed(3)})`);
          g.addColorStop(0.6, `rgba(206, 219, 234, ${(a * 0.55).toFixed(3)})`);
          g.addColorStop(1, 'rgba(206, 219, 234, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(sx + sw / 2, sy + sh / 2, sw / 2, sh / 2, 0, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // === 6. Wind-slanted Rain ===
      if (cur.rain > 0.04 && !reducedRef.current) {
        const activeDrops = Math.floor(maxDrops * cur.rain);
        const windDx = -cur.wind * 210 - 28;
        ctx.strokeStyle = cur.storm > 0.5 ? 'rgba(210, 228, 250, 0.52)' : 'rgba(216, 236, 255, 0.44)';
        ctx.lineWidth = Math.max(1, scale * (cur.rain > 0.7 ? 1.4 : 1.05));
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i < activeDrops; i++) {
          const d = drops[i];
          d.y += d.speed * (0.75 + cur.rain * 0.4) * dt;
          d.x += windDx * dt;
          if (d.y > 685) {
            d.y = -25 - Math.random() * 60;
            d.x = viewX + Math.random() * (viewW + 260) - 40;
          }
          if (d.x < viewX - 160) d.x += viewW + 300;
          const sx = toScreenX(d.x);
          const sy = toScreenY(d.y);
          const dx = (windDx / d.speed) * d.len * scale;
          const dy = d.len * scale;
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + dx, sy + dy);
        }
        ctx.stroke();
      }

      // === 7. Gentle Continuous Christmas Snowfall (lightweight & mobile-friendly) ===
      const christmasSnowIntensity = Math.max(isMobile ? 0.58 : 0.64, cur.snow);
      if (!reducedRef.current) {
        const activeFlakes = Math.floor(maxFlakes * christmasSnowIntensity);
        for (let i = 0; i < activeFlakes; i++) {
          const f = flakes[i];
          f.y += f.speed * 0.85 * dt;
          f.x += (Math.sin(elapsed * 0.95 + f.phase) * f.drift - (cur.wind * 42 + 8)) * dt;
          if (f.y > 685) {
            f.y = -14 - Math.random() * 40;
            f.x = viewX + Math.random() * (viewW + 220) - 80;
          }
          if (f.x < viewX - 140) f.x += viewW + 260;
          const sx = toScreenX(f.x);
          const sy = toScreenY(f.y);
          const sr = f.r * scale;

          // Every 7th flake renders as a crisp delicate 6-point star snowflake
          if (i % 7 === 0 && sr >= 2.2) {
            ctx.save();
            ctx.translate(sx, sy);
            ctx.rotate(elapsed * 0.45 + f.phase);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
            ctx.lineWidth = Math.max(0.85, sr * 0.34);
            ctx.lineCap = 'round';
            const arm = sr * 1.65;
            ctx.beginPath();
            for (let a = 0; a < 3; a++) {
              const ang = (a * Math.PI) / 3;
              const cx = Math.cos(ang) * arm;
              const cy = Math.sin(ang) * arm;
              ctx.moveTo(-cx, -cy);
              ctx.lineTo(cx, cy);
            }
            ctx.stroke();
            ctx.restore();
          } else {
            const alpha = i % 3 === 0 ? 0.9 : 0.68;
            ctx.fillStyle = `rgba(248, 252, 255, ${alpha})`;
            ctx.beginPath();
            ctx.arc(sx, sy, sr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // === 8. Wind-blown Falling Leaves / Petals ===
      if (cur.leaves > 0.14 && !reducedRef.current) {
        const activeLeaves = Math.floor(maxLeaves * cur.leaves);
        const palette = LEAF_COLORS[seasonRef.current];
        for (let i = 0; i < activeLeaves; i++) {
          const lf = leaves[i];
          lf.angle += lf.spin * dt;
          lf.x -= (lf.vx * (0.4 + cur.wind * 1.8)) * dt;
          lf.y += (lf.vy + Math.sin(elapsed * 2.1 + lf.phase) * 18) * dt;
          if (lf.x < viewX - 120 || lf.y > 620) {
            lf.x = viewX + viewW + 20 + Math.random() * 140;
            lf.y = 30 + Math.random() * 340;
            lf.color = palette[i % palette.length];
          }
          ctx.save();
          ctx.translate(toScreenX(lf.x), toScreenY(lf.y));
          ctx.rotate(lf.angle);
          ctx.fillStyle = lf.color;
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.ellipse(0, 0, lf.size * scale, lf.size * 0.48 * scale, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // === 9. Thunderstorm Lightning Bolts & Brief Atmospheric Flash ===
      if (cur.storm > 0.45 && !reducedRef.current) {
        nextLightningIn -= dt;
        if (nextLightningIn <= 0) {
          spawnBolt();
          nextLightningIn = cur.storm > 0.8 ? 5.5 + Math.random() * 7 : 9 + Math.random() * 9;
        }
      }
      if (flashAlpha > 0.005) {
        ctx.fillStyle = `rgba(225, 238, 255, ${flashAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, cssW, cssH);
        flashAlpha *= Math.pow(0.06, dt);
      }
      if (boltAlpha > 0.02 && boltPoints.length > 1) {
        ctx.save();
        ctx.strokeStyle = `rgba(240, 248, 255, ${boltAlpha.toFixed(2)})`;
        ctx.lineWidth = Math.max(2, scale * 2.8);
        ctx.shadowColor = '#93C5FD';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        boltPoints.forEach((pt, idx) => {
          const sx = toScreenX(pt.x);
          const sy = toScreenY(pt.y);
          if (idx === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.stroke();
        ctx.restore();
        boltAlpha *= Math.pow(0.03, dt);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    />
  );
};
