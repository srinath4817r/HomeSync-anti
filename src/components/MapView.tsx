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
} from "lucide-react";
import { api } from "../api/client";
import { Family, NearbyPlace, LocationSnapshot, SavedLocation } from "../types";

interface MapProps {
  family: Family;
}

type MapLayerMode = "hybrid" | "satellite" | "street";

// Default India center (New Delhi) when household home coordinates are not yet set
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

  const [places, setPlaces] = useState<NearbyPlace[]>([]);
  const [placeSource, setPlaceSource] = useState<string>("india-live");
  const [memberLocations, setMemberLocations] = useState<LocationSnapshot[]>([]);
  const [savedLocations, setSavedLocations] = useState<SavedLocation[]>([]);
  const [category, setCategory] = useState("grocery");
  const [radius] = useState(2500);
  const [loading, setLoading] = useState(false);
  const [sharingEnabled, setSharingEnabled] = useState(false);
  const [precision, setPrecision] = useState<"approximate" | "precise">("approximate");
  const [layerMode, setLayerMode] = useState<MapLayerMode>("hybrid");
  const [mapplsKey, setMapplsKey] = useState<string | null>(null);
  const [mapplsReady, setMapplsReady] = useState(false);

  const defaultLat = family.home_latitude || INDIA_DEFAULT_LAT;
  const defaultLng = family.home_longitude || INDIA_DEFAULT_LNG;

  const [currentCenter, setCurrentCenter] = useState<{ lat: number; lng: number }>({
    lat: defaultLat,
    lng: defaultLng,
  });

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
      .catch(() => {
        // Fallback smoothly to Leaflet Satellite/India view
      });
    return () => {
      active = false;
    };
  }, [family.id]);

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
        console.warn("Mappls SDK failed to load; using Satellite fallback.");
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
        zoom: 14,
        maxZoom: 18,
        minZoom: 4,
        geolocation: true,
        fullscreenControl: false,
      });

      mapplsMapRef.current = map;

      return () => {
        try {
          map.remove?.();
        } catch {
          // ignore cleanup error
        }
        mapplsMapRef.current = null;
      };
    } catch (err) {
      console.warn("Mappls initialization failed, falling back to Leaflet:", err);
      setMapplsReady(false);
    }
  }, [mapplsReady]);

  // Initialize Leaflet Satellite / Hybrid India Map (active fallback or when Mappls key isn't set)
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
      // High-resolution Satellite Imagery (great accuracy for India)
      baseLayerRef.current = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        { maxZoom: 19 }
      ).addTo(map);

      if (layerMode === "hybrid") {
        // Road & Place Labels overlay for Hybrid Satellite view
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
        setPrecision(res.settings.precision || "approximate");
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

  // Update markers for Leaflet or Mappls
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
            position: { lat: currentCenter.lat, lng: currentCenter.lng },
            popupHtml: `<b>Household Center</b><br>${family.name}`,
          });
          mapplsMarkersRef.current.push(homeMarker);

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
        } catch (err) {
          console.warn("Mappls marker render error:", err);
        }
      }
      return;
    }

    if (!markersLayerRef.current || !leafletMapRef.current) return;
    markersLayerRef.current.clearLayers();

    // 1. Center marker (home / user focus)
    const homeIcon = L.divIcon({
      className: "custom-pin",
      html: `<div style="background:#E05A47;color:#fff;width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 0 16px rgba(224,90,71,0.6);border:2px solid #fff;"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg></div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    });
    L.marker([currentCenter.lat, currentCenter.lng], { icon: homeIcon })
      .bindPopup(`<b>Household Center</b><br>${family.name}`)
      .addTo(markersLayerRef.current);

    // 2. Saved household locations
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

    // 3. Member locations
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

    // 4. Place markers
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
  }, [places, memberLocations, savedLocations, currentCenter, mapplsReady]);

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

      if (nextState && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(async (pos) => {
          await api.recordLocation(family.id, {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          });
          const res = await api.getLatestLocations(family.id);
          setMemberLocations(res.locations || []);
        });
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
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCurrentCenter(coords);
        focusCoordinates(coords.lat, coords.lng, 15);
      });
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

          {/* Map Layer, Precision & Location Sharing Controls */}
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
                        background: active ? "var(--accent)" : "transparent",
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
              className="btn btn-secondary"
              style={{ padding: "6px 12px", fontSize: "0.8rem" }}
              onClick={handleUseMyLocation}
              title="Center on my GPS location"
            >
              <Compass size={14} /> My GPS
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

      {/* Main Map Container */}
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
        {mapplsReady ? (
          <div ref={mapplsContainerRef} style={{ width: "100%", height: "100%", zIndex: 1 }} />
        ) : (
          <div ref={mapContainerRef} style={{ width: "100%", height: "100%", zIndex: 1 }} />
        )}

        {/* India Map Provider Status Pill */}
        <div
          style={{
            position: "absolute",
            top: 14,
            right: 14,
            background: "var(--surface-card)",
            border: "1px solid var(--border-default)",
            padding: "6px 12px",
            borderRadius: "var(--radius-pill)",
            fontSize: "0.75rem",
            fontWeight: 700,
            color: "var(--text)",
            zIndex: 1000,
            boxShadow: "var(--shadow-sm)",
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <Satellite size={13} color="var(--accent)" />
          <span>
            {mapplsReady
              ? "Mappls India Maps Active"
              : layerMode === "street"
              ? "India Street Map • Mappls Ready"
              : "India Satellite Imagery • Mappls Ready"}
          </span>
        </div>

        {loading && (
          <div
            style={{
              position: "absolute",
              bottom: 16,
              right: 16,
              background: "var(--surface-card)",
              border: "1px solid var(--border-default)",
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
            <MapPin className="empty-icon" style={{ width: 40, height: 40 }} />
            <div className="empty-title">No establishments found in this radius</div>
            <div className="empty-subtitle">Try selecting a different category or tapping My GPS to search around you.</div>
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
