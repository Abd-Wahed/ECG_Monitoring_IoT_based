import axios from "axios";

const API_BASE = import.meta.env.VITE_SERVER_URL || "http://localhost:5000";

const api = axios.create({ baseURL: `${API_BASE}/api` });

export const getLatestReading = (deviceId = "esp32-01") =>
  api.get("/ecg/latest", { params: { deviceId } }).then((r) => r.data);

export const getReports = (deviceId = "esp32-01", limit = 10) =>
  api.get("/ecg/reports", { params: { deviceId, limit } }).then((r) => r.data);

export const getAlerts = (deviceId = "esp32-01", limit = 10) =>
  api.get("/ecg/alerts", { params: { deviceId, limit } }).then((r) => r.data);

export const getHistory = (deviceId = "esp32-01", from, to) =>
  api.get("/ecg/history", { params: { deviceId, from, to } }).then((r) => r.data);

export const saveReport = (report) => api.post("/ecg/reports", report).then((r) => r.data);

export const deleteHistory = (id) => api.delete(`/ecg/history/${id}`).then((r) => r.data);

export const deleteReport = (id) => api.delete(`/ecg/reports/${id}`).then((r) => r.data);

export default api;
