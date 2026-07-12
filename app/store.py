"""SQLite store: notes, verdicts, dates, the done-log, and remembered splits.

Keying rule (the whole point): look a tab up by its url-hash first, then fall
back to its title-hash. That's what lets a note written while a tab was awake
still attach after Safari naps it (URL -> missing value, title survives), and
vice-versa. When we find a row by one hash and now know the other, we backfill
so the row stays reachable both ways.
"""

import os
import sqlite3
from datetime import datetime

from . import REPO_ROOT
from .applog import logger
from .keys import tab_key

# Anchored to the repo root, not this module's package dir — every user's
# loose-ends.db stays exactly where it has always lived, next to the code.
DB_PATH = os.path.join(REPO_ROOT, "loose-ends.db")

VALID_VERDICTS = {"", "do", "read", "dated", "done", "let go"}

_SCHEMA = """
CREATE TABLE IF NOT EXISTS tab_state (
    key           TEXT PRIMARY KEY,
    url           TEXT DEFAULT '',
    title         TEXT DEFAULT '',
    url_hash      TEXT,
    title_hash    TEXT,
    note          TEXT DEFAULT '',
    verdict       TEXT DEFAULT '',
    verdict_date  TEXT DEFAULT '',
    updated_at    TEXT
);
CREATE INDEX IF NOT EXISTS idx_tab_url_hash   ON tab_state(url_hash);
CREATE INDEX IF NOT EXISTS idx_tab_title_hash ON tab_state(title_hash);

CREATE TABLE IF NOT EXISTS done_log (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    url      TEXT DEFAULT '',
    title    TEXT DEFAULT '',
    note     TEXT DEFAULT '',
    verdict  TEXT DEFAULT '',
    done_at  TEXT
);

CREATE TABLE IF NOT EXISTS splits (
    seed_label  TEXT,
    tab_key     TEXT,
    PRIMARY KEY (seed_label, tab_key)
);
"""


def _now():
    return datetime.now().isoformat(timespec="seconds")


def connect(db_path=DB_PATH):
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    conn.executescript(_SCHEMA)
    return conn


def _find_row(conn, uh, th):
    """Look up by url-hash first, then title-hash."""
    if uh:
        r = conn.execute("SELECT * FROM tab_state WHERE url_hash = ?", (uh,)).fetchone()
        if r:
            return r
    if th:
        r = conn.execute("SELECT * FROM tab_state WHERE title_hash = ?", (th,)).fetchone()
        if r:
            return r
    return None


def _upsert(conn, url, title, **fields):
    """Insert or update the row for (url, title), backfilling both hashes.

    Returns the row key. `fields` may contain note / verdict / verdict_date.
    """
    pk, uh, th = tab_key(url, title)
    row = _find_row(conn, uh, th)
    now = _now()
    if row is None:
        cols = {
            "key": pk, "url": url or "", "title": title or "",
            "url_hash": uh, "title_hash": th,
            "note": "", "verdict": "", "verdict_date": "",
            "updated_at": now,
        }
        cols.update(fields)
        conn.execute(
            """INSERT INTO tab_state
               (key, url, title, url_hash, title_hash, note, verdict, verdict_date, updated_at)
               VALUES (:key,:url,:title,:url_hash,:title_hash,:note,:verdict,:verdict_date,:updated_at)""",
            cols,
        )
        conn.commit()
        return pk

    # Update in place; backfill hashes/url/title as they become known.
    new_uh = uh or row["url_hash"]
    new_th = th or row["title_hash"]
    new_url = url or row["url"]
    new_title = title or row["title"]
    updates = {
        "url": new_url, "title": new_title,
        "url_hash": new_uh, "title_hash": new_th,
        "updated_at": now,
    }
    updates.update(fields)
    set_clause = ", ".join(f"{k} = :{k}" for k in updates)
    updates["_pk"] = row["key"]
    conn.execute(f"UPDATE tab_state SET {set_clause} WHERE key = :_pk", updates)
    conn.commit()
    return row["key"]


def get_state(conn, url, title):
    """Return {note, verdict, verdict_date} for a tab, or empty defaults."""
    _, uh, th = tab_key(url, title)
    row = _find_row(conn, uh, th)
    if row is None:
        return {"note": "", "verdict": "", "verdict_date": ""}
    return {
        "note": row["note"] or "",
        "verdict": row["verdict"] or "",
        "verdict_date": row["verdict_date"] or "",
    }


def set_note(conn, url, title, note):
    key = _upsert(conn, url, title, note=note or "")
    logger.info("note: key=%s len=%d title=%r", key, len(note or ""), (title or "")[:80])
    return key


def set_verdict(conn, url, title, verdict, verdict_date=""):
    verdict = (verdict or "").strip()
    if verdict not in VALID_VERDICTS:
        raise ValueError(f"invalid verdict: {verdict!r}")
    if verdict != "dated":
        verdict_date = ""
    key = _upsert(conn, url, title, verdict=verdict, verdict_date=verdict_date or "")
    logger.info("verdict: key=%s verdict=%s date=%s title=%r",
                key, verdict or "(cleared)", verdict_date or "-", (title or "")[:80])

    # Checking `done` archives the entry to the done-log. Closing a window
    # never deletes history — the done-log is the "what did I tie off?" record.
    if verdict == "done":
        st = get_state(conn, url, title)
        conn.execute(
            "INSERT INTO done_log (url, title, note, verdict, done_at) VALUES (?,?,?,?,?)",
            (url or "", title or "", st["note"], "done", _now()),
        )
        conn.commit()
        logger.info("done-log: archived title=%r", (title or "")[:80])
    return key


def done_log(conn, limit=500):
    rows = conn.execute(
        "SELECT url, title, note, verdict, done_at FROM done_log ORDER BY id DESC LIMIT ?",
        (limit,),
    ).fetchall()
    return [dict(r) for r in rows]


def add_split(conn, seed_label, tab_key_str):
    conn.execute(
        "INSERT OR IGNORE INTO splits (seed_label, tab_key) VALUES (?, ?)",
        (seed_label, tab_key_str),
    )
    conn.commit()
    logger.info("split: seed=%r tab=%s", seed_label, tab_key_str)


def remove_split(conn, seed_label, tab_key_str):
    conn.execute(
        "DELETE FROM splits WHERE seed_label = ? AND tab_key = ?",
        (seed_label, tab_key_str),
    )
    conn.commit()
    logger.info("unsplit: seed=%r tab=%s", seed_label, tab_key_str)


def get_splits(conn):
    rows = conn.execute("SELECT seed_label, tab_key FROM splits").fetchall()
    return {(r["seed_label"], r["tab_key"]) for r in rows}


def get_splits_list(conn):
    """Remembered splits for the review panel, newest-looking-up title we have.

    Title comes from tab_state if we ever stored one for that key; the live
    payload overlays the currently-open title on top when the tab is still open.
    """
    rows = conn.execute(
        """SELECT s.seed_label AS seed_label, s.tab_key AS tab_key,
                  ts.title AS title
           FROM splits s LEFT JOIN tab_state ts ON ts.key = s.tab_key
           ORDER BY s.seed_label, s.tab_key"""
    ).fetchall()
    return [
        {"seed_label": r["seed_label"], "tab_key": r["tab_key"],
         "title": r["title"] or ""}
        for r in rows
    ]
