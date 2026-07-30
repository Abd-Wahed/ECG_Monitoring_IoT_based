import { useState } from "react";
import { generateECGReportPDF } from "../utils/pdfGenerator";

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

function getArrhythmiaExplanation(status, aiSummary = "") {
  const summaryLower = (aiSummary || "").toLowerCase();

  if (summaryLower.includes("premature ventricular") || summaryLower.includes("pvc") || summaryLower.includes("ventricular")) {
    return {
      title: "Premature Ventricular Contractions (PVC)",
      explanation: "Early heartbeats originating in the lower ventricles. Frequently caused by stress, caffeine, fatigue, or electrolyte variation.",
      action: "Reduce caffeine and physical stress; monitor regularly.",
      color: "bg-amber-50 border-amber-200 text-amber-900"
    };
  } else if (summaryLower.includes("supraventricular") || summaryLower.includes("afib") || summaryLower.includes("atrial")) {
    return {
      title: "Supraventricular Arrhythmia / AFib",
      explanation: "Irregular electrical activity recorded in the upper heart chambers (Atria). Indicates temporary disruption in atrial conduction.",
      action: "We recommend scheduling an evaluation with a cardiologist.",
      color: "bg-red-50 border-red-200 text-red-900"
    };
  } else if (status === "High" || summaryLower.includes("tachycardia")) {
    return {
      title: "Tachycardia (Elevated Heart Rate)",
      explanation: "Resting heart rate exceeds the normal threshold (above 100 BPM). May be triggered by fever, anxiety, or physical exertion.",
      action: "Rest in a cool room, hydrate, and re-measure after 5-10 minutes.",
      color: "bg-orange-50 border-orange-200 text-orange-900"
    };
  } else if (status === "Low" || summaryLower.includes("bradycardia")) {
    return {
      title: "Bradycardia (Slow Heart Rate)",
      explanation: "Resting heart rate is lower than normal (below 60 BPM). Normal in athletic individuals, but monitor if dizziness occurs.",
      action: "Monitor symptoms and consult a physician if feeling lightheaded.",
      color: "bg-blue-50 border-blue-200 text-blue-900"
    };
  }

  return {
    title: "Normal Sinus Rhythm",
    explanation: "Your heart rate and electrical rhythm are completely within normal parameters (60-100 BPM). Cardiac electrical waveform morphology is stable and healthy.",
    action: "Maintain healthy sleep, hydration, and an active lifestyle.",
    color: "bg-emerald-50 border-emerald-200 text-emerald-900"
  };
}

export default function RecentReports({ reports = [], title = "Recent Reports", onDelete }) {
  const [selectedReport, setSelectedReport] = useState(null);

  return (
    <div className="bg-white rounded-3xl p-6 flex-1 shadow-card">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-ink font-bold text-lg">{title}</h2>
        <button className="text-accent-orange text-sm font-semibold hover:underline">View all</button>
      </div>

      <div className={`grid ${onDelete ? "grid-cols-5" : "grid-cols-4"} text-muted text-xs font-semibold uppercase tracking-wide pb-2 border-b border-black/5`}>
        <span>Date &amp; Time</span>
        <span>Avg Heart Rate</span>
        <span>Status</span>
        <span>Report</span>
        {onDelete && <span>Action</span>}
      </div>

      {reports.length === 0 ? (
        <p className="text-muted text-sm py-6">No reports yet.</p>
      ) : (
        reports.map((r) => {
          const { date, time } = formatDateTime(r.windowEnd);
          return (
            <div key={r._id} className={`grid ${onDelete ? "grid-cols-5" : "grid-cols-4"} items-center py-3 border-b border-black/5 last:border-0`}>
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
              {onDelete && (
                <button
                  onClick={() => {
                    if (window.confirm("Are you sure you want to delete this report?")) {
                      onDelete(r._id);
                    }
                  }}
                  className="text-accent-red hover:underline text-sm text-left font-semibold transition"
                >
                  Delete
                </button>
              )}
            </div>
          );
        })
      )}

      {/* Report Details Modal */}
      {selectedReport && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-cardHover flex flex-col relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setSelectedReport(null)}
              className="absolute top-4 right-4 text-muted hover:text-ink text-xl font-bold w-8 h-8 rounded-full flex items-center justify-center bg-bg-panelAlt transition-colors"
            >
              &times;
            </button>
            
            <div className="flex items-center gap-2 mb-4">
              {/* <span className="text-2xl">📈</span> */}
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

            {/* Plain Language Arrhythmia Explanation */}
            {(() => {
              const exp = getArrhythmiaExplanation(selectedReport.status, selectedReport.aiSummary);
              return (
                <div className={`p-4 rounded-2xl border mb-4 ${exp.color}`}>
                  <p className="font-bold text-sm mb-1">{exp.title}</p>
                  <p className="text-xs leading-relaxed mb-2 opacity-90">{exp.explanation}</p>
                  <p className="text-xs font-semibold">Recommended Action: {exp.action}</p>
                </div>
              );
            })()}

            <div className="mb-4">
              <p className="text-xs text-muted mb-2">Time Window Covered</p>
              <div className="text-sm text-ink bg-bg-panelAlt px-4 py-2.5 rounded-xl border border-black/5">
                <span className="font-medium">From:</span> {new Date(selectedReport.windowStart).toLocaleString()}<br />
                <span className="font-medium">To:</span> {new Date(selectedReport.windowEnd).toLocaleString()}
              </div>
            </div>

            <div className="flex-1 mb-4">
              <p className="text-xs text-muted mb-2">Trained AI Diagnosis Telemetry Summary</p>
              <div className="bg-bg-panelAlt border border-accent-orange/10 rounded-2xl p-4 max-h-48 overflow-y-auto">
                <pre className="whitespace-pre-line text-sm text-ink font-sans leading-relaxed">
                  {selectedReport.aiSummary || "No AI diagnosis details generated for this report."}
                </pre>
              </div>
            </div>

            <div className="flex items-center gap-3 mt-2">
              <button
                onClick={() => generateECGReportPDF(selectedReport)}
                className="flex-1 bg-accent-orange hover:bg-accent-orange/90 text-white font-bold rounded-xl py-3 text-sm transition flex items-center justify-center gap-2 shadow-md"
              >
                <span>📄</span> Download PDF Report
              </button>

              <button
                onClick={() => setSelectedReport(null)}
                className="px-5 bg-bg-panelAlt hover:bg-gray-200 text-ink font-semibold rounded-xl py-3 text-sm transition border border-black/5"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
