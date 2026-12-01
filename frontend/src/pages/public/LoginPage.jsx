import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Leaf, Lock, Mail, Recycle, ShieldCheck, Truck, User } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

const ROLE_ROUTES = {
  citizen: "/citizen",
  worker: "/worker",
  admin: "/admin",
};

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const expired = searchParams.get("expired") === "1";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password) {
      setError("Please enter both email and password.");
      return;
    }
    setLoading(true);
    try {
      const user = await login(email.trim(), password);
      navigate(ROLE_ROUTES[user.role] || "/citizen", { replace: true });
    } catch (err) {
      setError(err.response?.data?.detail || "Invalid credentials. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (demoEmail) => {
    setEmail(demoEmail);
    setPassword("DemoPass@123");
    setError("");
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-green-600 text-white shadow-md">
          <Recycle className="h-8 w-8" />
        </div>
        <h1 className="mt-4 text-2xl sm:text-3xl font-bold text-green-900">EcoTrack Smart Waste</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Smart City Waste Management &amp; Collection System
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="card p-6 sm:p-8">
          {expired && (
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800">
              Your session expired. Please sign in again.
            </div>
          )}
          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-3 h-4.5 w-4.5 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="input-field pl-10"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3 h-4.5 w-4.5 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="input-field pl-10"
                />
              </div>
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full">
              {loading ? "Signing In..." : "Sign In"}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-100">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 text-center mb-3">
              Development Demo Quick-Fill
            </p>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => fillDemo("citizen@smartwaste.com")}
                className="flex flex-col items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 text-xs font-semibold text-green-900 hover:bg-emerald-100 transition"
              >
                <User className="h-4 w-4 text-green-700" />
                Citizen
              </button>
              <button
                type="button"
                onClick={() => fillDemo("worker@smartwaste.com")}
                className="flex flex-col items-center gap-1 rounded-xl border border-sky-200 bg-sky-50/70 p-2.5 text-xs font-semibold text-sky-900 hover:bg-sky-100 transition"
              >
                <Truck className="h-4 w-4 text-sky-700" />
                Worker
              </button>
              <button
                type="button"
                onClick={() => fillDemo("admin@smartwaste.com")}
                className="flex flex-col items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50/70 p-2.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 transition"
              >
                <ShieldCheck className="h-4 w-4 text-indigo-700" />
                Admin
              </button>
            </div>
            <p className="mt-2.5 text-[11px] text-slate-500 text-center">
              Dev-only seeded accounts (password: <code className="font-mono text-slate-700">DemoPass@123</code>)
            </p>
          </div>

          <div className="mt-6 text-center text-sm text-slate-600">
            New citizen?{" "}
            <Link to="/register" className="font-semibold text-green-700 hover:text-green-800">
              Create a Citizen Account
            </Link>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Leaf className="h-4 w-4 text-green-600" />
          <span>Workers log in with credentials created by Municipal Admin</span>
        </div>
      </div>
    </div>
  );
}
