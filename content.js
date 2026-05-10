// content.js — runs on humblebundle.com bundle pages
// Finds each game tile, asks the background script for Steam info,
// and injects a Steam link + review rating beneath the tile.

(() => {
  const PROCESSED_ATTR = "data-hbs-processed";
  const BADGE_CLASS = "hbs-steam-badge";

  // ---------- tile discovery ----------

  // Humble's bundle pages have used several DOM shapes over the years.
  // We try a few selectors, then fall back to a generic "image-box" pattern.
  const TILE_SELECTORS = [
    ".dd-image-box",
    ".tier-item-view",
    "[class*='dd-image-box']",
    "[class*='item-tile']",
    "[class*='ItemTile']",
  ];

  function findTiles(root = document) {
    const found = new Set();
    for (const sel of TILE_SELECTORS) {
      root.querySelectorAll(sel).forEach((el) => found.add(el));
    }
    return Array.from(found);
  }

  // Pull the human-readable game name from a tile.
  function extractName(tile) {
    // Prefer explicit name nodes if present
    const candidates = [
      ".dd-image-box-caption",
      ".dd-image-box-text",
      ".dd-image-box-name",
      ".item-title",
      ".tier-item-title",
      "[class*='item-title']",
      "[class*='ItemTile__name']",
      "[class*='name']",
    ];
    for (const sel of candidates) {
      const el = tile.querySelector(sel);
      if (el && el.textContent && el.textContent.trim()) {
        return cleanName(el.textContent);
      }
    }
    // Fall back to image alt text
    const img = tile.querySelector("img[alt]");
    if (img && img.alt && img.alt.trim()) {
      return cleanName(img.alt);
    }
    // Last resort: the tile's own text content (first line only)
    const txt = (tile.textContent || "").trim().split(/\n/)[0].trim();
    return cleanName(txt);
  }

  function cleanName(s) {
    return s
      .replace(/\s+/g, " ")
      .replace(/^["'\u201c\u2018]+|["'\u201d\u2019]+$/g, "")
      .trim();
  }

  // ---------- UI ----------

  function buildBadge(name) {
    const wrap = document.createElement("div");
    wrap.className = BADGE_CLASS;
    wrap.dataset.hbsName = name;
    wrap.innerHTML = `
      <span class="hbs-steam-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M12 2a10 10 0 0 0-9.95 9.06l5.4 2.23a2.83 2.83 0 0 1 1.6-.5h.13l2.4-3.49v-.05a3.78 3.78 0 1 1 3.79 3.78h-.09l-3.43 2.45c0 .04.01.08.01.12a2.85 2.85 0 1 1-5.66.51l-3.86-1.6A10 10 0 1 0 12 2zm-3.36 15.16a2.18 2.18 0 0 0 1.16-2.86l-1.32-.55a1.7 1.7 0 0 0 .68 1.5 1.7 1.7 0 0 0 1.93.05l-1.27-.53a1.62 1.62 0 0 1-1.18-1.7 1.62 1.62 0 0 1 .9-1.49l1.42.59a2.18 2.18 0 0 0-2.32 4.99zm9.04-7.41a2.52 2.52 0 1 1-2.52-2.52 2.52 2.52 0 0 1 2.52 2.52zm-4.4 0a1.89 1.89 0 1 0 1.88-1.89 1.89 1.89 0 0 0-1.88 1.89z"/></svg>
      </span>
      <span class="hbs-steam-text">Loading…</span>
    `;
    return wrap;
  }

  function ratingClass(score) {
    // Steam review_score is 0-9 (higher is better)
    if (score == null) return "hbs-rating-unknown";
    if (score >= 8) return "hbs-rating-excellent"; // Very/Overwhelmingly Positive
    if (score >= 6) return "hbs-rating-good"; // Mostly Positive
    if (score >= 4) return "hbs-rating-mixed"; // Mixed
    return "hbs-rating-bad"; // Negative
  }

  function fmtCount(n) {
    if (n == null) return "";
    if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
    if (n >= 1_000) return (n / 1_000).toFixed(1).replace(/\.0$/, "") + "k";
    return String(n);
  }

  function renderResult(badge, result) {
    badge.classList.remove("hbs-loading");
    if (!result || !result.found) {
      badge.classList.add("hbs-not-found");
      badge.innerHTML = `
        <span class="hbs-steam-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 18a8 8 0 1 1 8-8 8 8 0 0 1-8 8zm-1-13h2v6h-2zm0 8h2v2h-2z"/></svg>
        </span>
        <span class="hbs-steam-text">Not found on Steam</span>
      `;
      return;
    }

    const link = document.createElement("a");
    link.className = "hbs-steam-link";
    link.href = result.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.title = "Open " + (result.steamName || "this game") + " on Steam";

    const icon = document.createElement("span");
    icon.className = "hbs-steam-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.innerHTML =
      '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M12 2a10 10 0 0 0-9.95 9.06l5.4 2.23a2.83 2.83 0 0 1 1.6-.5h.13l2.4-3.49v-.05a3.78 3.78 0 1 1 3.79 3.78h-.09l-3.43 2.45c0 .04.01.08.01.12a2.85 2.85 0 1 1-5.66.51l-3.86-1.6A10 10 0 1 0 12 2zm6.16 7.75a2.52 2.52 0 1 1-2.52-2.52 2.52 2.52 0 0 1 2.52 2.52z"/></svg>';

    const labelTxt = document.createElement("span");
    labelTxt.className = "hbs-steam-text";
    labelTxt.textContent = "View on Steam";

    link.append(icon, labelTxt);

    const rating = document.createElement("span");
    const s = result.summary;
    if (s && s.reviewScoreDesc) {
      rating.className = "hbs-rating " + ratingClass(s.reviewScore);
      rating.title =
        (s.totalPositive != null && s.totalNegative != null
          ? `${s.totalPositive.toLocaleString()} positive / ${s.totalNegative.toLocaleString()} negative`
          : "");
      rating.innerHTML = `
        <span class="hbs-rating-desc">${escapeHtml(s.reviewScoreDesc)}</span>
        <span class="hbs-rating-count">(${fmtCount(s.totalReviews)})</span>
      `;
    } else {
      rating.className = "hbs-rating hbs-rating-unknown";
      rating.textContent = "No reviews yet";
    }

    badge.replaceChildren(link, rating);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
    );
  }

  // ---------- main loop ----------

  function processTile(tile) {
    if (!tile || tile.getAttribute(PROCESSED_ATTR) === "1") return;
    const name = extractName(tile);
    if (!name || name.length < 2) return;
    tile.setAttribute(PROCESSED_ATTR, "1");

    const badge = buildBadge(name);
    badge.classList.add("hbs-loading");
    tile.appendChild(badge);

    chrome.runtime.sendMessage({ type: "lookupGame", name }, (resp) => {
      if (chrome.runtime.lastError) {
        renderResult(badge, { found: false });
        return;
      }
      if (!resp || !resp.ok) {
        renderResult(badge, { found: false });
        return;
      }
      renderResult(badge, resp.result);
    });
  }

  function scan() {
    const tiles = findTiles();
    tiles.forEach(processTile);
  }

  // Initial scan once the page settles
  scan();
  // Re-scan after a beat to catch lazily-rendered tiles
  setTimeout(scan, 500);
  setTimeout(scan, 1500);
  setTimeout(scan, 3500);

  // Watch for dynamically added tiles (route changes, lazy-loaded sections)
  const observer = new MutationObserver((mutations) => {
    let shouldScan = false;
    for (const m of mutations) {
      if (m.addedNodes && m.addedNodes.length) {
        shouldScan = true;
        break;
      }
    }
    if (shouldScan) scan();
  });
  observer.observe(document.body, { childList: true, subtree: true });
})();
