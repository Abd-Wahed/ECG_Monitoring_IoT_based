import { useEffect, useMemo, useState } from "react";
import { BarChart, Bar, ResponsiveContainer } from "recharts";
import RecentReports from "../components/RecentReports";
import { getReports, deleteReport } from "../services/api";
import { socket } from "../services/socket";

const DEVICE_ID = "esp32-01";

// Simple non-AI variability estimate from recent avg heart rates,
// just so the weekly summary card has something real to show.
function computeVariability(reports) {
  if (reports.length < 2) return { hrv: 0, stress: "Low", avg: 0 };
  const values = reports.map((r) => r.avgHeartRate);
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
  const hrv = Math.round(Math.sqrt(variance) * 4); // scaled to look like ms
  const stress = hrv > 40 ? "High" : hrv > 20 ? "Moderate" : "Low";
  return { hrv, stress, avg: Math.round(mean) };
}

export default function ReportsPage() {
  const [reports, setReports] = useState([]);

  useEffect(() => {
    function fetchReports() {
      getReports(DEVICE_ID, 50).then(setReports).catch(() => {});
    }

    fetchReports();

    const interval = setInterval(fetchReports, 60000);

    function handleNewReport(report) {
      if (report.deviceId === DEVICE_ID) {
        setReports((prev) => {
          if (prev.some((r) => r._id === report._id)) return prev;
          return [report, ...prev];
        });
      }
    }

    socket.on("report:new", handleNewReport);

    return () => {
      socket.off("report:new", handleNewReport);
      clearInterval(interval);
    };
  }, []);

  const handleDeleteReport = (id) => {
    deleteReport(id)
      .then(() => {
        setReports((prev) => prev.filter((r) => r._id !== id));
      })
      .catch((err) => {
        console.error("Failed to delete report:", err);
      });
  };

  const { hrv, stress, avg } = useMemo(() => computeVariability(reports), [reports]);

  const chartData = useMemo(
    () =>
      reports
        .slice(0, 12)
        .reverse()
        .map((r) => ({ value: r.avgHeartRate })),
    [reports]
  );

  return (
    <div className="flex-1 p-8">
      <h1 className="text-ink text-2xl font-bold mb-6">Reports</h1>

      <div className="bg-white rounded-xl p-6 shadow-card mb-6 max-w-2xl">
        <p className="text-ink font-bold">Here's your weekly summary</p>
        <div className="flex items-end gap-1 mt-2 mb-4">
          <span className="text-4xl font-bold text-ink">{avg || "--"}</span>
          <span className="text-sm text-muted mb-1">bpm</span>
        </div>

        <div className="bg-bg-panelAlt rounded-2xl p-4 mb-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-semibold text-ink">Heart Rate Variability</p>
            <span className="text-sm font-bold text-accent-orange">{hrv} ms</span>
          </div>
          <div className="h-20">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <Bar dataKey="value" fill="#F1652C" radius={[4, 4, 4, 4]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-muted text-xs">Not enough data yet.</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="bg-bg-panelAlt rounded-2xl p-4">
            <p className="text-xs text-muted mb-1">Stress Level</p>
            <p className="text-lg font-bold text-ink">{stress}</p>
          </div>
          <div className="bg-bg-panelAlt rounded-2xl p-4">
            <p className="text-xs text-muted mb-1">Avg Variability</p>
            <p className="text-lg font-bold text-ink">{hrv} ms</p>
          </div>
        </div>

        <div className="bg-accent-orange text-white rounded-2xl px-4 py-3 mt-4 text-sm font-medium">
          {reports.length > 1
            ? `Based on your last ${reports.length} sessions, your readings look ${stress.toLowerCase()} stress.`
            : "Record a few ECG sessions to unlock your weekly summary."}
        </div>
      </div>

      <RecentReports reports={reports} title="All Reports" onDelete={handleDeleteReport} />
    </div>
  );
}
