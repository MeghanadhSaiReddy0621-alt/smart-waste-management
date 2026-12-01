import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ClipboardList, Clock, MapPin, Navigation, Power, Truck } from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import StatCard from "../../components/StatCard";
import StatusBadge from "../../components/StatusBadge";
import { useAuth } from "../../context/AuthContext";
import api from "../../services/api";

export default function WorkerDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [shiftLoading, setShiftLoading] = useState(false);

  const load = async () => {
    try {
      const res = await api.get("/workers/dashboard");
      setData(res.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleShift = async () => {
    if (!data?.worker) return;
    setShiftLoading(true);
    try {
      const next = !data.worker.shift_active;
      await api.put(`/workers/shift?active=${next}`);
      await load();
    } finally {
      setShiftLoading(false);
    }
  };

  const stats = data?.stats || {};
  const vehicle = data?.vehicle;
  const schedule = data?.todays_schedule || [];

  return (
    <DashboardLayout title="Worker Dashboard">
      <div className="space-y-6">
        {/* Worker Header Card */}
        <div className="card bg-gradient-to-r from-green-800 to-emerald-700 text-white p-5 sm:p-6 border-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-100">
                Collection Crew &middot; {data?.worker?.employee_id || "Field Staff"}
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-white">{user?.full_name}</h2>
              <p className="text-xs sm:text-sm text-emerald-100">
                Zone: {data?.worker?.zone || "Assigned Zone"} &middot; Vehicle:{" "}
                <strong>{vehicle ? `${vehicle.registration_number} (${vehicle.vehicle_type})` : "Unassigned"}</strong>
              </p>
            </div>
            <button
              onClick={toggleShift}
              disabled={shiftLoading}
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition min-h-[44px] ${
                data?.worker?.shift_active
                  ? "bg-white text-green-900 hover:bg-emerald-50"
                  : "bg-amber-400 text-slate-900 hover:bg-amber-300"
              }`}
            >
              <Power className="h-4 w-4" />
              {data?.worker?.shift_active ? "Shift Active (Tap to End)" : "Start Active Shift"}
            </button>
          </div>
        </div>

        {/* Stats */}
        {loading ? (
          <div className="card p-6 text-center text-sm text-slate-500">Loading shift summary...</div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <StatCard title="Assigned Pickups" value={stats.total_assigned ?? 0} icon={ClipboardList} accent="blue" />
            <StatCard title="Completed Pickups" value={stats.completed_pickups ?? 0} icon={CheckCircle2} accent="green" />
            <StatCard title="Pending Pickups" value={stats.pending_pickups ?? 0} icon={Clock} accent="amber" />
            <StatCard title="Assigned Complaints" value={stats.assigned_complaints ?? 0} icon={AlertTriangle} accent="rose" />
          </div>
        )}

        {/* Quick Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Link to="/worker/pickups" className="card p-4 flex items-center gap-3 hover:border-green-400">
            <div className="rounded-xl bg-green-100 p-3 text-green-700"><Truck className="h-5 w-5" /></div>
            <div>
              <p className="text-sm font-bold text-green-900">Manage Assigned Pickups</p>
              <p className="text-xs text-slate-500">Update status, upload collection photo &amp; notes</p>
            </div>
          </Link>
          <Link to="/worker/map" className="card p-4 flex items-center gap-3 hover:border-sky-400">
            <div className="rounded-xl bg-sky-100 p-3 text-sky-700"><MapPin className="h-5 w-5" /></div>
            <div>
              <p className="text-sm font-bold text-green-900">Route Map &amp; Live GPS</p>
              <p className="text-xs text-slate-500">Share vehicle GPS location &amp; report vehicle issues</p>
            </div>
          </Link>
        </div>

        {/* Today's Collection Schedule */}
        <div className="card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-green-900">Today&apos;s Collection Schedule</h3>
            <Link to="/worker/pickups" className="text-xs font-semibold text-green-700 hover:underline">View All</Link>
          </div>

          {schedule.length === 0 ? (
            <p className="text-sm text-slate-500 py-4 text-center">No pickups scheduled yet.</p>
          ) : (
            <div className="space-y-3">
              {schedule.map((p) => (
                <div key={p.id} className="rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-green-800">{p.pickup_code}</span>
                      <StatusBadge status={p.status} />
                      <span className="text-xs font-medium text-slate-500">{p.scheduled_date} &middot; {p.time_slot}</span>
                    </div>
                    <p className="text-sm font-bold text-slate-800">{p.waste_category} &middot; {p.citizen_name}</p>
                    <p className="text-xs text-slate-600">{p.address}</p>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.lat},${p.lng}`)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-secondary text-xs py-2 px-3 min-h-[38px]"
                    >
                      <Navigation className="h-3.5 w-3.5 text-sky-600" />
                      Navigate
                    </a>
                    <Link to="/worker/pickups" className="btn-primary text-xs py-2 px-3 min-h-[38px]">
                      Update Status
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
