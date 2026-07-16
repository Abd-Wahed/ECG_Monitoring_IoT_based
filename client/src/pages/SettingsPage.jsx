import { useState } from "react";
import { updateProfile } from "firebase/auth";
import { useAuth } from "../context/AuthContext";
import { auth } from "../firebase";
import { useNavigate } from "react-router-dom";

export default function SettingsPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState(user?.displayName || "");
  const [saved, setSaved] = useState(false);

  const [minBpm, setMinBpm] = useState(() => localStorage.getItem("ecg_min_bpm") || 60);
  const [maxBpm, setMaxBpm] = useState(() => localStorage.getItem("ecg_max_bpm") || 100);

  async function handleSaveProfile(e) {
    e.preventDefault();
    if (auth.currentUser) {
      await updateProfile(auth.currentUser, { displayName: name });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    }
  }

  function handleSaveThresholds(e) {
    e.preventDefault();
    localStorage.setItem("ecg_min_bpm", minBpm);
    localStorage.setItem("ecg_max_bpm", maxBpm);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  async function handleLogout() {
    await logout();
    navigate("/login");
  }

  return (
    <div className="flex-1 p-8 max-w-2xl">
      <h1 className="text-ink text-2xl font-bold mb-6">Settings</h1>

      <div className="bg-white rounded-3xl p-6 shadow-card mb-6">
        <h2 className="text-ink font-bold mb-4">Profile</h2>
        <form onSubmit={handleSaveProfile} className="flex flex-col gap-4">
          <div>
            <label className="text-xs font-semibold text-muted">Full name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full bg-bg-panelAlt rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-accent-orange"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-muted">Email</label>
            <input
              value={user?.email || ""}
              disabled
              className="mt-1 w-full bg-bg-panelAlt rounded-xl px-4 py-3 text-sm text-muted"
            />
          </div>
          <button className="self-start bg-accent-orange text-white font-semibold rounded-xl px-5 py-2.5 text-sm hover:opacity-90">
            Save profile
          </button>
        </form>
      </div>

      <div className="bg-white rounded-3xl p-6 shadow-card mb-6">
        <h2 className="text-ink font-bold mb-1">Alert thresholds</h2>
        <p className="text-muted text-xs mb-4">Used by the backend to flag High / Low heart rate alerts.</p>
        <form onSubmit={handleSaveThresholds} className="flex gap-4">
          <div className="flex-1">
            <label className="text-xs font-semibold text-muted">Min BPM</label>
            <input
              type="number"
              value={minBpm}
              onChange={(e) => setMinBpm(e.target.value)}
              className="mt-1 w-full bg-bg-panelAlt rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-accent-orange"
            />
          </div>
          <div className="flex-1">
            <label className="text-xs font-semibold text-muted">Max BPM</label>
            <input
              type="number"
              value={maxBpm}
              onChange={(e) => setMaxBpm(e.target.value)}
              className="mt-1 w-full bg-bg-panelAlt rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-accent-orange"
            />
          </div>
          <button className="self-end bg-accent-orange text-white font-semibold rounded-xl px-5 py-2.5 text-sm hover:opacity-90 h-fit">
            Save
          </button>
        </form>
      </div>

      {saved && <p className="text-accent-green text-sm font-semibold mb-4">Saved ✓</p>}

      <div className="bg-white rounded-3xl p-6 shadow-card">
        <h2 className="text-ink font-bold mb-4">Account</h2>
        <button
          onClick={handleLogout}
          className="bg-accent-redSoft text-accent-red font-semibold rounded-xl px-5 py-2.5 text-sm hover:opacity-80"
        >
          Logout
        </button>
      </div>
    </div>
  );
}
