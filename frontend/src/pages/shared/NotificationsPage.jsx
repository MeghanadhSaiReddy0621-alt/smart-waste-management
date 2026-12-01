import React, { useEffect, useState } from "react";
import { Bell, CheckCheck, CircleDot } from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import api from "../../services/api";

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const { data } = await api.get("/notifications");
      setNotifications(data.notifications || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async (id) => {
    await api.put(`/notifications/${id}/read`);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
  };

  const markAll = async () => {
    await api.put("/notifications/read-all");
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  return (
    <DashboardLayout title="Notifications">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            Stay updated on pickup assignments, live vehicle arrivals, complaint resolutions, and recycling points.
          </p>
          {notifications.some((n) => !n.is_read) && (
            <button onClick={markAll} className="btn-secondary text-xs">
              <CheckCheck className="h-4 w-4 text-green-700" />
              Mark All Read
            </button>
          )}
        </div>

        {loading ? (
          <div className="card p-8 text-center text-sm text-slate-500">Loading notifications...</div>
        ) : notifications.length === 0 ? (
          <div className="card p-10 text-center">
            <Bell className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-2 font-medium text-slate-600">You have no notifications yet.</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  !n.is_read ? "border-l-4 border-l-green-600 bg-emerald-50/30" : ""
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    {!n.is_read && <CircleDot className="h-3.5 w-3.5 text-green-600 shrink-0" />}
                    <h3 className="text-sm font-semibold text-green-900">{n.title}</h3>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                      {n.type}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600">{n.message}</p>
                  <p className="text-xs text-slate-400">{new Date(n.created_at).toLocaleString()}</p>
                </div>
                {!n.is_read && (
                  <button onClick={() => markRead(n.id)} className="btn-secondary shrink-0 text-xs py-1.5 px-3 min-h-[36px]">
                    Mark Read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
