import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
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
    partedSilver?: boolean;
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
    partedSilver: true,
    glasses: true,
  },
};

function createMapSurfaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  // Soft neighborhood map base
  ctx.fillStyle = "#E8EEF5";
  ctx.fillRect(0, 0, 512, 512);

  // Subtle green park patches
  ctx.fillStyle = "#CDE6D5";
  ctx.beginPath();
  ctx.ellipse(135, 165, 78, 52, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(375, 345, 70, 48, -0.3, 0, Math.PI * 2);
  ctx.fill();

  // Gentle river curve
  ctx.strokeStyle = "#B3D9F2";
  ctx.lineWidth = 22;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(20, 410);
  ctx.bezierCurveTo(150, 355, 290, 445, 495, 360);
  ctx.stroke();

  // City blocks
  ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
  const blocks = [
    [90, 220, 62, 46],
    [180, 100, 58, 54],
    [320, 140, 68, 50],
    [290, 250, 64, 58],
    [130, 310, 58, 42],
  ];
  blocks.forEach(([x, y, w, h]) => {
    ctx.fillRect(x, y, w, h);
  });

  // Arterial & secondary roads
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(0, 256);
  ctx.lineTo(512, 256);
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 512);
  ctx.stroke();

  ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
  ctx.lineWidth = 3;
  [128, 384].forEach((pos) => {
    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(512, pos);
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, 512);
    ctx.stroke();
  });

  // Concentric radar rings around center Home
  ctx.strokeStyle = "rgba(59, 130, 246, 0.28)";
  ctx.lineWidth = 2;
  [80, 145, 210].forEach((r) => {
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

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

  // Ground Location Ring directly under character on the 3D Map
  const locRingMat = new THREE.MeshBasicMaterial({
    color: locationActive ? 0x10b981 : 0x94a3b8,
    transparent: true,
    opacity: locationActive ? 0.85 : 0.45,
  });
  const locRing = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.3, 28), locRingMat);
  locRing.rotation.x = -Math.PI / 2;
  locRing.position.y = 0.008;
  group.add(locRing);

  // Legs & Shoes
  [-0.08, 0.08].forEach((xOffset) => {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.29, 8, 16), pantsMat);
    leg.position.set(xOffset, 0.23, 0);
    leg.castShadow = true;
    leg.receiveShadow = true;
    group.add(leg);

    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.066, 16, 12), shoeMat);
    shoe.scale.set(0.95, 0.58, 1.35);
    shoe.position.set(xOffset, 0.04, 0.025);
    shoe.castShadow = true;
    group.add(shoe);
  });

  if (cfg.skirt) {
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.21, 0.2, 20), pantsMat);
    skirt.position.set(0, 0.38, 0);
    skirt.castShadow = true;
    group.add(skirt);
  }

  // Torso proportioned by gender/age
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.25, 10, 20), shirtMat);
  torso.scale.set(cfg.shoulderWidth, 1, 0.84);
  torso.position.set(0, 0.6, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  group.add(torso);

  if (cfg.cardigan) {
    const cardMat = new THREE.MeshStandardMaterial({ color: cfg.cardigan, roughness: 0.65 });
    [-0.088, 0.088].forEach((side) => {
      const panel = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.26, 8, 16), cardMat);
      panel.position.set(side, 0.59, 0.012);
      panel.scale.set(1, 1, 0.92);
      panel.castShadow = true;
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
  leftArm.castShadow = true;
  group.add(leftArm);

  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 14, 14), skinMat);
  leftHand.position.set(-(armX + 0.025), 0.41, 0.015);
  group.add(leftHand);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(armX - 0.01, 0.69, 0);
  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.23, 8, 14), armMat);
  rightArm.position.set(0.015, -0.12, 0);
  rightArm.rotation.z = -0.14;
  rightArm.castShadow = true;
  rightArmPivot.add(rightArm);

  const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 14, 14), skinMat);
  rightHand.position.set(0.036, -0.28, 0.015);
  rightArmPivot.add(rightHand);
  group.add(rightArmPivot);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.064, 0.09, 14), skinMat);
  neck.position.set(0, 0.81, 0);
  group.add(neck);

  // Head Group (age-adjusted headScale)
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

  // Rosy Cheeks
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

    // Eyebrows (thinner arched for female, stronger for male)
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
    // Senior Female or Senior Male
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

const DEFAULT_FAMILY_ENSEMBLE: FamilyMember[] = [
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
  const mountRef = useRef<HTMLDivElement>(null);
  const [selectedMember, setSelectedMember] = useState<FamilyMember | null>(null);
  const [hoveredMember, setHoveredMember] = useState<FamilyMember | null>(null);
  const [isTopView, setIsTopView] = useState(false);

  const currentHour = new Date().getHours();
  const timePeriod =
    currentHour >= 5 && currentHour < 12
      ? "morning"
      : currentHour >= 12 && currentHour < 17
      ? "afternoon"
      : currentHour >= 17 && currentHour < 21
      ? "evening"
      : "night";

  const displayMembers: FamilyMember[] = useMemo(() => {
    if (members.length >= 4) return members;
    const base = [...members];
    for (const comp of DEFAULT_FAMILY_ENSEMBLE) {
      if (base.length >= 4) break;
      const compProfile = resolveProfile(comp, base.length).profile;
      const alreadyHas = base.some((m, i) => resolveProfile(m, i).profile === compProfile);
      if (!alreadyHas) {
        base.push(comp);
      }
    }
    while (base.length < 4) {
      base.push(DEFAULT_FAMILY_ENSEMBLE[base.length]);
    }
    return base;
  }, [members]);

  // Resolve real location status + last seen info per member
  const getMemberLocationInfo = (m: FamilyMember, idx: number) => {
    const snap = memberLocations.find((loc) => loc.user_id === m.user_id);
    if (snap) {
      return {
        isLocationOn: true,
        statusLabel: "Live GPS Active",
        lastSeenLabel: `${snap.latitude.toFixed(3)}, ${snap.longitude.toFixed(3)} • ${new Date(snap.recorded_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`,
      };
    }
    if (idx === 0 && myLocationEnabled) {
      return {
        isLocationOn: true,
        statusLabel: "Live GPS Active",
        lastSeenLabel: "At Residence • Live",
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

  const hoveredIdRef = useRef<number | null>(null);
  const selectedIdRef = useRef<number | null>(null);
  const orbitRef = useRef({ dragging: false, startX: 0, startY: 0, yaw: 0, pitch: 0 });
  const topViewRef = useRef(isTopView);

  useEffect(() => {
    hoveredIdRef.current = hoveredMember?.user_id ?? null;
  }, [hoveredMember]);

  useEffect(() => {
    selectedIdRef.current = selectedMember?.user_id ?? null;
  }, [selectedMember]);

  useEffect(() => {
    topViewRef.current = isTopView;
  }, [isTopView]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 440;
    const height = container.clientHeight || 300;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 1.85, 4.95);
    camera.lookAt(0, 0.52, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Lighting
    scene.add(new THREE.AmbientLight(0xfff7f0, 1.45));
    scene.add(new THREE.HemisphereLight(0xf6f8fc, 0xe8d9cf, 0.8));

    const keyLight = new THREE.DirectionalLight(0xfffaf4, 1.45);
    keyLight.position.set(2.5, 5.5, 4.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.bias = -0.001;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.6);
    fillLight.position.set(-3.0, 2.2, 3.0);
    scene.add(fillLight);

    // Diorama World Group (rotatable in 3D!)
    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    // 3D Map Diorama Base with real street/park/river/grid CanvasTexture
    const mapTex = createMapSurfaceTexture();
    const mapDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(2.25, 2.34, 0.14, 64),
      [
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 }),
        new THREE.MeshStandardMaterial({ map: mapTex, roughness: 0.55 }),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.6 }),
      ]
    );
    mapDisc.position.y = -0.07;
    mapDisc.receiveShadow = true;
    worldGroup.add(mapDisc);

    // 3D Center Home House Landmark on the Map
    const homeBuilding = new THREE.Group();
    homeBuilding.position.set(0, 0, -0.82);
    const houseBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.3, 0.36),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })
    );
    houseBody.position.y = 0.15;
    houseBody.castShadow = true;
    homeBuilding.add(houseBody);

    const houseRoof = new THREE.Mesh(
      new THREE.ConeGeometry(0.36, 0.24, 4),
      new THREE.MeshStandardMaterial({ color: 0xe05a47, roughness: 0.5 })
    );
    houseRoof.rotation.y = Math.PI / 4;
    houseRoof.position.y = 0.42;
    houseRoof.castShadow = true;
    homeBuilding.add(houseRoof);
    worldGroup.add(homeBuilding);

    // 3D Neighborhood Buildings & Trees on Map Perimeter
    const blockMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.35,
      transparent: true,
      opacity: 0.9,
    });
    [
      [-1.35, -0.65, 0.32, 0.26],
      [1.38, -0.58, 0.28, 0.34],
      [-1.42, 0.55, 0.24, 0.22],
      [1.35, 0.62, 0.3, 0.2],
    ].forEach(([bx, bz, bw, bh]) => {
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bw * 0.85), blockMat);
      bldg.position.set(bx, bh / 2, bz);
      bldg.castShadow = true;
      bldg.receiveShadow = true;
      worldGroup.add(bldg);
    });

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5c49, roughness: 0.8 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x5fb487, roughness: 0.65 });
    [
      [-0.85, -0.95],
      [0.88, -0.9],
      [-1.08, 0.85],
      [1.06, 0.88],
    ].forEach(([tx, tz]) => {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.12, 8), trunkMat);
      trunk.position.set(tx, 0.06, tz);
      worldGroup.add(trunk);
      const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), leafMat);
      canopy.position.set(tx, 0.18, tz);
      canopy.castShadow = true;
      worldGroup.add(canopy);
    });

    // Place 3D characters at mapped coordinates on the 3D map
    const mapPositions: [number, number][] = [
      [-0.9, 0.22],
      [-0.3, 0.42],
      [0.35, 0.38],
      [0.95, 0.18],
    ];

    const avatarGroups: { [userId: number]: THREE.Group } = {};
    displayMembers.forEach((m, idx) => {
      const { profile } = resolveProfile(m, idx);
      const locInfo = getMemberLocationInfo(m, idx);
      const { group, headGroup, eyesGroup, rightArmPivot } = buildStylizedCharacter(
        profile,
        locInfo.isLocationOn
      );

      const [px, pz] = mapPositions[idx % mapPositions.length];
      group.position.set(px, 0.0, pz);

      (group as any).userData = {
        member: m,
        headGroup,
        eyesGroup,
        rightArmPivot,
        initialY: 0.0,
        phase: idx * 1.15,
      };

      worldGroup.add(group);
      avatarGroups[m.user_id] = group;
    });

    // Pointer drag for 3D map rotation + raycast hover/click
    const handlePointerDown = (e: PointerEvent) => {
      orbitRef.current.dragging = true;
      orbitRef.current.startX = e.clientX;
      orbitRef.current.startY = e.clientY;
    };

    const handlePointerUp = () => {
      orbitRef.current.dragging = false;
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (orbitRef.current.dragging) {
        const dx = e.clientX - orbitRef.current.startX;
        const dy = e.clientY - orbitRef.current.startY;
        orbitRef.current.startX = e.clientX;
        orbitRef.current.startY = e.clientY;
        orbitRef.current.yaw += dx * 0.008;
        orbitRef.current.pitch = Math.max(-0.25, Math.min(0.45, orbitRef.current.pitch + dy * 0.005));
        return;
      }

      const rect = container.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
      const allMeshChildren: THREE.Object3D[] = [];
      Object.values(avatarGroups).forEach((g) => allMeshChildren.push(...g.children));
      const intersects = raycaster.intersectObjects(allMeshChildren, true);

      if (intersects.length > 0) {
        let parent = intersects[0].object.parent;
        while (parent && !parent.userData.member && parent !== scene) {
          parent = parent.parent;
        }
        if (parent?.userData?.member) {
          setHoveredMember(parent.userData.member);
          container.style.cursor = "pointer";
          return;
        }
      }
      setHoveredMember(null);
      container.style.cursor = "grab";
    };

    const handleClick = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(new THREE.Vector2(x, y), camera);

      const allMeshChildren: THREE.Object3D[] = [];
      Object.values(avatarGroups).forEach((g) => allMeshChildren.push(...g.children));
      const intersects = raycaster.intersectObjects(allMeshChildren, true);

      if (intersects.length > 0) {
        let parent = intersects[0].object.parent;
        while (parent && !parent.userData.member && parent !== scene) {
          parent = parent.parent;
        }
        if (parent?.userData?.member) {
          setSelectedMember(parent.userData.member);
        }
      }
    };

    container.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointerup", handlePointerUp);
    container.addEventListener("pointermove", handlePointerMove);
    container.addEventListener("click", handleClick);

    let animationId: number;
    const clock = new THREE.Clock();

    const animate = () => {
      animationId = requestAnimationFrame(animate);
      const time = clock.getElapsedTime();

      // Smooth 3D map rotation & top/perspective transition
      worldGroup.rotation.y += (orbitRef.current.yaw - worldGroup.rotation.y) * 0.1;
      worldGroup.rotation.x += (orbitRef.current.pitch - worldGroup.rotation.x) * 0.1;

      const targetCamY = topViewRef.current ? 4.35 : 1.85;
      const targetCamZ = topViewRef.current ? 2.4 : 4.95;
      camera.position.y += (targetCamY - camera.position.y) * 0.08;
      camera.position.z += (targetCamZ - camera.position.z) * 0.08;
      camera.lookAt(0, 0.45, 0);

      Object.values(avatarGroups).forEach((group) => {
        const uData = group.userData;
        if (!uData) return;

        const floatY = Math.sin(time * 1.7 + uData.phase) * 0.012;
        const isHovered = hoveredIdRef.current === uData.member.user_id;
        const isSelected = selectedIdRef.current === uData.member.user_id;

        const targetLift = isSelected ? 0.1 : isHovered ? 0.06 : 0;
        group.position.y += (uData.initialY + floatY + targetLift - group.position.y) * 0.12;

        if (uData.headGroup) {
          uData.headGroup.rotation.y = Math.sin(time * 0.9 + uData.phase) * 0.12;
          uData.headGroup.rotation.z = Math.sin(time * 1.3 + uData.phase) * 0.03;
        }

        if (uData.eyesGroup) {
          const blinkCycle = (time + uData.phase * 0.7) % 3.6;
          const blinkScaleY = blinkCycle > 3.45 ? 0.12 : 1;
          uData.eyesGroup.scale.y += (blinkScaleY - uData.eyesGroup.scale.y) * 0.35;
        }

        if (uData.rightArmPivot) {
          const targetArmZ = isHovered || isSelected ? 0.52 + Math.sin(time * 8) * 0.22 : Math.sin(time * 1.4 + uData.phase) * 0.05;
          uData.rightArmPivot.rotation.z += (targetArmZ - uData.rightArmPivot.rotation.z) * 0.15;
        }
      });

      renderer.render(scene, camera);
    };

    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 440;
      const h = container.clientHeight || 300;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener("resize", handleResize);
      container.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUp);
      container.removeEventListener("pointermove", handlePointerMove);
      container.removeEventListener("click", handleClick);
      renderer.dispose();
      mapTex.dispose();
      if (renderer.domElement.parentElement) {
        renderer.domElement.parentElement.removeChild(renderer.domElement);
      }
    };
  }, [displayMembers, memberLocations, myLocationEnabled, timePeriod]);

  const activeLocationCount = displayMembers.filter((m, idx) => getMemberLocationInfo(m, idx).isLocationOn).length;

  return (
    <div
      className="glass-card living-home-container"
      style={{
        padding: 0,
        overflow: "hidden",
        position: "relative",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      {/* Top Compact Stage Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 8,
          padding: "14px 18px 4px",
          position: "relative",
          zIndex: 10,
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span
              style={{
                fontFamily: "var(--font-display)",
                fontSize: "0.98rem",
                fontWeight: 700,
                color: "var(--text)",
              }}
            >
              3D Family Map
            </span>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                padding: "2px 9px",
                borderRadius: "var(--radius-pill)",
                background: activeLocationCount > 0 ? "var(--chip-task-bg)" : "var(--surface-subtle)",
                color: activeLocationCount > 0 ? "var(--chip-task)" : "var(--text-muted)",
                fontSize: "0.68rem",
                fontWeight: 700,
              }}
            >
              {activeLocationCount > 0 ? <MapPin size={10} /> : <MapPinOff size={10} />}
              <span>{activeLocationCount > 0 ? `${activeLocationCount} Live GPS` : "GPS Off"}</span>
            </span>
          </div>
          <p style={{ fontSize: "0.72rem", color: "var(--text-muted)", marginTop: 1 }}>
            Drag to rotate 3D map • Tap character
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            type="button"
            className="action-glass-pill"
            style={{ fontSize: "0.72rem", padding: "5px 10px" }}
            onClick={() => setIsTopView((v) => !v)}
            title="Toggle 3D Map angle"
          >
            <Rotate3d size={13} color="var(--accent)" />
            <span>{isTopView ? "3D Angle" : "Top 3D"}</span>
          </button>
          <button
            type="button"
            className="action-glass-pill"
            style={{ fontSize: "0.72rem", padding: "5px 10px" }}
            onClick={() => onNavigate("Map")}
          >
            <MapPin size={13} color="var(--chip-map)" className="svg-anim-pin" />
            <span>Full Map</span>
          </button>
        </div>
      </div>

      {/* 3D WebGL Map Diorama + Floating Member Location Status Orbs */}
      <div style={{ position: "relative", width: "100%", flex: 1, minHeight: 280 }}>
        <div
          ref={mountRef}
          style={{
            width: "100%",
            height: "100%",
            minHeight: 280,
            position: "relative",
            outline: "none",
          }}
        />

        {/* Compact Floating Status Orbs (Shows Location Off / Last Seen cleanly without bottom row!) */}
        <div
          style={{
            position: "absolute",
            bottom: 12,
            left: 12,
            right: 12,
            display: "flex",
            justifyContent: "center",
            flexWrap: "wrap",
            gap: 6,
            zIndex: 8,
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
                onClick={() => setSelectedMember(m)}
                style={{
                  pointerEvents: "auto",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  padding: "4px 10px",
                  borderRadius: "var(--radius-pill)",
                  background: "var(--surface-elevated)",
                  backdropFilter: "var(--glass-blur-sm)",
                  WebkitBackdropFilter: "var(--glass-blur-sm)",
                  border: "1px solid var(--border-strong)",
                  boxShadow: "var(--shadow-sm)",
                  cursor: "pointer",
                  fontSize: "0.7rem",
                  fontWeight: 700,
                  color: "var(--text)",
                }}
                title={`${m.name} (${prof.genderLabel}, ${prof.ageLabel}) • ${loc.lastSeenLabel}`}
              >
                {loc.isLocationOn ? (
                  <MapPin size={11} color="var(--chip-task)" />
                ) : (
                  <MapPinOff size={11} color="var(--text-muted)" />
                )}
                <span>{m.name.split(" ")[0]}</span>
                {!loc.isLocationOn && (
                  <span style={{ fontSize: "0.64rem", color: "var(--text-muted)", fontWeight: 600 }}>
                    Off
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Member Liquid Glass Detail Drawer */}
      {selectedMember && (() => {
        const idx = displayMembers.findIndex((x) => x.user_id === selectedMember.user_id);
        const prof = resolveProfile(selectedMember, Math.max(idx, 0));
        const locInfo = getMemberLocationInfo(selectedMember, Math.max(idx, 0));

        return (
          <div
            style={{
              position: "absolute",
              inset: "auto 12px 12px 12px",
              background: "var(--surface-elevated)",
              backdropFilter: "var(--glass-blur)",
              WebkitBackdropFilter: "var(--glass-blur)",
              border: "1px solid var(--border-strong)",
              borderRadius: "var(--radius-md)",
              boxShadow: "var(--shadow-elevated)",
              padding: "14px 16px",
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
