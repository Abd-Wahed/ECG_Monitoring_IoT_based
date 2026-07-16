import { useState } from "react";

const statusColor = {
  Normal: "text-accent-green bg-accent-greenSoft border-accent-green/20",
  High: "text-accent-red bg-accent-redSoft border-accent-red/20",
  Low: "text-accent-red bg-accent-redSoft border-accent-red/20",
  Irregular: "text-accent-yellow bg-accent-yellowSoft border-accent-yellow/20",
};

const statusTextClass = {
  Normal: "text-accent-green",
  High: "text-accent-red",
  Low: "text-accent-red",
  Irregular: "text-accent-yellow",
};

function formatDateTime(iso) {
  const d = new Date(iso);
  const date = d.toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" });
  const time = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  return { date, time };
}

export default function RecentReports({ reports = [], title = "Recent Reports" }) {
  const [selectedReport, setSelectedReport] = useState(null);

  return (
    <div className="bg-white rounded-3xl p-6 flex-1 shadow-card">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-ink font-bold text-lg">{title}</h2>
        <button className="text-accent-orange text-sm font-semibold hover:underline">View all</button>
      </div>

      <div className="grid grid-cols-4 text-muted text-xs font-semibold uppercase tracking-wide pb-2 border-b border-black/5">
        <span>Date &amp; Time</span>
        <span>Avg Heart Rate</span>
        <span>Status</span>
        <span>Report</span>
      </div>

      {reports.length === 0 ? (
        <p className="text-muted text-sm py-6">No reports yet.</p>
      ) : (
        reports.map((r) => {
          const { date, time } = formatDateTime(r.windowEnd);
          return (
            <div key={r._id} className="grid grid-cols-4 items-center py-3 border-b border-black/5 last:border-0">
              <span className="text-ink text-sm">
                {date} <span className="text-muted text-xs">{time}</span>
              </span>
              <span className="text-ink text-sm">{r.avgHeartRate} BPM</span>
              <span className={`text-sm font-semibold ${statusTextClass[r.status] || "text-ink"}`}>{r.status}</span>
              <button 
                onClick={() => setSelectedReport(r)}
                className="text-accent-orange hover:underline text-sm text-left font-semibold"
              >
                View
              </button>
            </div>
          );
        })
      )}

      {/* Report Details Modal */}
      {selectedReport && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-cardHover flex flex-col relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setSelectedReport(null)}
              className="absolute top-4 right-4 text-muted hover:text-ink text-xl font-bold w-8 h-8 rounded-full flex items-center justify-center bg-bg-panelAlt transition-colors"
            >
              &times;
            </button>
            
            <div className="flex items-center gap-2 mb-4">
              <span className="text-2xl">📈</span>
              <div>
                <h3 className="text-ink font-bold text-lg">ECG Health Analysis Report</h3>
                <p className="text-muted text-xs">Device ID: {selectedReport.deviceId}</p>
              </div>
            </div>

            <div className="bg-bg-panelAlt rounded-2xl p-4 mb-4 grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-muted">Average Heart Rate</p>
                <p className="text-2xl font-bold text-ink mt-0.5">{selectedReport.avgHeartRate} <span className="text-xs text-muted">BPM</span></p>
              </div>
              <div>
                <p className="text-xs text-muted">Vitals Status</p>
                <span className={`inline-block text-xs font-bold px-2.5 py-1 rounded-full border mt-1 ${statusColor[selectedReport.status]}`}>
                  {selectedReport.status}
                </span>
              </div>
            </div>

            <div className="mb-4">
              <p className="text-xs text-muted mb-2">Time Window Covered</p>
              <div className="text-sm text-ink bg-bg-panelAlt px-4 py-2.5 rounded-xl border border-black/5">
                <span className="font-medium">From:</span> {new Date(selectedReport.windowStart).toLocaleString()}<br />
                <span className="font-medium">To:</span> {new Date(selectedReport.windowEnd).toLocaleString()}
              </div>
            </div>

            <div className="flex-1">
              <p className="text-xs text-muted mb-2">Trained AI Diagnosis Summary</p>
              <div className="bg-bg-panelAlt border border-accent-orange/10 rounded-2xl p-4 max-h-60 overflow-y-auto">
                <pre className="whitespace-pre-line text-sm text-ink font-sans leading-relaxed">
                  {selectedReport.aiSummary || "No AI diagnosis details generated for this report."}
                </pre>
              </div>
            </div>

            <button
              onClick={() => setSelectedReport(null)}
              className="mt-6 bg-accent-orange hover:bg-accent-orange/90 text-white font-semibold rounded-xl py-3 text-sm transition"
            >
              Dismiss Report
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
