// প্রয়োজনীয় ডিপেন্ডেন্সি বা লাইব্রেরিগুলো ইম্পোর্ট করা হচ্ছে
require("dotenv").config(); // .env ফাইল থেকে কনফিগারেশন ভ্যারিয়েবল লোড করার জন্য
const express = require("express"); // এক্সপ্রেস ওয়েব ফ্রেমওয়ার্ক ব্যবহারের জন্য
const http = require("http"); // এক্সপ্রেস এর সাথে HTTP সার্ভার তৈরি করার জন্য
const cors = require("cors"); // ক্রস-অরিজিন রিসোর্স শেয়ারিং (CORS) পলিসি হ্যান্ডেল করার জন্য
const { Server } = require("socket.io"); // রিয়েল-টাইম যোগাযোগের জন্য Socket.io লাইব্রেরি
const mongoose = require("mongoose"); // মঙ্গোডিবি ডাটাবেসের সাথে কানেক্ট করার জন্য মঙ্গুজ ওআরএম
const axios = require("axios"); // FastAPI AI সার্ভিসে HTTP রিকোয়েস্ট পাঠানোর জন্য এক্সিওস

// পরিবেশ ভ্যারিয়েবল (Environment variables) থেকে পোর্ট এবং ইউআরএল নিয়ে সেটআপ
const PORT = process.env.PORT || 5000;
const CLIENT_URL = process.env.CLIENT_URL || "http://localhost:5173";
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://localhost:8000";

// ==========================================
// ১. ডাটাবেস কানেকশন সেটআপ (Database Connection)
// ==========================================
async function connectDB() {
  try {
    const uri = process.env.MONGO_URI;
    if (!uri) {
      throw new Error("MONGO_URI is missing in .env");
    }

    // মঙ্গোডিবি এটলাসের সাথে কানেকশন তৈরি করছি
    await mongoose.connect(uri);
    console.log("[db] MongoDB Atlas successfully connected!");
  } catch (err) {
    console.error("[db] Connection failed:", err.message);
    // কানেকশন ফেইল হলে প্রতি ৫ সেকেন্ড পর পর আবার চেষ্টা করবে
    setTimeout(connectDB, 5000);
  }
}

// ==========================================
// ২. মঙ্গুজ স্কিমা এবং মডেলসমূহ (Mongoose Models)
// ==========================================

// অ্যালার্ট স্কিমা (ডিভাইস থেকে আসা অস্বাভাবিক হার্ট রেট বা খারাপ সিগন্যাল ট্র্যাক করতে)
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
  { timestamps: true } // এটি স্বয়ংক্রিয়ভাবে createdAt এবং updatedAt ফিল্ড তৈরি করবে
);
const Alert = mongoose.model("Alert", alertSchema);

// ইসিজি বাকেট স্কিমা (অনেক বেশি ইসিজি ডেটা সহজে এবং দ্রুত সেভ করার জন্য এক সেকেন্ডের ডেটা এক বালতিতে সেভ করা)
const ecgBucketSchema = new mongoose.Schema(
  {
    deviceId: { type: String, required: true, index: true },
    samples: { type: [Number], required: true }, // ADC স্যাম্পল ভ্যালু
    sampleRateHz: { type: Number, default: 130 },
    bpm: { type: Number, default: null },
    leadOff: { type: Boolean, default: false }, // AD8232 ইলেক্ট্রোড খুলে গেছে কি না
    signalQuality: {
      type: String,
      enum: ["excellent", "good", "poor", "unknown"],
      default: "unknown",
    },
    aiPrediction: {
      label: { type: String, default: null }, // এআই এর রেজাল্ট (যেমন normal, arrhythmia ইত্যাদি)
      confidence: { type: Number, default: null },
    },
    recordedAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);
const EcgBucket = mongoose.model("EcgBucket", ecgBucketSchema);

// পেশেন্ট রিপোর্ট স্কিমা (একটি সেশন শেষে ইসিজি এভারেজ এবং এআই সামারি রেকর্ড করা)
const reportSchema = new mongoose.Schema(
  {
    deviceId: { type: String, required: true, index: true },
    avgHeartRate: { type: Number, required: true },
    status: {
      type: String,
      enum: ["Normal", "High", "Low", "Irregular"],
      default: "Normal",
    },
    aiSummary: { type: String, default: "" }, // এআই এর জেনারেট করা সামারি
    windowStart: { type: Date, required: true },
    windowEnd: { type: Date, required: true },
  },
  { timestamps: true }
);
const Report = mongoose.model("Report", reportSchema);


// ==========================================
// ৩. এআই সার্ভিস হেল্পার (AI Service Integration)
// ==========================================
// এই ফাংশনটি দিয়ে সংগৃহীত ইসিজি স্যাম্পলগুলো FastAPI সার্ভিসের এআই মডেল টেস্ট করার জন্য পাঠানো হয়
async function getAIPrediction({ deviceId, samples, sampleRateHz, bpm }) {
  try {
    const { data } = await axios.post(
      `${AI_SERVICE_URL}/predict`,
      { deviceId, samples, sampleRateHz, bpm },
      { timeout: 4000 } // ৪ সেকেন্ডে রেসপন্স না পেলে রিকোয়েস্ট ক্যান্সেল হবে
    );

    return {
      label: data.label ?? "unknown",
      confidence: data.confidence ?? 0,
    };
  } catch (err) {
    // এআই সার্ভিস বন্ধ থাকলেও যেন ড্যাশবোর্ড চালু থাকে তার জন্য ফলব্যাক
    console.warn("[aiService] prediction failed, falling back to default:", err.message);
    return { label: "unavailable", confidence: 0 };
  }
}


// ==========================================
// ৪. কোড প্রসেসিং ও সকেট হেল্পার (BPM & Quality Calculation)
// ==========================================
const BUCKET_SIZE = 250; // ১ সেকেন্ডে কতগুলো স্যাম্পল জমা হলে ডাটাবেসে সেভ হবে
const buffers = new Map(); // ইন-মেমোরি বাফার ডিভাইস আইডি অনুযায়ী স্যাম্পল জমা রাখার জন্য

// সিগন্যাালের নয়েজ ও সংযোগের অবস্থা বিশ্লেষণ করার উন্নত ফাংশন
function analyzeSignal(samples, leadOff) {
  if (leadOff) {
    return { signalQuality: "poor", status: "Abnormal" };
  }
  if (!samples.length) {
    return { signalQuality: "unknown", status: "Unknown" };
  }

  // ১. সিগন্যাল নয়েজ (Variance/difference of adjacent samples) গণনা করি
  let diffSum = 0;
  for (let i = 1; i < samples.length; i++) {
    diffSum += Math.abs(samples[i] - samples[i - 1]);
  }
  const avgDiff = diffSum / (samples.length - 1);

  // স্যাম্পলের রেঞ্জ (সর্বোচ্চ ও সর্বনিম্ন মানের পার্থক্য) বের করি
  const maxVal = Math.max(...samples);
  const minVal = Math.min(...samples);
  const range = maxVal - minVal;

  let signalQuality = "excellent";
  if (range < 50) {
    signalQuality = "disconnected"; // অতি ক্ষুদ্র রেঞ্জ বা ফ্ল্যাট লাইন মানে ইলেক্ট্রোড খুলে গেছে (Disconnected)
  } else if (avgDiff > 150) {
    signalQuality = "poor"; // বড় র্যান্ডম পরিবর্তন মানে অনেক নয়েজ (Poor Quality)
  } else if (range < 250 || avgDiff > 80) {
    signalQuality = "good";
  }

  return { signalQuality, range, avgDiff };
}

// QRS Peak Detection অ্যালগরিদম দিয়ে নিখুঁত হার্ট রেট (BPM) হিসাব করা
function estimateBPM(samples, sampleRateHz) {
  if (samples.length === 0) return 0;
  
  const maxVal = Math.max(...samples);
  const minVal = Math.min(...samples);
  const range = maxVal - minVal;
  
  // সিগন্যাল অত্যন্ত দুর্বল বা ফ্ল্যাট হলে বিট ডিটেক্ট করব না
  if (range < 100) return 0;
  
  const threshold = minVal + range * 0.7; // ৭০% ডাইনামিক পিক থ্রেশহোল্ড
  let peakIndices = [];
  
  // পিকের উচ্চতা ও পাশাপাশি দুটি পিকের নূন্যতম রিফ্র্যাক্টরি পিরিয়ড (~০.৩ সেকেন্ড বা ৪০ স্যাম্পল) চেক করে পিক ডিটেকশন
  for (let i = 1; i < samples.length - 1; i++) {
    if (samples[i] > threshold && samples[i] > samples[i - 1] && samples[i] > samples[i + 1]) {
      if (peakIndices.length === 0 || i - peakIndices[peakIndices.length - 1] > 40) {
        peakIndices.push(i);
      }
    }
  }
  
  if (peakIndices.length < 2) return 0;
  
  // পিকগুলোর গড় দূরত্ব বা ইন্টারভাল দিয়ে নিখুঁত BPM বের করা
  let totalInterval = 0;
  for (let i = 1; i < peakIndices.length; i++) {
    totalInterval += (peakIndices[i] - peakIndices[i - 1]);
  }
  const avgIntervalSamples = totalInterval / (peakIndices.length - 1);
  const avgIntervalSeconds = avgIntervalSamples / sampleRateHz;
  
  if (avgIntervalSeconds === 0) return 0;
  const calculatedBpm = Math.round(60 / avgIntervalSeconds);
  
  // নরমাল হিউম্যান হার্ট রেট রেঞ্জ রিলেটেড ফিল্টার
  if (calculatedBpm < 40 || calculatedBpm > 220) return 0;
  return calculatedBpm;
}

// স্যাম্পল ডাটা চেক করে কোনো সমস্যা থাকলে রিয়েল-টাইম অ্যালার্ট তৈরি এবং ক্লায়েন্টকে পাঠানো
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

  // যদি অ্যালার্ট তৈরি করার মতো সমস্যা পাওয়া যায়, তবে ডাটাবেসে সেভ করে সকেটে পাঠিয়ে দিব
  if (alertDoc) {
    const saved = await Alert.create({ deviceId, ...alertDoc });
    io.emit("alert:new", saved);
  }
}

// সিম্পল মুভিং অ্যাভারেজ ফিল্টার (ECG ডেটা স্মুথ করার জন্য)
function simpleMovingAverage(samples, windowSize = 5) {
  let result = [];
  for (let i = 0; i < samples.length; i++) {
    let window = samples.slice(Math.max(0, i - windowSize), i + 1);
    let avg = window.reduce((a, b) => a + b, 0) / window.length;
    result.push(avg);
  }
  return result;
}

// লাইভ ডেটা প্রসেসিং পাইপলাইন (সকেট ও HTTP POST দুই জায়গা থেকেই এটি কল করা যাবে)
async function processEcgData(io, deviceId, samples, sampleRateHz, leadOff) {
  if (!buffers.has(deviceId)) {
    buffers.set(deviceId, { samples: [], sampleRateHz });
  }
  const buf = buffers.get(deviceId);
  
  // ডেটা স্মুথিং করা হচ্ছে
  const smoothedSamples = simpleMovingAverage(samples, 5);
  buf.samples.push(...smoothedSamples);
  buf.sampleRateHz = sampleRateHz;

  // লাইভ গ্রাফের জন্য সাথে সাথে সব ডাটা ব্রডকাস্ট করছি
  io.emit("ecg:live", { deviceId, samples: smoothedSamples, leadOff, timestamp: Date.now() });

  // যখন বাকেট সাইজ ২৫০ হবে তখন এটি ডাটাবেসে বাকেট আকারে সেভ হবে
  if (buf.samples.length >= BUCKET_SIZE) {
    const windowSamples = buf.samples.splice(0, BUCKET_SIZE);
    
    // উন্নত সিগন্যাল অ্যানালাইসিস এবং ইলেক্ট্রোড খোলা চেক করছি
    const analysis = analyzeSignal(windowSamples, leadOff);
    const signalQuality = analysis.signalQuality;
    const isLeadOff = signalQuality === "disconnected" ? true : leadOff;

    // নিখুঁত পিক ডিটেকশন দিয়ে BPM হিসাব করছি
    const bpm = estimateBPM(windowSamples, sampleRateHz);

    // এআই সার্ভিস থেকে প্রেডিকশন নিয়ে আসছি
    const aiPrediction = await getAIPrediction({
      deviceId,
      samples: windowSamples,
      sampleRateHz,
      bpm,
    });

    // ডাটাবেসে বাকেট সেভ করা
    const bucket = await EcgBucket.create({
      deviceId,
      samples: windowSamples,
      sampleRateHz,
      bpm,
      leadOff: isLeadOff,
      signalQuality,
      aiPrediction,
    });

    // ড্যাশবোর্ডে সর্বশেষ তথ্য পাঠানোর ইভেন্ট
    io.emit("ecg:bucket", bucket);

    // অ্যালার্ট চেক করা
    await maybeRaiseAlert(io, deviceId, bpm, leadOff, signalQuality, aiPrediction);
  }
}


// ==========================================
// ৫. এক্সপ্রেস এবং সকেট ডট আইও সেটআপ (Express & Socket.IO Setup)
// ==========================================
const app = express();
app.use(cors({ origin: CLIENT_URL }));
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: CLIENT_URL, methods: ["GET", "POST"] },
});

// রিকোয়েস্ট অবজেক্টে সকেটের io যুক্ত করে দেওয়া
app.set("io", io);


// ==========================================
// ৬. এপিআই রাউটস (API Routes)
// ==========================================

// হেলথ চেক রাউট
app.get("/api/health", (req, res) => res.json({ status: "ok" }));

// সর্বশেষ ইসিজি ডেটা এবং হার্ট রেট রিডিং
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

// সব শেষ ১০টি বা প্রয়োজনীয় রিপোর্ট লিস্ট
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

// এআই মডেল দিয়ে অ্যানালাইসিস করে ডাইনামিক ক্লিনিকাল রিপোর্ট জেনারেশন ফাংশন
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

    // Calculate final status and patient condition prognosis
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

// নতুন রিপোর্ট সেভ করার রাউট (সেশন শেষে রেকর্ডিং সেভ করতে)
app.post("/api/ecg/reports", async (req, res) => {
  try {
    const { deviceId = "esp32-01", avgHeartRate, windowStart, windowEnd } = req.body;

    if (!avgHeartRate || !windowStart || !windowEnd) {
      return res.status(400).json({ message: "avgHeartRate, windowStart and windowEnd are required" });
    }

    // AI মডেল ব্যবহার করে ডাইনামিক সামারি এবং স্ট্যাটাস নির্ধারণ করা
    const { aiSummary, status } = await generateAISummary(deviceId, windowStart, windowEnd, avgHeartRate);

    const report = await Report.create({
      deviceId,
      avgHeartRate,
      status,
      aiSummary,
      windowStart,
      windowEnd,
    });

    // রিয়েল-টাইম ড্যাশবোর্ডে নতুন রিপোর্ট পাঠানোর জন্য সকেটে ব্রডকাস্ট করি
    const io = req.app.get("io");
    if (io) io.emit("report:new", report);

    res.status(201).json(report);
  } catch (err) {
    res.status(500).json({ message: "Failed to save report", error: err.message });
  }
});

// অ্যালার্ট হিস্ট্রি বা সাম্প্রতিক অ্যালার্ট পাওয়ার রাউট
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

// ঐতিহাসিক ডাটাবেস বাকেট খোঁজার রাউট (History Page এর জন্য)
app.get("/api/ecg/history", async (req, res) => {
  try {
    const { deviceId = "esp32-01", from, to } = req.query;
    const filter = { deviceId };
    if (from || to) {
      filter.recordedAt = {};
      if (from) filter.recordedAt.$gte = new Date(from);
      if (to) filter.recordedAt.$lte = new Date(to);
    }
    const buckets = await EcgBucket.find(filter).sort({ recordedAt: 1 }).limit(500);
    res.json(buckets);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch history", error: err.message });
  }
});

// ESP32 ডিভাইস বা যেকোনো API ক্লায়েন্ট থেকে সরাসরি HTTP POST-এর মাধ্যমে ডাটা পুশ করার রাউট
app.post("/api/ecg-push", async (req, res) => {
  try {
    const { val } = req.body;
    console.log("Data receive from ESP32:", val);
    // res.status(200).json({ message: "Data received successfully" });

    // ক্লায়েন্টদের জন্য রিয়েল-টাইম সকেট ডাটা পাঠিয়ে দিচ্ছি
    io.emit("ecg-data", val);

    // রাউট দিয়ে সরাসরি আসা ডাটা আমরা বাকেটে সেভ ও প্রসেস করব
    const deviceId = req.body.deviceId || "esp32-01";
    const sampleRateHz = req.body.sampleRateHz || 130;
    const leadOff = req.body.leadOff || false;

    if (val !== undefined && val !== null) {
      // যদি val কোনো অ্যারে হয় বা সাধারণ ইন্টিজার হয়, সে অনুযায়ী samples লিস্ট তৈরি করি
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
// ৭. রিয়েল-টাইম সকেট ইভেন্ট হ্যান্ডলার (Socket.IO Connection)
// ==========================================
io.on("connection", (socket) => {
  console.log(`[socket] Client connected: ${socket.id}`);

  // সিমুলেটর বা ডিভাইস থেকে সকেট কানেকশনের মাধ্যমে ডেটা আসলে তা ক্যাচ করি
  socket.on("device:ecg-data", async (payload) => {
    try {
      const {
        deviceId = "esp32-01",
        samples = [],
        sampleRateHz = 130,
        leadOff = false,
      } = payload;

      // ডেটা প্রসেসিং পাইপলাইন কল করি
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
// ৮. সার্ভার ও ডাটাবেস স্টার্টআপ (Server Startup)
// ==========================================
// ==========================================
// ৯. প্রতি ১০ মিনিটে স্বয়ংক্রিয় রিপোর্ট জেনারেশন সার্ভিস
// ==========================================
setInterval(async () => {
  try {
    console.log("[report-scheduler] Checking database to generate 10-minute report...");
    const deviceId = "esp32-01";
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
    const windowEnd = new Date();

    // গত ১০ মিনিটের বাকেট ডেটা রিড করছি
    const recentBuckets = await EcgBucket.find({
      deviceId,
      recordedAt: { $gte: tenMinutesAgo, $lte: windowEnd }
    });

    if (recentBuckets.length === 0) {
      console.log(`[report-scheduler] No recent data for ${deviceId}. Skipping report generation.`);
      return;
    }

    // গড় হার্ট রেট (BPM) হিসাব করা
    const validBpms = recentBuckets.map(b => b.bpm).filter(bpm => bpm && bpm > 0);
    if (validBpms.length === 0) {
      console.log(`[report-scheduler] No valid BPM records found for ${deviceId}. Skipping report.`);
      return;
    }

    const avgHeartRate = Math.round(validBpms.reduce((sum, val) => sum + val, 0) / validBpms.length);
    
    // AI মডেল ব্যবহার করে ডাইনামিক সামারি এবং স্ট্যাটাস নির্ধারণ করা
    const { aiSummary, status } = await generateAISummary(deviceId, tenMinutesAgo, windowEnd, avgHeartRate);

    const report = await Report.create({
      deviceId,
      avgHeartRate,
      status,
      aiSummary,
      windowStart: tenMinutesAgo,
      windowEnd,
    });

    console.log(`[report-scheduler] Automated report successfully generated: ${report._id}`);
    
    // সকেটের মাধ্যমে ক্লায়েন্টদের কাছে নতুন রিপোর্ট পাঠিয়ে দেওয়া
    io.emit("report:new", report);
  } catch (err) {
    console.error("[report-scheduler] Error generating automated report:", err.message);
  }
}, 10 * 60 * 1000); // প্রতি ১০ মিনিট পর পর চলবে


connectDB().then(() => {
  server.listen(PORT, () => {
    console.log(`[server] Smart ECG backend running on port ${PORT}`);
  });
});
