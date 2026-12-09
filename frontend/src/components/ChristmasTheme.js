import React, { useEffect, useMemo, useState } from 'react';
import './ChristmasTheme.css';

/**
 * Seasonal Christmas decorations. Pure decoration: they never change data, links or layout flow
 * (everything is absolutely positioned and ignores pointer events).
 * On automatically for the whole of December; it switches itself off at midnight on 1 January. Add ?xmas=1 to force it on, ?xmas=0 to switch it off.
 */
export function isChristmasSeason(date = new Date()) {
  try {
    const flag = new URLSearchParams(window.location.search).get('xmas');
    if (flag === '1') return true;
    if (flag === '0') return false;
  } catch { /* not in a browser */ }
  const month = date.getMonth();
  return month === 11;
}

export function useChristmas() {
  const [on, setOn] = useState(() => isChristmasSeason());
  useEffect(() => {
    // Re-check at the next midnight so an open page drops the theme at 12 am on 1 Jan.
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
    const timer = window.setTimeout(() => setOn(isChristmasSeason()), midnight - now);
    return () => window.clearTimeout(timer);
  }, [on]);
  return on;
}

/** Small seeded generator so flakes sit in the same places on every render. */
function seeded(seed) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

/** Falling snow. Put it inside a `relative overflow-hidden` box. */
export function SnowFall({ count = 40, className = '' }) {
  const flakes = useMemo(() => {
    const rand = seeded(count * 97 + 13);
    return Array.from({ length: count }, (_, i) => ({
      id: i,
      left: rand() * 100,
      size: 2 + rand() * 4.5,
      duration: 9 + rand() * 11,
      delay: -rand() * 20,
      drift: (rand() - 0.5) * 80,
      opacity: 0.45 + rand() * 0.5,
    }));
  }, [count]);
  return (
    <div aria-hidden="true" className={`xmas-snow ${className}`}>
      {flakes.map((f) => (
        <i
          key={f.id}
          style={{
            left: `${f.left}%`,
            width: f.size,
            height: f.size,
            opacity: f.opacity,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
            '--drift': `${f.drift}px`,
          }}
        />
      ))}
    </div>
  );
}

/** Santa hat (from the supplied artwork) on the top-left corner of the logo. Parent must be `relative`. */
export function SantaHat() {
  return <img aria-hidden="true" alt="" className="xmas-hat" src="/assets/christmas/santa-hat.svg" />;
}

/**
 * A thin layer of snow spread along the whole top edge of the search bar, curling over both corners,
 * with a few small rounded drips. Parent must be `relative`.
 */
export function SnowCap() {
  const E = 30; // the bar's top edge inside the 1200 x 56 box
  const f = (n) => Math.round(n * 10) / 10;
  const bumps = 26;
  const dx = 1200 / bumps;
  const heights = [8, 12, 9, 13, 8, 11, 10];

  // top edge: soft bumps from left to right, with both ends curling down over the rounded corners
  let d = `M0 ${E + 26}C-2 ${E + 8} 4 ${E - 2} 16 ${E - 4}`;
  for (let i = 0; i < bumps; i += 1) {
    const x0 = i * dx;
    const x1 = x0 + dx;
    const h = heights[i % heights.length];
    d += `C${f(x0 + dx * 0.2)} ${E - h - 3} ${f(x1 - dx * 0.2)} ${E - h - 3} ${f(x1)} ${E - 3}`;
  }
  d += `C1204 ${E - 2} 1202 ${E + 8} 1200 ${E + 26}`;
  // underside from right to left, a gentle wave about 7px under the edge
  for (let i = bumps - 1; i >= 0; i -= 1) {
    const x1 = (i + 1) * dx;
    const x0 = i * dx;
    d += `C${f(x1 - dx * 0.3)} ${E + 12} ${f(x0 + dx * 0.3)} ${E + 3} ${f(x0)} ${E + 7}`;
  }
  d += 'Z';

  const drip = (x, w, len) => `M${x} ${E + 4}h${w}v${len - w / 2}a${w / 2} ${w / 2} 0 0 1-${w} 0z`;
  const drips = [[64, 9, 14], [96, 7, 10], [168, 9, 15], [920, 8, 12], [1040, 9, 15], [1076, 7, 10], [1150, 8, 13]];
  const sparkles = [[120, 6], [260, 4], [1010, 5], [1120, 8]];

  return (
    <svg aria-hidden="true" className="xmas-cap" viewBox="0 0 1200 56" preserveAspectRatio="none">
      <defs>
        <linearGradient id="xmasSlab" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.6" stopColor="#ffffff" />
          <stop offset="1" stopColor="#e6eefa" />
        </linearGradient>
      </defs>
      <g fill="#bccce8" stroke="#bccce8" strokeWidth="4" strokeLinejoin="round">
        <path d={d} />
        {drips.map(([x, w, len], i) => <path key={`o${i}`} d={drip(x, w, len)} />)}
      </g>
      <g fill="url(#xmasSlab)">
        <path d={d} />
        {drips.map(([x, w, len], i) => <path key={`f${i}`} d={drip(x, w, len)} />)}
      </g>
      {sparkles.map(([x, y], i) => (
        <path key={`s${i}`} className="xmas-spark" style={{ animationDelay: `${i * 0.6}s` }} d={`M${x} ${y - 6}l1.5 4.5 4.5 1.5-4.5 1.5L${x} ${y + 6}l-1.5-4.5-4.5-1.5 4.5-1.5z`} fill="#fff" />
      ))}
    </svg>
  );
}

/** Scalloped string of glowing bulbs hanging along the top of a section. Parent must be `relative`. */
export function Garland({ className = '', stringColor = '#d3a64f' }) {
  const bulbColors = ['#d7263d', '#f4b63c', '#2f9e6e', '#d7263d', '#f4b63c', '#2f9e6e'];
  const arcs = 12;
  return (
    <div aria-hidden="true" className={`xmas-garland-wrap ${className}`}>
      <svg className="xmas-garland" viewBox="0 0 1440 70" preserveAspectRatio="none">
        <path
          d={`M0 4 ${Array.from({ length: arcs }, (_, i) => `Q${(i + 0.5) * (1440 / arcs)} 30 ${(i + 1) * (1440 / arcs)} 4`).join(' ')}`}
          stroke={stringColor} strokeWidth="3" fill="none"
        />
      </svg>
      {Array.from({ length: arcs }, (_, i) => (
        <b
          key={i}
          className="xmas-bulb"
          style={{ left: `${((i + 0.5) / arcs) * 100}%`, top: 14, background: bulbColors[i % bulbColors.length], color: bulbColors[i % bulbColors.length], animationDelay: `${(i % 4) * 0.45}s` }}
        />
      ))}
      {Array.from({ length: arcs }, (_, i) => (
        <b
          key={`c${i}`}
          className="xmas-bulb xmas-bulb-tiny"
          style={{ left: `${(i / arcs) * 100}%`, top: 2, background: bulbColors[(i + 2) % bulbColors.length], color: bulbColors[(i + 2) % bulbColors.length], animationDelay: `${(i % 3) * 0.6}s` }}
        />
      ))}
    </div>
  );
}

/** Wavy snow drift used as a divider. `tone` is the colour of the section below the drift. */
export function SnowDrift({ className = '', flip = false }) {
  return (
    <svg
      aria-hidden="true"
      className={`xmas-drift ${flip ? 'xmas-drift-flip' : ''} ${className}`}
      viewBox="0 0 1440 60"
      preserveAspectRatio="none"
    >
      <path d="M0 34C90 14 170 12 270 26s170 20 280 4 190-24 300-8 190 26 300 8 200-20 290-4V0H0z" fill="#fff" />
      <g fill="#fff">
        <path d="M300 30h12c1 8 0 14-2 20a4 4 0 0 1-8 0c-2-6-3-12-2-20z" />
        <path d="M640 24h11c1 7 0 13-2 17a3.5 3.5 0 0 1-7 0c-2-4-3-10-2-17z" />
        <path d="M1010 30h12c1 8 0 13-2 19a4 4 0 0 1-8 0c-2-6-3-11-2-19z" />
        <path d="M1290 22h11c1 7 0 12-2 16a3.5 3.5 0 0 1-7 0c-2-4-3-9-2-16z" />
      </g>
    </svg>
  );
}

/** One reindeer in a Santa hat and scarf. */
function Reindeer({ style, flip = false }) {
  return (
    <svg aria-hidden="true" className="xmas-deer-pos" style={style} viewBox="0 0 90 140">
      <g transform={flip ? 'translate(90 0) scale(-1 1)' : undefined}>
        <path d="M30 40l-12-18M30 40l-2-18M30 40l-18-4M56 40l12-18M56 40l2-18M56 40l18-4" stroke="#8a5a36" strokeWidth="4" strokeLinecap="round" fill="none" />
        <ellipse cx="43" cy="104" rx="26" ry="22" fill="#a56a3e" />
        <rect x="26" y="116" width="8" height="22" rx="4" fill="#8a5a36" />
        <rect x="52" y="116" width="8" height="22" rx="4" fill="#8a5a36" />
        <ellipse cx="43" cy="82" rx="14" ry="22" fill="#a56a3e" />
        <ellipse cx="43" cy="50" rx="19" ry="21" fill="#b9794a" />
        <ellipse cx="43" cy="62" rx="10" ry="8" fill="#e8c39c" />
        <circle cx="34" cy="48" r="2.6" fill="#2a1a10" />
        <circle cx="52" cy="48" r="2.6" fill="#2a1a10" />
        <circle cx="43" cy="60" r="4" fill="#d7263d" />
        <path d="M24 34C26 14 44 2 64 8c-6 4-6 10-3 14 2 4 6 6 8 8-14 6-30 6-45 4z" fill="#d7263d" />
        <rect x="22" y="30" width="46" height="9" rx="4.5" fill="#fff" />
        <circle cx="64" cy="8" r="5" fill="#fff" />
        <path d="M27 72c10 8 26 8 34 0l2 11c-12 8-26 8-38 0z" fill="#c93a2b" />
        <path d="M31 74v10M39 77v11M47 77v11M55 74v10" stroke="#f4c95d" strokeWidth="2.5" />
        <path d="M54 78l6 22-9-2z" fill="#c93a2b" />
      </g>
    </svg>
  );
}

/** Pink festive backdrop: scalloped garland of bulbs, snowflakes, two reindeer and a snow mound. */
export function GiftsBackdrop() {
  const flakes = [[4, 30], [10, 62], [18, 20], [27, 74], [36, 38], [45, 14], [52, 70], [61, 30], [69, 58], [76, 18], [83, 46], [91, 26], [96, 66]];
  return (
    <div aria-hidden="true" className="xmas-backdrop xmas-pink">
      <Garland />
      {flakes.map(([l, t], i) => (
        <svg key={i} className="xmas-flake" style={{ left: `${l}%`, top: `${t}%`, animationDelay: `${i * 0.5}s` }} viewBox="0 0 24 24">
          <g stroke="#fff" strokeWidth="2" strokeLinecap="round">
            <path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7" />
            <path d="M9 4l3 2 3-2M9 20l3-2 3 2" strokeWidth="1.4" />
          </g>
        </svg>
      ))}
      <img alt="" className="xmas-prop xmas-prop-bells" src="/assets/christmas/bells.svg" />
      <img alt="" className="xmas-prop xmas-prop-tree" src="/assets/christmas/tree.svg" />
      <img alt="" className="xmas-prop xmas-prop-tree2" src="/assets/christmas/tree.svg" />
      <img alt="" className="xmas-prop xmas-prop-gift" src="/assets/christmas/gift.svg" />
      <img alt="" className="xmas-prop xmas-prop-gift2" src="/assets/christmas/gift.svg" />
    </div>
  );
}

/** Santa, his sleigh and a reindeer flying across the top of the footer. */
export function SantaSleigh({ top }) {
  return (
    <div aria-hidden="true" className="xmas-sleigh-lane" style={top === undefined ? undefined : { top }}>
      <svg className="xmas-sleigh" viewBox="0 0 330 120">
        {/* reins */}
        <path d="M118 62C150 54 170 56 196 66" stroke="#7a4a2b" strokeWidth="2" fill="none" />
        {/* reindeer */}
        <g className="xmas-deer">
          <path d="M30 20l-8-14M30 20l8-14M30 20l-14-4M38 20l12-4M30 20l-2-12" stroke="#7a4a2b" strokeWidth="3" strokeLinecap="round" fill="none" />
          <ellipse cx="72" cy="58" rx="36" ry="17" fill="#a0653a" />
          <path d="M44 50L34 30c-3-6 3-12 9-9l10 6z" fill="#a0653a" />
          <circle cx="32" cy="27" r="9" fill="#b97745" />
          <circle cx="26" cy="25" r="1.8" fill="#222" />
          <circle cx="23" cy="31" r="3.2" fill="#d7263d" />
          <path d="M52 70l-6 26M64 74l-2 24M86 74l4 22M98 68l10 24" stroke="#8a5430" strokeWidth="5" strokeLinecap="round" />
          <path d="M104 52c8-4 12 0 12 6" stroke="#fff" strokeWidth="5" strokeLinecap="round" fill="none" />
        </g>
        {/* sleigh */}
        <path d="M150 96c-16 0-18-14-4-14h128c10 0 10 10 0 10h-30c-6 12-60 12-80 4z" fill="#8a1c2b" />
        <path d="M142 100c40 14 120 14 150-2" stroke="#d9a441" strokeWidth="4" strokeLinecap="round" fill="none" />
        <path d="M156 70h110c10 0 14 10 6 18H150c-8-8-6-18 6-18z" fill="#d7263d" />
        <rect x="158" y="64" width="104" height="8" rx="4" fill="#ef4a5c" />
        {/* gift sack */}
        <path d="M236 70c-4-22 8-38 26-38 20 0 28 16 22 38z" fill="#c68a4a" />
        <path d="M244 36c6-6 22-8 32-1" stroke="#a46d33" strokeWidth="3" fill="none" />
        <circle cx="265" cy="46" r="4" fill="#ffd166" />
        {/* Santa */}
        <circle cx="200" cy="48" r="13" fill="#f6d2b0" />
        <path d="M182 44c4-22 24-26 38-14l-6 8c-8-4-18-2-24 8z" fill="#d7263d" />
        <circle cx="222" cy="28" r="5" fill="#fff" />
        <path d="M186 50c2 18 28 22 28 22 4-10 0-20-4-26z" fill="#fff" />
        <circle cx="203" cy="46" r="1.8" fill="#333" />
        <path d="M188 70h38l8 18h-52z" fill="#d7263d" />
        <path d="M184 36h34" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
      </svg>
    </div>
  );
}

/** Snowman that waves from a corner. */
export function Snowman({ className = '' }) {
  return (
    <svg aria-hidden="true" className={`xmas-snowman ${className}`} viewBox="0 0 120 170">
      <ellipse cx="60" cy="158" rx="44" ry="7" fill="#000" opacity=".1" />
      <circle cx="60" cy="118" r="38" fill="#fff" stroke="#d4e2f3" strokeWidth="2.5" />
      <circle cx="60" cy="64" r="28" fill="#fff" stroke="#d4e2f3" strokeWidth="2.5" />
      <path d="M36 52h48l-4-26H40z" fill="#222a35" />
      <rect x="30" y="50" width="60" height="7" rx="3.5" fill="#222a35" />
      <rect x="40" y="43" width="40" height="6" fill="#d7263d" />
      <circle cx="50" cy="64" r="3" fill="#222" />
      <circle cx="70" cy="64" r="3" fill="#222" />
      <path d="M60 70l16 5-16 3z" fill="#f08a24" />
      <path d="M52 80c4 5 12 5 16 0" stroke="#222" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M34 88c14 14 38 14 52 0l4 12c-18 16-42 16-60 0z" fill="#1f7a5a" />
      <circle cx="60" cy="106" r="3.5" fill="#222" />
      <circle cx="60" cy="122" r="3.5" fill="#222" />
      <circle cx="60" cy="138" r="3.5" fill="#222" />
      <path d="M26 112l-20-14M26 112l-18 4" stroke="#7a4a2b" strokeWidth="4" strokeLinecap="round" />
      <g className="xmas-wave">
        <path d="M94 112l22-18M116 94l6-8M116 94l8 2" stroke="#7a4a2b" strokeWidth="4" strokeLinecap="round" fill="none" />
      </g>
    </svg>
  );
}
