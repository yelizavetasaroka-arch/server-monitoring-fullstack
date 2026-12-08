import { io } from "socket.io-client";

// Если работаем через Nginx (Docker), подключаемся к текущему хосту (window.location.origin)
const isProxy = import.meta.env.VITE_API_URL === "/";
const SOCKET_URL = isProxy
  ? window.location.origin
  : import.meta.env.VITE_API_URL || "http://localhost:3000";

export const socket = io(SOCKET_URL, {
  withCredentials: true,
});
