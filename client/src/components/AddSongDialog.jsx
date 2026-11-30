import { useEffect, useState } from 'react';
import Modal from './Modal';
import { api } from '../api';

const field = 'h-11 w-full rounded-ctl border border-border bg-raised px-3 text-sm text-text placeholder:text-muted';

function AddSongForm({ nodes, onInsert, onClose }) {
  const size = nodes.length;
  const [library, setLibrary] = useState(null); // null while loading
  const [source, setSource] = useState('library'); // 'library' | 'upload'
  const [songId, setSongId] = useState(null);
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [band, setBand] = useState('');
  const [where, setWhere] = useState('tail'); // 'head' | 'tail' | 'index' | 'after'
  const [position, setPosition] = useState('1');
  const [afterId, setAfterId] = useState(nodes.length ? String(nodes[0].id) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    api
      .get('/api/songs')
      .then((songs) => {
        if (cancelled) return;
        setLibrary(songs);
        if (songs.length === 0) setSource('upload'); // nothing to pick from yet
      })
      .catch((e) => {
        if (cancelled) return;
        setLibrary([]);
        setSource('upload');
        setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function chooseFile(e) {
    const chosen = e.target.files[0] ?? null;
    setFile(chosen);
    if (chosen && !title.trim()) setTitle(chosen.name.replace(/\.[^.]+$/, '')); // a starting point the user can edit
  }

  async function submit(e) {
    e.preventDefault();
    setError('');

    // check everything before uploading anything
    const n = Number(position);
    if (where === 'index' && !(Number.isInteger(n) && n >= 1 && n <= size + 1)) {
      return setError(`Position must be a whole number from 1 to ${size + 1}.`);
    }
    if (where === 'after' && !afterId) return setError('Choose the song to insert after.');
    if (source === 'library' && songId === null) return setError('Pick a song from your library.');
    if (source === 'upload') {
      if (!file) return setError('Choose an MP3 file to upload.');
      if (!title.trim() || !band.trim()) return setError('Enter a song title and a band name.');
    }

    setBusy(true);
    let uploaded = false;
    try {
      let id = songId;
      if (source === 'upload') {
        const form = new FormData();
        form.append('title', title.trim());
        form.append('band', band.trim());
        form.append('file', file);
        const { song } = await api.post('/api/songs', form);
        uploaded = true;
        id = song.id;
        // from here on a retry only inserts: the song is in the library and selected
        setLibrary((l) => [...(l ?? []), song]);
        setSongId(song.id);
        setSource('library');
      }
      const extra = where === 'index' ? { index: n - 1 } : where === 'after' ? { afterId: Number(afterId) } : {};
      await onInsert(id, where, extra);
      onClose();
    } catch (err) {
      setError(uploaded ? `The song was uploaded, but could not be added to the playlist: ${err.message}` : err.message);
      setBusy(false);
    }
  }

  const tab = (value, label) => (
    <button
      type="button"
      aria-pressed={source === value}
      onClick={() => setSource(value)}
      className={`h-11 rounded-lg text-sm font-medium ${
        source === value ? 'bg-active font-semibold text-text' : 'text-muted hover:text-text'
      }`}
    >
      {label}
    </button>
  );

  const radio = 'h-4 w-4 accent-[var(--accent)]';
  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-1 rounded-ctl bg-bg p-1" role="group" aria-label="Where the song comes from">
        {tab('library', 'From my library')}
        {tab('upload', 'Upload new')}
      </div>

      {source === 'library' ? (
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-medium">Song</legend>
          {library === null && <p className="text-sm text-muted">Loading your songs…</p>}
          {library && library.length === 0 && <p className="text-sm text-muted">No uploaded songs yet.</p>}
          <div className="flex max-h-52 flex-col gap-1 overflow-y-auto">
            {library &&
              library.map((s) => (
                <label
                  key={s.id}
                  className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-ctl px-3 ${
                    songId === s.id ? 'bg-active' : 'hover:bg-active/60'
                  }`}
                >
                  <input type="radio" name="song" className={radio} checked={songId === s.id} onChange={() => setSongId(s.id)} />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-semibold">{s.title}</span>
                    <span className="truncate text-xs text-muted">{s.band}</span>
                  </span>
                </label>
              ))}
          </div>
        </fieldset>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="song-file" className="text-sm font-medium">
              MP3 file
            </label>
            <input
              id="song-file"
              type="file"
              accept=".mp3,audio/mpeg"
              onChange={chooseFile}
              className="w-full rounded-ctl border border-border bg-raised p-2 text-sm text-text file:mr-3 file:h-9 file:cursor-pointer file:rounded-lg file:border-0 file:bg-accent file:px-3 file:text-sm file:font-semibold file:text-on-accent"
            />
            <span className="text-xs text-muted">MP3 only, up to 20 MB.</span>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="song-title" className="text-sm font-medium">
              Song title
            </label>
            <input id="song-title" className={field} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="song-band" className="text-sm font-medium">
              Band
            </label>
            <input id="song-band" className={field} value={band} onChange={(e) => setBand(e.target.value)} maxLength={200} />
          </div>
        </div>
      )}

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-medium">Where it goes</legend>
        <label className="flex min-h-11 items-center gap-3 px-1">
          <input type="radio" name="where" className={radio} checked={where === 'head'} onChange={() => setWhere('head')} />
          <span className="text-sm">At the start (becomes the head)</span>
        </label>
        <label className="flex min-h-11 items-center gap-3 px-1">
          <input type="radio" name="where" className={radio} checked={where === 'tail'} onChange={() => setWhere('tail')} />
          <span className="text-sm">At the end (becomes the tail)</span>
        </label>
        <div className="flex min-h-11 items-center gap-3 px-1">
          <input
            id="where-index"
            type="radio"
            name="where"
            className={radio}
            checked={where === 'index'}
            onChange={() => setWhere('index')}
          />
          <label htmlFor="where-index" className="text-sm">
            At position
          </label>
          <input
            type="number"
            aria-label="Position"
            min={1}
            max={size + 1}
            value={position}
            onFocus={() => setWhere('index')}
            onChange={(e) => {
              setWhere('index');
              setPosition(e.target.value);
            }}
            className="h-11 w-20 rounded-ctl border border-border bg-raised px-3 text-sm text-text"
          />
          <span className="text-xs text-muted">of {size + 1}</span>
        </div>
        <div className="flex min-h-11 items-center gap-3 px-1">
          <input
            id="where-after"
            type="radio"
            name="where"
            className={radio}
            checked={where === 'after'}
            disabled={size === 0}
            onChange={() => setWhere('after')}
          />
          <label htmlFor="where-after" className="shrink-0 text-sm">
            After
          </label>
          <select
            aria-label="Insert after this song"
            disabled={size === 0}
            value={afterId}
            onFocus={() => setWhere('after')}
            onChange={(e) => {
              setWhere('after');
              setAfterId(e.target.value);
            }}
            className="h-11 min-w-0 flex-1 rounded-ctl border border-border bg-raised px-2 text-sm text-text"
          >
            {size === 0 && <option value="">No songs yet</option>}
            {nodes.map((n, i) => (
              <option key={n.id} value={n.id}>
                {i + 1}. {n.song.title}
              </option>
            ))}
          </select>
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="h-11 rounded-ctl border border-border px-4 text-sm font-medium hover:bg-active">
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy}
          className="h-11 rounded-ctl bg-accent px-4 text-sm font-semibold text-on-accent hover:brightness-110"
        >
          {busy ? 'Adding…' : 'Add to playlist'}
        </button>
      </div>
    </form>
  );
}

export default function AddSongDialog({ open, onClose, nodes, onInsert }) {
  return (
    <Modal open={open} onClose={onClose} title="Add a song">
      <AddSongForm nodes={nodes} onInsert={onInsert} onClose={onClose} />
    </Modal>
  );
}
