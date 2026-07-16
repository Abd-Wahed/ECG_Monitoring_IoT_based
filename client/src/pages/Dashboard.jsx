import { useEffect, useState, useRef } from "react";
import StatCard from "../components/StatCard";
import LiveGraph from "../components/LiveGraph";
import RecentReports from "../components/RecentReports";
import AlertPanel from "../components/AlertPanel";
import { getLatestReading, getReports, getAlerts } from "../services/api";
import { socket } from "../services/socket"; // একীভূত সকেট কানেকশন
import { useAuth } from "../context/AuthContext";

const DEVICE_ID = "esp32-01"; // আমাদের নির্দিষ্ট ESP32 ডিভাইসের আইডি

export default function Dashboard() {
  const { user } = useAuth(); // ইউজার অথেনটিকেশন ডাটা
  const [latest, setLatest] = useState(null); // ডাটাবেস থেকে আসা সর্বশেষ রিডিং
  const [reports, setReports] = useState([]); // রিপোর্ট তালিকা
  const [alerts, setAlerts] = useState([]); // সাম্প্রতিক অ্যালার্টগুলোর তালিকা
  const [ecgValue, setEcgValue] = useState(null); // সরাসরি এপিআই/সকেট দিয়ে পুশ করা লাইভ ভ্যালু
  const [isHardwareActive, setIsHardwareActive] = useState(false);
  const lastActiveRef = useRef(0);

  // এপিআই কল এবং রিয়েল-টাইম সকেট লিসেনার সেটআপ
  useEffect(() => {
    // প্রাথমিক ডাটাগুলো ডাটাবেস থেকে লোড করে নিচ্ছি
    getLatestReading(DEVICE_ID).then(setLatest).catch(() => { });
    getReports(DEVICE_ID).then(setReports).catch(() => { });
    getAlerts(DEVICE_ID).then(setAlerts).catch(() => { });

    function markActive() {
      lastActiveRef.current = Date.now();
      setIsHardwareActive(true);
    }

    // সার্ভার থেকে নতুন বাকেট সেভ হলে সকেটে ডেটা আসবে এবং তা আপডেট করবে
    function handleBucket(bucket) {
      if (bucket.deviceId === DEVICE_ID) {
        setLatest(bucket);
        markActive();
      }
    }

    // নতুন কোনো অ্যালার্ট তৈরি হলে সেটি অ্যালার্ট প্যানেলে যোগ করবে
    function handleAlert(alert) {
      if (alert.deviceId === DEVICE_ID) {
        setAlerts((prev) => [alert, ...prev].slice(0, 10)); // সর্বশেষ ১০টি অ্যালার্ট রাখবে
      }
    }

    // ব্যাকগ্রাউন্ডে বা সেশন শেষে নতুন রিপোর্ট অবজেক্ট তৈরি হলে তালিকায় যুক্ত করা
    function handleReport(report) {
      if (report.deviceId === DEVICE_ID) {
        setReports((prev) => [report, ...prev].slice(0, 10)); // সর্বশেষ ১০টি রিপোর্ট রাখবে
      }
    }

    // সরাসরি /api/ecg-push রাউটের মাধ্যমে পাঠানো লাইভ ডাটা শোনা
    function handleEcgData(data) {
      console.log("ড্যাশবোর্ডে সকেট থেকে ecg-data পেলাম:", data);
      // যদি data একটি স্যাম্পল লিস্ট না হয়ে সাধারণ হার্ট রেট সংখ্যা হয়, তা সেভ করবে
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

    // সকেট ইভেন্টগুলো অন করা
    socket.on("ecg:bucket", handleBucket);
    socket.on("alert:new", handleAlert);
    socket.on("report:new", handleReport); // নতুন রিপোর্টের সকেট লিসেনার
    socket.on("ecg-data", handleEcgData);
    socket.on("ecg:live", handleLive);

    // চেক করতে থাকবে যে হার্ডওয়্যার ডেটা পাঠাচ্ছে কি না
    const checkInterval = setInterval(() => {
      if (Date.now() - lastActiveRef.current > 4000) {
        setIsHardwareActive(false);
      }
    }, 2000);

    // কম্পোনেন্ট আনমাউন্ট হলে লিসেনার এবং ইন্টারভালগুলো রিমুভ করা হবে (মেমোরি লিক রোধ করতে)
    return () => {
      socket.off("ecg:bucket", handleBucket);
      socket.off("alert:new", handleAlert);
      socket.off("report:new", handleReport);
      socket.off("ecg-data", handleEcgData);
      socket.off("ecg:live", handleLive);
      clearInterval(checkInterval);
    };
  }, []);

  // বিপিএম হিসাব: সরাসরি পুশ করা ecgValue থাকলে তা দেখাবে, নতুবা বাকেট থেকে প্রাপ্ত bpm দেখাবে
  const bpm = isHardwareActive ? (ecgValue || latest?.bpm) : "--";

  // লাইভ স্ট্যাটাস ক্লাসিফিকেশন (Normal বা Abnormal)
  const status = !isHardwareActive
    ? "Offline"
    : !latest
      ? "Unknown"
      : latest.leadOff || latest.signalQuality === "disconnected"
        ? "Lead Off"
        : (bpm !== "--" && (bpm > 100 || bpm < 60))
          ? "Abnormal"
          : "Normal";

  // সিগন্যাল মান নির্ধারণ
  const signal = !isHardwareActive
    ? "Offline"
    : latest?.signalQuality
      ? latest.signalQuality.charAt(0).toUpperCase() + latest.signalQuality.slice(1)
      : "Unknown";

  // সিগন্যাল কার্ডের রঙ নির্ধারণ
  const signalColor = !isHardwareActive
    ? "default"
    : signal === "Excellent" || signal === "Good"
      ? "green"
      : signal === "Poor"
        ? "orange"
        : "red";

  // কার্ডের সাবটেক্সট ডাইনামিক করা
  const bpmSubtext = isHardwareActive
    ? "Normal Range: 60-100 BPM"
    : latest?.bpm
      ? `Last recorded: ${latest.bpm} BPM`
      : "No data recorded";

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

  return (
    <div className="flex-1 p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-ink text-2xl font-bold">Hi, {firstName}!</h1>
          <p className="text-muted text-sm mt-1">Here's your heart health overview today</p>
        </div>
        <input
          type="text"
          placeholder="Search here.."
          className="bg-white shadow-card text-sm text-ink placeholder-muted rounded-xl px-4 py-2.5 w-72 outline-none focus:ring-2 focus:ring-accent-orange"
        />
      </div>

      <div className="flex flex-wrap gap-5 mb-6 ">
        <StatCard 
          label="Heart Rate" 
          value={bpm} 
          unit={isHardwareActive ? "BPM" : ""} 
          subtext={bpmSubtext} 
          icon="" 
        />
        <StatCard
          label="Status"
          value={status}
          valueColor={!isHardwareActive ? "default" : status === "Normal" ? "green" : "red"}
          subtext={statusSubtext}
          icon=""
        />
        <StatCard
          label="Signal Quality"
          value={signal}
          valueColor={signalColor}
          subtext={signalSubtext}
          icon=""
        />
      </div>

      <div className="bg-white rounded-none p-6 mb-6 shadow-card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-ink font-bold text-lg">Live ECG Monitoring</h2>
          {isHardwareActive ? (
            <span className="text-xs font-semibold text-accent-green bg-accent-greenSoft px-3 py-1 rounded-full animate-pulse">
              ● Live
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
        <RecentReports reports={reports} />
        <AlertPanel alerts={alerts} />
      </div>
    </div>
  );
}
