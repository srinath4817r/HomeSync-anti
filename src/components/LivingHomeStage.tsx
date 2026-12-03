import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import * as maplibregl from "maplibre-gl";
import { Family, FamilyMember, LocationSnapshot } from "../types";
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

interface LivingHomeProps {
  family: Family;
  members: FamilyMember[];
  memberLocations?: LocationSnapshot[];
  myLocationEnabled?: boolean;
  onNavigate: (view: any) => void;
  activeTasks?: any[];
  activeMeds?: any[];
}

type CharacterProfile =
  | "adult_male"
  | "adult_female"
  | "child_girl"
  | "child_boy"
  | "senior_female"
  | "senior_male";

const INDIA_DEFAULT_LAT = 28.6139;
const INDIA_DEFAULT_LNG = 77.2090;

function resolveProfile(member: FamilyMember, index: number): {
  profile: CharacterProfile;
  ageLabel: string;
  genderLabel: string;
} {
  const role = (member.role || "").toLowerCase();
  const name = (member.name || "").toLowerCase();

  if (role.includes("child") || role.includes("kid") || role.includes("student")) {
    const isBoy =
      name.includes("leo") ||
      name.includes("aryan") ||
      name.includes("rohan") ||
      name.includes("sam") ||
      index % 2 === 1;
    return isBoy
      ? { profile: "child_boy", ageLabel: "9 yrs", genderLabel: "Boy" }
      : { profile: "child_girl", ageLabel: "8 yrs", genderLabel: "Girl" };
  }

  if (role.includes("senior") || role.includes("elder") || role.includes("grand") || role.includes("caregiver")) {
    const isMale = name.includes("grandpa") || name.includes("dada") || name.includes("nana") || name.includes("raj");
    return isMale
      ? { profile: "senior_male", ageLabel: "69 yrs", genderLabel: "Senior Male" }
      : { profile: "senior_female", ageLabel: "66 yrs", genderLabel: "Senior Female" };
  }

  if (
    role.includes("spouse") ||
    role.includes("mother") ||
    role.includes("mom") ||
    role.includes("wife") ||
    name.includes("sarah") ||
    name.includes("priya") ||
    name.includes("anita")
  ) {
    return { profile: "adult_female", ageLabel: "33 yrs", genderLabel: "Adult Female" };
  }

  if (index % 4 === 1) return { profile: "adult_female", ageLabel: "33 yrs", genderLabel: "Adult Female" };
  if (index % 4 === 2) return { profile: "child_girl", ageLabel: "8 yrs", genderLabel: "Girl" };
  if (index % 4 === 3) return { profile: "senior_female", ageLabel: "66 yrs", genderLabel: "Senior Female" };

  return { profile: "adult_male", ageLabel: "35 yrs", genderLabel: "Adult Male" };
}

const PROFILE_CONFIG: Record<
  CharacterProfile,
  {
    shirt: number;
    pants: number;
    hair: number;
    skin: number;
    shoes: number;
    scale: number;
    headScale: number;
    shoulderWidth: number;
    beard?: boolean;
    longHair?: boolean;
    pigtails?: boolean;
    spikyHair?: boolean;
    bunHair?: boolean;
    glasses?: boolean;
    cardigan?: number;
    skirt?: boolean;
    lashAccent?: boolean;
  }
> = {
  adult_male: {
    shirt: 0x7cb0db,
    pants: 0x5c4a3f,
    hair: 0x3b2a22,
    skin: 0xf4c5a6,
    shoes: 0x3d2e26,
    scale: 1.07,
    headScale: 0.96,
    shoulderWidth: 1.12,
    beard: true,
  },
  adult_female: {
    shirt: 0xe68868,
    pants: 0x627c9e,
    hair: 0x3a241c,
    skin: 0xf7ceb4,
    shoes: 0x4b3f46,
    scale: 0.97,
    headScale: 0.98,
    shoulderWidth: 0.92,
    longHair: true,
    lashAccent: true,
  },
  child_girl: {
    shirt: 0xf2cd5c,
    pants: 0x45698c,
    hair: 0x36231a,
    skin: 0xf8d3b8,
    shoes: 0xd9845b,
    scale: 0.72,
    headScale: 1.12,
    shoulderWidth: 0.9,
    pigtails: true,
    skirt: true,
    lashAccent: true,
  },
  child_boy: {
    shirt: 0x5cb892,
    pants: 0x475569,
    hair: 0x2f2018,
    skin: 0xf5caa8,
    shoes: 0x334155,
    scale: 0.74,
    headScale: 1.1,
    shoulderWidth: 0.95,
    spikyHair: true,
  },
  senior_female: {
    shirt: 0xf5efe8,
    cardigan: 0xd9805b,
    pants: 0x5b4e48,
    hair: 0xd9e0e8,
    skin: 0xf3c6aa,
    shoes: 0x453b37,
    scale: 0.95,
    headScale: 0.99,
    shoulderWidth: 0.94,
    bunHair: true,
    glasses: true,
    lashAccent: true,
  },
  senior_male: {
    shirt: 0xe2e8f0,
    cardigan: 0x64748b,
    pants: 0x475569,
    hair: 0xd4dce6,
    skin: 0xf0c1a3,
    shoes: 0x334155,
    scale: 1.02,
    headScale: 0.97,
    shoulderWidth: 1.05,
    glasses: true,
  },
};

function buildStylizedCharacter(
  profile: CharacterProfile,
  locationActive: boolean
): {
  group: THREE.Group;
  headGroup: THREE.Group;
  eyesGroup: THREE.Group;
  rightArmPivot: THREE.Group;
} {
  const cfg = PROFILE_CONFIG[profile];
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: cfg.skin, roughness: 0.48, metalness: 0.02 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: cfg.shirt, roughness: 0.58, metalness: 0.03 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: cfg.pants, roughness: 0.68, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: cfg.hair, roughness: 0.48, metalness: 0.04 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: cfg.shoes, roughness: 0.55 });

  // Soft contact shadow + status ring directly on the real 3D Satellite Map surface (no plane!)
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.24, 28),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.004;
  group.add(shadowDisc);

  const locRing = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.3, 32),
    new THREE.MeshBasicMaterial({
      color: locationActive ? 0x10b981 : 0x94a3b8,
      transparent: true,
      opacity: locationActive ? 0.9 : 0.5,
    })
  );
  locRing.rotation.x = -Math.PI / 2;
  locRing.position.y = 0.008;
  group.add(locRing);

  // Legs & Shoes
  [-0.08, 0.08].forEach((xOffset) => {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.29, 8, 16), pantsMat);
    leg.position.set(xOffset, 0.23, 0);
    leg.castShadow = true;
    group.add(leg);

    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.066, 16, 12), shoeMat);
    shoe.scale.set(0.95, 0.58, 1.35);
    shoe.position.set(xOffset, 0.04, 0.025);
    group.add(shoe);
  });

  if (cfg.skirt) {
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.21, 0.2, 20), pantsMat);
    skirt.position.set(0, 0.38, 0);
    group.add(skirt);
  }

  // Torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.25, 10, 20), shirtMat);
  torso.scale.set(cfg.shoulderWidth, 1, 0.84);
  torso.position.set(0, 0.6, 0);
  torso.castShadow = true;
  group.add(torso);

  if (cfg.cardigan) {
    const cardMat = new THREE.MeshStandardMaterial({ color: cfg.cardigan, roughness: 0.65 });
    [-0.088, 0.088].forEach((side) => {
      const panel = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.26, 8, 16), cardMat);
      panel.position.set(side, 0.59, 0.012);
      panel.scale.set(1, 1, 0.92);
      group.add(panel);
    });
  }

  // Arms
  const armMat = cfg.cardigan
    ? new THREE.MeshStandardMaterial({ color: cfg.cardigan, roughness: 0.65 })
    : shirtMat;

  const armX = 0.2 * cfg.shoulderWidth;
  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.23, 8, 14), armMat);
  leftArm.position.set(-armX, 0.57, 0);
  leftArm.rotation.z = 0.14;
  group.add(leftArm);

  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 14, 14), skinMat);
  leftHand.position.set(-(armX + 0.025), 0.41, 0.015);
  group.add(leftHand);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(armX - 0.01, 0.69, 0);
  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.23, 8, 14), armMat);
  rightArm.position.set(0.015, -0.12, 0);
  rightArm.rotation.z = -0.14;
  rightArmPivot.add(rightArm);

  const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 14, 14), skinMat);
  rightHand.position.set(0.036, -0.28, 0.015);
  rightArmPivot.add(rightHand);
  group.add(rightArmPivot);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.064, 0.09, 14), skinMat);
  neck.position.set(0, 0.81, 0);
  group.add(neck);

  // Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.0, 0);
  headGroup.scale.setScalar(cfg.headScale);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.215, 32, 32), skinMat);
  head.scale.set(1, 1.03, 0.98);
  head.castShadow = true;
  headGroup.add(head);

  // Ears
  [-0.21, 0.21].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 12), skinMat);
    ear.position.set(ex, -0.005, -0.01);
    ear.scale.set(0.65, 1, 0.7);
    headGroup.add(ear);
  });

  // Nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 14), skinMat);
  nose.position.set(0, -0.016, 0.222);
  headGroup.add(nose);

  // Cheeks
  const cheekMat = new THREE.MeshBasicMaterial({ color: 0xf28b7d, transparent: true, opacity: 0.36 });
  [-0.105, 0.105].forEach((cx) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 12), cheekMat);
    cheek.scale.set(1, 0.6, 0.35);
    cheek.position.set(cx, -0.038, 0.184);
    headGroup.add(cheek);
  });

  // Bright Expressive Eyes
  const eyesGroup = new THREE.Group();
  const scleraMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x161d29, roughness: 0.12 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  [-0.072, 0.072].forEach((ex, i) => {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 16), scleraMat);
    sclera.scale.set(1, 1.12, 0.35);
    sclera.position.set(ex, 0.028, 0.206);
    eyesGroup.add(sclera);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.023, 14, 14), pupilMat);
    pupil.scale.set(1, 1.1, 0.45);
    pupil.position.set(ex, 0.028, 0.216);
    eyesGroup.add(pupil);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), glintMat);
    glint.position.set(ex + 0.009, 0.038, 0.226);
    eyesGroup.add(glint);

    const brow = new THREE.Mesh(
      new THREE.CapsuleGeometry(cfg.lashAccent ? 0.007 : 0.011, 0.042, 4, 8),
      hairMat
    );
    brow.rotation.z = Math.PI / 2 + (cfg.lashAccent ? (i === 0 ? 0.1 : -0.1) : 0);
    brow.position.set(ex, 0.084, 0.205);
    eyesGroup.add(brow);
  });
  headGroup.add(eyesGroup);

  // Smile
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.042, 0.0085, 10, 22, Math.PI * 0.72),
    new THREE.MeshBasicMaterial({ color: 0xa1463e })
  );
  smile.position.set(0, -0.046, 0.208);
  smile.rotation.z = Math.PI * 1.14;
  headGroup.add(smile);

  // Hair & Age/Gender Signifiers
  if (cfg.beard) {
    const topHair = new THREE.Mesh(
      new THREE.SphereGeometry(0.224, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.48),
      hairMat
    );
    topHair.rotation.x = -0.34;
    topHair.position.set(0, 0.03, -0.032);
    headGroup.add(topHair);

    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.205, 22, 22), hairMat);
    backHair.position.set(0, 0.01, -0.065);
    headGroup.add(backHair);

    const chinBeard = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.08, 8, 16), hairMat);
    chinBeard.rotation.z = Math.PI / 2;
    chinBeard.scale.set(0.66, 1.0, 0.72);
    chinBeard.position.set(0, -0.145, 0.095);
    headGroup.add(chinBeard);
  } else if (cfg.longHair) {
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.226, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.5),
      hairMat
    );
    crown.rotation.x = -0.3;
    crown.position.set(0, 0.028, -0.03);
    headGroup.add(crown);

    [-0.185, 0.185].forEach((sx) => {
      const strand = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.3, 8, 16), hairMat);
      strand.position.set(sx, -0.1, -0.035);
      headGroup.add(strand);
    });

    const backDrape = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.24, 10, 18), hairMat);
    backDrape.position.set(0, -0.08, -0.095);
    headGroup.add(backDrape);
  } else if (cfg.pigtails) {
    const bobCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.228, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.52),
      hairMat
    );
    bobCap.rotation.x = -0.25;
    bobCap.position.set(0, 0.032, -0.028);
    headGroup.add(bobCap);

    const bangs = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.16, 8, 14), hairMat);
    bangs.rotation.z = Math.PI / 2;
    bangs.position.set(0, 0.155, 0.12);
    headGroup.add(bangs);

    [-0.22, 0.22].forEach((px, pi) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.078, 14, 14), hairMat);
      puff.position.set(px, 0.06, -0.04);
      headGroup.add(puff);
      const tie = new THREE.Mesh(
        new THREE.TorusGeometry(0.04, 0.012, 8, 16),
        new THREE.MeshBasicMaterial({ color: 0xf0568c })
      );
      tie.position.set(px * 0.88, 0.08, -0.03);
      tie.rotation.y = pi === 0 ? 0.6 : -0.6;
      headGroup.add(tie);
    });
  } else if (cfg.spikyHair) {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.224, 24, 20, 0, Math.PI * 2, 0, Math.PI * 0.5),
      hairMat
    );
    cap.rotation.x = -0.28;
    cap.position.set(0, 0.03, -0.028);
    headGroup.add(cap);

    [-0.08, 0, 0.08].forEach((sx, si) => {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.11, 10), hairMat);
      tuft.position.set(sx, 0.23, 0.04 - Math.abs(si - 1) * 0.03);
      tuft.rotation.x = 0.28;
      headGroup.add(tuft);
    });
  } else {
    const silverCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.224, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.5),
      hairMat
    );
    silverCap.rotation.x = -0.3;
    silverCap.position.set(0, 0.03, -0.03);
    headGroup.add(silverCap);

    const backSilver = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 20), hairMat);
    backSilver.position.set(0, 0.01, -0.065);
    headGroup.add(backSilver);

    if (cfg.bunHair) {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.092, 18, 18), hairMat);
      bun.position.set(0, 0.23, -0.07);
      headGroup.add(bun);
    }

    if (cfg.glasses) {
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x6b5b52, metalness: 0.65, roughness: 0.25 });
      [-0.072, 0.072].forEach((gx) => {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.006, 8, 24), frameMat);
        rim.position.set(gx, 0.028, 0.226);
        headGroup.add(rim);
      });
      const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.048, 8), frameMat);
      bridge.rotation.z = Math.PI / 2;
      bridge.position.set(0, 0.032, 0.226);
      headGroup.add(bridge);
    }
  }

  group.add(headGroup);
  group.scale.setScalar(cfg.scale);

  return { group, headGroup, eyesGroup, rightArmPivot };
}

const COMPANION_SLOTS: FamilyMember[] = [
  { membership_id: -1, user_id: -1, name: "Alex", email: "", avatar_url: null, role: "parent", status: "active", joined_at: "" },
  { membership_id: -2, user_id: -2, name: "Sarah", email: "", avatar_url: null, role: "spouse", status: "active", joined_at: "" },
  { membership_id: -3, user_id: -3, name: "Maya", email: "", avatar_url: null, role: "child", status: "active", joined_at: "" },
  { membership_id: -4, user_id: -4, name: "Grandma", email: "", avatar_url: null, role: "senior", status: "active", joined_at: "" },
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
  const homeMarkerRef = useRef<maplibregl.Marker | null>(null);
  const gpsMarkerRef = useRef<maplibregl.Marker | null>(null);
  const threeMountRef = useRef<HTMLDivElement>(null);
  const centeredFirstGpsRef = useRef(false);

  const [selectedMember, setSelectedMember] = useState<FamilyMember | null>(null);
  const [hoveredMember, setHoveredMember] = useState<FamilyMember | null>(null);
  const [is3DMode, setIs3DMode] = useState(true);
  const [liveGps, setLiveGps] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string>("Acquiring live GPS...");

  const baseLat = family.home_latitude || INDIA_DEFAULT_LAT;
  const baseLng = family.home_longitude || INDIA_DEFAULT_LNG;

  // Deduplicated 4-character family group
  const displayMembers: FamilyMember[] = useMemo(() => {
    const base = [...members];
    const usedProfiles = new Set(base.map((m, idx) => resolveProfile(m, idx).profile));
    const usedFirstNames = new Set(base.map((m) => m.name.split(" ")[0].toLowerCase()));

    for (const comp of COMPANION_SLOTS) {
      if (base.length >= 4) break;
      const compProfile = resolveProfile(comp, base.length).profile;
      const compFirst = comp.name.split(" ")[0].toLowerCase();
      if (!usedProfiles.has(compProfile) && !usedFirstNames.has(compFirst)) {
        base.push(comp);
        usedProfiles.add(compProfile);
        usedFirstNames.add(compFirst);
      }
    }
    return base.slice(0, 6);
  }, [members]);

  const getMemberLocationInfo = (m: FamilyMember, idx: number) => {
    const snap = memberLocations.find((loc) => loc.user_id === m.user_id);
    if (snap) {
      return {
        isLocationOn: true,
        statusLabel: "Live GPS Active",
        lastSeenLabel: `${snap.latitude.toFixed(4)}, ${snap.longitude.toFixed(4)} • ${new Date(snap.recorded_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`,
      };
    }
    if (idx === 0 && (myLocationEnabled || liveGps)) {
      return {
        isLocationOn: Boolean(myLocationEnabled),
        statusLabel: myLocationEnabled ? "Live GPS Active" : "Location Off",
        lastSeenLabel: liveGps
          ? myLocationEnabled
            ? `${liveGps.lat.toFixed(4)}, ${liveGps.lng.toFixed(4)} (±${liveGps.accuracy}m)`
            : `Last seen near ${liveGps.lat.toFixed(3)}, ${liveGps.lng.toFixed(3)} (Off)`
          : "Last seen: At Residence",
      };
    }
    return {
      isLocationOn: false,
      statusLabel: "Location Off",
      lastSeenLabel: family.home_address
        ? `Last seen: ${family.home_address}`
        : "Last seen: At Residence (Location turned off)",
    };
  };

  // Real-time Apple-Maps-style 3D Satellite Hybrid Map (MapLibre GL JS)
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
          "hybrid-labels": {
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
          { id: "labels", type: "raster", source: "hybrid-labels" },
        ],
      },
      center: [baseLng, baseLat],
      zoom: 15.8,
      pitch: 62,
      bearing: -15,
      attributionControl: false,
    });

    // Home icon marker directly on the 3D Satellite Map
    const homeEl = document.createElement("div");
    homeEl.innerHTML = `
      <div style="position:relative;width:40px;height:40px;display:flex;align-items:center;justify-content:center;">
        <div style="position:absolute;inset:0;border-radius:50%;background:rgba(59,130,246,0.35);animation:gpsPulseRing 2.2s ease-out infinite;"></div>
        <div style="position:relative;background:linear-gradient(135deg,#3B82F6,#8B5CF6);color:#fff;width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 14px rgba(0,0,0,0.45);border:2px solid #fff;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
        </div>
      </div>
    `;
    homeMarkerRef.current = new maplibregl.Marker({ element: homeEl })
      .setLngLat([baseLng, baseLat])
      .addTo(map);

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      homeMarkerRef.current = null;
      gpsMarkerRef.current = null;
    };
  }, []);

  // Real-time High-Accuracy GPS Tracking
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
          if (!gpsMarkerRef.current) {
            const gpsEl = document.createElement("div");
            gpsEl.innerHTML = `
              <div style="position:relative;width:24px;height:24px;display:flex;align-items:center;justify-content:center;">
                <div style="position:absolute;inset:0;border-radius:50%;background:rgba(14,165,233,0.45);animation:gpsPulseRing 1.6s ease-out infinite;"></div>
                <div style="position:relative;width:12px;height:12px;border-radius:50%;background:#0EA5E9;border:2.5px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.4);"></div>
              </div>
            `;
            gpsMarkerRef.current = new maplibregl.Marker({ element: gpsEl })
              .setLngLat([coords.lng, coords.lat])
              .addTo(mapRef.current);
          } else {
            gpsMarkerRef.current.setLngLat([coords.lng, coords.lat]);
          }

          if (!centeredFirstGpsRef.current) {
            centeredFirstGpsRef.current = true;
            mapRef.current.flyTo({
              center: [coords.lng, coords.lat],
              zoom: 16.2,
              pitch: is3DMode ? 62 : 0,
              bearing: is3DMode ? -15 : 0,
              duration: 1200,
            });
            if (!family.home_latitude && homeMarkerRef.current) {
              homeMarkerRef.current.setLngLat([coords.lng, coords.lat]);
            }
          }
        }
      },
      () => {
        setGpsStatus("GPS off / blocked");
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [family.home_latitude]);

  // Toggle 3D Apple Maps Pitch vs 2D Top Satellite
  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.easeTo({
      pitch: is3DMode ? 62 : 0,
      bearing: is3DMode ? -15 : 0,
      duration: 650,
    });
  }, [is3DMode]);

  // Transparent Three.js 3D Family Characters standing directly on the 3D Satellite Hybrid Map (NO plane!)
  const hoveredIdRef = useRef<number | null>(null);
  const selectedIdRef = useRef<number | null>(null);
  const mouseRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    hoveredIdRef.current = hoveredMember?.user_id ?? null;
  }, [hoveredMember]);

  useEffect(() => {
    selectedIdRef.current = selectedMember?.user_id ?? null;
  }, [selectedMember]);

  useEffect(() => {
    const container = threeMountRef.current;
    if (!container) return;

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 280;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    camera.position.set(0, 1.38, 4.65);
    camera.lookAt(0, 0.72, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xfff8f2, 1.55));
    scene.add(new THREE.HemisphereLight(0xffffff, 0x94a3b8, 0.85));

    const keyLight = new THREE.DirectionalLight(0xfffaf4, 1.35);
    keyLight.position.set(2.5, 5.2, 4.8);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.6);
    fillLight.position.set(-3.0, 2.2, 3.2);
    scene.add(fillLight);

    const avatarGroups: { [userId: number]: THREE.Group } = {};
    const count = displayMembers.length;
    const spacing = Math.min(0.84, 3.0 / Math.max(count, 1));
    const startX = -((count - 1) * spacing) / 2;

    displayMembers.forEach((m, idx) => {
      const { profile } = resolveProfile(m, idx);
      const locInfo = getMemberLocationInfo(m, idx);
      const { group, headGroup, eyesGroup, rightArmPivot } = buildStylizedCharacter(
        profile,
        locInfo.isLocationOn
      );

      const posX = startX + idx * spacing;
      const posZ = -Math.abs(posX) * 0.12;
      group.position.set(posX, 0, posZ);

      (group as any).userData = {
        member: m,
        headGroup,
        eyesGroup,
        rightArmPivot,
        initialY: 0,
        phase: idx * 1.15,
      };

      scene.add(group);
      avatarGroups[m.user_id] = group;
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

      Object.values(avatarGroups).forEach((group) => {
        const uData = group.userData;
        if (!uData) return;

        const floatY = Math.sin(time * 1.7 + uData.phase) * 0.014;
        const isHovered = hoveredIdRef.current === uData.member.user_id;
        const isSelected = selectedIdRef.current === uData.member.user_id;

        const targetLift = isSelected ? 0.12 : isHovered ? 0.07 : 0;
        group.position.y += (uData.initialY + floatY + targetLift - group.position.y) * 0.12;

        const idleYaw = Math.sin(time * 0.8 + uData.phase) * 0.06;
        const targetRotY = mouseRef.current.x * 0.22 - group.position.x * 0.08 + idleYaw;
        group.rotation.y += (targetRotY - group.rotation.y) * 0.08;

        if (uData.headGroup) {
          uData.headGroup.rotation.x += (-mouseRef.current.y * 0.08 - uData.headGroup.rotation.x) * 0.1;
          uData.headGroup.rotation.y += (targetRotY * 0.35 - uData.headGroup.rotation.y) * 0.1;
          uData.headGroup.rotation.z = Math.sin(time * 1.2 + uData.phase) * 0.03;
        }

        if (uData.eyesGroup) {
          const blinkCycle = (time + uData.phase * 0.7) % 3.6;
          const blinkScaleY = blinkCycle > 3.45 ? 0.12 : 1;
          uData.eyesGroup.scale.y += (blinkScaleY - uData.eyesGroup.scale.y) * 0.35;
        }

        if (uData.rightArmPivot) {
          const targetArmZ =
            isHovered || isSelected ? 0.54 + Math.sin(time * 8) * 0.22 : Math.sin(time * 1.4 + uData.phase) * 0.05;
          uData.rightArmPivot.rotation.z += (targetArmZ - uData.rightArmPivot.rotation.z) * 0.15;
        }
      });

      renderer.render(scene, camera);
    };

    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 280;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("mousemove", handleWindowMouseMove);
      renderer.dispose();
      if (renderer.domElement.parentElement) {
        renderer.domElement.parentElement.removeChild(renderer.domElement);
      }
    };
  }, [displayMembers, memberLocations, myLocationEnabled]);

  const handleRecenterLiveGps = () => {
    if (liveGps && mapRef.current) {
      mapRef.current.flyTo({
        center: [liveGps.lng, liveGps.lat],
        zoom: 16.5,
        pitch: is3DMode ? 62 : 0,
        bearing: is3DMode ? -15 : 0,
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
            zoom: 16.5,
            pitch: is3DMode ? 62 : 0,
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
        height: 350,
      }}
    >
      {/* Layer 1: REAL Interactive Apple-Maps-Style 3D Satellite Hybrid Map */}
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

      {/* Subtle atmospheric top/bottom glass vignette so map + 3D characters read crisply */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(180deg, rgba(15,23,42,0.22) 0%, rgba(15,23,42,0.02) 40%, rgba(15,23,42,0.30) 100%)",
          pointerEvents: "none",
          zIndex: 2,
        }}
      />

      {/* Layer 2: Transparent 3D Family Characters standing directly over the 3D Satellite Map */}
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

      {/* Layer 3: Floating Top Controls over 3D Satellite Map */}
      <div
        style={{
          position: "relative",
          zIndex: 10,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          flexWrap: "wrap",
          gap: 10,
          padding: "14px 18px",
          pointerEvents: "none",
        }}
      >
        <div
          style={{
            pointerEvents: "auto",
            padding: "7px 14px",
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
          <span style={{ fontFamily: "var(--font-display)", fontSize: "0.92rem", fontWeight: 800, color: "var(--text)" }}>
            {family.name}
          </span>
          <span style={{ opacity: 0.35 }}>•</span>
          <span style={{ fontSize: "0.74rem", fontWeight: 700, color: liveGps ? "var(--chip-task)" : "var(--text-muted)" }}>
            {gpsStatus}
          </span>
          <span style={{ opacity: 0.35 }}>•</span>
          <span style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>
            {activeCount} synced
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, pointerEvents: "auto" }}>
          <button
            type="button"
            className="action-glass-pill"
            style={{ fontSize: "0.75rem", padding: "6px 12px" }}
            onClick={() => setIs3DMode((v) => !v)}
            title="Switch between 3D Satellite Perspective and 2D Top Map"
          >
            <Rotate3d size={13} color="var(--accent)" />
            <span>{is3DMode ? "3D Satellite" : "2D Top"}</span>
          </button>

          <button
            type="button"
            className="action-glass-pill"
            style={{ fontSize: "0.75rem", padding: "6px 12px" }}
            onClick={handleRecenterLiveGps}
            title="Center 3D map on my real-time GPS"
          >
            <Compass size={13} color="var(--chip-task)" />
            <span>Live GPS</span>
          </button>

          <button
            type="button"
            className="action-glass-pill"
            style={{ fontSize: "0.75rem", padding: "6px 12px" }}
            onClick={() => onNavigate("Map")}
          >
            <MapPin size={13} color="var(--chip-map)" className="svg-anim-pin" />
            <span>India Map</span>
          </button>
        </div>
      </div>

      {/* Floating Member Location Pills directly over bottom of 3D Satellite Map (NO solid bar!) */}
      <div
        style={{
          position: "absolute",
          bottom: 14,
          left: 16,
          right: 16,
          display: "flex",
          justifyContent: "center",
          flexWrap: "wrap",
          gap: 8,
          zIndex: 10,
          pointerEvents: "none",
        }}
      >
        {displayMembers.map((m, idx) => {
          const loc = getMemberLocationInfo(m, idx);
          const prof = resolveProfile(m, idx);
          return (
            <button
              key={m.user_id}
              type="button"
              onMouseEnter={() => setHoveredMember(m)}
              onMouseLeave={() => setHoveredMember(null)}
              onClick={() => setSelectedMember(m)}
              style={{
                pointerEvents: "auto",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "5px 12px",
                borderRadius: "var(--radius-pill)",
                background: "var(--surface-elevated)",
                backdropFilter: "var(--glass-blur-sm)",
                WebkitBackdropFilter: "var(--glass-blur-sm)",
                border: "1px solid var(--border-strong)",
                boxShadow: "var(--shadow-sm)",
                cursor: "pointer",
                fontSize: "0.74rem",
                fontWeight: 700,
                color: "var(--text)",
              }}
              title={`${m.name} (${prof.genderLabel}, ${prof.ageLabel}) • ${loc.lastSeenLabel}`}
            >
              {loc.isLocationOn ? (
                <MapPin size={12} color="var(--chip-task)" />
              ) : (
                <MapPinOff size={12} color="var(--text-muted)" />
              )}
              <span>{m.name.split(" ")[0]}</span>
              <span style={{ fontSize: "0.66rem", color: loc.isLocationOn ? "var(--chip-task)" : "var(--text-muted)" }}>
                {loc.isLocationOn ? "Live" : "Location Off"}
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected Member Detail Drawer with Location Off & Last Seen */}
      {selectedMember && (() => {
        const idx = displayMembers.findIndex((x) => x.user_id === selectedMember.user_id);
        const prof = resolveProfile(selectedMember, Math.max(idx, 0));
        const locInfo = getMemberLocationInfo(selectedMember, Math.max(idx, 0));

        return (
          <div
            style={{
              position: "absolute",
              inset: "auto 16px 16px 16px",
              maxWidth: 420,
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
                    width: 34,
                    height: 34,
                    borderRadius: "50%",
                    background: "var(--accent-gradient)",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 800,
                    fontSize: "0.9rem",
                  }}
                >
                  {selectedMember.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: "0.9rem", color: "var(--text)" }}>
                    {selectedMember.name}
                  </div>
                  <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
                    {prof.genderLabel} • {prof.ageLabel} • {(selectedMember.role || "member").replace(/_/g, " ")}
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

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.72rem", color: "var(--text-muted)" }}>
                <Battery size={12} color="#10B981" />
                <span>92%</span>
                <CheckCircle2 size={12} color="var(--accent)" />
                <span>Synced</span>
              </div>

              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ fontSize: "0.72rem", padding: "5px 10px" }}
                  onClick={() => onNavigate("Map")}
                >
                  Open Map
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ fontSize: "0.72rem", padding: "5px 10px" }}
                  onClick={() => onNavigate("Family")}
                >
                  <Shield size={11} /> {selectedMember.user_id < 0 ? "Invite" : "Profile"} <ChevronRight size={12} />
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
