// The Tracklink mark: four linked nodes that also read as a sound wave.
// Same geometry as the favicon in index.html.
export function BrandMark({ size = 32, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false" className={`shrink-0 ${className}`}>
      <rect width="32" height="32" rx="9" fill="var(--accent)" />
      <g stroke="var(--on-accent)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M6.5 19.5 12.5 10.5 19.5 21.5 25.5 12.5" />
      </g>
      <g fill="var(--accent)" stroke="var(--on-accent)" strokeWidth="2.2">
        <circle cx="6.5" cy="19.5" r="2.6" />
        <circle cx="12.5" cy="10.5" r="2.6" />
        <circle cx="19.5" cy="21.5" r="2.6" />
        <circle cx="25.5" cy="12.5" r="2.6" />
      </g>
    </svg>
  );
}

export default function Brand({ size = 32, className = '' }) {
  return (
    <span className={`flex items-center gap-2.5 ${className}`}>
      <BrandMark size={size} />
      <span className="font-display text-[22px] font-bold tracking-[-0.03em]">Tracklink</span>
    </span>
  );
}
