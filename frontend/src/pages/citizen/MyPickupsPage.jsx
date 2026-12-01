import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarPlus, XCircle } from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import StatusBadge from "../../components/StatusBadge";
import api, { resolveMediaUrl } from "../../services/api";

const FILTERS = ["All", "Requested", "Approved", "Assigned", "Worker On The Way", "Collected", "Completed", "Cancelled", "Missed"];
const CANCELLABLE = new Set(["Requested", "Approved", "Assigned"]);

export default function MyPickupsPage() {
  const [pickups, setPickups] = useState([]);
  const [statusFilter, setStatusFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");

  const loadPickups = async (filter = statusFilter) => {
    setLoading(true);
    try {
      const { data } = await api.get(`/pickups?status=${encodeURIComponent(filter)}&limit=50`);
      setPickups(data.pickups || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPickups(statusFilter);
  }, [statusFilter]);

  const handleCancel = async (pickup) => {
    if (!window.confirm(`Cancel pickup ${pickup.pickup_code}?`)) return;
    try {
      await api.delete(`/pickups/${pickup.id}`);
      setMsg(`Pickup ${pickup.pickup_code} cancelled.`);
      loadPickups(statusFilter);
    } catch (err) {
      setMsg(err.response?.data?.detail || "Unable to cancel pickup.");
    }
  };

  return (
    <DashboardLayout title="My Pickups">
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <button
                key={f}
                onClick={() => setStatusFilter(f)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  statusFilter === f
                    ? "bg-green-600 text-white"
                    : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
          <Link to="/citizen/schedule" className="btn-primary shrink-0">
            <CalendarPlus className="h-4 w-4" />
            New Pickup
          </Link>
        </div>

        {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">{msg}</div>}

        {loading ? (
          <div className="card p-8 text-center text-sm text-slate-500">Loading pickups...</div>
        ) : pickups.length === 0 ? (
          <div className="card p-10 text-center space-y-3">
            <p className="text-slate-600 font-medium">No pickups found for this filter.</p>
            <Link to="/citizen/schedule" className="btn-primary">Schedule a Pickup</Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pickups.map((p) => (
              <div key={p.id} className="card p-4 sm:p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-bold text-green-800">{p.pickup_code}</span>
                    <h3 className="text-base font-bold text-slate-800">{p.waste_category}</h3>
                  </div>
                  <StatusBadge status={p.status} />
                </div>

                <div className="text-xs text-slate-600 space-y-1">
                  <p><strong>Date:</strong> {p.scheduled_date} &middot; {p.time_slot}</p>
                  <p><strong>Address:</strong> {p.address} ({p.area})</p>
                  {p.worker_name && <p><strong>Worker:</strong> {p.worker_name} ({p.vehicle_registration || "Vehicle assigned"})</p>}
                  {p.instructions && <p><strong>Notes:</strong> {p.instructions}</p>}
                  {p.collection_notes && <p className="text-emerald-700"><strong>Collection Note:</strong> {p.collection_notes}</p>}
                </div>

                {p.image_url && (
                  <img src={resolveMediaUrl(p.image_url)} alt="Waste" className="h-28 w-auto rounded-xl border border-slate-200 object-cover" />
                )}

                {CANCELLABLE.has(p.status) && (
                  <div className="pt-2 border-t border-slate-100 flex justify-end">
                    <button onClick={() => handleCancel(p)} className="btn-secondary text-rose-600 hover:bg-rose-50 py-1.5 px-3 text-xs min-h-[38px]">
                      <XCircle className="h-4 w-4" />
                      Cancel Booking
                    </button>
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
