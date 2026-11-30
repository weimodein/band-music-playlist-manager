import { useEffect, useRef, useState } from 'react';
import { ChevronDownIcon, PlusIcon, SearchIcon, SortIcon } from './icons';

const SORTS = [
  { by: 'title', dir: 'asc', label: 'Title, A to Z' },
  { by: 'title', dir: 'desc', label: 'Title, Z to A' },
  { by: 'band', dir: 'asc', label: 'Band, A to Z' },
  { by: 'band', dir: 'desc', label: 'Band, Z to A' },
];

function SortMenu({ onSort, disabled }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);

  // close on Escape or on a click outside
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    const onClick = (e) => root.current && !root.current.contains(e.target) && setOpen(false);
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        disabled={disabled}
        className="flex h-11 items-center gap-2 rounded-ctl border border-border bg-raised px-3.5 text-sm text-text hover:bg-active"
      >
        <SortIcon size={16} />
        Sort (merge sort)
        <ChevronDownIcon size={16} />
      </button>
      {open && (
        <ul className="absolute right-0 z-20 mt-1 w-48 rounded-ctl border border-border bg-raised p-1 shadow-xl">
          {SORTS.map((s) => (
            <li key={s.label}>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onSort(s.by, s.dir);
                }}
                className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm text-text hover:bg-active"
              >
                {s.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function Toolbar({ query, onQuery, hits, size, onSort, onAdd }) {
  const searching = query.trim() !== '';
  let status = '';
  if (searching && hits) {
    const found = hits.matches.size;
    status = `${found === 0 ? 'No matches' : `${found} ${found === 1 ? 'match' : 'matches'}`} · checked ${hits.checked} ${hits.checked === 1 ? 'node' : 'nodes'}`;
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2.5">
        <label className="flex h-11 min-w-[260px] flex-1 items-center gap-2 rounded-ctl border border-border bg-raised px-3.5 text-muted focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent">
          <SearchIcon size={16} />
          <span className="sr-only">Search songs</span>
          <input
            type="search"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            maxLength={100}
            placeholder="Search title or band (linear search)"
            className="min-w-0 flex-1 bg-transparent text-sm text-text outline-none placeholder:text-muted"
          />
        </label>
        <SortMenu onSort={onSort} disabled={size < 2} />
        <button
          type="button"
          onClick={onAdd}
          className="flex h-11 items-center gap-2 rounded-ctl bg-accent px-4 text-sm font-semibold text-on-accent hover:brightness-110"
        >
          <PlusIcon size={16} />
          Add song
        </button>
      </div>
      {/* the live region stays mounted so screen readers hear the result; it takes no room when empty */}
      <p className={status ? 'text-sm text-muted' : 'sr-only'} role="status" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
