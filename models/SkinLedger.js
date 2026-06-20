const mongoose = require("mongoose");

const SkinLedgerSchema = new mongoose.Schema({
  asset_id: { type: String, required: true, unique: true },
  defindex: { type: Number, required: true, index: true },
  paintindex: { type: Number, required: true, index: true },
  float_value: { type: Number, required: true },
  paint_seed: { type: Number, required: true },
  is_stattrak: { type: Boolean, required: true, default: false },
  last_seen_price_cents: { type: Number },
  wear_bracket: { type: String, required: true },
  collector_tags: [{ type: String, index: true }],
  discovered_at: { type: Date, default: Date.now },
  last_seen_at: { type: Date, default: Date.now },
});

module.exports = mongoose.model("SkinLedger", SkinLedgerSchema);
