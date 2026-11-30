import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../theme/useTheme';
import { LogoMark, MoonIcon, SunIcon } from '../components/icons';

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

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await (isLogin ? login : register)(username.trim(), password); // the guard then leads to the main screen
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const switchMode = (next) => {
    setMode(next);
    setError('');
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-bg p-4">
      <button
        type="button"
        onClick={toggle}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        className="fixed right-4 top-4 flex h-11 w-11 items-center justify-center rounded-ctl border border-border bg-raised text-text"
      >
        {isDark ? <SunIcon /> : <MoonIcon />}
      </button>

      <div className="w-full max-w-sm rounded-card border border-border bg-panel p-6 shadow-xl">
        <div className="mb-6 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-on-accent">
            <LogoMark />
          </div>
          <span className="font-display text-xl font-bold">Tracklink</span>
        </div>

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
      </div>
    </main>
  );
}
