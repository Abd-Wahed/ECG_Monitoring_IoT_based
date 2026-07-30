import { useEffect, useState, useRef, useMemo } from "react";
import StatCard from "../components/StatCard";
import LiveGraph from "../components/LiveGraph";
import RecentReports from "../components/RecentReports";
import AlertPanel from "../components/AlertPanel";
import SosButton from "../components/SosButton";
import { getLatestReading, getReports, getAlerts, deleteReport } from "../services/api";
import { socket } from "../services/socket"; // Unified Socket.IO connection
import { useAuth } from "../context/AuthContext";

const DEVICE_ID = "esp32-01"; // Specific ESP32 device ID

// Helper function to calculate dynamic stress level & HRV from AI predictions and BPM
function calculateStressAndHRV(bpm, aiLabel, confidence) {
  if (!bpm || bpm === "--" || bpm <= 0) {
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

export default function Dashboard() {
  const { user } = useAuth(); // User authentication context
  const [latest, setLatest] = useState(null); // Latest reading from MongoDB
  const [reports, setReports] = useState([]); // List of reports
  const [alerts, setAlerts] = useState([]); // List of recent active alerts
  const [ecgValue, setEcgValue] = useState(null); // Live value pushed via API/socket
  const [isHardwareActive, setIsHardwareActive] = useState(false);
  const lastActiveRef = useRef(0);

  // Setup API data fetching and real-time socket listeners
  useEffect(() => {
    // Refresh telemetry data from database
    function refreshData() {
      getLatestReading(DEVICE_ID).then(setLatest).catch(() => { });
      getReports(DEVICE_ID).then(setReports).catch(() => { });
      getAlerts(DEVICE_ID).then(setAlerts).catch(() => { });
    }

    // Initial load
    refreshData();

    // Auto-refresh interval (1 minute)
    const refreshInterval = setInterval(refreshData, 60000);

    function markActive() {
      lastActiveRef.current = Date.now();
      setIsHardwareActive(true);
    }

    // Socket listener for new telemetry buckets
    function handleBucket(bucket) {
      if (bucket.deviceId === DEVICE_ID) {
        setLatest(bucket);
      }
    }

    // Socket listener for newly raised alerts
    function handleAlert(alert) {
      if (alert.deviceId === DEVICE_ID) {
        setAlerts((prev) => {
          if (prev.some((a) => a._id === alert._id)) return prev;
          return [alert, ...prev].slice(0, 10);
        });
      }
    }

    // Socket listener for newly generated 1-minute reports
    function handleReport(report) {
      if (report.deviceId === DEVICE_ID) {
        setReports((prev) => {
          if (prev.some((r) => r._id === report._id)) return prev;
          return [report, ...prev].slice(0, 10);
        });
      }
    }

    // Socket listener for raw pushed data via /api/ecg-push
    function handleEcgData(data) {
      if (data !== undefined && typeof data !== "object") {
        setEcgValue(data);
      }
      markActive();
    }

    function handleLive(payload) {
      if (payload.deviceId === DEVICE_ID) {
        markActive();
      }
    }

    // Attach socket listeners
    socket.on("ecg:bucket", handleBucket);
    socket.on("alert:new", handleAlert);
    socket.on("report:new", handleReport);
    socket.on("ecg-data", handleEcgData);
    socket.on("ecg:live", handleLive);

    // Periodically check if hardware streams are active
    const checkInterval = setInterval(() => {
      if (Date.now() - lastActiveRef.current > 4000) {
        setIsHardwareActive(false);
      }
    }, 2000);

    // Cleanup listeners and intervals on component unmount
    return () => {
      socket.off("ecg:bucket", handleBucket);
      socket.off("alert:new", handleAlert);
      socket.off("report:new", handleReport);
      socket.off("ecg-data", handleEcgData);
      socket.off("ecg:live", handleLive);
      clearInterval(checkInterval);
      clearInterval(refreshInterval);
    };
  }, []);

  // Handler for deleting reports
  const handleDeleteReport = (id) => {
    deleteReport(id)
      .then(() => {
        setReports((prev) => prev.filter((r) => r._id !== id));
      })
      .catch((err) => {
        console.error("Failed to delete report:", err);
      });
  };

  // Heart rate computation
  const bpm = isHardwareActive ? (ecgValue || latest?.bpm) : "--";

  // Live vitals status classification
  const status = !isHardwareActive
    ? "Offline"
    : !latest
      ? "Unknown"
      : latest.leadOff || latest.signalQuality === "disconnected"
        ? "Lead Off"
        : (bpm !== "--" && (bpm > 100 || bpm < 60))
          ? "Abnormal"
          : "Normal";

  // Signal quality
  const signal = !isHardwareActive
    ? "Offline"
    : latest?.signalQuality
      ? latest.signalQuality.charAt(0).toUpperCase() + latest.signalQuality.slice(1)
      : "Unknown";

  // Signal card color
  const signalColor = !isHardwareActive
    ? "default"
    : signal === "Excellent" || signal === "Good"
      ? "green"
      : signal === "Poor"
        ? "orange"
        : "red";

  // Dynamic Stress & HRV computation
  const { hrvVal, stressVal } = useMemo(() => {
    if (!isHardwareActive || bpm === "--") {
      return { hrvVal: "--", stressVal: "Offline" };
    }

    if (latest && latest.hrv !== undefined && latest.hrv !== null && latest.stressLevel) {
      return { hrvVal: latest.hrv, stressVal: latest.stressLevel };
    }

    const { hrv, stressLevel } = calculateStressAndHRV(bpm, latest?.aiPrediction?.label, latest?.aiPrediction?.confidence);
    return { hrvVal: hrv, stressVal: stressLevel };
  }, [isHardwareActive, latest, bpm]);

  const statusSubtext = !isHardwareActive
    ? "Device is disconnected"
    : status === "Normal"
      ? "All vitals are stable"
      : "Needs attention";

  const signalSubtext = !isHardwareActive
    ? "No signal detected"
    : signal === "Excellent" || signal === "Good"
      ? "Strong Signal"
      : "Check electrodes";

  const firstName = (user?.displayName || "there").split(" ")[0];
  const isLeadOff = latest?.leadOff || latest?.signalQuality === "disconnected";

  return (
    <div className="flex-1 p-8">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-ink text-2xl font-bold">Hi, {firstName}!</h1>
          <p className="text-muted text-sm mt-1">Here's your heart health overview today</p>
        </div>
        <div className="flex items-center gap-3">
          <SosButton deviceId={DEVICE_ID} />
          {/* <input
            type="text"
            placeholder="Search here.."
            className="bg-white shadow-card text-sm text-ink placeholder-muted rounded-xl px-4 py-2.5 w-60 outline-none focus:ring-2 focus:ring-accent-orange"
          /> */}
        </div>
      </div>

      <div className="flex flex-wrap gap-5 mb-6">
        {/* <StatCard 
          label="Heart Rate" 
          value={isHardwareActive ? bpm : "--"} 
          unit={isHardwareActive && bpm !== "--" ? "BPM" : ""} 
          subtext={isHardwareActive ? "Normal Range: 60-100 BPM" : "Device is disconnected"} 
          icon="" 
        /> */}
        <StatCard
          label="Status"
          value={isHardwareActive ? status : "Offline"}
          valueColor={!isHardwareActive ? "default" : status === "Normal" ? "green" : "red"}
          subtext={isHardwareActive ? statusSubtext : "Device is disconnected"}
          icon=""
        />
        <StatCard
          label="Signal Quality"
          value={isHardwareActive ? signal : "Offline"}
          valueColor={isHardwareActive ? signalColor : "default"}
          subtext={isHardwareActive ? signalSubtext : "No signal detected"}
          icon=""
        />
        <StatCard
          label="Stress Level"
          value={isHardwareActive ? stressVal : "Offline"}
          valueColor={!isHardwareActive ? "default" : stressVal === "Low" ? "green" : stressVal === "Moderate" ? "orange" : "red"}
          subtext={isHardwareActive ? "AI live stress analysis" : "No telemetry"}
          icon=""
        />
        <StatCard
          label="HRV"
          value={isHardwareActive ? hrvVal : "--"}
          unit={isHardwareActive && hrvVal !== "--" ? "ms" : ""}
          subtext={isHardwareActive ? "Heart rate variability" : "No telemetry"}
          icon=""
        />
      </div>

      <div className="bg-white rounded-3xl p-6 mb-6 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-3">
            <h2 className="text-ink font-bold text-lg">Live ECG Monitoring</h2>
            {/* Electrode Connection Status Indicator */}
            {isHardwareActive && (
              isLeadOff ? (
                <span className="text-xs font-bold text-accent-red bg-accent-redSoft border border-accent-red/30 px-3 py-1 rounded-full animate-bounce">
                  Electrode Detached (LO+/LO-)
                </span>
              ) : (
                <span className="text-xs font-semibold text-accent-green bg-accent-greenSoft border border-accent-green/30 px-3 py-1 rounded-full">
                  Electrode Connected
                </span>
              )
            )}
          </div>

          {isHardwareActive ? (
            <span className="text-xs font-semibold text-accent-green bg-accent-greenSoft px-3 py-1 rounded-full animate-pulse">
              ● Live Stream
            </span>
          ) : (
            <span className="text-xs font-semibold text-muted bg-bg-panelAlt px-3 py-1 rounded-full">
              ● Offline
            </span>
          )}
        </div>
        <LiveGraph deviceId={DEVICE_ID} />
      </div>

      <div className="flex flex-col md:flex-row gap-5">
        <RecentReports reports={reports} onDelete={handleDeleteReport} />
        <AlertPanel alerts={alerts} />
      </div>
    </div>
  );
}
