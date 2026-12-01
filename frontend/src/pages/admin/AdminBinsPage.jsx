import React, { useEffect, useState } from "react";
import { Cpu, Plus, Radio, Trash2 } from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import StatusBadge from "../../components/StatusBadge";
import api from "../../services/api";

export default function AdminBinsPage() {
  const [bins, setBins] = useState([]);
  const [form, setForm] = useState({
    bin_code: "",
    location_name: "",
    address: "",
    area: "Central Zone",
    waste_category: "Dry Waste",
    threshold_percent: 80,
  });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = async () => {
    const { data } = await api.get("/sensors/bins");
    setBins(data.bins || []);
  };

  useEffect(() => {
    load();
    const timer = setInterval(load, 8000);
    return () => clearInterval(timer);
  }, []);

  const addBin = async (e) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    try {
      await api.post("/sensors/bins", {
        ...form,
        threshold_percent: Number(form.threshold_percent),
      });
      setMsg(`Smart Bin ${form.bin_code.toUpperCase()} registered.`);
      setForm({ bin_code: "", location_name: "", address: "", area: "Central Zone", waste_category: "Dry Waste", threshold_percent: 80 });
      load();
    } catch (error) {
      setErr(error.response?.data?.detail || "Could not register smart bin.");
    }
  };

  const simulateReading = async (binCode, fillPercent) => {
    setMsg("");
    const { data } = await api.post("/sensors/telemetry", {
      bin_code: binCode,
      fill_level_percent: fillPercent,
      battery_percent: 94,
    });
    if (data.alert_triggered) {
      setMsg(`ALERT: ${binCode} reached ${fillPercent}%! Admin notified & pickup ${data.auto_pickup_code || ""} auto-created.`);
    } else {
      setMsg(`${binCode} updated to ${fillPercent}%.`);
    }
    load();
  };

  const deleteBin = async (id) => {
    await api.delete(`/sensors/bins/${id}`);
    load();
  };

  return (
    <DashboardLayout title="IoT Smart Bin Sensors">
      <div className="space-y-6">
        <div className="card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Cpu className="h-5 w-5 text-green-700" />
            <h2 className="text-base font-bold text-green-900">Register Smart Bin Sensor</h2>
          </div>
          {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">{msg}</div>}
          {err && <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">{err}</div>}

          <form onSubmit={addBin} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <input required placeholder="Bin Code (BIN-01)" value={form.bin_code} onChange={(e) => setForm({ ...form, bin_code: e.target.value })} className="input-field" />
            <input required placeholder="Location Name" value={form.location_name} onChange={(e) => setForm({ ...form, location_name: e.target.value })} className="input-field" />
            <input required placeholder="Street Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="input-field" />
            <input required placeholder="Zone / Area" value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} className="input-field" />
            <input required type="number" min="20" max="100" placeholder="Alert % (80)" value={form.threshold_percent} onChange={(e) => setForm({ ...form, threshold_percent: e.target.value })} className="input-field" />
            <button type="submit" className="btn-primary">
              <Plus className="h-4 w-4" />
              Add Bin
            </button>
          </form>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {bins.map((b) => {
            const pct = Math.min(100, Math.max(0, b.fill_level_percent || 0));
            const isHigh = pct >= (b.threshold_percent || 80);
            return (
              <div key={b.id} className="card p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-bold text-green-800">{b.bin_code}</span>
                    <h3 className="text-sm font-bold text-slate-800">{b.location_name}</h3>
                    <p className="text-xs text-slate-500">{b.address} ({b.area})</p>
                  </div>
                  <StatusBadge status={isHigh ? "Full" : "Active"} />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-slate-600">Fill Level (Alert at {b.threshold_percent}%)</span>
                    <span className={isHigh ? "text-rose-600" : "text-green-700"}>{pct}%</span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${isHigh ? "bg-rose-500" : "bg-green-600"}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {b.auto_pickup_code && (
                  <p className="text-xs font-semibold text-amber-800 bg-amber-50 rounded-lg px-2.5 py-1.5">
                    Auto-Pickup Created: <span className="font-mono">{b.auto_pickup_code}</span>
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <button
                    onClick={() => simulateReading(b.bin_code, 95)}
                    className="btn-secondary text-xs py-1.5 px-3 min-h-[36px]"
                  >
                    <Radio className="h-3.5 w-3.5 text-rose-600" />
                    Simulate Full (95%)
                  </button>
                  <button onClick={() => deleteBin(b.id)} className="rounded-lg p-2 text-rose-600 hover:bg-rose-50" aria-label="Delete bin">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="card p-5 space-y-2 bg-slate-900 text-slate-100">
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">Hardware Sensor Integration (ESP32 / Arduino / HTTP)</p>
          <p className="text-xs text-slate-300">Send a JSON POST request from your ultrasonic or weight sensor when the bin fills up:</p>
          <pre className="overflow-x-auto text-xs font-mono text-emerald-200 bg-slate-950 p-3 rounded-xl">
{`POST /api/sensors/telemetry
Content-Type: application/json

{
  "bin_code": "BIN-IND-01",
  "fill_level_percent": 92.5,
  "battery_percent": 88
}`}
          </pre>
        </div>
      </div>
    </DashboardLayout>
  );
}
