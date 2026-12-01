import React, { useEffect, useState } from "react";
import { Plus, Route as RouteIcon, Trash2 } from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import LeafletMap from "../../components/LeafletMap";
import api from "../../services/api";

export default function AdminRoutesPage() {
  const [routes, setRoutes] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [form, setForm] = useState({
    name: "",
    zone: "Central Zone",
    assigned_worker_id: "",
    assigned_vehicle_id: "",
    waypoints: [],
  });
  const [wpName, setWpName] = useState("");
  const [msg, setMsg] = useState("");

  const load = async () => {
    const [rRes, wRes, vRes] = await Promise.all([
      api.get("/admin/routes"),
      api.get("/admin/workers"),
      api.get("/admin/vehicles"),
    ]);
    setRoutes(rRes.data.routes || []);
    setWorkers(wRes.data.workers || []);
    setVehicles(vRes.data.vehicles || []);
  };

  useEffect(() => {
    load();
  }, []);

  const handleMapClick = ({ lat, lng }) => {
    const nextOrder = form.waypoints.length + 1;
    const label = wpName.trim() || `Stop ${nextOrder}`;
    setForm((prev) => ({
      ...prev,
      waypoints: [
        ...prev.waypoints,
        { name: label, address: `${label} (${lat}, ${lng})`, lat, lng, order: nextOrder },
      ],
    }));
    setWpName("");
  };

  const createRoute = async (e) => {
    e.preventDefault();
    if (form.waypoints.length < 2) {
      setMsg("Click on the map to add at least 2 route waypoints.");
      return;
    }
    await api.post("/admin/routes", {
      ...form,
      assigned_worker_id: form.assigned_worker_id || null,
      assigned_vehicle_id: form.assigned_vehicle_id || null,
      status: "Active",
    });
    setMsg(`Collection route '${form.name}' created.`);
    setForm({ name: "", zone: "Central Zone", assigned_worker_id: "", assigned_vehicle_id: "", waypoints: [] });
    load();
  };

  const deleteRoute = async (id) => {
    await api.delete(`/admin/routes/${id}`);
    setMsg("Route deleted.");
    load();
  };

  const previewRoutes = form.waypoints.length > 0 ? [...routes, { id: "draft", name: form.name || "New Route Draft", zone: form.zone, waypoints: form.waypoints }] : routes;

  return (
    <DashboardLayout title="Route Management">
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={createRoute} className="card p-5 space-y-3">
            <div className="flex items-center gap-2">
              <RouteIcon className="h-5 w-5 text-green-700" />
              <h2 className="text-base font-bold text-green-900">Create Collection Route</h2>
            </div>
            {msg && <p className="text-xs font-semibold text-green-700">{msg}</p>}
            <input required placeholder="Route Name (e.g. East Eco Loop)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input-field" />
            <input required placeholder="Zone" value={form.zone} onChange={(e) => setForm({ ...form, zone: e.target.value })} className="input-field" />
            <select value={form.assigned_worker_id} onChange={(e) => setForm({ ...form, assigned_worker_id: e.target.value })} className="input-field">
              <option value="">Assign Worker (Optional)</option>
              {workers.map((w) => (
                <option key={w.id} value={w.user_id}>{w.full_name} ({w.zone})</option>
              ))}
            </select>
            <select value={form.assigned_vehicle_id} onChange={(e) => setForm({ ...form, assigned_vehicle_id: e.target.value })} className="input-field">
              <option value="">Assign Vehicle (Optional)</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>{v.registration_number}</option>
              ))}
            </select>

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <p className="text-xs font-semibold text-slate-700">Click the map to drop stops ({form.waypoints.length} added):</p>
              <input placeholder="Next Stop Label (optional)" value={wpName} onChange={(e) => setWpName(e.target.value)} className="input-field text-xs" />
              <div className="max-h-32 overflow-y-auto space-y-1">
                {form.waypoints.map((wp) => (
                  <div key={wp.order} className="text-xs bg-slate-50 rounded-lg px-2.5 py-1.5 flex justify-between">
                    <span>#{wp.order} {wp.name}</span>
                    <span className="text-slate-400">{wp.lat.toFixed(3)}, {wp.lng.toFixed(3)}</span>
                  </div>
                ))}
              </div>
              {form.waypoints.length > 0 && (
                <button type="button" onClick={() => setForm({ ...form, waypoints: [] })} className="text-xs text-rose-600 hover:underline">
                  Clear Draft Stops
                </button>
              )}
            </div>

            <button type="submit" className="btn-primary w-full">
              <Plus className="h-4 w-4" />
              Save Route
            </button>
          </form>

          <div className="lg:col-span-2">
            <LeafletMap routes={previewRoutes} vehicles={vehicles} onMapClick={handleMapClick} heightClass="h-[360px] lg:h-[460px]" />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {routes.map((r) => (
            <div key={r.id} className="card p-4 flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-green-900">{r.name}</h3>
                <p className="text-xs text-slate-500">Zone: {r.zone} &middot; {(r.waypoints || []).length} stops</p>
              </div>
              <button onClick={() => deleteRoute(r.id)} className="rounded-lg p-2 text-rose-600 hover:bg-rose-50" aria-label="Delete route">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
