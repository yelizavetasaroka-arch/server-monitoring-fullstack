import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Chart,
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Legend,
  Tooltip,
} from 'chart.js';
import api from '../api';
import './AnalyticsCharts.css';

Chart.register(
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Legend,
  Tooltip
);

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

const THRESHOLDS = {
  cpu: 90,
  ram: 90,
  disk: 85,
};

const CHART_SERIES = {
  cpu: {
    label: 'CPU (%)',
    borderColor: '#2563eb',
    backgroundColor: 'rgba(37, 99, 235, 0.15)',
  },
  ram: {
    label: 'RAM (%)',
    borderColor: '#16a34a',
    backgroundColor: 'rgba(22, 163, 74, 0.15)',
  },
  disk: {
    label: 'Диск (%)',
    borderColor: '#d97706',
    backgroundColor: 'rgba(217, 119, 6, 0.15)',
  },
  traffic: {
    label: 'Трафик (Kbps)',
    borderColor: '#7c3aed',
    backgroundColor: 'rgba(124, 58, 237, 0.15)',
  },
};

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[;"\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export default function AnalyticsCharts({ onBack }) {
  const [metrics, setMetrics] = useState([]);
  const [selectedServer, setSelectedServer] = useState('ALL');
  const [selectedPeriod, setSelectedPeriod] = useState('ALL'); // 'ALL' | 'MONTH'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadCanvasRef = useRef(null);
  const trafficCanvasRef = useRef(null);
  const loadChartRef = useRef(null);
  const trafficChartRef = useRef(null);

  useEffect(() => {
    let active = true;

    async function loadMetrics() {
      try {
        setLoading(true);
        setError('');
        const res = await api.get('/api/metrics');
        const list = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data?.data)
            ? res.data.data
            : Array.isArray(res.data?.metrics)
              ? res.data.metrics
              : [];

        if (active) {
          setMetrics(list);
        }
      } catch (err) {
        if (active) {
          setError('Не удалось загрузить метрики для графиков.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadMetrics();
    return () => {
      active = false;
    };
  }, []);

  const sortedMetrics = useMemo(() => {
    return [...metrics].sort((a, b) => {
      const tA = new Date(a.timestamp || a.createdAt || 0).getTime();
      const tB = new Date(b.timestamp || b.createdAt || 0).getTime();
      return tA - tB || (Number(a.id) || 0) - (Number(b.id) || 0);
    });
  }, [metrics]);

  const uniqueServers = useMemo(() => {
    return [...new Set(sortedMetrics.map((m) => m.serverId).filter(Boolean))];
  }, [sortedMetrics]);

  const filteredMetrics = useMemo(() => {
    const cutoffTime = Date.now() - THIRTY_DAYS_MS;

    return sortedMetrics.filter((m) => {
      const matchesServer =
        selectedServer === 'ALL' || m.serverId === selectedServer;
      if (!matchesServer) return false;

      if (selectedPeriod === 'MONTH') {
        const rawDate = m.timestamp || m.createdAt;
        if (!rawDate) return false;
        const pointTime = new Date(rawDate).getTime();
        if (Number.isNaN(pointTime)) return false;
        return pointTime >= cutoffTime;
      }

      return true;
    });
  }, [sortedMetrics, selectedServer, selectedPeriod]);

  const kpiSummary = useMemo(() => {
    const count = filteredMetrics.length;
    if (count === 0) {
      return {
        count: 0,
        serversCount: 0,
        avgCpu: '0.0',
        maxCpu: '0.0',
        maxCpuServer: '—',
        avgRam: '0.0',
        maxRam: '0.0',
        criticalCount: 0,
      };
    }

    let cpuSum = 0;
    let ramSum = 0;
    let maxCpu = -Infinity;
    let maxCpuServer = '—';
    let maxRam = -Infinity;
    let criticalCount = 0;
    const serversSet = new Set();

    for (const m of filteredMetrics) {
      const cpu = Number(m.cpuUsagePercent) || 0;
      const ram = Number(m.ramUsagePercent) || 0;
      const disk = Number(m.diskUsagePercent) || 0;

      cpuSum += cpu;
      ramSum += ram;

      if (cpu > maxCpu) {
        maxCpu = cpu;
        maxCpuServer = m.serverId || '—';
      }
      if (ram > maxRam) {
        maxRam = ram;
      }
      if (m.serverId) {
        serversSet.add(m.serverId);
      }
      if (
        cpu > THRESHOLDS.cpu ||
        ram > THRESHOLDS.ram ||
        disk > THRESHOLDS.disk
      ) {
        criticalCount += 1;
      }
    }

    return {
      count,
      serversCount: serversSet.size,
      avgCpu: (cpuSum / count).toFixed(1),
      maxCpu: (maxCpu === -Infinity ? 0 : maxCpu).toFixed(1),
      maxCpuServer,
      avgRam: (ramSum / count).toFixed(1),
      maxRam: (maxRam === -Infinity ? 0 : maxRam).toFixed(1),
      criticalCount,
    };
  }, [filteredMetrics]);

  const handleExportCsv = () => {
    if (filteredMetrics.length === 0) return;

    const headers = [
      'Server ID',
      'Timestamp',
      'CPU (%)',
      'RAM (%)',
      'Disk (%)',
      'Network Traffic (Kbps)',
      'Critical',
    ];

    const rows = filteredMetrics.map((m) => {
      const cpu = Number(m.cpuUsagePercent) || 0;
      const ram = Number(m.ramUsagePercent) || 0;
      const disk = Number(m.diskUsagePercent) || 0;
      const traffic = Number(m.networkTrafficKbps) || 0;
      const rawDate = m.timestamp || m.createdAt || '';
      const dt = rawDate ? new Date(rawDate) : null;
      const formattedDate =
        dt && !Number.isNaN(dt.getTime())
          ? dt.toLocaleString('ru-RU')
          : String(rawDate);
      const isCritical =
        cpu > THRESHOLDS.cpu || ram > THRESHOLDS.ram || disk > THRESHOLDS.disk
          ? 'YES'
          : 'NO';

      return [
        m.serverId ?? '',
        formattedDate,
        cpu,
        ram,
        disk,
        traffic,
        isCritical,
      ]
        .map(escapeCsvCell)
        .join(';');
    });

    const csvContent = '\uFEFF' + [headers.map(escapeCsvCell).join(';'), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const serverPart =
      selectedServer === 'ALL' ? 'all-servers' : String(selectedServer).replace(/[^a-zA-Z0-9_-]/g, '_');
    const periodPart = selectedPeriod === 'MONTH' ? 'last-30d' : 'all-time';
    const datePart = new Date().toISOString().slice(0, 10);

    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `metrics-report_${serverPart}_${periodPart}_${datePart}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    if (loading) return;
    if (!loadCanvasRef.current || !trafficCanvasRef.current) return;

    const labels = filteredMetrics.map((m, idx) => {
      const dt = new Date(m.timestamp || m.createdAt || Date.now());
      const timeStr = Number.isNaN(dt.getTime())
        ? `#${m.id ?? idx + 1}`
        : selectedPeriod === 'MONTH'
          ? dt.toLocaleString('ru-RU', {
              day: '2-digit',
              month: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            })
          : dt.toLocaleTimeString('ru-RU', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            });
      return selectedServer === 'ALL' && m.serverId
        ? `${m.serverId} (${timeStr})`
        : timeStr;
    });

    const cpuData = filteredMetrics.map((m) => Number(m.cpuUsagePercent) || 0);
    const ramData = filteredMetrics.map((m) => Number(m.ramUsagePercent) || 0);
    const diskData = filteredMetrics.map((m) => Number(m.diskUsagePercent) || 0);
    const trafficData = filteredMetrics.map(
      (m) => Number(m.networkTrafficKbps) || 0
    );

    if (loadChartRef.current) {
      loadChartRef.current.destroy();
    }
    if (trafficChartRef.current) {
      trafficChartRef.current.destroy();
    }

    loadChartRef.current = new Chart(loadCanvasRef.current.getContext('2d'), {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            ...CHART_SERIES.cpu,
            data: cpuData,
            borderWidth: 2,
            tension: 0.25,
          },
          {
            ...CHART_SERIES.ram,
            data: ramData,
            borderWidth: 2,
            tension: 0.25,
          },
          {
            ...CHART_SERIES.disk,
            data: diskData,
            borderWidth: 2,
            tension: 0.25,
          },
        ],
      },
      options: {
        responsive: true,
        scales: {
          y: { beginAtZero: true, max: 100 },
        },
      },
    });

    trafficChartRef.current = new Chart(
      trafficCanvasRef.current.getContext('2d'),
      {
        type: 'line',
        data: {
          labels,
          datasets: [
            {
              ...CHART_SERIES.traffic,
              data: trafficData,
              borderWidth: 2,
              tension: 0.25,
            },
          ],
        },
        options: {
          responsive: true,
          scales: {
            y: { beginAtZero: true },
          },
        },
      }
    );

    return () => {
      if (loadChartRef.current) {
        loadChartRef.current.destroy();
        loadChartRef.current = null;
      }
      if (trafficChartRef.current) {
        trafficChartRef.current.destroy();
        trafficChartRef.current = null;
      }
    };
  }, [filteredMetrics, selectedServer, selectedPeriod, loading]);

  return (
    <div className="analytics-container">
      <div className="analytics-header">
        <h2 className="analytics-title">Графики аналитики</h2>
        {onBack && (
          <button type="button" onClick={onBack}>
            Назад к списку метрик
          </button>
        )}
      </div>

      <div className="analytics-filters">
        <div>
          <label htmlFor="reactServerFilter" className="analytics-label">
            Сервер:
          </label>
          <select
            id="reactServerFilter"
            value={selectedServer}
            onChange={(e) => setSelectedServer(e.target.value)}
          >
            <option value="ALL">Все серверы</option>
            {uniqueServers.map((srv) => (
              <option key={srv} value={srv}>
                {srv}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="reactPeriodFilter" className="analytics-label">
            Период:
          </label>
          <select
            id="reactPeriodFilter"
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
          >
            <option value="ALL">За всё время</option>
            <option value="MONTH">За последний месяц</option>
          </select>
        </div>

        <button
          type="button"
          className="analytics-export-btn"
          onClick={handleExportCsv}
          disabled={loading || Boolean(error) || filteredMetrics.length === 0}
        >
          Экспорт в CSV
        </button>
      </div>

      {loading && <p>Загрузка данных графиков...</p>}
      {error && <p className="analytics-error">{error}</p>}

      {!loading && !error && (
        <div className="analytics-kpi-grid">
          <div className="kpi-card">
            <div className="kpi-label">Всего замеров</div>
            <div className="kpi-value">{kpiSummary.count}</div>
            <div className="kpi-subtext">
              Серверов в выборке: {kpiSummary.serversCount}
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-label">Средний CPU</div>
            <div className="kpi-value">{kpiSummary.avgCpu}%</div>
            <div className="kpi-subtext">
              Пик: {kpiSummary.maxCpu}% ({kpiSummary.maxCpuServer})
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-label">Средняя RAM</div>
            <div className="kpi-value">{kpiSummary.avgRam}%</div>
            <div className="kpi-subtext">Пик: {kpiSummary.maxRam}%</div>
          </div>

          <div
            className={`kpi-card ${
              kpiSummary.criticalCount > 0 ? 'kpi-card--danger' : ''
            }`}
          >
            <div className="kpi-label">Критических замеров</div>
            <div className="kpi-value">{kpiSummary.criticalCount}</div>
            <div className="kpi-subtext">
              CPU &gt; {THRESHOLDS.cpu}%, RAM &gt; {THRESHOLDS.ram}%, Диск &gt;{' '}
              {THRESHOLDS.disk}%
            </div>
          </div>
        </div>
      )}

      {!loading && !error && filteredMetrics.length === 0 && (
        <p className="analytics-empty">
          Нет записей метрик за выбранный период.
        </p>
      )}

      {!loading && !error && (
        <>
          <div className="analytics-chart-section">
            <h3>Нагрузка CPU, RAM и Диск (%)</h3>
            <canvas ref={loadCanvasRef} height="100" />
          </div>

          <div>
            <h3>Сетевой трафик (Kbps)</h3>
            <canvas ref={trafficCanvasRef} height="90" />
          </div>
        </>
      )}
    </div>
  );
}