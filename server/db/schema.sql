-- Tracklink schema. SQLite stores the linked list's pointers themselves:
-- playlists.head_node_id / tail_node_id and playlist_nodes.prev_id / next_id.
-- There is no position or index column anywhere.

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS songs (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  band TEXT NOT NULL,
  file_path TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS playlists (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  head_node_id INTEGER,
  tail_node_id INTEGER,
  cover_path TEXT -- optional picture: a file name in uploads, like songs.file_path
);

CREATE TABLE IF NOT EXISTS playlist_nodes (
  id INTEGER PRIMARY KEY,
  playlist_id INTEGER NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
  song_id INTEGER NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  prev_id INTEGER,
  next_id INTEGER
);

-- Lookups only: load reads a playlist's rows, deleteSong finds a song's nodes.
CREATE INDEX IF NOT EXISTS nodes_by_playlist ON playlist_nodes(playlist_id);
CREATE INDEX IF NOT EXISTS nodes_by_song ON playlist_nodes(song_id);
