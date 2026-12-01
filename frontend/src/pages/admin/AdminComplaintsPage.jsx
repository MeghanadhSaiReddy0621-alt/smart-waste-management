import React, { useEffect, useState } from "react";
import DashboardLayout from "../../layouts/DashboardLayout";
import StatusBadge from "../../components/StatusBadge";
import api from "../../services/api";

const COMP_STATUSES = ["All", "Submitted", "Under Review", "Assigned", "Resolved", "Rejected"];

export default function AdminComplaintsPage() {
  const [complaints, setComplaints] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [filter, setFilter] = useState("All");
  const [notesMap, setNotesMap] = useState({});
  const [msg, setMsg] = useState("");

  const load = async (f = filter) => {
    const [cRes, wRes] = await Promise.all([
      api.get(`/admin/complaints?status=${encodeURIComponent(f)}`),
      api.get("/admin/workers"),
    ]);
    const list = cRes.data.complaints || [];
    setComplaints(list);
    setWorkers(wRes.data.workers || []);
    const initialNotes = {};
    list.forEach((c) => {
      initialNotes[c.id] = c.resolution_notes || "";
    });
    setNotesMap(initialNotes);
  };

  useEffect(() => {
    load(filter);
  }, [filter]);

  const updateComplaint = async (id, payload) => {
    await api.put(`/admin/complaints/${id}`, payload);
    setMsg("Complaint updated.");
    load(filter);
  };

  return (
    <DashboardLayout title="Complaint Management">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {COMP_STATUSES.map((s) => (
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
          {complaints.map((c) => (
            <div key={c.id} className="card p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-green-800">{c.complaint_code}</span>
                    <StatusBadge status={c.status} />
                  </div>
                  <h3 className="text-sm font-bold text-slate-800 mt-1">{c.category}</h3>
                  <p className="text-xs text-slate-600">{c.description}</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    By {c.citizen_name} &middot; {c.address}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                <select
                  value={c.assigned_worker_id || ""}
                  onChange={(e) => updateComplaint(c.id, { assigned_worker_id: e.target.value })}
                  className="input-field text-xs py-1.5 min-h-[38px]"
                >
                  <option value="">Assign Worker...</option>
                  {workers.map((w) => (
                    <option key={w.id} value={w.user_id}>{w.full_name}</option>
                  ))}
                </select>

                <select
                  value={c.status}
                  onChange={(e) => updateComplaint(c.id, { status: e.target.value })}
                  className="input-field text-xs py-1.5 min-h-[38px]"
                >
                  {COMP_STATUSES.filter((s) => s !== "All").map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>

                <div className="flex gap-2">
                  <input
                    value={notesMap[c.id] || ""}
                    onChange={(e) => setNotesMap({ ...notesMap, [c.id]: e.target.value })}
                    placeholder="Resolution notes..."
                    className="input-field text-xs py-1.5 min-h-[38px]"
                  />
                  <button
                    onClick={() => updateComplaint(c.id, { resolution_notes: notesMap[c.id] || "" })}
                    className="btn-primary text-xs py-1.5 px-3 min-h-[38px] shrink-0"
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
