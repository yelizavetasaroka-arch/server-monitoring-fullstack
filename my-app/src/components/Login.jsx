import React, { useState } from 'react';
import api from '../api';
import './Login.css';

export default function Login({ onLoginSuccess }) {
  const [isRegister, setIsRegister] = useState(false);
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (isRegister && password !== confirmPassword) {
      return setError('Пароли не совпадают');
    }

    setLoading(true);

    try {
      const endpoint = isRegister ? '/auth/register' : '/auth/login';
      const payload = { email, password };

      const response = await api.post(endpoint, payload);
      
      if (response.data.success && response.data.token) {
        localStorage.setItem('token', response.data.token);
        const userRole = response.data.user?.role || 'user';
        localStorage.setItem('userRole', userRole);
        
        // СОХРАНЯЕМ EMAIL ДЛЯ ХЕДЕРА
        localStorage.setItem('userEmail', response.data.user?.email || email);
        
        onLoginSuccess(userRole);
      } else if (response.data.success && isRegister) {
        setSuccessMsg('Регистрация прошла успешно! Теперь вы можете войти.');
        setIsRegister(false);
        setPassword('');
        setConfirmPassword('');
      }
    } catch (err) {
      console.error('Ошибка:', err);
      setError(err.response?.data?.message || (isRegister ? 'Ошибка при регистрации' : 'Неверный email или пароль'));
    } finally {
      setLoading(false);
    }
  };

  const toggleMode = () => {
    setIsRegister(!isRegister);
    setError(null);
    setSuccessMsg(null);
    setPassword('');
    setConfirmPassword('');
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-header">
          <h2 className="login-title">
            {isRegister ? '📝 Регистрация' : '🛡️ Авторизация'}
          </h2>
          <p className="login-subtitle">Система мониторинга серверов</p>
        </div>

        {error && <div className="login-error">{error}</div>}
        {successMsg && <div className="login-success">{successMsg}</div>}

        <form onSubmit={handleSubmit} className="login-form">
          <div>
            <label className="login-label">Email</label>
            <input
              type="email"
              className="login-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              maxLength={50}
              placeholder="name@example.com"
            />
          </div>

          <div>
            <label className="login-label">Пароль</label>
            <input
              type="password"
              className="login-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              maxLength={50}
              placeholder="••••••••"
            />
          </div>

          {isRegister && (
            <div>
              <label className="login-label">Подтвердите пароль</label>
              <input
                type="password"
                className="login-input"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required={isRegister}
                maxLength={50}
                placeholder="••••••••"
              />
            </div>
          )}

          <button type="submit" className="login-button" disabled={loading}>
            {loading 
              ? 'Обработка...' 
              : (isRegister ? 'Зарегистрироваться' : 'Войти в систему')}
          </button>
        </form>

        <div className="login-toggle">
          {isRegister ? 'Уже есть аккаунт? ' : 'Нет аккаунта? '}
          <button type="button" onClick={toggleMode} className="login-toggle-btn">
            {isRegister ? 'Войти' : 'Зарегистрироваться'}
          </button>
        </div>
      </div>
    </div>
  );
}