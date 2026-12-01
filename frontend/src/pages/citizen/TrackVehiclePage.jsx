import React, { useEffect, useRef, useState } from "react";
import { MapPin, Play, RefreshCw, Square, Truck } from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import LeafletMap from "../../components/LeafletMap";
import StatusBadge from "../../components/StatusBadge";
import api from "../../services/api";

export default function TrackVehiclePage() {
  const [vehicles, setVehicles] = useState([]);
  const [pickups, setPickups] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);
  const simStepRef = useRef(0);

  const loadData = async () => {
    try {
      const [vRes, rRes] = await Promise.all([api.get("/vehicles"), api.get("/routes")]);
      setVehicles(vRes.data.vehicles || []);
      setPickups(vRes.data.assigned_pickups || []);
      setRoutes(rRes.data.routes || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const timer = setInterval(() => {
      if (!simulating) loadData();
    }, 10000);
    return () => clearInterval(timer);
  }, [simulating]);

  // Clearly labelled Simulated Vehicle Demo Mode (does NOT claim to be real GPS)
  useEffect(() => {
    if (!simulating) return;
    const interval = setInterval(() => {
      simStepRef.current += 1;
      setVehicles((prev) =>
        prev.map((v) => {
          const wps = v.route?.waypoints || [];
          if (wps.length < 2) return v;
          const segIndex = Math.floor(simStepRef.current / 3) % (wps.length - 1);
          const frac = (simStepRef.current % 3) / 3;
          const a = wps[segIndex];
          const b = wps[segIndex + 1];
          return {
            ...v,
            gps_mode: "simulated",
            status: "On Route",
            current_lat: a.lat + (b.lat - a.lat) * frac,
            current_lng: a.lng + (b.lng - a.lng) * frac,
            last_location_updated_at: new Date().toISOString(),
          };
        })
      );
    }, 1500);
    return () => clearInterval(interval);
  }, [simulating]);

  return (
    <DashboardLayout title="Live Garbage Vehicle Tracking">
      <div className="space-y-5">
        {/* GPS Transparency Banner */}
        <div className="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-emerald-50/50 border-emerald-200">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <MapPin className="h-4.5 w-4.5 text-green-700" />
              <p className="text-sm font-bold text-green-900">
                {simulating ? "Simulated Demo Mode Active" : "Live Fleet Telemetry Mode"}
              </p>
            </div>
            <p className="text-xs text-slate-600">
              {simulating
                ? "Demonstration preview: trucks are moving along predefined route waypoints in your browser."
                : "Displays real GPS coordinates shared by active workers, or last recorded depot position when GPS is offline."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button onClick={loadData} className="btn-secondary text-xs py-2 px-3 min-h-[38px]">
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
            <button
              onClick={() => setSimulating((s) => !s)}
              className={simulating ? "btn-danger text-xs py-2 px-3 min-h-[38px]" : "btn-primary text-xs py-2 px-3 min-h-[38px]"}
            >
              {simulating ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {simulating ? "Stop Demo Simulation" : "Run Simulated Route Demo"}
            </button>
          </div>
        </div>

        {/* Interactive Leaflet Map */}
        {loading ? (
          <div className="card p-10 text-center text-sm text-slate-500">Loading OpenStreetMap fleet view...</div>
        ) : (
          <LeafletMap vehicles={vehicles} pickups={pickups} routes={routes} heightClass="h-[360px] sm:h-[460px] lg:h-[520px]" />
        )}

        {/* Vehicle Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {vehicles.map((v) => (
            <div key={v.id} className="card p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Truck className="h-5 w-5 text-green-700" />
                  <h3 className="text-sm font-bold text-green-900">{v.registration_number}</h3>
                </div>
                <StatusBadge status={v.status} />
              </div>
              <p className="text-xs text-slate-600">Type: <strong>{v.vehicle_type}</strong> &middot; {v.capacity_kg} kg</p>
              <p className="text-xs text-slate-600">Driver: <strong>{v.driver_name}</strong></p>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px]">
                <span className={`font-semibold px-2 py-0.5 rounded-full ${
                  v.gps_mode === "live"
                    ? "bg-emerald-100 text-emerald-800"
                    : v.gps_mode === "simulated"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-slate-100 text-slate-600"
                }`}>
                  {v.gps_mode === "live" ? "Live Worker GPS" : v.gps_mode === "simulated" ? "Simulated Demo" : "GPS Offline"}
                </span>
                <span className="text-slate-400">
                  {v.last_location_updated_at ? new Date(v.last_location_updated_at).toLocaleTimeString() : "No GPS yet"}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
