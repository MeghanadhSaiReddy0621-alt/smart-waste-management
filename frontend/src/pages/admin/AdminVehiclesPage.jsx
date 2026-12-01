import React, { useEffect, useState } from "react";
import { Truck } from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import LeafletMap from "../../components/LeafletMap";
import StatusBadge from "../../components/StatusBadge";
import api from "../../services/api";

export default function AdminVehiclesPage() {
  const [vehicles, setVehicles] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [form, setForm] = useState({
    registration_number: "",
    vehicle_type: "Compactor Truck",
    capacity_kg: 3000,
    assigned_driver_id: "",
    status: "Active",
  });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = async () => {
    const [vRes, wRes] = await Promise.all([api.get("/admin/vehicles"), api.get("/admin/workers")]);
    setVehicles(vRes.data.vehicles || []);
    setWorkers(wRes.data.workers || []);
  };

  useEffect(() => {
    load();
  }, []);

  const addVehicle = async (e) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    try {
      await api.post("/admin/vehicles", {
        ...form,
        capacity_kg: Number(form.capacity_kg),
        assigned_driver_id: form.assigned_driver_id || null,
      });
      setMsg(`Vehicle ${form.registration_number.toUpperCase()} added.`);
      setForm({ registration_number: "", vehicle_type: "Compactor Truck", capacity_kg: 3000, assigned_driver_id: "", status: "Active" });
      load();
    } catch (error) {
      setErr(error.response?.data?.detail || "Failed to add vehicle.");
    }
  };

  const updateVehicle = async (id, updates) => {
    await api.put(`/admin/vehicles/${id}`, updates);
    setMsg("Vehicle updated.");
    load();
  };

  return (
    <DashboardLayout title="Garbage Vehicle Management">
      <div className="space-y-6">
        <div className="card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Truck className="h-5 w-5 text-green-700" />
            <h2 className="text-base font-bold text-green-900">Register Fleet Vehicle</h2>
          </div>
          {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">{msg}</div>}
          {err && <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">{err}</div>}

          <form onSubmit={addVehicle} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input required placeholder="Reg No (KA-01-SW-1006)" value={form.registration_number} onChange={(e) => setForm({ ...form, registration_number: e.target.value })} className="input-field" />
            <input required placeholder="Vehicle Type" value={form.vehicle_type} onChange={(e) => setForm({ ...form, vehicle_type: e.target.value })} className="input-field" />
            <input required type="number" min="100" placeholder="Capacity (kg)" value={form.capacity_kg} onChange={(e) => setForm({ ...form, capacity_kg: e.target.value })} className="input-field" />
            <select value={form.assigned_driver_id} onChange={(e) => setForm({ ...form, assigned_driver_id: e.target.value })} className="input-field">
              <option value="">Assign Driver (Optional)</option>
              {workers.map((w) => (
                <option key={w.id} value={w.user_id}>{w.full_name}</option>
              ))}
            </select>
            <button type="submit" className="btn-primary">Add Vehicle</button>
          </form>
        </div>

        <LeafletMap vehicles={vehicles} heightClass="h-72 sm:h-96" />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {vehicles.map((v) => (
            <div key={v.id} className="card p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-green-900">{v.registration_number}</h3>
                <StatusBadge status={v.status} />
              </div>
              <p className="text-xs text-slate-600">{v.vehicle_type} &middot; Capacity: <strong>{v.capacity_kg} kg</strong></p>
              <p className="text-xs text-slate-500">
                Last GPS: {v.current_lat?.toFixed(4)}, {v.current_lng?.toFixed(4)} ({v.gps_mode})
              </p>
              {v.issue_report && (
                <div className="rounded-lg bg-orange-50 border border-orange-200 p-2 text-xs text-orange-800">
                  <strong>Reported Issue:</strong> {v.issue_report.issue_type} — {v.issue_report.description}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                <select value={v.status} onChange={(e) => updateVehicle(v.id, { status: e.target.value })} className="input-field text-xs py-1.5 min-h-[38px]">
                  {["Active", "On Route", "Idle", "Maintenance", "Offline"].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <select value={v.assigned_driver_id || ""} onChange={(e) => updateVehicle(v.id, { assigned_driver_id: e.target.value })} className="input-field text-xs py-1.5 min-h-[38px]">
                  <option value="">Unassigned</option>
                  {workers.map((w) => (
                    <option key={w.id} value={w.user_id}>{w.full_name}</option>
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
