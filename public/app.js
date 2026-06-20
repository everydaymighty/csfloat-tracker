// ---------- State ----------
let allItems = [];
let activeTag = "";
let scarcitySortActive = false;
let stattrakViewActive = false;
let currentCollection = null;
let currentSkin = null;

// ---------- Elements ----------
const pageCollections = document.getElementById("pageCollections");
const pageDensity = document.getElementById("pageDensity");
const collectionGrid = document.getElementById("collectionGrid");
const skinPicker = document.getElementById("skinPicker");
const collectionTitle = document.getElementById("collectionTitle");
const densityModule = document.getElementById("densityModule");
const densitySkinName = document.getElementById("densitySkinName");
const distributionBar = document.getElementById("distributionBar");
const distributionLegend = document.getElementById("distributionLegend");
const resultsEl = document.getElementById("results");
const resultCountEl = document.getElementById("resultCount");
const statusEl = document.getElementById("connectionStatus");

const WEAR_COLORS = {
  "Factory New": "#4fd1a5",
  "Minimal Wear": "#5fb8e0",
  "Field-Tested": "#e0c45f",
  "Well-Worn": "#e0a458",
  "Battle-Scarred": "#e0585c",
};

// ---------- Health check ----------
fetch("/health")
  .then((r) => r.json())
  .then(() => {
    statusEl.textContent = "server online";
    statusEl.classList.add("ok");
  })
  .catch(() => {
    statusEl.textContent = "server unreachable";
    statusEl.classList.add("err");
  });

// ---------- Page One: load collections ----------
async function loadCollections() {
  try {
    const res = await fetch("/api/collections");
    const json = await res.json();
    if (!json.success) {
      collectionGrid.innerHTML = `<p class="empty-state">Error: ${escapeHtml(json.error)}</p>`;
      return;
    }
    if (json.data.length === 0) {
      collectionGrid.innerHTML = `<p class="empty-state">No collections cached yet. Run <code>node data/buildCache.js</code> on the server once.</p>`;
      return;
    }
    collectionGrid.innerHTML = json.data.map(renderCollectionCard).join("");
    collectionGrid.querySelectorAll(".collection-card").forEach((card) => {
      card.addEventListener("click", () => openCollection(card.dataset.id));
    });
  } catch (err) {
    collectionGrid.innerHTML = `<p class="empty-state">Failed to load collections: ${escapeHtml(err.message)}</p>`;
  }
}

function renderCollectionCard(col) {
  return `
    <div class="collection-card" data-id="${escapeHtml(col.id)}">
      <div class="collection-card-title">${escapeHtml(col.name)}</div>
      <div class="collection-card-meta">
        <span>${escapeHtml(col.originType)}</span>
        <span>${col.skinCount} skins</span>
      </div>
    </div>
  `;
}

// ---------- Page Two: open a collection ----------
async function openCollection(id) {
  try {
    const res = await fetch(`/api/collections/${encodeURIComponent(id)}`);
    const json = await res.json();
    if (!json.success) {
      alert("Failed to load collection: " + json.error);
      return;
    }
    currentCollection = json.data;
    currentSkin = null;
    collectionTitle.textContent = currentCollection.name;
    skinPicker.innerHTML = currentCollection.skins
      .map(
        (s, i) =>
          `<button class="skin-pill" data-index="${i}">${escapeHtml(s.name)}</button>`
      )
      .join("");
    skinPicker.querySelectorAll(".skin-pill").forEach((pill) => {
      pill.addEventListener("click", () => selectSkin(parseInt(pill.dataset.index, 10), pill));
    });
    densityModule.classList.add("hidden");
    resultsEl.innerHTML = `<p class="empty-state">Pick a skin above to fetch live listings.</p>`;
    allItems = [];

    pageCollections.classList.add("hidden");
    pageDensity.classList.remove("hidden");
  } catch (err) {
    alert("Failed to load collection: " + err.message);
  }
}

document.getElementById("backToCollections").addEventListener("click", () => {
  pageDensity.classList.add("hidden");
  pageCollections.classList.remove("hidden");
});

// ---------- Skin selection -> render bar graph + fetch listings ----------
function selectSkin(index, pillEl) {
  skinPicker.querySelectorAll(".skin-pill").forEach((p) => p.classList.remove("active"));
  pillEl.classList.add("active");
  currentSkin = currentCollection.skins[index];
  densityModule.classList.remove("hidden");
  densitySkinName.textContent = `${currentSkin.weaponName} | ${currentSkin.name.split("|")[1]?.trim() || currentSkin.name} — caps ${currentSkin.min_float} to ${currentSkin.max_float}`;

  renderDistributionBar(currentSkin.min_float, currentSkin.max_float);
  fetchListingsForSkin(currentSkin);
}

// Zone 1: proportional wear-bracket bar, scaled to the skin's true float caps —
// not static fifths. This is the spec's core visual requirement.
function renderDistributionBar(minFloat, maxFloat) {
  const totalSpan = maxFloat - minFloat;
  const brackets = [
    { name: "Factory New", bMin: 0.0, bMax: 0.07 },
    { name: "Minimal Wear", bMin: 0.07, bMax: 0.15 },
    { name: "Field-Tested", bMin: 0.15, bMax: 0.38 },
    { name: "Well-Worn", bMin: 0.38, bMax: 0.45 },
    { name: "Battle-Scarred", bMin: 0.45, bMax: 1.0 },
  ];

  const segments = brackets
    .map((b) => {
      const trueMin = Math.max(b.bMin, minFloat);
      const trueMax = Math.min(b.bMax, maxFloat);
      const width = Math.max(0, trueMax - trueMin);
      if (width <= 0) return null; // bracket fully outside this skin's caps
      const pct = totalSpan > 0 ? (width / totalSpan) * 100 : 0;
      const isScarce = pct <= 10;
      return { ...b, pct, isScarce };
    })
    .filter(Boolean);

  distributionBar.innerHTML = segments
    .map(
      (s) => `
      <div class="bracket-segment ${s.isScarce ? "is-scarce" : ""}"
           style="width:${s.pct}%; background:${WEAR_COLORS[s.name]};"
           title="${s.name}: ${s.pct.toFixed(1)}%">
        ${s.pct >= 8 ? s.pct.toFixed(1) + "%" : ""}
      </div>`
    )
    .join("");

  distributionLegend.innerHTML = segments
    .map(
      (s) => `
      <span class="legend-item">
        <span class="legend-swatch" style="background:${WEAR_COLORS[s.name]}"></span>
        ${s.name} ${s.pct.toFixed(1)}%${s.isScarce ? '<span class="badge-rarity">Top 10% Rarity Bracket</span>' : ""}
      </span>`
    )
    .join("");

  applyStattrakPulse();
}

function applyStattrakPulse() {
  document.querySelectorAll(".bracket-segment.is-scarce").forEach((el) => {
    el.classList.toggle("pulse", stattrakViewActive);
  });
}

document.getElementById("stattrakToggle").addEventListener("change", (e) => {
  stattrakViewActive = e.target.checked;
  applyStattrakPulse();
});

document.getElementById("scarcitySortToggle").addEventListener("change", (e) => {
  scarcitySortActive = e.target.checked;
  renderResults();
});

// ---------- Fetch live listings for the selected skin ----------
async function fetchListingsForSkin(skin) {
  resultsEl.innerHTML = `<p class="empty-state">Loading listings…</p>`;
  try {
    const params = new URLSearchParams({
      def_index: skin.defindex,
      paint_index: skin.paintindex,
      min_float: skin.min_float,
      max_float: skin.max_float,
    });
    const res = await fetch(`/api/skins/query?${params.toString()}`);
    const json = await res.json();
    if (!json.success) {
      resultsEl.innerHTML = `<p class="empty-state">Error: ${escapeHtml(json.error)}</p>`;
      return;
    }
    allItems = json.data.filter((item) => item.float_value !== undefined);
    renderResults();
  } catch (err) {
    resultsEl.innerHTML = `<p class="empty-state">Request failed: ${escapeHtml(err.message)}</p>`;
  }
}

// ---------- Pattern filter pills ----------
document.querySelectorAll("#patternFilters .pill").forEach((pill) => {
  pill.addEventListener("click", () => {
    document.querySelectorAll("#patternFilters .pill").forEach((p) => p.classList.remove("active"));
    const tag = pill.dataset.tag;
    if (tag) {
      activeTag = tag;
      pill.classList.add("active");
    } else {
      activeTag = "";
    }
    renderResults();
  });
});

// ---------- Render results grid ----------
function renderResults() {
  let filtered = activeTag
    ? allItems.filter((item) => (item.patternTags || []).includes(activeTag))
    : allItems.slice();

  if (scarcitySortActive) {
    // Surface the most compressed mathematical drop windows first — lower
    // distributionPercentage means a rarer bracket. StatTrak items break ties
    // upward per the spec ("pulling StatTrak ... anomalies above common variants").
    filtered = filtered.slice().sort((a, b) => {
      if (a.distributionPercentage !== b.distributionPercentage) {
        return a.distributionPercentage - b.distributionPercentage;
      }
      return (b.is_stattrak ? 1 : 0) - (a.is_stattrak ? 1 : 0);
    });
  }

  resultCountEl.textContent = `${filtered.length} item${filtered.length === 1 ? "" : "s"}`;

  if (filtered.length === 0) {
    resultsEl.innerHTML = `<p class="empty-state">No items match this filter.</p>`;
    return;
  }

  resultsEl.innerHTML = filtered.map(renderCard).join("");
}

function renderCard(item) {
  const isRare = item.isUltraRareDistribution;
  const isPattern = item.isPatternSkin;
  const cardClass = ["card", isRare ? "is-rare" : "", isPattern ? "is-pattern" : ""].join(" ").trim();

  const floatStr = (item.float_value ?? 0).toFixed(9);
  const highlightedFloat = highlightPatternInFloat(floatStr, item.floatStringSnippet);

  const tags = (item.patternTags || [])
    .map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`)
    .join("");
  const rareTag = isRare
    ? `<span class="tag rare-tag">Top ${item.distributionPercentage}% Rarity Bracket Group</span>`
    : "";

  const price = item.price_usd != null ? `$${item.price_usd.toFixed(2)}` : "—";

  return `
    <div class="${cardClass}">
      <div class="card-price">${price}</div>
      <div class="card-float">${highlightedFloat}</div>
      <div class="card-row">
        <span>seed ${item.paint_seed ?? "—"}</span>
        <span>${item.is_stattrak ? "ST™" : ""}</span>
      </div>
      <span class="card-bracket">${escapeHtml(item.wearBracketName || "")}</span>
      <div class="card-tags">${rareTag}${tags}</div>
    </div>
  `;
}

function highlightPatternInFloat(fullFloatStr, snippet) {
  if (!snippet) return escapeHtml(fullFloatStr);
  const idx = fullFloatStr.indexOf(snippet);
  if (idx === -1) return escapeHtml(fullFloatStr);
  const before = fullFloatStr.slice(0, idx);
  const match = fullFloatStr.slice(idx, idx + snippet.length);
  const after = fullFloatStr.slice(idx + snippet.length);
  return `${escapeHtml(before)}<span class="highlight">${escapeHtml(match)}</span>${escapeHtml(after)}`;
}

function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// ---------- Init ----------
loadCollections();
