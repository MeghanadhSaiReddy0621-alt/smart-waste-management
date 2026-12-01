import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, LocateFixed, Play, Square } from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import LeafletMap from "../../components/LeafletMap";
import api from "../../services/api";

export default function WorkerRouteMapPage() {
  const [vehicle, setVehicle] = useState(null);
  const [routes, setRoutes] = useState([]);
  const [pickups, setPickups] = useState([]);
  const [sharingLive, setSharingLive] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [gpsStatus, setGpsStatus] = useState("GPS sharing is currently off.");
  const [issueForm, setIssueForm] = useState({ issue_type: "Mechanical Issue", description: "" });
  const [issueMsg, setIssueMsg] = useState("");
  const watchIdRef = useRef(null);
  const simStepRef = useRef(0);

  const load = async () => {
    const [dashRes, vRes] = await Promise.all([api.get("/workers/dashboard"), api.get("/vehicles")]);
    setVehicle(dashRes.data.vehicle);
    setRoutes(dashRes.data.routes || []);
    setPickups(vRes.data.assigned_pickups || []);
  };

  useEffect(() => {
    load();
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const startLiveGps = () => {
    if (!vehicle) {
      setGpsStatus("No vehicle assigned to your account.");
      return;
    }
    if (!navigator.geolocation) {
      setGpsStatus("Browser Geolocation API is not supported on this device.");
      return;
    }
    setSimulating(false);
    setSharingLive(true);
    setGpsStatus("Requesting mobile/browser GPS permission...");

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        try {
          const { data } = await api.post(`/vehicles/${vehicle.id}/location`, {
            lat,
            lng,
            gps_mode: "live",
            status: "On Route",
          });
          setVehicle(data.vehicle);
          setGpsStatus(`Live GPS broadcasting (${lat.toFixed(5)}, ${lng.toFixed(5)})`);
        } catch (err) {
          setGpsStatus(err.response?.data?.detail || "Failed to send GPS update.");
        }
      },
      (err) => {
        setSharingLive(false);
        setGpsStatus(`Location permission error: ${err.message}`);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
  };

  const stopLiveGps = () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setSharingLive(false);
    setGpsStatus("Live GPS sharing stopped.");
  };

  // Simulated route movement for testing without physical movement
  useEffect(() => {
    if (!simulating || !vehicle) return;
    const wps = routes[0]?.waypoints || [];
    if (wps.length < 2) return;
    const timer = setInterval(async () => {
      simStepRef.current = (simStepRef.current + 1) % wps.length;
      const pt = wps[simStepRef.current];
      try {
        const { data } = await api.post(`/vehicles/${vehicle.id}/location`, {
          lat: pt.lat,
          lng: pt.lng,
          gps_mode: "simulated",
          status: "On Route",
        });
        setVehicle(data.vehicle);
        setGpsStatus(`Simulated Demo Route broadcasting stop: ${pt.name}`);
      } catch {}
    }, 3000);
    return () => clearInterval(timer);
  }, [simulating, vehicle, routes]);

  const submitIssue = async (e) => {
    e.preventDefault();
    setIssueMsg("");
    try {
      await api.post("/workers/vehicle-issue", {
        vehicle_id: vehicle?.id,
        ...issueForm,
      });
      setIssueMsg("Vehicle issue reported to municipal admin dispatch.");
      setIssueForm({ issue_type: "Mechanical Issue", description: "" });
    } catch (err) {
      setIssueMsg(err.response?.data?.detail || "Could not report issue.");
    }
  };

  return (
    <DashboardLayout title="Route Map & Vehicle GPS">
      <div className="space-y-5">
        <div className="card p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-green-900">
              Vehicle: {vehicle ? `${vehicle.registration_number} (${vehicle.vehicle_type})` : "None assigned"}
            </p>
            <p className="text-xs text-slate-600 mt-0.5">{gpsStatus}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!sharingLive ? (
              <button onClick={startLiveGps} disabled={!vehicle} className="btn-primary text-xs">
                <LocateFixed className="h-4 w-4" />
                Share Real Device GPS
              </button>
            ) : (
              <button onClick={stopLiveGps} className="btn-danger text-xs">
                <Square className="h-4 w-4" />
                Stop Real GPS
              </button>
            )}
            <button
              onClick={() => {
                stopLiveGps();
                setSimulating((s) => !s);
              }}
              disabled={!vehicle || routes.length === 0}
              className="btn-secondary text-xs"
            >
              <Play className="h-4 w-4 text-amber-600" />
              {simulating ? "Stop Demo Simulation" : "Simulate Route GPS (Demo)"}
            </button>
          </div>
        </div>

        <LeafletMap vehicles={vehicle ? [vehicle] : []} pickups={pickups} routes={routes} heightClass="h-[360px] sm:h-[450px]" />

        <div className="card p-5 space-y-3 max-w-2xl">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-orange-600" />
            <h3 className="text-base font-bold text-green-900">Report Vehicle Issue</h3>
          </div>
          {issueMsg && <p className="text-xs font-semibold text-green-700">{issueMsg}</p>}
          <form onSubmit={submitIssue} className="space-y-3">
            <select value={issueForm.issue_type} onChange={(e) => setIssueForm({ ...issueForm, issue_type: e.target.value })} className="input-field">
              <option value="Mechanical Issue">Mechanical Issue</option>
              <option value="Flat Tire">Flat Tire</option>
              <option value="Hydraulic Compactor Fault">Hydraulic Compactor Fault</option>
              <option value="Battery / Fuel Low">Battery / Fuel Low</option>
              <option value="Traffic / Road Blockage">Traffic / Road Blockage</option>
            </select>
            <textarea required minLength={5} rows={2} value={issueForm.description} onChange={(e) => setIssueForm({ ...issueForm, description: e.target.value })} placeholder="Describe issue for municipal workshop..." className="input-field min-h-[72px]" />
            <button type="submit" disabled={!vehicle} className="btn-danger text-xs">Submit Vehicle Issue</button>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}
