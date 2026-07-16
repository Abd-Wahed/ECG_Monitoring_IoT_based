const severityStyles = {
  critical: "bg-accent-redSoft text-accent-red",
  warning: "bg-accent-yellowSoft text-[#7a5a17]",
  info: "bg-accent-orangeSoft text-accent-orange",
};

function formatTime(iso) {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
}

export default function AlertPanel({ alerts = [] }) {
  return (
    <div className="bg-white rounded-3xl p-6 w-full md:w-[350px] shadow-card">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-ink font-bold text-lg">Alert Panel</h2>
        <button className="text-accent-red text-sm font-semibold hover:underline">View all</button>
      </div>

      <div className="flex flex-col gap-3">
        {alerts.length === 0 ? (
          <p className="text-muted text-sm">No active alerts. All clear.</p>
        ) : (
          alerts.map((a) => (
            <div key={a._id} className={`rounded-2xl px-4 py-3 ${severityStyles[a.severity] || severityStyles.warning}`}>
              <div className="flex justify-between items-start">
                <span className="font-bold text-sm">{a.type}</span>
                <span className="text-xs opacity-70">{formatTime(a.createdAt)}</span>
              </div>
              {a.message && <p className="text-xs mt-1 opacity-80">{a.message}</p>}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
