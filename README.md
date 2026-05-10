# Humble Bundle Steam Info

A small Chrome extension that adds a **Steam store link** and **Steam review rating** beneath each game on Humble Bundle's bundle pages.

For example, on a page like
`https://www.humblebundle.com/games/fore-golf-games-bundle-games`
each game tile (e.g. *4D Golf*) will get a small badge showing:

- **View on Steam** → opens the matching store page in a new tab
- **Overwhelmingly Positive (746)** — the Steam review summary

Games that aren't on Steam show *"Not found on Steam"*.

## Install (unpacked)

1. Unzip the `humble-steam-info` folder somewhere permanent on your computer.
2. Open Chrome and go to `chrome://extensions`.
3. Toggle **Developer mode** on (top right).
4. Click **Load unpacked** and select the `humble-steam-info` folder.
5. Visit a Humble Bundle game-bundle page (e.g.
   <https://www.humblebundle.com/games/speak-to-manager>) — Steam info will appear under each tile after a moment.

## How it works

- A content script runs on `humblebundle.com/games/*` (and `software/*`, `books/*`).
- It scans the page for game tiles and reads each game's name.
- The background service worker calls Steam's public store search
  (`store.steampowered.com/api/storesearch/`) to find the matching `appid`,
  then calls `store.steampowered.com/appreviews/<appid>?json=1` to get the
  review summary.
- Lookups are cached in `chrome.storage.local` for 7 days, so revisits are instant.
- A `MutationObserver` re-scans the page when tiles are added dynamically.

## Files

| File | Purpose |
|------|---------|
| `manifest.json` | MV3 manifest (host permissions for Humble + Steam) |
| `content.js` | Finds tiles, injects the badge UI |
| `background.js` | Steam API calls + caching |
| `styles.css` | Styling for the injected badges |
| `icons/` | Toolbar icons |

## Notes & caveats

- **Name matching is fuzzy.** Steam's storesearch endpoint usually returns the
  right game first, but odd capitalization, subtitles, or DLC bundles can
  occasionally match the wrong app. Pull requests for smarter matching welcome.
- **No official Steam search API.** `storesearch` is an undocumented endpoint
  used by Steam's own website. It works today but isn't guaranteed forever.
- **Selectors may drift.** Humble occasionally changes their bundle page DOM.
  The script tries several known selectors and falls back to a generic
  image-tile pattern; if a layout change breaks it, update `TILE_SELECTORS`
  and the candidates inside `extractName()` in `content.js`.

## Clearing the cache

From the extension's service worker console (open it via
`chrome://extensions` → "service worker" link), run:

```js
chrome.runtime.sendMessage({ type: "clearCache" }, console.log);
```
