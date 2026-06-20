const { getMeaningfulFloatDigits } = require("../utils/floatPrecision");

/**
 * Analyzes a raw float value for premium collector-tier visual patterns.
 * Operates on precision-truncated digits only (see utils/floatPrecision.js)
 * to avoid false matches from IEEE-754 floating point noise.
 * @param {Number} floatVal - The raw decimal float (e.g., 0.123456789)
 */
function analyzeFloatPattern(floatVal) {
  const floatStr = getMeaningfulFloatDigits(floatVal);
  if (!floatStr) {
    return { isPatternSkin: false, patternTags: [], floatStringSnippet: "" };
  }

  const matches = [];

  // Trailing zero-runs are extremely common artifacts of "round" floats
  // (e.g. 0.30000000000) and aren't a meaningful collector pattern on their
  // own — strip a trailing zero run before repeating-block detection so it
  // doesn't false-positive on every round-numbered float.
  const trailingZerosStripped = floatStr.replace(/0+$/, "");

  // 1. Repeating monodigits (e.g. 9999, 77777) - 4 or more of the same digit in a row
  if (/([0-9])\1{3,}/.test(trailingZerosStripped)) matches.push("Repeating Block (4x+)");

  // 2. Continuous sequential staircases (ascending/descending), 4+ digits
  if (/0123|1234|2345|3456|4567|5678|6789/.test(floatStr)) matches.push("Ascending Staircase");
  if (/9876|8765|7654|6543|5432|4321|3210/.test(floatStr)) matches.push("Descending Staircase");

  // 3. Cultural meme strings
  if (floatStr.includes("420")) matches.push("420 (Weed Meme)");
  if (floatStr.includes("1337")) matches.push("1337 (Leet Speak)");
  if (floatStr.includes("69")) matches.push("69 (Meme Number)");

  // 4. Alternating two-digit blocks (e.g. 101010, 696969) - distinct from plain repeats
  if (
    /([0-9][0-9])\1{2,}/.test(trailingZerosStripped) &&
    !/([0-9])\1{3,}/.test(trailingZerosStripped)
  ) {
    matches.push("Alternating Sequence");
  }

  return {
    isPatternSkin: matches.length > 0,
    patternTags: matches,
    floatStringSnippet: floatStr,
  };
}

module.exports = { analyzeFloatPattern };
