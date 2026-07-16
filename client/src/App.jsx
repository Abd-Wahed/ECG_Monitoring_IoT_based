import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import Sidebar from "./components/Sidebar";
import AlertBanner from "./components/AlertBanner";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Dashboard from "./pages/Dashboard";
import LiveEcgPage from "./pages/LiveEcgPage";
import ReportsPage from "./pages/ReportsPage";
import PatientHistory from "./pages/PatientHistory";
import SettingsPage from "./pages/SettingsPage";

function AppLayout({ children }) {
  return (
    <div className="flex h-screen bg-bg overflow-hidden">
      {/* বাম পাশে ফিক্সড সাইডবার */}
      <Sidebar />
      {/* ডান পাশে স্ক্রোলযোগ্য মেইন কন্টেন্ট এরিয়া */}
      <main className="flex-1 h-screen overflow-y-auto">
        {children}
      </main>
      <AlertBanner />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />

          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <Dashboard />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/live"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <LiveEcgPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <ReportsPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/history"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <PatientHistory />
                </AppLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedRoute>
                <AppLayout>
                  <SettingsPage />
                </AppLayout>
              </ProtectedRoute>
            }
          />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
