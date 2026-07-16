const valueColorMap = {
  default: "text-ink",
  green: "text-accent-green",
  red: "text-accent-red",
  orange: "text-accent-orange",
};

export default function StatCard({ label, value, unit, valueColor = "default", subtext, icon }) {
  return (
    <div className="bg-white rounded-xl p-5 flex-1 min-w-[200px] shadow-card hover:shadow-cardHover transition-shadow">
      <div className="flex items-center justify-between">
        <p className="text-muted text-sm font-medium">{label}</p>
        {icon && <span className="text-lg">{icon}</span>}
      </div>
      <p className={`mt-2 text-3xl font-bold ${valueColorMap[valueColor]}`}>
        {value}
        {unit && <span className="text-sm font-semibold ml-1 align-middle text-muted">{unit}</span>}
      </p>
      {subtext && <p className="text-xs mt-2 text-muted">{subtext}</p>}
    </div>
  );
}
