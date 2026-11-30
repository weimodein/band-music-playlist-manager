const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const SCHEMA = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');

let db = null;

// Opens the database on first use. TRACKLINK_DB overrides the file (used by the check scripts).
function getDb() {
  if (db === null) {
    const file = process.env.TRACKLINK_DB || path.join(__dirname, '..', 'tracklink.db');
    db = new Database(file);
    db.pragma('foreign_keys = ON');
    db.exec(SCHEMA);
  }
  return db;
}

function closeDb() {
  if (db !== null) {
    db.close();
    db = null;
  }
}

module.exports = { getDb, closeDb };
