import { Direction, Fixture, Patient, Rotation, SimState } from '../sim/types';
import { isPatientSuccessfullyRecovered } from './cosmetics';
import { computeBenchSpritePlacement } from './propSpriteCache';

// Presentation-only visual bench slot assignment & sit/stand choreography.
// NEVER mutates SimState, queue order, tile occupancy, pathing, RNG, or service timing.

export type BenchSitPhase = 'standing' | 'sitting_down' | 'seated' | 'standing_up';
export type BenchVisualBodyStage = 'stand' | 'half' | 'seated';

export interface BenchSlotGeometry {
  benchId: string;
  x: number;
  y: number;
  rotation: Rotation;
  facing: Direction;
  // Whether the bench backrest sits in front of the seated patient (needs post-patient draw pass)
  backrestInFront: boolean;
  // Grid coordinates of the seat surface where the patient's pelvis lands
  seatGx: number;
  seatGy: number;
  // Elevation of the bench seat cushion in pixels at zoom=1
  seatHeightPx: number;
  // Standing position right in front of the seat for smooth stand <-> half <-> seated interpolation
  standGx: number;
  standGy: number;
  // Ground-coordinate depths (gx + gy) for unified isometric painter's sort
  baseDepth: number;
  standDepth: number;
  seatDepth: number;
  backrestDepth: number;
}

export interface PatientBenchVisualState {
  active: boolean;
  benchId: string | null;
  phase: BenchSitPhase;
  bodyStage: BenchVisualBodyStage;
  facing: Direction;
  // World-space anchor for pelvis when seated/half, or floor foot when standing
  seatGx: number;
  seatGy: number;
  seatHeightPx: number;
  standGx: number;
  standGy: number;
  // 0 = standing on floor, 1 = pelvis settled on bench seat
  seatBlend01: number;
  depth: number;
}

interface InternalBenchTracker {
  benchId: string | null;
  lastGeom: BenchSlotGeometry | null;
  phase: BenchSitPhase;
  phaseStartTime: number;
  lastSimX: number;
  lastSimY: number;
}

// Duration of stand -> half-lowered -> seated and reverse seated -> half-lowered -> stand
const SIT_DOWN_DURATION_SEC = 0.45;
const STAND_UP_DURATION_SEC = 0.36;

const benchToPatient = new Map<string, string>();
const patientTrackers = new Map<string, InternalBenchTracker>();

export function resetVisualBenchSeating(): void {
  benchToPatient.clear();
  patientTrackers.clear();
}

export function getBenchSlotGeometry(fixture: Fixture): BenchSlotGeometry {
  const { id, x, y, rotation } = fixture;
  const spritePlacement = computeBenchSpritePlacement(rotation, 1, fixture.kind === 'backrest_bench');
  // Calibrate pelvis height directly from the Waiting Room Row 4 bench_base blue cushion contour
  const frontSeatHeightPx = Math.round((spritePlacement.cushionElevationAtZoom1 - 4.2) * 10) / 10;
  const rearSeatHeightPx = Math.round((spritePlacement.cushionElevationAtZoom1 - 2.0) * 10) / 10;

  switch (rotation) {
    case 0: {
      // Backrest on North edge (behind patient), patient sits facing South (lower-left, mirrored front pose)
      const seatGx = x + 0.50;
      const seatGy = y + 0.44;
      const standGx = x + 0.50;
      const standGy = y + 0.72;
      const seatDepth = seatGx + seatGy;
      const standDepth = standGx + standGy;
      return {
        benchId: id,
        x,
        y,
        rotation,
        facing: 'S',
        backrestInFront: false,
        seatGx,
        seatGy,
        seatHeightPx: frontSeatHeightPx,
        standGx,
        standGy,
        baseDepth: Math.min(seatDepth, standDepth) - 0.04,
        standDepth,
        seatDepth,
        backrestDepth: x + 0.50 + (y + 0.25),
      };
    }
    case 180: {
      // Backrest on South edge (foreground), patient sits facing North (upper-right, rear pose)
      const seatGx = x + 0.50;
      const seatGy = y + 0.56;
      const standGx = x + 0.50;
      const standGy = y + 0.28;
      const seatDepth = seatGx + seatGy;
      const standDepth = standGx + standGy;
      return {
        benchId: id,
        x,
        y,
        rotation,
        facing: 'N',
        backrestInFront: true,
        seatGx,
        seatGy,
        seatHeightPx: rearSeatHeightPx,
        standGx,
        standGy,
        baseDepth: Math.min(seatDepth, standDepth) - 0.04,
        standDepth,
        seatDepth,
        backrestDepth: x + 0.50 + (y + 0.73),
      };
    }
    case 90: {
      // Backrest on East edge (foreground), patient sits facing West (upper-left, mirrored rear pose)
      const seatGx = x + 0.56;
      const seatGy = y + 0.50;
      const standGx = x + 0.28;
      const standGy = y + 0.50;
      const seatDepth = seatGx + seatGy;
      const standDepth = standGx + standGy;
      return {
        benchId: id,
        x,
        y,
        rotation,
        facing: 'W',
        backrestInFront: true,
        seatGx,
        seatGy,
        seatHeightPx: rearSeatHeightPx,
        standGx,
        standGy,
        baseDepth: Math.min(seatDepth, standDepth) - 0.04,
        standDepth,
        seatDepth,
        backrestDepth: x + 0.73 + (y + 0.50),
      };
    }
    case 270: {
      // Backrest on West edge (behind patient), patient sits facing East (lower-right, front pose)
      const seatGx = x + 0.44;
      const seatGy = y + 0.50;
      const standGx = x + 0.72;
      const standGy = y + 0.50;
      const seatDepth = seatGx + seatGy;
      const standDepth = standGx + standGy;
      return {
        benchId: id,
        x,
        y,
        rotation,
        facing: 'E',
        backrestInFront: false,
        seatGx,
        seatGy,
        seatHeightPx: frontSeatHeightPx,
        standGx,
        standGy,
        baseDepth: Math.min(seatDepth, standDepth) - 0.04,
        standDepth,
        seatDepth,
        backrestDepth: x + 0.25 + (y + 0.50),
      };
    }
  }
}

export function getBenchOccupantId(benchId: string): string | null {
  return benchToPatient.get(benchId) ?? null;
}

export function getPatientAssignedBenchId(patientId: string): string | null {
  return patientTrackers.get(patientId)?.benchId ?? null;
}

function isPatientEligibleForBench(patient: Patient): boolean {
  if (patient.state !== 'waiting') return false;
  if (isPatientSuccessfullyRecovered(patient)) return false;
  return true;
}

// Synchronizes presentation-only bench occupancy against current SimState.
// Must be called once per render frame before sorting drawables.
export function syncVisualBenchSeating(state: SimState, animTime: number): void {
  const benchMap = new Map<string, BenchSlotGeometry>();
  for (const f of state.fixtures) {
    if (f.kind === 'bench' || f.kind === 'backrest_bench') {
      benchMap.set(f.id, getBenchSlotGeometry(f));
    }
  }

  const patientMap = new Map<string, Patient>();
  for (const p of state.patients) {
    if (p.state !== 'finished') {
      patientMap.set(p.id, p);
    }
  }

  // 1. Release seats for patients who finished, were called, started walking/exiting, or whose bench vanished
  for (const [benchId, pid] of Array.from(benchToPatient.entries())) {
    const p = patientMap.get(pid);
    const geom = benchMap.get(benchId);
    if (!p || !geom || !isPatientEligibleForBench(p)) {
      benchToPatient.delete(benchId);
      const tr = patientTrackers.get(pid);
      if (tr) {
        tr.benchId = null;
        if (!p || !geom) {
          tr.phase = 'standing';
          tr.lastGeom = null;
        } else {
          // Patient was called! Check if they need to move immediately (walking/exiting or teleported to room useTile)
          const displaced = Math.hypot(p.x - tr.lastSimX, p.y - tr.lastSimY) > 0.25;
          const needsImmediateWalk =
            p.state === 'walking' || p.state === 'exiting' || p.path.length > 0 || displaced;
          if (needsImmediateWalk) {
            // Immediately yield visual rise transition to directional walking / service
            tr.phase = 'standing';
            tr.lastGeom = null;
          } else if (tr.phase === 'seated' || tr.phase === 'sitting_down') {
            // Reverse sequence: seated -> half-lowered -> stand
            tr.phase = 'standing_up';
            tr.phaseStartTime = animTime;
          } else {
            tr.phase = 'standing';
            tr.lastGeom = null;
          }
        }
      }
    }
  }

  // 2. Clean up trackers for finished patients & yield any standing_up transition if movement began
  for (const [pid, tr] of Array.from(patientTrackers.entries())) {
    const p = patientMap.get(pid);
    if (!p) {
      patientTrackers.delete(pid);
      continue;
    }
    if (tr.phase === 'standing_up') {
      const moved =
        p.state === 'walking' ||
        p.state === 'exiting' ||
        p.path.length > 0 ||
        Math.hypot(p.x - tr.lastSimX, p.y - tr.lastSimY) > 0.08;
      if (moved || animTime - tr.phaseStartTime >= STAND_UP_DURATION_SEC) {
        tr.phase = 'standing';
        tr.lastGeom = null;
      }
    }
    tr.lastSimX = p.x;
    tr.lastSimY = p.y;
  }

  // 3. Assign free bench slots to eligible unassigned waiting patients (nearest free bench first)
  const freeBenches: BenchSlotGeometry[] = [];
  for (const geom of benchMap.values()) {
    if (!benchToPatient.has(geom.benchId)) {
      freeBenches.push(geom);
    }
  }

  if (freeBenches.length > 0) {
    // Deterministic ordering by patient arrival order (id) so visual assignment is stable
    const waitingCandidates = state.patients.filter(
      (p) => isPatientEligibleForBench(p) && !patientTrackers.get(p.id)?.benchId
    );

    for (const p of waitingCandidates) {
      if (freeBenches.length === 0) break;
      // Pick closest free bench in the clinic
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < freeBenches.length; i++) {
        const b = freeBenches[i];
        const d = Math.hypot(b.x - p.x, b.y - p.y);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      const chosen = freeBenches.splice(bestIdx, 1)[0];
      benchToPatient.set(chosen.benchId, p.id);
      patientTrackers.set(p.id, {
        benchId: chosen.benchId,
        lastGeom: chosen,
        phase: 'sitting_down',
        phaseStartTime: animTime,
        lastSimX: p.x,
        lastSimY: p.y,
      });
    }
  }

  // 4. Advance sitting_down -> seated and keep seated geometry synced if bench exists
  for (const [pid, tr] of patientTrackers.entries()) {
    if (!tr.benchId) continue;
    const geom = benchMap.get(tr.benchId);
    if (!geom) continue;
    tr.lastGeom = geom;
    if (tr.phase === 'sitting_down' && animTime - tr.phaseStartTime >= SIT_DOWN_DURATION_SEC) {
      tr.phase = 'seated';
    }
  }
}

// Compute the current visual pose & anchors for a patient if they are sitting/rising on a bench.
export function getPatientBenchVisualState(
  patientId: string,
  animTime: number
): PatientBenchVisualState | null {
  const tr = patientTrackers.get(patientId);
  if (!tr || !tr.lastGeom || tr.phase === 'standing') return null;

  const g = tr.lastGeom;
  if (tr.phase === 'seated') {
    return {
      active: true,
      benchId: tr.benchId,
      phase: 'seated',
      bodyStage: 'seated',
      facing: g.facing,
      seatGx: g.seatGx,
      seatGy: g.seatGy,
      seatHeightPx: g.seatHeightPx,
      standGx: g.standGx,
      standGy: g.standGy,
      seatBlend01: 1,
      depth: g.seatDepth,
    };
  }

  if (tr.phase === 'sitting_down') {
    const t = Math.max(0, Math.min(1, (animTime - tr.phaseStartTime) / SIT_DOWN_DURATION_SEC));
    // stand (0..0.28) -> half-lowered (0.28..0.72) -> seated (0.72..1.0)
    const bodyStage: BenchVisualBodyStage = t < 0.28 ? 'stand' : t < 0.72 ? 'half' : 'seated';
    const seatBlend01 = t < 0.28 ? 0 : t < 0.72 ? (t - 0.28) / 0.44 : 1;
    const depth = g.standDepth + (g.seatDepth - g.standDepth) * seatBlend01;
    return {
      active: true,
      benchId: tr.benchId,
      phase: 'sitting_down',
      bodyStage,
      facing: g.facing,
      seatGx: g.seatGx,
      seatGy: g.seatGy,
      seatHeightPx: g.seatHeightPx,
      standGx: g.standGx,
      standGy: g.standGy,
      seatBlend01,
      depth,
    };
  }

  // standing_up: reverse sequence seated (0..0.25) -> half-lowered (0.25..0.72) -> stand (0.72..1.0)
  const t = Math.max(0, Math.min(1, (animTime - tr.phaseStartTime) / STAND_UP_DURATION_SEC));
  const bodyStage: BenchVisualBodyStage = t < 0.25 ? 'seated' : t < 0.72 ? 'half' : 'stand';
  const seatBlend01 = t < 0.25 ? 1 : t < 0.72 ? 1 - (t - 0.25) / 0.47 : 0;
  const depth = g.standDepth + (g.seatDepth - g.standDepth) * seatBlend01;
  return {
    active: true,
    benchId: null,
    phase: 'standing_up',
    bodyStage,
    facing: g.facing,
    seatGx: g.seatGx,
    seatGy: g.seatGy,
    seatHeightPx: g.seatHeightPx,
    standGx: g.standGx,
    standGy: g.standGy,
    seatBlend01,
    depth,
  };
}

// Helper for DevSpritePreview to inspect exact stand -> half -> seated -> half -> stand cycle deterministically
export function sampleBenchTransitionStage(cycle01: number): {
  bodyStage: BenchVisualBodyStage;
  seatBlend01: number;
  label: string;
} {
  // 0.00-0.14 stand, 0.14-0.30 half (sitting), 0.30-0.66 seated, 0.66-0.82 half (rising), 0.82-1.00 stand
  if (cycle01 < 0.14) return { bodyStage: 'stand', seatBlend01: 0, label: 'Berdiri (Mula Duduk)' };
  if (cycle01 < 0.30) {
    return {
      bodyStage: 'half',
      seatBlend01: (cycle01 - 0.14) / 0.16,
      label: 'Separuh Duduk (Turun)',
    };
  }
  if (cycle01 < 0.66) return { bodyStage: 'seated', seatBlend01: 1, label: 'Duduk di Bangku' };
  if (cycle01 < 0.82) {
    return {
      bodyStage: 'half',
      seatBlend01: 1 - (cycle01 - 0.66) / 0.16,
      label: 'Separuh Bangun (Dipanggil)',
    };
  }
  return { bodyStage: 'stand', seatBlend01: 0, label: 'Berdiri (Sedia Jalan)' };
}
