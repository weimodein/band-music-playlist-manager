// M0 test page: shows every theme token so both themes can be checked by eye.
// Replaced by the real screens in M5.
import { useEffect, useState } from 'react';

const TOKENS = [
  ['bg', 'bg-bg'],
  ['panel', 'bg-panel'],
  ['raised', 'bg-raised'],
  ['active', 'bg-active'],
  ['border', 'bg-border'],
  ['text', 'bg-text'],
  ['muted', 'bg-muted'],
  ['accent', 'bg-accent'],
  ['accent-text', 'bg-accent-text'],
];

export default function App() {
  const [health, setHealth] = useState('checking…');

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setHealth(d.ok ? 'ok' : 'not ok'))
      .catch(() => setHealth('unreachable'));
  }, []);

  return (
    <main className="min-h-screen bg-bg p-8 text-text">
      <div className="mx-auto max-w-2xl rounded-xl border border-border bg-panel p-6">
        <h1 className="text-2xl font-bold">Tracklink — theme test</h1>
        <p className="mt-2 text-muted">
          This line uses <code>text-muted</code> on <code>bg-panel</code>. API health:{' '}
          <span className="text-accent-text">{health}</span>
        </p>
        <button
          type="button"
          className="mt-4 min-h-[44px] rounded-xl bg-accent px-4 font-medium text-white"
          onClick={() => document.documentElement.classList.toggle('dark')}
        >
          Toggle dark class
        </button>
        <ul className="mt-6 grid grid-cols-3 gap-4">
          {TOKENS.map(([name, cls]) => (
            <li key={name} className="flex items-center gap-2">
              <span className={`h-8 w-8 rounded-lg border border-border ${cls}`} />
              <span className="text-sm text-muted">{name}</span>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
