import { io } from "socket.io-client";

const SOCKET_URL = import.meta.env.VITE_SERVER_URL || "http://localhost:5000";

// Single shared socket instance for the whole app
export const socket = io(SOCKET_URL, {
  autoConnect: true,
  transports: ["websocket"],
});

socket.on("connect", () => console.log("[socket] connected:", socket.id));
socket.on("connect_error", (err) => console.warn("[socket] connection error:", err.message));
