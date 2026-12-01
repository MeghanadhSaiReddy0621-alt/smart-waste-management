import React, { useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import StatusBadge from "../../components/StatusBadge";
import api from "../../services/api";

export default function AdminWorkersPage() {
  const [workers, setWorkers] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    password: "",
    employee_id: "",
    zone: "Central Zone",
    assigned_vehicle_id: "",
    availability_status: "Available",
  });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = async () => {
    const [wRes, vRes] = await Promise.all([api.get("/admin/workers"), api.get("/admin/vehicles")]);
    setWorkers(wRes.data.workers || []);
    setVehicles(vRes.data.vehicles || []);
  };

  useEffect(() => {
    load();
  }, []);

  const createWorker = async (e) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    try {
      await api.post("/admin/workers", {
        ...form,
        assigned_vehicle_id: form.assigned_vehicle_id || null,
      });
      setMsg(`Worker account created for ${form.full_name}.`);
      setForm({ full_name: "", email: "", phone: "", password: "", employee_id: "", zone: "Central Zone", assigned_vehicle_id: "", availability_status: "Available" });
      load();
    } catch (error) {
      setErr(error.response?.data?.detail || "Could not create worker.");
    }
  };

  const updateWorkerField = async (workerId, updates) => {
    await api.put(`/admin/workers/${workerId}`, updates);
    setMsg("Worker record updated.");
    load();
  };

  return (
    <DashboardLayout title="Collection Worker Management">
      <div className="space-y-6">
        <div className="card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-green-700" />
            <h2 className="text-base font-bold text-green-900">Create Collection Worker Account</h2>
          </div>
          {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">{msg}</div>}
          {err && <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">{err}</div>}
          <form onSubmit={createWorker} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input required placeholder="Full Name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="input-field" />
            <input required type="email" placeholder="Worker Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input-field" />
            <input required placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="input-field" />
            <input required type="password" minLength={6} placeholder="Initial Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="input-field" />
            <input required placeholder="Employee ID (e.g. EMP-106)" value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} className="input-field" />
            <input required placeholder="Zone" value={form.zone} onChange={(e) => setForm({ ...form, zone: e.target.value })} className="input-field" />
            <select value={form.assigned_vehicle_id} onChange={(e) => setForm({ ...form, assigned_vehicle_id: e.target.value })} className="input-field">
              <option value="">Assign Vehicle (Optional)</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>{v.registration_number}</option>
              ))}
            </select>
            <button type="submit" className="btn-primary">Add Worker</button>
          </form>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {workers.map((w) => (
            <div key={w.id} className="card p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-bold text-green-800">{w.employee_id}</span>
                  <h3 className="text-base font-bold text-slate-800">{w.full_name}</h3>
                  <p className="text-xs text-slate-500">{w.email} &middot; {w.phone}</p>
                  <p className="text-xs text-slate-600">Zone: <strong>{w.zone}</strong> &middot; Completed: <strong>{w.total_completed || 0}</strong></p>
                </div>
                <StatusBadge status={w.availability_status} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                <select
                  value={w.availability_status}
                  onChange={(e) => updateWorkerField(w.id, { availability_status: e.target.value })}
                  className="input-field text-xs py-1.5 min-h-[38px]"
                >
                  {["Available", "On Shift", "Off Duty", "On Leave"].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <select
                  value={w.assigned_vehicle_id || ""}
                  onChange={(e) => updateWorkerField(w.id, { assigned_vehicle_id: e.target.value })}
                  className="input-field text-xs py-1.5 min-h-[38px]"
                >
                  <option value="">No Vehicle Assigned</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>{v.registration_number}</option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
