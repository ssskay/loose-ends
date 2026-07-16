# Chrome Web Store — what goes where

Everything in this folder maps to one dashboard field. Copy text from
`../listing-copy.md`. Dashboard: https://chrome.google.com/webstore/devconsole

| Dashboard field | File / source |
|---|---|
| **Package** (New item → upload) | `loose-ends-chrome-1.0.0.zip` |
| **Store icon** (128×128) | `store-icon-128.png` |
| **Screenshots** (1280×800, in this order) | `screenshot-01-topics-1280x800.png` → `screenshot-02-todos-1280x800.png` → `screenshot-03-windows-1280x800.png` |
| **Small promo tile** (440×280, optional) | `promo-small-440x280.png` |
| Description, summary, category | `../listing-copy.md` §top |
| Privacy tab: single purpose + permission justifications + "no data collected" + policy URL | `../listing-copy.md` §Privacy |
| Homepage / support URLs | `../listing-copy.md` §Additional fields |

Screenshots were captured from the real v1.0.0 package (this zip) rendered
headlessly on the synthetic demo fixture from `demo/make_demo.py` — no real
tabs, no real notes. Regenerate after UI changes: rebuild the zip
(`extension/pack-chrome.sh`), then re-run the capture harness.

Submit → confirmation email arrives; review is typically hours–days.
