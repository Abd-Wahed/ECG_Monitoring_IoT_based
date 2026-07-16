import { useEffect, useRef, useState } from "react";
import LiveGraph from "../components/LiveGraph";
import { socket } from "../services/socket";
import { saveReport } from "../services/api";

const DEVICE_ID = "esp32-01";

function formatTimer(totalSeconds) {
  const m = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const s = String(totalSeconds % 60).padStart(2, "0");
  return `${m}:${s}`;
}

export default function LiveEcgPage() {
  const [bpm, setBpm] = useState(null);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [saved, setSaved] = useState(false);
  const samplesRef = useRef([]);
  const intervalRef = useRef(null);
  const windowStartRef = useRef(null);

  useEffect(() => {
    function handleBucket(bucket) {
      if (bucket.deviceId !== DEVICE_ID) return;
      setBpm(bucket.bpm);
      if (recording) samplesRef.current.push(bucket.bpm);
    }
    socket.on("ecg:bucket", handleBucket);
    return () => socket.off("ecg:bucket", handleBucket);
  }, [recording]);

  function startRecording() {
    samplesRef.current = [];
    windowStartRef.current = new Date().toISOString();
    setSeconds(0);
    setSaved(false);
    setRecording(true);
    intervalRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
  }

  async function stopRecording() {
    setRecording(false);
    clearInterval(intervalRef.current);

    const collected = samplesRef.current;
    if (collected.length === 0) return;

    const avg = Math.round(collected.reduce((a, b) => a + b, 0) / collected.length);
    const status = avg > 100 || avg < 60 ? "High" : "Normal";

    try {
      await saveReport({
        deviceId: DEVICE_ID,
        avgHeartRate: avg,
        status,
        windowStart: windowStartRef.current,
        windowEnd: new Date().toISOString(),
      });
      setSaved(true);
    } catch (err) {
      console.warn("Could not save session report:", err.message);
    }
  }

  return (
    <div className="flex-1 p-8">
      <h1 className="text-ink text-2xl font-bold mb-6">ECG Recording</h1>

      <div className="bg-white rounded-3xl p-8 shadow-card max-w-2xl mx-auto text-center">
        <p className="text-6xl font-bold text-ink">{bpm ?? "--"}</p>
        <p className="text-muted text-sm mt-1">bpm</p>

        <div className="my-8">
          <LiveGraph deviceId={DEVICE_ID} height="16rem" />
        </div>

        <div className="flex flex-col items-center gap-4">
          <button
            onClick={recording ? stopRecording : startRecording}
            className={`w-20 h-20 rounded-full flex items-center justify-center text-2xl font-bold border-4 transition-colors ${
              recording
                ? "border-accent-orange text-accent-orange bg-accent-orangeSoft"
                : "border-accent-orange bg-accent-orange text-white"
            }`}
          >
            {recording ? "❚❚" : "▶"}
          </button>
          <p className="text-ink font-semibold text-lg">{formatTimer(seconds)}</p>
          <p className="text-muted text-xs">
            {recording ? "Recording session... tap to stop and save" : "Tap to start an ECG recording session"}
          </p>
          {saved && <p className="text-accent-green text-sm font-semibold">Session saved to Reports ✓</p>}
        </div>
      </div>
    </div>
  );
}
