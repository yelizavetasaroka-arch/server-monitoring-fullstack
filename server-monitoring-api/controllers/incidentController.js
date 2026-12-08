const pool = require("../config/db");

exports.getAllIncidents = async (req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT * FROM "Incidents" ORDER BY id DESC',
    );
    res
      .status(200)
      .json({ success: true, count: result.rows.length, data: result.rows });
  } catch (error) {
    next(error);
  }
};

exports.createIncident = async (req, res, next) => {
  try {
    const rawServerId = req.body.serverId ?? req.body.serverid;
    const { severity, message } = req.body;

    if (!rawServerId || !message) {
      return res
        .status(400)
        .json({ success: false, message: "Укажите serverId и message" });
    }

    const query = `
      INSERT INTO "Incidents" ("serverId", severity, message, resolved, "createdAt", "updatedAt")
      VALUES ($1, $2, $3, $4, NOW(), NOW())
      RETURNING *;
    `;
    const result = await pool.query(query, [
      String(rawServerId).trim(),
      severity || "MEDIUM",
      String(message).trim(),
      false,
    ]);

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (error) {
    next(error);
  }
};

exports.updateIncident = async (req, res, next) => {
  try {
    const { id } = req.params;
    const rawServerId = req.body.serverId ?? req.body.serverid;
    const { severity, message, resolved } = req.body;

    const existingResult = await pool.query(
      'SELECT * FROM "Incidents" WHERE id = $1',
      [id],
    );

    if (existingResult.rows.length === 0) {
      return res
        .status(404)
        .json({ success: false, message: "Инцидент не найден" });
    }

    const current = existingResult.rows[0];
    const nextServerId =
      rawServerId !== undefined ? String(rawServerId).trim() : current.serverId;
    const nextSeverity = severity !== undefined ? severity : current.severity;
    const nextMessage =
      message !== undefined ? String(message).trim() : current.message;
    const nextResolved =
      typeof resolved === "boolean" ? resolved : current.resolved;

    if (!nextServerId || !nextMessage) {
      return res.status(400).json({
        success: false,
        message: "Поля serverId и message не могут быть пустыми",
      });
    }

    const query = `
      UPDATE "Incidents"
      SET "serverId" = $1, severity = $2, message = $3, resolved = $4, "updatedAt" = NOW()
      WHERE id = $5
      RETURNING *;
    `;

    const result = await pool.query(query, [
      nextServerId,
      nextSeverity,
      nextMessage,
      nextResolved,
      id,
    ]);

    res.status(200).json({ success: true, data: result.rows[0] });
  } catch (error) {
    next(error);
  }
};

exports.deleteIncident = async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      'DELETE FROM "Incidents" WHERE id = $1 RETURNING *',
      [id],
    );

    if (result.rows.length === 0) {
      return res
        .status(404)
        .json({ success: false, message: "Инцидент не найден" });
    }

    res.status(200).json({
      success: true,
      message: "Инцидент удален",
      data: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
};
