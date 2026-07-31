#!/usr/bin/env python3
"""Loose Ends server — Python 3 stdlib only, no build step, no deps.

Run:  python3 serve.py   (then open http://localhost:8765)

Endpoints:
  GET  /                -> the dashboard (index.html)
  GET  /api/tabs        -> live read-only extract + stored notes/verdicts,
                           clustered by topic, with homepages/localhost/dupes
  POST /api/note        -> {url, title, note}
  POST /api/verdict     -> {url, title, verdict, date?}
  POST /api/split       -> {seed, key}
  POST /api/unsplit     -> {seed, key}   (unmake a remembered split)
  POST /api/close       -> {type: window|dupes|tab, confirm:true, ...}
  GET  /api/done-log    -> archived "done" entries

The close endpoint is the ONLY thing that mutates Safari, and it refuses
anything without confirm=true. Everything else is look-don't-touch.
"""

import json
import os
import socketserver
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from . import REPO_ROOT, closer, focuser, store
from .applog import logger
from .brief import build_brief
from .clustering import cluster_tabs, titleize
from .extractor import SafariUnavailable, extract_tabs
from .keys import (
    classify_category, homepage_label, is_missing_url, localhost_port,
    media_label, registered_domain, search_query, tab_key,
)

# index.html lives at the repo root, not inside this package.
HERE = REPO_ROOT
PORT = int(os.environ.get("LOOSE_ENDS_PORT", "8765"))


def is_settled(tab):
    """Per-verdict "safe to close" rule — the one definition of settled.

    MIRRORED in index.html's isSettled(); the two MUST stay in lockstep.
    If you change the rule here, change it there (search "MIRRORS is_settled").

      done / let go : settled on the verdict alone (no note needed)
      read          : settled on the verdict alone — a read-later needs no essay
      dated         : settled once a date is set — the date IS the note
      do            : still needs a note — an action without a what is a trap
      (no verdict)  : never settled

    `tab` is a dict with note / verdict / verdict_date keys.
    """
    v = tab.get("verdict", "")
    if v in ("done", "let go", "read"):
        return True
    if v == "dated":
        return bool((tab.get("verdict_date") or "").strip())
    if v == "do":
        return bool((tab.get("note") or "").strip())
    return False


def build_payload(conn):
    """Assemble the whole dashboard state from a fresh read-only extract."""
    raw_tabs = extract_tabs()

    tabs = {}          # key -> tab dict
    order = []         # preserve first-seen order
    dup_index = {}     # url_hash -> [keys]

    for rt in raw_tabs:
        url = rt.get("url", "")
        title = rt.get("title", "")
        key, uh, th = tab_key(url, title)
        if key is None:
            continue  # a tab with neither url nor title (shouldn't happen)

        st = store.get_state(conn, url, title)
        if key not in tabs:
            order.append(key)
            tabs[key] = {
                "key": key,
                "url": "" if is_missing_url(url) else url,
                "title": title,
                "url_missing": is_missing_url(url),
                "window_index": rt.get("window_index"),
                "window_id": rt.get("window_id"),
                "tab_index": rt.get("tab_index"),
                "is_current": rt.get("is_current", False),
                "note": st["note"],
                "verdict": st["verdict"],
                "verdict_date": st["verdict_date"],
                "category": classify_category(url),
                "domain": registered_domain(url),
                "homepage_label": homepage_label(url),
                "localhost_port": localhost_port(url),
                "search_query": search_query(url),
                "media_label": media_label(url),
            }
            if uh:
                dup_index.setdefault(uh, []).append(key)
        else:
            # Same tab open twice (same url) -> counts toward duplicates.
            if uh:
                dup_index.setdefault(uh, []).append(key)

    tab_list = [tabs[k] for k in order]

    # Windows: index/id + which tab keys live there + safe-to-close state.
    windows = {}
    for t in tab_list:
        wid = t["window_id"]
        w = windows.setdefault(wid, {
            "window_id": wid,
            "window_index": t["window_index"],
            "tab_keys": [],
        })
        w["tab_keys"].append(t["key"])

    window_list = []
    for w in windows.values():
        wtabs = [tabs[k] for k in w["tab_keys"]]
        w["safe_to_close"] = len(wtabs) > 0 and all(is_settled(t) for t in wtabs)
        window_list.append(w)
    window_list.sort(key=lambda w: (w["window_index"] is None, w["window_index"]))

    # Homepages / localhost are ambient — pull them out of topic clustering so
    # they don't seed noise. Duplicates are informational (real dupes only).
    homepage_keys = [t["key"] for t in tab_list if t["homepage_label"]]
    localhost_tabs = [
        {"key": t["key"], "port": t["localhost_port"]}
        for t in tab_list if t["localhost_port"]
    ]
    homepage_set = set(homepage_keys)
    localhost_set = {lt["key"] for lt in localhost_tabs}

    # Searches and media are ambient too — the typed query / "watch this" IS the
    # intent, so they're set aside from topic clustering (no note needed). Assign
    # each tab to exactly one bucket, earliest wins, so nothing double-lists.
    search_keys = [t["key"] for t in tab_list
                   if t["search_query"]
                   and t["key"] not in homepage_set and t["key"] not in localhost_set]
    search_set = set(search_keys)
    media_keys = [t["key"] for t in tab_list
                  if t["media_label"]
                  and t["key"] not in homepage_set and t["key"] not in localhost_set
                  and t["key"] not in search_set]
    media_set = set(media_keys)

    duplicates = []
    for uh, ks in dup_index.items():
        if len(ks) >= 2:
            first = tabs[ks[0]]
            duplicates.append({
                "url": first["url"],
                "title": first["title"],
                "keys": ks,
                "count": len(ks),
            })
    duplicates.sort(key=lambda d: -d["count"])

    # Topic clustering runs over everything that isn't ambient homepage/local.
    clusterable = [t for t in tab_list
                   if t["key"] not in homepage_set and t["key"] not in localhost_set
                   and t["key"] not in search_set and t["key"] not in media_set]
    clusters, unclustered = cluster_tabs(clusterable, splits=store.get_splits(conn))

    # Remembered splits, for the review/unmake panel. Overlay the live title
    # when the split tab is still open; fall back to the stored title or key.
    splits = []
    for s in store.get_splits_list(conn):
        live = tabs.get(s["tab_key"])
        title = (live["title"] if live else "") or s["title"] or s["tab_key"]
        splits.append({
            "seed_label": s["seed_label"],
            "seed_titleized": titleize(s["seed_label"]),
            "tab_key": s["tab_key"],
            "title": title,
            "present": live is not None,
        })

    return {
        "counts": {"windows": len(window_list), "tabs": len(tab_list)},
        "tabs": tabs,
        "tab_order": order,
        "windows": window_list,
        "clusters": clusters,
        "unclustered": unclustered,
        "splits": splits,
        "groups": {
            "homepages": homepage_keys,
            "localhost": localhost_tabs,
            "duplicates": duplicates,
            "searches": search_keys,
            "media": media_keys,
        },
    }


class Handler(BaseHTTPRequestHandler):
    server_version = "LooseEnds/0"

    # quieter access log — our own logger carries the meaningful lines
    def log_message(self, fmt, *args):
        return

    def _send_json(self, obj, status=200):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send_file(self, path, content_type):
        with open(path, "rb") as f:
            body = f.read()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send_text(self, text, content_type, status=200):
        body = text.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self):
        length = int(self.headers.get("Content-Length", 0) or 0)
        if not length:
            return {}
        raw = self.rfile.read(length)
        try:
            return json.loads(raw.decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            return {}

    # -- GET ---------------------------------------------------------------
    def do_GET(self):
        path = urlparse(self.path).path
        if path in ("/", "/index.html"):
            return self._send_file(os.path.join(HERE, "index.html"), "text/html; charset=utf-8")
        if path == "/api/tabs":
            conn = store.connect()
            try:
                payload = build_payload(conn)
                return self._send_json(payload)
            except SafariUnavailable as e:
                logger.info("extract failed: %s", e)
                return self._send_json({
                    "error": "safari_unavailable",
                    "detail": str(e),
                }, status=200)
            finally:
                conn.close()
        if path == "/api/done-log":
            conn = store.connect()
            try:
                return self._send_json({"entries": store.done_log(conn)})
            finally:
                conn.close()
        if path == "/api/brief":
            return self._handle_brief(urlparse(self.path).query)
        return self._send_json({"error": "not_found"}, status=404)

    def _handle_brief(self, query):
        """GET /api/brief?cluster=<id> -> a markdown brief of that cluster.

        Pure text: build_brief turns the cluster's tabs + their stored
        notes/verdicts/dates into markdown to paste into any AI. No LLM, no
        network — the AI stays outside Loose Ends.
        """
        cid = (parse_qs(query).get("cluster", [""])[0]) or ""
        if not cid:
            return self._send_json({"error": "cluster required"}, status=400)
        conn = store.connect()
        try:
            payload = build_payload(conn)
        except SafariUnavailable as e:
            logger.info("brief extract failed: %s", e)
            return self._send_json({"error": "safari_unavailable", "detail": str(e)},
                                   status=503)
        finally:
            conn.close()
        cluster = next((c for c in payload["clusters"] if c["id"] == cid), None)
        if cluster is None:
            return self._send_json({"error": "cluster_not_found"}, status=404)
        tabs = [payload["tabs"][k] for k in cluster["tab_keys"] if k in payload["tabs"]]
        md = build_brief(cluster["label"], tabs)
        logger.info("brief: cluster=%s tabs=%d", cid, len(tabs))
        return self._send_text(md, "text/markdown; charset=utf-8")

    # -- POST --------------------------------------------------------------
    def do_POST(self):
        path = urlparse(self.path).path
        data = self._read_json()
        conn = store.connect()
        try:
            if path == "/api/note":
                key = store.set_note(conn, data.get("url", ""), data.get("title", ""),
                                     data.get("note", ""))
                return self._send_json({"ok": True, "key": key})

            if path == "/api/verdict":
                try:
                    key = store.set_verdict(
                        conn, data.get("url", ""), data.get("title", ""),
                        data.get("verdict", ""), data.get("date", ""),
                    )
                except ValueError as e:
                    return self._send_json({"error": str(e)}, status=400)
                return self._send_json({"ok": True, "key": key})

            if path == "/api/split":
                seed = (data.get("seed") or "").strip()
                key = (data.get("key") or "").strip()
                if not seed or not key:
                    return self._send_json({"error": "seed and key required"}, status=400)
                store.add_split(conn, seed, key)
                return self._send_json({"ok": True})

            if path == "/api/unsplit":
                seed = (data.get("seed") or "").strip()
                key = (data.get("key") or "").strip()
                if not seed or not key:
                    return self._send_json({"error": "seed and key required"}, status=400)
                store.remove_split(conn, seed, key)
                return self._send_json({"ok": True})

            if path == "/api/focus":
                wid = data.get("window_id")
                ti = data.get("tab_index")
                if wid is None or ti is None:
                    return self._send_json({"error": "window_id and tab_index required"}, status=400)
                try:
                    res = focuser.focus_tab(wid, ti, data.get("url", ""), data.get("title", ""))
                    return self._send_json({"ok": True, "result": res})
                except Exception as e:
                    logger.info("focus ERROR: %s", e)
                    return self._send_json({"error": "focus_failed", "detail": str(e)}, status=500)

            if path == "/api/close":
                return self._handle_close(data)

            return self._send_json({"error": "not_found"}, status=404)
        finally:
            conn.close()

    def _handle_close(self, data):
        # The hard gate: nothing here runs without explicit confirm=true.
        if data.get("confirm") is not True:
            logger.info("close REFUSED (no confirm): %r", {k: data.get(k) for k in ("type",)})
            return self._send_json({"error": "confirm_required"}, status=400)
        ctype = data.get("type")
        try:
            if ctype == "window":
                res = closer.close_window(data.get("window_id"), confirm=True)
            elif ctype == "dupes":
                res = closer.close_duplicates(data.get("url", ""), confirm=True)
            elif ctype == "tab":
                res = closer.close_tab(data.get("url", ""), confirm=True)
            else:
                return self._send_json({"error": "unknown close type"}, status=400)
            return self._send_json({"ok": True, "result": res})
        except closer.CloseRefused as e:
            return self._send_json({"error": str(e)}, status=400)
        except Exception as e:  # AppleScript failure, Safari gone, etc.
            logger.info("close ERROR type=%s: %s", ctype, e)
            return self._send_json({"error": "close_failed", "detail": str(e)}, status=500)


class Server(ThreadingHTTPServer):
    """ThreadingHTTPServer minus the reverse-DNS lookup at bind time.

    http.server's server_bind() calls socket.getfqdn() on the bind address.
    That's a reverse DNS query, and on a host without working reverse DNS it
    blocks for tens of seconds *before* the socket ever accepts a connection —
    so `python3 serve.py` looks hung. We bind to 127.0.0.1 and never read
    server_name, so there is nothing to look up.
    """

    def server_bind(self):
        socketserver.TCPServer.server_bind(self)
        host, port = self.server_address[:2]
        self.server_name = str(host)
        self.server_port = port


def main():
    # Ensure the DB/schema exist up front.
    store.connect().close()
    logger.info("Loose Ends server starting on http://localhost:%d", PORT)
    httpd = Server(("127.0.0.1", PORT), Handler)
    print(f"\n  Loose Ends -> http://localhost:{PORT}\n  (Ctrl-C to stop)\n")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        logger.info("Loose Ends server stopped")
        print("\n  stopped.\n")


if __name__ == "__main__":
    main()
