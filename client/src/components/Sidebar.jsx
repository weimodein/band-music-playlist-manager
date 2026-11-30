import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTheme } from '../theme/useTheme';
import Brand from './Brand';
import { LogoutIcon, MoonIcon, MusicIcon, PlusIcon, SunIcon } from './icons';

const field = 'h-11 w-full rounded-ctl border border-border bg-raised px-3 text-sm text-text placeholder:text-muted';

function NewPlaylist({ onCreate }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onCreate(name.trim());
      setName('');
      setOpen(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-11 items-center gap-2 rounded-ctl border border-border px-3.5 text-sm font-medium text-text hover:bg-active"
      >
        <PlusIcon size={16} />
        New playlist
      </button>
    );
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <label htmlFor="new-playlist" className="sr-only">
        Playlist name
      </label>
      <input
        id="new-playlist"
        className={field}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
        placeholder="Playlist name"
        maxLength={60}
        autoFocus
        required
      />
      {error && (
        <p role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="submit"
          disabled={busy}
          className="h-11 rounded-ctl bg-accent text-sm font-semibold text-on-accent hover:brightness-110"
        >
          Create
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setError('');
          }}
          className="h-11 rounded-ctl border border-border text-sm font-medium hover:bg-active"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function Sidebar({ playlists, activeId, user, onCreate, onLogout }) {
  const { isDark, toggle } = useTheme();
  const toggleLabel = isDark ? 'Switch to light mode' : 'Switch to dark mode';

  return (
    <nav
      aria-label="Playlists"
      className="flex flex-col gap-6 border-b border-border bg-panel px-4 py-6 md:sticky md:border-b-0 md:border-r md:top-0 md:h-screen md:w-64 md:shrink-0 md:overflow-y-auto"
    >
      <div className="flex items-center gap-2.5">
        <Brand />
        <button
          type="button"
          onClick={toggle}
          aria-label={toggleLabel}
          title={toggleLabel}
          className="ml-auto flex h-11 w-11 items-center justify-center rounded-ctl border border-border bg-raised text-text hover:bg-active"
        >
          {isDark ? <SunIcon /> : <MoonIcon />}
        </button>
      </div>

      <NewPlaylist onCreate={onCreate} />

      <div className="flex flex-col gap-1">
        <h2 className="px-2.5 pb-1.5 text-[13px] font-medium text-muted">Your playlists</h2>
        {playlists === null && <span className="px-2.5 text-sm text-muted">Loading…</span>}
        {playlists && playlists.length === 0 && (
          <span className="px-2.5 text-sm text-muted">No playlists yet. Create one to start.</span>
        )}
        {playlists &&
          playlists.map((p) => {
            const active = p.id === activeId;
            return (
              <Link
                key={p.id}
                to={`/playlists/${p.id}`}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-12 items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm ${
                  active ? 'bg-active font-semibold text-text' : 'text-soft hover:bg-active'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  {p.coverUrl ? (
                    <img src={p.coverUrl} alt="" width={32} height={32} className="h-8 w-8 shrink-0 rounded object-cover" />
                  ) : (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-active text-muted" aria-hidden="true">
                      <MusicIcon size={14} />
                    </span>
                  )}
                  <span className="truncate">{p.name}</span>
                </span>
                <span className="shrink-0 font-normal text-muted">{p.size}</span>
              </Link>
            );
          })}
      </div>

      {/* same height, border and colour as the player bar, so the two read as one bottom strip */}
      <div className="mt-auto flex items-center gap-2.5 border-t border-border px-2.5 pt-4 md:-mx-4 md:-mb-6 md:h-[var(--player-h)] md:shrink-0 md:bg-raised md:pl-6 md:pr-4 md:pt-0">
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-avatar text-[13px] font-semibold"
          aria-hidden="true"
        >
          {user.username.slice(0, 2).toUpperCase()}
        </div>
        <div className="flex min-w-0 flex-1 flex-col leading-tight">
          <span className="truncate text-sm font-semibold">{user.username}</span>
          <span className="text-xs text-muted">Signed in</span>
        </div>
        <button
          type="button"
          onClick={onLogout}
          aria-label="Log out"
          title="Log out"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-ctl text-muted hover:bg-active hover:text-text"
        >
          <LogoutIcon size={18} />
        </button>
      </div>
    </nav>
  );
}
