const mongoose = require("mongoose");

const StoreSchema = new mongoose.Schema(
  {
    domain: { type: String, required: true, unique: true },
    token: { type: String, required: true },
    facebookAdAccountId: { type: String },
    facebooktoken: { type: String },
    googleCustomerId: { type: String },
    storeName: { type: String, required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("ScalemintStore", StoreSchema);
