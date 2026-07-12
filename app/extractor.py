"""Read-only Safari extractor via osascript.

This module NEVER changes Safari state. It runs one AppleScript that walks
every window and every tab and prints title/URL/window-index/window-id. That's
the whole contract: look, don't touch. (Closing lives in closer.py and only
ever runs on an explicit, confirmed user request.)

Output from AppleScript is delimited with ASCII unit/record separators so we
don't have to escape titles or fight with quoting.
"""

import subprocess

from .applog import logger

_FS = "\x1f"  # field separator
_RS = "\x1e"  # record separator

_EXTRACT_SCRIPT = f'''
set FS to (ASCII character 31)
set RS to (ASCII character 30)
set out to ""
tell application "Safari"
    repeat with w in (every window)
        set wid to "?"
        set widx to "?"
        try
            set wid to (id of w) as text
        end try
        try
            set widx to (index of w) as text
        end try
        set curIdx to -1
        try
            set curIdx to (index of current tab of w)
        end try
        try
            set ti to 0
            repeat with t in (every tab of w)
                set ti to ti + 1
                set isCur to "0"
                if ti is curIdx then set isCur to "1"
                set theTitle to ""
                try
                    set theTitle to (name of t) as text
                end try
                set theURL to ""
                try
                    set theU to URL of t
                    if theU is not missing value then set theURL to theU as text
                end try
                set out to out & widx & FS & wid & FS & (ti as text) & FS & isCur & FS & theTitle & FS & theURL & RS
            end repeat
        end try
    end repeat
end tell
return out
'''


class SafariUnavailable(Exception):
    """Raised when we couldn't talk to Safari (not running, or no Automation
    permission granted yet). The server turns this into a friendly walkthrough
    rather than a stack trace."""


def _run_osascript(script):
    try:
        proc = subprocess.run(
            ["osascript", "-"],
            input=script,
            capture_output=True,
            text=True,
            timeout=30,
        )
    except FileNotFoundError as e:  # osascript missing => not macOS
        raise SafariUnavailable("osascript not found (are you on macOS?)") from e
    except subprocess.TimeoutExpired as e:
        raise SafariUnavailable("Safari did not respond within 30s") from e
    if proc.returncode != 0:
        raise SafariUnavailable((proc.stderr or "osascript failed").strip())
    return proc.stdout


def parse_extract_output(raw):
    """Parse the delimited osascript output into a list of tab dicts.

    Kept separate from _run_osascript so it's testable without Safari.
    """
    tabs = []
    if not raw:
        return tabs
    for record in raw.split(_RS):
        if not record.strip():
            continue
        parts = record.split(_FS)
        if len(parts) < 6:
            continue
        widx, wid, tab_idx, is_cur, title, url = parts[:6]
        try:
            window_index = int(widx)
        except (TypeError, ValueError):
            window_index = None
        try:
            tab_index = int(tab_idx)
        except (TypeError, ValueError):
            tab_index = None
        tabs.append({
            "window_index": window_index,
            "window_id": wid.strip() or None,
            "tab_index": tab_index,
            "is_current": is_cur.strip() == "1",
            "title": title,
            "url": url,
        })
    return tabs


def extract_tabs():
    """Return a list of {window_index, window_id, title, url} for every open
    Safari tab. Raises SafariUnavailable on any failure."""
    raw = _run_osascript(_EXTRACT_SCRIPT)
    tabs = parse_extract_output(raw)
    logger.info("extract: %d tabs across Safari windows", len(tabs))
    return tabs
