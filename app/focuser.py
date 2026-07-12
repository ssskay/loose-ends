"""Focus a Safari tab — bring its window forward and select it.

This is NON-destructive: it changes which tab/window is frontmost, nothing
more. It's the "let me actually go look at this loose end" click. Kept in its
own module so closer.py stays the single destructive surface; focusing never
closes anything and doesn't need a confirm gate (it's instantly reversible —
you just click another tab).

Two things this has to get right, both learned the hard way:

1. Ordering. `activate` FIRST (make Safari frontmost), THEN `set index of w to
   1` to raise the specific window, THEN select the tab. Raising via `set
   index` silently no-ops if the app isn't already active — which looks exactly
   like "I clicked and nothing happened."

2. Staleness. tab_index is a snapshot from the last extract; on a busy board a
   tab can nap or close between load and click, shifting positions. So we prefer
   to match the target tab by its URL (or, for a napped tab, its title) and only
   fall back to the captured index. That way the click lands on the tab you
   meant even if the board moved under it.
"""

import subprocess

from .applog import logger


def _run(script):
    proc = subprocess.run(
        ["osascript", "-"], input=script, capture_output=True, text=True, timeout=30,
    )
    if proc.returncode != 0:
        raise RuntimeError((proc.stderr or "osascript focus failed").strip())
    return proc.stdout.strip()


def _as_str(s):
    return (s or "").replace("\\", "\\\\").replace('"', '\\"')


def focus_tab(window_id, tab_index, url="", title=""):
    logger.info("focus: window=%s tab=%s", window_id, tab_index)
    try:
        wid = int(str(window_id).strip())
    except (TypeError, ValueError):
        raise RuntimeError(f"bad window id: {window_id!r}")
    try:
        ti = int(tab_index)
    except (TypeError, ValueError):
        ti = 0
    u = _as_str(url)
    t = _as_str(title)
    script = f'''
tell application "Safari"
    activate
    set foundWin to false
    repeat with w in windows
        try
            if (id of w) is {wid} then
                set foundWin to true
                set targetTab to missing value
                if "{u}" is not "" then
                    repeat with tb in tabs of w
                        try
                            if (URL of tb) is "{u}" then set targetTab to tb
                        end try
                    end repeat
                end if
                if targetTab is missing value and "{t}" is not "" then
                    repeat with tb in tabs of w
                        try
                            if (name of tb) is "{t}" then set targetTab to tb
                        end try
                    end repeat
                end if
                if targetTab is missing value and {ti} > 0 then
                    try
                        set targetTab to tab {ti} of w
                    end try
                end if
                if targetTab is not missing value then set current tab of w to targetTab
                set index of w to 1
            end if
        end try
    end repeat
    return foundWin as text
end tell
'''
    found = _run(script) == "true"
    logger.info("focus: window=%s tab=%s found=%s", window_id, tab_index, found)
    return {"focused": found, "window_id": window_id, "tab_index": tab_index}
