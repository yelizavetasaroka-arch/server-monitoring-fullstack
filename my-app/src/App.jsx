import React, { useState, useEffect, useCallback } from 'react';
import Login from './components/Login';
import ServerMetricsList from './components/ServerMetricsList';
import AnalyticsCharts from './components/AnalyticsCharts';
import IncidentsTab from './components/IncidentsTab';
import './App.css';

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userRole, setUserRole] = useState(null);
  const [userEmail, setUserEmail] = useState(null);
  const [activeTab, setActiveTab] = useState('metrics');
  const [incidentDraft, setIncidentDraft] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const role = localStorage.getItem('userRole');
    const email = localStorage.getItem('userEmail');

    if (token) {
      setIsAuthenticated(true);
      setUserRole(role || 'user');
      setUserEmail(email);
    }
    setLoading(false);
  }, []);

  const handleLoginSuccess = (role) => {
    setIsAuthenticated(true);
    setUserRole(role);
    setUserEmail(localStorage.getItem('userEmail'));
    setActiveTab('metrics');
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('userRole');
    localStorage.removeItem('userEmail');
    setIsAuthenticated(false);
    setUserRole(null);
    setUserEmail(null);
    setIncidentDraft(null);
    setActiveTab('metrics');
  };

  const handleCreateIncidentFromAlert = (prefill) => {
    setIncidentDraft(prefill);
    setActiveTab('incidents');
  };

  const handleClearDraft = useCallback(() => {
    setIncidentDraft(null);
  }, []);

  if (loading) {
    return <div className="app-loading">Загрузка...</div>;
  }

  if (!isAuthenticated) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  const canSeeAnalytics = userRole === 'admin' || userRole === 'user';

  return (
    <div className="app-shell">
      <div className="app-header">
        <div className="user-info">
          <span className="user-role-badge">
            {userRole === 'admin' ? 'Администратор' : 'Пользователь'}
          </span>
          <span className="user-email">{userEmail}</span>
        </div>

        <div className="header-actions">
          <button
            type="button"
            onClick={() => setActiveTab('metrics')}
            className={`nav-tab-btn ${activeTab === 'metrics' ? 'nav-tab-btn--active' : ''}`}
          >
            Метрики
          </button>

          {canSeeAnalytics && (
            <button
              type="button"
              onClick={() => setActiveTab('analytics')}
              className={`nav-tab-btn ${activeTab === 'analytics' ? 'nav-tab-btn--active' : ''}`}
            >
              Графики
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('incidents')}
            className={`nav-tab-btn ${activeTab === 'incidents' ? 'nav-tab-btn--active' : ''}`}
          >
            Инциденты
          </button>

          <button type="button" onClick={handleLogout} className="btn-logout">
            Выйти
          </button>
        </div>
      </div>

      <main className="app-main">
        {activeTab === 'analytics' && canSeeAnalytics ? (
          <AnalyticsCharts onBack={() => setActiveTab('metrics')} />
        ) : activeTab === 'incidents' ? (
          <IncidentsTab
            userRole={userRole}
            draftIncident={incidentDraft}
            onClearDraft={handleClearDraft}
          />
        ) : (
          <ServerMetricsList
            userRole={userRole}
            onCreateIncidentFromAlert={handleCreateIncidentFromAlert}
          />
        )}
      </main>

      <footer className="app-footer">
        Система мониторинга серверов · 2026
      </footer>
    </div>
  );
}