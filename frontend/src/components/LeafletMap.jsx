import React, { useEffect, useRef } from "react";
import L from "leaflet";

export default function LeafletMap({
  center = [12.9716, 77.5946],
  zoom = 12,
  vehicles = [],
  pickups = [],
  routes = [],
  onMapClick = null,
  heightClass = "h-80 sm:h-[420px] lg:h-[500px]",
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      scrollWheelZoom: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    if (onMapClick) {
      map.on("click", (e) => {
        onMapClick({ lat: Number(e.latlng.lat.toFixed(6)), lng: Number(e.latlng.lng.toFixed(6)) });
      });
    }

    setTimeout(() => map.invalidateSize(), 200);

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const bounds = [];

    // Draw collection routes
    routes.forEach((route, idx) => {
      const wps = [...(route.waypoints || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
      if (wps.length > 1) {
        const latlngs = wps.map((w) => [w.lat, w.lng]);
        const colors = ["#16a34a", "#0284c7", "#7c3aed", "#d97706", "#059669"];
        L.polyline(latlngs, {
          color: colors[idx % colors.length],
          weight: 4,
          opacity: 0.75,
          dashArray: "8 6",
        })
          .bindPopup(`<strong>Route:</strong> ${route.name}<br/>Zone: ${route.zone}`)
          .addTo(group);

        wps.forEach((wp) => {
          bounds.push([wp.lat, wp.lng]);
          L.circleMarker([wp.lat, wp.lng], {
            radius: 5,
            color: "#14532d",
            fillColor: "#ffffff",
            fillOpacity: 1,
            weight: 2,
          })
            .bindPopup(`<strong>Stop ${wp.order}: ${wp.name}</strong><br/>${wp.address}`)
            .addTo(group);
        });
      }
    });

    // Draw pickup markers
    pickups.forEach((p) => {
      if (typeof p.lat !== "number" || typeof p.lng !== "number") return;
      bounds.push([p.lat, p.lng]);
      const pinIcon = L.divIcon({
        className: "custom-pickup-pin",
        html: `<div style="background:#0284c7;color:#fff;width:28px;height:28px;border-radius:999px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);font-size:12px;font-weight:700;">P</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      L.marker([p.lat, p.lng], { icon: pinIcon })
        .bindPopup(
          `<div style="min-width:170px">
            <strong>${p.pickup_code || "Pickup"}</strong><br/>
            <span>${p.waste_category}</span><br/>
            <span style="color:#475569;font-size:12px">${p.address}</span><br/>
            <span style="color:#15803d;font-weight:600;font-size:12px">${p.status}</span>
          </div>`
        )
        .addTo(group);
    });

    // Draw garbage truck markers
    vehicles.forEach((v) => {
      if (typeof v.current_lat !== "number" || typeof v.current_lng !== "number") return;
      bounds.push([v.current_lat, v.current_lng]);
      const isLive = v.gps_mode === "live";
      const isSim = v.gps_mode === "simulated";
      const bg = isLive ? "#16a34a" : isSim ? "#d97706" : "#64748b";
      const modeLabel = isLive ? "LIVE GPS" : isSim ? "SIMULATED DEMO" : "GPS OFFLINE";
      const truckIcon = L.divIcon({
        className: "custom-truck-pin",
        html: `<div style="background:${bg};color:#fff;padding:4px 8px;border-radius:999px;border:2px solid #fff;box-shadow:0 3px 8px rgba(0,0,0,0.3);font-size:11px;font-weight:700;white-space:nowrap;">🚛 ${v.registration_number}</div>`,
        iconSize: [110, 28],
        iconAnchor: [55, 14],
      });
      const updatedText = v.last_location_updated_at
        ? new Date(v.last_location_updated_at).toLocaleTimeString()
        : "N/A";
      L.marker([v.current_lat, v.current_lng], { icon: truckIcon })
        .bindPopup(
          `<div style="min-width:190px">
            <strong>${v.registration_number}</strong> (${v.vehicle_type || "Truck"})<br/>
            <span>Driver: ${v.driver_name || "Unassigned"}</span><br/>
            <span>Status: <strong>${v.status}</strong></span><br/>
            <span>Source: <strong>${modeLabel}</strong></span><br/>
            <span style="font-size:11px;color:#64748b">Last GPS: ${updatedText}</span>
          </div>`
        )
        .addTo(group);
    });

    if (bounds.length > 0 && !onMapClick) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    }
  }, [vehicles, pickups, routes, onMapClick]);

  return (
    <div className={`w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 ${heightClass}`}>
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
