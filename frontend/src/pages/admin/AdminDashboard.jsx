import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileWarning,
  Scale,
  Truck,
  UserCheck,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import DashboardLayout from "../../layouts/DashboardLayout";
import StatCard from "../../components/StatCard";
import api from "../../services/api";

const PIE_COLORS = ["#16a34a", "#0284c7", "#f59e0b", "#7c3aed", "#0d9488", "#ec4899", "#6366f1", "#ef4444"];

export default function AdminDashboard() {
  const [stats, setStats] = useState({});
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.get("/admin/dashboard"), api.get("/admin/analytics")])
      .then(([dRes, aRes]) => {
        setStats(dRes.data.stats || {});
        setAnalytics(aRes.data);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardLayout title="Municipal Authority Dashboard">
      <div className="space-y-6">
        {loading ? (
          <div className="card p-8 text-center text-sm text-slate-500">Loading municipal analytics...</div>
        ) : (
          <>
            {/* 9 Required Stat Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
              <StatCard title="Citizens" value={stats.total_citizens ?? 0} icon={Users} accent="green" />
              <StatCard title="Workers" value={stats.total_workers ?? 0} icon={UserCheck} accent="blue" />
              <StatCard title="Vehicles" value={stats.total_vehicles ?? 0} icon={Truck} accent="indigo" />
              <StatCard title="Total Pickups" value={stats.total_pickups ?? 0} icon={ClipboardList} accent="teal" />
              <StatCard title="Completed" value={stats.completed_pickups ?? 0} icon={CheckCircle2} accent="green" />
              <StatCard title="Pending" value={stats.pending_pickups ?? 0} icon={Clock} accent="amber" />
              <StatCard title="Missed" value={stats.missed_pickups ?? 0} icon={AlertTriangle} accent="rose" />
              <StatCard title="Open Complaints" value={stats.open_complaints ?? 0} icon={FileWarning} accent="rose" />
              <StatCard title="Waste Collected" value={`${stats.total_waste_collected_kg ?? 0} kg`} icon={Scale} accent="green" />
            </div>

            {/* 6 Required Analytics Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* 1. Daily Waste Collection */}
              <div className="card p-5">
                <h2 className="text-base font-bold text-green-900 mb-4">Daily Waste Collection (kg)</h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={analytics?.daily_collection || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Area type="monotone" dataKey="kg" stroke="#16a34a" fill="#bbf7d0" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* 2. Weekly Pickup Statistics */}
              <div className="card p-5">
                <h2 className="text-base font-bold text-green-900 mb-4">Weekly Pickup Statistics</h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics?.weekly_stats || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="week" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="completed" fill="#16a34a" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="pending" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* 3. Monthly Waste Collection */}
              <div className="card p-5">
                <h2 className="text-base font-bold text-green-900 mb-4">Monthly Waste Collection (kg)</h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics?.monthly_collection || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="kg" fill="#0d9488" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* 4. Waste Category Distribution */}
              <div className="card p-5">
                <h2 className="text-base font-bold text-green-900 mb-4">Waste Category Distribution</h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={analytics?.category_distribution || []}
                        dataKey="count"
                        nameKey="category"
                        cx="50%"
                        cy="50%"
                        outerRadius={80}
                        label
                      >
                        {(analytics?.category_distribution || []).map((_, idx) => (
                          <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* 5. Completed vs Pending Pickups */}
              <div className="card p-5">
                <h2 className="text-base font-bold text-green-900 mb-4">Completed vs Pending Pickups</h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={analytics?.completed_vs_pending || []}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={45}
                        outerRadius={80}
                        label
                      >
                        <Cell fill="#16a34a" />
                        <Cell fill="#f59e0b" />
                        <Cell fill="#ef4444" />
                        <Cell fill="#94a3b8" />
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* 6. Area-Wise Waste Collection */}
              <div className="card p-5">
                <h2 className="text-base font-bold text-green-900 mb-4">Area-Wise Waste Collection (kg)</h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics?.area_wise || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="area" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="kg" fill="#15803d" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
