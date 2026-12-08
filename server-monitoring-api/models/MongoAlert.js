const mongoose = require("mongoose");

const alertSchema = new mongoose.Schema(
  {
    serverId: {
      type: String,
      required: true,
    },
    message: {
      type: String,
      required: true,
    },
    timestamp: {
      type: String,
      required: true,
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model("MongoAlert", alertSchema);
