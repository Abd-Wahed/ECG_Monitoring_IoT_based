import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Signup() {
  const { signup, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setLoading(true);
    try {
      await signup(name, email, password);
      navigate("/");
    } catch (err) {
      setError(friendlyError(err.code));
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleSignUp() {
    setError("");
    setLoading(true);
    try {
      await loginWithGoogle();
      navigate("/");
    } catch (err) {
      setError(friendlyError(err.code));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-bg px-4">
      <div className="w-full max-w-sm bg-white rounded-3xl shadow-card p-8">
        {/* <div className="w-12 h-12 rounded-2xl bg-accent-orangeSoft flex items-center justify-center mb-6 text-2xl">
          ❤️
        </div> */}
        <h1 className="text-2xl font-bold text-ink">Create your account</h1>
        <p className="text-muted text-sm mt-1 mb-6">Start monitoring your heart health today</p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label className="text-xs font-semibold text-muted">Full name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full bg-bg-panelAlt rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-accent-orange"
              placeholder="Emma Watson"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-muted">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full bg-bg-panelAlt rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-accent-orange"
              placeholder="you@example.com"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-muted">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full bg-bg-panelAlt rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-accent-orange"
              placeholder="At least 6 characters"
            />
          </div>

          {error && <p className="text-accent-red text-xs">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="mt-2 bg-accent-orange text-white font-semibold rounded-xl py-3 text-sm hover:opacity-90 transition disabled:opacity-60"
          >
            {loading ? "Creating account..." : "Create account"}
          </button>
        </form>

        <div className="relative my-6">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-bg-panelAlt"></div>
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-white px-2 text-muted">Or continue with</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleGoogleSignUp}
          disabled={loading}
          className="w-full flex items-center justify-center gap-3 bg-bg-panelAlt hover:bg-bg-panelAlt/80 text-ink font-semibold rounded-xl py-3 text-sm transition disabled:opacity-60"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <path d="M21.35 11.1H12v2.7h5.38c-.24 1.28-.96 2.37-2.04 3.1v2.58h3.29c1.92-1.77 3.02-4.38 3.02-7.38 0-.7-.06-1.37-.18-2h-.12z" fill="#4285F4" />
            <path d="M12 20.6c2.59 0 4.77-.86 6.36-2.32l-3.29-2.58c-.91.61-2.08.98-3.07.98-2.37 0-4.38-1.6-5.1-3.75H3.5v2.66c1.58 3.14 4.82 5.01 8.5 5.01z" fill="#34A853" />
            <path d="M6.9 12.93c-.18-.54-.28-1.12-.28-1.73s.1-1.19.28-1.73V6.81H3.5C2.88 8.05 2.53 9.45 2.53 11s.35 2.95.97 4.19l3.4-2.26z" fill="#FBBC05" />
            <path d="M12 5.22c1.41 0 2.68.49 3.68 1.44l2.76-2.76C16.77 2.35 14.59 1.4 12 1.4c-3.68 0-6.92 1.87-8.5 5.01l3.4 2.26c.72-2.15 2.73-3.75 5.1-3.75z" fill="#EA4335" />
          </svg>
          Google
        </button>

        <p className="text-sm text-muted mt-6 text-center">
          Already have an account?{" "}
          <Link to="/login" className="text-accent-orange font-semibold">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

function friendlyError(code) {
  const map = {
    "auth/email-already-in-use": "An account with that email already exists.",
    "auth/invalid-email": "That email address looks invalid.",
    "auth/weak-password": "Please choose a stronger password.",
    "auth/popup-closed-by-user": "Sign-up popup was closed before completion.",
    "auth/cancelled-popup-request": "Sign-up request was cancelled.",
    "auth/unauthorized-domain": "This domain is not authorized for sign-up. Check Firebase settings.",
  };
  return map[code] || "Something went wrong. Please try again.";
}
