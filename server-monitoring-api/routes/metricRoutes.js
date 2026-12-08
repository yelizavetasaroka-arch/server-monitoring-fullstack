const express = require("express");
const router = express.Router();
const metricController = require("../controllers/metricController");
const { authenticateToken, requireAdmin } = require("../middleware/auth");

router.get("/", authenticateToken, metricController.getAllMetrics);
router.post(
  "/",
  authenticateToken,
  requireAdmin,
  metricController.createMetric,
);
router.put(
  "/:id",
  authenticateToken,
  requireAdmin,
  metricController.updateMetric,
);
router.delete(
  "/:id",
  authenticateToken,
  requireAdmin,
  metricController.deleteMetric,
);

module.exports = router;
