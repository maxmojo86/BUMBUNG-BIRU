import { StaffRole } from '../sim/types';

export type SpriteSheetId =
  | 'staff'
  | 'patients_a'
  | 'patients_b'
  | 'recovered'
  | 'patient_bench'
  | 'dialogue_staff_heads'
  | 'dialogue_patient_heads'
  | 'dialogue_recovered_heads'
  | 'dialogue_recovered_bodies';

export type StaffSpriteRowId = 'mo_nadia' | 'clerk' | 'nurse' | 'pharmacist' | 'general';

export type MaladyId =
  | 'bayang_tertinggal'
  | 'otot_onomatopia'
  | 'pipi_belon'
  | 'sendi_tanah_liat'
  | 'demam_piksel'
  | 'hujan_peribadi';

export type ModularRowId = StaffSpriteRowId | MaladyId;

export type EffectAnchor = 'ground' | 'overhead' | 'mouth' | 'elbow' | 'shoulder' | 'torso' | 'hand';

export interface HeadFrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
  // Neck attachment point relative to head frame top-left
  attachX: number;
  attachY: number;
}

export interface BodyFrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
  // Ground contact point relative to body frame top-left
  footX: number;
  footY: number;
  // Neck peg attachment point relative to body frame top-left
  neckX: number;
  neckY: number;
}

export interface PropFrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
  anchor: EffectAnchor;
  targetHeightPx: number;
  offsetX: number;
  offsetY: number;
  // Skip when the prop is already baked into the body art (e.g. Demam Piksel's satchel)
  skipBecauseBaked?: boolean;
  // Staff tools render during active work/mopping; patient props only when explicitly appropriate
  onlyDuringWork?: boolean;
  showOnPatientBody?: boolean;
}

export interface EffectFrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
  anchor: EffectAnchor;
  targetWidthPx: number;
  offsetX: number;
  offsetY: number;
}

export interface ModularRowManifest {
  id: ModularRowId;
  sheet: 'staff' | 'patients_a' | 'patients_b';
  label: string;
  pixelArt: boolean;
  // Target rendered heights in canvas pixels at zoom=1
  targetBodyHeightPx: number;
  targetHeadHeightPx: number;
  // Head nudge in pixels at zoom=1 to seat collar/chin cleanly over the neck peg
  headSeatOffsetY: number;
  headFront: HeadFrameRect;
  headRear: HeadFrameRect;
  bodyStandFront: BodyFrameRect;
  bodyStandRear: BodyFrameRect;
  bodyStrideFront: BodyFrameRect;
  bodyStrideRear: BodyFrameRect;
  accessory: PropFrameRect;
  effect: EffectFrameRect;
  // Normalized anchors relative to body (rx from footX, ry up from footY as fraction of body height)
  anchors: {
    hand: { rx: number; ry: number };
    elbow: { rx: number; ry: number };
    shoulder: { rx: number; ry: number };
    torso: { rx: number; ry: number };
  };
}

export interface RecoveredFrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
  footX: number;
  footY: number;
}

export interface RecoveredRowManifest {
  id: MaladyId;
  sheet: 'recovered';
  label: string;
  targetHeightPx: number;
  pixelArt: boolean;
  // Columns: 0-1 front walk, 2-3 rear walk, 4-5 idle & blink, 6 discharge slip, 7 wave goodbye
  walkFrontIndices: [number, number];
  walkRearIndices: [number, number];
  idleIndex: number;
  blinkIndex: number;
  dischargeSlipIndex: number;
  waveIndex: number;
  frames: RecoveredFrameRect[];
}

export const SPRITE_SHEET_URLS: Record<SpriteSheetId, string> = {
  staff: '/assets/aistudio/Bumbung_Biru_Medical_Staff_Sprite_Atlas-1_8cf7ed98.png',
  patients_a: '/assets/aistudio/Three-style_modular_patient_sprite_atlas-2_538e0ed0.png',
  patients_b: '/assets/aistudio/Bumbung_Biru_Modular_Patient_Sprite_Atlas-3_d66b3d2b.png',
  recovered: '/assets/aistudio/Bumbung_Biru_Recovered_Patient_Sprite_Atlas_08f2e97f.png',
  patient_bench: '/assets/aistudio/Bumbung_Biru_modular_patient_sprite_atlas_ec6b32c0.png',
  dialogue_staff_heads: '/assets/dialogue-heads/staff_heads.png',
  dialogue_patient_heads: '/assets/dialogue-heads/patient_heads.png',
  dialogue_recovered_heads: '/assets/dialogue-heads/recovered_heads.png',
  dialogue_recovered_bodies: '/assets/dialogue-heads/recovered_bodies.png',
};

export const SPRITE_SHEET_DIMS: Record<SpriteSheetId, { w: number; h: number }> = {
  staff: { w: 1774, h: 887 },
  patients_a: { w: 1774, h: 887 },
  patients_b: { w: 2172, h: 724 },
  recovered: { w: 1448, h: 1086 },
  patient_bench: { w: 1536, h: 1024 },
  dialogue_staff_heads: { w: 864, h: 864 },
  dialogue_patient_heads: { w: 864, h: 864 },
  dialogue_recovered_heads: { w: 864, h: 864 },
  dialogue_recovered_bodies: { w: 1024, h: 1152 },
};

export const SHEET_NEEDS_WHITE_MATTE_CLEAN: Record<SpriteSheetId, boolean> = {
  staff: false,
  patients_a: true,
  patients_b: true,
  recovered: false,
  patient_bench: false,
  dialogue_staff_heads: false,
  dialogue_patient_heads: false,
  dialogue_recovered_heads: false,
  dialogue_recovered_bodies: false,
};

export const STAFF_ROLE_TO_ROW: Record<StaffRole, StaffSpriteRowId> = {
  mo: 'mo_nadia',
  clerk: 'clerk',
  nurse: 'nurse',
  pharmacist: 'pharmacist',
  general: 'general',
};

export const ALL_MALADIES: readonly MaladyId[] = [
  'bayang_tertinggal',
  'otot_onomatopia',
  'pipi_belon',
  'sendi_tanah_liat',
  'demam_piksel',
  'hujan_peribadi',
] as const;

export const MALADY_META: Record<MaladyId, { name: string; shortDesc: string; styleLabel: string }> = {
  bayang_tertinggal: {
    name: 'Bayang Tertinggal',
    shortDesc: 'Bayang dakwat gelap mengekori di belakang kaki',
    styleLabel: 'Manga Dakwat',
  },
  otot_onomatopia: {
    name: 'Otot Onomatopia',
    shortDesc: 'Sendi dan otot meletup dengan percikan komik',
    styleLabel: 'Komik Aksi',
  },
  pipi_belon: {
    name: 'Pipi Belon',
    shortDesc: 'Pipi menggelembung dengan hembusan lembut',
    styleLabel: 'Ilustrasi 3D Lembut',
  },
  sendi_tanah_liat: {
    name: 'Sendi Tanah Liat',
    shortDesc: 'Siku dan sendi tanah liat berbunyi lentur',
    styleLabel: 'Tanah Liat',
  },
  demam_piksel: {
    name: 'Demam Piksel',
    shortDesc: 'Bersin dan zarah berpiksel tajam',
    styleLabel: 'Seni Piksel',
  },
  hujan_peribadi: {
    name: 'Hujan Peribadi',
    shortDesc: 'Awan hujan cat air merintik di atas kepala',
    styleLabel: 'Cat Air',
  },
};

function hRect(x: number, y: number, w: number, h: number, attachX: number, attachY: number): HeadFrameRect {
  return { x, y, w, h, attachX, attachY };
}

function bRect(
  x: number,
  y: number,
  w: number,
  h: number,
  footX: number,
  footY: number,
  neckX: number,
  neckY: number
): BodyFrameRect {
  return { x, y, w, h, footX, footY, neckX, neckY };
}

function rFrames(raw: Array<[number, number, number, number, number, number]>): RecoveredFrameRect[] {
  return raw.map(([x, y, w, h, footX, footY]) => ({ x, y, w, h, footX, footY }));
}

// Explicit source rectangles & anchors measured directly from the 4 new PNG atlases (0 overlapping valleys).
export const MODULAR_ROWS: Record<ModularRowId, ModularRowManifest> = {
  // === MODULAR STAFF (1774x887) ===
  mo_nadia: {
    id: 'mo_nadia',
    sheet: 'staff',
    label: 'Pegawai Perubatan (MO)',
    pixelArt: false,
    targetBodyHeightPx: 32,
    targetHeadHeightPx: 27,
    headSeatOffsetY: 3.5,
    headFront: hRect(44, 14, 182, 189, 91, 166),
    headRear: hRect(296, 13, 163, 188, 72, 165),
    bodyStandFront: bRect(539, 4, 121, 191, 63, 188, 62, 14),
    bodyStandRear: bRect(755, 6, 123, 186, 63, 183, 62, 14),
    bodyStrideFront: bRect(967, 4, 144, 191, 91, 188, 73, 14),
    bodyStrideRear: bRect(1192, 6, 137, 188, 44, 185, 68, 14),
    accessory: {
      x: 1414,
      y: 41,
      w: 117,
      h: 136,
      anchor: 'hand',
      targetHeightPx: 14,
      offsetX: 6,
      offsetY: -2,
      onlyDuringWork: true,
    },
    effect: {
      x: 1576,
      y: 62,
      w: 157,
      h: 103,
      anchor: 'hand',
      targetWidthPx: 19,
      offsetX: 11,
      offsetY: -8,
    },
    anchors: {
      hand: { rx: 0.34, ry: 0.50 },
      elbow: { rx: 0.32, ry: 0.62 },
      shoulder: { rx: 0.28, ry: 0.78 },
      torso: { rx: 0.14, ry: 0.62 },
    },
  },

  clerk: {
    id: 'clerk',
    sheet: 'staff',
    label: 'Kerani Pendaftaran',
    pixelArt: false,
    targetBodyHeightPx: 32,
    targetHeadHeightPx: 26,
    headSeatOffsetY: 3.0,
    headFront: hRect(29, 210, 202, 176, 118, 155),
    headRear: hRect(292, 210, 167, 171, 75, 150),
    bodyStandFront: bRect(534, 205, 116, 184, 60, 181, 60, 14),
    bodyStandRear: bRect(751, 206, 120, 181, 62, 178, 59, 14),
    bodyStrideFront: bRect(960, 205, 145, 183, 89, 180, 73, 14),
    bodyStrideRear: bRect(1186, 207, 136, 181, 41, 178, 67, 14),
    accessory: {
      x: 1407,
      y: 235,
      w: 116,
      h: 135,
      anchor: 'hand',
      targetHeightPx: 14,
      offsetX: 7,
      offsetY: -1,
      onlyDuringWork: true,
    },
    effect: {
      x: 1574,
      y: 230,
      w: 166,
      h: 142,
      anchor: 'hand',
      targetWidthPx: 20,
      offsetX: 12,
      offsetY: -10,
    },
    anchors: {
      hand: { rx: 0.34, ry: 0.50 },
      elbow: { rx: 0.32, ry: 0.62 },
      shoulder: { rx: 0.28, ry: 0.78 },
      torso: { rx: 0.14, ry: 0.62 },
    },
  },

  nurse: {
    id: 'nurse',
    sheet: 'staff',
    label: 'Jururawat',
    pixelArt: false,
    targetBodyHeightPx: 32,
    targetHeadHeightPx: 26,
    headSeatOffsetY: 3.0,
    headFront: hRect(41, 394, 188, 171, 112, 150),
    headRear: hRect(297, 395, 162, 163, 82, 143),
    bodyStandFront: bRect(534, 395, 113, 171, 58, 168, 59, 13),
    bodyStandRear: bRect(752, 396, 114, 168, 58, 165, 56, 13),
    bodyStrideFront: bRect(963, 396, 140, 170, 86, 167, 70, 13),
    bodyStrideRear: bRect(1189, 397, 133, 166, 43, 163, 62, 12),
    accessory: {
      x: 1387,
      y: 414,
      w: 142,
      h: 144,
      anchor: 'hand',
      targetHeightPx: 15,
      offsetX: 7,
      offsetY: -1,
      onlyDuringWork: true,
    },
    effect: {
      x: 1601,
      y: 417,
      w: 133,
      h: 125,
      anchor: 'hand',
      targetWidthPx: 18,
      offsetX: 12,
      offsetY: -10,
    },
    anchors: {
      hand: { rx: 0.34, ry: 0.50 },
      elbow: { rx: 0.32, ry: 0.62 },
      shoulder: { rx: 0.28, ry: 0.78 },
      torso: { rx: 0.14, ry: 0.62 },
    },
  },

  pharmacist: {
    id: 'pharmacist',
    sheet: 'staff',
    label: 'Pegawai Farmasi',
    pixelArt: false,
    targetBodyHeightPx: 32,
    targetHeadHeightPx: 26,
    headSeatOffsetY: 3.0,
    headFront: hRect(35, 569, 193, 161, 109, 142),
    headRear: hRect(279, 571, 180, 152, 97, 134),
    bodyStandFront: bRect(529, 571, 119, 159, 60, 156, 61, 12),
    bodyStandRear: bRect(750, 572, 118, 155, 60, 152, 58, 12),
    bodyStrideFront: bRect(952, 572, 147, 160, 89, 157, 76, 12),
    bodyStrideRear: bRect(1178, 574, 132, 158, 36, 155, 65, 12),
    accessory: {
      x: 1383,
      y: 580,
      w: 125,
      h: 142,
      anchor: 'hand',
      targetHeightPx: 15,
      offsetX: 7,
      offsetY: 0,
      onlyDuringWork: true,
    },
    effect: {
      x: 1570,
      y: 590,
      w: 156,
      h: 123,
      anchor: 'hand',
      targetWidthPx: 19,
      offsetX: 11,
      offsetY: -10,
    },
    anchors: {
      hand: { rx: 0.34, ry: 0.50 },
      elbow: { rx: 0.32, ry: 0.62 },
      shoulder: { rx: 0.28, ry: 0.78 },
      torso: { rx: 0.14, ry: 0.62 },
    },
  },

  general: {
    id: 'general',
    sheet: 'staff',
    label: 'Pekerja Am',
    pixelArt: false,
    targetBodyHeightPx: 32,
    targetHeadHeightPx: 25,
    headSeatOffsetY: 3.0,
    headFront: hRect(43, 734, 188, 153, 99, 135),
    headRear: hRect(279, 735, 180, 152, 84, 134),
    bodyStandFront: bRect(531, 734, 111, 153, 55, 150, 57, 11),
    bodyStandRear: bRect(747, 733, 114, 152, 58, 149, 56, 11),
    bodyStrideFront: bRect(953, 734, 141, 153, 92, 150, 72, 11),
    bodyStrideRear: bRect(1172, 738, 129, 147, 36, 144, 65, 11),
    accessory: {
      x: 1374,
      y: 733,
      w: 132,
      h: 154,
      anchor: 'hand',
      targetHeightPx: 26,
      offsetX: 9,
      offsetY: 7,
      onlyDuringWork: true,
    },
    effect: {
      x: 1561,
      y: 758,
      w: 160,
      h: 109,
      anchor: 'ground',
      targetWidthPx: 24,
      offsetX: 10,
      offsetY: -2,
    },
    anchors: {
      hand: { rx: 0.35, ry: 0.48 },
      elbow: { rx: 0.32, ry: 0.62 },
      shoulder: { rx: 0.28, ry: 0.78 },
      torso: { rx: 0.14, ry: 0.62 },
    },
  },

  // === MODULAR PATIENTS A (1774x887) ===
  bayang_tertinggal: {
    id: 'bayang_tertinggal',
    sheet: 'patients_a',
    label: 'Bayang Tertinggal',
    pixelArt: false,
    targetBodyHeightPx: 33,
    targetHeadHeightPx: 27,
    headSeatOffsetY: 3.5,
    headFront: hRect(6, 31, 231, 265, 116, 224),
    headRear: hRect(255, 32, 212, 264, 102, 222),
    bodyStandFront: bRect(515, 6, 131, 290, 69, 287, 69, 18),
    bodyStandRear: bRect(729, 9, 127, 287, 67, 284, 66, 18),
    bodyStrideFront: bRect(938, 10, 159, 286, 99, 283, 89, 18),
    bodyStrideRear: bRect(1169, 9, 160, 287, 63, 284, 91, 18),
    accessory: {
      // IV stand in atlas col 6 — clinical prop, do not float on ordinary walking patients
      x: 1419,
      y: 10,
      w: 98,
      h: 279,
      anchor: 'hand',
      targetHeightPx: 34,
      offsetX: 12,
      offsetY: 0,
      showOnPatientBody: false,
    },
    effect: {
      // Trailing ink shadow streak drawn behind feet on ground
      x: 1560,
      y: 209,
      w: 204,
      h: 75,
      anchor: 'ground',
      targetWidthPx: 36,
      offsetX: -10,
      offsetY: 0,
    },
    anchors: {
      hand: { rx: 0.34, ry: 0.50 },
      elbow: { rx: 0.30, ry: 0.64 },
      shoulder: { rx: 0.24, ry: 0.80 },
      torso: { rx: 0.10, ry: 0.62 },
    },
  },

  otot_onomatopia: {
    id: 'otot_onomatopia',
    sheet: 'patients_a',
    label: 'Otot Onomatopia',
    pixelArt: false,
    targetBodyHeightPx: 36,
    targetHeadHeightPx: 24,
    headSeatOffsetY: 3.0,
    headFront: hRect(0, 321, 248, 258, 120, 224),
    headRear: hRect(250, 321, 222, 241, 110, 210),
    bodyStandFront: bRect(504, 304, 145, 293, 64, 290, 76, 19),
    bodyStandRear: bRect(721, 306, 142, 290, 79, 287, 72, 19),
    bodyStrideFront: bRect(922, 313, 179, 283, 111, 280, 94, 18),
    bodyStrideRear: bRect(1157, 311, 165, 286, 57, 283, 86, 18),
    accessory: {
      // Clipboard in atlas col 6 — clinical prop, skip on walking patients
      x: 1382,
      y: 354,
      w: 149,
      h: 205,
      anchor: 'hand',
      targetHeightPx: 14,
      offsetX: 9,
      offsetY: -2,
      showOnPatientBody: false,
    },
    effect: {
      // Yellow/red comic burst at elbow/shoulder
      x: 1544,
      y: 335,
      w: 229,
      h: 242,
      anchor: 'elbow',
      targetWidthPx: 24,
      offsetX: 7,
      offsetY: -3,
    },
    anchors: {
      hand: { rx: 0.42, ry: 0.50 },
      elbow: { rx: 0.40, ry: 0.64 },
      shoulder: { rx: 0.34, ry: 0.80 },
      torso: { rx: 0.12, ry: 0.64 },
    },
  },

  pipi_belon: {
    id: 'pipi_belon',
    sheet: 'patients_a',
    label: 'Pipi Belon',
    pixelArt: false,
    targetBodyHeightPx: 33,
    targetHeadHeightPx: 27,
    headSeatOffsetY: 3.5,
    headFront: hRect(5, 623, 235, 253, 108, 224),
    headRear: hRect(256, 622, 212, 251, 96, 222),
    bodyStandFront: bRect(507, 607, 135, 274, 68, 271, 69, 17),
    bodyStandRear: bRect(719, 609, 136, 273, 67, 270, 69, 17),
    bodyStrideFront: bRect(920, 611, 174, 269, 97, 266, 91, 17),
    bodyStrideRear: bRect(1159, 614, 160, 270, 35, 267, 90, 17),
    accessory: {
      // Stethoscope in atlas col 6 — medical prop, skip on walking patients
      x: 1385,
      y: 634,
      w: 158,
      h: 222,
      anchor: 'torso',
      targetHeightPx: 14,
      offsetX: 0,
      offsetY: -2,
      showOnPatientBody: false,
    },
    effect: {
      // Pink cheek-puff cloud at mouth
      x: 1578,
      y: 669,
      w: 186,
      h: 141,
      anchor: 'mouth',
      targetWidthPx: 20,
      offsetX: 9,
      offsetY: 1,
    },
    anchors: {
      hand: { rx: 0.34, ry: 0.48 },
      elbow: { rx: 0.32, ry: 0.62 },
      shoulder: { rx: 0.25, ry: 0.78 },
      torso: { rx: 0.10, ry: 0.60 },
    },
  },

  // === MODULAR PATIENTS B (2172x724) ===
  sendi_tanah_liat: {
    id: 'sendi_tanah_liat',
    sheet: 'patients_b',
    label: 'Sendi Tanah Liat',
    pixelArt: false,
    targetBodyHeightPx: 32,
    targetHeadHeightPx: 26,
    headSeatOffsetY: 3.0,
    headFront: hRect(32, 11, 231, 230, 128, 200),
    headRear: hRect(322, 13, 210, 217, 106, 190),
    bodyStandFront: bRect(621, 0, 152, 242, 82, 239, 80, 15),
    bodyStandRear: bRect(894, 0, 154, 241, 70, 238, 79, 15),
    bodyStrideFront: bRect(1140, 0, 199, 241, 104, 238, 100, 15),
    bodyStrideRear: bRect(1416, 0, 182, 241, 80, 238, 97, 15),
    accessory: {
      // Wooden walking cane — held naturally in hand when Sendi Tanah Liat provides the body
      x: 1729,
      y: 11,
      w: 114,
      h: 224,
      anchor: 'hand',
      targetHeightPx: 20,
      offsetX: 6,
      offsetY: 7,
      showOnPatientBody: true,
    },
    effect: {
      // 3 warm clay-yellow pop wedges at elbow
      x: 1968,
      y: 29,
      w: 159,
      h: 192,
      anchor: 'elbow',
      targetWidthPx: 16,
      offsetX: 8,
      offsetY: -2,
    },
    anchors: {
      hand: { rx: 0.36, ry: 0.46 },
      elbow: { rx: 0.34, ry: 0.60 },
      shoulder: { rx: 0.28, ry: 0.78 },
      torso: { rx: 0.12, ry: 0.60 },
    },
  },

  demam_piksel: {
    id: 'demam_piksel',
    sheet: 'patients_b',
    label: 'Demam Piksel',
    pixelArt: true,
    targetBodyHeightPx: 32,
    targetHeadHeightPx: 25,
    headSeatOffsetY: 2.5,
    headFront: hRect(36, 261, 210, 199, 114, 174),
    headRear: hRect(324, 267, 193, 186, 104, 162),
    bodyStandFront: bRect(629, 261, 128, 212, 70, 209, 71, 14),
    bodyStandRear: bRect(891, 258, 138, 215, 71, 212, 75, 14),
    bodyStrideFront: bRect(1155, 261, 154, 210, 101, 207, 83, 14),
    bodyStrideRear: bRect(1428, 261, 157, 212, 67, 209, 80, 14),
    accessory: {
      // Brown satchel is ALREADY baked into Demam Piksel's body poses — skip duplicate overlay!
      x: 1698,
      y: 278,
      w: 149,
      h: 174,
      anchor: 'torso',
      targetHeightPx: 14,
      offsetX: 0,
      offsetY: 0,
      skipBecauseBaked: true,
      showOnPatientBody: false,
    },
    effect: {
      // Crisp pixel-art sneeze cloud
      x: 1955,
      y: 312,
      w: 180,
      h: 112,
      anchor: 'mouth',
      targetWidthPx: 20,
      offsetX: 10,
      offsetY: 1,
    },
    anchors: {
      hand: { rx: 0.34, ry: 0.48 },
      elbow: { rx: 0.30, ry: 0.62 },
      shoulder: { rx: 0.25, ry: 0.78 },
      torso: { rx: 0.16, ry: 0.62 },
    },
  },

  hujan_peribadi: {
    id: 'hujan_peribadi',
    sheet: 'patients_b',
    label: 'Hujan Peribadi',
    pixelArt: false,
    targetBodyHeightPx: 33,
    targetHeadHeightPx: 27,
    headSeatOffsetY: 3.5,
    headFront: hRect(16, 489, 246, 235, 126, 206),
    headRear: hRect(311, 491, 219, 223, 100, 196),
    bodyStandFront: bRect(630, 483, 138, 231, 70, 228, 72, 15),
    bodyStandRear: bRect(899, 484, 148, 229, 73, 226, 74, 15),
    bodyStrideFront: bRect(1149, 486, 175, 225, 85, 222, 84, 15),
    bodyStrideRear: bRect(1415, 483, 166, 230, 89, 227, 88, 15),
    accessory: {
      // Folded blue umbrella — held naturally when Hujan Peribadi provides the body
      x: 1716,
      y: 493,
      w: 104,
      h: 218,
      anchor: 'hand',
      targetHeightPx: 19,
      offsetX: 6,
      offsetY: 6,
      showOnPatientBody: true,
    },
    effect: {
      // Watercolour raincloud with soft blue raindrops floating overhead
      x: 1937,
      y: 496,
      w: 201,
      h: 201,
      anchor: 'overhead',
      targetWidthPx: 28,
      offsetX: 0,
      offsetY: -12,
    },
    anchors: {
      hand: { rx: 0.34, ry: 0.46 },
      elbow: { rx: 0.30, ry: 0.60 },
      shoulder: { rx: 0.24, ry: 0.78 },
      torso: { rx: 0.10, ry: 0.58 },
    },
  },
};

// === NEW RECOVERED PATIENT ATLAS (1448x1086, 6 rows x 8 cols) ===
// Cols 0-1: front 3/4 walk; Cols 2-3: rear 3/4 walk; Cols 4-5: idle & blink; Col 6: discharge slip; Col 7: wave goodbye
export const RECOVERED_ROWS: Record<MaladyId, RecoveredRowManifest> = {
  bayang_tertinggal: {
    id: 'bayang_tertinggal',
    sheet: 'recovered',
    label: 'Bayang Tertinggal (Pulih)',
    targetHeightPx: 54,
    pixelArt: false,
    walkFrontIndices: [0, 1],
    walkRearIndices: [2, 3],
    idleIndex: 4,
    blinkIndex: 5,
    dischargeSlipIndex: 6,
    waveIndex: 7,
    frames: rFrames([
      [81, 6, 106, 175, 64, 172],
      [261, 6, 103, 175, 67, 172],
      [443, 5, 99, 176, 41, 173],
      [608, 5, 99, 174, 48, 171],
      [780, 6, 92, 174, 54, 171],
      [937, 6, 92, 174, 54, 171],
      [1100, 7, 95, 174, 57, 171],
      [1262, 6, 111, 174, 54, 171],
    ]),
  },
  otot_onomatopia: {
    id: 'otot_onomatopia',
    sheet: 'recovered',
    label: 'Otot Onomatopia (Pulih)',
    targetHeightPx: 55,
    pixelArt: false,
    walkFrontIndices: [0, 1],
    walkRearIndices: [2, 3],
    idleIndex: 4,
    blinkIndex: 5,
    dischargeSlipIndex: 6,
    waveIndex: 7,
    frames: rFrames([
      [85, 183, 104, 180, 63, 177],
      [271, 184, 93, 178, 58, 175],
      [442, 185, 95, 178, 33, 175],
      [609, 185, 92, 177, 39, 174],
      [789, 184, 86, 179, 45, 176],
      [946, 184, 86, 179, 45, 176],
      [1112, 184, 85, 180, 44, 177],
      [1267, 184, 108, 179, 49, 176],
    ]),
  },
  pipi_belon: {
    id: 'pipi_belon',
    sheet: 'recovered',
    label: 'Pipi Belon (Pulih)',
    targetHeightPx: 54,
    pixelArt: false,
    walkFrontIndices: [0, 1],
    walkRearIndices: [2, 3],
    idleIndex: 4,
    blinkIndex: 5,
    dischargeSlipIndex: 6,
    waveIndex: 7,
    frames: rFrames([
      [90, 367, 99, 179, 56, 176],
      [270, 366, 94, 180, 56, 177],
      [438, 368, 99, 178, 40, 175],
      [608, 370, 96, 174, 40, 171],
      [785, 368, 90, 176, 48, 173],
      [943, 368, 90, 176, 48, 173],
      [1104, 369, 94, 176, 52, 173],
      [1267, 368, 108, 177, 51, 174],
    ]),
  },
  sendi_tanah_liat: {
    id: 'sendi_tanah_liat',
    sheet: 'recovered',
    label: 'Sendi Tanah Liat (Pulih)',
    targetHeightPx: 53,
    pixelArt: false,
    walkFrontIndices: [0, 1],
    walkRearIndices: [2, 3],
    idleIndex: 4,
    blinkIndex: 5,
    dischargeSlipIndex: 6,
    waveIndex: 7,
    frames: rFrames([
      [85, 549, 103, 176, 61, 173],
      [271, 550, 93, 175, 51, 172],
      [443, 551, 94, 174, 34, 171],
      [611, 552, 94, 173, 38, 170],
      [781, 552, 93, 172, 55, 169],
      [938, 552, 94, 172, 56, 169],
      [1102, 552, 100, 173, 56, 170],
      [1265, 552, 110, 172, 54, 169],
    ]),
  },
  demam_piksel: {
    id: 'demam_piksel',
    sheet: 'recovered',
    label: 'Demam Piksel (Pulih)',
    targetHeightPx: 53,
    pixelArt: false,
    walkFrontIndices: [0, 1],
    walkRearIndices: [2, 3],
    idleIndex: 4,
    blinkIndex: 5,
    dischargeSlipIndex: 6,
    waveIndex: 7,
    frames: rFrames([
      [86, 727, 95, 178, 57, 175],
      [269, 727, 91, 178, 55, 175],
      [440, 730, 89, 175, 40, 172],
      [614, 732, 86, 173, 34, 170],
      [783, 729, 91, 176, 50, 173],
      [943, 730, 90, 175, 47, 172],
      [1108, 731, 91, 174, 47, 171],
      [1266, 729, 108, 176, 51, 173],
    ]),
  },
  hujan_peribadi: {
    id: 'hujan_peribadi',
    sheet: 'recovered',
    label: 'Hujan Peribadi (Pulih)',
    targetHeightPx: 53,
    pixelArt: false,
    walkFrontIndices: [0, 1],
    walkRearIndices: [2, 3],
    idleIndex: 4,
    blinkIndex: 5,
    dischargeSlipIndex: 6,
    waveIndex: 7,
    frames: rFrames([
      [86, 908, 103, 178, 56, 175],
      [267, 908, 97, 177, 58, 174],
      [435, 909, 102, 177, 42, 174],
      [608, 908, 96, 176, 42, 173],
      [780, 909, 92, 176, 52, 173],
      [939, 909, 92, 176, 53, 173],
      [1101, 909, 97, 176, 54, 173],
      [1262, 909, 112, 176, 55, 173],
    ]),
  },
};

// === SIX-ROW COLLAR & BENCH-POSE ATLAS (1536x1024, 6 rows x 6 cols, transparent RGBA) ===
// Col 0: front collar/yoke, Col 1: rear collar/yoke
// Col 2: front seated body, Col 3: rear seated body
// Col 4: front half-lowered body, Col 5: rear half-lowered body
export interface CollarFrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
  // Center of neck opening relative to collar frame top-left (aligns directly over body neck peg so neck is drawn once)
  neckX: number;
  neckY: number;
}

export interface SeatedBodyFrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
  // Ground contact point relative to frame top-left
  footX: number;
  footY: number;
  // Neck peg attachment point relative to frame top-left
  neckX: number;
  neckY: number;
  // Pelvis/seat contact point relative to frame top-left (aligns to bench seat surface)
  seatX: number;
  seatY: number;
}

export interface PatientBenchRowManifest {
  id: MaladyId;
  sheet: 'patient_bench';
  pixelArt: boolean;
  // Collar sizing & layering relative to body neck anchor at zoom=1
  collarTargetWidthPx: number;
  collarOffsetX: number;
  collarOffsetY: number;
  // Default draw order: garment yokes sit over the torso under foreground headwear/hijab/hair
  collarDrawOrder: 'over_body_under_head';
  // Seated & half-lowered rendered heights in canvas pixels at zoom=1 (preserves torso scale vs standing)
  targetSeatedHeightPx: number;
  targetHalfHeightPx: number;
  collarFront: CollarFrameRect;
  collarRear: CollarFrameRect;
  seatFront: SeatedBodyFrameRect;
  seatRear: SeatedBodyFrameRect;
  halfFront: SeatedBodyFrameRect;
  halfRear: SeatedBodyFrameRect;
}

function cRect(x: number, y: number, w: number, h: number, neckX: number, neckY: number): CollarFrameRect {
  return { x, y, w, h, neckX, neckY };
}

function sbRect(
  x: number,
  y: number,
  w: number,
  h: number,
  footX: number,
  footY: number,
  neckX: number,
  neckY: number,
  seatX: number,
  seatY: number
): SeatedBodyFrameRect {
  return { x, y, w, h, footX, footY, neckX, neckY, seatX, seatY };
}

export const PATIENT_BENCH_ROWS: Record<MaladyId, PatientBenchRowManifest> = {
  bayang_tertinggal: {
    id: 'bayang_tertinggal',
    sheet: 'patient_bench',
    pixelArt: false,
    collarTargetWidthPx: 14.2,
    collarOffsetX: 0,
    collarOffsetY: 0.4,
    collarDrawOrder: 'over_body_under_head',
    targetSeatedHeightPx: 26.2,
    targetHalfHeightPx: 28.4,
    collarFront: cRect(64, 63, 164, 85, 81, 15),
    collarRear: cRect(318, 62, 163, 87, 84, 16),
    seatFront: sbRect(588, 14, 133, 178, 91, 176, 46, 12, 47, 121),
    seatRear: sbRect(841, 14, 118, 174, 89, 172, 50, 11, 45, 118),
    halfFront: sbRect(1084, 14, 123, 179, 60, 177, 73, 12, 47, 116),
    halfRear: sbRect(1341, 14, 121, 173, 86, 171, 72, 11, 46, 112),
  },
  otot_onomatopia: {
    id: 'otot_onomatopia',
    sheet: 'patient_bench',
    pixelArt: false,
    collarTargetWidthPx: 17.2,
    collarOffsetX: 0,
    collarOffsetY: 0.4,
    collarDrawOrder: 'over_body_under_head',
    targetSeatedHeightPx: 29.0,
    targetHalfHeightPx: 31.2,
    collarFront: cRect(60, 245, 172, 95, 86, 17),
    collarRear: cRect(314, 248, 171, 93, 88, 17),
    seatFront: sbRect(588, 200, 146, 183, 96, 181, 46, 12, 55, 124),
    seatRear: sbRect(845, 200, 124, 178, 90, 176, 47, 12, 46, 121),
    halfFront: sbRect(1089, 200, 119, 184, 53, 182, 69, 12, 47, 120),
    halfRear: sbRect(1337, 200, 124, 180, 80, 178, 71, 12, 46, 117),
  },
  pipi_belon: {
    id: 'pipi_belon',
    sheet: 'patient_bench',
    pixelArt: false,
    collarTargetWidthPx: 15.2,
    collarOffsetX: 0,
    collarOffsetY: 0.2,
    collarDrawOrder: 'over_body_under_head',
    targetSeatedHeightPx: 26.2,
    targetHalfHeightPx: 28.4,
    collarFront: cRect(63, 436, 166, 90, 86, 16),
    collarRear: cRect(319, 435, 166, 91, 84, 16),
    seatFront: sbRect(587, 391, 137, 176, 98, 174, 42, 11, 48, 120),
    seatRear: sbRect(839, 390, 131, 172, 97, 170, 49, 11, 47, 117),
    // Note: halfFront includes a slightly higher mauve neck wrap, so neckY sits cleanly inside the hijab seat
    halfFront: sbRect(1082, 390, 120, 176, 72, 174, 68, 22, 45, 114),
    halfRear: sbRect(1335, 390, 124, 171, 87, 169, 68, 11, 46, 111),
  },
  sendi_tanah_liat: {
    id: 'sendi_tanah_liat',
    sheet: 'patient_bench',
    pixelArt: false,
    collarTargetWidthPx: 15.4,
    collarOffsetX: 0,
    collarOffsetY: 0.4,
    collarDrawOrder: 'over_body_under_head',
    targetSeatedHeightPx: 26.0,
    targetHalfHeightPx: 28.2,
    collarFront: cRect(66, 602, 160, 91, 79, 16),
    collarRear: cRect(319, 603, 163, 90, 84, 16),
    seatFront: sbRect(590, 574, 132, 162, 90, 160, 43, 11, 48, 110),
    seatRear: sbRect(841, 574, 122, 160, 91, 158, 48, 10, 45, 109),
    halfFront: sbRect(1081, 574, 124, 160, 70, 158, 72, 10, 51, 104),
    halfRear: sbRect(1338, 574, 119, 160, 90, 158, 69, 10, 48, 104),
  },
  demam_piksel: {
    id: 'demam_piksel',
    sheet: 'patient_bench',
    pixelArt: true,
    collarTargetWidthPx: 16.0,
    collarOffsetX: 0,
    collarOffsetY: 0.2,
    collarDrawOrder: 'over_body_under_head',
    targetSeatedHeightPx: 26.4,
    targetHalfHeightPx: 28.4,
    collarFront: cRect(68, 769, 157, 80, 78, 14),
    collarRear: cRect(320, 769, 160, 80, 80, 14),
    seatFront: sbRect(585, 739, 133, 145, 93, 143, 47, 9, 46, 99),
    seatRear: sbRect(840, 744, 118, 136, 90, 134, 45, 9, 44, 92),
    halfFront: sbRect(1086, 739, 112, 145, 50, 143, 59, 9, 41, 94),
    halfRear: sbRect(1339, 742, 116, 139, 81, 137, 62, 9, 43, 90),
  },
  hujan_peribadi: {
    id: 'hujan_peribadi',
    sheet: 'patient_bench',
    pixelArt: false,
    collarTargetWidthPx: 16.6,
    collarOffsetX: 0,
    collarOffsetY: 0.5,
    collarDrawOrder: 'over_body_under_head',
    targetSeatedHeightPx: 26.8,
    targetHalfHeightPx: 28.8,
    collarFront: cRect(63, 907, 166, 104, 81, 19),
    collarRear: cRect(321, 908, 159, 103, 84, 19),
    seatFront: sbRect(584, 890, 132, 134, 92, 132, 46, 9, 49, 91),
    seatRear: sbRect(838, 890, 128, 132, 98, 130, 48, 9, 50, 90),
    halfFront: sbRect(1085, 890, 114, 134, 64, 132, 69, 9, 43, 87),
    halfRear: sbRect(1338, 890, 113, 132, 82, 130, 66, 9, 43, 86),
  },
};

export interface CollarPairAdjustment {
  // Optional hide when the native head/body join is already clean without an extra collar piece
  hide?: boolean;
  offsetX?: number;
  offsetY?: number;
  scaleMult?: number;
  // Fine vertical head seating nudge at zoom=1 so foreground hijab/scarf drapes cleanly over the collar
  headSeatDeltaY?: number;
}

// Per-pair collar placement tuning keyed by `${headId}>${bodyId}`.
// Collars belong to bodyId and sit over the torso under the head (so foreground hijab/scarf/hair drapes over the collar edge).
export const COLLAR_PAIR_ADJUSTMENTS: Partial<Record<string, CollarPairAdjustment>> = {
  // Pipi Belon mauve hijab over clay shirt (Sendi Tanah Liat): sit mauve hijab smoothly down onto the clay shirt collar
  'pipi_belon>sendi_tanah_liat': { offsetY: 0.4, scaleMult: 0.96, headSeatDeltaY: 0.8 },
  // Pipi Belon mauve hijab over cream tunic, red shirt, pixel shirt, or watercolour shawl
  'pipi_belon>bayang_tertinggal': { offsetY: 0.4, scaleMult: 0.94, headSeatDeltaY: 0.7 },
  'pipi_belon>otot_onomatopia': { offsetY: 0.4, scaleMult: 0.98, headSeatDeltaY: 0.7 },
  'pipi_belon>demam_piksel': { offsetY: 0.4, scaleMult: 0.94, headSeatDeltaY: 0.7 },
  'pipi_belon>hujan_peribadi': { offsetY: 0.6, scaleMult: 0.96, headSeatDeltaY: 0.9 },
  // Hujan Peribadi terracotta hooded shawl over Otot or Sendi body: drape shawl over collar cleanly
  'hujan_peribadi>otot_onomatopia': { offsetY: 0.5, scaleMult: 0.95, headSeatDeltaY: 0.6 },
  'hujan_peribadi>sendi_tanah_liat': { offsetY: 0.5, scaleMult: 0.92, headSeatDeltaY: 0.6 },
  // Bayang Tertinggal long ink hair over other outfits
  'bayang_tertinggal>otot_onomatopia': { offsetY: 0.3, scaleMult: 0.98, headSeatDeltaY: 0.4 },
  'bayang_tertinggal>sendi_tanah_liat': { offsetY: 0.3, scaleMult: 0.96, headSeatDeltaY: 0.4 },
  'bayang_tertinggal>demam_piksel': { offsetY: 0.3, scaleMult: 0.94, headSeatDeltaY: 0.4 },
  'bayang_tertinggal>hujan_peribadi': { offsetY: 0.5, scaleMult: 0.96, headSeatDeltaY: 0.5 },
  // Otot Onomatopia head on Sendi clay shirt
  'otot_onomatopia>sendi_tanah_liat': { offsetY: 0.3, scaleMult: 0.98, headSeatDeltaY: 0.4 },
  // Demam Piksel pixel head on Otot, Sendi, or Hujan body
  'demam_piksel>otot_onomatopia': { offsetY: 0.3, scaleMult: 0.98, headSeatDeltaY: 0.4 },
  'demam_piksel>sendi_tanah_liat': { offsetY: 0.3, scaleMult: 0.96, headSeatDeltaY: 0.4 },
  'demam_piksel>hujan_peribadi': { offsetY: 0.5, scaleMult: 0.96, headSeatDeltaY: 0.4 },
};

export function getCollarPairAdjustment(headId: ModularRowId, bodyId: ModularRowId): CollarPairAdjustment {
  // Single-malady characters already have matching native neck/shoulders — hide extra collar to avoid thickening the join
  if (headId === bodyId) return { hide: true };
  return COLLAR_PAIR_ADJUSTMENTS[`${headId}>${bodyId}`] ?? {};
}

export interface MaladyEffectSpec {
  malady: MaladyId;
  anchor: EffectAnchor;
  label: string;
}

export interface KesGabunganPairDef {
  id: string;
  pairLabel: string;
  maladies: [MaladyId, MaladyId];
  headId: MaladyId;
  bodyId: MaladyId;
  recoveredId: MaladyId;
  effects: [MaladyEffectSpec, MaladyEffectSpec];
}

function makeEffectForMalady(malady: MaladyId, headId: MaladyId, otherMalady?: MaladyId): MaladyEffectSpec {
  switch (malady) {
    case 'bayang_tertinggal':
      return { malady, anchor: 'ground', label: 'Bayang dakwat mengekori' };
    case 'hujan_peribadi':
      return { malady, anchor: 'overhead', label: 'Awan hujan merintik' };
    case 'pipi_belon':
      return { malady, anchor: 'mouth', label: 'Hembusan pipi belon' };
    case 'demam_piksel':
      // If Demam Piksel provides the body while another malady provides the head, emit pixel particles from torso!
      return {
        malady,
        anchor: headId === 'demam_piksel' ? 'mouth' : 'torso',
        label: headId === 'demam_piksel' ? 'Bersin piksel' : 'Zarah piksel dari badan',
      };
    case 'otot_onomatopia':
      // Offset to shoulder if paired with Sendi Tanah Liat so both limb pops read cleanly
      return {
        malady,
        anchor: otherMalady === 'sendi_tanah_liat' ? 'shoulder' : 'elbow',
        label: 'Letupan sendi komik',
      };
    case 'sendi_tanah_liat':
      return { malady, anchor: 'elbow', label: 'Siku tanah liat lentur' };
  }
}

function makePair(
  pairLabel: string,
  a: MaladyId,
  b: MaladyId,
  headId: MaladyId,
  bodyId: MaladyId
): KesGabunganPairDef {
  const sortedKey = [a, b].sort().join('+');
  return {
    id: sortedKey,
    pairLabel,
    maladies: [a, b],
    headId,
    bodyId,
    recoveredId: headId,
    effects: [
      makeEffectForMalady(headId, headId, bodyId),
      makeEffectForMalady(bodyId, headId, headId),
    ],
  };
}

// Explicit 15-pair Kes Gabungan table — unordered pair key, fixed HEAD and BODY assignments!
export const KES_GABUNGAN_PAIRS: readonly KesGabunganPairDef[] = [
  makePair('BAYANG + OTOT', 'bayang_tertinggal', 'otot_onomatopia', 'bayang_tertinggal', 'otot_onomatopia'),
  makePair('BAYANG + PIPI', 'bayang_tertinggal', 'pipi_belon', 'pipi_belon', 'bayang_tertinggal'),
  makePair('BAYANG + SENDI', 'bayang_tertinggal', 'sendi_tanah_liat', 'bayang_tertinggal', 'sendi_tanah_liat'),
  makePair('BAYANG + PIKSEL', 'bayang_tertinggal', 'demam_piksel', 'bayang_tertinggal', 'demam_piksel'),
  makePair('BAYANG + HUJAN', 'bayang_tertinggal', 'hujan_peribadi', 'bayang_tertinggal', 'hujan_peribadi'),
  makePair('OTOT + PIPI', 'otot_onomatopia', 'pipi_belon', 'pipi_belon', 'otot_onomatopia'),
  makePair('OTOT + SENDI', 'otot_onomatopia', 'sendi_tanah_liat', 'otot_onomatopia', 'sendi_tanah_liat'),
  makePair('OTOT + PIKSEL', 'otot_onomatopia', 'demam_piksel', 'demam_piksel', 'otot_onomatopia'),
  makePair('OTOT + HUJAN', 'otot_onomatopia', 'hujan_peribadi', 'hujan_peribadi', 'otot_onomatopia'),
  makePair('PIPI + SENDI', 'pipi_belon', 'sendi_tanah_liat', 'pipi_belon', 'sendi_tanah_liat'),
  makePair('PIPI + PIKSEL', 'pipi_belon', 'demam_piksel', 'pipi_belon', 'demam_piksel'),
  makePair('PIPI + HUJAN', 'pipi_belon', 'hujan_peribadi', 'pipi_belon', 'hujan_peribadi'),
  makePair('SENDI + PIKSEL', 'sendi_tanah_liat', 'demam_piksel', 'demam_piksel', 'sendi_tanah_liat'),
  makePair('SENDI + HUJAN', 'sendi_tanah_liat', 'hujan_peribadi', 'hujan_peribadi', 'sendi_tanah_liat'),
  makePair('PIKSEL + HUJAN', 'demam_piksel', 'hujan_peribadi', 'demam_piksel', 'hujan_peribadi'),
];

const PAIR_LOOKUP = new Map<string, KesGabunganPairDef>(
  KES_GABUNGAN_PAIRS.map((p) => [p.id, p])
);

export function getUnorderedPairKey(a: MaladyId, b: MaladyId): string {
  return [a, b].sort().join('+');
}

export function resolveKesGabunganPair(a: MaladyId, b: MaladyId): KesGabunganPairDef {
  const key = getUnorderedPairKey(a, b);
  const found = PAIR_LOOKUP.get(key);
  if (!found) {
    throw new Error(`Unsupported Kes Gabungan pair: ${a} + ${b}`);
  }
  return found;
}
