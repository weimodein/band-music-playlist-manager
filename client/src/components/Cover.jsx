// Generated sleeve art for a song or playlist. It is made from the text alone, so nothing is
// stored. The band picks the colours (one band always looks alike), the title picks the pattern.

const HUES = [252, 268, 286, 306, 326, 214, 192, 168];

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // final mix (murmur3) so every bit, including the low ones, depends on the whole text
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export function coverFor(title = '', band = '') {
  const b = hash(band.toLowerCase());
  const t = hash(title.toLowerCase());
  const hue = HUES[b % HUES.length];
  const hue2 = HUES[(b % HUES.length + 2 + ((b >>> 8) % 3)) % HUES.length]; // never the same hue twice
  return {
    from: `hsl(${hue} 62% 58%)`,
    to: `hsl(${hue2} 58% 22%)`,
    ink: `hsl(${hue} 90% 90% / 0.55)`,
    pattern: t % 4, // 0 rings, 1 waves, 2 bars, 3 orbit
    angle: (t >>> 4) % 360,
    shift: ((t >>> 12) % 100) / 100,
  };
}

function Pattern({ c }) {
  const s = c.shift;
  switch (c.pattern) {
    case 0:
      return [14, 24, 34].map((r) => (
        <circle key={r} cx={30 + s * 40} cy={70 - s * 30} r={r} fill="none" stroke={c.ink} strokeWidth="3" />
      ));
    case 1:
      return [34, 50, 66].map((y, i) => (
        <path
          key={y}
          d={`M-5 ${y} Q 20 ${y - 14 - s * 10} 50 ${y} T 105 ${y}`}
          fill="none"
          stroke={c.ink}
          strokeWidth={4 - i}
          strokeLinecap="round"
        />
      ));
    case 2:
      return [0, 1, 2, 3, 4, 5, 6].map((i) => {
        const h = 18 + ((i * 37 + Math.round(s * 100)) % 50);
        return <rect key={i} x={12 + i * 11} y={82 - h} width="6" height={h} rx="3" fill={c.ink} />;
      });
    default:
      return (
        <>
          <circle cx="50" cy="50" r="30" fill="none" stroke={c.ink} strokeWidth="2.5" strokeDasharray="4 7" />
          <circle cx={50 + 30 * Math.cos(s * 6.28)} cy={50 + 30 * Math.sin(s * 6.28)} r="7" fill={c.ink} />
          <circle cx="50" cy="50" r="11" fill={c.ink} />
        </>
      );
  }
}

export default function Cover({ title, band, size = 40, className = '' }) {
  const c = coverFor(title, band);
  const id = `cv-${hash(`${title}|${band}`).toString(36)}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 overflow-hidden rounded-[22%] ${className}`}
    >
      <defs>
        <linearGradient id={id} gradientTransform={`rotate(${c.angle} .5 .5)`}>
          <stop offset="0" stopColor={c.from} />
          <stop offset="1" stopColor={c.to} />
        </linearGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#${id})`} />
      <Pattern c={c} />
    </svg>
  );
}

// A 2x2 mosaic of the first four songs (in list order), as on a playlist sleeve.
export function Mosaic({ songs, size = 112, fallback }) {
  if (songs.length < 4) {
    const s = songs[0];
    return s ? <Cover title={s.title} band={s.band} size={size} /> : fallback;
  }
  const half = size / 2;
  return (
    <div className="grid shrink-0 grid-cols-2 overflow-hidden rounded-card" style={{ width: size, height: size }} aria-hidden="true">
      {songs.slice(0, 4).map((s, i) => (
        <Cover key={i} title={s.title} band={s.band} size={half} className="!rounded-none" />
      ))}
    </div>
  );
}
