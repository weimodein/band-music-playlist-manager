import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../theme/useTheme';
import Brand from '../components/Brand';
import Cover from '../components/Cover';
import { MoonIcon, SunIcon } from '../components/icons';

const DEMO = { username: 'demo', password: 'demo1234' };
const PREVIEW = [
  // the demo songs' own covers (client/public/covers): the sign-in page cannot read /uploads
  { title: 'Slow Lanes', band: 'Glass Harbor', cover: '/covers/seed-3.jpg' },
  { title: 'Neon Highway', band: 'Glass Harbor', cover: '/covers/seed-1.jpg' },
  { title: 'Rearview', band: 'The Low Tides', cover: '/covers/seed-4.jpg' },
];

// The brand panel: a small playlist drawn as the list it is, linking up node by node on load.
function BrandPanel() {
  return (
    <section className="relative hidden flex-1 flex-col justify-between overflow-hidden bg-panel p-10 lg:flex">
      <Brand size={36} />
      <div className="flex max-w-lg flex-col gap-8">
        <h1 className="font-display text-[44px] font-bold leading-[1.05] tracking-[-0.03em]">
          Every playlist is a linked list you can watch.
        </h1>
        <p className="max-w-md text-base leading-relaxed text-muted">
          Upload your band’s MP3s, put them in order, and see each head, tail and pointer change as you edit and play.
        </p>
        <ol className="flex flex-col gap-2" aria-label="Example playlist">
          <li className="link-in text-xs font-semibold text-accent-text" style={{ '--i': 0 }}>
            HEAD
          </li>
          {PREVIEW.map((s, i) => (
            <li key={s.title} className="link-in flex flex-col gap-2" style={{ '--i': i + 1 }}>
              <div className="flex items-center gap-3 rounded-ctl border border-border bg-raised p-2 pr-4" style={{ marginLeft: i * 28 }}>
                <Cover src={s.cover} size={40} />
                <span className="flex flex-col">
                  <span className="text-sm font-semibold">{s.title}</span>
                  <span className="text-xs text-muted">{s.band}</span>
                </span>
                <span className="ml-auto pl-6 text-[11px] text-muted">
                  prev {i === 0 ? 'null' : `#${i}`}, next {i === PREVIEW.length - 1 ? 'null' : `#${i + 2}`}
                </span>
              </div>
            </li>
          ))}
          <li className="link-in text-xs font-semibold text-accent-text" style={{ '--i': PREVIEW.length + 1, marginLeft: (PREVIEW.length - 1) * 28 }}>
            TAIL
          </li>
        </ol>
      </div>
      <p className="text-xs text-muted">A data structures class project. Insert O(1) at the ends, search O(n), merge sort O(n log n).</p>
    </section>
  );
}

const field =
  'h-11 w-full rounded-ctl border border-border bg-raised px-3 text-sm text-text placeholder:text-muted';

export default function AuthPage() {
  const { login, register } = useAuth();
  const { isDark, toggle } = useTheme();
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isLogin = mode === 'login';

  async function attempt(fn, name, pass) {
    setError('');
    setBusy(true);
    try {
      await fn(name, pass); // the guard then leads to the main screen
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  function submit(e) {
    e.preventDefault();
    attempt(isLogin ? login : register, username.trim(), password);
  }

  const switchMode = (next) => {
    setMode(next);
    setError('');
  };

  return (
    <main className="flex min-h-screen bg-bg">
      <BrandPanel />
      <button
        type="button"
        onClick={toggle}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        className="fixed right-4 top-4 flex h-11 w-11 items-center justify-center rounded-ctl border border-border bg-raised text-text"
      >
        {isDark ? <SunIcon /> : <MoonIcon />}
      </button>

      <div className="flex flex-1 items-center justify-center p-4 lg:max-w-[560px]">
      <div className="w-full max-w-sm">
        <Brand className="mb-8 lg:hidden" />
        <h2 className="mb-1 font-display text-2xl font-bold">{isLogin ? 'Welcome back' : 'Create your account'}</h2>
        <p className="mb-6 text-sm text-muted">{isLogin ? 'Log in to your playlists.' : 'Your songs and playlists stay private to you.'}</p>

        <div className="mb-6 grid grid-cols-2 gap-1 rounded-ctl bg-bg p-1" role="group" aria-label="Log in or create an account">
          {[
            ['login', 'Log in'],
            ['register', 'Create account'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => switchMode(value)}
              className={`h-11 rounded-lg text-sm font-medium ${
                mode === value ? 'bg-active font-semibold text-text' : 'text-muted hover:text-text'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="username" className="text-sm font-medium">
              Username
            </label>
            <input
              id="username"
              className={field}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck="false"
              required
            />
            {!isLogin && <span className="text-xs text-muted">3–30 characters: letters, numbers, _ . -</span>}
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="password" className="text-sm font-medium">
              Password
            </label>
            <input
              id="password"
              type="password"
              className={field}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              required
            />
            {!isLogin && <span className="text-xs text-muted">At least 6 characters</span>}
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="h-11 rounded-ctl bg-accent text-sm font-semibold text-on-accent hover:brightness-110"
          >
            {busy ? 'Please wait…' : isLogin ? 'Log in' : 'Create account'}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3 text-xs text-muted">
          <span className="h-px flex-1 bg-border" />
          or
          <span className="h-px flex-1 bg-border" />
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => attempt(login, DEMO.username, DEMO.password)}
          className="h-11 w-full rounded-ctl border border-border bg-raised text-sm font-medium text-text hover:bg-active"
        >
          Try the demo account
        </button>
        <p className="mt-2 text-center text-xs text-muted">
          Opens “Late Night Drive”, six songs. Needs <code className="text-soft">npm run seed</code>.
        </p>
      </div>
      </div>
    </main>
  );
}
