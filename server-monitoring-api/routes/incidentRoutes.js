const express = require("express");
const router = express.Router();
const incidentController = require("../controllers/incidentController");
const { authenticateToken, requireAdmin } = require("../middleware/auth");

router.get("/", authenticateToken, incidentController.getAllIncidents);
router.post(
  "/",
  authenticateToken,
  requireAdmin,
  incidentController.createIncident,
);
router.put(
  "/:id",
  authenticateToken,
  requireAdmin,
  incidentController.updateIncident,
);
router.delete(
  "/:id",
  authenticateToken,
  requireAdmin,
  incidentController.deleteIncident,
);

module.exports = router;
