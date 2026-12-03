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
    skin: 0xf4c7aa,
    shoes: 0x4b382f,
    scale: 1.04,
    beard: true,
  },
  mom: {
    shirt: 0xe68b67,
    pants: 0x6f89aa,
    hair: 0x3b261f,
    skin: 0xf5cbb0,
    shoes: 0x4c4048,
    scale: 0.96,
    longHair: true,
  },
  kid: {
    shirt: 0xf0cc65,
    pants: 0x4c6e8e,
    hair: 0x38261e,
    skin: 0xf7ceb2,
    shoes: 0xd98a5f,
    scale: 0.76,
    bobHair: true,
  },
  senior: {
    shirt: 0xf3ece4,
    cardigan: 0xdc865e,
    pants: 0x5c4f49,
    hair: 0xd5dce6,
    skin: 0xf3c6aa,
    shoes: 0x453b37,
    scale: 0.98,
    glasses: true,
  },
};

function buildStylizedCharacter(archetype: CharacterArchetype): {
  group: THREE.Group;
  headGroup: THREE.Group;
} {
  const cfg = ARCHETYPE_STYLES[archetype];
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: cfg.skin, roughness: 0.52, metalness: 0.02 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: cfg.shirt, roughness: 0.62, metalness: 0.03 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: cfg.pants, roughness: 0.68, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: cfg.hair, roughness: 0.5, metalness: 0.05 });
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

  // Hips / Skirt for kid
  if (archetype === "kid") {
    const skirtGeo = new THREE.CylinderGeometry(0.145, 0.21, 0.2, 20);
    const skirt = new THREE.Mesh(skirtGeo, pantsMat);
    skirt.position.set(0, 0.38, 0);
    skirt.castShadow = true;
    group.add(skirt);
  }

  // Torso (rounded Pixar-like sweater/shirt)
  const torsoGeo = new THREE.CapsuleGeometry(0.155, 0.26, 10, 20);
  const torso = new THREE.Mesh(torsoGeo, shirtMat);
  torso.scale.set(1.06, 1, 0.84);
  torso.position.set(0, 0.6, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  group.add(torso);

  // Cardigan sides for senior
  if (cfg.cardigan) {
    const cardMat = new THREE.MeshStandardMaterial({ color: cfg.cardigan, roughness: 0.68 });
    [-0.09, 0.09].forEach((side) => {
      const panelGeo = new THREE.CapsuleGeometry(0.082, 0.27, 8, 16);
      const panel = new THREE.Mesh(panelGeo, cardMat);
      panel.position.set(side, 0.59, 0.012);
      panel.scale.set(1, 1, 0.92);
      panel.castShadow = true;
      group.add(panel);
    });
  }

  // Arms & Hands
  const armMat = cfg.cardigan
    ? new THREE.MeshStandardMaterial({ color: cfg.cardigan, roughness: 0.65 })
    : shirtMat;
  [-0.205, 0.205].forEach((xOffset, idx) => {
    const armGeo = new THREE.CapsuleGeometry(0.046, 0.24, 8, 14);
    const arm = new THREE.Mesh(armGeo, armMat);
    arm.position.set(xOffset, 0.57, 0);
    arm.rotation.z = idx === 0 ? 0.14 : -0.14;
    arm.castShadow = true;
    group.add(arm);

    const handGeo = new THREE.SphereGeometry(0.048, 14, 14);
    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.set(xOffset * 1.12, 0.41, 0.015);
    group.add(hand);
  });

  // Neck
  const neckGeo = new THREE.CylinderGeometry(0.055, 0.065, 0.1, 14);
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.position.set(0, 0.81, 0);
  group.add(neck);

  // Head Group (independent gaze & nodding)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.0, 0);

  // Rounded Cheek Head
  const headGeo = new THREE.SphereGeometry(0.215, 28, 28);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.scale.set(0.98, 1.04, 0.96);
  head.castShadow = true;
  headGroup.add(head);

  // Ears
  [-0.205, 0.205].forEach((ex) => {
    const earGeo = new THREE.SphereGeometry(0.042, 12, 12);
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(ex, -0.01, -0.01);
    ear.scale.set(0.65, 1, 0.7);
    headGroup.add(ear);
  });

  // Cute Nose
  const noseGeo = new THREE.SphereGeometry(0.028, 12, 12);
  const nose = new THREE.Mesh(noseGeo, skinMat);
  nose.position.set(0, -0.018, 0.205);
  headGroup.add(nose);

  // Warm Rosy Cheeks
  const cheekMat = new THREE.MeshBasicMaterial({ color: 0xf08c7d, transparent: true, opacity: 0.35 });
  [-0.105, 0.105].forEach((cx) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 12), cheekMat);
    cheek.scale.set(1, 0.6, 0.4);
    cheek.position.set(cx, -0.04, 0.175);
    headGroup.add(cheek);
  });

  // Expressive Eyes with Glossy Catchlights
  const eyeWhiteGeo = new THREE.SphereGeometry(0.03, 14, 14);
  const eyePupilMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.15 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  [-0.072, 0.072].forEach((ex) => {
    const eye = new THREE.Mesh(eyeWhiteGeo, eyePupilMat);
    eye.scale.set(0.95, 1.15, 0.6);
    eye.position.set(ex, 0.028, 0.192);
    headGroup.add(eye);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), glintMat);
    glint.position.set(ex + 0.01, 0.04, 0.212);
    headGroup.add(glint);

    // Eyebrow
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.042, 4, 8), hairMat);
    brow.rotation.z = Math.PI / 2;
    brow.position.set(ex, 0.082, 0.195);
    headGroup.add(brow);
  });

  // Gentle Smile Arc
  const smileGeo = new THREE.TorusGeometry(0.045, 0.009, 8, 16, Math.PI * 0.78);
  const smileMat = new THREE.MeshBasicMaterial({ color: 0x994a42 });
  const smile = new THREE.Mesh(smileGeo, smileMat);
  smile.position.set(0, -0.055, 0.192);
  smile.rotation.z = Math.PI * 1.11;
  headGroup.add(smile);

  // Hair & Accessories by Archetype
  if (cfg.beard) {
    // Top sculpted hair
    const topHair = new THREE.Mesh(
      new THREE.SphereGeometry(0.228, 24, 24, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    topHair.position.set(0, 0.038, -0.018);
    headGroup.add(topHair);

    // Side/back hair volume
    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 20), hairMat);
    backHair.position.set(0, 0.02, -0.035);
    headGroup.add(backHair);

    // Soft friendly beard
    const beardGeo = new THREE.SphereGeometry(0.205, 22, 22, 0, Math.PI * 2, Math.PI * 0.54, Math.PI * 0.42);
    const beard = new THREE.Mesh(beardGeo, hairMat);
    beard.position.set(0, -0.025, 0.018);
    beard.scale.set(1.02, 1.05, 0.99);
    headGroup.add(beard);
  } else if (cfg.longHair) {
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.23, 24, 24, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
    crown.position.set(0, 0.03, -0.02);
    headGroup.add(crown);

    // Flowing side hair strands
    [-0.17, 0.17].forEach((sx) => {
      const strand = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.28, 8, 16), hairMat);
      strand.position.set(sx, -0.09, -0.035);
      headGroup.add(strand);
    });
    const backDrape = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.24, 10, 18), hairMat);
    backDrape.position.set(0, -0.08, -0.09);
    headGroup.add(backDrape);
  } else if (cfg.bobHair) {
    const bobCap = new THREE.Mesh(new THREE.SphereGeometry(0.232, 24, 24, 0, Math.PI * 2, 0, Math.PI * 0.65), hairMat);
    bobCap.position.set(0, 0.03, -0.02);
    headGroup.add(bobCap);

    // Cute front bangs
    const bangs = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.18, 8, 14), hairMat);
    bangs.rotation.z = Math.PI / 2;
    bangs.position.set(0, 0.145, 0.13);
    headGroup.add(bangs);

    [-0.165, 0.165].forEach((sx) => {
      const sideBob = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.12, 8, 12), hairMat);
      sideBob.position.set(sx, -0.02, -0.02);
      headGroup.add(sideBob);
    });
  } else {
    // Senior silver hair + cozy top bun + glasses
    const silverCap = new THREE.Mesh(new THREE.SphereGeometry(0.228, 24, 24, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
    silverCap.position.set(0, 0.032, -0.018);
    headGroup.add(silverCap);

    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.092, 18, 18), hairMat);
    bun.position.set(0, 0.24, -0.05);
    headGroup.add(bun);

    if (cfg.glasses) {
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x5c4f49, metalness: 0.6, roughness: 0.3 });
      [-0.072, 0.072].forEach((gx) => {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.006, 8, 24), frameMat);
        rim.position.set(gx, 0.026, 0.212);
        headGroup.add(rim);
      });
      const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.048, 8), frameMat);
      bridge.rotation.z = Math.PI / 2;
      bridge.position.set(0, 0.032, 0.212);
      headGroup.add(bridge);
    }
  }

  group.add(headGroup);
  group.scale.setScalar(cfg.scale);

  return { group, headGroup };
}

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

    const countForCam = Math.max(members.length, 1);
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    camera.position.set(0, 1.32, countForCam <= 2 ? 4.15 : 4.9);
    camera.lookAt(0, 0.72, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    rendererRef.current = renderer;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Warm studio lighting matching Concept 1
    const ambientLight = new THREE.AmbientLight(0xfff7f0, timePeriod === "night" ? 1.15 : 1.45);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xf6f8fc, 0xe8d9cf, 0.8);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff8f2, 1.45);
    keyLight.position.set(2.8, 5.5, 4.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.bias = -0.001;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xd9ecff, 0.55);
    fillLight.position.set(-3.2, 2.4, 2.5);
    scene.add(fillLight);

    // Two-tiered pearl/frosted circular pedestal (Concept 1)
    const tier1Mat = new THREE.MeshStandardMaterial({
      color: 0xf4f6fa,
      roughness: 0.38,
      metalness: 0.05,
    });
    const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.45, 0.1, 64), tier1Mat);
    tier1.position.y = -0.06;
    tier1.receiveShadow = true;
    scene.add(tier1);

    const tier2Mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.32,
      metalness: 0.04,
    });
    const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 2.02, 0.09, 64), tier2Mat);
    tier2.position.y = 0.025;
    tier2.receiveShadow = true;
    scene.add(tier2);

    const rimTorus = new THREE.Mesh(
      new THREE.TorusGeometry(1.96, 0.018, 12, 64),
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.75 })
    );
    rimTorus.rotation.x = Math.PI / 2;
    rimTorus.position.y = 0.07;
    scene.add(rimTorus);

    // Build stylized 3D characters
    const displayMembers =
      members.length > 0
        ? members
        : [
            { user_id: 1, name: "Alex (You)", role: "parent" } as any,
            { user_id: 2, name: "Sarah", role: "spouse" } as any,
            { user_id: 3, name: "Maya", role: "child" } as any,
            { user_id: 4, name: "Grandma", role: "senior" } as any,
          ];

    const avatarGroups: { [userId: number]: THREE.Group } = {};
    const count = displayMembers.length;
    const spacing = Math.min(0.86, 3.0 / Math.max(count, 1));
    const startX = -((count - 1) * spacing) / 2;

    displayMembers.forEach((m, idx) => {
      const archetype = resolveArchetype(m, idx);
      const { group, headGroup } = buildStylizedCharacter(archetype);

      const posX = startX + idx * spacing;
      const posZ = -Math.abs(posX) * 0.14;
      const baseY = 0.07;
      group.position.set(posX, baseY, posZ);

      (group as any).userData = {
        member: m,
        headGroup,
        initialY: baseY,
        initialZ: posZ,
        initialX: posX,
        phase: idx * 0.9,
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

        const floatY = Math.sin(time * 1.6 + uData.phase) * 0.015;
        const isHovered = hoveredIdRef.current === uData.member.user_id;
        const isSelected = selectedIdRef.current === uData.member.user_id;

        const targetLift = isSelected ? 0.14 : isHovered ? 0.08 : 0;
        group.position.y += (uData.initialY + floatY + targetLift - group.position.y) * 0.12;

        const targetRotY = mouseCoordsRef.current.x * 0.25 - group.position.x * 0.1;
        const targetRotX = -mouseCoordsRef.current.y * 0.1;
        group.rotation.y += (targetRotY - group.rotation.y) * 0.08;

        if (uData.headGroup) {
          uData.headGroup.rotation.x += (targetRotX - uData.headGroup.rotation.x) * 0.1;
          uData.headGroup.rotation.y += (targetRotY * 0.45 - uData.headGroup.rotation.y) * 0.1;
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
  }, [members, timePeriod]);

  const activeCount = members.length || 4;
  const homeCount = Math.max(1, Math.round(activeCount * 0.75));
  const fallbackList =
    members.length > 0
      ? members
      : [
          { user_id: 1, name: "Alex", role: "parent" } as any,
          { user_id: 2, name: "Sarah", role: "spouse" } as any,
          { user_id: 3, name: "Maya", role: "child" } as any,
          { user_id: 4, name: "Grandma", role: "senior" } as any,
        ];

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
                fontSize: "1.05rem",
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
            <MapPin size={14} color="var(--chip-map)" />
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
          onClick={() => setSelectedMember(fallbackList[0])}
          style={{
            position: "absolute",
            left: "10%",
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
          onClick={() => setSelectedMember(fallbackList[Math.min(2, fallbackList.length - 1)])}
          style={{
            position: "absolute",
            right: "11%",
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
            right: "10%",
            bottom: "16%",
            zIndex: 8,
            animationDelay: "2.1s",
          }}
          title="Active Household Status"
        >
          <span>Active</span>
        </button>
      </div>

      {/* Interactive Member Pill Strip (No Scrollbars) */}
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
          {fallbackList.map((m, idx) => {
            const isSelected = selectedMember?.user_id === m.user_id;
            const isHovered = hoveredMember?.user_id === m.user_id;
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
                  {idx % 3 === 2 ? "School" : "Home"}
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
                  {(selectedMember.role || "member").replace(/_/g, " ")} • Connected Device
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
              View Full Profile <ChevronRight size={13} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
