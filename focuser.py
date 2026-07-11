"""Focus a Safari tab — bring its window forward and select it.

This is NON-destructive: it changes which tab/window is frontmost, nothing
more. It's the "let me actually go look at this loose end" click. Kept in its
own module so closer.py stays the single destructive surface; focusing never
closes anything and doesn't need a confirm gate (it's instantly reversible —
you just click another tab).

A tab is targeted by (window_id, tab_index) rather than URL, because napped
tabs have no URL and a URL can be open more than once. tab_index is the 1-based
position we captured during extraction.
"""

import subprocess

from applog import logger


def _run(script):
    proc = subprocess.run(
        ["osascript", "-"], input=script, capture_output=True, text=True, timeout=30,
    )
    if proc.returncode != 0:
        raise RuntimeError((proc.stderr or "osascript focus failed").strip())
    return proc.stdout


def focus_tab(window_id, tab_index):
    logger.info("focus: window=%s tab=%s", window_id, tab_index)
    wid = str(window_id).replace("\\", "\\\\").replace('"', '\\"')
    ti = int(tab_index)
    script = f'''
tell application "Safari"
    repeat with w in (every window)
        try
            if ((id of w) as text) is "{wid}" then
                try
                    set current tab of w to tab {ti} of w
                end try
                set index of w to 1
            end if
        end try
    end repeat
    activate
end tell
'''
    _run(script)
    return {"focused": True, "window_id": window_id, "tab_index": tab_index}
