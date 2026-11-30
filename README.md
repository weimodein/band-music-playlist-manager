# Tracklink: Band Playlist Manager

Tracklink is a web app for managing band music. After signing in, a user can upload MP3s, build playlists and play them.

It was built for a Data Structures and Algorithms class. Every playlist is a **hand-written doubly linked list**, and the app shows that list live as you use it:

- **The database stores the links, not positions.** SQLite keeps each playlist's `head` and `tail`, and each entry's `prev` and `next`. To load a playlist, the server starts at the head and follows the `next` links.
- **The app shows each change as it happens.** Adding, removing or reordering a song (by drag and drop) changes only the links it needs to. The "Under the hood" panel shows the list as `HEAD ⇄ nodes ⇄ TAIL`, lights up the nodes that changed and gives the operation's Big-O cost.
- **The player follows the links.** Next and previous use each node's `next` and `prev` links, not array positions.

The linked list itself is in [server/ds/DoublyLinkedList.js](server/ds/DoublyLinkedList.js).

## Tech stack

| Part | Tools |
| --- | --- |
| Client | Vite, React, React Router, Tailwind CSS, dnd-kit |
| Server | Node.js, Express, better-sqlite3, express-session, bcrypt, multer |

The repo has two folders, `client/` and `server/`. While the app runs, Vite forwards `/api` and `/uploads` requests to Express on port 3001.

## Requirements

- **Node.js 22 or newer** (it was developed on 22.22), with npm.
- **Git.**
- On Windows, `bcrypt` and `better-sqlite3` normally install from prebuilt binaries. If that install fails, install the "Desktop development with C++" workload from Visual Studio Build Tools, then run the install again.

## 1. Install the dependencies

Clone the repo and install everything with one command:

```bash
git clone https://github.com/weimodein/band-music-playlist-manager.git
cd band-music-playlist-manager
npm run install:all
```

`install:all` installs the root, `server/` and `client/` packages.

## 2. Load the demo data (optional)

```bash
npm run seed
```

The seed creates a demo account with 6 songs and a playlist called "Late Night Drive":

- **Username:** `demo`
- **Password:** `demo1234`

You can run the seed again at any time. Each run resets the demo account to its original state and doesn't touch other accounts.

## 3. Run the app

```bash
npm run dev
```

This starts both parts of the app:

- **Server:** http://localhost:3001 (restarts automatically when you edit server files)
- **Client:** http://localhost:5173

Open **http://localhost:5173** in a browser. Then either sign in with the demo account or register a new account.

If something else is already using port 3001 or 5173, stop that program first. The client's `/api` requests only reach the server on port 3001.

## Configuration (optional)

The app runs without any configuration. To change its defaults, set these environment variables before starting the server:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3001` | Port for the Express server |
| `SESSION_SECRET` | `tracklink-dev-secret` | Secret used to sign sessions. Set your own value outside local development. |
| `TRACKLINK_DB` | `server/tracklink.db` | Path to the SQLite database file |
| `UPLOADS_DIR` | `server/uploads` | Folder for uploaded MP3s and playlist pictures |

The database and its tables are created automatically on the first run.

## Checks

Each check script runs against a temporary database, so it leaves your data alone:

```bash
node server/ds/check.js               # linked list operations
node server/repo/check.js             # saving and loading lists through pointers
node server/routes/check.js           # sign-in and song upload API
node server/routes/check-playlists.js # playlist API
node server/routes/check-covers.js    # playlist pictures
```

## Project layout

```
client/            React app (screens, player, "Under the hood" panel)
server/
  ds/              DoublyLinkedList and its checks
  db/              SQLite connection and table setup
  repo/            Loads and saves playlists by following the pointers
  routes/          Express routes for sign-in, songs and playlists
  seed.js          Demo data
  seed-audio/      MP3s and cover images used by the seed
  uploads/         Files uploaded by users (not tracked by git)
```
