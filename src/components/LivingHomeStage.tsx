import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import * as maplibregl from "maplibre-gl";
import { Family, FamilyMember, LocationSnapshot, NearbyPlace } from "../types";
import {
  MapPin,
  MapPinOff,
  Battery,
  CheckCircle2,
  Shield,
  ChevronRight,
  X,
  Rotate3d,
  Clock,
  Compass,
} from "lucide-react";
import { api } from "../api/client";
import {
  CHARACTER_MODELS,
  CharacterModelId,
  MODEL_SELECT_OPTIONS,
  buildArchitecturalHome,
  buildRealisticCharacter,
  getStoredMemberModel,
  setStoredMemberModel,
} from "../utils/characterModels";
import { LiquidSelect } from "./LiquidSelect";
import { useHorizontalDragScroll } from "../utils/dragScroll";

interface LivingHomeProps {
  family: Family;
  members: FamilyMember[];
  memberLocations?: LocationSnapshot[];
  myLocationEnabled?: boolean;
  onNavigate: (view: any) => void;
  activeTasks?: any[];
  activeMeds?: any[];
}

const INDIA_DEFAULT_LAT = 28.6139;
const INDIA_DEFAULT_LNG = 77.2090;

const COMPANION_SLOTS: FamilyMember[] = [
  { membership_id: -1, user_id: -1, name: "Alex", email: "", avatar_url: null, role: "parent", status: "active", joined_at: "" },
  { membership_id: -2, user_id: -2, name: "Sarah", email: "", avatar_url: null, role: "spouse", status: "active", joined_at: "" },
  { membership_id: -3, user_id: -3, name: "Maya", email: "", avatar_url: null, role: "child", status: "active", joined_at: "" },
  { membership_id: -4, user_id: -4, name: "Grandma", email: "", avatar_url: null, role: "senior", status: "active", joined_at: "" },
  { membership_id: -5, user_id: -5, name: "Rohan", email: "", avatar_url: null, role: "member", status: "active", joined_at: "" },
  { membership_id: -6, user_id: -6, name: "Ananya", email: "", avatar_url: null, role: "caregiver", status: "active", joined_at: "" },
  { membership_id: -7, user_id: -7, name: "Leo", email: "", avatar_url: null, role: "child", status: "active", joined_at: "" },
  { membership_id: -8, user_id: -8, name: "Grandpa", email: "", avatar_url: null, role: "senior", status: "active", joined_at: "" },
];

// Micro-offsets around residence so members at home stand visibly around the 3D House without overlapping
const HOME_RING_OFFSETS: [number, number][] = [
  [-0.00105, -0.00028],
  [0.00105, -0.00028],
  [-0.00155, 0.00038],
  [0.00155, 0.00038],
  [-0.0006, 0.00078],
  [0.0006, 0.00078],
  [-0.0019, -0.00008],
  [0.0019, -0.00008],
];

export const LivingHomeStage: React.FC<LivingHomeProps> = ({
  family,
  members,
  memberLocations = [],
  myLocationEnabled = false,
  onNavigate,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const poiMarkersRef = useRef<maplibregl.Marker[]>([]);
  const memberPillMarkersRef = useRef<maplibregl.Marker[]>([]);
  const gpsBeaconRef = useRef<maplibregl.Marker | null>(null);
  const threeMountRef = useRef<HTMLDivElement>(null);
  const centeredFirstGpsRef = useRef(false);
  const { ref: nearbyStripRef, scrollProps: nearbyScrollProps } = useHorizontalDragScroll<HTMLDivElement>();

  const [selectedMember, setSelectedMember] = useState<FamilyMember | null>(null);
  const [hoveredMember, setHoveredMember] = useState<FamilyMember | null>(null);
  const [is3DMode, setIs3DMode] = useState(true);
  const [isZoomedOutCluster, setIsZoomedOutCluster] = useState(false);
  const [nearbyCategory, setNearbyCategory] = useState<string | null>(null);
  const [nearbyPlaces, setNearbyPlaces] = useState<NearbyPlace[]>([]);
  const [liveGps, setLiveGps] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string>("Acquiring GPS...");
  const [modelTick, setModelTick] = useState(0);

  const homeLat = family.home_latitude || liveGps?.lat || INDIA_DEFAULT_LAT;
  const homeLng = family.home_longitude || liveGps?.lng || INDIA_DEFAULT_LNG;

  // Deduplicated family members (automatically supports 4 default slots and up to 8 household members)
  const displayMembers: FamilyMember[] = useMemo(() => {
    const targetCount = Math.max(4, Math.min(members.length, 8));
    const base = [...members].slice(0, 8);
    const usedFirstNames = new Set(base.map((m) => m.name.split(" ")[0].toLowerCase()));

    for (const comp of COMPANION_SLOTS) {
      if (base.length >= targetCount) break;
      const compFirst = comp.name.split(" ")[0].toLowerCase();
      if (!usedFirstNames.has(compFirst)) {
        base.push(comp);
        usedFirstNames.add(compFirst);
      }
    }
    return base;
  }, [members]);

  const getMemberGeoAndStatus = (m: FamilyMember, idx: number) => {
    const snap = memberLocations.find((loc) => loc.user_id === m.user_id);
    const [dLng, dLat] = HOME_RING_OFFSETS[idx % HOME_RING_OFFSETS.length];

    if (snap) {
      return {
        lng: snap.longitude,
        lat: snap.latitude,
        isLocationOn: true,
        statusLabel: "Live GPS Active",
        lastSeenLabel: `${snap.latitude.toFixed(4)}, ${snap.longitude.toFixed(4)} • ${new Date(snap.recorded_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`,
      };
    }

    if (idx === 0 && liveGps) {
      return {
        lng: liveGps.lng + dLng * 0.35,
        lat: liveGps.lat + dLat * 0.35,
        isLocationOn: Boolean(myLocationEnabled),
        statusLabel: myLocationEnabled ? "Live GPS Active" : "Location Off",
        lastSeenLabel: myLocationEnabled
          ? `${liveGps.lat.toFixed(4)}, ${liveGps.lng.toFixed(4)} (±${liveGps.accuracy}m)`
          : `Last seen near ${liveGps.lat.toFixed(4)}, ${liveGps.lng.toFixed(4)}`,
      };
    }

    return {
      lng: homeLng + dLng,
      lat: homeLat + dLat,
      isLocationOn: false,
      statusLabel: "Location Off",
      lastSeenLabel: family.home_address
        ? `Last seen: ${family.home_address}`
        : `Last seen: ${homeLat.toFixed(3)}, ${homeLng.toFixed(3)} (Off)`,
    };
  };

  // Initialize MapLibre 3D Satellite Hybrid Map with crisp street & area names
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: {
        version: 8,
        sources: {
          "satellite-imagery": {
            type: "raster",
            tiles: [
              "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
            maxzoom: 19,
          },
          "world-transportation": {
            type: "raster",
            tiles: [
              "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
            maxzoom: 19,
          },
          "world-places": {
            type: "raster",
            tiles: [
              "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
            maxzoom: 19,
          },
        },
        layers: [
          { id: "satellite", type: "raster", source: "satellite-imagery" },
          { id: "transportation", type: "raster", source: "world-transportation" },
          { id: "places", type: "raster", source: "world-places" },
        ],
      },
      center: [homeLng, homeLat],
      zoom: 16.0,
      pitch: 58,
      bearing: -14,
      attributionControl: false,
    });

    mapRef.current = map;

    const handleZoomSync = () => {
      const z = map.getZoom();
      setIsZoomedOutCluster(z < 13.8);
    };
    map.on("zoom", handleZoomSync);

    return () => {
      map.off("zoom", handleZoomSync);
      poiMarkersRef.current.forEach((m) => m.remove());
      memberPillMarkersRef.current.forEach((m) => m.remove());
      gpsBeaconRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Fetch nearby areas, roads & shops ONLY when a category button is actively selected
  useEffect(() => {
    if (!nearbyCategory) {
      setNearbyPlaces([]);
      return;
    }

    let active = true;
    const searchLat = liveGps?.lat ?? homeLat;
    const searchLng = liveGps?.lng ?? homeLng;
    api
      .searchNearbyPlaces(family.id, searchLat, searchLng, 3500, nearbyCategory)
      .then((res) => {
        if (!active) return;
        setNearbyPlaces((res.places || []).slice(0, 12));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [family.id, homeLat, homeLng, liveGps?.lat, liveGps?.lng, nearbyCategory]);

  // Real-Time High-Accuracy GPS Watch
  useEffect(() => {
    if (!navigator.geolocation) {
      setGpsStatus("GPS unavailable");
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy || 20),
        };
        setLiveGps(coords);
        setGpsStatus(`Live GPS ±${coords.accuracy}m`);

        if (mapRef.current) {
          if (!gpsBeaconRef.current) {
            const gpsEl = document.createElement("div");
            gpsEl.innerHTML = `
              <div style="position:relative;width:22px;height:22px;display:flex;align-items:center;justify-content:center;pointer-events:none;">
                <div style="position:absolute;inset:0;border-radius:50%;background:rgba(14,165,233,0.45);animation:gpsPulseRing 1.6s ease-out infinite;"></div>
                <div style="position:relative;width:11px;height:11px;border-radius:50%;background:#0EA5E9;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.45);"></div>
              </div>
            `;
            gpsBeaconRef.current = new maplibregl.Marker({ element: gpsEl })
              .setLngLat([coords.lng, coords.lat])
              .addTo(mapRef.current);
          } else {
            gpsBeaconRef.current.setLngLat([coords.lng, coords.lat]);
          }

          if (!centeredFirstGpsRef.current) {
            centeredFirstGpsRef.current = true;
            mapRef.current.jumpTo({
              center: [coords.lng, coords.lat],
              zoom: 16.0,
              pitch: is3DRef.current ? 58 : 0,
              bearing: is3DRef.current ? -14 : 0,
            });
          }
        }
      },
      () => {
        setGpsStatus("GPS off / blocked");
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  // Toggle 3D Apple Maps Pitch vs 2D Top Satellite
  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.easeTo({
      pitch: is3DMode ? 58 : 0,
      bearing: is3DMode ? -14 : 0,
      duration: 600,
    });
  }, [is3DMode]);

  // Render Named Nearby Places & Road Names directly on the 3D Map
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const escapeHtml = (str: string) =>
      str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    poiMarkersRef.current.forEach((m) => m.remove());
    poiMarkersRef.current = [];

    nearbyPlaces.forEach((p) => {
      const el = document.createElement("div");
      el.style.cursor = "pointer";
      const roadOrArea = p.road || p.area || "";
      const safeName = escapeHtml(p.name.slice(0, 22));
      const safeRoad = escapeHtml(roadOrArea.slice(0, 20));
      el.innerHTML = `
        <div style="display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:9999px;background:rgba(15,23,42,0.80);backdrop-filter:blur(10px);color:#fff;font-size:10.5px;font-weight:700;border:1px solid rgba(255,255,255,0.4);box-shadow:0 3px 10px rgba(0,0,0,0.38);white-space:nowrap;">
          <span style="width:6px;height:6px;border-radius:50%;background:#38BDF8;display:inline-block;flex-shrink:0;"></span>
          <span>${safeName}</span>
          ${safeRoad ? `<span style="opacity:0.75;font-weight:500;font-size:9.5px;">· ${safeRoad}</span>` : ""}
        </div>
      `;
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        map.flyTo({ center: [p.longitude, p.latitude], zoom: 17, pitch: is3DRef.current ? 58 : 0 });
      });

      const marker = new maplibregl.Marker({ element: el, anchor: "bottom" })
        .setLngLat([p.longitude, p.latitude])
        .setPopup(
          new maplibregl.Popup({ offset: 14 }).setHTML(
            `<b>${escapeHtml(p.name)}</b>${
              roadOrArea ? `<br><span style="color:#0284c7;font-weight:600;">${escapeHtml(roadOrArea)}</span>` : ""
            }<br>${escapeHtml(p.address || p.category)}${
              p.distance_meters ? `<br>${p.distance_meters}m away` : ""
            }`
          )
        )
        .addTo(map);
      poiMarkersRef.current.push(marker);
    });
  }, [nearbyPlaces]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    memberPillMarkersRef.current.forEach((m) => m.remove());
    memberPillMarkersRef.current = [];

    if (isZoomedOutCluster) {
      const el = document.createElement("button");
      el.type = "button";
      el.style.cssText =
        "display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:9999px;background:rgba(15,23,42,0.84);backdrop-filter:blur(12px);color:#fff;font-size:11px;font-weight:700;border:1px solid rgba(255,255,255,0.45);box-shadow:0 4px 14px rgba(0,0,0,0.35);cursor:pointer;white-space:nowrap;";
      el.innerHTML = `<span style="width:7px;height:7px;border-radius:50%;background:${myLocationEnabled ? "#10B981" : "#94A3B8"};display:inline-block;"></span><span>${family.name}</span><span style="opacity:0.75;font-size:10px;">${displayMembers.length} grouped • Zoom in</span>`;
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        map.flyTo({ center: [homeLng, homeLat], zoom: 16.0, pitch: is3DRef.current ? 58 : 0, duration: 900 });
      });

      const clusterMarker = new maplibregl.Marker({ element: el, anchor: "top", offset: [0, 8] })
        .setLngLat([homeLng, homeLat])
        .addTo(map);
      memberPillMarkersRef.current.push(clusterMarker);
      return;
    }

    displayMembers.forEach((m, idx) => {
      const geo = getMemberGeoAndStatus(m, idx);
      const el = document.createElement("button");
      el.type = "button";
      el.style.cssText =
        "display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:9999px;background:rgba(255,255,255,0.88);backdrop-filter:blur(12px);color:#0f172a;font-size:11px;font-weight:700;border:1px solid rgba(255,255,255,0.95);box-shadow:0 4px 12px rgba(0,0,0,0.28);cursor:pointer;white-space:nowrap;";
      const dotColor = geo.isLocationOn ? "#10B981" : "#94A3B8";
      const statusText = geo.isLocationOn ? "Live" : "Off";
      el.innerHTML = `<span style="width:7px;height:7px;border-radius:50%;background:${dotColor};display:inline-block;"></span><span>${m.name.split(" ")[0]}</span><span style="opacity:0.65;font-size:10px;">${statusText}</span>`;

      el.addEventListener("mouseenter", () => setHoveredMember(m));
      el.addEventListener("mouseleave", () => setHoveredMember(null));
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        setSelectedMember(m);
        map.flyTo({ center: [geo.lng, geo.lat], zoom: 16.6, pitch: is3DMode ? 58 : 0 });
      });

      const marker = new maplibregl.Marker({ element: el, anchor: "top", offset: [0, 4] })
        .setLngLat([geo.lng, geo.lat])
        .addTo(map);
      memberPillMarkersRef.current.push(marker);
    });
  }, [displayMembers, memberLocations, myLocationEnabled, liveGps, homeLat, homeLng, is3DMode, isZoomedOutCluster, family.name]);

  // Geo-Projected Three.js 3D Architectural House + Realistic 3D Family Characters glued to [lng, lat]
  const hoveredIdRef = useRef<number | null>(null);
  const selectedIdRef = useRef<number | null>(null);
  const mouseRef = useRef({ x: 0, y: 0 });
  const is3DRef = useRef(is3DMode);
  const homeCoordsRef = useRef({ lng: homeLng, lat: homeLat });
  const geoLookupRef = useRef<Map<number, { lng: number; lat: number }>>(new Map());

  useEffect(() => {
    hoveredIdRef.current = hoveredMember?.user_id ?? null;
  }, [hoveredMember]);

  useEffect(() => {
    selectedIdRef.current = selectedMember?.user_id ?? null;
  }, [selectedMember]);

  useEffect(() => {
    is3DRef.current = is3DMode;
  }, [is3DMode]);

  useEffect(() => {
    homeCoordsRef.current = { lng: homeLng, lat: homeLat };
    const nextMap = new Map<number, { lng: number; lat: number }>();
    displayMembers.forEach((m, idx) => {
      const geo = getMemberGeoAndStatus(m, idx);
      nextMap.set(m.user_id, { lng: geo.lng, lat: geo.lat });
    });
    geoLookupRef.current = nextMap;
  }, [displayMembers, memberLocations, myLocationEnabled, liveGps, homeLat, homeLng]);

  useEffect(() => {
    const container = threeMountRef.current;
    if (!container) return;

    const width = container.clientWidth || 760;
    const height = container.clientHeight || 410;

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, -1000, 1000);
    camera.position.set(0, 0, 500);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xfff8f2, 1.55));
    scene.add(new THREE.HemisphereLight(0xffffff, 0x94a3b8, 0.85));

    const keyLight = new THREE.DirectionalLight(0xfffaf4, 1.35);
    keyLight.position.set(220, 420, 380);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.6);
    fillLight.position.set(-280, 180, 260);
    scene.add(fillLight);

    // 3D Architectural Home Model anchored at Home [homeLng, homeLat]
    const homeGroup = buildArchitecturalHome();
    scene.add(homeGroup);

    // Realistic 3D Character Models anchored at each member's [lng, lat]
    const avatarNodes: {
      group: THREE.Group;
      headGroup: THREE.Group;
      eyesGroup: THREE.Group;
      rightArmPivot: THREE.Group;
      member: FamilyMember;
      presetScale: number;
      phase: number;
    }[] = [];

    displayMembers.forEach((m, idx) => {
      const geo = getMemberGeoAndStatus(m, idx);
      const preset = getStoredMemberModel(family.id, m.user_id, m.role, idx);
      const { group, headGroup, eyesGroup, rightArmPivot } = buildRealisticCharacter(preset, geo.isLocationOn);

      scene.add(group);
      avatarNodes.push({
        group,
        headGroup,
        eyesGroup,
        rightArmPivot,
        member: m,
        presetScale: preset.scale,
        phase: idx * 1.1,
      });
    });

    const handleWindowMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      mouseRef.current = {
        x: Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1)),
        y: Math.max(-1, Math.min(1, -((e.clientY - rect.top) / rect.height) * 2 + 1)),
      };
    };

    window.addEventListener("mousemove", handleWindowMouseMove);

    let animationId: number;
    const clock = new THREE.Clock();

    const animate = () => {
      animationId = requestAnimationFrame(animate);
      const time = clock.getElapsedTime();
      const map = mapRef.current;
      const w = container.clientWidth || 760;
      const h = container.clientHeight || 410;

      const zoom = map ? map.getZoom() : 16;
      // Zoom-aware scaling: scales cleanly smaller when zoomed out so characters never balloon over states
      const zoomFactor = zoom >= 15.0
        ? Math.min(1.42, Math.pow(1.16, zoom - 16))
        : Math.max(0.38, Math.pow(1.24, zoom - 16));
      const baseHeightScale = 122 * zoomFactor;
      const tiltX = is3DRef.current ? 0.14 : 0.04;
      const bearingRad = map ? (-map.getBearing() * Math.PI) / 180 : 0;

      // Project 3D Home House onto exact home [lng, lat]
      if (map) {
        const homePt = homeCoordsRef.current;
        const hp = map.project([homePt.lng, homePt.lat]);
        homeGroup.position.set(hp.x - w / 2, h / 2 - hp.y, -28);
        homeGroup.scale.setScalar(Math.max(36, 92 * zoomFactor));
        homeGroup.rotation.x = tiltX;
        homeGroup.rotation.y = bearingRad * 0.4;
        homeGroup.visible = hp.x > -160 && hp.x < w + 160 && hp.y > -160 && hp.y < h + 160;
      }

      // Compute raw screen positions and bunch nearby members side-by-side cleanly (prevents zoomed-out monster stacking)
      const projected = avatarNodes.map((node, i) => {
        if (!map) {
          return { node, rawX: w / 2 + (i - 1.5) * 44, rawY: h / 2 };
        }
        const coords = geoLookupRef.current.get(node.member.user_id) || homeCoordsRef.current;
        const pt = map.project([coords.lng, coords.lat]);
        return { node, rawX: pt.x, rawY: pt.y };
      });

      const clusterThresholdPx = 54;
      const assigned = new Array<boolean>(projected.length).fill(false);
      const bunchedCoords = new Map<number, { px: number; py: number; zBias: number }>();

      for (let i = 0; i < projected.length; i++) {
        if (assigned[i]) continue;
        const groupIndices: number[] = [i];
        assigned[i] = true;

        for (let j = i + 1; j < projected.length; j++) {
          if (assigned[j]) continue;
          const dx = projected[j].rawX - projected[i].rawX;
          const dy = projected[j].rawY - projected[i].rawY;
          if (Math.hypot(dx, dy) < clusterThresholdPx) {
            groupIndices.push(j);
            assigned[j] = true;
          }
        }

        const k = groupIndices.length;
        const avgX = groupIndices.reduce((sum, idx) => sum + projected[idx].rawX, 0) / k;
        const avgY = groupIndices.reduce((sum, idx) => sum + projected[idx].rawY, 0) / k;
        const spreadPx = Math.max(22, Math.min(48, baseHeightScale * 0.42));

        groupIndices.forEach((memberIdx, slot) => {
          const offsetFromCenter = slot - (k - 1) / 2;
          bunchedCoords.set(projected[memberIdx].node.member.user_id, {
            px: k > 1 ? avgX + offsetFromCenter * spreadPx : projected[memberIdx].rawX,
            py: k > 1 ? avgY - Math.abs(offsetFromCenter) * 4 : projected[memberIdx].rawY,
            zBias: k > 1 ? 18 - Math.abs(offsetFromCenter) * 4 : 20,
          });
        });
      }

      // Render each 3D Character neatly bunched or at their individual coordinate
      avatarNodes.forEach((node) => {
        const b = bunchedCoords.get(node.member.user_id) || { px: w / 2, py: h / 2, zBias: 20 };
        const isHovered = hoveredIdRef.current === node.member.user_id;
        const isSelected = selectedIdRef.current === node.member.user_id;
        const liftPx = isSelected ? 10 : isHovered ? 6 : 0;
        const bobPx = Math.sin(time * 1.8 + node.phase) * 1.6;

        node.group.position.set(b.px - w / 2, h / 2 - b.py + liftPx + bobPx, b.zBias + b.py * 0.04);
        const targetScale = baseHeightScale * node.presetScale * (isHovered || isSelected ? 1.09 : 1);
        node.group.scale.setScalar(targetScale);
        node.group.rotation.x = tiltX;
        node.group.visible = b.px > -160 && b.px < w + 160 && b.py > -160 && b.py < h + 160;

        const idleYaw = Math.sin(time * 0.8 + node.phase) * 0.04;
        const targetRotY = mouseRef.current.x * 0.14 + idleYaw;
        node.group.rotation.y += (targetRotY - node.group.rotation.y) * 0.1;
      });

      renderer.render(scene, camera);
    };

    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 760;
      const h = container.clientHeight || 410;
      camera.left = -w / 2;
      camera.right = w / 2;
      camera.top = h / 2;
      camera.bottom = -h / 2;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(container);
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(animationId);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("mousemove", handleWindowMouseMove);
      renderer.dispose();
      if (renderer.domElement.parentElement) {
        renderer.domElement.parentElement.removeChild(renderer.domElement);
      }
    };
  }, [displayMembers, family.id, modelTick, myLocationEnabled]);

  const handleRecenterLiveGps = () => {
    if (liveGps && mapRef.current) {
      mapRef.current.flyTo({
        center: [liveGps.lng, liveGps.lat],
        zoom: 16.4,
        pitch: is3DMode ? 58 : 0,
        bearing: is3DMode ? -14 : 0,
        duration: 900,
      });
    } else if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy || 20),
          };
          setLiveGps(coords);
          setGpsStatus(`Live GPS ±${coords.accuracy}m`);
          mapRef.current?.flyTo({
            center: [coords.lng, coords.lat],
            zoom: 16.4,
            pitch: is3DMode ? 58 : 0,
            duration: 900,
          });
        },
        () => setGpsStatus("Enable GPS in browser"),
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    }
  };

  const activeCount = Math.max(members.length, 1);

  return (
    <div
      className="glass-card living-home-container"
      style={{
        padding: 0,
        overflow: "hidden",
        position: "relative",
        height: 410,
      }}
    >
      {/* Layer 1: REAL Interactive 3D Satellite Hybrid Map with Street & Area Names */}
      <div
        ref={mapContainerRef}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          zIndex: 1,
        }}
      />

      {/* Atmospheric Edge Vignette */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(180deg, rgba(15,23,42,0.22) 0%, rgba(15,23,42,0.0) 35%, rgba(15,23,42,0.18) 100%)",
          pointerEvents: "none",
          zIndex: 2,
        }}
      />

      {/* Layer 2: Geo-Anchored 3D House & Realistic 3D Family Characters */}
      <div
        ref={threeMountRef}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
          zIndex: 3,
        }}
      />

      {/* Layer 3: Compact Top Controls (No India Map button here!) */}
      <div
        style={{
          position: "relative",
          zIndex: 10,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          flexWrap: "wrap",
          gap: 8,
          padding: "14px 16px",
          pointerEvents: "none",
        }}
      >
        <div
          style={{
            pointerEvents: "auto",
            padding: "6px 14px",
            borderRadius: "var(--radius-pill)",
            background: "var(--surface-elevated)",
            backdropFilter: "var(--glass-blur-sm)",
            WebkitBackdropFilter: "var(--glass-blur-sm)",
            border: "1px solid var(--border-strong)",
            boxShadow: "var(--shadow-sm)",
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <span style={{ fontFamily: "var(--font-display)", fontSize: "0.9rem", fontWeight: 800, color: "var(--text)" }}>
            {family.name}
          </span>
          <span style={{ opacity: 0.35 }}>•</span>
          <span style={{ fontSize: "0.73rem", fontWeight: 700, color: liveGps ? "var(--chip-task)" : "var(--text-muted)" }}>
            {gpsStatus}
          </span>
          <span style={{ opacity: 0.35 }}>•</span>
          <span style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>
            {activeCount} synced{nearbyCategory && nearbyPlaces.length > 0 ? ` • ${nearbyPlaces.length} nearby` : ""}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6, pointerEvents: "auto" }}>
          {/* Toggleable Nearby Filter (OFF by default; click again to deselect) */}
          {[
            { id: "grocery", label: "Groceries" },
            { id: "pharmacy", label: "Pharmacy" },
            { id: "hospital", label: "Hospital" },
          ].map((cat) => {
            const active = nearbyCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                className="action-glass-pill"
                aria-pressed={active}
                style={{
                  fontSize: "0.72rem",
                  padding: "5px 10px",
                  background: active ? "var(--accent-gradient)" : undefined,
                  color: active ? "#fff" : undefined,
                  borderColor: active ? "transparent" : undefined,
                }}
                onClick={() => setNearbyCategory((prev) => (prev === cat.id ? null : cat.id))}
                title={active ? `Click to hide nearby ${cat.label}` : `Show nearby ${cat.label}`}
              >
                <span>{cat.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            className="action-glass-pill"
            style={{ fontSize: "0.72rem", padding: "5px 10px" }}
            onClick={() => setIs3DMode((v) => !v)}
            title="Switch between 3D Satellite Perspective and 2D Top Map"
          >
            <Rotate3d size={13} color="var(--accent)" />
            <span>{is3DMode ? "3D Satellite" : "2D Top"}</span>
          </button>

          <button
            type="button"
            className="action-glass-pill"
            style={{ fontSize: "0.72rem", padding: "5px 10px" }}
            onClick={handleRecenterLiveGps}
            title="Center 3D map on my real-time GPS"
          >
            <Compass size={13} color="var(--chip-task)" />
            <span>Live GPS</span>
          </button>
        </div>
      </div>

      {/* Nearby Places & Road Names Strip (finger swipe, long-click drag, and wheel scrollable) */}
      {nearbyPlaces.length > 0 && !selectedMember && (
        <div
          ref={nearbyStripRef}
          className="no-scrollbar drag-scroll-row"
          {...nearbyScrollProps}
          style={{
            ...nearbyScrollProps.style,
            position: "absolute",
            left: 14,
            right: 14,
            bottom: 12,
            zIndex: 12,
            display: "flex",
            gap: 8,
            overflowX: "auto",
            padding: "2px 2px 4px",
            pointerEvents: "auto",
          }}
        >
          {nearbyPlaces.slice(0, 12).map((place) => {
            const roadOrArea = place.road || place.area || "";
            return (
              <button
                key={place.id}
                type="button"
                onClick={() =>
                  mapRef.current?.flyTo({
                    center: [place.longitude, place.latitude],
                    zoom: 17,
                    pitch: is3DRef.current ? 58 : 0,
                    duration: 800,
                  })
                }
                style={{
                  flex: "0 0 auto",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-start",
                  gap: 2,
                  padding: "6px 11px",
                  borderRadius: "var(--radius-md)",
                  background: "var(--surface-elevated)",
                  backdropFilter: "var(--glass-blur-sm)",
                  WebkitBackdropFilter: "var(--glass-blur-sm)",
                  border: "1px solid var(--border-strong)",
                  boxShadow: "var(--shadow-sm)",
                  color: "var(--text)",
                  cursor: "pointer",
                  textAlign: "left",
                }}
              >
                <span style={{ fontSize: "0.73rem", fontWeight: 700, whiteSpace: "nowrap" }}>
                  {place.name.slice(0, 26)}
                </span>
                <span style={{ fontSize: "0.66rem", color: "var(--text-muted)", whiteSpace: "nowrap" }}>
                  {roadOrArea ? `${roadOrArea.slice(0, 24)} • ` : ""}
                  {place.distance_meters ? `${place.distance_meters}m` : place.category}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Selected Member Detail Drawer (Includes 8-Model Selector, Location Off & Last Seen) */}
      {selectedMember && (() => {
        const idx = displayMembers.findIndex((x) => x.user_id === selectedMember.user_id);
        const modelPreset = getStoredMemberModel(family.id, selectedMember.user_id, selectedMember.role, Math.max(idx, 0));
        const locInfo = getMemberGeoAndStatus(selectedMember, Math.max(idx, 0));

        return (
          <div
            style={{
              position: "absolute",
              inset: "auto 16px 16px 16px",
              maxWidth: 440,
              margin: "0 auto",
              background: "var(--surface-elevated)",
              backdropFilter: "var(--glass-blur)",
              WebkitBackdropFilter: "var(--glass-blur)",
              border: "1px solid var(--border-strong)",
              borderRadius: "var(--radius-md)",
              boxShadow: "var(--shadow-elevated)",
              padding: "14px 18px",
              zIndex: 40,
              animation: "modalPop 0.22s cubic-bezier(0.16, 1, 0.3, 1) forwards",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: "50%",
                    background: "var(--surface-subtle)",
                    border: "1px solid var(--border-strong)",
                    overflow: "hidden",
                    display: "flex",
                    alignItems: "flex-start",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <img
                    src={modelPreset.imageUrl}
                    alt={modelPreset.label}
                    style={{ width: 38, height: 54, objectFit: "cover", objectPosition: "top center" }}
                  />
                </div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: "0.9rem", color: "var(--text)" }}>
                    {selectedMember.name}
                  </div>
                  <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
                    {modelPreset.gender} • {modelPreset.ageGroup} • {(selectedMember.role || "member").replace(/_/g, " ")}
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="icon-btn"
                onClick={() => setSelectedMember(null)}
                style={{ width: 28, height: 28 }}
              >
                <X size={14} />
              </button>
            </div>

            <div
              style={{
                padding: "8px 10px",
                borderRadius: "var(--radius-sm)",
                background: "var(--surface-subtle)",
                border: "1px solid var(--border-subtle)",
                display: "flex",
                flexDirection: "column",
                gap: 4,
                marginBottom: 10,
              }}
            >
              <div
                style={{
                  fontSize: "0.76rem",
                  fontWeight: 700,
                  color: locInfo.isLocationOn ? "var(--chip-task)" : "var(--text-muted)",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                {locInfo.isLocationOn ? <MapPin size={13} /> : <MapPinOff size={13} />}
                <span>{locInfo.statusLabel}</span>
              </div>
              <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 5 }}>
                <Clock size={11} />
                <span>{locInfo.lastSeenLabel}</span>
              </div>
            </div>

            <div style={{ marginBottom: 10 }}>
              <label className="form-label" style={{ fontSize: "0.72rem", marginBottom: 4, display: "block" }}>
                3D Character Model
              </label>
              <LiquidSelect
                value={modelPreset.id}
                onChange={(val) => {
                  setStoredMemberModel(family.id, selectedMember.user_id, val as CharacterModelId);
                  setModelTick((t) => t + 1);
                }}
                options={MODEL_SELECT_OPTIONS}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.72rem", color: "var(--text-muted)" }}>
                <Battery size={12} color="#10B981" />
                <span>92%</span>
                <CheckCircle2 size={12} color="var(--accent)" />
                <span>{CHARACTER_MODELS.length} models ready</span>
              </div>

              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ fontSize: "0.72rem", padding: "5px 12px" }}
                  onClick={() => onNavigate("Family")}
                >
                  <Shield size={11} /> {selectedMember.user_id < 0 ? "Invite Member" : "Family Profile"} <ChevronRight size={12} />
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
