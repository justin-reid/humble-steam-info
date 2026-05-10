// background.js — service worker for Humble Bundle Steam Info
// Handles Steam API lookups and caches results in chrome.storage.local

const CACHE_NAMESPACE = "hbs-cache:v1:";
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

// ----- helpers -----

function cacheKey(name) {
  return CACHE_NAMESPACE + normalizeName(name);
}

function normalizeName(name) {
  return (name || "")
    .toLowerCase()
    .replace(/[\u2122\u00ae\u00a9]/g, "") // strip TM/R/C
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

async function getFromCache(name) {
  const key = cacheKey(name);
  const obj = await chrome.storage.local.get(key);
  const entry = obj[key];
  if (!entry) return null;
  if (Date.now() - entry.ts > CACHE_TTL_MS) return null;
  return entry.value;
}

async function setInCache(name, value) {
  const key = cacheKey(name);
  await chrome.storage.local.set({ [key]: { ts: Date.now(), value } });
}

// ----- Steam API -----

// Search Steam store and return the best matching app
async function steamSearch(name) {
  const url =
    "https://store.steampowered.com/api/storesearch/?term=" +
    encodeURIComponent(name) +
    "&l=english&cc=us";
  const res = await fetch(url, { credentials: "omit" });
  if (!res.ok) throw new Error("storesearch HTTP " + res.status);
  const data = await res.json();
  const items = (data && data.items) || [];

  // Prefer exact (normalized) name match, otherwise first result
  const target = normalizeName(name);
  let best = items.find((i) => normalizeName(i.name) === target);
  if (!best) {
    // Try a looser contains-match
    best = items.find(
      (i) =>
        normalizeName(i.name).includes(target) ||
        target.includes(normalizeName(i.name))
    );
  }
  if (!best) best = items[0];
  if (!best) return null;
  return {
    appid: best.id,
    name: best.name,
    tinyImage: best.tiny_image || null,
  };
}

// Fetch the review summary for an appid
async function steamReviewSummary(appid) {
  const url =
    "https://store.steampowered.com/appreviews/" +
    appid +
    "?json=1&language=all&purchase_type=all&num_per_page=0";
  const res = await fetch(url, { credentials: "omit" });
  if (!res.ok) throw new Error("appreviews HTTP " + res.status);
  const data = await res.json();
  if (!data || data.success !== 1 || !data.query_summary) return null;
  const q = data.query_summary;
  return {
    reviewScore: q.review_score, // 0-9 numeric
    reviewScoreDesc: q.review_score_desc, // e.g. "Very Positive"
    totalReviews: q.total_reviews,
    totalPositive: q.total_positive,
    totalNegative: q.total_negative,
  };
}

async function lookupGame(name) {
  const cached = await getFromCache(name);
  if (cached) return cached;

  let result;
  try {
    const found = await steamSearch(name);
    if (!found) {
      result = { found: false, name };
    } else {
      let summary = null;
      try {
        summary = await steamReviewSummary(found.appid);
      } catch (e) {
        // Reviews may be missing for unreleased / hidden apps — keep the link
        summary = null;
      }
      result = {
        found: true,
        name,
        appid: found.appid,
        steamName: found.name,
        url: "https://store.steampowered.com/app/" + found.appid + "/",
        summary,
      };
    }
  } catch (e) {
    result = { found: false, name, error: String(e) };
  }

  // Only cache successful results to avoid sticking on transient failures
  if (result.found) await setInCache(name, result);
  return result;
}

// ----- message bridge -----

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === "lookupGame" && typeof msg.name === "string") {
    lookupGame(msg.name)
      .then((result) => sendResponse({ ok: true, result }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true; // keep channel open for async response
  }
  if (msg && msg.type === "clearCache") {
    chrome.storage.local
      .clear()
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }
});
