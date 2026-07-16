/**
 * Dev helper only - NOT part of the production app.
 * Simulates an ESP32 + AD8232 sending ECG samples over Socket.IO so you
 * can test the client + server + AI service before your hardware is ready.
 *
 * Run:  node simulate-device.js
 * (make sure the server is already running on PORT from .env)
 */
require("dotenv").config();
const { io } = require("socket.io-client");

const SERVER_URL = `http://localhost:${process.env.PORT || 5000}`;
const socket = io(SERVER_URL);

let t = 0;

function fakeEcgSample() {
  // crude sine + spike pattern to look vaguely like a heartbeat waveform
  const base = 2048 + Math.sin(t / 5) * 200;
  const spike = t % 40 === 0 ? 900 : 0;
  t++;
  return Math.round(base + spike);
}

socket.on("connect", () => {
  console.log("[simulator] connected to server:", SERVER_URL);

  setInterval(() => {
    const samples = Array.from({ length: 25 }, fakeEcgSample);
    socket.emit("device:ecg-data", {
      deviceId: "esp32-01",
      samples,
      sampleRateHz: 130,
      leadOff: false,
    });
  }, 200); // ~25 samples every 200ms ≈ 125Hz
});
