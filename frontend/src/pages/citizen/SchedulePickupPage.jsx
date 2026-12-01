import React, { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarPlus, CheckCircle2 } from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import ImageUploadField from "../../components/ImageUploadField";
import { useAuth } from "../../context/AuthContext";
import api from "../../services/api";

const WASTE_CATEGORIES = [
  "Wet Waste",
  "Dry Waste",
  "Plastic Waste",
  "Paper Waste",
  "Metal Waste",
  "Glass Waste",
  "Electronic Waste",
  "Hazardous Waste",
];

const TIME_SLOTS = [
  "07:00 AM - 09:00 AM",
  "09:00 AM - 11:00 AM",
  "11:00 AM - 01:00 PM",
  "02:00 PM - 04:00 PM",
  "04:00 PM - 06:00 PM",
];

export default function SchedulePickupPage() {
  const { user } = useAuth();
  const todayStr = new Date().toISOString().split("T")[0];
  const [form, setForm] = useState({
    scheduled_date: todayStr,
    time_slot: TIME_SLOTS[0],
    address: user?.address || "",
    area: user?.area || "Central Zone",
    waste_category: WASTE_CATEGORIES[0],
    instructions: "",
    estimated_weight_kg: 5,
    image_url: "",
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmedPickup, setConfirmedPickup] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (form.scheduled_date < todayStr) {
      setError("Pickup date cannot be in the past.");
      return;
    }
    if (!form.address.trim() || form.address.trim().length < 5) {
      setError("Please provide a valid pickup address.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...form,
        estimated_weight_kg: Number(form.estimated_weight_kg) || 5,
        image_url: form.image_url || null,
      };
      const { data } = await api.post("/pickups", payload);
      setConfirmedPickup(data.pickup);
    } catch (err) {
      setError(err.response?.data?.detail || "Could not schedule pickup. Please verify details.");
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedPickup) {
    return (
      <DashboardLayout title="Schedule Pickup">
        <div className="max-w-xl mx-auto card p-6 sm:p-8 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-green-700">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h2 className="text-2xl font-bold text-green-900">Pickup Scheduled!</h2>
          <p className="text-sm text-slate-600">Your waste collection booking has been confirmed.</p>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-left space-y-1.5 text-sm">
            <p><span className="text-slate-500">Pickup ID:</span> <strong className="font-mono text-green-800">{confirmedPickup.pickup_code}</strong></p>
            <p><span className="text-slate-500">Category:</span> <strong>{confirmedPickup.waste_category}</strong></p>
            <p><span className="text-slate-500">Date &amp; Slot:</span> <strong>{confirmedPickup.scheduled_date}</strong> ({confirmedPickup.time_slot})</p>
            <p><span className="text-slate-500">Address:</span> {confirmedPickup.address}</p>
            <p><span className="text-slate-500">Status:</span> <strong className="text-amber-700">{confirmedPickup.status}</strong></p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <Link to="/citizen/pickups" className="btn-primary">View My Pickups</Link>
            <button onClick={() => setConfirmedPickup(null)} className="btn-secondary">Schedule Another</button>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title="Schedule Garbage Pickup">
      <div className="max-w-2xl mx-auto card p-5 sm:p-8">
        <div className="flex items-center gap-3 mb-5">
          <div className="rounded-xl bg-green-100 p-2.5 text-green-700">
            <CalendarPlus className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-green-900">Book Waste Collection</h2>
            <p className="text-xs text-slate-500">Segregate your waste properly to earn bonus recycling reward points.</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-medium text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Pickup Date *</label>
              <input
                type="date"
                min={todayStr}
                required
                value={form.scheduled_date}
                onChange={(e) => setForm({ ...form, scheduled_date: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Available Time Slot *</label>
              <select
                value={form.time_slot}
                onChange={(e) => setForm({ ...form, time_slot: e.target.value })}
                className="input-field"
              >
                {TIME_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>{slot}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Waste Category *</label>
              <select
                value={form.waste_category}
                onChange={(e) => setForm({ ...form, waste_category: e.target.value })}
                className="input-field"
              >
                {WASTE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Estimated Weight (kg)</label>
              <input
                type="number"
                min="0.5"
                max="1000"
                step="0.5"
                value={form.estimated_weight_kg}
                onChange={(e) => setForm({ ...form, estimated_weight_kg: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">Pickup Address *</label>
              <input
                required
                minLength={5}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="House No, Street, Landmark"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">City Zone</label>
              <input
                value={form.area}
                onChange={(e) => setForm({ ...form, area: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Additional Instructions</label>
            <textarea
              rows={3}
              value={form.instructions}
              onChange={(e) => setForm({ ...form, instructions: e.target.value })}
              placeholder="Gate code, bin location, fragile items, etc."
              className="input-field min-h-[88px]"
            />
          </div>

          <ImageUploadField
            label="Upload Waste Photograph (Optional)"
            folder="pickups"
            value={form.image_url}
            onChange={(url) => setForm({ ...form, image_url: url })}
          />

          <button type="submit" disabled={submitting} className="btn-primary w-full">
            {submitting ? "Submitting Pickup Request..." : "Submit Pickup Request"}
          </button>
        </form>
      </div>
    </DashboardLayout>
  );
}
