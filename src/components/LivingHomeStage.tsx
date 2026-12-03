import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { Family, FamilyMember } from "../types";
import { MapPin, Battery, CheckCircle2, Shield, ChevronRight, X } from "lucide-react";

interface LivingHomeProps {
  family: Family;
  members: FamilyMember[];
  onNavigate: (view: any) => void;
  activeTasks?: any[];
  activeMeds?: any[];
}

type CharacterArchetype = "dad" | "mom" | "kid" | "senior";

function resolveArchetype(member: FamilyMember, index: number): CharacterArchetype {
  const role = (member.role || "").toLowerCase();
  const name = (member.name || "").toLowerCase();
  if (role.includes("child") || role.includes("kid") || role.includes("student")) return "kid";
  if (role.includes("senior") || role.includes("elder") || role.includes("grand") || role.includes("caregiver")) return "senior";
  if (role.includes("spouse") || role.includes("mother") || role.includes("mom") || role.includes("wife") || name.includes("sarah")) return "mom";
  if (role.includes("admin") || role.includes("parent") || role.includes("father") || role.includes("dad")) {
    return index % 4 === 1 ? "mom" : "dad";
  }
  const cycle: CharacterArchetype[] = ["dad", "mom", "kid", "senior"];
  return cycle[index % cycle.length];
}

const ARCHETYPE_STYLES: Record<
  CharacterArchetype,
  {
    shirt: number;
    pants: number;
    hair: number;
    skin: number;
    shoes: number;
    scale: number;
    beard?: boolean;
    longHair?: boolean;
    bobHair?: boolean;
    glasses?: boolean;
    cardigan?: number;
  }
> = {
  dad: {
    shirt: 0x8db9dc,
    pants: 0x765c4e,
    hair: 0x433028,
    skin: 0xf6ccb0,
    shoes: 0x4b382f,
    scale: 1.04,
    beard: true,
  },
  mom: {
    shirt: 0xe68b67,
    pants: 0x6f89aa,
    hair: 0x3b261f,
    skin: 0xf7cfb5,
    shoes: 0x4c4048,
    scale: 0.96,
    longHair: true,
  },
  kid: {
    shirt: 0xf0cc65,
    pants: 0x4c6e8e,
    hair: 0x38261e,
    skin: 0xf8d2b8,
    shoes: 0xd98a5f,
    scale: 0.78,
    bobHair: true,
  },
  senior: {
    shirt: 0xf3ece4,
    cardigan: 0xdc865e,
    pants: 0x5c4f49,
    hair: 0xd8dfe8,
    skin: 0xf5cbb0,
    shoes: 0x453b37,
    scale: 0.98,
    glasses: true,
  },
};

function buildStylizedCharacter(archetype: CharacterArchetype): {
  group: THREE.Group;
  headGroup: THREE.Group;
  eyesGroup: THREE.Group;
  rightArmPivot: THREE.Group;
} {
  const cfg = ARCHETYPE_STYLES[archetype];
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: cfg.skin, roughness: 0.5, metalness: 0.02 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: cfg.shirt, roughness: 0.6, metalness: 0.03 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: cfg.pants, roughness: 0.68, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: cfg.hair, roughness: 0.48, metalness: 0.04 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: cfg.shoes, roughness: 0.55 });

  // Legs & Shoes
  [-0.085, 0.085].forEach((xOffset) => {
    const legGeo = new THREE.CapsuleGeometry(0.056, 0.3, 8, 16);
    const leg = new THREE.Mesh(legGeo, pantsMat);
    leg.position.set(xOffset, 0.23, 0);
    leg.castShadow = true;
    leg.receiveShadow = true;
    group.add(leg);

    const shoeGeo = new THREE.SphereGeometry(0.068, 16, 12);
    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.scale.set(0.95, 0.58, 1.35);
    shoe.position.set(xOffset, 0.04, 0.025);
    shoe.castShadow = true;
    group.add(shoe);
  });

  if (archetype === "kid") {
    const skirtGeo = new THREE.CylinderGeometry(0.145, 0.21, 0.2, 20);
    const skirt = new THREE.Mesh(skirtGeo, pantsMat);
    skirt.position.set(0, 0.38, 0);
    skirt.castShadow = true;
    group.add(skirt);
  }

  // Torso
  const torsoGeo = new THREE.CapsuleGeometry(0.155, 0.26, 10, 20);
  const torso = new THREE.Mesh(torsoGeo, shirtMat);
  torso.scale.set(1.06, 1, 0.84);
  torso.position.set(0, 0.6, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  group.add(torso);

  if (cfg.cardigan) {
    const cardMat = new THREE.MeshStandardMaterial({ color: cfg.cardigan, roughness: 0.65 });
    [-0.09, 0.09].forEach((side) => {
      const panelGeo = new THREE.CapsuleGeometry(0.082, 0.27, 8, 16);
      const panel = new THREE.Mesh(panelGeo, cardMat);
      panel.position.set(side, 0.59, 0.012);
      panel.scale.set(1, 1, 0.92);
      panel.castShadow = true;
      group.add(panel);
    });
  }

  // Left Arm
  const armMat = cfg.cardigan
    ? new THREE.MeshStandardMaterial({ color: cfg.cardigan, roughness: 0.65 })
    : shirtMat;

  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.24, 8, 14), armMat);
  leftArm.position.set(-0.205, 0.57, 0);
  leftArm.rotation.z = 0.14;
  leftArm.castShadow = true;
  group.add(leftArm);

  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 14), skinMat);
  leftHand.position.set(-0.23, 0.41, 0.015);
  group.add(leftHand);

  // Right Arm with Shoulder Pivot (for friendly idle gestures / wave)
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.195, 0.69, 0);
  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.24, 8, 14), armMat);
  rightArm.position.set(0.015, -0.12, 0);
  rightArm.rotation.z = -0.14;
  rightArm.castShadow = true;
  rightArmPivot.add(rightArm);

  const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 14), skinMat);
  rightHand.position.set(0.036, -0.28, 0.015);
  rightArmPivot.add(rightHand);
  group.add(rightArmPivot);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.1, 14), skinMat);
  neck.position.set(0, 0.81, 0);
  group.add(neck);

  // Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.0, 0);

  // Clean Rounded Face Head (z front = +0.21)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.215, 32, 32), skinMat);
  head.scale.set(1, 1.03, 0.98);
  head.castShadow = true;
  headGroup.add(head);

  // Ears
  [-0.21, 0.21].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 12), skinMat);
    ear.position.set(ex, -0.005, -0.01);
    ear.scale.set(0.65, 1, 0.7);
    headGroup.add(ear);
  });

  // Cute Nose clearly in front
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.025, 14, 14), skinMat);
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

  // Bright Expressive Eyes Group (proud in front of head surface so NEVER clipped)
  const eyesGroup = new THREE.Group();
  const scleraMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x161d29, roughness: 0.12 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  [-0.072, 0.072].forEach((ex) => {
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

    // Eyebrows cleanly above eyes
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.042, 4, 8), hairMat);
    brow.rotation.z = Math.PI / 2;
    brow.position.set(ex, 0.084, 0.205);
    eyesGroup.add(brow);
  });
  headGroup.add(eyesGroup);

  // Warm Upward Smile (clearly visible on front face)
  const smileGeo = new THREE.TorusGeometry(0.042, 0.0085, 10, 22, Math.PI * 0.72);
  const smileMat = new THREE.MeshBasicMaterial({ color: 0xa1463e });
  const smile = new THREE.Mesh(smileGeo, smileMat);
  smile.position.set(0, -0.046, 0.208);
  smile.rotation.z = Math.PI * 1.14;
  headGroup.add(smile);

  // Hair & Facial Details (Strictly behind/above front face!)
  if (cfg.beard) {
    // Top sculpted hair shifted back so forehead/eyes are 100% open
    const topHair = new THREE.Mesh(
      new THREE.SphereGeometry(0.224, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.48),
      hairMat
    );
    topHair.rotation.x = -0.34;
    topHair.position.set(0, 0.03, -0.032);
    headGroup.add(topHair);

    // Back hair strictly behind z = -0.065
    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.205, 22, 22), hairMat);
    backHair.position.set(0, 0.01, -0.065);
    headGroup.add(backHair);

    // Neat sculpted chin/jaw beard strictly below mouth (y <= -0.105)
    const chinBeard = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.08, 8, 16), hairMat);
    chinBeard.rotation.z = Math.PI / 2;
    chinBeard.scale.set(0.68, 1.0, 0.72);
    chinBeard.position.set(0, -0.145, 0.095);
    headGroup.add(chinBeard);

    const jawUnder = new THREE.Mesh(new THREE.SphereGeometry(0.145, 18, 16), hairMat);
    jawUnder.scale.set(1.05, 0.52, 0.92);
    jawUnder.position.set(0, -0.155, 0.025);
    headGroup.add(jawUnder);
  } else if (cfg.longHair) {
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.226, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.5),
      hairMat
    );
    crown.rotation.x = -0.3;
    crown.position.set(0, 0.028, -0.03);
    headGroup.add(crown);

    [-0.185, 0.185].forEach((sx) => {
      const strand = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.28, 8, 16), hairMat);
      strand.position.set(sx, -0.09, -0.035);
      headGroup.add(strand);
    });

    const backDrape = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.24, 10, 18), hairMat);
    backDrape.position.set(0, -0.08, -0.095);
    headGroup.add(backDrape);
  } else if (cfg.bobHair) {
    const bobCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.228, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.52),
      hairMat
    );
    bobCap.rotation.x = -0.25;
    bobCap.position.set(0, 0.032, -0.028);
    headGroup.add(bobCap);

    // High forehead bangs (never covers eyebrows)
    const bangs = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.16, 8, 14), hairMat);
    bangs.rotation.z = Math.PI / 2;
    bangs.position.set(0, 0.155, 0.12);
    headGroup.add(bangs);

    [-0.18, 0.18].forEach((sx) => {
      const sideBob = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.12, 8, 12), hairMat);
      sideBob.position.set(sx, -0.02, -0.03);
      headGroup.add(sideBob);
    });
  } else {
    // Senior silver hair + cozy top bun + clear round spectacles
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

    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.092, 18, 18), hairMat);
    bun.position.set(0, 0.23, -0.07);
    headGroup.add(bun);

    if (cfg.glasses) {
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x5c4f49, metalness: 0.6, roughness: 0.25 });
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
  onNavigate,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [selectedMember, setSelectedMember] = useState<FamilyMember | null>(null);
  const [hoveredMember, setHoveredMember] = useState<FamilyMember | null>(null);

  const currentHour = new Date().getHours();
  const timePeriod =
    currentHour >= 5 && currentHour < 12
      ? "morning"
      : currentHour >= 12 && currentHour < 17
      ? "afternoon"
      : currentHour >= 17 && currentHour < 21
      ? "evening"
      : "night";

  // Always show a warm 4-character family ensemble (real members + companion slots if < 4)
  const displayMembers: FamilyMember[] = React.useMemo(() => {
    if (members.length >= 4) return members;
    const base = [...members];
    for (const comp of DEFAULT_FAMILY_ENSEMBLE) {
      if (base.length >= 4) break;
      const compType = resolveArchetype(comp, base.length);
      const alreadyHas = base.some((m, i) => resolveArchetype(m, i) === compType);
      if (!alreadyHas) {
        base.push(comp);
      }
    }
    while (base.length < 4) {
      base.push(DEFAULT_FAMILY_ENSEMBLE[base.length]);
    }
    return base;
  }, [members]);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const avatarMeshesRef = useRef<{ [userId: number]: THREE.Group }>({});
  const mouseCoordsRef = useRef({ x: 0, y: 0 });
  const hoveredIdRef = useRef<number | null>(null);
  const selectedIdRef = useRef<number | null>(null);

  useEffect(() => {
    hoveredIdRef.current = hoveredMember?.user_id ?? null;
  }, [hoveredMember]);

  useEffect(() => {
    selectedIdRef.current = selectedMember?.user_id ?? null;
  }, [selectedMember]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 280;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    camera.position.set(0, 1.25, 4.65);
    camera.lookAt(0, 0.72, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    rendererRef.current = renderer;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const ambientLight = new THREE.AmbientLight(0xfff7f0, 1.5);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xf6f8fc, 0xe8d9cf, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffaf4, 1.4);
    keyLight.position.set(2.5, 5.2, 4.8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.bias = -0.001;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.65);
    fillLight.position.set(-3.0, 2.2, 3.2);
    scene.add(fillLight);

    // Two-tiered pearl/frosted circular pedestal (Concept 1)
    const tier1 = new THREE.Mesh(
      new THREE.CylinderGeometry(2.35, 2.45, 0.1, 64),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.36, metalness: 0.04 })
    );
    tier1.position.y = -0.06;
    tier1.receiveShadow = true;
    scene.add(tier1);

    const tier2 = new THREE.Mesh(
      new THREE.CylinderGeometry(1.95, 2.02, 0.09, 64),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.04 })
    );
    tier2.position.y = 0.025;
    tier2.receiveShadow = true;
    scene.add(tier2);

    const rimTorus = new THREE.Mesh(
      new THREE.TorusGeometry(1.96, 0.016, 12, 64),
      new THREE.MeshBasicMaterial({ color: 0xdbe3ee, transparent: true, opacity: 0.8 })
    );
    rimTorus.rotation.x = Math.PI / 2;
    rimTorus.position.y = 0.07;
    scene.add(rimTorus);

    const avatarGroups: { [userId: number]: THREE.Group } = {};
    const count = displayMembers.length;
    const spacing = Math.min(0.76, 2.9 / Math.max(count, 1));
    const startX = -((count - 1) * spacing) / 2;

    displayMembers.forEach((m, idx) => {
      const archetype = resolveArchetype(m, idx);
      const { group, headGroup, eyesGroup, rightArmPivot } = buildStylizedCharacter(archetype);

      const posX = startX + idx * spacing;
      const posZ = -Math.abs(posX) * 0.14;
      const baseY = 0.07;
      group.position.set(posX, baseY, posZ);

      (group as any).userData = {
        member: m,
        headGroup,
        eyesGroup,
        rightArmPivot,
        initialY: baseY,
        initialZ: posZ,
        initialX: posX,
        phase: idx * 1.15,
        isHome: idx % 3 !== 2,
      };

      scene.add(group);
      avatarGroups[m.user_id] = group;
    });

    avatarMeshesRef.current = avatarGroups;

    const handleMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      mouseCoordsRef.current = { x, y };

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
      container.style.cursor = "default";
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

    container.addEventListener("mousemove", handleMouseMove);
    container.addEventListener("click", handleClick);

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

        // Subtle friendly idle sway + mouse tracking gaze
        const idleYaw = Math.sin(time * 0.8 + uData.phase) * 0.06;
        const targetRotY = mouseCoordsRef.current.x * 0.24 - group.position.x * 0.08 + idleYaw;
        const targetRotX = -mouseCoordsRef.current.y * 0.08;
        group.rotation.y += (targetRotY - group.rotation.y) * 0.08;

        if (uData.headGroup) {
          uData.headGroup.rotation.x += (targetRotX - uData.headGroup.rotation.x) * 0.1;
          uData.headGroup.rotation.y += (targetRotY * 0.4 - uData.headGroup.rotation.y) * 0.1;
          uData.headGroup.rotation.z = Math.sin(time * 1.2 + uData.phase) * 0.03;
        }

        // Natural blinking every ~3.6 seconds
        if (uData.eyesGroup) {
          const blinkCycle = (time + uData.phase * 0.7) % 3.6;
          const blinkScaleY = blinkCycle > 3.45 ? 0.12 : 1;
          uData.eyesGroup.scale.y += (blinkScaleY - uData.eyesGroup.scale.y) * 0.35;
        }

        // Friendly arm wave when hovered/selected, subtle idle sway otherwise
        if (uData.rightArmPivot) {
          const targetArmZ = isHovered || isSelected ? 0.55 + Math.sin(time * 8) * 0.22 : Math.sin(time * 1.4 + uData.phase) * 0.05;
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
      container.removeEventListener("mousemove", handleMouseMove);
      container.removeEventListener("click", handleClick);
      renderer.dispose();
      if (renderer.domElement.parentElement) {
        renderer.domElement.parentElement.removeChild(renderer.domElement);
      }
    };
  }, [displayMembers, timePeriod]);

  const activeCount = Math.max(members.length, 1);
  const homeCount = Math.max(1, Math.round(activeCount * 0.75));

  return (
    <div
      className="glass-card living-home-container"
      style={{
        padding: 0,
        overflow: "hidden",
        position: "relative",
      }}
    >
      {/* Top Minimal Floating Actions inside Stage */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
          padding: "16px 22px 6px",
          position: "relative",
          zIndex: 10,
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span
              style={{
                fontFamily: "var(--font-display)",
                fontSize: "1.06rem",
                fontWeight: 700,
                color: "var(--text)",
              }}
            >
              {family.name}
            </span>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                padding: "3px 10px",
                borderRadius: "var(--radius-pill)",
                background: "var(--chip-task-bg)",
                color: "var(--chip-task)",
                fontSize: "0.72rem",
                fontWeight: 700,
              }}
            >
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--chip-task)" }} />
              {homeCount} of {activeCount} at Home
            </span>
          </div>
          <p style={{ fontSize: "0.76rem", color: "var(--text-muted)", marginTop: 2 }}>
            {timePeriod === "morning"
              ? "Morning routine active • All systems synced"
              : timePeriod === "afternoon"
              ? "Daytime coordination • Household active"
              : timePeriod === "evening"
              ? "Evening gathering • Family synced"
              : "Night mode • Quiet hours active"}
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            type="button"
            className="action-glass-pill"
            style={{ fontSize: "0.76rem", padding: "6px 13px" }}
            onClick={() => onNavigate("Map")}
          >
            <MapPin size={14} color="var(--chip-map)" className="svg-anim-pin" />
            <span>India Map</span>
          </button>
          <button
            type="button"
            className="action-glass-pill"
            style={{ fontSize: "0.76rem", padding: "6px 13px" }}
            onClick={() => onNavigate("Family")}
          >
            <Shield size={14} color="var(--accent)" />
            <span>Manage</span>
          </button>
        </div>
      </div>

      {/* 3D WebGL Viewport + Concept 1 Floating Glass Status Orbs */}
      <div style={{ position: "relative", width: "100%", height: 270 }}>
        <div
          ref={mountRef}
          style={{
            width: "100%",
            height: "100%",
            position: "relative",
            outline: "none",
          }}
        />

        {/* Left Floating Glass Orb: Home */}
        <button
          type="button"
          className="liquid-status-orb"
          onClick={() => setSelectedMember(displayMembers[0])}
          style={{
            position: "absolute",
            left: "8%",
            top: "26%",
            zIndex: 8,
            animationDelay: "0s",
          }}
          title="Members at Home"
        >
          <span>Home</span>
        </button>

        {/* Top-Right Floating Glass Orb: School */}
        <button
          type="button"
          className="liquid-status-orb"
          onClick={() => setSelectedMember(displayMembers[Math.min(2, displayMembers.length - 1)])}
          style={{
            position: "absolute",
            right: "9%",
            top: "14%",
            zIndex: 8,
            animationDelay: "1.1s",
          }}
          title="School & Schedule"
        >
          <span>School</span>
        </button>

        {/* Bottom-Right Floating Glass Orb: Active */}
        <button
          type="button"
          className="liquid-status-orb"
          onClick={() => onNavigate("Tasks")}
          style={{
            position: "absolute",
            right: "8%",
            bottom: "16%",
            zIndex: 8,
            animationDelay: "2.1s",
          }}
          title="Active Household Status"
        >
          <span>Active</span>
        </button>
      </div>

      {/* Interactive Member Pill Strip */}
      <div
        style={{
          padding: "10px 20px 14px",
          borderTop: "1px solid var(--border-subtle)",
          background: "var(--surface-subtle)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          {displayMembers.map((m, idx) => {
            const isSelected = selectedMember?.user_id === m.user_id;
            const isHovered = hoveredMember?.user_id === m.user_id;
            const isCompanion = m.user_id < 0;
            return (
              <button
                key={m.user_id}
                type="button"
                onClick={() => setSelectedMember(m)}
                style={{
                  background: isSelected ? "var(--surface-elevated)" : "transparent",
                  border: isSelected ? "1px solid var(--border-strong)" : "1px solid transparent",
                  padding: "4px 12px",
                  borderRadius: "var(--radius-pill)",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  cursor: "pointer",
                  transition: "all 0.18s ease",
                  transform: isHovered || isSelected ? "translateY(-1px)" : "none",
                  boxShadow: isSelected ? "var(--shadow-sm)" : "none",
                  opacity: isCompanion ? 0.85 : 1,
                }}
              >
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: idx % 3 === 2 ? "var(--chip-map)" : "var(--chip-task)",
                  }}
                />
                <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--text)" }}>
                  {m.name.split(" ")[0]}
                </span>
                <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
                  {isCompanion ? "Family" : idx % 3 === 2 ? "School" : "Home"}
                </span>
              </button>
            );
          })}
        </div>

        <span style={{ fontSize: "0.73rem", color: "var(--text-muted)" }}>
          Tap any 3D character or orb to inspect status
        </span>
      </div>

      {/* Selected Member Liquid Glass Detail Drawer */}
      {selectedMember && (
        <div
          style={{
            position: "absolute",
            inset: "auto 16px 16px 16px",
            background: "var(--surface-elevated)",
            backdropFilter: "var(--glass-blur)",
            WebkitBackdropFilter: "var(--glass-blur)",
            border: "1px solid var(--border-strong)",
            borderRadius: "var(--radius-md)",
            boxShadow: "var(--shadow-elevated)",
            padding: "16px 20px",
            zIndex: 40,
            animation: "modalPop 0.22s cubic-bezier(0.16, 1, 0.3, 1) forwards",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: "50%",
                  background: "var(--accent-gradient)",
                  color: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 800,
                  fontSize: "0.95rem",
                }}
              >
                {selectedMember.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: "0.95rem", color: "var(--text)" }}>
                  {selectedMember.name}
                </div>
                <div style={{ fontSize: "0.74rem", color: "var(--text-muted)" }}>
                  {(selectedMember.role || "member").replace(/_/g, " ")} •{" "}
                  {selectedMember.user_id < 0 ? "Household Preview Slot" : "Connected Device"}
                </div>
              </div>
            </div>

            <button
              type="button"
              className="icon-btn"
              onClick={() => setSelectedMember(null)}
              style={{ width: 30, height: 30 }}
            >
              <X size={15} />
            </button>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
              gap: 10,
              margin: "12px 0",
            }}
          >
            <div
              style={{
                padding: "8px 12px",
                borderRadius: "var(--radius-sm)",
                background: "var(--surface-subtle)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontWeight: 600 }}>Location</div>
              <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "var(--chip-task)", display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}>
                <MapPin size={12} />
                <span>At Residence</span>
              </div>
            </div>

            <div
              style={{
                padding: "8px 12px",
                borderRadius: "var(--radius-sm)",
                background: "var(--surface-subtle)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontWeight: 600 }}>Device Battery</div>
              <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "var(--text)", display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}>
                <Battery size={12} color="#10B981" />
                <span>92% • Active</span>
              </div>
            </div>

            <div
              style={{
                padding: "8px 12px",
                borderRadius: "var(--radius-sm)",
                background: "var(--surface-subtle)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontWeight: 600 }}>Chores Assigned</div>
              <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "var(--text)", display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}>
                <CheckCircle2 size={12} color="var(--accent)" />
                <span>Active today</span>
              </div>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 10 }}>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ fontSize: "0.78rem", padding: "6px 14px" }}
              onClick={() => onNavigate("Tasks")}
            >
              Assign Chore
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ fontSize: "0.78rem", padding: "6px 14px" }}
              onClick={() => onNavigate("Family")}
            >
              {selectedMember.user_id < 0 ? "Invite Member" : "View Full Profile"} <ChevronRight size={13} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
