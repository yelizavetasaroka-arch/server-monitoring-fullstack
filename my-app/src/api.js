import axios from "axios";

// Если VITE_API_URL равен '/', значит мы работаем через Nginx (Docker)
const isProxy = import.meta.env.VITE_API_URL === "/";

const api = axios.create({
  // В Docker используем пустую строку (относительные пути), локально - localhost:3000
  baseURL: isProxy
    ? ""
    : import.meta.env.VITE_API_URL || "http://localhost:3000",
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// Метрики серверов
export const fetchMetrics = (search = "") =>
  api.get("/api/metrics", { params: { search } });

export const addMetric = (metric) => api.post("/api/metrics", metric);

export const updateMetric = (id, updated) =>
  api.put(`/api/metrics/${id}`, updated);

export const deleteMetric = (id) => api.delete(`/api/metrics/${id}`);

// Авторизация
export const login = async (email, password) => {
  const response = await api.post("/auth/login", { email, password });
  return response.data;
};

// Оповещения (MongoDB)
export const fetchAlertsHistory = () => api.get("/api/alerts");

export const deleteAlert = (id) => api.delete(`/api/alerts/${id}`);

// Инциденты (PostgreSQL)
export const fetchIncidents = () => api.get("/api/incidents");

export const addIncident = (incident) => api.post("/api/incidents", incident);

export const updateIncident = (id, updated) =>
  api.put(`/api/incidents/${id}`, updated);

export const deleteIncident = (id) => api.delete(`/api/incidents/${id}`);

export default api;
