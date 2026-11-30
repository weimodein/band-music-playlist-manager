// Loads one playlist and wraps every call that changes it. The screen always renders the `nodes`
// the server last sent, so what you see is what the list really holds.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';

const EMPTY = { playlist: null, nodes: [], op: null, version: 0 };

export function usePlaylist(id) {
  const [state, setState] = useState(EMPTY); // { playlist, nodes, op, version }
  const [status, setStatus] = useState(id ? 'loading' : 'idle'); // idle | loading | ready | error
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(''); // the last failed action, shown above the list
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState(null); // { matches: Set<nodeId>, checked } while a search is active
  const currentId = useRef(id);
  currentId.current = id;

  // take a server reply: { playlist, nodes, current, op }
  const apply = useCallback((reply, label) => {
    if (currentId.current !== reply.playlist.id) return; // a late reply for a playlist we have left
    setState((s) => ({
      playlist: reply.playlist,
      nodes: reply.nodes,
      op: reply.op ? { ...reply.op, label } : s.op, // renaming sends no op: keep the last one
      version: s.version + 1,
    }));
  }, []);

  const reload = useCallback(async () => {
    if (!currentId.current) return;
    try {
      const reply = await api.get(`/api/playlists/${currentId.current}`);
      apply(reply, null);
    } catch (e) {
      setNotice(e.message);
    }
  }, [apply]);

  // load whenever the selected playlist changes
  useEffect(() => {
    setState(EMPTY);
    setQuery('');
    setHits(null);
    setNotice('');
    setError('');
    if (!id) {
      setStatus('idle');
      return undefined;
    }
    let cancelled = false;
    setStatus('loading');
    api
      .get(`/api/playlists/${id}`)
      .then((reply) => {
        if (cancelled) return;
        setState({ playlist: reply.playlist, nodes: reply.nodes, op: null, version: 1 });
        setStatus('ready');
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e.message);
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  // search: a linear walk on the server. It runs again after every change to the list.
  useEffect(() => {
    const q = query.trim();
    if (!q || !id || status !== 'ready') {
      setHits(null);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      api
        .get(`/api/playlists/${id}/search?q=${encodeURIComponent(q)}`)
        .then((r) => {
          if (!cancelled) setHits({ matches: new Set(r.matches), checked: r.checked });
        })
        .catch(() => {
          if (!cancelled) setHits(null);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [id, query, status, state.version]);

  // where: 'head' | 'tail' | 'index' | 'after'; extra: { index } or { afterId }. Rejects on failure.
  const insert = useCallback(
    async (songId, where, extra = {}) => {
      setNotice('');
      const label =
        where === 'head' ? 'prepend()' : where === 'tail' ? 'append()' : where === 'index' ? `insertAt(${extra.index})` : `insertAfter(#${extra.afterId})`;
      const reply = await api.post(`/api/playlists/${currentId.current}/nodes`, { songId, where, ...extra });
      apply(reply, label);
    },
    [apply]
  );

  // afterId null moves the node to the head. orderedNodes is the dropped order, shown at once.
  const move = useCallback(
    async (nodeId, afterId, orderedNodes) => {
      setNotice('');
      if (orderedNodes) setState((s) => ({ ...s, nodes: orderedNodes }));
      const label = afterId === null ? `moveToHead(#${nodeId})` : `moveAfter(#${nodeId}, #${afterId})`;
      try {
        apply(await api.patch(`/api/playlists/${currentId.current}/nodes/${nodeId}/move`, { afterId }), label);
      } catch (e) {
        setNotice(e.message);
        await reload(); // put the screen back to what the server holds
      }
    },
    [apply, reload]
  );

  const remove = useCallback(
    async (nodeId) => {
      setNotice('');
      try {
        apply(await api.del(`/api/playlists/${currentId.current}/nodes/${nodeId}`), `remove(#${nodeId})`);
      } catch (e) {
        setNotice(e.message);
      }
    },
    [apply]
  );

  const sort = useCallback(
    async (by, dir) => {
      setNotice('');
      try {
        apply(await api.post(`/api/playlists/${currentId.current}/sort`, { by, dir }), `mergeSort(${by}, ${dir})`);
      } catch (e) {
        setNotice(e.message);
      }
    },
    [apply]
  );

  // rejects on failure, so the header can show the message beside its field
  const rename = useCallback(
    async (name) => {
      apply(await api.patch(`/api/playlists/${currentId.current}`, { name }), null);
    },
    [apply]
  );

  // the playlist picture: also rejects on failure, so the dialog can show the message
  const setCover = useCallback(
    async (file) => {
      const form = new FormData();
      form.append('image', file);
      apply(await api.put(`/api/playlists/${currentId.current}/cover`, form), null);
    },
    [apply]
  );
  const removeCover = useCallback(async () => {
    apply(await api.del(`/api/playlists/${currentId.current}/cover`), null);
  }, [apply]);

  return {
    playlist: state.playlist,
    nodes: state.nodes,
    op: state.op,
    status,
    error,
    notice,
    dismissNotice: () => setNotice(''),
    query,
    setQuery,
    hits,
    insert,
    move,
    remove,
    sort,
    rename,
    setCover,
    removeCover,
  };
}
