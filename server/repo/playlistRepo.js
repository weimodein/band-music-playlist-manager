// Loads and saves playlists. The database holds the linked list's pointers
// (head_node_id, tail_node_id, prev_id, next_id), so a playlist is rebuilt by
// following next_id from the head, never by sorting on a position.

const { getDb } = require('../db');
const { Node, DoublyLinkedList } = require('../ds/DoublyLinkedList');

function songOf(row) {
  return { id: row.song_id, title: row.title, band: row.band, filePath: row.file_path };
}

function createPlaylist(userId, name) {
  const info = getDb()
    .prepare('INSERT INTO playlists (user_id, name) VALUES (?, ?)')
    .run(userId, name);
  return Number(info.lastInsertRowid);
}

// Inserts an unlinked row and returns a Node carrying its real id.
// The list operation and save() then link it.
function createNode(playlistId, songId) {
  const db = getDb();
  const song = db.prepare('SELECT id AS song_id, title, band, file_path FROM songs WHERE id = ?').get(songId);
  if (!song) throw new Error(`createNode: song ${songId} not found`);
  const info = db
    .prepare('INSERT INTO playlist_nodes (playlist_id, song_id) VALUES (?, ?)')
    .run(playlistId, songId);
  return new Node(Number(info.lastInsertRowid), songOf(song));
}

// Start at head_node_id and follow next_id. O(n).
function load(playlistId) {
  const db = getDb();
  const playlist = db
    .prepare('SELECT head_node_id, tail_node_id FROM playlists WHERE id = ?')
    .get(playlistId);
  if (!playlist) return null;

  const rows = db
    .prepare(
      `SELECT n.id, n.prev_id, n.next_id, s.id AS song_id, s.title, s.band, s.file_path
       FROM playlist_nodes n JOIN songs s ON s.id = n.song_id
       WHERE n.playlist_id = ?`
    )
    .all(playlistId);
  const byId = new Map(rows.map((r) => [r.id, r]));

  const list = new DoublyLinkedList();
  let expectedPrev = null;
  for (let id = playlist.head_node_id; id !== null; ) {
    const row = byId.get(id);
    if (!row) throw new Error(`load: playlist ${playlistId} points at missing node ${id}`);
    if (row.prev_id !== expectedPrev) {
      throw new Error(`load: node ${id} has prev_id ${row.prev_id}, expected ${expectedPrev}`);
    }
    if (list.size >= rows.length) throw new Error(`load: playlist ${playlistId} loops at node ${id}`);
    list.append(new Node(row.id, songOf(row)));
    expectedPrev = id;
    id = row.next_id;
  }
  if (list.size !== rows.length) {
    throw new Error(`load: playlist ${playlistId} reaches ${list.size} of ${rows.length} node rows`);
  }
  const tailId = list.tail === null ? null : list.tail.id;
  if (tailId !== playlist.tail_node_id) {
    throw new Error(`load: tail_node_id is ${playlist.tail_node_id}, the walk ends at ${tailId}`);
  }
  list.validate();
  return list;
}

// Writes only what an operation touched, plus the playlist's head and tail,
// in one transaction. A touched id that is no longer in the list was removed.
function save(playlistId, list, touched) {
  const db = getDb();
  const update = db.prepare('UPDATE playlist_nodes SET prev_id = ?, next_id = ? WHERE id = ? AND playlist_id = ?');
  const remove = db.prepare('DELETE FROM playlist_nodes WHERE id = ? AND playlist_id = ?');
  const setEnds = db.prepare('UPDATE playlists SET head_node_id = ?, tail_node_id = ? WHERE id = ?');

  db.transaction(() => {
    if (touched.size > 0) {
      const inList = new Map();
      for (const node of list) inList.set(node.id, node);
      for (const id of touched) {
        const node = inList.get(id);
        if (node) update.run(node.prev ? node.prev.id : null, node.next ? node.next.id : null, id, playlistId);
        else remove.run(id, playlistId);
      }
    }
    setEnds.run(list.head ? list.head.id : null, list.tail ? list.tail.id : null, playlistId);
  })();
}

// Unlinks every node that uses the song, in every playlist, then deletes the song.
// Returns the song's file_path so the caller can delete the file, or null if there was no such song.
function deleteSong(songId) {
  const db = getDb();
  return db.transaction(() => {
    const song = db.prepare('SELECT file_path FROM songs WHERE id = ?').get(songId);
    if (!song) return null;
    const playlistIds = db
      .prepare('SELECT DISTINCT playlist_id FROM playlist_nodes WHERE song_id = ?')
      .all(songId)
      .map((r) => r.playlist_id);
    for (const playlistId of playlistIds) {
      const list = load(playlistId);
      const doomed = Array.from(list).filter((n) => n.song.id === songId).map((n) => n.id);
      const touched = new Set();
      for (const nodeId of doomed) {
        for (const id of list.remove(nodeId).touched) touched.add(id);
      }
      save(playlistId, list, touched);
    }
    db.prepare('DELETE FROM songs WHERE id = ?').run(songId);
    return song.file_path;
  })();
}

module.exports = { createPlaylist, createNode, load, save, deleteSong };
