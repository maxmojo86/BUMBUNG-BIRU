import { TICKS_PER_GAME_MINUTE } from '../sim/data';
import { getTile, hasWallBetween, isTileWalkable } from '../sim/pathfinding';
import type { Direction, GridPos, Patient, SimState, StaffMember } from '../sim/types';
import { isPatientSuccessfullyRecovered, resolvePatientAppearance, resolveStaffAppearance } from '../render/cosmetics';
import type { DialogueExpression } from '../render/dialogueHeadManifest';
import type { Camera } from '../render/isoRenderer';
import { gridToScreen } from '../render/isoRenderer';
import { AMBIENT_EXCHANGE_SCRIPTS, PLAYER_ADDRESS_SCRIPTS } from './dialogueData';
import type {
  ActiveAmbientSession,
  ActivePlayerAddressSession,
  ActorMoodRecord,
  AmbientEncounterType,
  AmbientExchangeScript,
  AmbientSpeakerRequirement,
  ClinicDialoguePersistentState,
  ConversationEncounterType,
  DialogueCanvasVisuals,
  DialogueMoodValue,
  DialogueRuntimeState,
  PlayerAddressEncounterType,
  PlayerAddressScript,
} from './types';

export const MOOD_DURATION_MINUTES = 15;
export const MOOD_DURATION_TICKS = MOOD_DURATION_MINUTES * TICKS_PER_GAME_MINUTE;
export const PLAYER_ADDRESS_START_MINUTE = 45; // 08:45 (shift starts 08:00)
export const PLAYER_ADDRESS_CHECKPOINT_MINUTES = 15;
export const PLAYER_ADDRESS_CHECKPOINT_TICKS = PLAYER_ADDRESS_CHECKPOINT_MINUTES * TICKS_PER_GAME_MINUTE;
export const PLAYER_ADDRESS_CHANCE = 0.04; // ~4% per eligible 15-min checkpoint
export const PLAYER_ADDRESS_MAX_PER_SYIF = 1;
export const PLAYER_ADDRESS_MAX_PER_CAMPAIGN = 2;
export const PLAYER_ADDRESS_ACTOR_COOLDOWN_TICKS = 90 * TICKS_PER_GAME_MINUTE;

export const AMBIENT_LINE_DURATION_MS = 2400;
export const AMBIENT_COOLDOWN_MS = 18_000;
export const AMBIENT_INITIAL_DELAY_MS = 4_000;
export const AMBIENT_PER_SPEAKER_COOLDOWN_MS = 45_000;
export const PLAYER_ADDRESS_INVITE_TIMEOUT_MS = 12_000;
export const PLAYER_ADDRESS_REACTION_DURATION_MS = 2_300;
export const PLAYER_ADDRESS_WALK_TILES_PER_SEC = 2.35;

export const AMBIENT_BANTER_STORAGE_KEY = 'bumbung_biru_ambient_banter_v1';

/**
 * Pure deterministic FNV-1a hash completely isolated from SimState.rngState.
 */
export function dialogueHash(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function dialogueHashFloat(input: string): number {
  return dialogueHash(input) / 4294967296;
}

export function loadAmbientBanterPreference(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return true;
    const raw = window.localStorage.getItem(AMBIENT_BANTER_STORAGE_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function saveAmbientBanterPreference(enabled: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(AMBIENT_BANTER_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function createDefaultDialoguePersistentState(currentTick = 0): ClinicDialoguePersistentState {
  const checkpointFloor =
    currentTick >= PLAYER_ADDRESS_START_MINUTE * TICKS_PER_GAME_MINUTE
      ? Math.floor(currentTick / PLAYER_ADDRESS_CHECKPOINT_TICKS) * PLAYER_ADDRESS_CHECKPOINT_TICKS
      : 0;
  return {
    actorMoods: {},
    lastEvaluatedCheckpointTick: checkpointFloor,
    syifPlayerAddressCount: 0,
    campaignPlayerAddressCount: 0,
    lastPlayerAddressByActorTick: {},
    appliedEventIds: [],
    usedAmbientPairs: [],
    usedPlayerAddressScriptIds: [],
    eventCounter: 0,
  };
}

export function ensureDialoguePersistentState(state: SimState): ClinicDialoguePersistentState {
  if (!state.dialogue) {
    state.dialogue = createDefaultDialoguePersistentState(state.tick);
    return state.dialogue;
  }
  const d = state.dialogue;
  if (!d.actorMoods || typeof d.actorMoods !== 'object') d.actorMoods = {};
  if (typeof d.lastEvaluatedCheckpointTick !== 'number') {
    d.lastEvaluatedCheckpointTick =
      Math.floor(state.tick / PLAYER_ADDRESS_CHECKPOINT_TICKS) * PLAYER_ADDRESS_CHECKPOINT_TICKS;
  }
  if (typeof d.syifPlayerAddressCount !== 'number') d.syifPlayerAddressCount = 0;
  if (typeof d.campaignPlayerAddressCount !== 'number') d.campaignPlayerAddressCount = 0;
  if (!d.lastPlayerAddressByActorTick || typeof d.lastPlayerAddressByActorTick !== 'object') {
    d.lastPlayerAddressByActorTick = {};
  }
  if (!Array.isArray(d.appliedEventIds)) d.appliedEventIds = [];
  if (!Array.isArray(d.usedAmbientPairs)) d.usedAmbientPairs = [];
  if (!Array.isArray(d.usedPlayerAddressScriptIds)) d.usedPlayerAddressScriptIds = [];
  if (typeof d.eventCounter !== 'number') d.eventCounter = 0;
  return d;
}

/**
 * Called during Kempen Lima Hari START_NEXT_DAY:
 * Resets per-syif counters & daily ambient pairs while preserving campaign cap (max 2) and idempotent event IDs.
 */
export function resetDialogueForNextDay(state: SimState): void {
  const d = ensureDialoguePersistentState(state);
  d.syifPlayerAddressCount = 0;
  d.lastEvaluatedCheckpointTick = 0;
  d.usedAmbientPairs = [];
  d.actorMoods = {};
  d.lastPlayerAddressByActorTick = {};
}

export function createInitialDialogueRuntime(): DialogueRuntimeState {
  return {
    activeAmbient: null,
    activePlayerAddress: null,
    ambientCooldownRemainingMs: AMBIENT_INITIAL_DELAY_MS,
    activePlayMs: 0,
    actorCooldownUntilMs: {},
    lastAmbientScriptId: null,
  };
}

// =========================================================================
// ACTOR MOMENTARY MOOD (-2..2, expires back to 0 after 15 in-game minutes)
// =========================================================================

export function expireActorMoods(state: SimState): void {
  if (!state.dialogue?.actorMoods) return;
  for (const [actorId, rec] of Object.entries(state.dialogue.actorMoods)) {
    if (!rec || state.tick >= rec.expiresAtTick || rec.value === 0) {
      delete state.dialogue.actorMoods[actorId];
    }
  }
}

export function getActorMoodRecord(state: SimState, actorId: string): ActorMoodRecord | null {
  const rec = state.dialogue?.actorMoods?.[actorId];
  if (!rec) return null;
  if (state.tick >= rec.expiresAtTick || rec.value === 0) return null;
  return rec;
}

export function getActorMoodValue(state: SimState, actorId: string): DialogueMoodValue {
  return getActorMoodRecord(state, actorId)?.value ?? 0;
}

export function getActorMoodExpression(state: SimState, actorId: string): DialogueExpression {
  const rec = getActorMoodRecord(state, actorId);
  if (!rec) return 'neutral';
  if (rec.value > 0) return 'amused';
  return rec.expression;
}

export function getActorMoodLabelBm(state: SimState, actorId: string): {
  label: string;
  tone: 'positive' | 'negative' | 'neutral';
  minutesRemaining: number;
} {
  const rec = getActorMoodRecord(state, actorId);
  if (!rec) {
    return { label: 'Biasa', tone: 'neutral', minutesRemaining: 0 };
  }
  const minsLeft = Math.max(1, Math.ceil((rec.expiresAtTick - state.tick) / TICKS_PER_GAME_MINUTE));
  if (rec.value >= 2) return { label: 'Lega & Ceria', tone: 'positive', minutesRemaining: minsLeft };
  if (rec.value === 1) return { label: 'Ceria', tone: 'positive', minutesRemaining: minsLeft };
  if (rec.expression === 'worried') {
    return { label: 'Agak Risau', tone: 'negative', minutesRemaining: minsLeft };
  }
  return { label: 'Terganggu', tone: 'negative', minutesRemaining: minsLeft };
}

export function clampMoodValue(val: number): DialogueMoodValue {
  return Math.max(-2, Math.min(2, Math.round(val))) as DialogueMoodValue;
}

// =========================================================================
// SPATIAL & VISIBILITY HELPERS (Walls, closed rooms, foreground staging)
// =========================================================================

function isActorInClosedRoom(state: SimState, tileX: number, tileY: number): boolean {
  const tile = getTile(state, tileX, tileY);
  if (!tile?.roomId) return false;
  const room = state.rooms.find((r) => r.id === tile.roomId);
  return Boolean(room?.closed);
}

function canStepBetween(
  state: SimState,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  allowOccupiedGoal = false,
  goal?: GridPos
): boolean {
  if (hasWallBetween(state, x1, y1, x2, y2)) return false;
  if (allowOccupiedGoal && goal && x2 === goal.x && y2 === goal.y) {
    const t = getTile(state, x2, y2);
    return Boolean(t && t.zone !== 'exterior' && t.zone !== 'courtyard');
  }
  return isTileWalkable(state, x2, y2);
}

/**
 * Checks whether two tiles are in the same connected walkable area within maxSteps,
 * strictly respecting walls, doors, and closed rooms via hasWallBetween + isTileWalkable.
 */
export function areTilesConnectedWithinSteps(
  state: SimState,
  a: GridPos,
  b: GridPos,
  maxSteps = 5
): boolean {
  const manhattan = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  if (manhattan > maxSteps) return false;
  if (isActorInClosedRoom(state, a.x, a.y) || isActorInClosedRoom(state, b.x, b.y)) return false;
  if (a.x === b.x && a.y === b.y) return true;

  // Two actors inside the same open room can talk across a desk or examination table
  const tA = getTile(state, a.x, a.y);
  const tB = getTile(state, b.x, b.y);
  if (tA?.roomId && tB?.roomId && tA.roomId === tB.roomId && manhattan <= maxSteps) {
    return true;
  }

  const visited = new Set<string>([`${a.x},${a.y}`]);
  const queue: Array<{ x: number; y: number; dist: number }> = [{ x: a.x, y: a.y, dist: 0 }];
  let head = 0;

  while (head < queue.length) {
    const cur = queue[head++];
    if (cur.dist >= maxSteps) continue;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const key = `${nx},${ny}`;
      if (visited.has(key)) continue;
      if (!canStepBetween(state, cur.x, cur.y, nx, ny, true, b)) continue;
      if (isActorInClosedRoom(state, nx, ny)) continue;
      if (nx === b.x && ny === b.y) return true;
      visited.add(key);
      queue.push({ x: nx, y: ny, dist: cur.dist + 1 });
    }
  }
  return false;
}

export interface ViewportContext {
  camera: Camera;
  width: number;
  height: number;
}

function isTileVisibleInViewport(
  gx: number,
  gy: number,
  viewport: ViewportContext | null,
  marginX = 16,
  marginTop = 44,
  marginBottom = 48
): boolean {
  if (!viewport) return true;
  const pt = gridToScreen(gx + 0.5, gy + 0.5, viewport.camera);
  return (
    pt.x >= marginX &&
    pt.x <= viewport.width - marginX &&
    pt.y >= marginTop &&
    pt.y <= viewport.height - marginBottom
  );
}

function directionFromDelta(dx: number, dy: number, fallback: Direction = 'E'): Direction {
  if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return fallback;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx > 0 ? 'E' : 'W';
  }
  return dy > 0 ? 'S' : 'N';
}

/**
 * Finds a short clear floor route (1..4 tiles) from an actor's tile toward a clear visible
 * lower-foreground floor tile so the actor can step forward to address the player.
 * Never enters closed rooms or occupied fixtures. Returns null if no clear approach exists.
 */
export function findStagingPathToLowerForeground(
  state: SimState,
  start: GridPos,
  viewport: ViewportContext | null,
  maxSteps = 4
): GridPos[] | null {
  if (isActorInClosedRoom(state, start.x, start.y)) return null;

  const fixtureTiles = new Set<string>(state.fixtures.map((f) => `${f.x},${f.y}`));
  const visited = new Set<string>([`${start.x},${start.y}`]);
  const parent = new Map<string, string>();
  const queue: Array<{ x: number; y: number; dist: number }> = [{ x: start.x, y: start.y, dist: 0 }];
  let head = 0;

  let bestTile: { x: number; y: number; score: number } | null = null;
  const startScreenY = viewport
    ? gridToScreen(start.x + 0.5, start.y + 0.5, viewport.camera).y
    : (start.x + start.y) * 17;

  while (head < queue.length) {
    const cur = queue[head++];
    if (cur.dist > 0) {
      const clearFloor =
        isTileWalkable(state, cur.x, cur.y) &&
        !fixtureTiles.has(`${cur.x},${cur.y}`) &&
        !isActorInClosedRoom(state, cur.x, cur.y);
      if (clearFloor && isTileVisibleInViewport(cur.x, cur.y, viewport, 64, 110, 155)) {
        const ptY = viewport
          ? gridToScreen(cur.x + 0.5, cur.y + 0.5, viewport.camera).y
          : (cur.x + cur.y) * 17;
        const forwardGain = ptY - startScreenY;
        const depthGain = cur.x + cur.y - (start.x + start.y);
        // Strongly prefer moving toward the lower-foreground of the visible lobby/corridor
        const score = forwardGain * 1.4 + depthGain * 8 - Math.abs(cur.dist - 2.5) * 3;
        if (!bestTile || score > bestTile.score) {
          bestTile = { x: cur.x, y: cur.y, score };
        }
      }
    }

    if (cur.dist >= maxSteps) continue;
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const key = `${nx},${ny}`;
      if (visited.has(key)) continue;
      if (!canStepBetween(state, cur.x, cur.y, nx, ny)) continue;
      if (fixtureTiles.has(key) || isActorInClosedRoom(state, nx, ny)) continue;
      visited.add(key);
      parent.set(key, `${cur.x},${cur.y}`);
      queue.push({ x: nx, y: ny, dist: cur.dist + 1 });
    }
  }

  if (!bestTile) {
    // Allow staying in place only if already clearly visible on an open floor tile
    if (isTileVisibleInViewport(start.x, start.y, viewport, 64, 110, 155)) {
      return [start];
    }
    return null;
  }

  // Reconstruct path [start, ..., bestTile]
  const path: GridPos[] = [];
  let curKey: string | undefined = `${bestTile.x},${bestTile.y}`;
  while (curKey) {
    const [sx, sy] = curKey.split(',').map(Number);
    path.push({ x: sx, y: sy });
    curKey = parent.get(curKey);
  }
  path.reverse();
  return path;
}

// =========================================================================
// SPEAKER MATCHING & AMBIENT SCHEDULER
// =========================================================================

interface EligibleActor {
  id: string;
  kind: 'staff' | 'patient';
  tileX: number;
  tileY: number;
  x: number;
  y: number;
  staff?: StaffMember;
  patient?: Patient;
}

function matchesSpeakerRequirement(
  state: SimState,
  actor: EligibleActor,
  req: AmbientSpeakerRequirement
): { matches: boolean; specificity: number } {
  if (actor.kind !== req.kind) return { matches: false, specificity: 0 };
  let specificity = 1;

  if (actor.kind === 'staff' && actor.staff) {
    const st = actor.staff;
    if (req.staffId && st.id !== req.staffId) return { matches: false, specificity: 0 };
    if (req.staffId) specificity += 4;
    if (req.staffRole && st.role !== req.staffRole) return { matches: false, specificity: 0 };
    if (req.staffRole) specificity += 2;
    if (req.staffNameIncludes) {
      if (!st.name.toLowerCase().includes(req.staffNameIncludes.toLowerCase())) {
        return { matches: false, specificity: 0 };
      }
      specificity += 3;
    }
  } else if (actor.kind === 'patient' && actor.patient) {
    const pt = actor.patient;
    const recovered = isPatientSuccessfullyRecovered(pt);
    if (req.recoveredOnly && !recovered) return { matches: false, specificity: 0 };
    if (req.recoveredOnly) specificity += 3;
    if (req.waitingOnly && (pt.state !== 'waiting' || recovered)) {
      return { matches: false, specificity: 0 };
    }
    if (req.malady) {
      if (!pt.maladies.includes(req.malady)) return { matches: false, specificity: 0 };
      specificity += 3;
    }
  } else {
    return { matches: false, specificity: 0 };
  }

  // Subtle momentary mood bias on eligible ambient lines
  const moodVal = getActorMoodValue(state, actor.id);
  if (req.moodTone === 'positive') {
    if (moodVal <= 0) return { matches: false, specificity: 0 };
    specificity += 4;
  } else if (req.moodTone === 'negative') {
    if (moodVal >= 0) return { matches: false, specificity: 0 };
    specificity += 4;
  }

  return { matches: true, specificity };
}

function isStaffAmbientEligible(staff: StaffMember, forType: AmbientEncounterType): boolean {
  if (staff.state === 'deployed' || staff.state === 'mopping') return false;
  if (forType === 'staff_staff') {
    return (
      staff.state === 'idle' ||
      staff.state === 'resting' ||
      staff.state === 'walking' ||
      staff.state === 'break_walking'
    );
  }
  // staff_patient: idle, resting, or safe greeting/service hand-off
  return staff.state === 'idle' || staff.state === 'serving';
}

function isPatientAmbientEligible(patient: Patient, forType: AmbientEncounterType): boolean {
  if (patient.state === 'finished') return false;
  if (patient.stream === 'urgent' && patient.patience / Math.max(1, patient.maxPatience) < 0.35) {
    return false;
  }
  const recovered = isPatientSuccessfullyRecovered(patient);
  if (forType === 'patient_patient') {
    return patient.state === 'waiting' && !recovered;
  }
  // staff_patient: waiting nearby, safe service hand-off, or recovered farewell
  return patient.state === 'waiting' || patient.state === 'being_served' || recovered;
}

function isAmbientActorStillValid(state: SimState, id: string, kind: 'staff' | 'patient', type: AmbientEncounterType): boolean {
  if (kind === 'staff') {
    const st = state.staff.find((s) => s.id === id);
    return Boolean(st && isStaffAmbientEligible(st, type));
  }
  const pt = state.patients.find((p) => p.id === id);
  return Boolean(pt && isPatientAmbientEligible(pt, type));
}

function getActorPosition(state: SimState, id: string, kind: 'staff' | 'patient'): { x: number; y: number } | null {
  if (kind === 'staff') {
    const st = state.staff.find((s) => s.id === id);
    return st ? { x: st.x, y: st.y } : null;
  }
  const pt = state.patients.find((p) => p.id === id);
  return pt ? { x: pt.x, y: pt.y } : null;
}

export function getActorDisplayName(state: SimState, id: string, kind: 'staff' | 'patient'): string {
  if (kind === 'staff') {
    return state.staff.find((s) => s.id === id)?.name ?? 'Staf';
  }
  return state.patients.find((p) => p.id === id)?.name ?? 'Pesakit';
}

export function startAmbientExchange(
  state: SimState,
  runtime: DialogueRuntimeState,
  viewport: ViewportContext | null,
  options?: {
    forcedType?: AmbientEncounterType;
    forcedScriptId?: string;
    ignoreCooldowns?: boolean;
  }
): ActiveAmbientSession | null {
  const persistent = ensureDialoguePersistentState(state);
  const isRaining = state.weather.rainIntensity > 0.1 || state.tiles.some((t) => t.flooded);

  const scripts = AMBIENT_EXCHANGE_SCRIPTS.filter((sc) => {
    if (options?.forcedScriptId && sc.id !== options.forcedScriptId) return false;
    if (options?.forcedType && sc.type !== options.forcedType) return false;
    return true;
  });
  if (scripts.length === 0) return null;

  const staffActors: EligibleActor[] = state.staff
    .filter((s) => s.state !== 'deployed')
    .map((s) => ({
      id: s.id,
      kind: 'staff' as const,
      tileX: s.tileX,
      tileY: s.tileY,
      x: s.x,
      y: s.y,
      staff: s,
    }));

  const patientActors: EligibleActor[] = state.patients
    .filter((p) => p.state !== 'finished')
    .map((p) => ({
      id: p.id,
      kind: 'patient' as const,
      tileX: p.tileX,
      tileY: p.tileY,
      x: p.x,
      y: p.y,
      patient: p,
    }));

  interface Candidate {
    script: AmbientExchangeScript;
    a: EligibleActor;
    b: EligibleActor;
    pairKey: string;
    score: number;
  }

  const candidates: Candidate[] = [];

  for (const script of scripts) {
    const poolA = (script.speakerA.kind === 'staff' ? staffActors : patientActors).filter((actor) => {
      if (!options?.ignoreCooldowns) {
        const cdUntil = runtime.actorCooldownUntilMs[actor.id] ?? 0;
        if (runtime.activePlayMs < cdUntil) return false;
        if (!isTileVisibleInViewport(actor.tileX, actor.tileY, viewport)) return false;
      }
      return actor.kind === 'staff'
        ? isStaffAmbientEligible(actor.staff!, script.type)
        : isPatientAmbientEligible(actor.patient!, script.type);
    });

    const poolB = (script.speakerB.kind === 'staff' ? staffActors : patientActors).filter((actor) => {
      if (!options?.ignoreCooldowns) {
        const cdUntil = runtime.actorCooldownUntilMs[actor.id] ?? 0;
        if (runtime.activePlayMs < cdUntil) return false;
        if (!isTileVisibleInViewport(actor.tileX, actor.tileY, viewport)) return false;
      }
      return actor.kind === 'staff'
        ? isStaffAmbientEligible(actor.staff!, script.type)
        : isPatientAmbientEligible(actor.patient!, script.type);
    });

    for (const a of poolA) {
      const mA = matchesSpeakerRequirement(state, a, script.speakerA);
      if (!mA.matches) continue;
      for (const b of poolB) {
        if (a.id === b.id) continue;
        const mB = matchesSpeakerRequirement(state, b, script.speakerB);
        if (!mB.matches) continue;

        const pairKey = [a.id, b.id].sort().join('+');
        const usedKey = `${script.id}::${pairKey}`;
        if (!options?.ignoreCooldowns && persistent.usedAmbientPairs.includes(usedKey)) continue;

        const maxSteps = options?.ignoreCooldowns
          ? 18
          : script.type === 'staff_staff'
            ? 9
            : 5;
        if (
          !options?.ignoreCooldowns &&
          !areTilesConnectedWithinSteps(
            state,
            { x: a.tileX, y: a.tileY },
            { x: b.tileX, y: b.tileY },
            maxSteps
          )
        ) {
          continue;
        }

        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        let score = (mA.specificity + mB.specificity) * 10 - dist * 1.5;
        if (script.preferWhenRain && isRaining) score += 16;
        if (script.id === runtime.lastAmbientScriptId) score -= 25;
        // Deterministic tie-break independent of SimState.rngState
        score +=
          dialogueHashFloat(`amb:${state.seed}:${state.tick}:${script.id}:${pairKey}`) * 8;
        candidates.push({ script, a, b, pairKey, score });
      }
    }
  }

  // Dev-mode fallback: if forced type has no strict script match (e.g. specific malady missing), relax speaker filters
  if (candidates.length === 0 && options?.ignoreCooldowns && options?.forcedType) {
    const fallbackScripts = AMBIENT_EXCHANGE_SCRIPTS.filter((s) => s.type === options.forcedType);
    const chosenScript = fallbackScripts[fallbackScripts.length - 1] ?? AMBIENT_EXCHANGE_SCRIPTS[0];
    const a =
      chosenScript.speakerA.kind === 'staff' ? staffActors[0] : patientActors[0];
    const b =
      chosenScript.speakerB.kind === 'staff'
        ? staffActors.find((s) => s.id !== a?.id)
        : patientActors.find((p) => p.id !== a?.id);
    if (a && b) {
      candidates.push({
        script: chosenScript,
        a,
        b,
        pairKey: [a.id, b.id].sort().join('+'),
        score: 1,
      });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((x, y) => y.score - x.score);
  const chosen = candidates[0];

  const usedKey = `${chosen.script.id}::${chosen.pairKey}`;
  if (!persistent.usedAmbientPairs.includes(usedKey)) {
    persistent.usedAmbientPairs.push(usedKey);
  }
  runtime.lastAmbientScriptId = chosen.script.id;
  runtime.actorCooldownUntilMs[chosen.a.id] = runtime.activePlayMs + AMBIENT_PER_SPEAKER_COOLDOWN_MS;
  runtime.actorCooldownUntilMs[chosen.b.id] = runtime.activePlayMs + AMBIENT_PER_SPEAKER_COOLDOWN_MS;

  const session: ActiveAmbientSession = {
    id: `amb_${++persistent.eventCounter}`,
    scriptId: chosen.script.id,
    type: chosen.script.type,
    actorAId: chosen.a.id,
    actorAKind: chosen.a.kind,
    actorBId: chosen.b.id,
    actorBKind: chosen.b.kind,
    lines: chosen.script.lines,
    lineIndex: 0,
    lineElapsedMs: 0,
    lineDurationMs: AMBIENT_LINE_DURATION_MS,
  };
  runtime.activeAmbient = session;
  return session;
}

// =========================================================================
// RARE PLAYER-ADDRESS SCHEDULER & STAGING
// =========================================================================

export interface PlayerAddressQuietContext {
  toolIsSelect: boolean;
  isDragging: boolean;
  drawerOpen: boolean;
  sheetOpen: boolean;
  modalOpen: boolean;
  hasUrgentAlert: boolean;
  hasFlood: boolean;
  isEarlyTutorial: boolean;
  squadPickerOpen: boolean;
  prefersReducedMotion: boolean;
}

export function isQuietPlayableMoment(
  state: SimState,
  runtime: DialogueRuntimeState,
  quiet: PlayerAddressQuietContext
): boolean {
  if (state.shiftEnded) return false;
  if (state.bius.activeOperation) return false;
  if (runtime.activeAmbient || runtime.activePlayerAddress) return false;
  if (!quiet.toolIsSelect || quiet.isDragging) return false;
  if (quiet.drawerOpen || quiet.sheetOpen || quiet.modalOpen) return false;
  if (quiet.hasUrgentAlert || quiet.hasFlood) return false;
  if (quiet.isEarlyTutorial || quiet.squadPickerOpen) return false;
  return true;
}

function isStaffPlayerAddressEligible(staff: StaffMember): boolean {
  return staff.state === 'idle' || staff.state === 'resting';
}

function isPatientPlayerAddressEligible(patient: Patient): boolean {
  if (patient.state === 'finished') return false;
  if (isPatientSuccessfullyRecovered(patient)) return true;
  return (
    patient.state === 'waiting' &&
    patient.stream !== 'urgent' &&
    patient.patience / Math.max(1, patient.maxPatience) >= 0.42
  );
}

function buildPlayerAddressSession(
  state: SimState,
  actor: EligibleActor,
  script: PlayerAddressScript,
  stagingPath: GridPos[],
  prefersReducedMotion: boolean
): ActivePlayerAddressSession {
  const persistent = ensureDialoguePersistentState(state);
  const dayIndex = state.campaign?.active ? state.campaign.currentDay : 1;
  const eventId = `pa_${state.seed}_d${dayIndex}_${state.tick}_${++persistent.eventCounter}`;

  let actorName = '';
  let actorSubtitle = '';
  let atlasKind: 'staff' | 'patient' | 'recovered' = 'staff';
  let headRowId: ActivePlayerAddressSession['headRowId'] = 'mo_nadia';
  let fallbackModularRowId = 'mo_nadia';
  let expectedSimState = '';

  if (actor.kind === 'staff' && actor.staff) {
    const app = resolveStaffAppearance(state.seed, actor.staff);
    actorName = actor.staff.name;
    actorSubtitle = actor.staff.isRelief ? 'Staf Gantian' : 'Staf Klinik';
    atlasKind = 'staff';
    headRowId = app.dialogueHeadId;
    fallbackModularRowId = app.headId;
    expectedSimState = actor.staff.state;
  } else if (actor.patient) {
    const app = resolvePatientAppearance(state.seed, actor.patient.id, actor.patient.maladies);
    const recovered = isPatientSuccessfullyRecovered(actor.patient);
    actorName = actor.patient.name;
    actorSubtitle = recovered
      ? 'Pesakit Pulih'
      : `Pesakit #${actor.patient.queueNumber}`;
    atlasKind = recovered ? 'recovered' : 'patient';
    headRowId = recovered ? app.recoveredId : app.headId;
    fallbackModularRowId = app.headId;
    expectedSimState = actor.patient.state;
  }

  const immediateInvite = prefersReducedMotion || stagingPath.length <= 1;
  const endTile = stagingPath[stagingPath.length - 1] ?? { x: actor.tileX, y: actor.tileY };
  const initialPos = immediateInvite
    ? { x: endTile.x, y: endTile.y }
    : { x: actor.x, y: actor.y };

  return {
    eventId,
    scriptId: script.id,
    type: script.type,
    actorId: actor.id,
    actorKind: actor.kind,
    actorName,
    actorSubtitle,
    atlasKind,
    headRowId,
    fallbackModularRowId,
    phase: immediateInvite ? 'inviting' : 'approaching',
    originPos: { x: actor.x, y: actor.y },
    stagingPath: immediateInvite ? [{ x: actor.tileX, y: actor.tileY }] : stagingPath,
    stagingPos: initialPos,
    stagingSegmentIdx: 0,
    stagingSegmentProgress: 0,
    stagingFacing: 'E',
    phaseElapsedMs: 0,
    inviteTimeoutMs: PLAYER_ADDRESS_INVITE_TIMEOUT_MS,
    inviteCue: script.inviteCue,
    promptLine: script.promptLine,
    choices: script.choices,
    selectedChoiceId: null,
    reactionLine: null,
    reactionExpression: null,
    expectedSimTile: { x: actor.tileX, y: actor.tileY },
    expectedSimState,
  };
}

export function startPlayerAddressEvent(
  state: SimState,
  runtime: DialogueRuntimeState,
  viewport: ViewportContext | null,
  prefersReducedMotion: boolean,
  options?: {
    forcedType?: PlayerAddressEncounterType;
    forcedScriptId?: string;
    ignoreCapsAndCooldowns?: boolean;
  }
): ActivePlayerAddressSession | null {
  const persistent = ensureDialoguePersistentState(state);
  const isRaining = state.weather.rainIntensity > 0.1 || state.tiles.some((t) => t.flooded);

  if (!options?.ignoreCapsAndCooldowns) {
    if (persistent.syifPlayerAddressCount >= PLAYER_ADDRESS_MAX_PER_SYIF) return null;
    if (
      state.campaign?.active &&
      persistent.campaignPlayerAddressCount >= PLAYER_ADDRESS_MAX_PER_CAMPAIGN
    ) {
      return null;
    }
  }

  const scripts = PLAYER_ADDRESS_SCRIPTS.filter((sc) => {
    if (options?.forcedScriptId && sc.id !== options.forcedScriptId) return false;
    if (options?.forcedType && sc.type !== options.forcedType) return false;
    return true;
  });
  if (scripts.length === 0) return null;

  const staffActors: EligibleActor[] = state.staff
    .filter((s) => (options?.ignoreCapsAndCooldowns ? s.state !== 'deployed' : isStaffPlayerAddressEligible(s)))
    .map((s) => ({
      id: s.id,
      kind: 'staff' as const,
      tileX: s.tileX,
      tileY: s.tileY,
      x: s.x,
      y: s.y,
      staff: s,
    }));

  const patientActors: EligibleActor[] = state.patients
    .filter((p) => (options?.ignoreCapsAndCooldowns ? p.state !== 'finished' : isPatientPlayerAddressEligible(p)))
    .map((p) => ({
      id: p.id,
      kind: 'patient' as const,
      tileX: p.tileX,
      tileY: p.tileY,
      x: p.x,
      y: p.y,
      patient: p,
    }));

  interface Candidate {
    script: PlayerAddressScript;
    actor: EligibleActor;
    stagingPath: GridPos[];
    score: number;
  }

  const candidates: Candidate[] = [];
  for (const script of scripts) {
    const pool = script.speaker.kind === 'staff' ? staffActors : patientActors;
    for (const actor of pool) {
      if (!options?.ignoreCapsAndCooldowns) {
        const lastTick = persistent.lastPlayerAddressByActorTick[actor.id];
        if (lastTick !== undefined && state.tick - lastTick < PLAYER_ADDRESS_ACTOR_COOLDOWN_TICKS) {
          continue;
        }
        if (!isTileVisibleInViewport(actor.tileX, actor.tileY, viewport, 36, 76, 95)) {
          continue;
        }
      }

      const match = matchesSpeakerRequirement(state, actor, script.speaker);
      if (!match.matches) continue;

      const stagingPath = findStagingPathToLowerForeground(
        state,
        { x: actor.tileX, y: actor.tileY },
        options?.ignoreCapsAndCooldowns ? null : viewport,
        4
      );
      if (!stagingPath) continue;

      let score = match.specificity * 12;
      if (script.preferWhenRain && isRaining) score += 14;
      if (persistent.usedPlayerAddressScriptIds.includes(script.id)) score -= 30;
      score += dialogueHashFloat(`pa_pick:${state.seed}:${state.tick}:${script.id}:${actor.id}`) * 10;
      candidates.push({ script, actor, stagingPath, score });
    }
  }

  // Dev-mode fallback if a forced patient/staff type has actors on map even if specific malady isn't present
  if (candidates.length === 0 && options?.ignoreCapsAndCooldowns && options?.forcedType) {
    const pool = options.forcedType === 'player_staff' ? staffActors : patientActors;
    const actor = pool[0];
    const script =
      scripts.find((s) => !s.speaker.malady && !s.speaker.recoveredOnly) ?? scripts[0];
    if (actor && script) {
      const stagingPath =
        findStagingPathToLowerForeground(state, { x: actor.tileX, y: actor.tileY }, null, 4) ?? [
          { x: actor.tileX, y: actor.tileY },
        ];
      candidates.push({ script, actor, stagingPath, score: 1 });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  const chosen = candidates[0];

  // Consume caps & record cooldown as soon as the approach is shown (including dismissal)
  if (!options?.ignoreCapsAndCooldowns) {
    persistent.syifPlayerAddressCount += 1;
    if (state.campaign?.active) {
      persistent.campaignPlayerAddressCount += 1;
    }
  }
  persistent.lastPlayerAddressByActorTick[chosen.actor.id] = state.tick;
  if (!persistent.usedPlayerAddressScriptIds.includes(chosen.script.id)) {
    persistent.usedPlayerAddressScriptIds.push(chosen.script.id);
  }

  // Clear any ambient bubble before starting a player-address scene
  runtime.activeAmbient = null;
  const session = buildPlayerAddressSession(
    state,
    chosen.actor,
    chosen.script,
    chosen.stagingPath,
    prefersReducedMotion
  );
  runtime.activePlayerAddress = session;
  return session;
}

/**
 * Evaluates the rare player-address checkpoint strictly by simulation tick (every 15 in-game minutes after 08:45).
 * Never mutates SimState.rngState and never triggers burst catch-up on reload.
 */
export function evaluatePlayerAddressCheckpoint(
  state: SimState,
  runtime: DialogueRuntimeState,
  viewport: ViewportContext | null,
  quiet: PlayerAddressQuietContext
): ActivePlayerAddressSession | null {
  const persistent = ensureDialoguePersistentState(state);
  const startTick = PLAYER_ADDRESS_START_MINUTE * TICKS_PER_GAME_MINUTE;
  if (state.tick < startTick) return null;

  const currentCheckpointTick =
    Math.floor(state.tick / PLAYER_ADDRESS_CHECKPOINT_TICKS) * PLAYER_ADDRESS_CHECKPOINT_TICKS;
  if (currentCheckpointTick <= persistent.lastEvaluatedCheckpointTick) {
    return null;
  }

  // If the moment is not quiet (drag, drawer, urgent alert, BIUS, tutorial), defer WITHOUT advancing
  // the checkpoint if we're within the same checkpoint window, or defer to the next quiet moment.
  if (!isQuietPlayableMoment(state, runtime, quiet)) {
    return null;
  }

  // Mark this checkpoint evaluated (single evaluation — no burst catch-up across skipped checkpoints!)
  persistent.lastEvaluatedCheckpointTick = currentCheckpointTick;

  if (persistent.syifPlayerAddressCount >= PLAYER_ADDRESS_MAX_PER_SYIF) return null;
  if (
    state.campaign?.active &&
    persistent.campaignPlayerAddressCount >= PLAYER_ADDRESS_MAX_PER_CAMPAIGN
  ) {
    return null;
  }

  const dayIndex = state.campaign?.active ? state.campaign.currentDay : 1;
  const roll = dialogueHashFloat(
    `pa_roll:${state.seed}:d${dayIndex}:t${currentCheckpointTick}`
  );
  if (roll >= PLAYER_ADDRESS_CHANCE) {
    return null;
  }

  return startPlayerAddressEvent(state, runtime, viewport, quiet.prefersReducedMotion);
}

// =========================================================================
// PLAYER-ADDRESS INTERACTION ACTIONS (Jawab, Nanti, Choose Reply)
// =========================================================================

export function openPlayerAddressDialog(runtime: DialogueRuntimeState): boolean {
  const pa = runtime.activePlayerAddress;
  if (!pa || pa.phase !== 'inviting') return false;
  pa.phase = 'open';
  pa.phaseElapsedMs = 0;
  return true;
}

export function dismissPlayerAddress(
  runtime: DialogueRuntimeState,
  prefersReducedMotion = false
): boolean {
  const pa = runtime.activePlayerAddress;
  if (!pa) return false;
  if (pa.phase === 'reacting' || pa.phase === 'returning') return false;
  // Nanti / Escape has zero mood effect
  if (prefersReducedMotion || pa.stagingPath.length <= 1) {
    runtime.activePlayerAddress = null;
  } else {
    pa.phase = 'returning';
    pa.phaseElapsedMs = 0;
    pa.stagingSegmentIdx = Math.max(0, pa.stagingPath.length - 2);
    pa.stagingSegmentProgress = 1;
  }
  return true;
}

export function applyPlayerAddressChoice(
  state: SimState,
  runtime: DialogueRuntimeState,
  choiceId: string
): {
  applied: boolean;
  alreadyApplied: boolean;
  newMoodValue?: DialogueMoodValue;
  reactionLine?: string;
} {
  const pa = runtime.activePlayerAddress;
  if (!pa || (pa.phase !== 'open' && pa.phase !== 'inviting')) {
    return { applied: false, alreadyApplied: false };
  }

  const persistent = ensureDialoguePersistentState(state);
  if (persistent.appliedEventIds.includes(pa.eventId)) {
    return { applied: false, alreadyApplied: true };
  }

  const choice = pa.choices.find((c) => c.id === choiceId);
  if (!choice) return { applied: false, alreadyApplied: false };

  // Record idempotency token immediately so double-tap or reload can never double-apply!
  persistent.appliedEventIds.push(pa.eventId);

  const prevVal = getActorMoodValue(state, pa.actorId);
  const nextVal = clampMoodValue(prevVal + choice.moodDelta);
  if (nextVal === 0) {
    delete persistent.actorMoods[pa.actorId];
  } else {
    persistent.actorMoods[pa.actorId] = {
      value: nextVal,
      expiresAtTick: state.tick + MOOD_DURATION_TICKS,
      expression: nextVal > 0 ? 'amused' : choice.reactionExpression,
      lastEventId: pa.eventId,
    };
  }

  pa.selectedChoiceId = choice.id;
  pa.reactionLine = choice.reactionLine;
  pa.reactionExpression = choice.reactionExpression;
  pa.phase = 'reacting';
  pa.phaseElapsedMs = 0;

  return {
    applied: true,
    alreadyApplied: false,
    newMoodValue: nextVal,
    reactionLine: choice.reactionLine,
  };
}

// =========================================================================
// RUNTIME STEPPER & CANVAS VISUALS PROJECTION
// =========================================================================

export function stepDialogueRuntime(
  state: SimState,
  runtime: DialogueRuntimeState,
  dtMs: number,
  options: {
    ambientEnabled: boolean;
    viewport: ViewportContext | null;
    quiet: PlayerAddressQuietContext;
  }
): void {
  expireActorMoods(state);

  const clinicActive = !state.shiftEnded && !state.bius.activeOperation;
  const simulationRunning = clinicActive && state.speed > 0;

  // 1. Update active player-address scene (presentation-only staging walk, invite, reaction, return)
  const pa = runtime.activePlayerAddress;
  if (pa) {
    if (!clinicActive) {
      runtime.activePlayerAddress = null;
    } else {
      // Cancel cleanly if underlying sim moved the actor away or made them busy while approaching/inviting
      const actorStillPresent =
        pa.actorKind === 'staff'
          ? state.staff.find((s) => s.id === pa.actorId && s.state !== 'deployed')
          : state.patients.find((p) => p.id === pa.actorId && p.state !== 'finished');

      if (!actorStillPresent) {
        runtime.activePlayerAddress = null;
      } else if (pa.phase === 'approaching' || pa.phase === 'inviting') {
        const simMoved =
          actorStillPresent.tileX !== pa.expectedSimTile.x ||
          actorStillPresent.tileY !== pa.expectedSimTile.y ||
          actorStillPresent.state !== pa.expectedSimState;
        if (simMoved) {
          runtime.activePlayerAddress = null;
        }
      }
    }

    const activePa = runtime.activePlayerAddress;
    if (activePa) {
      activePa.phaseElapsedMs += dtMs;

      if (activePa.phase === 'approaching') {
        const path = activePa.stagingPath;
        if (path.length <= 1) {
          activePa.phase = 'inviting';
          activePa.phaseElapsedMs = 0;
          activePa.stagingFacing = 'E';
        } else {
          const stepDelta = (dtMs / 1000) * PLAYER_ADDRESS_WALK_TILES_PER_SEC;
          activePa.stagingSegmentProgress += stepDelta;
          while (
            activePa.stagingSegmentProgress >= 1 &&
            activePa.stagingSegmentIdx < path.length - 2
          ) {
            activePa.stagingSegmentProgress -= 1;
            activePa.stagingSegmentIdx += 1;
          }
          const from = path[activePa.stagingSegmentIdx];
          const to = path[Math.min(path.length - 1, activePa.stagingSegmentIdx + 1)];
          const t = Math.min(1, activePa.stagingSegmentProgress);
          activePa.stagingPos = {
            x: from.x + (to.x - from.x) * t,
            y: from.y + (to.y - from.y) * t,
          };
          activePa.stagingFacing = directionFromDelta(to.x - from.x, to.y - from.y, 'E');
          if (
            activePa.stagingSegmentIdx >= path.length - 2 &&
            activePa.stagingSegmentProgress >= 1
          ) {
            activePa.stagingPos = { x: to.x, y: to.y };
            activePa.stagingFacing = 'E';
            activePa.phase = 'inviting';
            activePa.phaseElapsedMs = 0;
          }
        }
      } else if (activePa.phase === 'inviting') {
        activePa.stagingFacing = 'E';
        if (activePa.phaseElapsedMs >= activePa.inviteTimeoutMs) {
          dismissPlayerAddress(runtime, options.quiet.prefersReducedMotion);
        }
      } else if (activePa.phase === 'reacting') {
        // Turn slightly away in 3/4 view during the second half so the chosen expression reads clearly!
        activePa.stagingFacing = 'E';
        if (activePa.phaseElapsedMs >= PLAYER_ADDRESS_REACTION_DURATION_MS) {
          if (options.quiet.prefersReducedMotion || activePa.stagingPath.length <= 1) {
            runtime.activePlayerAddress = null;
          } else {
            activePa.phase = 'returning';
            activePa.phaseElapsedMs = 0;
            activePa.stagingSegmentIdx = Math.max(0, activePa.stagingPath.length - 2);
            activePa.stagingSegmentProgress = 1;
          }
        }
      } else if (activePa.phase === 'returning') {
        const path = activePa.stagingPath;
        if (path.length <= 1) {
          runtime.activePlayerAddress = null;
        } else {
          const stepDelta = (dtMs / 1000) * PLAYER_ADDRESS_WALK_TILES_PER_SEC;
          activePa.stagingSegmentProgress -= stepDelta;
          while (activePa.stagingSegmentProgress <= 0 && activePa.stagingSegmentIdx > 0) {
            activePa.stagingSegmentProgress += 1;
            activePa.stagingSegmentIdx -= 1;
          }
          const from = path[activePa.stagingSegmentIdx];
          const to = path[Math.min(path.length - 1, activePa.stagingSegmentIdx + 1)];
          const t = Math.max(0, activePa.stagingSegmentProgress);
          activePa.stagingPos = {
            x: from.x + (to.x - from.x) * t,
            y: from.y + (to.y - from.y) * t,
          };
          activePa.stagingFacing = directionFromDelta(from.x - to.x, from.y - to.y, 'E');
          if (activePa.stagingSegmentIdx === 0 && activePa.stagingSegmentProgress <= 0) {
            runtime.activePlayerAddress = null;
          }
        }
      }
    }
    return;
  }

  // 2. If ambient banter disabled, clear any active ambient bubble immediately
  if (!options.ambientEnabled && runtime.activeAmbient) {
    runtime.activeAmbient = null;
  }

  // 3. Advance active ambient exchange by wall-clock ms (independent of 1x/2x/4x speed!)
  const amb = runtime.activeAmbient;
  if (amb) {
    if (!clinicActive) {
      runtime.activeAmbient = null;
      return;
    }
    const validA = isAmbientActorStillValid(state, amb.actorAId, amb.actorAKind, amb.type);
    const validB = isAmbientActorStillValid(state, amb.actorBId, amb.actorBKind, amb.type);
    const posA = getActorPosition(state, amb.actorAId, amb.actorAKind);
    const posB = getActorPosition(state, amb.actorBId, amb.actorBKind);
    const stillNearby = posA && posB && Math.hypot(posA.x - posB.x, posA.y - posB.y) <= 6.2;

    if (!validA || !validB || !stillNearby) {
      runtime.activeAmbient = null;
      runtime.ambientCooldownRemainingMs = Math.max(runtime.ambientCooldownRemainingMs, 8_000);
      return;
    }

    if (simulationRunning) {
      amb.lineElapsedMs += dtMs;
      if (amb.lineElapsedMs >= amb.lineDurationMs) {
        if (amb.lineIndex === 0) {
          amb.lineIndex = 1;
          amb.lineElapsedMs = 0;
        } else {
          runtime.activeAmbient = null;
          runtime.ambientCooldownRemainingMs = AMBIENT_COOLDOWN_MS;
        }
      }
    }
    return;
  }

  if (!simulationRunning) return;

  // 4. Evaluate rare player-address checkpoint (strictly by simulation tick)
  const spawnedPa = evaluatePlayerAddressCheckpoint(state, runtime, options.viewport, options.quiet);
  if (spawnedPa) return;

  // 5. Count active-play ms and trigger ambient exchange after ~30s cooldown
  runtime.activePlayMs += dtMs;
  if (!options.ambientEnabled) return;
  if (options.quiet.drawerOpen || options.quiet.modalOpen) return;

  runtime.ambientCooldownRemainingMs = Math.max(0, runtime.ambientCooldownRemainingMs - dtMs);
  if (runtime.ambientCooldownRemainingMs <= 0) {
    const started = startAmbientExchange(state, runtime, options.viewport);
    runtime.ambientCooldownRemainingMs = started ? AMBIENT_COOLDOWN_MS : 2_500;
  }
}

/**
 * Projects current persistent actor moods + active ambient/player-address session into
 * lightweight per-actor sprite overrides and at most ONE active speech bubble for isoRenderer.
 */
export function buildDialogueCanvasVisuals(
  state: SimState,
  runtime: DialogueRuntimeState
): DialogueCanvasVisuals {
  const actorOverrides: DialogueCanvasVisuals['actorOverrides'] = {};
  let activeBubble: DialogueCanvasVisuals['activeBubble'] = null;

  // 1. Baseline momentary mood expressions for all living staff & patients
  if (state.dialogue?.actorMoods) {
    for (const [actorId, rec] of Object.entries(state.dialogue.actorMoods)) {
      if (rec && state.tick < rec.expiresAtTick && rec.value !== 0) {
        actorOverrides[actorId] = {
          expression: rec.value > 0 ? 'amused' : rec.expression,
        };
      }
    }
  }

  // 2. Active ambient exchange overrides + single speech bubble
  const amb = runtime.activeAmbient;
  if (amb) {
    const line = amb.lines[amb.lineIndex];
    const speakerId = line.speaker === 'A' ? amb.actorAId : amb.actorBId;
    const speakerKind = line.speaker === 'A' ? amb.actorAKind : amb.actorBKind;
    const listenerId = line.speaker === 'A' ? amb.actorBId : amb.actorAId;

    actorOverrides[speakerId] = {
      ...(actorOverrides[speakerId] ?? {}),
      expression: line.speakerExpression,
      engagedInDialogue: true,
    };
    actorOverrides[listenerId] = {
      ...(actorOverrides[listenerId] ?? {}),
      expression: line.listenerExpression,
      engagedInDialogue: true,
    };

    activeBubble = {
      actorId: speakerId,
      actorKind: speakerKind,
      speakerName: getActorDisplayName(state, speakerId, speakerKind),
      text: line.text,
      accent: 'ambient',
    };
  }

  // 3. Active player-address staging + direct eye contact (`look_at_player`) + reaction
  const pa = runtime.activePlayerAddress;
  if (pa) {
    const isMoving = pa.phase === 'approaching' || pa.phase === 'returning';
    const isLookingAtPlayer = pa.phase === 'inviting' || pa.phase === 'open';
    const expr: DialogueExpression = isLookingAtPlayer
      ? 'look_at_player'
      : pa.phase === 'reacting' && pa.reactionExpression
        ? pa.reactionExpression
        : pa.phase === 'returning' && pa.reactionExpression
          ? pa.reactionExpression
          : getActorMoodExpression(state, pa.actorId);

    actorOverrides[pa.actorId] = {
      expression: expr,
      forceFacing: pa.stagingFacing,
      forceMoving: isMoving,
      stagedX: pa.stagingPos.x,
      stagedY: pa.stagingPos.y,
      engagedInDialogue: true,
    };

    if (pa.phase === 'inviting') {
      activeBubble = {
        actorId: pa.actorId,
        actorKind: pa.actorKind,
        speakerName: pa.actorName,
        text: pa.inviteCue,
        accent: 'player_invite',
      };
    } else if (pa.phase === 'reacting' && pa.reactionLine) {
      activeBubble = {
        actorId: pa.actorId,
        actorKind: pa.actorKind,
        speakerName: pa.actorName,
        text: pa.reactionLine,
        accent: 'player_react',
      };
    }
  }

  return { actorOverrides, activeBubble };
}

/**
 * Dev-only helper to immediately trigger any of the 5 conversation encounter types.
 */
export function forceTriggerConversation(
  state: SimState,
  runtime: DialogueRuntimeState,
  type: ConversationEncounterType,
  options?: {
    scriptId?: string;
    prefersReducedMotion?: boolean;
  }
): { ok: boolean; kind: 'ambient' | 'player_address' | 'none'; id?: string } {
  runtime.activeAmbient = null;
  runtime.activePlayerAddress = null;

  if (type === 'staff_staff' || type === 'patient_patient' || type === 'staff_patient') {
    const res = startAmbientExchange(state, runtime, null, {
      forcedType: type,
      forcedScriptId: options?.scriptId,
      ignoreCooldowns: true,
    });
    return res ? { ok: true, kind: 'ambient', id: res.scriptId } : { ok: false, kind: 'none' };
  }

  const res = startPlayerAddressEvent(
    state,
    runtime,
    null,
    Boolean(options?.prefersReducedMotion),
    {
      forcedType: type,
      forcedScriptId: options?.scriptId,
      ignoreCapsAndCooldowns: true,
    }
  );
  return res ? { ok: true, kind: 'player_address', id: res.eventId } : { ok: false, kind: 'none' };
}
