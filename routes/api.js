const express = require("express");
const router = express.Router();
const axios = require("axios");
const SkinLedger = require("../models/SkinLedger");
const { processDistributionScarcity } = require("./scarcityEngine");
const { analyzeFloatPattern } = require("./patternFinder");

// CSFloat expects the raw key in the Authorization header (no "Bearer" prefix).
// Set CSFLOAT_API_KEY in your environment / .env file.
const CSFLOAT_API_KEY = process.env.CSFLOAT_API_KEY;

router.get("/skins/query", async (req, res) => {
  try {
    const { def_index, paint_index, min_float, max_float, cursor } = req.query;

    if (!def_index || !paint_index) {
      return res.status(400).json({ success: false, error: "def_index and paint_index are required" });
    }

    const marketResponse = await axios.get("https://csfloat.com/api/v1/listings", {
      headers: CSFLOAT_API_KEY ? { Authorization: CSFLOAT_API_KEY } : {},
      params: {
        def_index,
        paint_index,
        limit: 50, // hard max enforced by CSFloat
        sort_by: "most_recent",
        ...(cursor ? { cursor } : {}),
      },
    });

    // CSFloat's actual response is a bare array (not nested under `.listings`),
    // confirmed against the live docs example.
    const listings = Array.isArray(marketResponse.data) ? marketResponse.data : [];

    const skinCaps = {
      min_float: parseFloat(min_float) || 0,
      max_float: parseFloat(max_float) || 1,
    };
    const processedItems = processDistributionScarcity(listings, skinCaps);

    const finalItems = processedItems.map((item) => {
      if (item.float_value === undefined) return item;
      const patternAnalysis = analyzeFloatPattern(item.float_value);
      return { ...item, ...patternAnalysis };
    });

    // Persist history asynchronously — fire-and-forget, doesn't block the response.
    // NOTE: this writes on every query. For a personal tool with light traffic
    // this is fine; if this ever sees real concurrent usage, add a debounce
    // or only upsert items not seen in the last N minutes.
    if (finalItems.length > 0) {
      const ops = finalItems
        .filter((item) => item.id && item.float_value !== undefined)
        .map((item) => ({
          updateOne: {
            filter: { asset_id: item.id },
            update: {
              $set: {
                defindex: parseInt(def_index, 10),
                paintindex: parseInt(paint_index, 10),
                float_value: item.float_value,
                paint_seed: item.paint_seed,
                is_stattrak: item.is_stattrak,
                last_seen_price_cents: item.price_cents,
                wear_bracket: item.wearBracketName,
                collector_tags: item.patternTags || [],
                last_seen_at: new Date(),
              },
              $setOnInsert: { discovered_at: new Date() },
            },
            upsert: true,
          },
        }));

      if (ops.length > 0) {
        SkinLedger.bulkWrite(ops, { ordered: false }).catch((err) =>
          console.error("SkinLedger bulkWrite failed:", err.message)
        );
      }
    }

    res.json({ success: true, data: finalItems });
  } catch (error) {
    const status = error.response?.status || 500;
    const message = error.response?.data?.message || error.message;
    res.status(status).json({ success: false, error: message });
  }
});

// Query the local historical archive for items matching specific collector tags,
// independent of whether they're currently listed.
router.get("/skins/history", async (req, res) => {
  try {
    const { tag, defindex, paintindex } = req.query;
    const filter = {};
    if (tag) filter.collector_tags = tag;
    if (defindex) filter.defindex = parseInt(defindex, 10);
    if (paintindex) filter.paintindex = parseInt(paintindex, 10);

    const results = await SkinLedger.find(filter).sort({ discovered_at: -1 }).limit(200);
    res.json({ success: true, data: results });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
