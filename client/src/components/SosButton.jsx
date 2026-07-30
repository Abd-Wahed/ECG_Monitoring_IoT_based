import { useState } from "react";
import axios from "axios";

const API_BASE = "http://localhost:5000";

export default function SosButton({ deviceId = "esp32-01" }) {
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sentStatus, setSentStatus] = useState(null);

  const handleTriggerSos = async () => {
    setLoading(true);
    setSentStatus(null);
    try {
      await axios.post(`${API_BASE}/api/ecg/sos`, {
        deviceId,
        message: "EMERGENCY SOS: Patient pressed emergency button on Smart ECG Dashboard.",
        timestamp: new Date().toISOString(),
      });
      setSentStatus("success");
    } catch (err) {
      console.error("SOS trigger error:", err);
      setSentStatus("error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Trigger Button */}
      <button
        onClick={() => {
          setIsOpen(true);
          setSentStatus(null);
        }}
        className="flex items-center gap-2 bg-accent-red hover:bg-red-600 text-white font-bold px-4 py-2.5 rounded-2xl shadow-lg hover:shadow-red-500/25 transition-all animate-pulse active:scale-95 text-sm"
      >
        <span className="text-lg"></span>
        <span>Emergency SOS</span>
      </button>

      {/* Confirmation & Dispatch Modal */}
      {isOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-none max-w-md w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setIsOpen(false)}
              className="absolute top-4 right-4 text-muted hover:text-ink text-xl font-bold w-8 h-8 rounded-full flex items-center justify-center bg-bg-panelAlt transition-colors"
            >
              &times;
            </button>

            <div className="flex items-center gap-3 mb-4 text-accent-red">
              {/* <span className="text-3xl">🚨</span> */}
              <div>
                <h3 className="text-ink font-bold text-xl">Emergency SOS</h3>
                <p className="text-muted text-xs">Send immediate alert to emergency contacts &amp; doctor</p>
              </div>
            </div>

            <p className="text-ink text-sm mb-4 bg-red-50 text-red-800 p-3 rounded-none border border-red-200">
              Pressing this button will send an immediate emergency alert with your location and live ECG telemetry to your designated emergency contact and physician.
            </p>

            {sentStatus === "success" ? (
              <div className="bg-accent-greenSoft border border-accent-green/30 text-accent-green rounded-xl p-4 mb-4 text-center">
                <p className="font-bold text-sm">Emergency Alert Sent Successfully!</p>
                <p className="text-xs mt-1">Hospital dispatcher and emergency contacts have been notified.</p>
              </div>
            ) : sentStatus === "error" ? (
              <div className="bg-accent-redSoft border border-accent-red/30 text-accent-red rounded-xl p-3 mb-4 text-center text-xs font-semibold">
                Connection error. Please call Emergency Services (999) directly if urgent.
              </div>
            ) : null}

            <div className="flex flex-col gap-2.5">
              <button
                onClick={handleTriggerSos}
                disabled={loading}
                className="w-full bg-accent-red hover:bg-red-600 disabled:opacity-50 text-white font-bold py-3 rounded-xl transition text-sm flex items-center justify-center gap-2"
              >
                {loading ? "Sending Emergency Signal..." : "Confirm & Send Emergency Alert"}
              </button>

              <a
                href="tel:999"
                className="w-full bg-bg-panelAlt hover:bg-gray-200 text-ink font-semibold py-3 rounded-xl transition text-sm text-center flex items-center justify-center gap-2 border border-black/5"
              >
                📞 Call Emergency Hotline (999 )
              </a>

              <button
                onClick={() => setIsOpen(false)}
                className="w-full text-muted hover:text-ink font-semibold text-xs py-2"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
