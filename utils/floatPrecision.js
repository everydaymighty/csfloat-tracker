/**
 * CS2 float values are IEEE-754 doubles, but the game only assigns meaningful
 * precision to roughly the first 9-10 decimal digits. Digits beyond that are
 * floating-point representation noise, not "real" pattern data. Pattern-hunting
 * on the raw toFixed(16) string produces false positives/negatives because of
 * this noise band.
 *
 * This utility truncates to a safe, meaningful digit count before any
 * regex-based pattern detection runs.
 */

const MEANINGFUL_DECIMAL_DIGITS = 9;

/**
 * Returns the decimal digits of a float, truncated to the meaningful range,
 * with no rounding (rounding can itself introduce a digit that wasn't really there).
 * @param {Number} floatVal
 * @returns {String} decimal digit string, e.g. "123456789"
 */
function getMeaningfulFloatDigits(floatVal) {
  if (typeof floatVal !== "number" || Number.isNaN(floatVal)) return "";
  // toFixed(10) gives one extra guard digit beyond what we'll keep, avoids
  // edge-case truncation artifacts right at the boundary.
  const fixed = floatVal.toFixed(10);
  const decimalPart = fixed.split(".")[1] || "";
  return decimalPart.substring(0, MEANINGFUL_DECIMAL_DIGITS);
}

module.exports = { getMeaningfulFloatDigits, MEANINGFUL_DECIMAL_DIGITS };
