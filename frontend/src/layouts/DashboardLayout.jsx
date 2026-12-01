import React, { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  Award,
  BarChart3,
  Bell,
  CalendarPlus,
  Camera,
  ClipboardList,
  Download,
  FileWarning,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Recycle,
  Route as RouteIcon,
  Truck,
  User,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { usePwaInstall } from "../hooks/usePwaInstall";
import api from "../services/api";

const NAV_BY_ROLE = {
  citizen: [
    { to: "/citizen", label: "Dashboard", icon: LayoutDashboard, end: true },
    { to: "/citizen/schedule", label: "Schedule", icon: CalendarPlus },
    { to: "/citizen/pickups", label: "My Pickups", icon: ClipboardList },
    { to: "/citizen/track", label: "Track Truck", icon: MapPin },
    { to: "/citizen/classify", label: "Classify AI", icon: Camera },
    { to: "/citizen/complaints", label: "Complaints", icon: FileWarning },
    { to: "/citizen/rewards", label: "Rewards", icon: Award },
    { to: "/citizen/notifications", label: "Alerts", icon: Bell },
    { to: "/citizen/profile", label: "Profile", icon: User },
  ],
  worker: [
    { to: "/worker", label: "Dashboard", icon: LayoutDashboard, end: true },
    { to: "/worker/pickups", label: "Pickups", icon: ClipboardList },
    { to: "/worker/map", label: "Route & GPS", icon: MapPin },
    { to: "/worker/notifications", label: "Alerts", icon: Bell },
    { to: "/worker/profile", label: "Profile", icon: User },
  ],
  admin: [
    { to: "/admin", label: "Overview", icon: LayoutDashboard, end: true },
    { to: "/admin/pickups", label: "Pickups", icon: ClipboardList },
    { to: "/admin/workers", label: "Workers", icon: Users },
    { to: "/admin/vehicles", label: "Vehicles", icon: Truck },
    { to: "/admin/bins", label: "Smart Bins", icon: Recycle },
    { to: "/admin/routes", label: "Routes", icon: RouteIcon },
    { to: "/admin/complaints", label: "Complaints", icon: FileWarning },
    { to: "/admin/users", label: "Citizens", icon: User },
    { to: "/admin/reports", label: "Reports", icon: BarChart3 },
    { to: "/admin/notifications", label: "Alerts", icon: Bell },
  ],
};

export default function DashboardLayout({ title, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { canInstall, installApp } = usePwaInstall();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const role = user?.role || "citizen";
  const navItems = NAV_BY_ROLE[role] || NAV_BY_ROLE.citizen;
  const mobileBottomItems = navItems.slice(0, 5);

  useEffect(() => {
    let active = true;
    api
      .get("/notifications")
      .then(({ data }) => {
        if (active) setUnreadCount(data.unread_count || 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [title]);

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const notifPath = `/${role}/notifications`;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="flex items-center gap-3 px-5 h-16 border-b border-slate-100">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-600 text-white shadow-sm">
            <Recycle className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <p className="font-bold text-green-900 leading-tight truncate">EcoTrack</p>
            <p className="text-[11px] font-medium uppercase tracking-wider text-green-700">{role} Portal</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-green-50 text-green-800 font-semibold border border-green-200/70"
                      : "text-slate-600 hover:bg-slate-50 hover:text-green-900"
                  }`
                }
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                <span className="truncate">{item.label}</span>
                {item.to === notifPath && unreadCount > 0 && (
                  <span className="ml-auto rounded-full bg-green-600 px-2 py-0.5 text-[11px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-100 space-y-2">
          {canInstall && (
            <button onClick={installApp} className="btn-secondary w-full text-xs">
              <Download className="h-4 w-4 text-green-700" />
              Install App
            </button>
          )}
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-green-700 text-sm font-bold text-white">
              {(user?.full_name || "U").charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-800">{user?.full_name}</p>
              <p className="truncate text-[11px] text-slate-500">{user?.email}</p>
            </div>
          </div>
          <button onClick={handleLogout} className="btn-secondary w-full text-rose-600 hover:bg-rose-50">
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Collapsible Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setDrawerOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-white h-full shadow-xl flex flex-col z-10">
            <div className="flex items-center justify-between px-4 h-16 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-green-600 text-white">
                  <Recycle className="h-5 w-5" />
                </div>
                <span className="font-bold text-green-900">EcoTrack</span>
              </div>
              <button
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setDrawerOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium ${
                        isActive ? "bg-green-50 text-green-800 font-semibold" : "text-slate-600"
                      }`
                    }
                  >
                    <Icon className="h-5 w-5" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
            <div className="p-3 border-t border-slate-100 space-y-2">
              {canInstall && (
                <button onClick={installApp} className="btn-secondary w-full">
                  <Download className="h-4 w-4 text-green-700" />
                  Install PWA App
                </button>
              )}
              <button onClick={handleLogout} className="btn-danger w-full">
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden rounded-xl p-2 text-slate-700 hover:bg-slate-100 min-h-[44px] min-w-[44px] flex items-center justify-center"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-lg sm:text-xl font-bold text-green-900 truncate">{title}</h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {canInstall && (
              <button onClick={installApp} className="hidden sm:inline-flex btn-secondary py-1.5 px-3 text-xs min-h-[36px]">
                <Download className="h-3.5 w-3.5 text-green-700" />
                Install
              </button>
            )}
            <NavLink
              to={notifPath}
              className="relative rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Notifications"
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-green-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </NavLink>
            <div className="hidden sm:flex items-center gap-2 rounded-xl bg-green-50 border border-green-100 px-3 py-1.5">
              <span className="h-2 w-2 rounded-full bg-green-600" />
              <span className="text-xs font-semibold text-green-900 capitalize">{role}</span>
            </div>
          </div>
        </header>

        {/* Page Body (extra bottom padding on mobile for bottom nav bar) */}
        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-1 py-1.5 flex items-center justify-around shadow-lg">
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-medium min-w-[56px] min-h-[44px] ${
                  isActive ? "text-green-700 bg-green-50 font-semibold" : "text-slate-500"
                }`
              }
            >
              <Icon className="h-5 w-5" />
              <span className="truncate max-w-[64px]">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
