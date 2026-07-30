import { useEffect, useState } from "react";
import { getHistory, deleteHistory } from "../services/api";

export default function PatientHistory() {
  const [buckets, setBuckets] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getHistory("esp32-01")
      .then(setBuckets)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleDelete = (id) => {
    if (window.confirm("Are you sure you want to delete this ECG history record?")) {
      deleteHistory(id)
        .then(() => {
          setBuckets((prev) => prev.filter((b) => b._id !== id));
        })
        .catch((err) => {
          console.error("Failed to delete history item:", err);
          alert("Failed to delete record.");
        });
    }
  };

  return (
    <div className="flex-1 p-8">
      <h1 className="text-ink text-2xl font-bold mb-6">History</h1>
      <div className="bg-white rounded-3xl p-6 shadow-card">
        <div className="grid grid-cols-4 text-muted text-xs font-semibold uppercase tracking-wide pb-2 border-b border-black/5">
          <span>Recorded At</span>
          <span>Signal</span>
          <span>AI Prediction</span>
          <span className="text-right">Action</span>
        </div>

        {loading ? (
          <p className="text-muted text-sm py-6">Loading history...</p>
        ) : buckets.length === 0 ? (
          <p className="text-muted text-sm py-6">No historical data yet. Start a Live ECG session first.</p>
        ) : (
          buckets.map((b) => (
            <div key={b._id} className="grid grid-cols-4 items-center py-3 border-b border-black/5 last:border-0 text-sm">
              <span className="text-ink">{new Date(b.recordedAt).toLocaleString()}</span>
              <span className="text-muted capitalize">{b.signalQuality}</span>
              <span className="text-accent-orange font-semibold">{b.aiPrediction?.label ?? "--"}</span>
              <div className="text-right">
                <button
                  onClick={() => handleDelete(b._id)}
                  className="text-accent-red hover:underline font-semibold"
                >
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
