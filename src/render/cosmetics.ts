import { Patient, StaffMember } from '../sim/types';
import { DIALOGUE_HEAD_MANIFEST, StaffDialogueHeadId } from './dialogueHeadManifest';
import {
  ALL_MALADIES,
  KES_GABUNGAN_PAIRS,
  KesGabunganPairDef,
  MALADY_META,
  MaladyEffectSpec,
  MaladyId,
  MODULAR_ROWS,
  resolveKesGabunganPair,
  STAFF_ROLE_TO_ROW,
  StaffSpriteRowId,
} from './spriteManifest';

// Pure deterministic cosmetic hash (FNV-1a 32-bit) completely isolated from SimState.rngState!
export function cosmeticHash(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export interface ClothingRecolourSpec {
  id: string;
  mode: 'none' | 'blue_teal_shift' | 'warm_garment_shift' | 'scrubs_shift';
  hueDelta: number;
  satScale: number;
  lightDelta: number;
}

export interface ResolvedStaffAppearance {
  agentId: string;
  headId: StaffSpriteRowId;
  dialogueHeadId: StaffDialogueHeadId;
  bodyId: StaffSpriteRowId;
  effectIds: StaffSpriteRowId[];
  accessoryIds: StaffSpriteRowId[];
  isSignatureNadia: boolean;
  clothingRecolour: ClothingRecolourSpec;
  actionPhaseOffsetSec: number;
}

export interface ResolvedPatientAppearance {
  agentId: string;
  isCombined: boolean;
  pairId: string | null;
  pairLabel: string | null;
  maladies: MaladyId[];
  maladyNames: string[];
  headId: MaladyId;
  bodyId: MaladyId;
  // Always equals headId for every patient (single-malady and Kes Gabungan alike)
  recoveredId: MaladyId;
  effectIds: MaladyId[];
  accessoryIds: MaladyId[];
  effects: MaladyEffectSpec[];
  clothingRecolour: ClothingRecolourSpec;
  blinkOffsetSec: number;
  blinkPeriodSec: number;
  actionOffsetSec: number;
}

// Legacy alias kept for readability
export type StaffCosmeticProfile = ResolvedStaffAppearance;
export type PatientCosmeticProfile = ResolvedPatientAppearance;

const NO_RECOLOUR: ClothingRecolourSpec = {
  id: 'base',
  mode: 'none',
  hueDelta: 0,
  satScale: 1,
  lightDelta: 0,
};

const STAFF_RECOLOUR_PALETTES: readonly ClothingRecolourSpec[] = [
  NO_RECOLOUR,
  { id: 'cobalt_alt', mode: 'scrubs_shift', hueDelta: 26, satScale: 1.05, lightDelta: -0.04 },
  { id: 'sage_alt', mode: 'scrubs_shift', hueDelta: -24, satScale: 0.9, lightDelta: 0.02 },
  { id: 'indigo_alt', mode: 'blue_teal_shift', hueDelta: 34, satScale: 0.95, lightDelta: -0.05 },
  { id: 'slate_alt', mode: 'blue_teal_shift', hueDelta: -18, satScale: 0.72, lightDelta: -0.03 },
];

const PATIENT_RECOLOUR_PALETTES: readonly ClothingRecolourSpec[] = [
  NO_RECOLOUR,
  { id: 'warm_a', mode: 'warm_garment_shift', hueDelta: 24, satScale: 1.04, lightDelta: -0.02 },
  { id: 'warm_b', mode: 'warm_garment_shift', hueDelta: -28, satScale: 0.96, lightDelta: 0.02 },
  { id: 'cool_a', mode: 'blue_teal_shift', hueDelta: 20, satScale: 1.03, lightDelta: -0.02 },
];

const SINGLE_MALADY_EFFECTS: Record<MaladyId, MaladyEffectSpec> = {
  bayang_tertinggal: { malady: 'bayang_tertinggal', anchor: 'ground', label: 'Bayang dakwat mengekori' },
  otot_onomatopia: { malady: 'otot_onomatopia', anchor: 'elbow', label: 'Letupan sendi komik' },
  pipi_belon: { malady: 'pipi_belon', anchor: 'mouth', label: 'Hembusan pipi belon' },
  sendi_tanah_liat: { malady: 'sendi_tanah_liat', anchor: 'elbow', label: 'Siku tanah liat lentur' },
  demam_piksel: { malady: 'demam_piksel', anchor: 'mouth', label: 'Bersin piksel' },
  hujan_peribadi: { malady: 'hujan_peribadi', anchor: 'overhead', label: 'Awan hujan merintik' },
};

// Resolved-once caches so Canvas renderer and Patient Inspector ALWAYS read identical appearance data.
const staffAppearanceCache = new Map<string, ResolvedStaffAppearance>();
const patientAppearanceCache = new Map<string, ResolvedPatientAppearance>();

export function clearResolvedAppearanceCache(): void {
  staffAppearanceCache.clear();
  patientAppearanceCache.clear();
}

// Only confirmed successful treatment/discharge switches a patient to the recovered atlas.
// Generic exiting (referred, left, unresolved) or incomplete Kes Gabungan treatment MUST retain symptomatic modular art.
export function isPatientSuccessfullyRecovered(patient: Patient): boolean {
  if (
    patient.outcome !== 'completed' ||
    !patient.outcomeRecorded ||
    (patient.state !== 'exiting' && patient.state !== 'finished')
  ) {
    return false;
  }
  if (patient.treatmentReqs && patient.treatmentReqs.length > 0) {
    return patient.treatmentReqs.every((req) => req.completed);
  }
  return true;
}

export function getDefaultPatientMaladies(seed: number, patientId: string): MaladyId[] {
  const h = cosmeticHash(`patient:${seed}:${patientId}`);
  const numericId = parseInt(patientId.replace(/[^0-9]/g, ''), 10);
  // Guarantee an early single-malady patient (pat_1, pat_3) and an early PIPI+SENDI Kes Gabungan (pat_2)
  // in default Isnin Pagi, with ~20% combined rate across all subsequent patients.
  const forceEarlyCombined = numericId === 2;
  const forceEarlySingle = numericId === 1 || numericId === 3;
  const isCombined = forceEarlyCombined
    ? true
    : forceEarlySingle
    ? false
    : h % 100 < 20;

  if (isCombined) {
    const pair = forceEarlyCombined
      ? resolveKesGabunganPair('pipi_belon', 'sendi_tanah_liat')
      : KES_GABUNGAN_PAIRS[(h >>> 7) % KES_GABUNGAN_PAIRS.length];
    return [pair.maladies[0], pair.maladies[1]];
  }
  const maladyIdx = Number.isFinite(numericId)
    ? (numericId + (h % 6)) % ALL_MALADIES.length
    : h % ALL_MALADIES.length;
  return [ALL_MALADIES[maladyIdx]];
}

export function resolveStaffAppearance(seed: number, staff: StaffMember): ResolvedStaffAppearance {
  const key = `${seed}:${staff.id}:${staff.role}:${staff.isRelief ? 'r' : 's'}:${staff.name}`;
  const cached = staffAppearanceCache.get(key);
  if (cached) return cached;

  const h = cosmeticHash(`staff:${seed}:${staff.id}:${staff.role}`);
  const baseRow = STAFF_ROLE_TO_ROW[staff.role];
  const actionPhaseOffsetSec = ((h >>> 12) % 24) * 0.15;

  let resolved: ResolvedStaffAppearance;

  // Preserve Dr. Nadia's signature teal hijab and untouched artwork
  const overrideHead = DIALOGUE_HEAD_MANIFEST.staffHeadOverrides[staff.id];

  if (staff.name.toLowerCase().includes('nadia')) {
    resolved = {
      agentId: staff.id,
      headId: 'mo_nadia',
      dialogueHeadId: overrideHead ?? 'mo_nadia',
      bodyId: 'mo_nadia',
      effectIds: ['mo_nadia'],
      accessoryIds: ['mo_nadia'],
      isSignatureNadia: true,
      clothingRecolour: NO_RECOLOUR,
      actionPhaseOffsetSec,
    };
  } else if (staff.role === 'mo' && !staff.isRelief) {
    // Starting MO Dr. Faizal (staff_3): distinct mo_faizal expression head on MO white lab-coat body
    resolved = {
      agentId: staff.id,
      headId: 'pharmacist',
      dialogueHeadId: overrideHead ?? 'mo_faizal',
      bodyId: 'mo_nadia',
      effectIds: ['mo_nadia'],
      accessoryIds: ['mo_nadia'],
      isSignatureNadia: false,
      clothingRecolour: { id: 'mo_navy', mode: 'blue_teal_shift', hueDelta: 28, satScale: 0.9, lightDelta: -0.06 },
      actionPhaseOffsetSec,
    };
  } else if (staff.isRelief) {
    if (staff.role === 'nurse') {
      resolved = {
        agentId: staff.id,
        headId: 'nurse',
        dialogueHeadId: overrideHead ?? 'nurse',
        bodyId: 'nurse',
        effectIds: ['nurse'],
        accessoryIds: ['nurse'],
        isSignatureNadia: false,
        clothingRecolour: STAFF_RECOLOUR_PALETTES[1],
        actionPhaseOffsetSec,
      };
    } else if (staff.role === 'clerk') {
      resolved = {
        agentId: staff.id,
        headId: 'pharmacist',
        dialogueHeadId: overrideHead ?? 'pharmacist',
        bodyId: 'clerk',
        effectIds: ['clerk'],
        accessoryIds: ['clerk'],
        isSignatureNadia: false,
        clothingRecolour: STAFF_RECOLOUR_PALETTES[4],
        actionPhaseOffsetSec,
      };
    } else if (staff.role === 'pharmacist') {
      resolved = {
        agentId: staff.id,
        headId: 'clerk',
        dialogueHeadId: overrideHead ?? 'clerk',
        bodyId: 'pharmacist',
        effectIds: ['pharmacist'],
        accessoryIds: ['pharmacist'],
        isSignatureNadia: false,
        clothingRecolour: STAFF_RECOLOUR_PALETTES[2],
        actionPhaseOffsetSec,
      };
    } else if (staff.role === 'general') {
      resolved = {
        agentId: staff.id,
        headId: 'general',
        dialogueHeadId: overrideHead ?? 'general',
        bodyId: 'general',
        effectIds: ['general'],
        accessoryIds: ['general'],
        isSignatureNadia: false,
        clothingRecolour: STAFF_RECOLOUR_PALETTES[2],
        actionPhaseOffsetSec,
      };
    } else {
      resolved = {
        agentId: staff.id,
        headId: baseRow,
        dialogueHeadId: overrideHead ?? baseRow,
        bodyId: baseRow,
        effectIds: [baseRow],
        accessoryIds: [baseRow],
        isSignatureNadia: false,
        clothingRecolour: STAFF_RECOLOUR_PALETTES[3],
        actionPhaseOffsetSec,
      };
    }
  } else {
    resolved = {
      agentId: staff.id,
      headId: baseRow,
      dialogueHeadId: overrideHead ?? baseRow,
      bodyId: baseRow,
      effectIds: [baseRow],
      accessoryIds: [baseRow],
      isSignatureNadia: false,
      clothingRecolour: NO_RECOLOUR,
      actionPhaseOffsetSec,
    };
  }

  staffAppearanceCache.set(key, resolved);
  return resolved;
}

function getBodyAccessories(bodyId: MaladyId): MaladyId[] {
  const acc = MODULAR_ROWS[bodyId].accessory;
  if (acc.skipBecauseBaked || !acc.showOnPatientBody) return [];
  return [bodyId];
}

export function resolvePatientAppearance(
  seed: number,
  patientId: string,
  explicitMaladies?: MaladyId[]
): ResolvedPatientAppearance {
  const explicitKey =
    explicitMaladies && explicitMaladies.length > 0 ? `:${explicitMaladies.join('+')}` : '';
  const key = `${seed}:${patientId}${explicitKey}`;
  const cached = patientAppearanceCache.get(key);
  if (cached) return cached;

  const h = cosmeticHash(`patient:${seed}:${patientId}`);
  const h2 = cosmeticHash(`patient_style:${seed}:${patientId}`);

  const blinkOffsetSec = (h % 41) * 0.13;
  const blinkPeriodSec = 3.4 + ((h >>> 5) % 22) * 0.1;
  const actionOffsetSec = ((h >>> 11) % 30) * 0.25;

  const numericId = parseInt(patientId.replace(/[^0-9]/g, ''), 10);
  const chosenMaladies =
    explicitMaladies && explicitMaladies.length > 0
      ? explicitMaladies
      : getDefaultPatientMaladies(seed, patientId);

  const isCombined = chosenMaladies.length >= 2 && chosenMaladies[0] !== chosenMaladies[1];

  let resolved: ResolvedPatientAppearance;

  if (isCombined) {
    const pair: KesGabunganPairDef = resolveKesGabunganPair(chosenMaladies[0], chosenMaladies[1]);

    resolved = {
      agentId: patientId,
      isCombined: true,
      pairId: pair.id,
      pairLabel: pair.pairLabel,
      maladies: [pair.maladies[0], pair.maladies[1]],
      maladyNames: [MALADY_META[pair.maladies[0]].name, MALADY_META[pair.maladies[1]].name],
      headId: pair.headId,
      bodyId: pair.bodyId,
      recoveredId: pair.headId, // Always equals headId!
      effectIds: [pair.effects[0].malady, pair.effects[1].malady],
      accessoryIds: getBodyAccessories(pair.bodyId),
      effects: [pair.effects[0], pair.effects[1]],
      // Keep Kes Gabungan art palettes pure so both source styles stay unmistakably clear
      clothingRecolour: NO_RECOLOUR,
      blinkOffsetSec,
      blinkPeriodSec,
      actionOffsetSec,
    };
  } else {
    const malady = chosenMaladies[0];

    // Controlled clothing-only recolour for repeat single-malady patients (keep pure on pixel/comic/first arrivals)
    const recolourIdx =
      malady === 'demam_piksel' || malady === 'otot_onomatopia' || numericId <= 4
        ? 0
        : h2 % PATIENT_RECOLOUR_PALETTES.length;

    resolved = {
      agentId: patientId,
      isCombined: false,
      pairId: null,
      pairLabel: null,
      maladies: [malady],
      maladyNames: [MALADY_META[malady].name],
      headId: malady,
      bodyId: malady,
      recoveredId: malady, // Single-malady: headId === bodyId === recoveredId
      effectIds: [malady],
      accessoryIds: getBodyAccessories(malady),
      effects: [SINGLE_MALADY_EFFECTS[malady]],
      clothingRecolour: PATIENT_RECOLOUR_PALETTES[recolourIdx],
      blinkOffsetSec,
      blinkPeriodSec,
      actionOffsetSec,
    };
  }

  patientAppearanceCache.set(key, resolved);
  return resolved;
}

// Backwards-compatible aliases
export const getStaffCosmeticProfile = resolveStaffAppearance;
export const getPatientCosmeticProfile = resolvePatientAppearance;
