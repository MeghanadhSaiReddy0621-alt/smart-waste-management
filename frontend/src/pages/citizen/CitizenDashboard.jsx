import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Award,
  Bell,
  CalendarCheck,
  CalendarPlus,
  Camera,
  CheckCircle2,
  Clock,
  FileWarning,
  MapPin,
  Package,
  Truck,
} from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import StatCard from "../../components/StatCard";
import StatusBadge from "../../components/StatusBadge";
import { useAuth } from "../../context/AuthContext";
import api from "../../services/api";

export default function CitizenDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get("/users/citizen-dashboard")
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, []);

  const stats = data?.stats || {};
  const upcoming = data?.upcoming_pickup;
  const recent = data?.recent_pickups || [];
  const notifications = data?.notifications || [];

  return (
    <DashboardLayout title="Citizen Dashboard">
      <div className="space-y-6">
        {/* Welcome Banner */}
        <div className="card bg-gradient-to-r from-green-800 to-emerald-700 text-white p-5 sm:p-6 border-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-2xl font-bold text-white backdrop-blur">
                {(user?.full_name || "C").charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-100">Welcome back</p>
                <h2 className="text-xl sm:text-2xl font-bold text-white">{user?.full_name}</h2>
                <p className="text-xs sm:text-sm text-emerald-100">{user?.address} &middot; {user?.area}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 backdrop-blur self-start sm:self-center">
              <Award className="h-5 w-5 text-amber-300" />
              <div>
                <p className="text-[11px] text-emerald-100">Recycling Balance</p>
                <p className="text-lg font-bold leading-tight">{stats.reward_points ?? user?.reward_points ?? 0} pts</p>
              </div>
            </div>
          </div>
        </div>

        {/* 4 Quick Action Buttons */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Link to="/citizen/schedule" className="card p-4 flex items-center gap-3 hover:border-green-400 hover:bg-emerald-50/40">
            <div className="rounded-xl bg-green-100 p-2.5 text-green-700 shrink-0">
              <CalendarPlus className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-green-900 truncate">Schedule Pickup</p>
              <p className="text-xs text-slate-500 truncate">Book waste collection</p>
            </div>
          </Link>
          <Link to="/citizen/track" className="card p-4 flex items-center gap-3 hover:border-sky-400 hover:bg-sky-50/40">
            <div className="rounded-xl bg-sky-100 p-2.5 text-sky-700 shrink-0">
              <MapPin className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-green-900 truncate">Track Garbage Vehicle</p>
              <p className="text-xs text-slate-500 truncate">Live truck map</p>
            </div>
          </Link>
          <Link to="/citizen/classify" className="card p-4 flex items-center gap-3 hover:border-indigo-400 hover:bg-indigo-50/40">
            <div className="rounded-xl bg-indigo-100 p-2.5 text-indigo-700 shrink-0">
              <Camera className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-green-900 truncate">Classify Waste</p>
              <p className="text-xs text-slate-500 truncate">AI photo scanner</p>
            </div>
          </Link>
          <Link to="/citizen/complaints" className="card p-4 flex items-center gap-3 hover:border-amber-400 hover:bg-amber-50/40">
            <div className="rounded-xl bg-amber-100 p-2.5 text-amber-700 shrink-0">
              <FileWarning className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-green-900 truncate">Report Missed Pickup</p>
              <p className="text-xs text-slate-500 truncate">Submit complaint</p>
            </div>
          </Link>
        </div>

        {/* 6 Required Dashboard Stat Cards */}
        {loading ? (
          <div className="card p-6 text-center text-sm text-slate-500">Loading dashboard metrics...</div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
            <StatCard title="Total Pickups" value={stats.total_pickups ?? 0} icon={Package} accent="green" />
            <StatCard title="Upcoming Pickups" value={stats.upcoming_pickups ?? 0} icon={CalendarCheck} accent="blue" />
            <StatCard title="Completed Pickups" value={stats.completed_pickups ?? 0} icon={CheckCircle2} accent="teal" />
            <StatCard title="Pending Pickups" value={stats.pending_pickups ?? 0} icon={Clock} accent="amber" />
            <StatCard title="Reward Points" value={stats.reward_points ?? 0} icon={Award} accent="indigo" />
            <StatCard title="Missed Complaints" value={stats.missed_pickup_complaints ?? 0} icon={AlertTriangle} accent="rose" />
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Upcoming Collection Details */}
          <div className="card p-5 lg:col-span-1 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-green-900">Upcoming Collection</h3>
              <Truck className="h-5 w-5 text-green-700" />
            </div>
            {upcoming ? (
              <div className="space-y-3 rounded-xl bg-slate-50 p-4 border border-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-green-800">{upcoming.pickup_code}</span>
                  <StatusBadge status={upcoming.status} />
                </div>
                <p className="text-sm font-semibold text-slate-800">{upcoming.waste_category}</p>
                <p className="text-xs text-slate-600">{upcoming.scheduled_date} &middot; {upcoming.time_slot}</p>
                <p className="text-xs text-slate-500">{upcoming.address}</p>
                {upcoming.worker_name && (
                  <div className="pt-2 border-t border-slate-200 text-xs text-slate-600">
                    <p>Worker: <span className="font-semibold text-slate-800">{upcoming.worker_name}</span></p>
                    {upcoming.vehicle_registration && (
                      <p>Vehicle: <span className="font-semibold text-slate-800">{upcoming.vehicle_registration}</span></p>
                    )}
                  </div>
                )}
                <Link to="/citizen/track" className="btn-primary w-full text-xs py-2">
                  Track Assigned Vehicle
                </Link>
              </div>
            ) : (
              <div className="rounded-xl bg-slate-50 p-5 text-center space-y-3">
                <p className="text-sm text-slate-500">No upcoming pickup scheduled.</p>
                <Link to="/citizen/schedule" className="btn-primary text-xs">
                  Schedule Now
                </Link>
              </div>
            )}
          </div>

          {/* Recent Pickup History */}
          <div className="card p-5 lg:col-span-1 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-green-900">Recent Pickup History</h3>
              <Link to="/citizen/pickups" className="text-xs font-semibold text-green-700 hover:underline">View All</Link>
            </div>
            {recent.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">No pickups yet.</p>
            ) : (
              <div className="space-y-2.5">
                {recent.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 p-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 truncate">{p.pickup_code} &middot; {p.waste_category}</p>
                      <p className="text-[11px] text-slate-500">{p.scheduled_date} &middot; {p.time_slot}</p>
                    </div>
                    <StatusBadge status={p.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Notifications */}
          <div className="card p-5 lg:col-span-1 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-green-900">Notifications</h3>
              <Link to="/citizen/notifications" className="text-xs font-semibold text-green-700 hover:underline">See All</Link>
            </div>
            {notifications.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">No notifications yet.</p>
            ) : (
              <div className="space-y-2.5">
                {notifications.slice(0, 5).map((n) => (
                  <div key={n.id} className={`rounded-xl border p-3 ${n.is_read ? "border-slate-100 bg-white" : "border-green-200 bg-emerald-50/40"}`}>
                    <div className="flex items-center gap-2">
                      <Bell className="h-3.5 w-3.5 text-green-700 shrink-0" />
                      <p className="text-xs font-semibold text-green-900 truncate">{n.title}</p>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 line-clamp-2">{n.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
