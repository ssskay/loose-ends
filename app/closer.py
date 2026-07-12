"""The ONLY module that changes Safari state — and only ever on an explicit,
confirmed, user-initiated request routed through serve.py's /api/close.

Hard rule, by spec: the machine never closes anything except a user-clicked,
confirmed close. There is no background path into this file. Every function
logs before it acts. `confirm=True` is enforced one layer up (serve.py) AND
re-asserted here, belt and suspenders.

Close targets:
  * a whole window (by Safari window id) — the by-window "safe to close" flow
  * duplicate tabs of a URL, keeping one — the duplicates panel
  * a single tab (by URL) — closing one loose end at a time
"""

import subprocess

from .applog import logger


class CloseRefused(Exception):
    """Raised if a close is attempted without explicit confirmation."""


def _run(script):
    proc = subprocess.run(
        ["osascript", "-"],
        input=script,
        capture_output=True,
        text=True,
        timeout=30,
    )
    if proc.returncode != 0:
        raise RuntimeError((proc.stderr or "osascript close failed").strip())
    return proc.stdout


def _as_str(url):
    # Escape for embedding inside an AppleScript double-quoted string.
    return url.replace("\\", "\\\\").replace('"', '\\"')


def close_window(window_id, confirm=False):
    if confirm is not True:
        raise CloseRefused("close_window requires confirm=True")
    logger.info("CLOSE window id=%s (confirmed)", window_id)
    wid = _as_str(str(window_id))
    script = f'''
tell application "Safari"
    set target to missing value
    repeat with w in (every window)
        try
            if ((id of w) as text) is "{wid}" then set target to w
        end try
    end repeat
    if target is not missing value then close target
end tell
'''
    _run(script)
    logger.info("CLOSE window id=%s done", window_id)
    return {"closed": "window", "window_id": window_id}


def close_duplicates(url, confirm=False):
    """Close every tab whose URL matches `url`, keeping the first one."""
    if confirm is not True:
        raise CloseRefused("close_duplicates requires confirm=True")
    logger.info("CLOSE duplicates url=%r (confirmed, keep one)", url[:120])
    u = _as_str(url)
    # Two-pass: collect the extras, then close them, so we don't mutate the
    # list we're iterating.
    script = f'''
tell application "Safari"
    set seenOne to false
    set toClose to {{}}
    repeat with w in (every window)
        repeat with t in (every tab of w)
            try
                if (URL of t) is "{u}" then
                    if seenOne then
                        set end of toClose to t
                    else
                        set seenOne to true
                    end if
                end if
            end try
        end repeat
    end repeat
    set n to 0
    repeat with tc in toClose
        try
            close tc
            set n to n + 1
        end try
    end repeat
    return n as text
end tell
'''
    out = _run(script).strip()
    closed = int(out) if out.isdigit() else 0
    logger.info("CLOSE duplicates url=%r closed=%d", url[:120], closed)
    return {"closed": "duplicates", "count": closed}


def close_tab(url, confirm=False):
    """Close the first tab matching `url`."""
    if confirm is not True:
        raise CloseRefused("close_tab requires confirm=True")
    logger.info("CLOSE tab url=%r (confirmed)", url[:120])
    u = _as_str(url)
    script = f'''
tell application "Safari"
    set target to missing value
    repeat with w in (every window)
        repeat with t in (every tab of w)
            try
                if (URL of t) is "{u}" and target is missing value then set target to t
            end try
        end repeat
    end repeat
    if target is not missing value then close target
end tell
'''
    _run(script)
    logger.info("CLOSE tab url=%r done", url[:120])
    return {"closed": "tab", "url": url}
