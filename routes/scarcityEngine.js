/**
 * Processes item listings, evaluates structural rarity, and returns metadata.
 * @param {Array} liveListings - Raw JSON array from CSFloat Market API
 * @param {Object} skinCaps - { min_float: Number, max_float: Number } boundaries
 */
function processDistributionScarcity(liveListings, skinCaps) {
  const { min_float, max_float } = skinCaps;
  const totalSkinSpan = max_float - min_float;

  return liveListings.map((listing) => {
    // CSFloat's actual response nests item data under `listing.item`, and
    // price/id live on the listing itself, not inside item.
    const item = listing.item || {};

    // NOTE: using `??` instead of `||` here deliberately. A float of exactly
    // 0.00000000 (a true Factory New "perfect" float) is falsy under `||`
    // and would have incorrectly fallen through to the next operand.
    const float = item.float_value ?? listing.float_value;
    if (float === undefined || float === null) return listing;

    let bMin = 0, bMax = 1, bName = "";
    if (float >= 0.0 && float < 0.07) { [bMin, bMax, bName] = [0.0, 0.07, "Factory New"]; }
    else if (float >= 0.07 && float < 0.15) { [bMin, bMax, bName] = [0.07, 0.15, "Minimal Wear"]; }
    else if (float >= 0.15 && float < 0.38) { [bMin, bMax, bName] = [0.15, 0.38, "Field-Tested"]; }
    else if (float >= 0.38 && float < 0.45) { [bMin, bMax, bName] = [0.38, 0.45, "Well-Worn"]; }
    else { [bMin, bMax, bName] = [0.45, 1.0, "Battle-Scarred"]; }

    const trueBracketMin = Math.max(bMin, min_float);
    const trueBracketMax = Math.min(bMax, max_float);
    const trueBracketWidth = trueBracketMax - trueBracketMin;
    const scarcityScore = totalSkinSpan > 0 ? (trueBracketWidth / totalSkinSpan) * 100 : 0;

    return {
      id: listing.id,
      // CSFloat returns price in cents (confirmed against API docs); convert for display.
      price_cents: listing.price,
      price_usd: typeof listing.price === "number" ? listing.price / 100 : null,
      is_stattrak: item.is_stattrak ?? listing.is_stattrak ?? false,
      paint_seed: item.paint_seed ?? listing.paint_seed,
      float_value: float,
      wearBracketName: bName,
      distributionPercentage: parseFloat(scarcityScore.toFixed(1)),
      isUltraRareDistribution: scarcityScore <= 10.0,
    };
  });
}

module.exports = { processDistributionScarcity };
