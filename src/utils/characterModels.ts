import * as THREE from "three";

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
  title: string;
  ageGroup: string;
  gender: "Male" | "Female";
  imageUrl: string;
  scale: number;
  shirt: number;
  pants: number;
  hair: number;
  skin: number;
  shoes: number;
  eyeColor: number;
}

export const CHARACTER_MODELS: CharacterModelPreset[] = [
  {
    id: "adult_male_classic",
    label: "Father (Age 35–45) — The Protector",
    title: "The Protector",
    ageGroup: "35–45 yrs",
    gender: "Male",
    imageUrl: "/characters/father.png",
    scale: 1.04,
    shirt: 0x1e2024,
    pants: 0xcbb595,
    hair: 0x18181b,
    skin: 0xe6ad8a,
    shoes: 0xf8fafc,
    eyeColor: 0x1e1b18,
  },
  {
    id: "adult_female_classic",
    label: "Mother (Age 35–40) — The Nurturer",
    title: "The Nurturer",
    ageGroup: "35–40 yrs",
    gender: "Female",
    imageUrl: "/characters/mother.png",
    scale: 0.96,
    shirt: 0xf5ebd6,
    pants: 0xf5ebd6,
    hair: 0x231712,
    skin: 0xebb695,
    shoes: 0x9a6b4c,
    eyeColor: 0x261c17,
  },
  {
    id: "child_boy",
    label: "Son (Age 13–18) — The Explorer",
    title: "The Explorer",
    ageGroup: "13–18 yrs",
    gender: "Male",
    imageUrl: "/characters/son.png",
    scale: 0.88,
    shirt: 0x1c1e22,
    pants: 0x18181b,
    hair: 0x17171a,
    skin: 0xebb592,
    shoes: 0x18181b,
    eyeColor: 0x1f1916,
  },
  {
    id: "child_girl",
    label: "Daughter (Age 6–12) — The Dreamer",
    title: "The Dreamer",
    ageGroup: "6–12 yrs",
    gender: "Female",
    imageUrl: "/characters/daughter.png",
    scale: 0.78,
    shirt: 0xf48fb1,
    pants: 0xf48fb1,
    hair: 0x221612,
    skin: 0xf0be9c,
    shoes: 0xf9a8d4,
    eyeColor: 0x261c17,
  },
  {
    id: "senior_male",
    label: "Grandfather (Age 65+) — The Wise Guide",
    title: "The Wise Guide",
    ageGroup: "65+ yrs",
    gender: "Male",
    imageUrl: "/characters/grandfather.png",
    scale: 1.08,
    shirt: 0xf4e8d1,
    pants: 0xf8f6f0,
    hair: 0xe2e8f0,
    skin: 0xe3ac89,
    shoes: 0x7c533c,
    eyeColor: 0x2b221e,
  },
  {
    id: "senior_female",
    label: "Grandmother (Age 60+) — The Caregiver",
    title: "The Caregiver",
    ageGroup: "60+ yrs",
    gender: "Female",
    imageUrl: "/characters/grandmother.png",
    scale: 0.96,
    shirt: 0x5b21b6,
    pants: 0x5b21b6,
    hair: 0xdbe2ea,
    skin: 0xe7b291,
    shoes: 0x5b4e48,
    eyeColor: 0x2b221e,
  },
  {
    id: "young_man",
    label: "Uncle (Age 25–35) — The Support",
    title: "The Support",
    ageGroup: "25–35 yrs",
    gender: "Male",
    imageUrl: "/characters/uncle.png",
    scale: 1.04,
    shirt: 0x4d5d43,
    pants: 0x3b5b84,
    hair: 0x1c1917,
    skin: 0xe6ad8a,
    shoes: 0xf8fafc,
    eyeColor: 0x1e1b18,
  },
  {
    id: "young_woman",
    label: "Aunt (Age 25–35) — The Helper",
    title: "The Helper",
    ageGroup: "25–35 yrs",
    gender: "Female",
    imageUrl: "/characters/aunt.png",
    scale: 0.95,
    shirt: 0x155e63,
    pants: 0x155e63,
    hair: 0x231712,
    skin: 0xebb695,
    shoes: 0x5b4e48,
    eyeColor: 0x261c17,
  },
];

export const MODEL_SELECT_OPTIONS = CHARACTER_MODELS.map((m) => ({
  value: m.id,
  label: m.label,
  imageUrl: m.imageUrl,
}));

export function getMemberModelOptions(
  familyId: number,
  targetUserId: number,
  members: Array<{ user_id: number; name: string; role?: string }>
) {
  const claimedByOther = new Map<CharacterModelId, string>();
  members.forEach((m, idx) => {
    if (m.user_id !== targetUserId) {
      const used = getStoredMemberModel(familyId, m.user_id, m.role, idx).id;
      if (!claimedByOther.has(used)) {
        claimedByOther.set(used, m.name.split(" ")[0]);
      }
    }
  });

  return CHARACTER_MODELS.map((m) => {
    const owner = claimedByOther.get(m.id);
    return {
      value: m.id,
      label: m.label,
      imageUrl: m.imageUrl,
      disabled: Boolean(owner),
      badge: owner ? `Selected by ${owner}` : undefined,
    };
  });
}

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
    return index % 2 === 1 ? CHARACTER_MODELS[2] : CHARACTER_MODELS[3];
  }
  if (r.includes("senior") || r.includes("elder") || r.includes("grand")) {
    return index % 2 === 0 ? CHARACTER_MODELS[5] : CHARACTER_MODELS[4];
  }
  if (r.includes("spouse") || r.includes("mother") || r.includes("mom") || r.includes("wife")) {
    return CHARACTER_MODELS[1];
  }
  if (r.includes("caregiver") || r.includes("aunt")) return CHARACTER_MODELS[7];
  if (r.includes("uncle")) return CHARACTER_MODELS[6];
  return CHARACTER_MODELS[index % CHARACTER_MODELS.length];
}

export function setStoredMemberModel(familyId: number, userId: number, modelId: CharacterModelId) {
  localStorage.setItem(`homesync_char_model_${familyId}_${userId}`, modelId);
}

const textureLoader = new THREE.TextureLoader();
const textureCache = new Map<string, THREE.Texture>();

function getCharacterTexture(url: string, onSize?: (aspect: number) => void): THREE.Texture {
  const existing = textureCache.get(url);
  if (existing) {
    const img = existing.image as HTMLImageElement | undefined;
    if (img && img.width && img.height && onSize) {
      onSize(img.width / img.height);
    }
    return existing;
  }

  const tex = textureLoader.load(url, (loaded) => {
    const img = loaded.image as HTMLImageElement | undefined;
    if (img && img.width && img.height && onSize) {
      onSize(img.width / img.height);
    }
  });
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  textureCache.set(url, tex);
  return tex;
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

  // Soft studio contact shadow directly on the map surface
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.28, 32),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34 })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.004;
  group.add(shadowDisc);

  // Subtle metallic gold studio pedestal trim
  const pedestalRing = new THREE.Mesh(
    new THREE.RingGeometry(0.22, 0.27, 36),
    new THREE.MeshStandardMaterial({
      color: 0xd4a853,
      metalness: 0.55,
      roughness: 0.35,
      side: THREE.DoubleSide,
    })
  );
  pedestalRing.rotation.x = -Math.PI / 2;
  pedestalRing.position.y = 0.009;
  group.add(pedestalRing);

  // Live GPS Status Halo Ring (Green = Active Live GPS, Slate = Location Off)
  const locRing = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.33, 36),
    new THREE.MeshBasicMaterial({
      color: locationActive ? 0x10b981 : 0x94a3b8,
      transparent: true,
      opacity: locationActive ? 0.94 : 0.45,
      side: THREE.DoubleSide,
    })
  );
  locRing.rotation.x = -Math.PI / 2;
  locRing.position.y = 0.007;
  group.add(locRing);

  // Crisp Pixar 3D Character Standee Mesh (exact artwork from user sheet)
  const standHeight = 1.24;
  const geom = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.MeshBasicMaterial({
    transparent: true,
    alphaTest: 0.08,
    side: THREE.DoubleSide,
    depthWrite: true,
  });

  const charMesh = new THREE.Mesh(geom, mat);
  charMesh.scale.set(standHeight * 0.46, standHeight, 1);
  charMesh.position.set(0, standHeight / 2 + 0.02, 0.01);

  const tex = getCharacterTexture(cfg.imageUrl, (aspect) => {
    charMesh.scale.set(standHeight * aspect, standHeight, 1);
  });
  mat.map = tex;
  mat.needsUpdate = true;

  const headGroup = new THREE.Group();
  headGroup.add(charMesh);
  group.add(headGroup);

  // Lightweight stub pivots to preserve subtle parallax sway API cleanly
  const eyesGroup = new THREE.Group();
  const rightArmPivot = new THREE.Group();

  group.scale.setScalar(cfg.scale);

  return { group, headGroup, eyesGroup, rightArmPivot };
}

export function buildArchitecturalHome(): THREE.Group {
  const home = new THREE.Group();

  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.6, 0.06, 32),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 })
  );
  pad.position.y = 0.03;
  home.add(pad);

  const walls = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.44, 0.54),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 })
  );
  walls.position.y = 0.28;
  walls.castShadow = true;
  home.add(walls);

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(0.56, 0.34, 4),
    new THREE.MeshStandardMaterial({ color: 0xe05a47, roughness: 0.5 })
  );
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 0.67;
  home.add(roof);

  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.22, 0.09),
    new THREE.MeshStandardMaterial({ color: 0xb94637, roughness: 0.6 })
  );
  chimney.position.set(0.18, 0.72, -0.1);
  home.add(chimney);

  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.24, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x7c533c, roughness: 0.6 })
  );
  door.position.set(0, 0.18, 0.275);
  home.add(door);

  const winMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  [-0.2, 0.2].forEach((wx) => {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.03), winMat);
    win.position.set(wx, 0.31, 0.275);
    home.add(win);
  });

  return home;
}
