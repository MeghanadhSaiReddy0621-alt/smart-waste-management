import React from "react";

export default function StatCard({ title, value, subtitle, icon: Icon, accent = "green" }) {
  const accents = {
    green: "bg-emerald-50 text-emerald-700 border-emerald-100",
    blue: "bg-sky-50 text-sky-700 border-sky-100",
    amber: "bg-amber-50 text-amber-700 border-amber-100",
    rose: "bg-rose-50 text-rose-700 border-rose-100",
    indigo: "bg-indigo-50 text-indigo-700 border-indigo-100",
    teal: "bg-teal-50 text-teal-700 border-teal-100",
  };

  return (
    <div className="card p-4 sm:p-5 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 truncate">{title}</p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-green-900 tracking-tight">{value}</p>
          {subtitle && <p className="mt-1 text-xs text-slate-500 truncate">{subtitle}</p>}
        </div>
        {Icon && (
          <div className={`shrink-0 rounded-xl border p-2.5 ${accents[accent] || accents.green}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </div>
  );
}
