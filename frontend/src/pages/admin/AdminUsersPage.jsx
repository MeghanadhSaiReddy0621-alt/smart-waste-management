import React, { useEffect, useState } from "react";
import { Search, UserCheck, UserX } from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import api from "../../services/api";

export default function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null);
  const [msg, setMsg] = useState("");

  const load = async (q = search) => {
    const { data } = await api.get(`/admin/users?role=citizen&search=${encodeURIComponent(q)}`);
    setUsers(data.users || []);
  };

  useEffect(() => {
    load("");
  }, []);

  const toggleActive = async (u) => {
    await api.put(`/admin/users/${u.id}`, { is_active: !u.is_active });
    setMsg(`Citizen ${u.full_name} ${!u.is_active ? "activated" : "deactivated"}.`);
    load(search);
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    await api.put(`/admin/users/${editing.id}`, {
      full_name: editing.full_name,
      phone: editing.phone,
      address: editing.address,
      area: editing.area,
    });
    setMsg(`Updated details for ${editing.full_name}.`);
    setEditing(null);
    load(search);
  };

  return (
    <DashboardLayout title="Citizen Management">
      <div className="space-y-4">
        <div className="card p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search citizens by name, email, area, or phone..."
              className="input-field pl-10"
            />
          </div>
          <button onClick={() => load(search)} className="btn-primary shrink-0">Search</button>
        </div>

        {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">{msg}</div>}

        {editing && (
          <form onSubmit={saveEdit} className="card p-5 space-y-3 border-green-300">
            <h3 className="text-sm font-bold text-green-900">Edit Citizen: {editing.email}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input className="input-field" value={editing.full_name} onChange={(e) => setEditing({ ...editing, full_name: e.target.value })} required />
              <input className="input-field" value={editing.phone} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} required />
              <input className="input-field" value={editing.address} onChange={(e) => setEditing({ ...editing, address: e.target.value })} required />
              <input className="input-field" value={editing.area} onChange={(e) => setEditing({ ...editing, area: e.target.value })} />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="btn-primary text-xs">Save Changes</button>
              <button type="button" onClick={() => setEditing(null)} className="btn-secondary text-xs">Cancel</button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {users.map((u) => (
            <div key={u.id} className="card p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-800">{u.full_name}</h3>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${u.is_active ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-700"}`}>
                    {u.is_active ? "Active" : "Inactive"}
                  </span>
                </div>
                <p className="text-xs text-slate-500">{u.email} &middot; {u.phone}</p>
                <p className="text-xs text-slate-600 mt-1">{u.address} ({u.area})</p>
                <p className="text-xs font-semibold text-green-700 mt-1">Points: {u.reward_points || 0}</p>
              </div>
              <div className="flex gap-2 pt-2 border-t border-slate-100">
                <button onClick={() => setEditing(u)} className="btn-secondary text-xs py-1.5 px-3 min-h-[36px]">Edit</button>
                <button onClick={() => toggleActive(u)} className="btn-secondary text-xs py-1.5 px-3 min-h-[36px]">
                  {u.is_active ? <UserX className="h-3.5 w-3.5 text-rose-600" /> : <UserCheck className="h-3.5 w-3.5 text-green-700" />}
                  {u.is_active ? "Deactivate" : "Activate"}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
