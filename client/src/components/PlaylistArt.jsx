// The playlist's picture in the header. It is a button: it opens a dialog to upload a picture
// or remove it. With no picture, the first four songs' covers stand in (the mosaic).
import { useRef, useState } from 'react';
import Modal from './Modal';
import { Mosaic } from './Cover';
import { ImageIcon, MusicIcon, TrashIcon, UploadIcon } from './icons';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

function Art({ playlist, nodes, size }) {
  if (playlist.coverUrl) {
    return <img src={playlist.coverUrl} alt="" width={size} height={size} className="rounded-ctl object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <Mosaic
      songs={nodes.map((n) => n.song)}
      size={size}
      fallback={
        <span className="flex items-center justify-center rounded-ctl bg-art text-accent" style={{ width: size, height: size }} aria-hidden="true">
          <MusicIcon size={Math.round(size * 0.34)} strokeWidth={1.6} />
        </span>
      }
    />
  );
}

export default function PlaylistArt({ playlist, nodes, onSetCover, onRemoveCover }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef(null);

  async function run(action) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function choose(e) {
    const file = e.target.files[0];
    e.target.value = ''; // the same file can be chosen again after an error
    if (!file) return;
    if (!TYPES.includes(file.type)) return setError('Choose a JPEG, PNG or WebP picture.');
    if (file.size > MAX_BYTES) return setError('That picture is larger than 5 MB. Choose a smaller one.');
    run(() => onSetCover(file));
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError('');
          setOpen(true);
        }}
        aria-label="Change playlist picture"
        title="Change playlist picture"
        className="group relative shrink-0 rounded-ctl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.45)]"
      >
        <Art playlist={playlist} nodes={nodes} size={128} />
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-ctl bg-black/55 text-xs font-semibold text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
          <ImageIcon size={22} />
          Change picture
        </span>
      </button>

      <Modal open={open} onClose={() => !busy && setOpen(false)} title="Playlist picture">
        <div className="flex flex-wrap items-center gap-5">
          <Art playlist={playlist} nodes={nodes} size={160} />
          <div className="flex min-w-[180px] flex-1 flex-col gap-2">
            <p className="text-sm text-soft">
              {playlist.coverUrl ? 'Your picture for this playlist.' : 'No picture yet, so the first four songs’ covers are shown.'}
            </p>
            <p className="text-xs text-muted">JPEG, PNG or WebP, up to 5 MB. Square pictures fit best.</p>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        )}
        <p className="sr-only" role="status" aria-live="polite">
          {busy ? 'Saving the picture…' : ''}
        </p>

        <input ref={input} type="file" accept={TYPES.join(',')} onChange={choose} className="sr-only" tabIndex={-1} aria-hidden="true" />
        <div className="flex flex-wrap justify-end gap-2">
          {playlist.coverUrl && (
            <button
              type="button"
              disabled={busy}
              onClick={() => run(onRemoveCover)}
              className="flex h-11 items-center gap-2 rounded-ctl border border-border px-4 text-sm font-medium hover:bg-active hover:text-danger"
            >
              <TrashIcon size={16} />
              Remove picture
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => input.current.click()}
            className="flex h-11 items-center gap-2 rounded-ctl bg-accent px-4 text-sm font-semibold text-on-accent hover:brightness-110"
          >
            <UploadIcon size={16} />
            {busy ? 'Saving…' : playlist.coverUrl ? 'Upload a new picture' : 'Upload picture'}
          </button>
        </div>
      </Modal>
    </>
  );
}
