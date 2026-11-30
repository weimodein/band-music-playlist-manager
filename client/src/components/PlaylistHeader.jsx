import { useState } from 'react';
import Modal from './Modal';
import { MusicIcon, PencilIcon, TrashIcon } from './icons';

const iconButton =
  'flex h-11 w-11 items-center justify-center rounded-ctl border border-border bg-raised text-muted hover:bg-active hover:text-text';

export default function PlaylistHeader({ playlist, nodes, onRename, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  // HEAD and TAIL come from the list's own pointers
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const head = playlist.headId === null ? null : byId.get(playlist.headId);
  const tail = playlist.tailId === null ? null : byId.get(playlist.tailId);
  const count = `${playlist.size} ${playlist.size === 1 ? 'song' : 'songs'}`;

  function startEditing() {
    setName(playlist.name);
    setError('');
    setEditing(true);
  }

  async function saveName(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onRename(name.trim());
      setEditing(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    setBusy(true);
    try {
      await onDelete();
    } catch (err) {
      setError(err.message);
      setConfirming(false);
      setBusy(false);
    }
  }

  return (
    <header className="flex flex-wrap items-end gap-5">
      <div className="flex h-28 w-28 items-center justify-center rounded-card bg-art text-accent" aria-hidden="true">
        <MusicIcon size={44} strokeWidth={1.6} />
      </div>

      <div className="flex min-w-[240px] flex-1 flex-col gap-1.5">
        <span className="text-xs uppercase tracking-[0.08em] text-muted">Playlist · doubly linked</span>
        {editing ? (
          <form onSubmit={saveName} className="flex flex-wrap items-center gap-2">
            <label htmlFor="rename" className="sr-only">
              Playlist name
            </label>
            <input
              id="rename"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
              maxLength={60}
              autoFocus
              required
              className="h-11 min-w-0 flex-1 rounded-ctl border border-border bg-raised px-3 font-display text-2xl font-bold text-text"
            />
            <button
              type="submit"
              disabled={busy}
              className="h-11 rounded-ctl bg-accent px-4 text-sm font-semibold text-on-accent hover:brightness-110"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="h-11 rounded-ctl border border-border px-4 text-sm font-medium hover:bg-active"
            >
              Cancel
            </button>
          </form>
        ) : (
          <div className="flex items-center gap-2">
            <h1 className="min-w-0 break-words font-display text-3xl font-bold leading-tight sm:text-[40px]">{playlist.name}</h1>
            <button type="button" onClick={startEditing} aria-label="Rename playlist" title="Rename playlist" className={iconButton}>
              <PencilIcon />
            </button>
            <button
              type="button"
              onClick={() => setConfirming(true)}
              aria-label="Delete playlist"
              title="Delete playlist"
              className={iconButton}
            >
              <TrashIcon />
            </button>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        )}
        <span className="text-sm text-muted">
          {count}
          {head && ` · head: ${head.song.title}`}
          {tail && ` · tail: ${tail.song.title}`}
          {!head && ' · head and tail are both null'}
        </span>
      </div>

      <Modal open={confirming} onClose={() => !busy && setConfirming(false)} title="Delete this playlist?">
        <p className="text-sm text-soft">
          “{playlist.name}” and its {count} will be deleted. Your uploaded songs stay in your library.
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirming(false)}
            disabled={busy}
            className="h-11 rounded-ctl border border-border px-4 text-sm font-medium hover:bg-active"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirmDelete}
            disabled={busy}
            className="h-11 rounded-ctl bg-danger px-4 text-sm font-semibold text-on-danger hover:brightness-110"
          >
            Delete playlist
          </button>
        </div>
      </Modal>
    </header>
  );
}
