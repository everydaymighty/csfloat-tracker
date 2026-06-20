const express = require("express");
const router = express.Router();
const fs = require("fs");
const path = require("path");

const CACHE_PATH = path.join(__dirname, "..", "data", "collectionsCache.json");

let collectionsCache = null;
function loadCache() {
  if (!collectionsCache) {
    if (!fs.existsSync(CACHE_PATH)) {
      throw new Error(
        "collectionsCache.json not found. Run `node data/buildCache.js` once to generate it."
      );
    }
    collectionsCache = JSON.parse(fs.readFileSync(CACHE_PATH, "utf8"));
  }
  return collectionsCache;
}

// List all collections, ordered by sortOrder (an honest proxy for chronology —
// the source dataset has no real release_date field, see data/buildCache.js).
router.get("/collections", (req, res) => {
  try {
    const data = loadCache();
    const summary = data
      .slice()
      .sort((a, b) => b.sortOrder - a.sortOrder) // newest-ish first
      .map(({ id, name, originType, skinCount, sortOrder }) => ({
        id,
        name,
        originType,
        skinCount,
        sortOrder,
      }));
    res.json({ success: true, data: summary });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Detail for a single collection, including each skin's defindex/paintindex/float caps
// — this is what Page Two needs to drive its CSFloat queries without the user typing
// raw def_index/paint_index by hand.
router.get("/collections/:id", (req, res) => {
  try {
    const data = loadCache();
    const collection = data.find((c) => c.id === req.params.id);
    if (!collection) {
      return res.status(404).json({ success: false, error: "Collection not found" });
    }
    res.json({ success: true, data: collection });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
