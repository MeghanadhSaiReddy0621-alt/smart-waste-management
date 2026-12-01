import React, { useEffect, useState } from "react";
import { Award, Download, Save } from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import api from "../../services/api";

export default function AdminReportsPage() {
  const [analytics, setAnalytics] = useState(null);
  const [rules, setRules] = useState(null);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    Promise.all([api.get("/admin/analytics"), api.get("/admin/reward-rules")]).then(([aRes, rRes]) => {
      setAnalytics(aRes.data);
      setRules(rRes.data.rules);
    });
  }, []);

  const downloadCsv = async (reportType) => {
    const res = await api.get(`/admin/reports/export?report_type=${reportType}`, { responseType: "blob" });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `smart_waste_${reportType}_report.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const saveRules = async (e) => {
    e.preventDefault();
    const numeric = Object.fromEntries(Object.entries(rules).map(([k, v]) => [k, Number(v)]));
    await api.put("/admin/reward-rules", numeric);
    setMsg("Recycling reward point rules updated.");
  };

  return (
    <DashboardLayout title="Municipal Reports & Reward Rules">
      <div className="space-y-6">
        {/* CSV Export */}
        <div className="card p-5 space-y-3">
          <h2 className="text-base font-bold text-green-900">Export Operational Reports (CSV)</h2>
          <p className="text-xs text-slate-500">Download structured spreadsheets for municipal audits and compliance.</p>
          <div className="flex flex-wrap gap-2.5">
            {[
              { id: "daily", label: "Daily & Pickups Report" },
              { id: "weekly", label: "Weekly Pickups CSV" },
              { id: "monthly", label: "Monthly Summary CSV" },
              { id: "category", label: "Waste Category Report" },
              { id: "worker_performance", label: "Worker Performance CSV" },
            ].map((btn) => (
              <button key={btn.id} onClick={() => downloadCsv(btn.id)} className="btn-secondary text-xs">
                <Download className="h-4 w-4 text-green-700" />
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        {/* Worker Performance Table */}
        <div className="card p-5 space-y-3">
          <h2 className="text-base font-bold text-green-900">Worker Performance Summary</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-2.5 pr-4">Worker</th>
                  <th className="py-2.5 px-4">Assigned Pickups</th>
                  <th className="py-2.5 px-4">Completed</th>
                  <th className="py-2.5 pl-4">Total Collected (kg)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(analytics?.worker_performance || []).map((w) => (
                  <tr key={w.worker_id}>
                    <td className="py-2.5 pr-4 font-semibold text-slate-800">{w.name}</td>
                    <td className="py-2.5 px-4">{w.assigned}</td>
                    <td className="py-2.5 px-4 text-green-700 font-semibold">{w.completed}</td>
                    <td className="py-2.5 pl-4">{w.kg} kg</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Configurable Reward Rules */}
        {rules && (
          <form onSubmit={saveRules} className="card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-green-700" />
              <h2 className="text-base font-bold text-green-900">Configurable Recycling Reward Rules</h2>
            </div>
            {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">{msg}</div>}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {Object.entries(rules).map(([key, val]) => (
                <div key={key}>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                    {key.replaceAll("_", " ")}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={val}
                    onChange={(e) => setRules({ ...rules, [key]: e.target.value })}
                    className="input-field"
                  />
                </div>
              ))}
            </div>
            <button type="submit" className="btn-primary">
              <Save className="h-4 w-4" />
              Save Reward Rules
            </button>
          </form>
        )}
      </div>
    </DashboardLayout>
  );
}
