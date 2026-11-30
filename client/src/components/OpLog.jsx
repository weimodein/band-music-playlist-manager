// The last list operation: its name, Big-O and how many pointers it changed.
export default function OpLog({ op }) {
  if (!op) return <span className="text-[13px] text-muted">last op: none yet</span>;
  const n = op.pointersChanged;
  return (
    <span className="text-[13px] text-muted" aria-live="polite">
      last op: <span className="font-medium text-text">{op.label ?? op.name}</span> · {n} {n === 1 ? 'pointer' : 'pointers'}{' '}
      changed · <span className="font-medium text-accent-text">{op.complexity}</span>
    </span>
  );
}
