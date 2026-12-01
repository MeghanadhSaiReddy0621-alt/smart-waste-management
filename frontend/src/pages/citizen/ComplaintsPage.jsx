import React, { useEffect, useState } from "react";
import { FileWarning } from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import ImageUploadField from "../../components/ImageUploadField";
import StatusBadge from "../../components/StatusBadge";
import { useAuth } from "../../context/AuthContext";
import api from "../../services/api";

const COMPLAINT_CATEGORIES = [
  "Garbage vehicle did not arrive",
  "Scheduled pickup was missed",
  "Garbage was not completely collected",
  "Garbage collection point is overflowing",
  "Other waste-related problem",
];

export default function ComplaintsPage() {
  const { user } = useAuth();
  const [complaints, setComplaints] = useState([]);
  const [form, setForm] = useState({
    category: COMPLAINT_CATEGORIES[0],
    pickup_id: "",
    address: user?.address || "",
    description: "",
    image_url: "",
  });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadComplaints = async () => {
    const { data } = await api.get("/complaints");
    setComplaints(data.complaints || []);
  };

  useEffect(() => {
    loadComplaints();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        pickup_id: form.pickup_id.trim() || null,
        image_url: form.image_url || null,
      };
      const { data } = await api.post("/complaints", payload);
      setSuccess(`Complaint ${data.complaint.complaint_code} submitted successfully.`);
      setForm({ category: COMPLAINT_CATEGORIES[0], pickup_id: "", address: user?.address || "", description: "", image_url: "" });
      loadComplaints();
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to submit complaint.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout title="Missed Pickup & Complaints">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-5 sm:p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="rounded-xl bg-amber-100 p-2.5 text-amber-700">
              <FileWarning className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-green-900">Report a Waste Issue</h2>
              <p className="text-xs text-slate-500">Log missed pickups or overflowing collection points</p>
            </div>
          </div>

          {error && <div className="mb-3 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">{error}</div>}
          {success && <div className="mb-3 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">{success}</div>}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Complaint Category *</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="input-field">
                {COMPLAINT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Pickup ID (Optional, e.g. PKP-2026-0016)</label>
              <input value={form.pickup_id} onChange={(e) => setForm({ ...form, pickup_id: e.target.value })} placeholder="PKP-2026-XXXX" className="input-field" />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Location Address *</label>
              <input required minLength={5} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="input-field" />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Description *</label>
              <textarea required minLength={10} rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Describe what happened..." className="input-field min-h-[90px]" />
            </div>

            <ImageUploadField label="Evidence Photo (Optional)" folder="complaints" value={form.image_url} onChange={(url) => setForm({ ...form, image_url: url })} />

            <button type="submit" disabled={submitting} className="btn-primary w-full">
              {submitting ? "Submitting..." : "Submit Complaint"}
            </button>
          </form>
        </div>

        <div className="card p-5 sm:p-6 space-y-4">
          <h2 className="text-lg font-bold text-green-900">My Complaint Status</h2>
          {complaints.length === 0 ? (
            <p className="text-sm text-slate-500">You have not filed any complaints.</p>
          ) : (
            <div className="space-y-3">
              {complaints.map((c) => (
                <div key={c.id} className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-green-800">{c.complaint_code}</span>
                    <StatusBadge status={c.status} />
                  </div>
                  <p className="text-sm font-semibold text-slate-800">{c.category}</p>
                  <p className="text-xs text-slate-600">{c.description}</p>
                  <p className="text-xs text-slate-400">{c.address} &middot; {new Date(c.submitted_at || c.created_at).toLocaleDateString()}</p>
                  {c.resolution_notes && (
                    <div className="mt-2 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700">
                      <strong>Resolution Notes:</strong> {c.resolution_notes}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
