import React, { useEffect, useState } from "react";
import { CheckCircle2, Navigation, Truck } from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import StatusBadge from "../../components/StatusBadge";
import ImageUploadField from "../../components/ImageUploadField";
import api from "../../services/api";

export default function WorkerPickupsPage() {
  const [pickups, setPickups] = useState([]);
  const [filter, setFilter] = useState("All");
  const [activeId, setActiveId] = useState(null);
  const [notes, setNotes] = useState("");
  const [weight, setWeight] = useState(5);
  const [photoUrl, setPhotoUrl] = useState("");
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(true);

  const load = async (f = filter) => {
    setLoading(true);
    try {
      const { data } = await api.get(`/workers/pickups?status=${encodeURIComponent(f)}`);
      setPickups(data.pickups || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(filter);
  }, [filter]);

  const updateStatus = async (pickupId, nextStatus, extra = {}) => {
    setMsg("");
    try {
      const { data } = await api.put(`/workers/pickups/${pickupId}/status`, {
        status: nextStatus,
        collection_notes: extra.notes ?? "",
        collection_image_url: extra.photoUrl || null,
        estimated_weight_kg: extra.weight ? Number(extra.weight) : null,
      });
      setMsg(`Pickup ${data.pickup.pickup_code} updated to '${nextStatus}'.`);
      setActiveId(null);
      setNotes("");
      setPhotoUrl("");
      load(filter);
    } catch (err) {
      setMsg(err.response?.data?.detail || "Failed to update pickup status.");
    }
  };

  return (
    <DashboardLayout title="Assigned Pickups">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {["All", "Assigned", "Worker On The Way", "Collected", "Completed", "Missed"].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                filter === f ? "bg-green-600 text-white" : "bg-white border border-slate-200 text-slate-600"
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">{msg}</div>}

        {loading ? (
          <div className="card p-8 text-center text-sm text-slate-500">Loading assigned pickups...</div>
        ) : pickups.length === 0 ? (
          <div className="card p-8 text-center text-sm text-slate-500">No pickups in this category.</div>
        ) : (
          <div className="space-y-4">
            {pickups.map((p) => (
              <div key={p.id} className="card p-4 sm:p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-green-800">{p.pickup_code}</span>
                      <StatusBadge status={p.status} />
                    </div>
                    <h3 className="text-base font-bold text-slate-800 mt-1">
                      {p.waste_category} &middot; {p.citizen_name}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {p.address} ({p.area}) &middot; Phone: {p.citizen_phone || "N/A"}
                    </p>
                    <p className="text-xs text-slate-500">Schedule: {p.scheduled_date} &middot; {p.time_slot}</p>
                    {p.instructions && <p className="text-xs text-amber-800 mt-1">Note: {p.instructions}</p>}
                  </div>

                  <div className="flex flex-wrap gap-2 shrink-0">
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.lat},${p.lng}`)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-secondary text-xs py-2 px-3 min-h-[40px]"
                    >
                      <Navigation className="h-4 w-4 text-sky-600" />
                      Maps
                    </a>
                    {(p.status === "Assigned" || p.status === "Approved") && (
                      <button
                        onClick={() => updateStatus(p.id, "Worker On The Way")}
                        className="btn-secondary text-xs py-2 px-3 min-h-[40px] text-green-800 border-green-300"
                      >
                        <Truck className="h-4 w-4 text-green-700" />
                        On The Way
                      </button>
                    )}
                    {p.status !== "Completed" && p.status !== "Cancelled" && (
                      <button
                        onClick={() => {
                          setActiveId(activeId === p.id ? null : p.id);
                          setWeight(p.estimated_weight_kg || 5);
                        }}
                        className="btn-primary text-xs py-2 px-3 min-h-[40px]"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Complete / Update
                      </button>
                    )}
                  </div>
                </div>

                {activeId === p.id && (
                  <div className="pt-3 border-t border-slate-100 space-y-3 bg-slate-50 rounded-xl p-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Collected Weight (kg)</label>
                        <input type="number" step="0.5" min="0.5" value={weight} onChange={(e) => setWeight(e.target.value)} className="input-field" />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Collection Notes</label>
                        <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Segregation verified, bin cleared..." className="input-field" />
                      </div>
                    </div>
                    <ImageUploadField label="Collection Proof Photo (Optional)" folder="collections" value={photoUrl} onChange={setPhotoUrl} />
                    <div className="flex flex-wrap gap-2">
                      <button onClick={() => updateStatus(p.id, "Collected", { notes, photoUrl, weight })} className="btn-secondary text-xs">
                        Mark Collected
                      </button>
                      <button onClick={() => updateStatus(p.id, "Completed", { notes, photoUrl, weight })} className="btn-primary text-xs">
                        Mark Completed (Awards Citizen Points)
                      </button>
                      <button onClick={() => updateStatus(p.id, "Missed", { notes })} className="btn-danger text-xs">
                        Mark Missed
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
