import * as THREE from "three";
import { FamilyMember } from "../types";

export type CharacterModelId =
  | "adult_male_classic"
  | "adult_female_classic"
  | "young_man"
  | "young_woman"
  | "child_boy"
  | "child_girl"
  | "senior_male"
  | "senior_female";

export interface CharacterModelPreset {
  id: CharacterModelId;
  label: string;
  ageGroup: string;
  gender: "Male" | "Female";
  shirt: number;
  pants: number;
  hair: number;
  skin: number;
  shoes: number;
  eyeColor: number;
  scale: number;
  headScale: number;
  shoulderWidth: number;
  waistWidth: number;
  beard?: boolean;
  mustache?: boolean;
  longHair?: boolean;
  ponytail?: boolean;
  pigtails?: boolean;
  spikyHair?: boolean;
  bunHair?: boolean;
  glasses?: boolean;
  cardigan?: number;
  jacket?: number;
  skirt?: boolean;
  lashAccent?: boolean;
}

export const CHARACTER_MODELS: CharacterModelPreset[] = [
  {
    id: "adult_male_classic",
    label: "Father / Adult Male (35y)",
    ageGroup: "30–45 yrs",
    gender: "Male",
    shirt: 0x6ea6d8,
    pants: 0x4f4038,
    hair: 0x32231c,
    skin: 0xf1c2a0,
    shoes: 0x352923,
    eyeColor: 0x3d2b1f,
    scale: 1.07,
    headScale: 0.95,
    shoulderWidth: 1.15,
    waistWidth: 0.96,
    beard: true,
  },
  {
    id: "adult_female_classic",
    label: "Mother / Adult Female (33y)",
    ageGroup: "28–42 yrs",
    gender: "Female",
    shirt: 0xe48364,
    pants: 0x577196,
    hair: 0x38221a,
    skin: 0xf6cbb0,
    shoes: 0x463a42,
    eyeColor: 0x4a3525,
    scale: 0.98,
    headScale: 0.97,
    shoulderWidth: 0.92,
    waistWidth: 0.84,
    longHair: true,
    lashAccent: true,
  },
  {
    id: "young_man",
    label: "Brother / Young Man (22y)",
    ageGroup: "18–26 yrs",
    gender: "Male",
    shirt: 0xe2e8f0,
    jacket: 0x4d7c6f,
    pants: 0x334155,
    hair: 0x261c17,
    skin: 0xebba96,
    shoes: 0xf8fafc,
    eyeColor: 0x292524,
    scale: 1.04,
    headScale: 0.96,
    shoulderWidth: 1.1,
    waistWidth: 0.92,
    spikyHair: true,
  },
  {
    id: "young_woman",
    label: "Sister / Young Woman (21y)",
    ageGroup: "18–26 yrs",
    gender: "Female",
    shirt: 0xa78bfa,
    cardigan: 0x8b5cf6,
    pants: 0x3f4c64,
    hair: 0x4a2c22,
    skin: 0xf5c8ad,
    shoes: 0xf1f5f9,
    eyeColor: 0x365314,
    scale: 0.95,
    headScale: 0.98,
    shoulderWidth: 0.9,
    waistWidth: 0.82,
    ponytail: true,
    lashAccent: true,
  },
  {
    id: "child_boy",
    label: "Son / Young Boy (9y)",
    ageGroup: "7–12 yrs",
    gender: "Male",
    shirt: 0x48b08a,
    pants: 0x475569,
    hair: 0x2e1f18,
    skin: 0xf4c8a6,
    shoes: 0x1e293b,
    eyeColor: 0x3b2f2f,
    scale: 0.74,
    headScale: 1.1,
    shoulderWidth: 0.96,
    waistWidth: 0.94,
    spikyHair: true,
  },
  {
    id: "child_girl",
    label: "Daughter / Young Girl (8y)",
    ageGroup: "6–11 yrs",
    gender: "Female",
    shirt: 0xf1ca56,
    pants: 0x44678a,
    hair: 0x36231a,
    skin: 0xf8d2b8,
    shoes: 0xd67e56,
    eyeColor: 0x43302b,
    scale: 0.71,
    headScale: 1.12,
    shoulderWidth: 0.9,
    waistWidth: 0.88,
    pigtails: true,
    skirt: true,
    lashAccent: true,
  },
  {
    id: "senior_male",
    label: "Grandfather / Senior Male (69y)",
    ageGroup: "60–78 yrs",
    gender: "Male",
    shirt: 0xe6ecf2,
    cardigan: 0x64748b,
    pants: 0x475569,
    hair: 0xd4dce6,
    skin: 0xefc0a2,
    shoes: 0x334155,
    eyeColor: 0x475569,
    scale: 1.01,
    headScale: 0.97,
    shoulderWidth: 1.05,
    waistWidth: 0.98,
    mustache: true,
    glasses: true,
  },
  {
    id: "senior_female",
    label: "Grandmother / Senior Female (66y)",
    ageGroup: "60–75 yrs",
    gender: "Female",
    shirt: 0xf6f0e8,
    cardigan: 0xd87f5b,
    pants: 0x5b4e48,
    hair: 0xd9e0e8,
    skin: 0xf2c5a9,
    shoes: 0x453b37,
    eyeColor: 0x334155,
    scale: 0.94,
    headScale: 0.99,
    shoulderWidth: 0.93,
    waistWidth: 0.9,
    bunHair: true,
    glasses: true,
    lashAccent: true,
  },
];

export const MODEL_SELECT_OPTIONS = CHARACTER_MODELS.map((m) => ({
  value: m.id,
  label: m.label,
}));

export function getStoredMemberModel(
  familyId: number,
  userId: number,
  role?: string,
  index = 0
): CharacterModelPreset {
  const key = `homesync_char_model_${familyId}_${userId}`;
  const saved = localStorage.getItem(key) || (index === 0 ? localStorage.getItem("homesync_char_model_self") : null);
  if (saved) {
    const found = CHARACTER_MODELS.find((m) => m.id === saved);
    if (found) return found;
  }

  const r = (role || "").toLowerCase();
  if (r.includes("child") || r.includes("kid")) {
    return index % 2 === 1 ? CHARACTER_MODELS[4] : CHARACTER_MODELS[5];
  }
  if (r.includes("senior") || r.includes("elder") || r.includes("grand")) {
    return index % 2 === 0 ? CHARACTER_MODELS[7] : CHARACTER_MODELS[6];
  }
  if (r.includes("spouse") || r.includes("mother") || r.includes("mom") || r.includes("wife")) {
    return CHARACTER_MODELS[1];
  }
  if (r.includes("caregiver")) return CHARACTER_MODELS[3];
  return CHARACTER_MODELS[index % CHARACTER_MODELS.length];
}

export function setStoredMemberModel(familyId: number, userId: number, modelId: CharacterModelId) {
  localStorage.setItem(`homesync_char_model_${familyId}_${userId}`, modelId);
}

export function buildRealisticCharacter(
  cfg: CharacterModelPreset,
  locationActive: boolean
): {
  group: THREE.Group;
  headGroup: THREE.Group;
  eyesGroup: THREE.Group;
  rightArmPivot: THREE.Group;
} {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: cfg.skin,
    roughness: 0.45,
    metalness: 0.02,
    clearcoat: 0.06,
    sheen: 0.28,
    sheenColor: new THREE.Color(0xffb69e),
  });
  const shirtMat = new THREE.MeshStandardMaterial({ color: cfg.shirt, roughness: 0.62, metalness: 0.04 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: cfg.pants, roughness: 0.7, metalness: 0.02 });
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: cfg.hair,
    roughness: 0.44,
    metalness: 0.04,
    sheen: 0.3,
    sheenColor: new THREE.Color(0xffffff),
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: cfg.shoes, roughness: 0.48 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 });

  // Soft contact shadow + status ring directly on map surface
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.24, 28),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32 })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.004;
  group.add(shadowDisc);

  const locRing = new THREE.Mesh(
    new THREE.RingGeometry(0.25, 0.31, 32),
    new THREE.MeshBasicMaterial({
      color: locationActive ? 0x10b981 : 0x94a3b8,
      transparent: true,
      opacity: locationActive ? 0.92 : 0.52,
    })
  );
  locRing.rotation.x = -Math.PI / 2;
  locRing.position.y = 0.008;
  group.add(locRing);

  // Legs, Cuffs, Shoes with Soles
  [-0.08, 0.08].forEach((xOffset) => {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.28, 10, 18), pantsMat);
    leg.position.set(xOffset, 0.24, 0);
    leg.castShadow = true;
    group.add(leg);

    const sole = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.068, 0.022, 16), soleMat);
    sole.scale.set(0.95, 1, 1.38);
    sole.position.set(xOffset, 0.015, 0.024);
    group.add(sole);

    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.064, 16, 12), shoeMat);
    shoe.scale.set(0.94, 0.56, 1.32);
    shoe.position.set(xOffset, 0.042, 0.024);
    group.add(shoe);
  });

  // Waistband / Belt
  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.148 * cfg.waistWidth, 0.148 * cfg.waistWidth, 0.045, 22),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 })
  );
  belt.scale.set(1, 1, 0.85);
  belt.position.set(0, 0.43, 0);
  group.add(belt);

  if (cfg.skirt) {
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.215, 0.21, 22), pantsMat);
    skirt.position.set(0, 0.37, 0);
    group.add(skirt);
  }

  // Sculpted Torso + Collar
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.25, 12, 22), shirtMat);
  torso.scale.set(cfg.shoulderWidth, 1, 0.84);
  torso.position.set(0, 0.61, 0);
  torso.castShadow = true;
  group.add(torso);

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.088, 0.018, 10, 20),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 })
  );
  collar.rotation.x = Math.PI / 2 + 0.15;
  collar.position.set(0, 0.775, 0.01);
  group.add(collar);

  const outerColor = cfg.cardigan || cfg.jacket;
  if (outerColor) {
    const outerMat = new THREE.MeshStandardMaterial({ color: outerColor, roughness: 0.62 });
    [-0.086, 0.086].forEach((side) => {
      const panel = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.26, 10, 18), outerMat);
      panel.position.set(side * cfg.shoulderWidth, 0.6, 0.014);
      panel.scale.set(1, 1, 0.92);
      group.add(panel);
    });
  }

  // Arms + Cuffs + Hands
  const armMat = outerColor ? new THREE.MeshStandardMaterial({ color: outerColor, roughness: 0.62 }) : shirtMat;
  const armX = 0.202 * cfg.shoulderWidth;

  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.23, 10, 16), armMat);
  leftArm.position.set(-armX, 0.58, 0);
  leftArm.rotation.z = 0.14;
  group.add(leftArm);

  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 16), skinMat);
  leftHand.scale.set(0.9, 1.1, 0.85);
  leftHand.position.set(-(armX + 0.025), 0.42, 0.015);
  group.add(leftHand);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(armX - 0.01, 0.7, 0);
  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.23, 10, 16), armMat);
  rightArm.position.set(0.015, -0.12, 0);
  rightArm.rotation.z = -0.14;
  rightArmPivot.add(rightArm);

  const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 16), skinMat);
  rightHand.scale.set(0.9, 1.1, 0.85);
  rightHand.position.set(0.036, -0.28, 0.015);
  rightArmPivot.add(rightHand);
  group.add(rightArmPivot);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.064, 0.095, 16), skinMat);
  neck.position.set(0, 0.82, 0);
  group.add(neck);

  // Sculpted Realistic Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.01, 0);
  headGroup.scale.setScalar(cfg.headScale);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.215, 36, 36), skinMat);
  head.scale.set(0.98, 1.04, 0.98);
  head.castShadow = true;
  headGroup.add(head);

  // Ears
  [-0.208, 0.208].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.04, 14, 14), skinMat);
    ear.position.set(ex, -0.005, -0.012);
    ear.scale.set(0.6, 1.05, 0.7);
    headGroup.add(ear);
  });

  // Defined Nose Bridge + Tip
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.023, 16, 16), skinMat);
  noseTip.position.set(0, -0.016, 0.224);
  headGroup.add(noseTip);
  const noseBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.03, 6, 10), skinMat);
  noseBridge.position.set(0, 0.008, 0.213);
  noseBridge.rotation.x = -0.2;
  headGroup.add(noseBridge);

  // Soft Warm Cheeks
  const cheekMat = new THREE.MeshBasicMaterial({ color: 0xf28b7d, transparent: true, opacity: 0.32 });
  [-0.102, 0.102].forEach((cx) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 12), cheekMat);
    cheek.scale.set(1, 0.58, 0.32);
    cheek.position.set(cx, -0.04, 0.186);
    headGroup.add(cheek);
  });

  // Multi-layered Realistic Eyes (Sclera + Colored Iris + Pupil + Catchlight + Eyelid Crease)
  const eyesGroup = new THREE.Group();
  const scleraMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const irisMat = new THREE.MeshStandardMaterial({ color: cfg.eyeColor, roughness: 0.2 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  [-0.072, 0.072].forEach((ex, i) => {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.035, 18, 18), scleraMat);
    sclera.scale.set(1.04, 1.1, 0.34);
    sclera.position.set(ex, 0.028, 0.205);
    eyesGroup.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.024, 16, 16), irisMat);
    iris.scale.set(1, 1.06, 0.42);
    iris.position.set(ex, 0.028, 0.214);
    eyesGroup.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.014, 14, 14), pupilMat);
    pupil.scale.set(1, 1.05, 0.45);
    pupil.position.set(ex, 0.028, 0.22);
    eyesGroup.add(pupil);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 8), glintMat);
    glint.position.set(ex + 0.009, 0.038, 0.228);
    eyesGroup.add(glint);

    const brow = new THREE.Mesh(
      new THREE.CapsuleGeometry(cfg.lashAccent ? 0.0065 : 0.0105, 0.044, 4, 8),
      hairMat
    );
    brow.rotation.z = Math.PI / 2 + (cfg.lashAccent ? (i === 0 ? 0.1 : -0.1) : 0);
    brow.position.set(ex, 0.084, 0.206);
    eyesGroup.add(brow);
  });
  headGroup.add(eyesGroup);

  // Smile
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.04, 0.008, 10, 22, Math.PI * 0.72),
    new THREE.MeshBasicMaterial({ color: 0xa1463e })
  );
  smile.position.set(0, -0.048, 0.209);
  smile.rotation.z = Math.PI * 1.14;
  headGroup.add(smile);

  // Hair & Age/Gender Specifics
  const topHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.224, 30, 22, 0, Math.PI * 2, 0, Math.PI * 0.49),
    hairMat
  );
  topHair.rotation.x = -0.32;
  topHair.position.set(0, 0.03, -0.032);
  headGroup.add(topHair);

  const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.204, 24, 24), hairMat);
  backHair.position.set(0, 0.01, -0.066);
  headGroup.add(backHair);

  if (cfg.beard) {
    const chinBeard = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.08, 8, 16), hairMat);
    chinBeard.rotation.z = Math.PI / 2;
    chinBeard.scale.set(0.66, 1.0, 0.72);
    chinBeard.position.set(0, -0.145, 0.095);
    headGroup.add(chinBeard);
  }

  if (cfg.mustache) {
    const stache = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.064, 6, 12), hairMat);
    stache.rotation.z = Math.PI / 2;
    stache.position.set(0, -0.032, 0.212);
    headGroup.add(stache);
  }

  if (cfg.longHair) {
    [-0.186, 0.186].forEach((sx) => {
      const strand = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.3, 8, 16), hairMat);
      strand.position.set(sx, -0.1, -0.035);
      headGroup.add(strand);
    });
    const backDrape = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.25, 10, 18), hairMat);
    backDrape.position.set(0, -0.08, -0.096);
    headGroup.add(backDrape);
  }

  if (cfg.ponytail) {
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.26, 8, 14), hairMat);
    tail.position.set(0, 0.02, -0.25);
    tail.rotation.x = 0.45;
    headGroup.add(tail);
  }

  if (cfg.pigtails) {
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
  }

  if (cfg.spikyHair) {
    [-0.075, 0, 0.075].forEach((sx, si) => {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.1, 10), hairMat);
      tuft.position.set(sx, 0.225, 0.04 - Math.abs(si - 1) * 0.03);
      tuft.rotation.x = 0.28;
      headGroup.add(tuft);
    });
  }

  if (cfg.bunHair) {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.092, 18, 18), hairMat);
    bun.position.set(0, 0.23, -0.07);
    headGroup.add(bun);
  }

  if (cfg.glasses) {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xb4956a, metalness: 0.72, roughness: 0.22 });
    [-0.072, 0.072].forEach((gx) => {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.006, 8, 24), frameMat);
      rim.position.set(gx, 0.028, 0.228);
      headGroup.add(rim);
    });
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.048, 8), frameMat);
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(0, 0.032, 0.228);
    headGroup.add(bridge);
  }

  group.add(headGroup);
  group.scale.setScalar(cfg.scale);

  return { group, headGroup, eyesGroup, rightArmPivot };
}

export function buildArchitecturalHome(): THREE.Group {
  const home = new THREE.Group();

  // Soft lawn/plaza base
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.6, 0.06, 32),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 })
  );
  pad.position.y = 0.03;
  home.add(pad);

  // Main house body
  const walls = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.44, 0.54),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 })
  );
  walls.position.y = 0.28;
  walls.castShadow = true;
  home.add(walls);

  // Pitched terracotta roof
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(0.56, 0.34, 4),
    new THREE.MeshStandardMaterial({ color: 0xe05a47, roughness: 0.5 })
  );
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 0.67;
  home.add(roof);

  // Chimney
  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.22, 0.09),
    new THREE.MeshStandardMaterial({ color: 0xb94637, roughness: 0.6 })
  );
  chimney.position.set(0.18, 0.72, -0.1);
  home.add(chimney);

  // Front wooden door
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.24, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x7c533c, roughness: 0.6 })
  );
  door.position.set(0, 0.18, 0.275);
  home.add(door);

  // Warm glowing windows
  const winMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  [-0.2, 0.2].forEach((wx) => {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.03), winMat);
    win.position.set(wx, 0.31, 0.275);
    home.add(win);
  });

  return home;
}
