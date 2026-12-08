import React, { useState, useEffect } from "react";
import {
  fetchIncidents,
  addIncident,
  updateIncident,
  deleteIncident,
} from "../api";

const SEVERITY_OPTIONS = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];

export default function IncidentsTab({
  userRole,
  draftIncident,
  onClearDraft,
}) {
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editingId, setEditingId] = useState(null);

  const [form, setForm] = useState({
    serverId: "",
    severity: "MEDIUM",
    message: "",
    resolved: false,
  });

  const loadIncidents = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchIncidents();
      setIncidents(res.data.data || []);
    } catch (err) {
      console.error("Ошибка загрузки инцидентов:", err);
      setError("Не удалось загрузить список инцидентов.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIncidents();
  }, []);

  useEffect(() => {
    if (draftIncident) {
      setEditingId(null);
      setForm({
        serverId: draftIncident.serverId || "",
        severity: draftIncident.severity || "CRITICAL",
        message: draftIncident.message || "",
        resolved: Boolean(draftIncident.resolved),
      });
      onClearDraft?.();
    }
  }, [draftIncident, onClearDraft]);

  const resetForm = () => {
    setEditingId(null);
    setForm({
      serverId: "",
      severity: "MEDIUM",
      message: "",
      resolved: false,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.serverId.trim() || !form.message.trim()) return;

    const payload = {
      serverId: form.serverId.trim(),
      severity: form.severity,
      message: form.message.trim(),
      resolved: Boolean(form.resolved),
    };

    try {
      if (editingId !== null) {
        const res = await updateIncident(editingId, payload);
        const updated = res.data.data;
        setIncidents((prev) =>
          prev.map((item) => (item.id === editingId ? updated : item)),
        );
      } else {
        const res = await addIncident(payload);
        const created = res.data.data;
        setIncidents((prev) => [created, ...prev]);
      }
      resetForm();
    } catch (err) {
      console.error("Ошибка сохранения инцидента:", err);
      alert("Не удалось сохранить инцидент.");
    }
  };

  const handleEdit = (incident) => {
    setEditingId(incident.id);
    setForm({
      serverId: incident.serverId ?? incident.serverid ?? "",
      severity: incident.severity || "MEDIUM",
      message: incident.message || "",
      resolved: Boolean(incident.resolved),
    });
  };

  const handleToggleResolved = async (incident) => {
    try {
      const res = await updateIncident(incident.id, {
        resolved: !incident.resolved,
      });
      const updated = res.data.data;
      setIncidents((prev) =>
        prev.map((item) => (item.id === incident.id ? updated : item)),
      );
    } catch (err) {
      console.error("Ошибка смены статуса инцидента:", err);
      alert("Не удалось обновить статус инцидента.");
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteIncident(id);
      setIncidents((prev) => prev.filter((item) => item.id !== id));
      if (editingId === id) resetForm();
    } catch (err) {
      console.error("Ошибка удаления инцидента:", err);
      alert("Не удалось удалить инцидент.");
    }
  };

  return (
    <div className="dashboard-container">
      <div className="dashboard-wrapper">
        <header className="dashboard-header">
          <h1 className="dashboard-title">
            Журнал <span>Инциденты</span>
          </h1>
        </header>

        {error && (
          <div className="error-box">
            <p>
              <strong>Ошибка:</strong> {error}
            </p>
            <button onClick={loadIncidents} className="retry-button">
              Повторить
            </button>
          </div>
        )}

        {userRole === "admin" && (
          <div className="card form-card" style={{ marginBottom: "20px" }}>
            <h3 className="card-title">
              {editingId !== null
                ? `Редактирование инцидента #${editingId}`
                : "Новый инцидент"}
            </h3>
            <form
              onSubmit={handleSubmit}
              style={{ display: "flex", flexDirection: "column", gap: "12px" }}
            >
              <div className="form-grid">
                <input
                  type="text"
                  placeholder="ID Сервера (например, srv-prod-01)"
                  value={form.serverId}
                  onChange={(e) =>
                    setForm({ ...form, serverId: e.target.value })
                  }
                  required
                  className="form-input"
                />
                <select
                  value={form.severity}
                  onChange={(e) =>
                    setForm({ ...form, severity: e.target.value })
                  }
                  className="form-input"
                >
                  {SEVERITY_OPTIONS.map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Описание инцидента"
                  value={form.message}
                  onChange={(e) =>
                    setForm({ ...form, message: e.target.value })
                  }
                  required
                  className="form-input"
                />
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={form.resolved}
                    onChange={(e) =>
                      setForm({ ...form, resolved: e.target.checked })
                    }
                  />
                  Решён
                </label>
              </div>

              <div className="form-actions">
                <button type="submit" className="btn-primary">
                  {editingId !== null
                    ? "Сохранить изменения"
                    : "+ Создать инцидент"}
                </button>
                {editingId !== null && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="btn-secondary"
                  >
                    Отмена
                  </button>
                )}
              </div>
            </form>
          </div>
        )}

        {loading ? (
          <div className="loading-state">
            <div className="spinner">Загрузка инцидентов...</div>
          </div>
        ) : (
          <div className="card table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Сервер</th>
                  <th>Критичность</th>
                  <th>Описание</th>
                  <th>Статус</th>
                  {userRole === "admin" && (
                    <th className="action-cell">Действия</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {incidents.length === 0 ? (
                  <tr className="empty-row">
                    <td colSpan={userRole === "admin" ? 6 : 5}>
                      Инцидентов пока нет
                    </td>
                  </tr>
                ) : (
                  incidents.map((inc) => {
                    const srv = inc.serverId ?? inc.serverid;
                    return (
                      <tr key={inc.id}>
                        <td>#{inc.id}</td>
                        <td>
                          <strong>{srv}</strong>
                        </td>
                        <td>
                          <span
                            className={
                              inc.severity === "CRITICAL" ||
                              inc.severity === "HIGH"
                                ? "badge badge-danger"
                                : "badge badge-success"
                            }
                          >
                            {inc.severity}
                          </span>
                        </td>
                        <td>{inc.message}</td>
                        <td>{inc.resolved ? "Решён" : "Открыт"}</td>
                        {userRole === "admin" && (
                          <td className="action-cell">
                            <div className="action-buttons">
                              <button
                                type="button"
                                onClick={() => handleToggleResolved(inc)}
                                className="btn-details"
                              >
                                {inc.resolved ? "Открыть" : "Закрыть"}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleEdit(inc)}
                                className="btn-edit"
                              >
                                Изменить
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(inc.id)}
                                className="btn-delete"
                              >
                                Удалить
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}