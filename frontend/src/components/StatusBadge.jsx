import React from "react";

const STATUS_STYLES = {
  Requested: "bg-amber-50 text-amber-700 border-amber-200",
  Approved: "bg-sky-50 text-sky-700 border-sky-200",
  Assigned: "bg-indigo-50 text-indigo-700 border-indigo-200",
  "Worker On The Way": "bg-violet-50 text-violet-700 border-violet-200",
  Collected: "bg-teal-50 text-teal-700 border-teal-200",
  Completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Cancelled: "bg-slate-100 text-slate-600 border-slate-200",
  Missed: "bg-rose-50 text-rose-700 border-rose-200",
  Submitted: "bg-amber-50 text-amber-700 border-amber-200",
  "Under Review": "bg-sky-50 text-sky-700 border-sky-200",
  Resolved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Rejected: "bg-rose-50 text-rose-700 border-rose-200",
  Active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  "On Route": "bg-green-50 text-green-700 border-green-200",
  "On Shift": "bg-green-50 text-green-700 border-green-200",
  Available: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Idle: "bg-slate-100 text-slate-600 border-slate-200",
  Maintenance: "bg-orange-50 text-orange-700 border-orange-200",
  Offline: "bg-slate-100 text-slate-500 border-slate-200",
};

export default function StatusBadge({ status }) {
  const cls = STATUS_STYLES[status] || "bg-slate-100 text-slate-700 border-slate-200";
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${cls}`}>
      {status}
    </span>
  );
}
