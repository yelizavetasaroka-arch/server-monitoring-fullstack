const express = require("express");
const router = express.Router();
const serverController = require("../controllers/serverController");
const { authenticateToken, requireAdmin } = require("../middleware/auth");

router.get("/", authenticateToken, serverController.getAllServers);
router.get("/:id", authenticateToken, serverController.getServerById);
router.post(
  "/",
  authenticateToken,
  requireAdmin,
  serverController.createServer,
);
router.put(
  "/:id",
  authenticateToken,
  requireAdmin,
  serverController.updateServer,
);
router.delete(
  "/:id",
  authenticateToken,
  requireAdmin,
  serverController.deleteServer,
);

module.exports = router;
