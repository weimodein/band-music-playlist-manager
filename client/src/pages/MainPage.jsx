import { useCallback, useEffect, useState } from 'react';
import { matchPath, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { usePlaylist } from '../hooks/usePlaylist';
import Sidebar from '../components/Sidebar';
import PlaylistHeader from '../components/PlaylistHeader';
import Toolbar from '../components/Toolbar';
import TrackList from '../components/TrackList';
import ListVisualizer from '../components/ListVisualizer';
import PlayerBar from '../components/PlayerBar';
import { PlayerProvider } from '../context/PlayerContext';
import AddSongDialog from '../components/AddSongDialog';
import { CloseIcon } from '../components/icons';

export default function MainPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [playlists, setPlaylists] = useState(null); // null while loading
  const [loadError, setLoadError] = useState('');
  const [adding, setAdding] = useState(false);

  const urlId = matchPath('/playlists/:id', pathname)?.params.id;
  const requestedId = urlId ? Number(urlId) : null;
  const activeId = playlists && playlists.some((p) => p.id === requestedId) ? requestedId : null;

  useEffect(() => {
    api
      .get('/api/playlists')
      .then(setPlaylists)
      .catch((e) => {
        setLoadError(e.message);
        setPlaylists([]);
      });
  }, []);

  // `/`, or a playlist that is gone, leads to the first playlist
  useEffect(() => {
    if (!playlists || activeId !== null) return;
    if (playlists.length > 0) navigate(`/playlists/${playlists[0].id}`, { replace: true });
    else if (pathname !== '/') navigate('/', { replace: true });
  }, [playlists, activeId, pathname, navigate]);

  const list = usePlaylist(activeId);
  const { playlist } = list;

  // keep the sidebar's name and count in step with the open playlist
  useEffect(() => {
    if (!playlist) return;
    setPlaylists((all) =>
      all &&
        all.map((p) =>
          p.id === playlist.id && (p.name !== playlist.name || p.size !== playlist.size || p.coverUrl !== playlist.coverUrl)
            ? { ...p, name: playlist.name, size: playlist.size, coverUrl: playlist.coverUrl }
            : p
        )
    );
  }, [playlist]);

  const createPlaylist = useCallback(
    async (name) => {
      const reply = await api.post('/api/playlists', { name });
      setPlaylists((all) => [...(all ?? []), { id: reply.playlist.id, name: reply.playlist.name, size: 0, coverUrl: null }]);
      navigate(`/playlists/${reply.playlist.id}`);
    },
    [navigate]
  );

  async function deletePlaylist() {
    await api.del(`/api/playlists/${activeId}`);
    const rest = playlists.filter((p) => p.id !== activeId);
    setPlaylists(rest);
    navigate(rest.length ? `/playlists/${rest[0].id}` : '/', { replace: true });
  }

  return (
    <div className="flex min-h-screen flex-col bg-bg text-text md:flex-row">
      <Sidebar playlists={playlists} activeId={activeId} user={user} onCreate={createPlaylist} onLogout={logout} />

      <main className="flex min-w-0 flex-1 flex-col gap-5 px-4 py-7 sm:px-8">
        {loadError && (
          <p role="alert" className="text-sm font-medium text-danger">
            {loadError}
          </p>
        )}

        {playlists && playlists.length === 0 && !loadError && (
          <div className="m-auto flex max-w-sm flex-col items-center gap-2 text-center">
            <h1 className="font-display text-2xl font-bold">Make your first playlist</h1>
            <p className="text-sm text-muted">
              Use “New playlist” in the sidebar. Each playlist is a doubly linked list you can watch as you edit it.
            </p>
          </div>
        )}

        {list.status === 'loading' && (
          <p className="text-sm text-muted" role="status">
            Loading playlist…
          </p>
        )}
        {list.status === 'error' && (
          <p role="alert" className="text-sm font-medium text-danger">
            {list.error}
          </p>
        )}

        {playlist && list.status === 'ready' && (
          <PlayerProvider playlistId={playlist.id} nodes={list.nodes}>
            <PlaylistHeader
              playlist={playlist}
              nodes={list.nodes}
              onRename={list.rename}
              onDelete={deletePlaylist}
              onSetCover={list.setCover}
              onRemoveCover={list.removeCover}
            />
            <Toolbar
              query={list.query}
              onQuery={list.setQuery}
              hits={list.hits}
              size={playlist.size}
              onSort={list.sort}
              onAdd={() => setAdding(true)}
            />
            {list.notice && (
              <div
                role="alert"
                className="flex items-center justify-between gap-3 rounded-ctl border border-danger px-4 py-2 text-sm font-medium text-danger"
              >
                <span>{list.notice}</span>
                <button
                  type="button"
                  onClick={list.dismissNotice}
                  aria-label="Dismiss message"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-active"
                >
                  <CloseIcon size={16} />
                </button>
              </div>
            )}
            <TrackList
              nodes={list.nodes}
              query={list.query}
              hits={list.hits}
              onMove={list.move}
              onRemove={list.remove}
              onAdd={() => setAdding(true)}
            />
            <ListVisualizer playlist={playlist} nodes={list.nodes} op={list.op} hits={list.hits} />
            <AddSongDialog open={adding} onClose={() => setAdding(false)} nodes={list.nodes} onInsert={list.insert} />
            <PlayerBar />
          </PlayerProvider>
        )}
      </main>
    </div>
  );
}
