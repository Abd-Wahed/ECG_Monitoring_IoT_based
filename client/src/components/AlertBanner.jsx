import { useEffect, useState } from "react";
import { socket } from "../services/socket";

export default function AlertBanner() {
  const [banner, setBanner] = useState(null);

  useEffect(() => {
    function handleNewAlert(alert) {
      setBanner(alert);
      const timer = setTimeout(() => setBanner(null), 6000);
      return () => clearTimeout(timer);
    }

    socket.on("alert:new", handleNewAlert);
    return () => socket.off("alert:new", handleNewAlert);
  }, []);

  if (!banner) return null;

  return (
    <div className="fixed top-6 right-6 z-50 bg-white border-l-4 border-accent-red text-ink px-5 py-3 rounded-xl shadow-cardHover">
      <p className="font-bold text-sm">{banner.type}</p>
      {banner.message && <p className="text-xs text-muted mt-0.5">{banner.message}</p>}
    </div>
  );
}
