import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import {
  MapPin,
  Compass,
  Layers,
  Radio,
  Satellite,
  Map as MapIcon,
  Shield,
  Home,
  Rotate3d,
} from "lucide-react";
import { api } from "../api/client";
import { Family, NearbyPlace, LocationSnapshot, SavedLocation } from "../types";

interface MapProps {
  family: Family;
}

type MapLayerMode = "hybrid" | "satellite" | "street";

// Default India center (New Delhi) used only while acquiring real-time GPS
const INDIA_DEFAULT_LAT = 28.6139;
const INDIA_DEFAULT_LNG = 77.2090;

export const MapView: React.FC<MapProps> = ({ family }) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapplsContainerRef = useRef<HTMLDivElement>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const labelLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const mapplsMapRef = useRef<any>(null);
  const mapplsMarkersRef = useRef<any[]>([]);
  const lastBroadcastRef = useRef<number>(0);
  const centeredOnFirstGpsRef = useRef<boolean>(false);

  const [places, setPlaces] = useState<NearbyPlace[]>([]);
  const [placeSource, setPlaceSource] = useState<string>("india-live");
  const [memberLocations, setMemberLocations] = useState<LocationSnapshot[]>([]);
  const [savedLocations, setSavedLocations] = useState<SavedLocation[]>([]);
  const [category, setCategory] = useState("grocery");
  const [radius] = useState(2500);
  const [loading, setLoading] = useState(false);
  const [sharingEnabled, setSharingEnabled] = useState(false);
  const [precision, setPrecision] = useState<"approximate" | "precise">("precise");
  const [layerMode, setLayerMode] = useState<MapLayerMode>("hybrid");
  const [is3DMap, setIs3DMap] = useState(false);
  const [mapplsKey, setMapplsKey] = useState<string | null>(null);
  const [mapplsReady, setMapplsReady] = useState(false);

  const [homeCoords, setHomeCoords] = useState<{ lat: number; lng: number }>({
    lat: family.home_latitude || INDIA_DEFAULT_LAT,
    lng: family.home_longitude || INDIA_DEFAULT_LNG,
  });

  const [currentCenter, setCurrentCenter] = useState<{ lat: number; lng: number }>({
    lat: family.home_latitude || INDIA_DEFAULT_LAT,
    lng: family.home_longitude || INDIA_DEFAULT_LNG,
  });

  const [liveGps, setLiveGps] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
    updatedAt: number;
  } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string>("Acquiring live GPS...");

  // Check if Mappls API key is configured on the server
  useEffect(() => {
    let active = true;
    api
      .getMapConfig(family.id)
      .then((cfg) => {
        if (!active) return;
        if (cfg.mapplsConfigured && cfg.mapplsApiKey) {
          setMapplsKey(cfg.mapplsApiKey);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [family.id]);

  // Real-time High-Accuracy GPS Watch
  useEffect(() => {
    if (!navigator.geolocation) {
      setGpsStatus("Geolocation unavailable in browser");
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy || 25),
          updatedAt: Date.now(),
        };
        setLiveGps(coords);
        setGpsStatus(`Live GPS ±${coords.accuracy}m`);

        // Automatically center on live GPS on first fix if no home coordinates were saved
        if (!centeredOnFirstGpsRef.current) {
          centeredOnFirstGpsRef.current = true;
          if (!family.home_latitude) {
            setHomeCoords({ lat: coords.lat, lng: coords.lng });
          }
          setCurrentCenter({ lat: coords.lat, lng: coords.lng });
          if (leafletMapRef.current) {
            leafletMapRef.current.flyTo([coords.lat, coords.lng], 15);
          } else if (mapplsMapRef.current) {
            try {
              mapplsMapRef.current.setCenter?.({ lat: coords.lat, lng: coords.lng });
              mapplsMapRef.current.setZoom?.(15);
            } catch {}
          }
        }
      },
      (err) => {
        if (err.code === 1) {
          setGpsStatus("GPS permission blocked — enable location in browser");
        } else {
          setGpsStatus("GPS signal weak — retrying...");
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [family.home_latitude]);

  // Stream real-time GPS to server when sharingEnabled is ON (throttled every 10s)
  useEffect(() => {
    if (!sharingEnabled || !liveGps) return;
    const now = Date.now();
    if (now - lastBroadcastRef.current < 10000) return;
    lastBroadcastRef.current = now;

    api
      .recordLocation(family.id, {
        latitude: liveGps.lat,
        longitude: liveGps.lng,
        accuracy: liveGps.accuracy,
      })
      .then(() => api.getLatestLocations(family.id))
      .then((res) => setMemberLocations(res.locations || []))
      .catch(() => {});
  }, [sharingEnabled, liveGps, family.id]);

  // Dynamically load Mappls Web SDK v3.0 when MAPPLS_API_KEY is configured
  useEffect(() => {
    if (!mapplsKey) return;

    const existingScript = document.getElementById("mappls-sdk-script");
    if ((window as any).mappls?.Map) {
      setMapplsReady(true);
      return;
    }

    if (!document.getElementById("mappls-sdk-css")) {
      const link = document.createElement("link");
      link.id = "mappls-sdk-css";
      link.rel = "stylesheet";
      link.href = `https://apis.mappls.com/advancedmaps/api/${mapplsKey}/map_load?v=3.0`;
      document.head.appendChild(link);
    }

    if (!existingScript) {
      const script = document.createElement("script");
      script.id = "mappls-sdk-script";
      script.src = `https://apis.mappls.com/advancedmaps/api/${mapplsKey}/map_load?v=3.0`;
      script.async = true;
      script.onload = () => {
        if ((window as any).mappls?.Map) {
          setMapplsReady(true);
        }
      };
      script.onerror = () => {
        setMapplsReady(false);
      };
      document.body.appendChild(script);
    }
  }, [mapplsKey]);

  // Initialize Mappls native India Map when SDK is ready
  useEffect(() => {
    if (!mapplsReady || !mapplsContainerRef.current) return;
    const mappls = (window as any).mappls;
    if (!mappls?.Map) return;

    try {
      const map = new mappls.Map(mapplsContainerRef.current, {
        center: [currentCenter.lat, currentCenter.lng],
        zoom: 15,
        maxZoom: 18,
        minZoom: 4,
        geolocation: true,
        fullscreenControl: false,
      });

      mapplsMapRef.current = map;

      return () => {
        try {
          map.remove?.();
        } catch {}
        mapplsMapRef.current = null;
      };
    } catch {
      setMapplsReady(false);
    }
  }, [mapplsReady]);

  // Initialize Leaflet Satellite / Hybrid India Map
  useEffect(() => {
    if (mapplsReady || !mapContainerRef.current || leafletMapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      zoomControl: true,
      attributionControl: false,
    }).setView([currentCenter.lat, currentCenter.lng], 14);

    const layerGroup = L.layerGroup().addTo(map);
    markersLayerRef.current = layerGroup;
    leafletMapRef.current = map;

    return () => {
      map.remove();
      leafletMapRef.current = null;
      baseLayerRef.current = null;
      labelLayerRef.current = null;
    };
  }, [mapplsReady]);

  // Apply Satellite / Hybrid / Street tile layers on Leaflet
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map || mapplsReady) return;

    if (baseLayerRef.current) {
      map.removeLayer(baseLayerRef.current);
      baseLayerRef.current = null;
    }
    if (labelLayerRef.current) {
      map.removeLayer(labelLayerRef.current);
      labelLayerRef.current = null;
    }

    if (layerMode === "street") {
      baseLayerRef.current = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
      }).addTo(map);
    } else {
      baseLayerRef.current = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        { maxZoom: 19 }
      ).addTo(map);

      if (layerMode === "hybrid") {
        labelLayerRef.current = L.tileLayer(
          "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
          { maxZoom: 19 }
        ).addTo(map);
      }
    }
  }, [layerMode, mapplsReady]);

  // Fetch sharing settings, saved locations, and family locations
  useEffect(() => {
    api.getLocationSettings(family.id).then((res) => {
      if (res.settings) {
        setSharingEnabled(Boolean(res.settings.enabled));
        setPrecision(res.settings.precision || "precise");
      }
    });

    api.getSavedLocations(family.id).then((res) => {
      setSavedLocations(res.locations || []);
    });

    api.getLatestLocations(family.id).then((res) => {
      setMemberLocations(res.locations || []);
    });
  }, [family.id]);

  // Search nearby places when category, radius, or center changes
  const searchPlaces = async () => {
    try {
      setLoading(true);
      const res = await api.searchNearbyPlaces(
        family.id,
        currentCenter.lat,
        currentCenter.lng,
        radius,
        category
      );
      setPlaces(res.places || []);
      if (res.source) setPlaceSource(res.source);
    } catch (err: any) {
      console.warn("Place search failed:", err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    searchPlaces();
  }, [family.id, category, radius, currentCenter.lat, currentCenter.lng]);

  // Update markers for Leaflet or Mappls (including Home Icon Pin & Live GPS Pulse)
  useEffect(() => {
    if (mapplsReady && mapplsMapRef.current) {
      const mappls = (window as any).mappls;
      mapplsMarkersRef.current.forEach((m) => {
        try {
          m.remove?.();
        } catch {}
      });
      mapplsMarkersRef.current = [];

      if (mappls?.Marker) {
        try {
          const homeMarker = new mappls.Marker({
            map: mapplsMapRef.current,
            position: { lat: homeCoords.lat, lng: homeCoords.lng },
            popupHtml: `<b>🏠 ${family.name} (Home)</b>`,
          });
          mapplsMarkersRef.current.push(homeMarker);

          if (liveGps) {
            const gpsMarker = new mappls.Marker({
              map: mapplsMapRef.current,
              position: { lat: liveGps.lat, lng: liveGps.lng },
              popupHtml: `<b>Your Live GPS</b><br>Accuracy: ±${liveGps.accuracy}m`,
            });
            mapplsMarkersRef.current.push(gpsMarker);
          }

          memberLocations.forEach((m) => {
            const mm = new mappls.Marker({
              map: mapplsMapRef.current,
              position: { lat: m.latitude, lng: m.longitude },
              popupHtml: `<b>${m.name}</b><br>Precision: ${m.precision}`,
            });
            mapplsMarkersRef.current.push(mm);
          });

          places.forEach((p) => {
            const pm = new mappls.Marker({
              map: mapplsMapRef.current,
              position: { lat: p.latitude, lng: p.longitude },
              popupHtml: `<b>${p.name}</b><br>${p.address || p.category}`,
            });
            mapplsMarkersRef.current.push(pm);
          });
        } catch {}
      }
      return;
    }

    if (!markersLayerRef.current || !leafletMapRef.current) return;
    markersLayerRef.current.clearLayers();

    // 1. Animated Home Icon Pin at Household Home
    const homeIcon = L.divIcon({
      className: "custom-home-pin",
      html: `
        <div style="position:relative;width:42px;height:42px;display:flex;align-items:center;justify-content:center;">
          <div style="position:absolute;inset:0;border-radius:50%;background:rgba(59,130,246,0.28);animation:gpsPulseRing 2.2s ease-out infinite;"></div>
          <div style="position:relative;background:linear-gradient(135deg,#3B82F6,#8B5CF6);color:#fff;width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 16px rgba(59,130,246,0.55);border:2.5px solid #fff;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
          </div>
        </div>
      `,
      iconSize: [42, 42],
      iconAnchor: [21, 21],
    });
    L.marker([homeCoords.lat, homeCoords.lng], { icon: homeIcon })
      .bindPopup(`<b>Home • ${family.name}</b><br>${homeCoords.lat.toFixed(5)}, ${homeCoords.lng.toFixed(5)}`)
      .addTo(markersLayerRef.current);

    // 2. Real-Time Live GPS Beacon & Accuracy Circle
    if (liveGps) {
      L.circle([liveGps.lat, liveGps.lng], {
        radius: Math.min(liveGps.accuracy, 500),
        color: "#0EA5E9",
        fillColor: "#38BDF8",
        fillOpacity: 0.16,
        weight: 1.5,
      }).addTo(markersLayerRef.current);

      const liveGpsIcon = L.divIcon({
        className: "live-gps-pin",
        html: `
          <div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
            <div style="position:absolute;inset:0;border-radius:50%;background:rgba(14,165,233,0.4);animation:gpsPulseRing 1.6s ease-out infinite;"></div>
            <div style="position:relative;width:14px;height:14px;border-radius:50%;background:#0284C7;border:3px solid #fff;box-shadow:0 2px 8px rgba(2,132,199,0.7);"></div>
          </div>
        `,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      L.marker([liveGps.lat, liveGps.lng], { icon: liveGpsIcon })
        .bindPopup(`<b>Your Real-Time GPS</b><br>Lat: ${liveGps.lat.toFixed(5)}, Lng: ${liveGps.lng.toFixed(5)}<br>Accuracy: ±${liveGps.accuracy}m`)
        .addTo(markersLayerRef.current);
    }

    // 3. Saved household locations
    savedLocations.forEach((loc) => {
      const savedIcon = L.divIcon({
        className: "saved-pin",
        html: `<div style="background:#D97706;color:#fff;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 0 12px rgba(217,119,6,0.5);border:2px solid #fff;font-weight:700;font-size:11px;">★</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      L.marker([loc.latitude, loc.longitude], { icon: savedIcon })
        .bindPopup(`<b>${loc.name}</b><br>${loc.category}${loc.address ? `<br>${loc.address}` : ""}`)
        .addTo(markersLayerRef.current!);
    });

    // 4. Member locations
    memberLocations.forEach((m) => {
      const memberIcon = L.divIcon({
        className: "member-pin",
        html: `<div style="background:#059669;color:#fff;width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 0 14px rgba(5,150,105,0.55);border:2px solid #fff;font-weight:700;font-size:12px;">${m.name.charAt(0)}</div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });
      L.marker([m.latitude, m.longitude], { icon: memberIcon })
        .bindPopup(`<b>${m.name}</b><br>Precision: ${m.precision}<br>Updated: ${new Date(m.recorded_at).toLocaleTimeString()}`)
        .addTo(markersLayerRef.current!);
    });

    // 5. Place markers
    places.forEach((p) => {
      const placeIcon = L.divIcon({
        className: "place-pin",
        html: `<div style="background:#0284C7;color:#fff;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 0 10px rgba(2,132,199,0.5);border:2px solid #fff;"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg></div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      L.marker([p.latitude, p.longitude], { icon: placeIcon })
        .bindPopup(`<b>${p.name}</b><br>${p.address || p.category}<br>${p.distance_meters ? `${p.distance_meters}m away` : ""}`)
        .addTo(markersLayerRef.current!);
    });
  }, [places, memberLocations, savedLocations, homeCoords, liveGps, mapplsReady, family.name]);

  const focusCoordinates = (lat: number, lng: number, zoom = 16) => {
    if (mapplsReady && mapplsMapRef.current) {
      try {
        mapplsMapRef.current.setCenter?.({ lat, lng });
        mapplsMapRef.current.setZoom?.(zoom);
      } catch {}
    } else if (leafletMapRef.current) {
      leafletMapRef.current.flyTo([lat, lng], zoom);
    }
  };

  const toggleLocationSharing = async () => {
    const nextState = !sharingEnabled;
    try {
      await api.updateLocationSettings(family.id, {
        enabled: nextState,
        precision,
        retentionDays: 7,
      });
      setSharingEnabled(nextState);

      if (nextState && liveGps) {
        await api.recordLocation(family.id, {
          latitude: liveGps.lat,
          longitude: liveGps.lng,
          accuracy: liveGps.accuracy,
        });
        const res = await api.getLatestLocations(family.id);
        setMemberLocations(res.locations || []);
      }
    } catch (err: any) {
      alert(err.message || "Failed to update location sharing");
    }
  };

  const togglePrecision = async () => {
    const nextPrecision = precision === "approximate" ? "precise" : "approximate";
    try {
      await api.updateLocationSettings(family.id, {
        enabled: sharingEnabled,
        precision: nextPrecision,
        retentionDays: 7,
      });
      setPrecision(nextPrecision);
    } catch (err: any) {
      alert(err.message || "Failed to update precision");
    }
  };

  const handleUseMyLocation = () => {
    if (liveGps) {
      setCurrentCenter({ lat: liveGps.lat, lng: liveGps.lng });
      focusCoordinates(liveGps.lat, liveGps.lng, 16);
      return;
    }
    if (navigator.geolocation) {
      setGpsStatus("Fetching high-accuracy GPS...");
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy || 25),
            updatedAt: Date.now(),
          };
          setLiveGps(coords);
          setGpsStatus(`Live GPS ±${coords.accuracy}m`);
          setCurrentCenter({ lat: coords.lat, lng: coords.lng });
          focusCoordinates(coords.lat, coords.lng, 16);
        },
        () => {
          setGpsStatus("Enable location permission in browser to get exact GPS");
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
      );
    }
  };

  const handleSetHomeToGps = async () => {
    const target = liveGps || currentCenter;
    try {
      await api.updateFamily(family.id, {
        home_latitude: target.lat,
        home_longitude: target.lng,
      });
      setHomeCoords({ lat: target.lat, lng: target.lng });
      focusCoordinates(target.lat, target.lng, 16);
    } catch (err: any) {
      alert(err.message || "Unable to save Home coordinates");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Location Sharing Controls & Search Bar */}
      <div className="glass-card" style={{ padding: "14px 20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          {/* Category Select */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <span style={{ fontSize: "0.82rem", fontWeight: 700, color: "var(--text-muted)" }}>INDIA NEARBY:</span>
            {[
              { id: "grocery", label: "Groceries" },
              { id: "pharmacy", label: "Pharmacy" },
              { id: "hospital", label: "Hospital" },
              { id: "restaurant", label: "Food" },
              { id: "barbershop", label: "Barber/Salon" },
              { id: "bank", label: "ATM/Bank" },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`btn ${category === cat.id ? "btn-primary" : "btn-secondary"}`}
                style={{ padding: "6px 12px", fontSize: "0.8rem" }}
                onClick={() => setCategory(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Map Layer, Precision & Real-time GPS Controls */}
          <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            {!mapplsReady && (
              <div
                style={{
                  display: "inline-flex",
                  background: "var(--surface-subtle)",
                  border: "1px solid var(--border-default)",
                  borderRadius: "var(--radius-pill)",
                  padding: 3,
                  gap: 2,
                }}
              >
                {[
                  { id: "hybrid", label: "Hybrid Sat", icon: Layers },
                  { id: "satellite", label: "Satellite", icon: Satellite },
                  { id: "street", label: "Street", icon: MapIcon },
                ].map((mode) => {
                  const Icon = mode.icon;
                  const active = layerMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setLayerMode(mode.id as MapLayerMode)}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        padding: "5px 10px",
                        borderRadius: "var(--radius-pill)",
                        border: "none",
                        fontSize: "0.75rem",
                        fontWeight: 700,
                        cursor: "pointer",
                        background: active ? "var(--accent-gradient)" : "transparent",
                        color: active ? "#fff" : "var(--text-muted)",
                      }}
                    >
                      <Icon size={12} />
                      <span>{mode.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              className={`btn ${is3DMap ? "btn-primary" : "btn-secondary"}`}
              style={{ padding: "6px 12px", fontSize: "0.8rem" }}
              onClick={() => setIs3DMap((v) => !v)}
              title="Toggle 3D perspective map view"
            >
              <Rotate3d size={14} /> {is3DMap ? "3D On" : "3D Map"}
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: "6px 12px", fontSize: "0.8rem" }}
              onClick={handleUseMyLocation}
              title="Center on real-time high-accuracy GPS"
            >
              <Compass size={14} className="svg-anim-pin" /> Live GPS
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: "6px 12px", fontSize: "0.8rem" }}
              onClick={handleSetHomeToGps}
              title="Pin Household Home icon to your live GPS location"
            >
              <Home size={14} color="var(--accent)" /> Set Home
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: "6px 12px", fontSize: "0.8rem" }}
              onClick={togglePrecision}
              title="Switch between approximate and precise location sharing"
            >
              <Shield size={14} /> {precision === "precise" ? "Precise" : "Approx"}
            </button>

            <button
              type="button"
              className={`btn ${sharingEnabled ? "btn-primary" : "btn-secondary"}`}
              style={{
                padding: "6px 14px",
                fontSize: "0.8rem",
                background: sharingEnabled ? "#059669" : undefined,
                borderColor: sharingEnabled ? "#059669" : undefined,
                color: sharingEnabled ? "#fff" : undefined,
              }}
              onClick={toggleLocationSharing}
            >
              <Radio size={14} />
              <span>{sharingEnabled ? "Broadcasting" : "Share Location"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Map Container (supports 3D perspective tilt) */}
      <div
        className="glass-card"
        style={{
          padding: 0,
          overflow: "hidden",
          height: "65vh",
          minHeight: 460,
          position: "relative",
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            transition: "transform 0.5s cubic-bezier(0.22, 1, 0.36, 1)",
            transform: is3DMap ? "perspective(1150px) rotateX(32deg) scale(1.14)" : "none",
            transformOrigin: "center 65%",
          }}
        >
          {mapplsReady ? (
            <div ref={mapplsContainerRef} style={{ width: "100%", height: "100%", zIndex: 1 }} />
          ) : (
            <div ref={mapContainerRef} style={{ width: "100%", height: "100%", zIndex: 1 }} />
          )}
        </div>

        {/* India Map Provider & Live GPS Status Pill */}
        <div
          style={{
            position: "absolute",
            top: 14,
            right: 14,
            background: "var(--surface-elevated)",
            backdropFilter: "var(--glass-blur-sm)",
            WebkitBackdropFilter: "var(--glass-blur-sm)",
            border: "1px solid var(--border-strong)",
            padding: "7px 14px",
            borderRadius: "var(--radius-pill)",
            fontSize: "0.75rem",
            fontWeight: 700,
            color: "var(--text)",
            zIndex: 1000,
            boxShadow: "var(--shadow-sm)",
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <Home size={13} color="var(--accent)" />
          <span>
            {mapplsReady
              ? "Mappls India Maps"
              : layerMode === "street"
              ? "India Street • Mappls Ready"
              : "India Satellite • Mappls Ready"}
          </span>
          <span style={{ opacity: 0.4 }}>•</span>
          <span style={{ color: liveGps ? "var(--chip-task)" : "var(--text-muted)" }}>{gpsStatus}</span>
        </div>

        {loading && (
          <div
            style={{
              position: "absolute",
              bottom: 16,
              right: 16,
              background: "var(--surface-elevated)",
              backdropFilter: "var(--glass-blur-sm)",
              WebkitBackdropFilter: "var(--glass-blur-sm)",
              border: "1px solid var(--border-strong)",
              padding: "6px 14px",
              borderRadius: "var(--radius-pill)",
              fontSize: "0.8rem",
              fontWeight: 600,
              zIndex: 1000,
              boxShadow: "var(--shadow-card)",
            }}
          >
            Searching India places...
          </div>
        )}
      </div>

      {/* Bottom Sheet Places List */}
      <div className="glass-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 8 }}>
          <h3 style={{ fontFamily: "var(--font-display)", fontSize: "1.1rem", fontWeight: 700 }}>
            Found {places.length} Nearby {category.toUpperCase()} Locations
          </h3>
          <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
            Radius: {(radius / 1000).toFixed(1)} km •{" "}
            {placeSource === "mappls" ? "Mappls India Places API" : "India Maps & OpenStreetMap"}
          </span>
        </div>

        {places.length === 0 ? (
          <div className="empty-state" style={{ padding: "20px 0" }}>
            <MapPin className="empty-icon svg-anim-pin" style={{ width: 40, height: 40 }} />
            <div className="empty-title">No establishments found in this radius</div>
            <div className="empty-subtitle">Try selecting a different category or tapping Live GPS to search around you.</div>
          </div>
        ) : (
          <div className="grid-cols-3">
            {places.map((place) => (
              <div
                key={place.id}
                style={{
                  padding: 14,
                  borderRadius: "var(--radius-md)",
                  background: "var(--surface-subtle)",
                  border: "1px solid var(--border-default)",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  cursor: "pointer",
                }}
                onClick={() => focusCoordinates(place.latitude, place.longitude, 16)}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>{place.name}</div>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: 4 }}>
                    {place.address || "Address available on map"}
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12 }}>
                  <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--accent)" }}>
                    {place.distance_meters ? `${(place.distance_meters / 1000).toFixed(2)} km away` : "Nearby"}
                  </span>
                  <span style={{ fontSize: "0.72rem", color: "var(--chip-map)", textDecoration: "underline" }}>
                    View on Map
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
