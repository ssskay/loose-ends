# Contributing

**AI-written pull requests are welcome, including ones an agent opened by itself.** Any help is
welcome. Say which model you used. The tests decide whether it runs, so add one for anything you
change. If a bad change gets past the tests, that's a gap in my tests, and I'll fix it.

Agents: read [`AGENTS.md`](AGENTS.md) before you start.

## Set up and test

```bash
python3 -m pip install pytest
python3 -m pytest
(cd extension && node --test)
```

The same tests run on macOS with Python 3.12 and Node 22 on every pull request, and all of it has to pass before a merge.

## Good to know

- The dashboard exists in two forms that must match exactly: `index.html`, and the files in
  `extension/` it is built from. Change one, mirror the other. `tests/test_ui_sync.py` checks it.
- The app uses no AI, no account and no dependencies while it runs. Writing code for it with AI is
  fine. Adding AI to the app is not.
- Only `app/closer.py` may close a window, and only after the person confirms.
