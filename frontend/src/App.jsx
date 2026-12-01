import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";

import LoginPage from "./pages/public/LoginPage";
import RegisterPage from "./pages/public/RegisterPage";

import NotificationsPage from "./pages/shared/NotificationsPage";
import ProfilePage from "./pages/shared/ProfilePage";

import CitizenDashboard from "./pages/citizen/CitizenDashboard";
import SchedulePickupPage from "./pages/citizen/SchedulePickupPage";
import MyPickupsPage from "./pages/citizen/MyPickupsPage";
import TrackVehiclePage from "./pages/citizen/TrackVehiclePage";
import ClassifyWastePage from "./pages/citizen/ClassifyWastePage";
import ComplaintsPage from "./pages/citizen/ComplaintsPage";
import RewardsPage from "./pages/citizen/RewardsPage";

import WorkerDashboard from "./pages/worker/WorkerDashboard";
import WorkerPickupsPage from "./pages/worker/WorkerPickupsPage";
import WorkerRouteMapPage from "./pages/worker/WorkerRouteMapPage";

import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminUsersPage from "./pages/admin/AdminUsersPage";
import AdminWorkersPage from "./pages/admin/AdminWorkersPage";
import AdminVehiclesPage from "./pages/admin/AdminVehiclesPage";
import AdminRoutesPage from "./pages/admin/AdminRoutesPage";
import AdminPickupsPage from "./pages/admin/AdminPickupsPage";
import AdminComplaintsPage from "./pages/admin/AdminComplaintsPage";
import AdminReportsPage from "./pages/admin/AdminReportsPage";
import AdminBinsPage from "./pages/admin/AdminBinsPage";

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === "admin") return <Navigate to="/admin" replace />;
  if (user.role === "worker") return <Navigate to="/worker" replace />;
  return <Navigate to="/citizen" replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Citizen Routes */}
          <Route path="/citizen" element={<ProtectedRoute allowedRoles={["citizen"]}><CitizenDashboard /></ProtectedRoute>} />
          <Route path="/citizen/schedule" element={<ProtectedRoute allowedRoles={["citizen"]}><SchedulePickupPage /></ProtectedRoute>} />
          <Route path="/citizen/pickups" element={<ProtectedRoute allowedRoles={["citizen"]}><MyPickupsPage /></ProtectedRoute>} />
          <Route path="/citizen/track" element={<ProtectedRoute allowedRoles={["citizen"]}><TrackVehiclePage /></ProtectedRoute>} />
          <Route path="/citizen/classify" element={<ProtectedRoute allowedRoles={["citizen"]}><ClassifyWastePage /></ProtectedRoute>} />
          <Route path="/citizen/complaints" element={<ProtectedRoute allowedRoles={["citizen"]}><ComplaintsPage /></ProtectedRoute>} />
          <Route path="/citizen/rewards" element={<ProtectedRoute allowedRoles={["citizen"]}><RewardsPage /></ProtectedRoute>} />
          <Route path="/citizen/notifications" element={<ProtectedRoute allowedRoles={["citizen"]}><NotificationsPage /></ProtectedRoute>} />
          <Route path="/citizen/profile" element={<ProtectedRoute allowedRoles={["citizen"]}><ProfilePage /></ProtectedRoute>} />

          {/* Worker Routes */}
          <Route path="/worker" element={<ProtectedRoute allowedRoles={["worker"]}><WorkerDashboard /></ProtectedRoute>} />
          <Route path="/worker/pickups" element={<ProtectedRoute allowedRoles={["worker"]}><WorkerPickupsPage /></ProtectedRoute>} />
          <Route path="/worker/map" element={<ProtectedRoute allowedRoles={["worker"]}><WorkerRouteMapPage /></ProtectedRoute>} />
          <Route path="/worker/notifications" element={<ProtectedRoute allowedRoles={["worker"]}><NotificationsPage /></ProtectedRoute>} />
          <Route path="/worker/profile" element={<ProtectedRoute allowedRoles={["worker"]}><ProfilePage /></ProtectedRoute>} />

          {/* Admin Routes */}
          <Route path="/admin" element={<ProtectedRoute allowedRoles={["admin"]}><AdminDashboard /></ProtectedRoute>} />
          <Route path="/admin/users" element={<ProtectedRoute allowedRoles={["admin"]}><AdminUsersPage /></ProtectedRoute>} />
          <Route path="/admin/workers" element={<ProtectedRoute allowedRoles={["admin"]}><AdminWorkersPage /></ProtectedRoute>} />
          <Route path="/admin/vehicles" element={<ProtectedRoute allowedRoles={["admin"]}><AdminVehiclesPage /></ProtectedRoute>} />
          <Route path="/admin/bins" element={<ProtectedRoute allowedRoles={["admin"]}><AdminBinsPage /></ProtectedRoute>} />
          <Route path="/admin/routes" element={<ProtectedRoute allowedRoles={["admin"]}><AdminRoutesPage /></ProtectedRoute>} />
          <Route path="/admin/pickups" element={<ProtectedRoute allowedRoles={["admin"]}><AdminPickupsPage /></ProtectedRoute>} />
          <Route path="/admin/complaints" element={<ProtectedRoute allowedRoles={["admin"]}><AdminComplaintsPage /></ProtectedRoute>} />
          <Route path="/admin/reports" element={<ProtectedRoute allowedRoles={["admin"]}><AdminReportsPage /></ProtectedRoute>} />
          <Route path="/admin/notifications" element={<ProtectedRoute allowedRoles={["admin"]}><NotificationsPage /></ProtectedRoute>} />

          <Route path="*" element={<RootRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
