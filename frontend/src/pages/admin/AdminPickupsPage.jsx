import React, { useEffect, useState } from "react";
import DashboardLayout from "../../layouts/DashboardLayout";
import StatusBadge from "../../components/StatusBadge";
import api from "../../services/api";

const STATUSES = ["All", "Requested", "Approved", "Assigned", "Worker On The Way", "Collected", "Completed", "Cancelled", "Missed"];

export default function AdminPickupsPage() {
  const [pickups, setPickups] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [filter, setFilter] = useState("All");
  const [msg, setMsg] = useState("");

  const load = async (f = filter) => {
    const [pRes, wRes, vRes] = await Promise.all([
      api.get(`/admin/pickups?status=${encodeURIComponent(f)}`),
      api.get("/admin/workers"),
      api.get("/admin/vehicles"),
    ]);
    setPickups(pRes.data.pickups || []);
    setWorkers(wRes.data.workers || []);
    setVehicles(vRes.data.vehicles || []);
  };

  useEffect(() => {
    load(filter);
  }, [filter]);

  const updatePickup = async (id, payload) => {
    const { data } = await api.put(`/admin/pickups/${id}`, payload);
    setMsg(`Updated pickup ${data.pickup.pickup_code}.`);
    load(filter);
  };

  return (
    <DashboardLayout title="Pickup Dispatch & Management">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {STATUSES.map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                filter === s ? "bg-green-600 text-white" : "bg-white border border-slate-200 text-slate-600"
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">{msg}</div>}

        <div className="space-y-3">
          {pickups.map((p) => (
            <div key={p.id} className="card p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-green-800">{p.pickup_code}</span>
                    <StatusBadge status={p.status} />
                    <span className="text-xs text-slate-500">{p.scheduled_date} &middot; {p.time_slot}</span>
                  </div>
                  <p className="text-sm font-bold text-slate-800 mt-1">{p.waste_category} &mdash; {p.citizen_name}</p>
                  <p className="text-xs text-slate-600">{p.address} ({p.area})</p>
                </div>

                {p.status === "Requested" && (
                  <div className="flex gap-2 shrink-0">
                    <button onClick={() => updatePickup(p.id, { status: "Approved" })} className="btn-primary text-xs py-1.5 px-3 min-h-[36px]">
                      Approve
                    </button>
                    <button onClick={() => updatePickup(p.id, { status: "Cancelled" })} className="btn-danger text-xs py-1.5 px-3 min-h-[36px]">
                      Reject
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                <select
                  value={p.assigned_worker_id || ""}
                  onChange={(e) => updatePickup(p.id, { assigned_worker_id: e.target.value })}
                  className="input-field text-xs py-1.5 min-h-[38px]"
                >
                  <option value="">Assign Worker...</option>
                  {workers.map((w) => (
                    <option key={w.id} value={w.user_id}>{w.full_name} ({w.zone})</option>
                  ))}
                </select>
                <select
                  value={p.assigned_vehicle_id || ""}
                  onChange={(e) => updatePickup(p.id, { assigned_vehicle_id: e.target.value })}
                  className="input-field text-xs py-1.5 min-h-[38px]"
                >
                  <option value="">Assign Vehicle...</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>{v.registration_number}</option>
                  ))}
                </select>
                <select
                  value={p.status}
                  onChange={(e) => updatePickup(p.id, { status: e.target.value })}
                  className="input-field text-xs py-1.5 min-h-[38px]"
                >
                  {STATUSES.filter((s) => s !== "All").map((s) => (
                    <option key={s} value={s}>{s}</option>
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
