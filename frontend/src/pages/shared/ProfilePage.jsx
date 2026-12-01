import React, { useEffect, useState } from "react";
import { MapPin, Plus, Save, Trash2, User } from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import { useAuth } from "../../context/AuthContext";
import api from "../../services/api";

export default function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const [form, setForm] = useState({
    full_name: user?.full_name || "",
    phone: user?.phone || "",
    address: user?.address || "",
    area: user?.area || "Central Zone",
  });
  const [addresses, setAddresses] = useState([]);
  const [newAddr, setNewAddr] = useState({ label: "Home", street: "", area: "Central Zone", is_default: false });
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get("/users/profile").then(({ data }) => {
      if (data.user) {
        setForm({
          full_name: data.user.full_name || "",
          phone: data.user.phone || "",
          address: data.user.address || "",
          area: data.user.area || "Central Zone",
        });
      }
      setAddresses(data.addresses || []);
    });
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    try {
      await api.put("/users/profile", form);
      await refreshUser();
      setMsg("Profile updated successfully.");
    } catch (err) {
      setMsg(err.response?.data?.detail || "Could not update profile.");
    } finally {
      setSaving(false);
    }
  };

  const handleAddAddress = async (e) => {
    e.preventDefault();
    if (!newAddr.street.trim()) return;
    const { data } = await api.post("/users/addresses", newAddr);
    setAddresses((prev) => [...prev, data.address]);
    setNewAddr({ label: "Office", street: "", area: "Central Zone", is_default: false });
  };

  const handleDeleteAddr = async (id) => {
    await api.delete(`/users/addresses/${id}`);
    setAddresses((prev) => prev.filter((a) => a.id !== id));
  };

  return (
    <DashboardLayout title="My Profile">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-5 sm:p-6">
          <div className="flex items-center gap-4 mb-5">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-green-600 text-xl font-bold text-white">
              {(user?.full_name || "U").charAt(0).toUpperCase()}
            </div>
            <div>
              <h2 className="text-lg font-bold text-green-900">{user?.full_name}</h2>
              <p className="text-sm text-slate-500">{user?.email} &middot; <span className="capitalize font-medium text-green-700">{user?.role}</span></p>
            </div>
          </div>

          {msg && (
            <div className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">{msg}</div>
          )}

          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Full Name</label>
              <input className="input-field" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} required />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Phone</label>
              <input className="input-field" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Primary Address</label>
              <input className="input-field" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} required />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Zone / Area</label>
              <input className="input-field" value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} />
            </div>
            <button type="submit" disabled={saving} className="btn-primary w-full sm:w-auto">
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Profile"}
            </button>
          </form>
        </div>

        <div className="card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-green-700" />
            <h2 className="text-lg font-bold text-green-900">Saved Collection Addresses</h2>
          </div>

          <div className="space-y-2.5">
            {addresses.map((a) => (
              <div key={a.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800">
                    {a.label} {a.is_default && <span className="ml-1 rounded bg-green-100 px-1.5 py-0.5 text-[10px] text-green-800">Default</span>}
                  </p>
                  <p className="text-xs text-slate-500 truncate">{a.street}, {a.area}</p>
                </div>
                <button onClick={() => handleDeleteAddr(a.id)} className="rounded-lg p-2 text-rose-600 hover:bg-rose-50" aria-label="Delete address">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddAddress} className="pt-3 border-t border-slate-100 space-y-3">
            <h3 className="text-sm font-semibold text-green-900">Add New Address</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input className="input-field" placeholder="Label (e.g. Home, Office)" value={newAddr.label} onChange={(e) => setNewAddr({ ...newAddr, label: e.target.value })} required />
              <input className="input-field" placeholder="Zone / Area" value={newAddr.area} onChange={(e) => setNewAddr({ ...newAddr, area: e.target.value })} required />
            </div>
            <input className="input-field" placeholder="Full Street Address" value={newAddr.street} onChange={(e) => setNewAddr({ ...newAddr, street: e.target.value })} required />
            <button type="submit" className="btn-secondary w-full sm:w-auto">
              <Plus className="h-4 w-4 text-green-700" />
              Add Address
            </button>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}
