/**
 * One-time (or periodically re-run) build script. Fetches the community-maintained
 * ByMykel CSGO-API dataset and flattens it into a local JSON cache that the app's
 * "Static Rules Layer" reads from at runtime — no need to hit GitHub on every page load.
 *
 * NOTE on data honesty: this dataset does NOT include a `release_date` field for
 * collections (verified directly against the live API response). Collections ARE
 * roughly chronological in the source array (oldest cases first, newest last), so
 * we derive a `sortOrder` from array position as an honest proxy — but we do not
 * fabricate a fake date string. The UI should label this "release order", not
 * "release date", to avoid implying a precision we don't have.
 *
 * Run with: node data/buildCache.js
 */
const fs = require("fs");
const path = require("path");
const https = require("https");

const COLLECTIONS_URL = "https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en/collections.json";
const SKINS_URL = "https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en/skins_not_grouped.json";

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        try {
          resolve(JSON.parse(data));
        } catch (err) {
          reject(err);
        }
      });
    }).on("error", reject);
  });
}

async function build() {
  console.log("Fetching collections + skins from ByMykel/CSGO-API...");
  const [collections, skins] = await Promise.all([fetchJson(COLLECTIONS_URL), fetchJson(SKINS_URL)]);

  // Index skins by paint_index, deduped (the source repeats each skin once per
  // wear tier + StatTrak/souvenir variant — we only need the base float caps,
  // which are identical across those variants for a given paint_index).
  const skinByPaintIndex = {};
  for (const s of skins) {
    if (!skinByPaintIndex[s.paint_index]) {
      skinByPaintIndex[s.paint_index] = s;
    }
  }

  const flattenedCollections = collections.map((col, index) => {
    const items = (col.contains || [])
      .map((entry) => {
        const skin = skinByPaintIndex[entry.paint_index];
        if (!skin) return null; // some entries are knives/gloves with no float-cap data, or unmatched
        return {
          name: entry.name,
          defindex: skin.weapon.weapon_id,
          paintindex: parseInt(skin.paint_index, 10),
          min_float: skin.min_float,
          max_float: skin.max_float,
          rarity: entry.rarity?.name || skin.rarity?.name || "Unknown",
          weaponName: skin.weapon.name,
        };
      })
      .filter(Boolean);

    return {
      id: col.id,
      name: col.name,
      // Honest proxy for chronology — NOT a real date. See header note.
      sortOrder: index,
      originType: col.crates && col.crates.length > 0 ? "Weapon Case" : "Collection",
      skinCount: items.length,
      skins: items,
    };
  });

  const outPath = path.join(__dirname, "collectionsCache.json");
  const nonEmpty = flattenedCollections.filter((c) => c.skinCount > 0);
  fs.writeFileSync(outPath, JSON.stringify(nonEmpty, null, 2));
  console.log(
    `Wrote ${nonEmpty.length} collections (${flattenedCollections.length - nonEmpty.length} empty ones dropped — graffiti/sticker sets with no float-bearing skins) to ${outPath}`
  );
}

build().catch((err) => {
  console.error("Build failed:", err.message);
  process.exit(1);
});
