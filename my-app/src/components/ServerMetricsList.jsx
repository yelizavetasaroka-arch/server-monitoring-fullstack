import React, { useState, useEffect } from 'react';
import {
  fetchMetrics,
  addMetric,
  updateMetric,
  deleteMetric,
  fetchAlertsHistory,
  deleteAlert,
} from '../api';
import { socket } from '../socket';
import './ServerMetricsList.css';

const getUsageBadgeClass = (value, threshold) =>
  Number(value) > threshold ? 'badge badge-danger' : 'badge badge-success';

const getDetailValueClass = (value, threshold) =>
  Number(value) > threshold ? 'detail-metric-value detail-metric-value--danger' : 'detail-metric-value detail-metric-value--ok';

const formatTimestamp = (item) => {
  const raw = item?.timestamp || item?.createdAt;
  if (!raw) return '—';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return String(raw);
  return parsed.toLocaleString('ru-RU');
};

export default function ServerMetricsList({ userRole, onCreateIncidentFromAlert }) {
  const [metrics, setMetrics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [liveAlerts, setLiveAlerts] = useState([]);
  const [isDeletingLastAlert, setIsDeletingLastAlert] = useState(false);

  const [form, setForm] = useState({
    serverId: '',
    cpuUsagePercent: '',
    ramUsagePercent: '',
    diskUsagePercent: '',
    networkTrafficKbps: ''
  });
  const [filterServer, setFilterServer] = useState('');
  const [sortBy, setSortBy] = useState('default');
  const [editingId, setEditingId] = useState(null);

  // Модальное окно детального просмотра записи
  const [selectedMetric, setSelectedMetric] = useState(null);

  // Модальное окно подтверждения удаления
  const [metricToDelete, setMetricToDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadData = async (searchQuery = '') => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetchMetrics(searchQuery);
      setMetrics(response.data.data || response.data);
    } catch (err) {
      console.error('Ошибка загрузки:', err);
      setError('Не удалось подключиться к серверу. Проверьте, запущен ли бэкенд.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const handler = setTimeout(() => {
      loadData(filterServer);
    }, 400);

    return () => {
      clearTimeout(handler);
    };
  }, [filterServer]);

  useEffect(() => {
    const loadHistory = async () => {
      try {
        const res = await fetchAlertsHistory();
        if (res.data.success) {
          setLiveAlerts(res.data.data.slice(0, 3));
        }
      } catch (err) {
        console.error('Не удалось загрузить историю алертов из MongoDB', err);
      }
    };
    loadHistory();

    const handleNewAlert = (newAlert) => {
      setLiveAlerts((prev) => [newAlert, ...prev].slice(0, 3));
    };

    socket.on('broadcast-alert', handleNewAlert);

    return () => {
      socket.off('broadcast-alert', handleNewAlert);
    };
  }, []);

  const triggerTestAlert = () => {
    socket.emit('server-alert', {
      serverId: 'srv-prod-01',
      message: 'Внимание: Превышен критический порог загрузки CPU!',
      timestamp: new Date().toISOString()
    });
  };

  const handleDeleteLastAlert = async () => {
    if (liveAlerts.length === 0 || isDeletingLastAlert) return;

    const lastAlert = liveAlerts[0];
    const previousAlerts = [...liveAlerts];

    setIsDeletingLastAlert(true);
    setLiveAlerts((prev) => prev.slice(1));

    try {
      if (lastAlert?._id) {
        await deleteAlert(lastAlert._id);
      }
    } catch (err) {
      console.error('Ошибка удаления последнего алерта:', err);
      alert('Не удалось удалить последнее уведомление на сервере.');
      setLiveAlerts(previousAlerts);
    } finally {
      setIsDeletingLastAlert(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.serverId || form.cpuUsagePercent === '' || form.ramUsagePercent === '' || form.diskUsagePercent === '') return;

    const formattedData = {
      serverId: form.serverId.trim(),
      cpuUsagePercent: parseFloat(form.cpuUsagePercent),
      ramUsagePercent: parseFloat(form.ramUsagePercent),
      diskUsagePercent: parseFloat(form.diskUsagePercent),
      networkTrafficKbps: form.networkTrafficKbps !== '' ? parseFloat(form.networkTrafficKbps) : 0,
    };

    if (editingId !== null) {
      const previousMetrics = [...metrics];
      setMetrics(metrics.map(item => item.id === editingId ? { ...item, ...formattedData } : item));
      const currentEditingId = editingId;
      setEditingId(null);
      setForm({ serverId: '', cpuUsagePercent: '', ramUsagePercent: '', diskUsagePercent: '', networkTrafficKbps: '' });

      try {
        await updateMetric(currentEditingId, formattedData);
      } catch (err) {
        console.error('Ошибка обновления на сервере:', err);
        alert('Ошибка при обновлении на сервере. Изменения откатаны.');
        setMetrics(previousMetrics);
      }
    } else {
      const tempId = Date.now();
      const optimisticItem = { id: tempId, ...formattedData, createdAt: new Date().toISOString() };

      setMetrics([optimisticItem, ...metrics]);
      setForm({ serverId: '', cpuUsagePercent: '', ramUsagePercent: '', diskUsagePercent: '', networkTrafficKbps: '' });

      try {
        const response = await addMetric(formattedData);
        if (response.data && (response.data.data || response.data.id)) {
          const savedItem = response.data.data || response.data;
          setMetrics(prev => prev.map(item => item.id === tempId ? savedItem : item));
        }
      } catch (err) {
        console.error('Ошибка добавления на сервере:', err);
        alert('Не удалось сохранить запись на сервере.');
        setMetrics(prev => prev.filter(item => item.id !== tempId));
      }
    }
  };

  const handleEditClick = (item) => {
    setEditingId(item.id);
    setForm({
      serverId: item.serverId,
      cpuUsagePercent: item.cpuUsagePercent,
      ramUsagePercent: item.ramUsagePercent,
      diskUsagePercent: item.diskUsagePercent,
      networkTrafficKbps: item.networkTrafficKbps || ''
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setForm({ serverId: '', cpuUsagePercent: '', ramUsagePercent: '', diskUsagePercent: '', networkTrafficKbps: '' });
  };

  const openDetailsModal = (item) => {
    setSelectedMetric(item);
  };

  const closeDetailsModal = () => {
    setSelectedMetric(null);
  };

  const openDeleteModal = (item) => {
    setMetricToDelete(item);
  };

  const closeDeleteModal = () => {
    if (isDeleting) return;
    setMetricToDelete(null);
  };

  const confirmDelete = async () => {
    if (!metricToDelete) return;
    const id = metricToDelete.id;
    const previousMetrics = [...metrics];

    setIsDeleting(true);
    setMetrics(metrics.filter((item) => item.id !== id));
    if (editingId === id) handleCancelEdit();

    try {
      await deleteMetric(id);
      setMetricToDelete(null);
    } catch (err) {
      console.error('Ошибка удаления:', err);
      alert('Не удалось удалить запись на сервере.');
      setMetrics(previousMetrics);
      setMetricToDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const sortedMetrics = [...metrics].sort((a, b) => {
    if (sortBy === 'cpu-desc') return (b.cpuUsagePercent || 0) - (a.cpuUsagePercent || 0);
    if (sortBy === 'cpu-asc') return (a.cpuUsagePercent || 0) - (b.cpuUsagePercent || 0);
    if (sortBy === 'name') {
      return (a.serverId || '').localeCompare(b.serverId || '', 'ru');
    }
    return 0;
  });

  return (
    <div className="dashboard-container">
      <div className="dashboard-wrapper">

        <header className="dashboard-header">
          <h1 className="dashboard-title">
            Dashboard <span>Метрики серверов</span>
          </h1>
          <div>
            {loading && <span className="sync-status">⏳ Синхронизация с сервером...</span>}
          </div>
        </header>

        {error && (
          <div className="error-box">
            <p><strong>Ошибка:</strong> {error}</p>
            <button onClick={() => loadData(filterServer)} className="retry-button">
              Повторить попытку
            </button>
          </div>
        )}

        {/* Блок WebSocket уведомлений (только 3 последние) */}
        <div className="card" style={{ marginBottom: '20px', padding: '15px', background: '#fff3f3', border: '1px solid #ffcccc' }}>
          <h3>Система оповещений в реальном времени</h3>
          {userRole === 'admin' && (
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '10px' }}>
              <button
                type="button"
                onClick={triggerTestAlert}
                className="btn-primary"
                style={{ background: '#d9534f' }}
              >
                Симулировать сбой сервера
              </button>

              <button
                type="button"
                onClick={handleDeleteLastAlert}
                className="btn-secondary"
                disabled={liveAlerts.length === 0 || isDeletingLastAlert}
              >
                {isDeletingLastAlert ? 'Удаление...' : 'Удалить последний алерт'}
              </button>
            </div>
          )}

          <div style={{ marginTop: '15px', maxHeight: '200px', overflowY: 'auto' }}>
            <h4 style={{ margin: '0 0 10px 0', fontSize: '14px', color: '#666' }}>Последние 3 уведомления</h4>
            <ul style={{ paddingLeft: '20px', margin: 0 }}>
              {liveAlerts.length === 0 ? (
                <li style={{ color: '#666', listStyleType: 'none', marginLeft: '-20px' }}>Нет активных тревог.</li>
              ) : (
                liveAlerts.map((alert, index) => {
                  let displayTime = alert.timestamp || '';

                  if (alert.timestamp) {
                    const parsedDate = new Date(alert.timestamp);
                    if (!isNaN(parsedDate.getTime())) {
                      displayTime = parsedDate.toLocaleTimeString();
                    }
                  }

                  return (
                    <li key={alert._id || index} style={{ color: '#d9534f', fontWeight: 'bold', marginBottom: '6px' }}>
                      <span>[{displayTime}] Сервер {alert.serverId}: {alert.message}</span>
                      {userRole === 'admin' && alert.serverId && (
                        <button
                          type="button"
                          onClick={() =>
                            onCreateIncidentFromAlert?.({
                              serverId: alert.serverId,
                              severity: 'CRITICAL',
                              message: alert.message,
                              resolved: false,
                            })
                          }
                          className="btn-details"
                          style={{ marginLeft: '10px', padding: '2px 8px', fontSize: '12px' }}
                        >
                          В инцидент
                        </button>
                      )}
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        </div>

        {loading && metrics.length === 0 ? (
          <div className="loading-state">
            <div className="spinner">Загрузка данных с сервера...</div>
          </div>
        ) : (
          <>
            {/* Форма добавления / редактирования (ТОЛЬКО ДЛЯ АДМИНА) */}
            {userRole === 'admin' && (
              <div className="card form-card">
                <h3 className="card-title">
                  {editingId !== null ? `Редактирование записи #${editingId}` : 'Добавить новую запись'}
                </h3>
                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div className="form-grid">
                    <input
                      type="text" placeholder="ID Сервера" value={form.serverId}
                      onChange={e => setForm({ ...form, serverId: e.target.value })}
                      required className="form-input"
                    />
                    <input
                      type="number" step="0.1" min="0" max="100" placeholder="CPU %" value={form.cpuUsagePercent}
                      onChange={e => setForm({ ...form, cpuUsagePercent: e.target.value })}
                      required className="form-input"
                    />
                    <input
                      type="number" step="0.1" min="0" max="100" placeholder="RAM %" value={form.ramUsagePercent}
                      onChange={e => setForm({ ...form, ramUsagePercent: e.target.value })}
                      required className="form-input"
                    />
                    <input
                      type="number" step="0.1" min="0" max="100" placeholder="Диск %" value={form.diskUsagePercent}
                      onChange={e => setForm({ ...form, diskUsagePercent: e.target.value })}
                      required className="form-input"
                    />
                    <input
                      type="number" step="0.01" min="0" placeholder="Kbps" value={form.networkTrafficKbps}
                      onChange={e => setForm({ ...form, networkTrafficKbps: e.target.value })}
                      className="form-input"
                    />
                  </div>

                  <div className="form-actions">
                    <button type="submit" className="btn-primary">
                      {editingId !== null ? 'Сохранить изменения' : '+ Добавить метрику'}
                    </button>
                    {editingId !== null && (
                      <button type="button" onClick={handleCancelEdit} className="btn-secondary">
                        Отмена
                      </button>
                    )}
                  </div>
                </form>
              </div>
            )}

            {/* Панель фильтрации и сортировки */}
            <div className="card filter-panel">
              <div style={{ flex: 1 }}>
                <input
                  type="text"
                  placeholder="🔍 Поиск по ID сервера (на сервере)..."
                  value={filterServer}
                  onChange={e => setFilterServer(e.target.value)}
                  className="search-input"
                />
              </div>
              <div>
                <select
                  value={sortBy}
                  onChange={e => setSortBy(e.target.value)}
                  className="sort-select"
                >
                  <option value="default">Сортировка: по умолчанию</option>
                  <option value="cpu-desc">CPU: от большего к меньшему</option>
                  <option value="cpu-asc">CPU: от меньшего к большему</option>
                  <option value="name">По имени сервера (А-Я)</option>
                </select>
              </div>
            </div>

            {/* Таблица */}
            <div className="card table-container">
              <table className="data-table">
                <colgroup>
                  <col style={{ width: '24%' }} />
                  <col style={{ width: '14%' }} />
                  <col style={{ width: '14%' }} />
                  <col style={{ width: '14%' }} />
                  <col style={{ width: '18%' }} />
                  <col style={{ width: '16%' }} />
                </colgroup>
                <thead>
                  <tr>
                    <th>Сервер</th>
                    <th>CPU</th>
                    <th>RAM</th>
                    <th>Диск</th>
                    <th>Сеть</th>
                    <th className="action-cell">Действия</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedMetrics.length === 0 ? (
                    <tr className="empty-row"><td colSpan={6}>Записей не найдено</td></tr>
                  ) : (
                    sortedMetrics.map((item) => (
                      <tr key={item.id} className={editingId === item.id ? 'editing-row' : ''}>
                        <td>
                          <div className="server-name">{item.serverId}</div>
                          <div className="server-date">
                            {item.createdAt ? new Date(item.createdAt).toLocaleString() : ''}
                          </div>
                        </td>
                        <td>
                          <span className={getUsageBadgeClass(item.cpuUsagePercent, 90)}>
                            {Number(item.cpuUsagePercent || 0).toFixed(1)}%
                          </span>
                        </td>
                        <td>
                          <span className={getUsageBadgeClass(item.ramUsagePercent, 90)}>
                            {Number(item.ramUsagePercent || 0).toFixed(1)}%
                          </span>
                        </td>
                        <td>
                          <span className={getUsageBadgeClass(item.diskUsagePercent, 85)}>
                            {Number(item.diskUsagePercent || 0).toFixed(1)}%
                          </span>
                        </td>
                        <td>{Number(item.networkTrafficKbps || 0).toLocaleString()} Kbps</td>

                        <td className="action-cell">
                          <div className="action-buttons">
                            {userRole === 'admin' ? (
                              <>
                                <button type="button" onClick={() => handleEditClick(item)} className="btn-edit">
                                  Изменить
                                </button>
                                <button type="button" onClick={() => openDeleteModal(item)} className="btn-delete">
                                  Удалить
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openDetailsModal(item)}
                                className="btn-details"
                              >
                                Подробнее
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Модальное окно детального просмотра метрики */}
      {selectedMetric && (
        <div className="modal-backdrop" onClick={closeDetailsModal}>
          <div className="details-modal-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="details-close-btn"
              onClick={closeDetailsModal}
              aria-label="Закрыть окно"
            >
              ×
            </button>

            <div className="details-top-grid">
              <div className="details-meta-box">
                <div className="details-meta-label">ID записи</div>
                <div className="details-id-value">#{selectedMetric.id}</div>
              </div>

              <div className="details-meta-box">
                <div className="details-meta-label">Сервер</div>
                <div className="details-server-value">{selectedMetric.serverId}</div>
              </div>
            </div>

            <hr className="details-divider" />

            <div className="details-metrics-grid">
              <div className="details-metric-box">
                <div className="details-metric-label">CPU</div>
                <div className={getDetailValueClass(selectedMetric.cpuUsagePercent, 90)}>
                  {Number(selectedMetric.cpuUsagePercent || 0).toFixed(0)}%
                </div>
              </div>

              <div className="details-metric-box">
                <div className="details-metric-label">RAM</div>
                <div className={getDetailValueClass(selectedMetric.ramUsagePercent, 90)}>
                  {Number(selectedMetric.ramUsagePercent || 0).toFixed(0)}%
                </div>
              </div>

              <div className="details-metric-box">
                <div className="details-metric-label">Диск</div>
                <div className={getDetailValueClass(selectedMetric.diskUsagePercent, 85)}>
                  {Number(selectedMetric.diskUsagePercent || 0).toFixed(0)}%
                </div>
              </div>
            </div>

            <div className="details-traffic-bar">
              <span className="details-traffic-label">Сетевой трафик:</span>
              <span className="details-traffic-value">
                {Number(selectedMetric.networkTrafficKbps || 0).toLocaleString()} Kbps
              </span>
            </div>

            <div className="details-timestamp">
              Метка времени: {formatTimestamp(selectedMetric)}
            </div>
          </div>
        </div>
      )}

      {/* Модальное окно подтверждения удаления */}
      {metricToDelete && (
        <div className="modal-backdrop" onClick={closeDeleteModal}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-icon-wrapper" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
              </svg>
            </div>
            <h3 className="modal-title">Удалить запись метрики?</h3>
            <p className="modal-text">
              Вы уверены, что хотите удалить запись для сервера <strong>{metricToDelete.serverId}</strong>? Это действие нельзя отменить.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="modal-btn-cancel"
                onClick={closeDeleteModal}
                disabled={isDeleting}
              >
                Отмена
              </button>
              <button
                type="button"
                className="modal-btn-confirm"
                onClick={confirmDelete}
                disabled={isDeleting}
              >
                {isDeleting ? 'Удаление...' : 'Удалить'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}