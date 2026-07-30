require("dotenv").config();
const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");
const mongoose = require("mongoose");
const axios = require("axios");

const PORT = process.env.PORT || 5000;
const CLIENT_URL = process.env.CLIENT_URL || "http://localhost:5173";
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://localhost:8000";

// ==========================================
// 1. Database Connection Setup
// ==========================================
async function connectDB() {
  try {
    const uri = process.env.MONGO_URI;
    if (!uri) {
      throw new Error("MONGO_URI is missing in .env");
    }

    await mongoose.connect(uri);
    console.log("[db] MongoDB Atlas successfully connected!");
  } catch (err) {
    console.error("[db] Connection failed:", err.message);
    // Retry connection every 5 seconds on failure
    setTimeout(connectDB, 5000);
  }
}

// ==========================================
// 2. Mongoose Schemas & Models
// ==========================================

// Alert Schema (Tracks abnormal heart rate, lead detachment, or poor signal quality)
const alertSchema = new mongoose.Schema(
  {
    deviceId: { type: String, required: true, index: true },
    type: {
      type: String,
      enum: ["High Heart Rate", "Low Heart Rate", "Lead Off Detected", "Poor Signal Quality", "AI Anomaly"],
      required: true,
    },
    severity: {
      type: String,
      enum: ["critical", "warning", "info"],
      default: "warning",
    },
    message: { type: String, default: "" },
    resolved: { type: Boolean, default: false },
  },
  { timestamps: true }
);
const Alert = mongoose.model("Alert", alertSchema);

// ECG Telemetry Bucket Schema (Stores 1-second window of ADC samples)
const ecgBucketSchema = new mongoose.Schema(
  {
    deviceId: { type: String, required: true, index: true },
    samples: { type: [Number], required: true }, // ADC sample raw values
    sampleRateHz: { type: Number, default: 130 },
    bpm: { type: Number, default: null },
    leadOff: { type: Boolean, default: false }, // AD8232 electrode lead off state
    signalQuality: {
      type: String,
      enum: ["excellent", "good", "poor", "disconnected", "unknown"],
      default: "unknown",
    },
    aiPrediction: {
      label: { type: String, default: null }, // AI classification (e.g. normal, ventricular)
      confidence: { type: Number, default: null },
    },
    hrv: { type: Number, default: null }, // Dynamic HRV (ms)
    stressLevel: { type: String, default: null }, // Dynamic stress level (Low, Moderate, High)
    recordedAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);
const EcgBucket = mongoose.model("EcgBucket", ecgBucketSchema);

// Patient Report Schema (Aggregates ECG metrics & AI diagnosis summary over session windows)
const reportSchema = new mongoose.Schema(
  {
    deviceId: { type: String, required: true, index: true },
    avgHeartRate: { type: Number, required: true },
    status: {
      type: String,
      enum: ["Normal", "High", "Low", "Irregular"],
      default: "Normal",
    },
    aiSummary: { type: String, default: "" }, // Generated AI clinical summary
    windowStart: { type: Date, required: true },
    windowEnd: { type: Date, required: true },
  },
  { timestamps: true }
);
const Report = mongoose.model("Report", reportSchema);


// ==========================================
// 3. AI Service Helper (FastAPI Inference)
// ==========================================
// Transmits telemetry window samples to FastAPI AI Service for model prediction
async function getAIPrediction({ deviceId, samples, sampleRateHz, bpm }) {
  try {
    const { data } = await axios.post(
      `${AI_SERVICE_URL}/predict`,
      { deviceId, samples, sampleRateHz, bpm },
      { timeout: 4000 }
    );

    return {
      label: data.label ?? "unknown",
      confidence: data.confidence ?? 0,
    };
  } catch (err) {
    console.warn("[aiService] prediction failed, falling back to default:", err.message);
    return { label: "unavailable", confidence: 0 };
  }
}


// ==========================================
// 4. Signal Processing & Analysis Helpers
// ==========================================
const BUCKET_SIZE = 250; // Samples per DB bucket
const buffers = new Map(); // In-memory buffer per device ID

// Advanced signal quality & noise analysis function
function analyzeSignal(samples, leadOff) {
  if (leadOff) {
    return { signalQuality: "poor", status: "Abnormal" };
  }
  if (!samples.length) {
    return { signalQuality: "unknown", status: "Unknown" };
  }

  let diffSum = 0;
  for (let i = 1; i < samples.length; i++) {
    diffSum += Math.abs(samples[i] - samples[i - 1]);
  }
  const avgDiff = diffSum / (samples.length - 1);

  const maxVal = Math.max(...samples);
  const minVal = Math.min(...samples);
  const range = maxVal - minVal;

  let signalQuality = "excellent";
  if (range < 50) {
    signalQuality = "disconnected"; // Flat line indicating detached electrodes
  } else if (avgDiff > 150) {
    signalQuality = "poor"; // Excessive random noise
  } else if (range < 250 || avgDiff > 80) {
    signalQuality = "good";
  }

  return { signalQuality, range, avgDiff };
}

// QRS Peak Detection Algorithm for accurate Heart Rate (BPM) estimation
function estimateBPM(samples, sampleRateHz) {
  if (samples.length === 0) return 0;

  const maxVal = Math.max(...samples);
  const minVal = Math.min(...samples);
  const range = maxVal - minVal;

  if (range < 100) return 0;

  const threshold = minVal + range * 0.7; // 70% dynamic peak threshold
  let peakIndices = [];

  for (let i = 1; i < samples.length - 1; i++) {
    if (samples[i] > threshold && samples[i] > samples[i - 1] && samples[i] > samples[i + 1]) {
      if (peakIndices.length === 0 || i - peakIndices[peakIndices.length - 1] > 40) {
        peakIndices.push(i);
      }
    }
  }

  if (peakIndices.length < 2) return 0;

  let totalInterval = 0;
  for (let i = 1; i < peakIndices.length; i++) {
    totalInterval += (peakIndices[i] - peakIndices[i - 1]);
  }
  const avgIntervalSamples = totalInterval / (peakIndices.length - 1);
  const avgIntervalSeconds = avgIntervalSamples / sampleRateHz;

  if (avgIntervalSeconds === 0) return 0;
  const calculatedBpm = Math.round(60 / avgIntervalSeconds);

  if (calculatedBpm < 40 || calculatedBpm > 220) return 0;
  return calculatedBpm;
}

const lastAlertTime = new Map();

// Evaluates telemetry parameters and raises real-time alert with 30s cooldown
async function maybeRaiseAlert(io, deviceId, bpm, leadOff, signalQuality, aiPrediction) {
  let alertDoc = null;

  if (leadOff || signalQuality === "disconnected") {
    alertDoc = { type: "Lead Off Detected", severity: "warning", message: "Electrode disconnected." };
  } else if (signalQuality === "poor") {
    alertDoc = { type: "Poor Signal Quality", severity: "warning", message: "Check electrode placement." };
  } else if (bpm > 100) {
    alertDoc = { type: "High Heart Rate", severity: "critical", message: `BPM reached ${bpm}.` };
  } else if (bpm > 0 && bpm < 60) {
    alertDoc = { type: "Low Heart Rate", severity: "critical", message: `BPM dropped to ${bpm}.` };
  } else if (aiPrediction?.label && !["normal", "unavailable", "unknown"].includes(aiPrediction.label)) {
    alertDoc = {
      type: "AI Anomaly",
      severity: "critical",
      message: `Model flagged "${aiPrediction.label}" (${Math.round((aiPrediction.confidence || 0) * 100)}% confidence).`,
    };
  }

  if (alertDoc) {
    const alertKey = `${deviceId}_${alertDoc.type}`;
    const now = Date.now();
    const lastTime = lastAlertTime.get(alertKey) || 0;

    if (now - lastTime > 30000) {
      lastAlertTime.set(alertKey, now);
      const saved = await Alert.create({ deviceId, ...alertDoc });
      io.emit("alert:new", saved);
    }
  }
}

// Simple Moving Average Filter for smoothing raw ECG ADC samples
function simpleMovingAverage(samples, windowSize = 5) {
  let result = [];
  for (let i = 0; i < samples.length; i++) {
    let window = samples.slice(Math.max(0, i - windowSize), i + 1);
    let avg = window.reduce((a, b) => a + b, 0) / window.length;
    result.push(avg);
  }
  return result;
}

// Helper to calculate Stress Level & HRV from BPM and AI classification
function calculateStressAndHRV(bpm, aiLabel, confidence) {
  if (!bpm || bpm <= 0) {
    return { hrv: 0, stressLevel: "Unknown" };
  }

  let hrv = 60;
  let stressLevel = "Low";
  const label = (aiLabel || "unknown").toLowerCase();
  const conf = confidence || 0;

  if (label === "normal") {
    hrv = Math.round(55 + (conf * 20) - (Math.abs(bpm - 70) * 0.25));
    hrv = Math.max(40, Math.min(85, hrv));

    if (bpm > 90 || bpm < 55) {
      stressLevel = "Moderate";
    } else {
      stressLevel = "Low";
    }
  } else if (["arrhythmia", "ventricular", "supraventricular", "fusion"].includes(label)) {
    hrv = Math.round(25 - (conf * 10) + (Math.abs(bpm - 75) * 0.15));
    hrv = Math.max(10, Math.min(35, hrv));

    if (conf >= 0.6) {
      stressLevel = "High";
    } else {
      stressLevel = "Moderate";
    }
  } else {
    hrv = Math.round(45 - (Math.abs(bpm - 75) * 0.3));
    hrv = Math.max(30, Math.min(60, hrv));

    if (bpm > 95 || bpm < 50) {
      stressLevel = "High";
    } else if (bpm > 80 || bpm < 60) {
      stressLevel = "Moderate";
    } else {
      stressLevel = "Low";
    }
  }

  return { hrv, stressLevel };
}

// Live telemetry processing pipeline
async function processEcgData(io, deviceId, samples, sampleRateHz, leadOff) {
  if (!buffers.has(deviceId)) {
    buffers.set(deviceId, { samples: [], sampleRateHz });
  }
  const buf = buffers.get(deviceId);

  const smoothedSamples = simpleMovingAverage(samples, 5);
  buf.samples.push(...smoothedSamples);
  buf.sampleRateHz = sampleRateHz;

  // Broadcast live samples for dashboard graph
  io.emit("ecg:live", { deviceId, samples: smoothedSamples, leadOff, timestamp: Date.now() });

  // Store bucket when 250 samples accumulate
  if (buf.samples.length >= BUCKET_SIZE) {
    const windowSamples = buf.samples.splice(0, BUCKET_SIZE);

    const analysis = analyzeSignal(windowSamples, leadOff);
    const signalQuality = analysis.signalQuality;
    const isLeadOff = signalQuality === "disconnected" ? true : leadOff;

    const bpm = estimateBPM(windowSamples, sampleRateHz);

    const aiPrediction = await getAIPrediction({
      deviceId,
      samples: windowSamples,
      sampleRateHz,
      bpm,
    });

    const { hrv, stressLevel } = calculateStressAndHRV(bpm, aiPrediction?.label, aiPrediction?.confidence);

    const bucket = await EcgBucket.create({
      deviceId,
      samples: windowSamples,
      sampleRateHz,
      bpm,
      leadOff: isLeadOff,
      signalQuality,
      aiPrediction,
      hrv,
      stressLevel,
    });

    io.emit("ecg:bucket", bucket);

    await maybeRaiseAlert(io, deviceId, bpm, leadOff, signalQuality, aiPrediction);
  }
}


// ==========================================
// 5. Express & Socket.IO Server Setup
// ==========================================
const app = express();
app.use(cors({ origin: CLIENT_URL }));
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: CLIENT_URL, methods: ["GET", "POST"] },
});

app.set("io", io);


// ==========================================
// 6. API Routes
// ==========================================

// Health check endpoint
app.get("/api/health", (req, res) => res.json({ status: "ok" }));

// Get latest ECG telemetry reading
app.get("/api/ecg/latest", async (req, res) => {
  try {
    const { deviceId = "esp32-01" } = req.query;
    const latest = await EcgBucket.findOne({ deviceId }).sort({ recordedAt: -1 });
    if (!latest) {
      return res.status(404).json({ message: "No readings yet for this device" });
    }
    res.json(latest);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch latest reading", error: err.message });
  }
});

// Fetch reports list
app.get("/api/ecg/reports", async (req, res) => {
  try {
    const { deviceId = "esp32-01", limit = 10 } = req.query;
    const reports = await Report.find({ deviceId })
      .sort({ windowEnd: -1 })
      .limit(Number(limit));
    res.json(reports);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch reports", error: err.message });
  }
});

// Dynamic clinical report generation with AI classification breakdown
async function generateAISummary(deviceId, windowStart, windowEnd, avgHeartRate) {
  try {
    const buckets = await EcgBucket.find({
      deviceId,
      recordedAt: { $gte: new Date(windowStart), $lte: new Date(windowEnd) }
    });

    if (!buckets || buckets.length === 0) {
      return {
        aiSummary: `ECG session summary. Average Heart Rate was ${avgHeartRate} BPM. No detailed signal telemetry buckets found.`,
        status: avgHeartRate > 100 || avgHeartRate < 60 ? "Abnormal" : "Normal"
      };
    }

    const total = buckets.length;
    const counts = { normal: 0, supraventricular: 0, ventricular: 0, fusion: 0, arrhythmia: 0, unknown: 0 };

    buckets.forEach(b => {
      const l = b.aiPrediction?.label || "unknown";
      counts[l] = (counts[l] || 0) + 1;
    });

    const pctNormal = ((counts.normal || 0) / total) * 100;
    const pctSupra = ((counts.supraventricular || 0) / total) * 100;
    const pctVent = ((counts.ventricular || 0) / total) * 100;
    const pctFusion = ((counts.fusion || 0) / total) * 100;
    const pctArr = ((counts.arrhythmia || 0) / total) * 100;
    const pctAnomaly = 100 - pctNormal;

    let aiSummary = `ECG Session Analysis Details:\n`;
    aiSummary += `- Duration analyzed: ${Math.round((new Date(windowEnd) - new Date(windowStart)) / 1000)} seconds\n`;
    aiSummary += `- Average Heart Rate: ${avgHeartRate} BPM\n`;
    aiSummary += `- AI Signal Analysis:\n`;
    aiSummary += `  * Normal Beats: ${pctNormal.toFixed(1)}%\n`;
    if (pctSupra > 0) aiSummary += `  * Supraventricular Arrhythmia Beats: ${pctSupra.toFixed(1)}%\n`;
    if (pctVent > 0) aiSummary += `  * Premature Ventricular Contractions: ${pctVent.toFixed(1)}%\n`;
    if (pctFusion > 0) aiSummary += `  * Fusion Beats: ${pctFusion.toFixed(1)}%\n`;
    if (pctArr > 0) aiSummary += `  * Other Arrhythmia/Anomalous Beats: ${pctArr.toFixed(1)}%\n`;

    let status = "Normal";
    aiSummary += `\nFinal Diagnostic Result:\n`;

    if (pctAnomaly > 15) {
      status = "Irregular";
      aiSummary += `[WARNING] Patient Condition: IRREGULAR ECG DETECTED. The trained AI model flagged a significant percentage of anomalous heartbeats (${pctAnomaly.toFixed(1)}%). We highly recommend scheduling a clinical consultation with a cardiologist for a thorough assessment.`;
    } else if (avgHeartRate > 100) {
      status = "High";
      aiSummary += `[INFO] Patient Condition: TACHYCARDIA. Average heart rate is elevated (${avgHeartRate} BPM), but the cardiac electrical waveform morphology is primarily normal (${pctNormal.toFixed(1)}%). Advise rest and re-measurement.`;
    } else if (avgHeartRate < 60) {
      status = "Low";
      aiSummary += `[INFO] Patient Condition: BRADYCARDIA. Average heart rate is below normal limits (${avgHeartRate} BPM), but waveform pattern is stable and normal (${pctNormal.toFixed(1)}%). Check patient's active physical fitness context.`;
    } else {
      status = "Normal";
      aiSummary += `[SUCCESS] Patient Condition: STABLE & HEALTHY. The heart rate (${avgHeartRate} BPM) is within normal ranges (60-100 BPM) and the AI model verified ${pctNormal.toFixed(1)}% of cardiac samples as normal. No significant anomalies were identified.`;
    }

    return { aiSummary, status };
  } catch (err) {
    console.error("Error generating AI summary:", err.message);
    return {
      aiSummary: `ECG session summary. Average Heart Rate: ${avgHeartRate} BPM. AI analysis failed due to system error.`,
      status: avgHeartRate > 100 || avgHeartRate < 60 ? "Abnormal" : "Normal"
    };
  }
}

// Create new report route
app.post("/api/ecg/reports", async (req, res) => {
  try {
    const { deviceId = "esp32-01", avgHeartRate, windowStart, windowEnd } = req.body;

    if (!avgHeartRate || !windowStart || !windowEnd) {
      return res.status(400).json({ message: "avgHeartRate, windowStart and windowEnd are required" });
    }

    const { aiSummary, status } = await generateAISummary(deviceId, windowStart, windowEnd, avgHeartRate);

    const report = await Report.create({
      deviceId,
      avgHeartRate,
      status,
      aiSummary,
      windowStart,
      windowEnd,
    });

    const io = req.app.get("io");
    if (io) io.emit("report:new", report);

    res.status(201).json(report);
  } catch (err) {
    res.status(500).json({ message: "Failed to save report", error: err.message });
  }
});

// Fetch recent alerts list
app.get("/api/ecg/alerts", async (req, res) => {
  try {
    const { deviceId = "esp32-01", limit = 10 } = req.query;
    const alerts = await Alert.find({ deviceId })
      .sort({ createdAt: -1 })
      .limit(Number(limit));
    res.json(alerts);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch alerts", error: err.message });
  }
});

// Historical buckets search endpoint
app.get("/api/ecg/history", async (req, res) => {
  try {
    const { deviceId = "esp32-01", from, to } = req.query;
    const filter = { deviceId };
    if (from || to) {
      filter.recordedAt = {};
      if (from) filter.recordedAt.$gte = new Date(from);
      if (to) filter.recordedAt.$lte = new Date(to);
    }
    const buckets = await EcgBucket.find(filter).sort({ recordedAt: -1 }).limit(500);
    res.json(buckets);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch history", error: err.message });
  }
});

// Delete history record route
app.delete("/api/ecg/history/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await EcgBucket.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: "Record not found" });
    }
    res.json({ message: "Record successfully deleted", id });
  } catch (err) {
    res.status(500).json({ message: "Failed to delete record", error: err.message });
  }
});

// Delete report route
app.delete("/api/ecg/reports/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await Report.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: "Report not found" });
    }
    res.json({ message: "Report successfully deleted", id });
  } catch (err) {
    res.status(500).json({ message: "Failed to delete report", error: err.message });
  }
});

// Emergency Twilio SMS Helper Function
async function sendEmergencySMS(toPhone, alertText) {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromPhone = process.env.TWILIO_PHONE_NUMBER;

  if (!accountSid || !authToken || !fromPhone) {
    console.log("[twilio] Twilio credentials not set in .env. Skipping physical SMS trigger.");
    return false;
  }

  try {
    const client = require("twilio")(accountSid, authToken);
    const message = await client.messages.create({
      body: alertText,
      from: fromPhone,
      to: toPhone || process.env.EMERGENCY_CONTACT_PHONE || "+8801700000000",
    });
    console.log("[twilio] Emergency SMS sent successfully:", message.sid);
    return true;
  } catch (err) {
    console.error("[twilio] Failed to send emergency SMS:", err.message);
    return false;
  }
}

// Emergency SOS Trigger Route
app.post("/api/ecg/sos", async (req, res) => {
  try {
    const { deviceId = "esp32-01", message, timestamp } = req.body;

    const sosAlert = await Alert.create({
      deviceId,
      type: "AI Anomaly",
      severity: "critical",
      message: message || "EMERGENCY SOS BUTTON ACTIVATED BY PATIENT!",
    });

    const io = req.app.get("io");
    if (io) io.emit("alert:new", sosAlert);

    // Send SMS via Twilio if configured
    const smsContent = `EMERGENCY ALERT: Patient on device ${deviceId} pressed SOS button! Time: ${new Date(timestamp || Date.now()).toLocaleTimeString()}`;
    await sendEmergencySMS(process.env.EMERGENCY_CONTACT_PHONE, smsContent);

    return res.status(200).json({ status: "success", alert: sosAlert });
  } catch (err) {
    console.error("SOS route error:", err.message);
    return res.status(500).json({ message: "Failed to dispatch SOS", error: err.message });
  }
});

// Push ECG data endpoint from ESP32 hardware or HTTP clients
app.post("/api/ecg-push", async (req, res) => {
  try {
    const { val } = req.body;
    console.log("Data received from ESP32:", val);

    io.emit("ecg-data", val);

    const deviceId = req.body.deviceId || "esp32-01";
    const sampleRateHz = req.body.sampleRateHz || 130;
    const leadOff = req.body.leadOff || false;

    if (val !== undefined && val !== null) {
      lastHardwareDataTime = Date.now();
      const samples = Array.isArray(val) ? val : [Number(val)];
      await processEcgData(io, deviceId, samples, sampleRateHz, leadOff);
    }

    return res.status(200).json({ message: "Data received successfully" });
  } catch (err) {
    console.error("Error handling /api/ecg-push:", err.message);
    return res.status(500).json({ message: "Failed to push ECG data", error: err.message });
  }
});


// ==========================================
// 7. Real-Time Socket.IO Event Handler
// ==========================================
let lastHardwareDataTime = 0;
let simStep = 0;

function generateSyntheticEcgSample() {
  const cycle = simStep % 65;
  simStep++;

  let signal = 2048;
  if (cycle >= 8 && cycle < 14) {
    signal += Math.sin(((cycle - 8) / 6) * Math.PI) * 160;
  } else if (cycle === 24) {
    signal -= 250;
  } else if (cycle >= 25 && cycle <= 27) {
    signal += 1500;
  } else if (cycle === 28) {
    signal -= 450;
  } else if (cycle >= 38 && cycle < 50) {
    signal += Math.sin(((cycle - 38) / 12) * Math.PI) * 320;
  }
  signal += (Math.random() - 0.5) * 30;
  return Math.round(signal);
}

// Background auto-simulation when hardware is quiet for > 4s
setInterval(async () => {
  if (Date.now() - lastHardwareDataTime > 4000) {
    const samples = Array.from({ length: 25 }, generateSyntheticEcgSample);
    await processEcgData(io, "esp32-01", samples, 130, false);
  }
}, 200);

io.on("connection", (socket) => {
  console.log(`[socket] Client connected: ${socket.id}`);

  socket.on("device:ecg-data", async (payload) => {
    try {
      lastHardwareDataTime = Date.now();
      const {
        deviceId = "esp32-01",
        samples = [],
        sampleRateHz = 130,
        leadOff = false,
      } = payload;

      await processEcgData(io, deviceId, samples, sampleRateHz, leadOff);
    } catch (err) {
      console.error("[socket] Error processing device:ecg-data:", err.message);
    }
  });

  socket.on("disconnect", () => {
    console.log(`[socket] Client disconnected: ${socket.id}`);
  });
});


// ==========================================
// 8. Server & Database Startup
// ==========================================
// Automated 1-minute report generation service
setInterval(async () => {
  try {
    console.log("[report-scheduler] Checking database to generate 1-minute report...");
    const deviceId = "esp32-01";

    const latestReport = await Report.findOne({ deviceId }).sort({ windowEnd: -1 });
    let windowStart = latestReport ? latestReport.windowEnd : null;
    const windowEnd = new Date();

    if (!windowStart || (windowEnd.getTime() - windowStart.getTime()) > 5 * 60 * 1000) {
      windowStart = new Date(windowEnd.getTime() - 1 * 60 * 1000);
    }

    console.log(`[report-scheduler] Generating report from ${windowStart.toISOString()} to ${windowEnd.toISOString()}`);

    const recentBuckets = await EcgBucket.find({
      deviceId,
      recordedAt: { $gte: windowStart, $lte: windowEnd }
    });

    if (recentBuckets.length === 0) {
      console.log(`[report-scheduler] No recent data for ${deviceId} in this window. Skipping report generation.`);
      return;
    }

    const validBpms = recentBuckets.map(b => b.bpm).filter(bpm => bpm && bpm > 0);
    const avgHeartRate = validBpms.length > 0
      ? Math.round(validBpms.reduce((sum, val) => sum + val, 0) / validBpms.length)
      : 75;

    const { aiSummary, status } = await generateAISummary(deviceId, windowStart, windowEnd, avgHeartRate);

    const report = await Report.create({
      deviceId,
      avgHeartRate,
      status,
      aiSummary,
      windowStart,
      windowEnd,
    });

    console.log(`[report-scheduler] Automated report successfully generated: ${report._id}`);

    io.emit("report:new", report);
  } catch (err) {
    console.error("[report-scheduler] Error generating automated report:", err.message);
  }
}, 1 * 60 * 1000);


connectDB().then(() => {
  server.listen(PORT, () => {
    console.log(`[server] Smart ECG backend running on port ${PORT}`);
  });
});
