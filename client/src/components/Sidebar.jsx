import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const links = [
  { to: "/", label: "Dashboard", icon: "" },
  { to: "/live", label: "Live ECG", icon: "" },
  { to: "/reports", label: "Reports", icon: "" },
  { to: "/history", label: "History", icon: "" },
  { to: "/settings", label: "Settings", icon: "" },
];

export default function Sidebar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate("/login");
  }

  const initial = (user?.displayName || user?.email || "U").charAt(0).toUpperCase();

  return (
    <aside className="w-80 shrink-0 bg-bg-sidebar border-r border-black/5 min-h-screen py-8 px-6 flex flex-col">
      <div className="mb-10 flex items-center gap-2">
        {/* <div className="w-9 h-9 rounded-xl bg-accent-orangeSoft flex items-center justify-center text-lg"></div> */}
        <div>
          <h1 className="text-ink font-bold text-lg leading-tight"> ECG</h1>
          <p className="text-muted text-[11px]">Monitoring System</p>
        </div>
      </div>

      <nav className="flex flex-col gap-1 flex-1">
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.to === "/"}
            className={({ isActive }) =>
              `flex items-center gap-3 text-l py-2.5 px-3 rounded-xl transition-colors ${isActive
                ? "bg-accent-orangeSoft text-accent-orange font-semibold"
                : "text-muted hover:bg-bg-panelAlt hover:text-ink"
              }`
            }
          >
            <span>{link.icon}</span>
            {link.label}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-black/5 pt-4 mt-4">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-9 h-9 rounded-full bg-accent-orange text-white flex items-center justify-center text-sm font-bold">
            {initial}
          </div>
          <div className="overflow-hidden">
            <p className="text-ink text-sm font-semibold truncate">{user?.displayName || "User"}</p>
            <p className="text-muted text-xs truncate">{user?.email}</p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="w-full text-sm py-2 px-3 rounded-xl text-accent-red hover:bg-accent-redSoft text-left font-semibold"
        >
          Logout
        </button>
      </div>
    </aside>
  );
}
