import { getBiusMusicSetForDeploymentOrder } from '../audio/musicRouting';
import {
  buildFrozenCampaignResult,
  formatDayClockFromMinuteOfDay,
  getCurrentCampaignAbsMinute,
  getDayLengthMinutes,
  getDayNameBm,
} from '../bius/campaign';
import {
  allocateRealisedContractIncome,
  BIUS_INITIAL_PKD_BUDGET_RM,
  createDistrictBenefit,
  getActiveDistrictBenefitModifiers,
  getDeployableClinicStaff,
  getNextScreeningBatch,
  previewDeploymentCoverageGaps,
  recordOperatingExpense,
  recordOperatingIncome,
  stepBiusOperatingTracker,
} from '../bius/economy';
import {
  createCampaignTacticalOperation,
  createTacticalOperation,
  endTacticalRound,
  moveTacticalUnit,
  performTacticalAction,
  undoTacticalUnitMove,
} from '../bius/tacticsEngine';
import { resetDialogueForNextDay } from '../dialogue/dialogueEngine';
import {
  AMBIENT_PA_LINES,
  DOOR_COST_RM,
  ENTRANCE_EXIT_TILE,
  ENTRANCE_SPAWN_TILE,
  FIXTURE_DEFS,
  FLOOD_BREEZEWAY_TILES,
  HOURLY_OVERHEAD_RM,
  HUJAN_CLEAR_TICK,
  HUJAN_FLOOD_TICK,
  HUJAN_WARNING_TICK,
  PATIENT_NAMES,
  PATIENT_WALK_SPEED,
  ROOM_DEFS,
  SERVICE_LABELS,
  SHIFT_END_TICKS,
  SHIFT_START_MINUTE,
  STAFF_WALK_SPEED,
  TARGET_COMPLETED_VISITS,
  TARGET_MEDIAN_WAIT_MINUTES,
  TICKS_PER_GAME_MINUTE,
  UNAVAILABLE_FALLBACK_TICKS,
  WINDDOWN_END_TICKS,
} from './data';
import {
  evaluateRoomReadiness,
  generateArrivalSchedule,
  getMissingRoomFixtures,
  getRoomDoors,
  getRoomFixtures,
  getRoomPrimaryUseTile,
  getRoomStaffStandTile,
  getRoomWaitingTile,
  isFixtureReachable,
  normalizeDoorPlacement,
  validateDoorPlacement,
  validateFixturePlacement,
  validateRoomPlacement,
} from './mapBuilder';
import {
  canStepBetween,
  dirBetween,
  findNearestWalkableAdjacent,
  findPath,
  getTile,
  rotateOffset,
} from './pathfinding';
import { createRng } from './rng';
import {
  AlertSeverity,
  CommandResult,
  DeferredFixtureEdit,
  Fixture,
  GridPos,
  LedgerCategory,
  MaladyId,
  Patient,
  PatientOutcome,
  PatientStream,
  Room,
  ServiceKind,
  ShiftReport,
  SimCommand,
  SimSoundCue,
  SimState,
  StaffMember,
  TreatmentRequirement,
} from './types';
import {
  BACKREST_BENCH_PATIENCE_REDUCTION,
  BACKREST_BENCH_RADIUS_TILES,
  COMBINED_SESSION_TIME_RATIO,
  CONSULT_BASIC_PORTION_MINUTES,
  CONSULT_MALADY_PORTION_MINUTES,
  CONSULT_SEQ_STEP2_BASIC_MINUTES,
  FAST_REG_SUSULAN_SAVING,
  getCombinationFixtureForPair,
  getSpecialistFixtureForMalady,
  getUpgradeEntry,
  initFixtureStockFields,
  INTEGRATED_EXAM_BASIC_SAVING,
  MALADY_SHORT_NAMES,
  MAX_STACKED_SPEED_REDUCTION,
  MIN_SERVICE_TICKS_BY_ROOM,
  PREPACK_PHARMACY_SAVING,
  RECLINER_RECOVERY_BOOST,
  VENDING_PATIENCE_BOOST,
  VENDING_SELL_PRICE_RM,
  VISIT_OPERATION_FEE_LABEL,
  VISIT_OPERATION_FEE_RM,
  VITALS_TROLLEY_ROUTINE_SAVING,
  WAITING_PATIENCE_MIN_MULTIPLIER,
  WALL_FAN_PATIENCE_REDUCTION,
  WALL_FAN_RADIUS_TILES,
} from './upgrades';
import { getDefaultPatientMaladies } from '../render/cosmetics';

const UNASSIGN_SENTINEL = '__NONE__';

function logTransition(
  state: SimState,
  entityId: string,
  from: string,
  to: string,
  note: string
): void {
  state.transitionLog.push({
    id: `log_${++state.counters.log}`,
    tick: state.tick,
    entityId,
    from,
    to,
    note,
  });
  if (state.transitionLog.length > 300) {
    state.transitionLog.splice(0, state.transitionLog.length - 300);
  }
}

function addLedger(
  state: SimState,
  category: LedgerCategory,
  label: string,
  amount: number
): void {
  state.cash += amount;
  state.ledger.push({
    id: `led_${++state.counters.ledger}`,
    tick: state.tick,
    category,
    label,
    amount,
  });
}

function emitSoundCue(
  state: SimState,
  kind: SimSoundCue['kind'],
  visualLabel: string
): void {
  state.soundCues.push({
    id: `cue_${++state.counters.cue}`,
    tick: state.tick,
    kind,
    visualLabel,
  });
  if (state.soundCues.length > 40) {
    state.soundCues.splice(0, state.soundCues.length - 40);
  }
}

function addPA(
  state: SimState,
  text: string,
  tone: 'routine' | 'weather' | 'humour' | 'urgent' = 'routine'
): void {
  state.paLog.push({
    id: `pa_${++state.counters.pa}`,
    tick: state.tick,
    text,
    tone,
  });
  if (state.paLog.length > 50) {
    state.paLog.splice(0, state.paLog.length - 50);
  }
  emitSoundCue(state, 'pa_chime', `PA: ${text}`);
}

function addAlert(
  state: SimState,
  severity: AlertSeverity,
  title: string,
  detail: string,
  extra?: {
    affectedTiles?: GridPos[];
    actionType?: 'dispatch_mop' | 'focus_room' | 'focus_staff';
    actionTargetId?: string;
  }
): void {
  state.alerts.unshift({
    id: `al_${++state.counters.alert}`,
    tick: state.tick,
    severity,
    title,
    detail,
    affectedTiles: extra?.affectedTiles,
    actionType: extra?.actionType,
    actionTargetId: extra?.actionTargetId,
    dismissed: false,
  });
  if (state.alerts.length > 25) {
    state.alerts.splice(25);
  }
}

// Atomic release: guarantees a patient is never left in any reservation or queue across the entire clinic.
export function releasePatientSlot(state: SimState, patient: Patient, includeActive = false): void {
  for (const room of state.rooms) {
    const rIdx = room.reservations.indexOf(patient.id);
    if (rIdx !== -1) room.reservations.splice(rIdx, 1);

    const qIdx = room.queue.indexOf(patient.id);
    if (qIdx !== -1) room.queue.splice(qIdx, 1);

    if (includeActive && room.activePatientId === patient.id) {
      room.activePatientId = null;
      if (!room.secondaryPatientId) {
        room.activeStaffId = null;
      }
      room.serviceProgressTicks = 0;
      room.serviceDurationTicks = 0;
      room.activeFixtureId = null;
      room.activeTreatmentLabel = null;
      room.activeUsedCombined = false;
    }
    if (includeActive && room.secondaryPatientId === patient.id) {
      room.secondaryPatientId = null;
      if (!room.activePatientId) {
        room.activeStaffId = null;
      }
      room.secondaryProgressTicks = 0;
      room.secondaryDurationTicks = 0;
      room.secondaryFixtureId = null;
    }
  }
  if (includeActive || patient.slotType !== 'active') {
    patient.targetRoomId = null;
    patient.slotType = 'none';
  }
}

function reserveStationAtomically(
  state: SimState,
  patient: Patient,
  room: Room,
  path: GridPos[]
): void {
  releasePatientSlot(state, patient, false);
  room.reservations.push(patient.id);
  const prevState = patient.state;
  patient.targetRoomId = room.id;
  patient.slotType = 'reservation';
  patient.path = path;
  patient.state = 'walking';
  patient.delayReason = null;
  patient.unavailableWaitTicks = 0;
  patient.seatedBenchId = null;
  if (prevState !== 'walking') {
    logTransition(state, patient.id, prevState, 'walking', `Tempah ${room.name}`);
  }
}

function convertReservationToQueue(state: SimState, patient: Patient, room: Room): void {
  const rIdx = room.reservations.indexOf(patient.id);
  if (rIdx !== -1) {
    room.reservations.splice(rIdx, 1);
  }
  // Remove if somehow duplicated
  const existingQ = room.queue.indexOf(patient.id);
  if (existingQ !== -1) room.queue.splice(existingQ, 1);

  if (patient.priority > 0) {
    // Urgent patients get priority ahead of non-urgent waiting patients (never cancelling active service)
    const insertIdx = room.queue.findIndex((pid) => {
      const other = state.patients.find((p) => p.id === pid);
      return !other || other.priority < patient.priority;
    });
    if (insertIdx === -1) {
      room.queue.push(patient.id);
    } else {
      room.queue.splice(insertIdx, 0, patient.id);
    }
  } else {
    room.queue.push(patient.id);
  }

  const prevState = patient.state;
  patient.slotType = 'queue';
  patient.targetRoomId = room.id;
  patient.state = 'waiting';
  patient.currentWaitTicks = 0;
  patient.path = [];
  logTransition(state, patient.id, prevState, 'waiting', `Beratur di ${room.name}`);
}

export function recordOutcomeOnce(
  state: SimState,
  patient: Patient,
  outcome: PatientOutcome
): void {
  if (patient.outcomeRecorded) return;
  patient.outcome = outcome;
  patient.outcomeRecorded = true;
  if (patient.finishTick === null) {
    patient.finishTick = state.tick;
  }
  if (outcome === 'completed' && !patient.visitFeePaid) {
    const feeRm = Math.max(
      0,
      Math.round(state.economy?.visitOperationFeeRm ?? VISIT_OPERATION_FEE_RM)
    );
    if (feeRm > 0) {
      patient.visitFeePaid = true;
      state.economy.visitOperationPaidCount = (state.economy.visitOperationPaidCount ?? 0) + 1;
      state.economy.visitOperationEarnedRm = (state.economy.visitOperationEarnedRm ?? 0) + feeRm;
      addLedger(
        state,
        'income',
        `${VISIT_OPERATION_FEE_LABEL} (#${patient.queueNumber})`,
        feeRm
      );
      recordOperatingIncome(state, feeRm);

      if (!state.economy.firstVisitPayoutNotified) {
        state.economy.firstVisitPayoutNotified = true;
        addAlert(
          state,
          'info',
          `${VISIT_OPERATION_FEE_LABEL} +RM ${feeRm} (Lawatan #${patient.queueNumber} selesai)`,
          `Setiap lawatan selesai dibayar RM ${feeRm} terus ke Baki Tunai dan Lebihan Operasi (60 min). Bonus masa tunggu diselesaikan pada tamat syif.`
        );
        addPA(
          state,
          `${VISIT_OPERATION_FEE_LABEL} (+RM ${feeRm}) diterima bagi lawatan selesai pertama (#${patient.queueNumber}).`,
          'routine'
        );
      }
    }
  }
}

function routePatientToExit(state: SimState, patient: Patient, note: string): void {
  releasePatientSlot(state, patient, false);
  const prevState = patient.state;
  patient.state = 'exiting';
  patient.delayReason = null;
  patient.seatedBenchId = null;
  const path = findPath(state, { x: patient.tileX, y: patient.tileY }, ENTRANCE_EXIT_TILE);
  patient.path = path ?? [];
  logTransition(state, patient.id, prevState, 'exiting', note);
}

function buildRouteForStream(stream: PatientStream, rng: ReturnType<typeof createRng>): ServiceKind[] {
  switch (stream) {
    case 'susulan':
      return ['registration', 'vitals', 'consultation', 'pharmacy'];
    case 'walkin':
      return rng.next() < 0.65
        ? ['registration', 'screening', 'consultation', 'pharmacy']
        : ['registration', 'screening', 'consultation'];
    case 'observation':
      return ['registration', 'screening', 'consultation', 'observation'];
    case 'urgent':
      // Enters via screening and gets priority at next available compatible station
      return rng.next() < 0.7
        ? ['screening', 'consultation', 'pharmacy']
        : ['screening', 'consultation', 'observation'];
  }
}

function spawnPatient(
  state: SimState,
  stream: PatientStream,
  options?: { forcedMaladies?: MaladyId[]; contractBatchId?: string }
): Patient {
  const rng = createRng(state.rngState);
  const id = `pat_${++state.counters.patient}`;
  const queueNumber = String(++state.counters.queueNum);
  const name = rng.pick(PATIENT_NAMES);
  const baseRoute: ServiceKind[] = options?.contractBatchId
    ? ['registration', 'screening']
    : buildRouteForStream(stream, rng);
  const maxPatience = stream === 'urgent' ? 88 : rng.nextInt(95, 110);
  const avatarVariant = rng.nextInt(0, 11);
  state.rngState = rng.getState();

  // Resolve deterministic maladies (pure, never mutates rngState!)
  const maladies: MaladyId[] =
    options?.forcedMaladies && options.forcedMaladies.length > 0
      ? [...options.forcedMaladies]
      : options?.contractBatchId
      ? [getDefaultPatientMaladies(state.seed, id)[0]]
      : getDefaultPatientMaladies(state.seed, id);

  const isCombined = !options?.contractBatchId && maladies.length >= 2 && maladies[0] !== maladies[1];

  // For Kes Gabungan patients, expand the consultation stop into 2 sequential requirements
  // (a matching combination fixture completes both in one session and skips the 2nd consultation stop!)
  const route: ServiceKind[] = [];
  for (const step of baseRoute) {
    route.push(step);
    if (step === 'consultation' && isCombined) {
      route.push('consultation');
    }
  }

  const treatmentReqs: TreatmentRequirement[] = options?.contractBatchId
    ? []
    : maladies.map((m) => ({ malady: m, completed: false }));

  const patient: Patient = {
    id,
    queueNumber,
    name,
    stream,
    priority: stream === 'urgent' ? 1 : 0,
    route,
    routeIndex: 0,
    state: 'arriving',
    x: ENTRANCE_SPAWN_TILE.x,
    y: ENTRANCE_SPAWN_TILE.y,
    tileX: ENTRANCE_SPAWN_TILE.x,
    tileY: ENTRANCE_SPAWN_TILE.y,
    facing: 'N',
    path: [],
    targetRoomId: null,
    slotType: 'none',
    spawnTick: state.tick,
    finishTick: null,
    totalWaitTicks: 0,
    currentWaitTicks: 0,
    unavailableWaitTicks: 0,
    patience: maxPatience,
    maxPatience,
    delayReason: null,
    outcome: null,
    outcomeRecorded: false,
    avatarVariant,
    seatedBenchId: null,
    maladies,
    treatmentReqs,
    activeTreatmentMaladies: [],
    treatmentRouteMode: isCombined ? 'sequential' : 'single',
    treatmentNotice: isCombined ? 'Rawatan berperingkat' : null,
    contractBatchId: options?.contractBatchId ?? null,
    contractCounted: false,
    boughtVending: false,
  };

  state.patients.push(patient);
  logTransition(state, patient.id, 'none', 'arriving', `${stream} (${route.join(' -> ')})`);

  if (stream === 'urgent') {
    addAlert(
      state,
      'urgent',
      `Kes Segera Tiba: ${patient.name} (#${queueNumber})`,
      'Pesakit terus ke Bilik Saringan dengan keutamaan giliran tanpa membatalkan rawatan semasa.'
    );
    addPA(
      state,
      `Perhatian staf Saringan, kes segera #${queueNumber} baru tiba di pintu masuk.`,
      'urgent'
    );
  } else {
    emitSoundCue(state, 'patient_arrive', `Ketibaan #${queueNumber}`);
  }

  return patient;
}

function getIncompleteReqs(state: SimState, patient: Patient): TreatmentRequirement[] {
  if (!patient.treatmentReqs) {
    const mals = patient.maladies ?? getDefaultPatientMaladies(state.seed, patient.id);
    patient.maladies = mals;
    patient.treatmentReqs = mals.map((m) => ({ malady: m, completed: false }));
  }
  return patient.treatmentReqs.filter((r) => !r.completed);
}

function findReachableRoomFixture(
  state: SimState,
  room: Room,
  predicate: (f: Fixture) => boolean
): Fixture | null {
  for (const f of getRoomFixtures(state, room.id)) {
    if (!predicate(f)) continue;
    if (isFixtureReachable(state, f, false)) return f;
  }
  return null;
}

function roomHasReadyCombinationFixtureFor(
  state: SimState,
  room: Room,
  patient: Patient
): Fixture | null {
  if (room.kind !== 'consultation') return null;
  const incomplete = getIncompleteReqs(state, patient);
  if (incomplete.length < 2) return null;
  const comboDef = getCombinationFixtureForPair(incomplete[0].malady, incomplete[1].malady);
  if (!comboDef) return null;
  return findReachableRoomFixture(
    state,
    room,
    (f) => f.kind === comboDef.kind && (f.stock ?? 0) > 0
  );
}

function roomHasReadySpecialistFixtureFor(
  state: SimState,
  room: Room,
  malady: MaladyId
): Fixture | null {
  if (room.kind !== 'consultation') return null;
  const specKind = getSpecialistFixtureForMalady(malady);
  if (!specKind) return null;
  return findReachableRoomFixture(state, room, (f) => f.kind === specKind);
}

function describeUnavailabilityReason(state: SimState, service: ServiceKind): string {
  const matchingRooms = state.rooms.filter((r) =>
    ROOM_DEFS[r.kind].servicesProvided.includes(service)
  );
  if (matchingRooms.length === 0) {
    return `Tiada ${SERVICE_LABELS[service]} dibina di klinik`;
  }
  const openRooms = matchingRooms.filter((r) => !r.closed);
  if (openRooms.length === 0) {
    return `${SERVICE_LABELS[service]} ditutup sementara`;
  }
  const reasons = openRooms.map((r) => evaluateRoomReadiness(state, r).reason).filter(Boolean) as string[];
  if (reasons.some((r) => r.includes('hujan'))) return 'Laluan tersekat hujan lebat';
  if (reasons.some((r) => r.includes('staf'))) return `Tiada staf bertugas di ${SERVICE_LABELS[service]}`;
  if (reasons.some((r) => r.includes('pintu'))) return `${SERVICE_LABELS[service]} belum mempunyai pintu`;
  if (reasons.some((r) => r.includes('Perlu'))) return reasons[0];
  return `${SERVICE_LABELS[service]} tidak dapat dicapai`;
}

function tryAssignPatientToNextStation(state: SimState, patient: Patient): boolean {
  if (patient.routeIndex >= patient.route.length) {
    // Route finished!
    recordOutcomeOnce(state, patient, 'completed');
    routePatientToExit(state, patient, 'Semua hentian selesai');
    return true;
  }

  const neededService = patient.route[patient.routeIndex];
  const candidateRooms = state.rooms.filter(
    (r) => ROOM_DEFS[r.kind].servicesProvided.includes(neededService) && !r.closed
  );

  let bestRoom: Room | null = null;
  let bestPath: GridPos[] | null = null;
  let bestScore = Infinity;

  const incomplete = neededService === 'consultation' ? getIncompleteReqs(state, patient) : [];

  for (const room of candidateRooms) {
    const readiness = evaluateRoomReadiness(state, room);
    if (!readiness.operational) continue;

    const waitTile = getRoomWaitingTile(state, room);
    if (!waitTile) continue;

    const path = findPath(state, { x: patient.tileX, y: patient.tileY }, waitTile);
    if (!path) continue;

    // Effective load accounts for dual observation capacity when extra_obs_chair is ready
    const activeCount =
      (room.activePatientId !== null ? 1 : 0) + (room.secondaryPatientId ? 1 : 0);
    const hasExtraObs =
      room.kind === 'observation' &&
      findReachableRoomFixture(state, room, (f) => f.kind === 'extra_obs_chair') !== null;
    const capacityDivisor = hasExtraObs ? 1.7 : 1;
    const load = (room.reservations.length + room.queue.length + activeCount) / capacityDivisor;

    // Slight preference for consultation room equipped with matching combo/specialist fixture
    let equipmentBonus = 0;
    if (neededService === 'consultation') {
      if (roomHasReadyCombinationFixtureFor(state, room, patient)) {
        equipmentBonus = -3.2;
      } else if (incomplete.length > 0 && roomHasReadySpecialistFixtureFor(state, room, incomplete[0].malady)) {
        equipmentBonus = -1.6;
      }
    }

    const score = load * 4 + path.length * 0.25 + equipmentBonus;

    if (score < bestScore || (score === bestScore && bestRoom && room.id < bestRoom.id)) {
      bestScore = score;
      bestRoom = room;
      bestPath = path;
    }
  }

  if (bestRoom && bestPath) {
    reserveStationAtomically(state, patient, bestRoom, bestPath);
    // If already standing at the waiting tile, convert immediately!
    if (bestPath.length === 0) {
      convertReservationToQueue(state, patient, bestRoom);
    }
    return true;
  }

  // Station unavailable: enter/stay in waiting with clear reason
  const prevState = patient.state;
  patient.state = 'waiting';
  patient.slotType = 'none';
  patient.targetRoomId = null;
  patient.path = [];
  patient.delayReason = describeUnavailabilityReason(state, neededService);
  if (prevState !== 'waiting') {
    logTransition(state, patient.id, prevState, 'waiting', patient.delayReason);
  }
  return false;
}

function stepEntityMovement(
  state: SimState,
  entity: { x: number; y: number; tileX: number; tileY: number; facing: StaffMember['facing']; path: GridPos[] },
  speed: number,
  ignoreFlood = false
): 'moving' | 'arrived' | 'blocked' {
  if (entity.path.length === 0) return 'arrived';

  const nextStep = entity.path[0];
  // Verify the next step is still walkable and traversable
  if (!canStepBetween(state, entity.tileX, entity.tileY, nextStep.x, nextStep.y, { ignoreFlood })) {
    return 'blocked';
  }

  const dx = nextStep.x - entity.x;
  const dy = nextStep.y - entity.y;
  const dist = Math.hypot(dx, dy);

  const dir = dirBetween(entity.tileX, entity.tileY, nextStep.x, nextStep.y);
  if (dir) entity.facing = dir;

  if (dist <= speed) {
    entity.x = nextStep.x;
    entity.y = nextStep.y;
    entity.tileX = nextStep.x;
    entity.tileY = nextStep.y;
    entity.path.shift();
    return entity.path.length === 0 ? 'arrived' : 'moving';
  }

  entity.x += (dx / dist) * speed;
  entity.y += (dy / dist) * speed;
  return 'moving';
}

function getPatientWaitingComfortMultiplier(state: SimState, patient: Patient): number {
  let benches = 0;
  let signs = 0;
  let nearBackrestBench = false;
  let nearWallFan = false;

  for (const f of state.fixtures) {
    if (f.kind === 'bench' || f.kind === 'backrest_bench') benches++;
    if (f.kind === 'sign') signs++;
    if (f.kind === 'backrest_bench' && isFixtureReachable(state, f)) {
      const d = Math.hypot(patient.tileX - f.x, patient.tileY - f.y);
      if (d <= BACKREST_BENCH_RADIUS_TILES) nearBackrestBench = true;
    }
    if (f.kind === 'wall_fan') {
      const d = Math.hypot(patient.tileX - f.x, patient.tileY - f.y);
      if (d <= WALL_FAN_RADIUS_TILES) nearWallFan = true;
    }
  }

  const benchBonus = Math.min(0.28, benches * 0.045);
  const signBonus = Math.min(0.18, signs * 0.065);
  const backrestBonus = nearBackrestBench ? BACKREST_BENCH_PATIENCE_REDUCTION : 0;
  const fanBonus = nearWallFan ? WALL_FAN_PATIENCE_REDUCTION : 0;

  return Math.max(
    WAITING_PATIENCE_MIN_MULTIPLIER,
    1 - benchBonus - signBonus - backrestBonus - fanBonus
  );
}

function applyDeferredEditsForRoom(state: SimState, room: Room): void {
  if (
    room.activePatientId !== null ||
    room.secondaryPatientId !== null ||
    room.deferredEdits.length === 0
  ) {
    return;
  }

  const edits = [...room.deferredEdits];
  room.deferredEdits = [];

  for (const edit of edits) {
    const check = validateFixturePlacement(state, edit.kind, edit.x, edit.y, edit.rotation);
    if (!check.valid || check.deferredRoomId) {
      addAlert(
        state,
        'info',
        `Suntingan Tertangguh Dibatalkan (${room.name})`,
        `${FIXTURE_DEFS[edit.kind].shortLabel} tidak dapat dipasang: ${check.reason ?? 'tidak sah'}. Tiada caj dikenakan.`
      );
      continue;
    }

    const fixId = `fix_${++state.counters.fixture}`;
    const def = FIXTURE_DEFS[edit.kind];
    const off = rotateOffset(def.useOffset.dx, def.useOffset.dy, edit.rotation);
    state.fixtures.push({
      id: fixId,
      kind: edit.kind,
      x: edit.x,
      y: edit.y,
      rotation: edit.rotation,
      roomId: room.id,
      useTile: { x: edit.x + off.dx, y: edit.y + off.dy },
      ...initFixtureStockFields(edit.kind),
    });
    const tile = getTile(state, edit.x, edit.y);
    if (tile) tile.fixtureId = fixId;

    addLedger(state, 'furniture', `Pasang ${def.label} (${room.name})`, -def.cost);
    state.topologyVersion++;
    state.stationVersion++;
    emitSoundCue(state, 'build', `Pasang ${def.shortLabel}`);
  }
}

function findRestRoom(state: SimState): Room | null {
  for (const r of state.rooms) {
    if (r.kind !== 'staff_rest' || r.closed) continue;
    const missing = getMissingRoomFixtures(state, r);
    if (missing.length === 0 && getRoomDoors(state, r.id).length > 0) {
      return r;
    }
  }
  return null;
}

function findNextFloodedTile(state: SimState, from: GridPos): GridPos | null {
  let best: GridPos | null = null;
  let bestDist = Infinity;
  for (const t of state.tiles) {
    if (!t.flooded) continue;
    const d = Math.abs(t.x - from.x) + Math.abs(t.y - from.y);
    if (d < bestDist) {
      bestDist = d;
      best = { x: t.x, y: t.y };
    }
  }
  return best;
}

function updateStaff(state: SimState): void {
  for (const staff of state.staff) {
    if (staff.state === 'serving' || staff.state === 'deployed') {
      // Controlled by active room service loop or away on BIUS operation
      continue;
    }

    // Handle break logic
    if (staff.onBreak) {
      const restRoom = findRestRoom(state);
      if (restRoom) {
        const restTile = getRoomPrimaryUseTile(state, restRoom);
        if (restTile && (staff.tileX !== restTile.x || staff.tileY !== restTile.y)) {
          if (staff.path.length === 0) {
            const p = findPath(state, { x: staff.tileX, y: staff.tileY }, restTile);
            if (p) {
              staff.path = p;
              staff.state = 'break_walking';
            } else {
              // Rest in place if rest room temporarily unreachable
              staff.state = 'resting';
            }
          }
          if (staff.state === 'break_walking') {
            const move = stepEntityMovement(state, staff, STAFF_WALK_SPEED);
            if (move === 'blocked') {
              staff.path = [];
            } else if (move === 'arrived') {
              staff.state = 'resting';
            }
          }
        } else {
          staff.state = 'resting';
        }
      } else {
        staff.state = 'resting';
      }

      if (staff.state === 'resting') {
        const inRestRoom =
          restRoom !== null &&
          staff.tileX >= restRoom.x &&
          staff.tileX < restRoom.x + restRoom.w &&
          staff.tileY >= restRoom.y &&
          staff.tileY < restRoom.y + restRoom.h;
        const hasRecliner =
          inRestRoom &&
          restRoom !== null &&
          findReachableRoomFixture(state, restRoom, (f) => f.kind === 'recliner_chair') !== null;
        const recoverRate = inRestRoom
          ? hasRecliner
            ? 0.16 * (1 + RECLINER_RECOVERY_BOOST)
            : 0.16
          : 0.08;
        staff.fatigue = Math.max(0, staff.fatigue - recoverRate);
        if (staff.fatigue <= 12) {
          staff.onBreak = false;
          staff.state = 'idle';
          state.stationVersion++;
          logTransition(state, staff.id, 'resting', 'idle', 'Tamat rehat, kembali bertugas');
        }
      }
      continue;
    }

    // Pending break (if not currently serving)
    if (staff.pendingBreak) {
      staff.pendingBreak = false;
      staff.onBreak = true;
      staff.state = 'break_walking';
      staff.path = [];
      state.stationVersion++;
      logTransition(state, staff.id, 'idle', 'break_walking', 'Mula rehat');
      continue;
    }

    // Pending reassignment (if not currently serving)
    if (staff.pendingAssignedRoomId !== null) {
      const nextRoomId =
        staff.pendingAssignedRoomId === UNASSIGN_SENTINEL ? null : staff.pendingAssignedRoomId;
      staff.assignedRoomId = nextRoomId;
      staff.pendingAssignedRoomId = null;
      staff.path = [];
      staff.state = 'idle';
      state.stationVersion++;
      logTransition(state, staff.id, 'idle', 'walking', `Ditugaskan semula ke ${nextRoomId ?? 'tiada'}`);
    }

    // General worker mopping flooded tiles
    if (staff.role === 'general') {
      if (staff.mopTargetTile) {
        const targetTile = getTile(state, staff.mopTargetTile.x, staff.mopTargetTile.y);
        if (!targetTile || !targetTile.flooded) {
          // Tile already cleared; find another flooded tile
          staff.mopTargetTile = findNextFloodedTile(state, { x: staff.tileX, y: staff.tileY });
          staff.path = [];
          if (!staff.mopTargetTile) {
            staff.state = 'idle';
            checkFloodFullyCleared(state);
          }
          continue;
        }

        const manhattan =
          Math.abs(staff.tileX - targetTile.x) + Math.abs(staff.tileY - targetTile.y);
        if (manhattan <= 1) {
          staff.state = 'mopping';
          staff.path = [];
          const dir = dirBetween(staff.tileX, staff.tileY, targetTile.x, targetTile.y);
          if (dir) staff.facing = dir;
          // ~5 in-game minutes per tile (180 ticks) adjusted by speedMultiplier
          targetTile.mopProgress = Math.min(100, targetTile.mopProgress + 0.56 * staff.speedMultiplier);
          staff.fatigue = Math.min(100, staff.fatigue + 0.015 * staff.staminaRate);

          if (targetTile.mopProgress >= 100) {
            targetTile.flooded = false;
            targetTile.mopProgress = 0;
            staff.servedCount++;
            state.topologyVersion++;
            state.stationVersion++;
            emitSoundCue(state, 'mop_done', `Petak (${targetTile.x},${targetTile.y}) kering`);
            logTransition(
              state,
              staff.id,
              'mopping',
              'idle',
              `Selesai mop petak (${targetTile.x},${targetTile.y})`
            );
            staff.mopTargetTile = findNextFloodedTile(state, { x: staff.tileX, y: staff.tileY });
            if (!staff.mopTargetTile) {
              staff.state = 'idle';
              checkFloodFullyCleared(state);
            }
          }
          continue;
        }

        // Walk to an adjacent walkable tile next to the flooded tile
        if (staff.path.length === 0) {
          const adj = findNearestWalkableAdjacent(
            state,
            staff.mopTargetTile,
            { x: staff.tileX, y: staff.tileY }
          );
          if (adj) {
            staff.path = adj.path;
            staff.state = 'walking';
          } else {
            staff.mopTargetTile = null;
            staff.state = 'idle';
          }
        }
        if (staff.path.length > 0) {
          const move = stepEntityMovement(state, staff, STAFF_WALK_SPEED);
          if (move === 'blocked') {
            staff.path = [];
          }
        }
        continue;
      }

      // Gentle idle fatigue recovery for general worker
      staff.fatigue = Math.max(0, staff.fatigue - 0.012);
      continue;
    }

    // Clinical staff walk to their assigned room stand tile
    if (staff.assignedRoomId) {
      const room = state.rooms.find((r) => r.id === staff.assignedRoomId);
      if (!room) {
        staff.assignedRoomId = null;
        staff.state = 'idle';
        continue;
      }

      const standTile = getRoomStaffStandTile(state, room);
      if (staff.tileX !== standTile.x || staff.tileY !== standTile.y) {
        if (staff.path.length === 0) {
          const p = findPath(state, { x: staff.tileX, y: staff.tileY }, standTile);
          if (p) {
            staff.path = p;
            staff.state = 'walking';
          } else {
            staff.state = 'idle';
          }
        }
        if (staff.path.length > 0) {
          const move = stepEntityMovement(state, staff, STAFF_WALK_SPEED);
          if (move === 'blocked') {
            staff.path = [];
          } else if (move === 'arrived') {
            staff.state = 'idle';
            state.stationVersion++;
          }
        }
      } else {
        staff.state = 'idle';
        // Slight idle recovery when waiting between patients
        staff.fatigue = Math.max(0, staff.fatigue - 0.008);
      }
    } else {
      staff.state = 'idle';
      staff.fatigue = Math.max(0, staff.fatigue - 0.015);
    }
  }
}

function checkFloodFullyCleared(state: SimState): void {
  if (!state.weather.floodTriggered || state.weather.floodCleared) return;
  const anyFlooded = state.tiles.some((t) => t.flooded);
  if (!anyFlooded) {
    state.weather.floodCleared = true;
    state.topologyVersion++;
    state.stationVersion++;
    addPA(
      state,
      'Laluan berbumbung kini telah dimop dan selamat digunakan semula. Terima kasih Encik Razak.',
      'weather'
    );
    addAlert(
      state,
      'info',
      'Laluan Berbumbung Dibuka Semula',
      'Semua petak bertakung air telah dibersihkan. Laluan pintas kini pulih seperti biasa.'
    );
  }
}

interface ServicePlan {
  durationTicks: number;
  activeFixtureId: string | null;
  usedCombinedFixture: boolean;
  treatedMaladies: MaladyId[];
  treatmentMode: 'single' | 'sequential' | 'combined';
  notice: string | null;
  consumedStockFixture: Fixture | null;
  usedUpgradeFixture: Fixture | null;
}

function computeServicePlan(
  state: SimState,
  room: Room,
  patient: Patient,
  staff: StaffMember
): ServicePlan {
  const def = ROOM_DEFS[room.kind];
  const fatigueFactor = staff.fatigue >= 75 ? 1.22 : staff.fatigue >= 55 ? 1.08 : 1.0;
  let baseMinutes = def.baseServiceMinutes;
  let effectiveMinutes = baseMinutes;
  let activeFixtureId: string | null = null;
  let usedCombinedFixture = false;
  let treatedMaladies: MaladyId[] = [];
  let treatmentMode: 'single' | 'sequential' | 'combined' =
    patient.treatmentReqs.length >= 2 ? 'sequential' : 'single';
  let notice: string | null = null;
  let consumedStockFixture: Fixture | null = null;
  let usedUpgradeFixture: Fixture | null = null;

  if (room.kind === 'registration') {
    const terminal = findReachableRoomFixture(state, room, (f) => f.kind === 'fast_reg_terminal');
    if (terminal && patient.stream === 'susulan') {
      effectiveMinutes = baseMinutes * (1 - FAST_REG_SUSULAN_SAVING);
      activeFixtureId = terminal.id;
      usedUpgradeFixture = terminal;
    }
  } else if (room.kind === 'screening') {
    const trolley = findReachableRoomFixture(state, room, (f) => f.kind === 'vitals_trolley');
    if (trolley && patient.stream !== 'urgent') {
      effectiveMinutes = baseMinutes * (1 - VITALS_TROLLEY_ROUTINE_SAVING);
      activeFixtureId = trolley.id;
      usedUpgradeFixture = trolley;
    }
    const distMod = getActiveDistrictBenefitModifiers(state);
    if (distMod.screeningSpeedMultiplier < 1) {
      effectiveMinutes *= distMod.screeningSpeedMultiplier;
    }
  } else if (room.kind === 'pharmacy') {
    const rack = findReachableRoomFixture(state, room, (f) => f.kind === 'prepack_med_rack');
    if (rack) {
      if ((rack.stock ?? 0) > 0) {
        effectiveMinutes = baseMinutes * (1 - PREPACK_PHARMACY_SAVING);
        activeFixtureId = rack.id;
        consumedStockFixture = rack;
        usedUpgradeFixture = rack;
      } else {
        notice = 'Rak Ubat Prabungkus habis stok — serahan biasa';
      }
    }
  } else if (room.kind === 'consultation') {
    const incomplete = getIncompleteReqs(state, patient);
    const examSet = findReachableRoomFixture(state, room, (f) => f.kind === 'integrated_exam_set');

    if (patient.treatmentReqs.length >= 2 && incomplete.length >= 2) {
      const mA = incomplete[0].malady;
      const mB = incomplete[1].malady;
      const matchingComboEntry = getCombinationFixtureForPair(mA, mB);
      const comboFixture = matchingComboEntry
        ? findReachableRoomFixture(state, room, (f) => f.kind === matchingComboEntry.kind)
        : null;

      if (comboFixture && (comboFixture.stock ?? 0) > 0) {
        const seqEquivMinutes =
          CONSULT_BASIC_PORTION_MINUTES +
          CONSULT_MALADY_PORTION_MINUTES +
          CONSULT_SEQ_STEP2_BASIC_MINUTES +
          CONSULT_MALADY_PORTION_MINUTES; // 17.5 min
        baseMinutes = seqEquivMinutes;
        const examSavingMin = examSet
          ? CONSULT_BASIC_PORTION_MINUTES * INTEGRATED_EXAM_BASIC_SAVING
          : 0;
        const rawComboMinutes = seqEquivMinutes * COMBINED_SESSION_TIME_RATIO - examSavingMin;
        effectiveMinutes = Math.max(
          seqEquivMinutes * (1 - MAX_STACKED_SPEED_REDUCTION),
          rawComboMinutes
        );
        activeFixtureId = comboFixture.id;
        usedCombinedFixture = true;
        treatedMaladies = [mA, mB];
        treatmentMode = 'combined';
        consumedStockFixture = comboFixture;
        usedUpgradeFixture = comboFixture;
        notice = `Rawatan gabungan (${MALADY_SHORT_NAMES[mA]} + ${MALADY_SHORT_NAMES[mB]})`;
      } else {
        // Basic sequential route — Step 1 of 2
        const targetMalady = mA;
        baseMinutes = CONSULT_BASIC_PORTION_MINUTES + CONSULT_MALADY_PORTION_MINUTES;
        const specKind = getSpecialistFixtureForMalady(targetMalady);
        const specFix = specKind
          ? findReachableRoomFixture(state, room, (f) => f.kind === specKind)
          : null;
        const specSaving =
          specFix && specKind ? (getUpgradeEntry(specKind)?.serviceSaving ?? 0.3) : 0;

        const basicSavingMin = examSet
          ? CONSULT_BASIC_PORTION_MINUTES * INTEGRATED_EXAM_BASIC_SAVING
          : 0;
        const specSavingMin = specFix ? baseMinutes * specSaving : 0;
        const totalSavingMin = Math.min(
          baseMinutes * MAX_STACKED_SPEED_REDUCTION,
          basicSavingMin + specSavingMin
        );
        effectiveMinutes = baseMinutes - totalSavingMin;
        activeFixtureId = specFix?.id ?? examSet?.id ?? null;
        usedUpgradeFixture = specFix ?? examSet ?? null;
        treatedMaladies = [targetMalady];
        treatmentMode = 'sequential';
        notice =
          comboFixture && (comboFixture.stock ?? 0) <= 0
            ? 'Rawatan berperingkat (stok pod gabungan habis)'
            : 'Rawatan berperingkat';
      }
    } else if (patient.treatmentReqs.length >= 2 && incomplete.length === 1) {
      // Basic sequential route — Step 2 of 2
      const targetMalady = incomplete[0].malady;
      baseMinutes = CONSULT_SEQ_STEP2_BASIC_MINUTES + CONSULT_MALADY_PORTION_MINUTES;
      const specKind = getSpecialistFixtureForMalady(targetMalady);
      const specFix = specKind
        ? findReachableRoomFixture(state, room, (f) => f.kind === specKind)
        : null;
      const specSaving =
        specFix && specKind ? (getUpgradeEntry(specKind)?.serviceSaving ?? 0.3) : 0;

      const basicSavingMin = examSet
        ? CONSULT_SEQ_STEP2_BASIC_MINUTES * INTEGRATED_EXAM_BASIC_SAVING
        : 0;
      const specSavingMin = specFix ? baseMinutes * specSaving : 0;
      const totalSavingMin = Math.min(
        baseMinutes * MAX_STACKED_SPEED_REDUCTION,
        basicSavingMin + specSavingMin
      );
      effectiveMinutes = baseMinutes - totalSavingMin;
      activeFixtureId = specFix?.id ?? examSet?.id ?? null;
      usedUpgradeFixture = specFix ?? examSet ?? null;
      treatedMaladies = [targetMalady];
      treatmentMode = 'sequential';
      notice = 'Rawatan berperingkat (Fasa 2/2)';
    } else {
      // Single-malady consultation
      const targetMalady = incomplete[0]?.malady ?? patient.maladies[0] ?? 'bayang_tertinggal';
      baseMinutes = CONSULT_BASIC_PORTION_MINUTES + CONSULT_MALADY_PORTION_MINUTES;
      const specKind = getSpecialistFixtureForMalady(targetMalady);
      const specFix = specKind
        ? findReachableRoomFixture(state, room, (f) => f.kind === specKind)
        : null;
      const specSaving =
        specFix && specKind ? (getUpgradeEntry(specKind)?.serviceSaving ?? 0.3) : 0;

      const basicSavingMin = examSet
        ? CONSULT_BASIC_PORTION_MINUTES * INTEGRATED_EXAM_BASIC_SAVING
        : 0;
      const specSavingMin = specFix ? baseMinutes * specSaving : 0;
      const totalSavingMin = Math.min(
        baseMinutes * MAX_STACKED_SPEED_REDUCTION,
        basicSavingMin + specSavingMin
      );
      effectiveMinutes = baseMinutes - totalSavingMin;
      activeFixtureId = specFix?.id ?? examSet?.id ?? null;
      usedUpgradeFixture = specFix ?? examSet ?? null;
      treatedMaladies = [targetMalady];
      treatmentMode = 'single';
    }
  }

  // Enforce stacked reduction cap & minimum duration floor
  const cappedMinutes = Math.max(
    baseMinutes * (1 - MAX_STACKED_SPEED_REDUCTION),
    effectiveMinutes
  );
  const minTicks = MIN_SERVICE_TICKS_BY_ROOM[room.kind] ?? 36;
  const durationTicks = Math.max(
    minTicks,
    Math.round((cappedMinutes * TICKS_PER_GAME_MINUTE * fatigueFactor) / staff.speedMultiplier)
  );

  return {
    durationTicks,
    activeFixtureId,
    usedCombinedFixture,
    treatedMaladies,
    treatmentMode,
    notice,
    consumedStockFixture,
    usedUpgradeFixture,
  };
}

function recordContractScreeningCompletion(state: SimState, patient: Patient): void {
  if (!patient.contractBatchId || patient.contractCounted) return;
  patient.contractCounted = true;

  const contract = state.economy.contract;
  if (contract.status !== 'active' || contract.id !== patient.contractBatchId) return;
  if (contract.deadlineTick !== null && state.tick > contract.deadlineTick) return;

  contract.completedCount++;
  if (contract.completedCount >= contract.targetCount && !contract.paid) {
    contract.status = 'completed';
    contract.paid = true;
    state.economy.contractEarnedRm += contract.payoutRm;
    addLedger(
      state,
      'income',
      `Bayaran ${contract.label} (${contract.completedCount}/${contract.targetCount})`,
      contract.payoutRm
    );
    allocateRealisedContractIncome(
      state,
      contract.payoutRm,
      contract.acceptedTick ?? 0,
      state.tick
    );
    emitSoundCue(state, 'build', 'Bayaran Program Saringan diterima');
    addAlert(
      state,
      'info',
      `Program Saringan Komuniti Selesai (+RM ${contract.payoutRm})`,
      `Semua ${contract.targetCount} peserta saringan berjaya disiapkan sebelum tarikh akhir. Bayaran telah dimasukkan ke baki klinik.`
    );
    addPA(
      state,
      'Program Saringan Komuniti Bandar Kangar telah mencapai sasaran. Terima kasih kepada pasukan daftar dan saringan.',
      'routine'
    );
  }
}

function completePatientStationService(
  state: SimState,
  room: Room,
  patient: Patient,
  usedCombinedFixture: boolean
): void {
  const def = ROOM_DEFS[room.kind];
  if (def.supplyCostPerVisit > 0) {
    addLedger(
      state,
      'supplies',
      `Bekalan ${def.shortLabel} (#${patient.queueNumber})`,
      -def.supplyCostPerVisit
    );
    recordOperatingExpense(state, def.supplyCostPerVisit);
  }

  // Advance any active BIUS district-benefit clinic follow-up objective
  if (state.bius?.districtBenefits.length) {
    for (const benefit of state.bius.districtBenefits) {
      if (!benefit.active || benefit.followupCompleted) continue;
      const matchesTekanan =
        benefit.id === 'tekanan_kangar' &&
        (room.kind === 'screening' || (room.kind === 'consultation' && patient.stream === 'susulan'));
      const matchesDenggi =
        benefit.id === 'bebas_denggi' &&
        (room.kind === 'screening' || patient.stream === 'walkin');
      if (matchesTekanan || matchesDenggi) {
        benefit.followupProgress = Math.min(benefit.followupTarget, benefit.followupProgress + 1);
        if (benefit.followupProgress >= benefit.followupTarget) {
          benefit.followupCompleted = true;
          addAlert(
            state,
            'info',
            `Faedah Daerah Dikekalkan: ${benefit.label}`,
            'Objektif susulan klinik selesai. Faedah daerah kekal aktif sepanjang syif.'
          );
        }
      }
    }
  }

  room.totalServed++;

  // Place patient back at door/waiting tile smoothly so they can walk out
  const exitDoorTile = getRoomWaitingTile(state, room);
  if (exitDoorTile) {
    patient.x = exitDoorTile.x;
    patient.y = exitDoorTile.y;
    patient.tileX = exitDoorTile.x;
    patient.tileY = exitDoorTile.y;
  }
  patient.targetRoomId = null;
  patient.slotType = 'none';

  const finishedService = patient.route[patient.routeIndex];

  if (finishedService === 'screening') {
    recordContractScreeningCompletion(state, patient);
  }

  if (finishedService === 'consultation') {
    if (usedCombinedFixture) {
      for (const req of patient.treatmentReqs) {
        req.completed = true;
      }
      patient.treatmentRouteMode = 'combined';
    } else {
      const activeSet = new Set(patient.activeTreatmentMaladies);
      let markedAny = false;
      for (const req of patient.treatmentReqs) {
        if (!req.completed && activeSet.has(req.malady)) {
          req.completed = true;
          markedAny = true;
          break;
        }
      }
      if (!markedAny) {
        const firstIncomplete = patient.treatmentReqs.find((r) => !r.completed);
        if (firstIncomplete) firstIncomplete.completed = true;
      }
    }
    patient.activeTreatmentMaladies = [];
  }

  patient.routeIndex++;

  // If a combined fixture completed BOTH maladies in one session, skip the redundant 2nd consultation step while keeping pharmacy/observation/other stops!
  if (
    finishedService === 'consultation' &&
    usedCombinedFixture &&
    patient.route[patient.routeIndex] === 'consultation'
  ) {
    patient.routeIndex++;
  }

  logTransition(
    state,
    patient.id,
    'being_served',
    'walking',
    `Selesai ${SERVICE_LABELS[finishedService]} di ${room.name}${usedCombinedFixture ? ' (Rawatan Gabungan)' : ''}`
  );

  // Route patient to next stop or discharge/referral
  if (patient.routeIndex >= patient.route.length) {
    recordOutcomeOnce(state, patient, 'completed');
    routePatientToExit(
      state,
      patient,
      finishedService === 'observation' ? 'Discaj dari Pemerhatian' : 'Lawatan selesai'
    );
  } else {
    tryAssignPatientToNextStation(state, patient);
  }
}

function updateStations(state: SimState): void {
  for (const room of state.rooms) {
    if (room.kind === 'staff_rest') continue;

    const def = ROOM_DEFS[room.kind];

    // 0. Progress independent secondary monitored observation slot (Kerusi Pemerhatian Tambahan)
    if (room.kind === 'observation' && room.secondaryPatientId !== null) {
      const secPatient = state.patients.find((p) => p.id === room.secondaryPatientId);
      if (!secPatient) {
        room.secondaryPatientId = null;
        room.secondaryProgressTicks = 0;
        room.secondaryDurationTicks = 0;
      } else {
        room.secondaryProgressTicks++;
        if (room.secondaryProgressTicks >= room.secondaryDurationTicks) {
          room.secondaryPatientId = null;
          room.secondaryProgressTicks = 0;
          room.secondaryDurationTicks = 0;
          const monitoringStaff = state.staff.find(
            (s) =>
              s.assignedRoomId === room.id &&
              !s.onBreak &&
              s.state !== 'deployed' &&
              def.eligibleRoles.includes(s.role)
          );
          if (monitoringStaff) monitoringStaff.servedCount++;
          completePatientStationService(state, room, secPatient, false);
          applyDeferredEditsForRoom(state, room);
        }
      }
    }

    // 1. Progress primary active service
    if (room.activePatientId !== null) {
      const patient = state.patients.find((p) => p.id === room.activePatientId);
      const staff = state.staff.find((s) => s.id === room.activeStaffId);

      if (!patient || !staff) {
        room.activePatientId = null;
        room.activeStaffId = null;
        room.activeFixtureId = null;
        room.activeUsedCombined = false;
        room.serviceProgressTicks = 0;
        room.serviceDurationTicks = 0;
      } else {
        room.serviceProgressTicks++;
        // Fatigue accumulation during active service
        const fatigueStep = 0.022 * staff.staminaRate;
        const prevFatigue = staff.fatigue;
        staff.fatigue = Math.min(100, staff.fatigue + fatigueStep);
        if (prevFatigue < 80 && staff.fatigue >= 80) {
          addAlert(
            state,
            'warning',
            `${staff.name} Semakin Letih (${Math.round(staff.fatigue)}%)`,
            'Pertimbangkan untuk menghantar staf berehat di Bilik Rehat selepas rawatan semasa selesai.',
            { actionType: 'focus_staff', actionTargetId: staff.id }
          );
        }

        if (room.serviceProgressTicks >= room.serviceDurationTicks) {
          const usedCombo = room.activeUsedCombined;
          staff.servedCount++;
          room.activePatientId = null;
          room.activeStaffId = null;
          room.activeFixtureId = null;
          room.activeUsedCombined = false;
          room.serviceProgressTicks = 0;
          room.serviceDurationTicks = 0;

          // Staff post-service transition: reassignment or break ALWAYS starts after current service ends!
          staff.state = 'idle';
          if (staff.pendingAssignedRoomId !== null) {
            const nextRoomId =
              staff.pendingAssignedRoomId === UNASSIGN_SENTINEL ? null : staff.pendingAssignedRoomId;
            staff.assignedRoomId = nextRoomId;
            staff.pendingAssignedRoomId = null;
            staff.path = [];
            state.stationVersion++;
            logTransition(
              state,
              staff.id,
              'serving',
              'walking',
              `Tamat rawatan — bergerak ke stesen baharu (${nextRoomId ?? 'tiada'})`
            );
          } else if (staff.pendingBreak) {
            staff.pendingBreak = false;
            staff.onBreak = true;
            staff.state = 'break_walking';
            staff.path = [];
            state.stationVersion++;
            logTransition(state, staff.id, 'serving', 'break_walking', 'Tamat rawatan — mula rehat');
          }

          completePatientStationService(state, room, patient, usedCombo);

          // Apply any deferred furniture edits inside this now-empty room!
          applyDeferredEditsForRoom(state, room);
        }
      }
    }

    // Room is empty: apply any deferred edits right away
    if (
      room.activePatientId === null &&
      room.secondaryPatientId === null &&
      room.deferredEdits.length > 0
    ) {
      applyDeferredEditsForRoom(state, room);
    }

    // 2. If room is closed or not ready, release queued/reserved patients cleanly so they can reroute!
    const readiness = evaluateRoomReadiness(state, room);
    if (room.closed || !readiness.furnished || !readiness.hasDoor) {
      const affectedIds = [...room.reservations, ...room.queue];
      for (const pid of affectedIds) {
        const p = state.patients.find((pt) => pt.id === pid);
        if (p && p.state !== 'finished' && p.state !== 'exiting') {
          releasePatientSlot(state, p, false);
          tryAssignPatientToNextStation(state, p);
        }
      }
      continue;
    }

    // 3. Try starting primary service from queue (if primary slot is free)
    if (room.activePatientId === null && room.queue.length > 0) {
      const readyStaff = state.staff.find((s) => {
        if (s.assignedRoomId !== room.id) return false;
        if (!def.eligibleRoles.includes(s.role)) return false;
        if (s.onBreak || s.state === 'serving' || s.state === 'deployed') return false;
        if (s.pendingAssignedRoomId !== null || s.pendingBreak) return false;
        return (
          s.tileX >= room.x &&
          s.tileX < room.x + room.w &&
          s.tileY >= room.y &&
          s.tileY < room.y + room.h
        );
      });

      if (readyStaff) {
        const nextPid = room.queue.shift()!;
        const patient = state.patients.find((p) => p.id === nextPid);
        if (patient && patient.state !== 'finished' && patient.state !== 'exiting') {
          const useTile = getRoomPrimaryUseTile(state, room);
          if (useTile) {
            patient.x = useTile.x;
            patient.y = useTile.y;
            patient.tileX = useTile.x;
            patient.tileY = useTile.y;
          }

          const plan = computeServicePlan(state, room, patient, readyStaff);

          if (plan.consumedStockFixture) {
            plan.consumedStockFixture.stock = Math.max(
              0,
              (plan.consumedStockFixture.stock ?? 0) - 1
            );
            if (plan.consumedStockFixture.stock === 0) {
              const upg = getUpgradeEntry(plan.consumedStockFixture.kind);
              addAlert(
                state,
                'info',
                `Stok Habis: ${upg?.shortLabel ?? FIXTURE_DEFS[plan.consumedStockFixture.kind].shortLabel}`,
                `Baki stok di ${room.name} telah habis. Pesakit seterusnya akan menggunakan laluan biasa sehingga stok ditambah.`,
                { actionType: 'focus_room', actionTargetId: room.id }
              );
            }
          }
          if (plan.usedUpgradeFixture) {
            plan.usedUpgradeFixture.totalUses = (plan.usedUpgradeFixture.totalUses ?? 0) + 1;
          }

          room.activePatientId = patient.id;
          room.activeStaffId = readyStaff.id;
          room.activeFixtureId = plan.activeFixtureId;
          room.activeUsedCombined = plan.usedCombinedFixture;
          room.serviceProgressTicks = 0;
          room.serviceDurationTicks = plan.durationTicks;

          const prevState = patient.state;
          patient.slotType = 'active';
          patient.targetRoomId = room.id;
          patient.state = 'being_served';
          patient.delayReason = null;
          patient.currentWaitTicks = 0;
          patient.seatedBenchId = null;
          patient.activeTreatmentMaladies = plan.treatedMaladies;
          if (room.kind === 'consultation') {
            patient.treatmentRouteMode = plan.treatmentMode;
            patient.treatmentNotice = plan.notice;
          } else if (plan.notice) {
            patient.treatmentNotice = plan.notice;
          }

          readyStaff.state = 'serving';
          readyStaff.path = [];
          logTransition(
            state,
            patient.id,
            prevState,
            'being_served',
            `Mula rawatan di ${room.name}${plan.notice ? ` — ${plan.notice}` : ''}`
          );
        }
      }
    }

    // 4. Try starting secondary monitored observation slot if extra_obs_chair is reachable AND nurse/MO coverage is active inside the room!
    if (
      room.kind === 'observation' &&
      room.secondaryPatientId === null &&
      room.queue.length > 0
    ) {
      const extraChair = findReachableRoomFixture(state, room, (f) => f.kind === 'extra_obs_chair');
      const coveringStaff = extraChair
        ? state.staff.find((s) => {
            if (s.assignedRoomId !== room.id) return false;
            if (!def.eligibleRoles.includes(s.role)) return false;
            if (s.onBreak || s.state === 'deployed' || s.pendingBreak || s.pendingAssignedRoomId !== null)
              return false;
            return (
              s.tileX >= room.x &&
              s.tileX < room.x + room.w &&
              s.tileY >= room.y &&
              s.tileY < room.y + room.h
            );
          })
        : null;

      if (extraChair && coveringStaff) {
        const nextPid = room.queue.shift()!;
        const patient = state.patients.find((p) => p.id === nextPid);
        if (patient && patient.state !== 'finished' && patient.state !== 'exiting') {
          patient.x = extraChair.useTile.x;
          patient.y = extraChair.useTile.y;
          patient.tileX = extraChair.useTile.x;
          patient.tileY = extraChair.useTile.y;

          const plan = computeServicePlan(state, room, patient, coveringStaff);
          extraChair.totalUses = (extraChair.totalUses ?? 0) + 1;

          room.secondaryPatientId = patient.id;
          room.secondaryProgressTicks = 0;
          room.secondaryDurationTicks = plan.durationTicks;

          const prevState = patient.state;
          patient.slotType = 'active';
          patient.targetRoomId = room.id;
          patient.state = 'being_served';
          patient.delayReason = null;
          patient.currentWaitTicks = 0;
          patient.seatedBenchId = null;
          patient.treatmentNotice = 'Dipantau di Kerusi Pemerhatian Tambahan';
          logTransition(
            state,
            patient.id,
            prevState,
            'being_served',
            `Mula pemantauan (Kerusi 2) di ${room.name}`
          );
        }
      }
    }
  }
}

function updatePatients(state: SimState, prevTopo: number, prevStation: number): void {
  const topologyChanged = state.topologyVersion !== prevTopo;
  const stationChanged = state.stationVersion !== prevStation;

  for (const patient of state.patients) {
    if (patient.state === 'finished') continue;

    if (patient.state === 'arriving') {
      tryAssignPatientToNextStation(state, patient);
      continue;
    }

    if (patient.state === 'being_served') {
      // Handled by station service loop
      continue;
    }

    if (patient.state === 'walking') {
      if (topologyChanged && patient.targetRoomId) {
        // Replan path immediately when walkable map changes (e.g., Hujan Lebat floods breezeway)
        const room = state.rooms.find((r) => r.id === patient.targetRoomId);
        const waitTile = room ? getRoomWaitingTile(state, room) : null;
        if (room && waitTile) {
          const newPath = findPath(state, { x: patient.tileX, y: patient.tileY }, waitTile);
          if (newPath) {
            patient.path = newPath;
          } else {
            // Route blocked! Release reservation atomically so zero reservation leaks!
            releasePatientSlot(state, patient, false);
            patient.state = 'waiting';
            patient.delayReason = 'Laluan tersekat hujan lebat';
            logTransition(state, patient.id, 'walking', 'waiting', 'Laluan tersekat — lepaskan tempahan');
            continue;
          }
        }
      }

      const move = stepEntityMovement(state, patient, PATIENT_WALK_SPEED);
      if (move === 'blocked') {
        // Attempt replan around obstacle
        const room = patient.targetRoomId
          ? state.rooms.find((r) => r.id === patient.targetRoomId)
          : null;
        const waitTile = room ? getRoomWaitingTile(state, room) : null;
        const newPath = waitTile
          ? findPath(state, { x: patient.tileX, y: patient.tileY }, waitTile)
          : null;
        if (newPath) {
          patient.path = newPath;
        } else {
          releasePatientSlot(state, patient, false);
          patient.state = 'waiting';
          patient.delayReason = 'Laluan tersekat — menunggu laluan dibuka';
          logTransition(state, patient.id, 'walking', 'waiting', 'Laluan tersekat — lepaskan tempahan');
        }
      } else if (move === 'arrived') {
        const room = patient.targetRoomId
          ? state.rooms.find((r) => r.id === patient.targetRoomId)
          : null;
        if (room && !room.closed) {
          convertReservationToQueue(state, patient, room);
        } else {
          releasePatientSlot(state, patient, false);
          tryAssignPatientToNextStation(state, patient);
        }
      }
      continue;
    }

    if (patient.state === 'waiting') {
      patient.totalWaitTicks++;
      patient.currentWaitTicks++;
      const comfortMult = getPatientWaitingComfortMultiplier(state, patient);

      if (patient.slotType === 'queue' && patient.targetRoomId) {
        const room = state.rooms.find((r) => r.id === patient.targetRoomId);
        if (!room || room.closed) {
          releasePatientSlot(state, patient, false);
          tryAssignPatientToNextStation(state, patient);
          continue;
        }

        // Check if another newly opened operational room of the same service is completely free or has matching equipment!
        if ((stationChanged || state.tick % 25 === 0) && room.queue.indexOf(patient.id) > 0) {
          const neededService = patient.route[patient.routeIndex];
          const betterRoom = state.rooms.find((r) => {
            if (r.id === room.id || r.closed) return false;
            if (!ROOM_DEFS[r.kind].servicesProvided.includes(neededService)) return false;
            const rd = evaluateRoomReadiness(state, r);
            if (!rd.operational) return false;
            const load =
              r.reservations.length +
              r.queue.length +
              (r.activePatientId ? 1 : 0) +
              (r.secondaryPatientId ? 1 : 0);
            const curLoad = room.queue.indexOf(patient.id) + (room.activePatientId ? 1 : 0);
            const comboPrefer =
              neededService === 'consultation' &&
              roomHasReadyCombinationFixtureFor(state, r, patient) &&
              !roomHasReadyCombinationFixtureFor(state, room, patient);
            return load + 1 < curLoad || (comboPrefer && load <= curLoad);
          });
          if (betterRoom) {
            const waitTile = getRoomWaitingTile(state, betterRoom);
            const path = waitTile
              ? findPath(state, { x: patient.tileX, y: patient.tileY }, waitTile)
              : null;
            if (path) {
              reserveStationAtomically(state, patient, betterRoom, path);
              continue;
            }
          }
        }

        // Explain why waiting in queue
        const rd = evaluateRoomReadiness(state, room);
        if (!rd.staffed) {
          patient.delayReason = `${room.name}: tiada staf bertugas`;
        } else if (room.activePatientId) {
          const posInQ = room.queue.indexOf(patient.id) + 1;
          patient.delayReason = `Menunggu giliran #${posInQ} di ${room.name}`;
        } else {
          patient.delayReason = `Menunggu staf tiba di ${room.name}`;
        }

        // Patience decay while queued (adjusted by active BIUS district benefits)
        const distMod = getActiveDistrictBenefitModifiers(state);
        const decay = (patient.priority > 0 ? 0.05 : 0.036) * comfortMult * distMod.patienceDecayMultiplier;
        patient.patience = Math.max(0, patient.patience - decay);

        if (patient.patience <= 0) {
          releasePatientSlot(state, patient, false);
          recordOutcomeOnce(state, patient, 'left');
          addAlert(
            state,
            'warning',
            `Pesakit Pulang Awal: ${patient.name} (#${patient.queueNumber})`,
            `Menunggu terlalu lama (${Math.round(patient.totalWaitTicks / TICKS_PER_GAME_MINUTE)} min) di ${room.name}.`
          );
          routePatientToExit(state, patient, 'Kesabaran habis — pulang awal');
        }
      } else {
        // Waiting because required station is unavailable / unreachable
        patient.unavailableWaitTicks++;
        if (topologyChanged || stationChanged || state.tick % 18 === 0) {
          if (tryAssignPatientToNextStation(state, patient)) {
            continue;
          }
        }

        const distMod = getActiveDistrictBenefitModifiers(state);
        const decay = 0.045 * comfortMult * distMod.patienceDecayMultiplier;
        patient.patience = Math.max(0, patient.patience - decay);

        if (patient.unavailableWaitTicks >= UNAVAILABLE_FALLBACK_TICKS || patient.patience <= 0) {
          const needed = patient.route[patient.routeIndex];
          const isReferral = needed === 'observation' || patient.stream === 'urgent';
          const outcome: PatientOutcome = isReferral ? 'referred' : 'left';
          releasePatientSlot(state, patient, false);
          recordOutcomeOnce(state, patient, outcome);
          addAlert(
            state,
            'warning',
            isReferral
              ? `Kes Dirujuk: ${patient.name} (#${patient.queueNumber})`
              : `Pesakit Pulang Awal: ${patient.name} (#${patient.queueNumber})`,
            isReferral
              ? `Tiada ${SERVICE_LABELS[needed]} tersedia — dirujuk ke Hospital Tuanku Fauziah.`
              : `Perkhidmatan ${SERVICE_LABELS[needed]} tidak dapat dicapai.`
          );
          routePatientToExit(
            state,
            patient,
            isReferral ? 'Rujukan hospital luar' : 'Gagal mendapat stesen — pulang'
          );
        }
      }
      continue;
    }

    if (patient.state === 'exiting') {
      if (patient.tileX === ENTRANCE_EXIT_TILE.x && patient.tileY === ENTRANCE_EXIT_TILE.y) {
        patient.state = 'finished';
        patient.path = [];
        if (!patient.outcomeRecorded) {
          recordOutcomeOnce(state, patient, 'completed');
        }
        logTransition(state, patient.id, 'exiting', 'finished', `Tamat (${patient.outcome})`);
        continue;
      }

      if (topologyChanged || patient.path.length === 0) {
        const newPath = findPath(state, { x: patient.tileX, y: patient.tileY }, ENTRANCE_EXIT_TILE);
        patient.path = newPath ?? [];
      }

      if (patient.path.length > 0) {
        const move = stepEntityMovement(state, patient, PATIENT_WALK_SPEED);
        if (move === 'blocked') {
          patient.path = [];
        } else if (move === 'arrived') {
          patient.state = 'finished';
          if (!patient.outcomeRecorded) {
            recordOutcomeOnce(state, patient, 'completed');
          }
          logTransition(state, patient.id, 'exiting', 'finished', `Tamat (${patient.outcome})`);
        }
      } else {
        // Temporarily blocked from exit (e.g. if player didn't leave alternate path and rain hit)
        patient.delayReason = 'Menunggu laluan keluar dibuka';
      }
    }
  }
}

function updateEconomy(state: SimState): void {
  // 1. Check screening contract expiry
  const contract = state.economy.contract;
  if (
    contract.status === 'active' &&
    contract.deadlineTick !== null &&
    state.tick > contract.deadlineTick &&
    contract.completedCount < contract.targetCount
  ) {
    contract.status = 'expired';
    addAlert(
      state,
      'warning',
      `${contract.label} Tamat Tempoh`,
      `Hanya ${contract.completedCount}/${contract.targetCount} peserta sempat disaring sebelum tarikh akhir. Tiada bayaran kontrak diterima.`
    );
  }

  // 2. Optional Mesin Layan Diri sales to waiting visitors (never required for basic clinic service)
  if (state.tick % 20 !== 0) return;

  const vendingMachines = state.fixtures.filter(
    (f) => f.kind === 'vending_machine' && (f.stock ?? 0) > 0 && isFixtureReachable(state, f)
  );
  if (vendingMachines.length === 0) return;

  for (const vm of vendingMachines) {
    const buyer = state.patients.find((p) => {
      if (p.state !== 'waiting' || p.boughtVending) return false;
      const qNum = parseInt(p.queueNumber, 10) || 0;
      const minWaitTicks = (2 + (qNum % 4)) * TICKS_PER_GAME_MINUTE;
      if (p.totalWaitTicks < minWaitTicks) return false;
      const dist = Math.hypot(p.tileX - vm.x, p.tileY - vm.y);
      return dist <= 10.5;
    });

    if (!buyer) continue;

    buyer.boughtVending = true;
    buyer.patience = Math.min(buyer.maxPatience, buyer.patience + VENDING_PATIENCE_BOOST);
    vm.stock = Math.max(0, (vm.stock ?? 0) - 1);
    vm.totalUses = (vm.totalUses ?? 0) + 1;
    vm.totalRevenue = (vm.totalRevenue ?? 0) + VENDING_SELL_PRICE_RM;
    state.economy.vendingSalesCount++;
    state.economy.vendingEarnedRm += VENDING_SELL_PRICE_RM;

    addLedger(
      state,
      'income',
      `Jualan Mesin Layan Diri (#${buyer.queueNumber})`,
      VENDING_SELL_PRICE_RM
    );
    recordOperatingIncome(state, VENDING_SELL_PRICE_RM);

    if (vm.stock === 0) {
      addAlert(
        state,
        'info',
        'Stok Mesin Layan Diri Habis',
        'Tambahkan stok melalui tab Program & Hasil atau Naik Taraf untuk meneruskan jualan minuman.'
      );
    }
  }
}

function updateWeatherAndEvents(state: SimState): void {
  // 09:45 Weather warning
  if (state.tick === HUJAN_WARNING_TICK && state.weather.phase === 'clear') {
    state.weather.phase = 'warning';
    state.weather.rainIntensity = 0.35;
    emitSoundCue(state, 'rain_start', 'Awan gelap & hujan mula turun');
    addPA(
      state,
      'Perhatian... hujan lebat mula melanda pekan. Sila berhati-hati di laluan berbumbung... [bunyi mikrofon berdesing]',
      'weather'
    );
  }

  // 09:50 Heavy rain floods breezeway shortcut (5,5), (5,6), (5,7)
  if (state.tick === HUJAN_FLOOD_TICK && !state.weather.floodTriggered) {
    state.weather.phase = 'heavy_rain';
    state.weather.rainIntensity = 1.0;
    state.weather.floodTriggered = true;

    for (const pos of FLOOD_BREEZEWAY_TILES) {
      const tile = getTile(state, pos.x, pos.y);
      if (tile) {
        tile.flooded = true;
        tile.mopProgress = 0;
      }
    }

    state.topologyVersion++;
    state.stationVersion++;

    addAlert(
      state,
      'urgent',
      'Hujan Lebat: Laluan Berbumbung Bertakung',
      'Petak (5,5)–(5,7) tidak boleh dilalui buat sementara. Laluan Daftar/Saringan ke Bilik Rawatan 1 & Farmasi dilencongkan melalui koridor timur. Hantar Pekerja Am untuk mengemop.',
      {
        affectedTiles: [...FLOOD_BREEZEWAY_TILES],
        actionType: 'dispatch_mop',
      }
    );
    addPA(
      state,
      'Amaran air bertakung di laluan berbumbung sebelah taman. Pesakit sila gunakan koridor dalaman di sebelah kanan.',
      'weather'
    );
  }

  // 10:45 Rain eases up (puddles remain until mopped by general worker!)
  if (state.tick === HUJAN_CLEAR_TICK && state.weather.phase === 'heavy_rain') {
    state.weather.phase = 'clearing';
    state.weather.rainIntensity = 0.2;
  }
  if (state.tick === HUJAN_CLEAR_TICK + 180 && state.weather.phase === 'clearing') {
    state.weather.phase = 'clear';
    state.weather.rainIntensity = 0;
  }

  // Hourly operating overhead at 09:00, 10:00, 11:00, 12:00
  const currentHour = Math.floor((SHIFT_START_MINUTE + Math.floor(state.tick / TICKS_PER_GAME_MINUTE)) / 60);
  if (currentHour > state.lastOverheadHour && currentHour <= 12) {
    state.lastOverheadHour = currentHour;
    addLedger(
      state,
      'overhead',
      `Kos Utiliti & Operasi Jam ${String(currentHour).padStart(2, '0')}:00`,
      -HOURLY_OVERHEAD_RM
    );
  }

  // Ambient deadpan PA announcements
  if (state.tick >= state.nextPaTick && !state.shiftEnded) {
    const line = AMBIENT_PA_LINES[state.paScriptIndex % AMBIENT_PA_LINES.length];
    state.paScriptIndex++;
    addPA(state, line, 'humour');
    const rng = createRng(state.rngState);
    const gapMins = rng.nextInt(26, 38);
    state.rngState = rng.getState();
    state.nextPaTick = state.tick + gapMins * TICKS_PER_GAME_MINUTE;
  }
}

function getShiftTimingTicks(state: SimState): {
  intakeEndTicks: number;
  winddownEndTicks: number;
} {
  const hours = state.campaign?.active ? state.campaign.hours : null;
  if (!hours) {
    return { intakeEndTicks: SHIFT_END_TICKS, winddownEndTicks: WINDDOWN_END_TICKS };
  }
  const intakeMins = Math.max(30, hours.intakeEndMinute - hours.shiftStartMinute);
  const totalMins = Math.max(intakeMins + 5, intakeMins + hours.winddownMinutes);
  return {
    intakeEndTicks: intakeMins * TICKS_PER_GAME_MINUTE,
    winddownEndTicks: totalMins * TICKS_PER_GAME_MINUTE,
  };
}

function freezeCampaignResultOnce(state: SimState): void {
  const camp = state.campaign;
  if (!camp || !camp.active) return;
  if (camp.frozenResult) return;
  camp.campaignEnded = true;
  camp.frozenResult = buildFrozenCampaignResult(state);
}

function recordDailyCloseOnce(state: SimState): void {
  const camp = state.campaign;
  if (!camp || !camp.active) return;
  if (camp.dailyRecords.some((r) => r.day === camp.currentDay)) return;

  const rep = computeShiftReport(state);
  const dayLen = getDayLengthMinutes(camp.hours);
  const dayStartAbs = (camp.currentDay - 1) * dayLen;
  const dayEndAbs = camp.currentDay * dayLen;

  const wavesResolvedToday = camp.incidents.filter(
    (i) =>
      i.resolvedAtAbsMinute !== null &&
      i.resolvedAtAbsMinute >= dayStartAbs &&
      i.resolvedAtAbsMinute <= dayEndAbs &&
      (i.status === 'resolved_early' || i.status === 'resolved_late' || i.status === 'partial')
  ).length;
  const wavesMissedToday = camp.incidents.filter(
    (i) =>
      i.resolvedAtAbsMinute !== null &&
      i.resolvedAtAbsMinute >= dayStartAbs &&
      i.resolvedAtAbsMinute <= dayEndAbs &&
      (i.status === 'missed' || i.status === 'failed')
  ).length;

  camp.dailyRecords.push({
    day: camp.currentDay,
    dayNameBm: getDayNameBm(camp.currentDay),
    completedVisits: rep.completedVisits,
    referredVisits: rep.referredVisits,
    leftCount: rep.leftCount,
    unresolvedCount: rep.unresolvedCount,
    medianWaitMinutes: rep.medianWaitMinutes,
    averageWaitMinutes: rep.averageWaitMinutes,
    endingCashRm: state.cash,
    rollingSurplusPerMin: state.bius.rollingSurplusPerMin,
    districtConditionPct: camp.districtConditionPct,
    clinicIntegrityPct: camp.clinicIntegrityPct,
    wavesResolvedToday,
    wavesMissedToday,
    settled: true,
  });

  if (camp.clinicIntegrityPct <= 0 && !camp.campaignFailed) {
    camp.campaignFailed = true;
    camp.failureReason = 'Integriti Klinik Kesihatan Bandar Kangar jatuh ke 0% akibat ancaman tidak terkawal.';
  } else if (state.cash < -1500 && !camp.campaignFailed) {
    camp.campaignFailed = true;
    camp.failureReason = `Defisit kewangan melampau (baki RM ${state.cash}) memaksa penutupan operasi sementara.`;
  }
}

function applyMissedIncidentPenaltyOnce(state: SimState, inc: import('../bius/types').CampaignIncident, absMin: number): void {
  const camp = state.campaign;
  if (!camp || inc.deadlinePenaltyApplied) return;
  inc.status = 'missed';
  inc.outcome = 'missed';
  inc.resolvedAtAbsMinute = absMin;
  inc.deadlinePenaltyApplied = true;
  inc.rewardSettled = true;

  const distDrop = inc.isFridayFinale ? 22 : 16;
  const integDrop = inc.isFridayFinale ? 24 : 18;
  const repairCost = inc.isFridayFinale ? 240 : 180;

  camp.districtConditionPct = Math.max(0, camp.districtConditionPct - distDrop);
  camp.clinicIntegrityPct = Math.max(0, camp.clinicIntegrityPct - integDrop);

  state.bius.totalBiusExpensesRm += repairCost;
  addLedger(
    state,
    'bius',
    `Kerosakan Daerah (Terlepas Gelombang ${inc.waveNumber}: ${inc.monsterNameBm})`,
    -repairCost
  );

  addAlert(
    state,
    'urgent',
    `Terlepas Gelombang ${inc.waveNumber}: ${inc.monsterNameBm}`,
    `Tarikh akhir berlalu tanpa tindak balas BIUS. Keadaan Daerah -${distDrop}%, Integriti Klinik -${integDrop}%, kos pembaikan RM ${repairCost}.`
  );
  addPA(
    state,
    `Amaran PKD: Gelombang ${inc.monsterNameBm} di ${inc.districtArea} telah melepasi tempoh tindak balas.`,
    'urgent'
  );

  if (camp.clinicIntegrityPct <= 0 && !camp.campaignFailed) {
    camp.campaignFailed = true;
    camp.failureReason = `Integriti Klinik Kesihatan Bandar Kangar jatuh ke 0% selepas gelombang ${inc.monsterNameBm} terlepas.`;
  }
}

function updateCampaignIncidents(state: SimState): void {
  const camp = state.campaign;
  if (!camp || !camp.active || camp.campaignEnded) return;

  if (state.bius.rollingSurplusPerMin > camp.peakRollingSurplusPerMin) {
    camp.peakRollingSurplusPerMin = state.bius.rollingSurplusPerMin;
  }

  const absMin = getCurrentCampaignAbsMinute(state);
  for (const inc of camp.incidents) {
    if (inc.status === 'scheduled' && absMin >= inc.alertAbsMinute) {
      inc.status = 'alerted';
      const escClock = `${getDayNameBm(inc.escalationDay)} ${formatDayClockFromMinuteOfDay(inc.escalationMinuteOfDay, camp.hours)}`;
      addAlert(
        state,
        'urgent',
        `Amaran Gelombang ${inc.waveNumber}: ${inc.monsterNameBm} (${inc.category})`,
        `${inc.baseWarningBm} Kerah skuad BIUS sebelum ${escClock} untuk tindak balas awal.`
      );
      addPA(
        state,
        `Amaran Unit BIUS: ${inc.monsterNameBm} dikesan di ${inc.districtArea}. Semak panel Unit BIUS untuk pengerahan awal.`,
        'urgent'
      );
    } else if (inc.status === 'alerted' && absMin >= inc.escalationAbsMinute) {
      inc.status = 'escalated';
      const deadClock = `${getDayNameBm(inc.deadlineDay)} ${formatDayClockFromMinuteOfDay(inc.deadlineMinuteOfDay, camp.hours)}`;
      addAlert(
        state,
        'urgent',
        `Meningkat! Gelombang ${inc.waveNumber}: ${inc.monsterNameBm}`,
        `${inc.escalationWarningBm} Tarikh akhir: ${deadClock}.`
      );
      addPA(
        state,
        `Perhatian segera: Ancaman ${inc.monsterNameBm} semakin meningkat di Bandar Kangar!`,
        'urgent'
      );
    } else if (
      (inc.status === 'alerted' || inc.status === 'escalated') &&
      absMin >= inc.deadlineAbsMinute &&
      !inc.deadlinePenaltyApplied
    ) {
      applyMissedIncidentPenaltyOnce(state, inc, absMin);
      if (camp.campaignFailed) {
        recordDailyCloseOnce(state);
        camp.dayClosed = true;
        state.shiftEnded = true;
        state.speed = 0;
        freezeCampaignResultOnce(state);
        return;
      }
    }
  }
}

export function stepSimulation(state: SimState): void {
  if (state.shiftEnded) return;
  // Freeze live clinic clock whenever the tactical BIUS board is open!
  if (state.bius?.activeOperation) return;

  const prevTopo = state.topologyVersion;
  const prevStation = state.stationVersion;

  state.tick++;
  const { intakeEndTicks, winddownEndTicks } = getShiftTimingTicks(state);

  // 1. Weather, overhead, ambient PA
  updateWeatherAndEvents(state);

  // 2. Intake closing at 12:00 (configurable in Kempen Lima Hari, disabled in sandbox mode)
  if (!state.sandboxMode && !state.intakeClosed && state.tick >= intakeEndTicks) {
    state.intakeClosed = true;
    const closeLabel = state.campaign?.active
      ? formatDayClockFromMinuteOfDay(
          state.campaign.hours.intakeEndMinute - state.campaign.hours.shiftStartMinute,
          state.campaign.hours
        )
      : '12:00';
    addPA(
      state,
      `Jam ${closeLabel} tengah hari. Pendaftaran baharu kini ditutup; pesakit di dalam klinik sedang diselesaikan.`,
      'routine'
    );
    addAlert(
      state,
      'info',
      `Pendaftaran Ditutup (${closeLabel})`,
      'Pendaftaran ditutup. Pesakit yang masih berada di klinik akan terus dilayan sepanjang tempoh penutupan.'
    );
  }

  // 3. Scheduled arrivals (or gentle sandbox spawns)
  if (!state.intakeClosed) {
    for (const arr of state.arrivals) {
      if (!arr.spawned && arr.tick <= state.tick) {
        arr.spawned = true;
        spawnPatient(state, arr.stream, {
          forcedMaladies: arr.forcedMaladies,
          contractBatchId: arr.contractBatchId,
        });
      }
    }
    if (state.sandboxMode && state.tick > intakeEndTicks && state.tick % (9 * TICKS_PER_GAME_MINUTE) === 0) {
      const rng = createRng(state.rngState);
      const stream = rng.pick<PatientStream>(['susulan', 'walkin', 'walkin', 'observation', 'urgent']);
      state.rngState = rng.getState();
      spawnPatient(state, stream);
    }
  }

  // 4. Update staff movement / breaks / mopping
  updateStaff(state);

  // 5. Update stations & active service
  updateStations(state);

  // 6. Update patients
  updatePatients(state, prevTopo, prevStation);

  // 7. Update economy (vending sales, contract deadlines), BIUS tracker & 5-day campaign waves
  updateEconomy(state);
  const newlyQualified = stepBiusOperatingTracker(state);
  if (newlyQualified) {
    emitSoundCue(state, 'bius_victory', 'Kelayakan Unit Tindak Balas BIUS dicapai!');
    addAlert(
      state,
      'info',
      'Layak Membuka Unit Tindak Balas BIUS!',
      `Klinik Kesihatan Bandar Kangar mengekalkan lebihan operasi >= RM ${state.bius.thresholdRmPerMin.toFixed(2)}/min selama ${state.bius.sustainMinutesRequired} minit. Buka panel Unit BIUS untuk pembelian kemudahan (RM ${state.bius.facilityCostRm}).`
    );
    addPA(
      state,
      'Tahniah! Prestasi kewangan Klinik Kesihatan Bandar Kangar layak menubuhkan Unit Tindak Balas BIUS.',
      'routine'
    );
  }

  if (state.campaign?.active && !state.sandboxMode) {
    updateCampaignIncidents(state);
    if (state.shiftEnded) return;
  }

  // 8. Check shift / daily close condition (12:00..12:20 wind-down)
  if (!state.sandboxMode && state.intakeClosed) {
    const anyStillInside = state.patients.some((p) => p.state !== 'finished');
    if (!anyStillInside || state.tick >= winddownEndTicks) {
      for (const p of state.patients) {
        if (!p.outcomeRecorded) {
          releasePatientSlot(state, p, false);
          recordOutcomeOnce(state, p, 'unresolved');
        }
      }

      // Settle closing Geran Prestasi PKD (wait-time bonus + any unpaid legacy pre-update visits) ONCE at shift close
      if (!state.economy.grantPaid) {
        const grant = computeProjectedPkdGrant(state);
        state.economy.grantPaid = true;
        state.economy.grantEarnedRm = grant.totalProjectedRm;
        if (grant.totalProjectedRm > 0) {
          const parts: string[] = [];
          if (grant.legacyUnpaidVisits > 0) {
            parts.push(`${grant.legacyUnpaidVisits} lawatan terdahulu`);
          }
          if (grant.waitBonusEligible) {
            parts.push(`bonus masa tunggu (${grant.completedVisits} lawatan)`);
          }
          addLedger(
            state,
            'income',
            `Geran Prestasi PKD (${parts.join(' + ')})`,
            grant.totalProjectedRm
          );
        }
      }

      const camp = state.campaign;
      if (camp && camp.active) {
        // On Friday close (Day 5), settle any remaining un-deployed alerted/escalated wave deadlines once
        if (camp.currentDay >= camp.totalDays) {
          const closeAbs = getCurrentCampaignAbsMinute(state);
          for (const inc of camp.incidents) {
            if (
              (inc.status === 'alerted' || inc.status === 'escalated' || inc.status === 'scheduled') &&
              !inc.deadlinePenaltyApplied
            ) {
              applyMissedIncidentPenaltyOnce(state, inc, closeAbs);
            }
          }
        }
        recordDailyCloseOnce(state);
        camp.dayClosed = true;
        state.shiftEnded = true;
        state.speed = 0;
        if (camp.currentDay >= camp.totalDays || camp.campaignFailed) {
          freezeCampaignResultOnce(state);
          emitSoundCue(
            state,
            camp.campaignFailed ? 'error' : 'bius_victory',
            camp.campaignFailed ? 'Kempen Dihentikan' : 'Kempen Lima Hari Tamat!'
          );
        } else {
          emitSoundCue(state, 'shift_end', `Syif ${getDayNameBm(camp.currentDay)} Tamat`);
        }
      } else {
        state.shiftEnded = true;
        state.speed = 0;
        emitSoundCue(state, 'shift_end', 'Syif Isnin Pagi Tamat');
      }
    }
  }
}

export function applyCommand(state: SimState, cmd: SimCommand): CommandResult {
  switch (cmd.type) {
    case 'SET_SPEED': {
      state.speed = cmd.speed;
      return { ok: true, message: cmd.speed === 0 ? 'Simulasi dijeda' : `Kelajuan ${cmd.speed}×` };
    }

    case 'BUILD_ROOM': {
      const check = validateRoomPlacement(state, cmd.kind, cmd.x, cmd.y, cmd.w, cmd.h);
      if (!check.valid) {
        emitSoundCue(state, 'error', check.reason ?? 'Binaan tidak sah');
        return { ok: false, message: check.reason ?? 'Binaan tidak sah' };
      }

      const def = ROOM_DEFS[cmd.kind];
      const existingCount = state.rooms.filter((r) => r.kind === cmd.kind).length;
      const roomId = `room_${++state.counters.room}`;
      const roomName = `${def.shortLabel} ${existingCount + 1}`;

      const room: Room = {
        id: roomId,
        name: roomName,
        kind: cmd.kind,
        x: cmd.x,
        y: cmd.y,
        w: cmd.w,
        h: cmd.h,
        activePatientId: null,
        activeStaffId: null,
        activeFixtureId: null,
        activeUsedCombined: false,
        serviceProgressTicks: 0,
        serviceDurationTicks: 0,
        secondaryPatientId: null,
        secondaryProgressTicks: 0,
        secondaryDurationTicks: 0,
        queue: [],
        reservations: [],
        closed: false,
        deferredEdits: [],
        totalServed: 0,
      };
      state.rooms.push(room);

      for (let ty = cmd.y; ty < cmd.y + cmd.h; ty++) {
        for (let tx = cmd.x; tx < cmd.x + cmd.w; tx++) {
          const tile = getTile(state, tx, ty);
          if (tile) {
            tile.roomId = roomId;
            tile.zone = 'room';
          }
        }
      }

      addLedger(state, 'construction', `Bina ${roomName} (${cmd.w}×${cmd.h})`, -check.cost);
      state.topologyVersion++;
      state.stationVersion++;
      emitSoundCue(state, 'build', `Bina ${roomName}`);
      return {
        ok: true,
        createdId: roomId,
        message: `${roomName} dibina (RM ${check.cost}). Tambah pintu, perabot dan staf.`,
      };
    }

    case 'PLACE_DOOR': {
      const check = validateDoorPlacement(state, cmd.x, cmd.y, cmd.dir);
      if (!check.valid) {
        emitSoundCue(state, 'error', check.reason ?? 'Pintu tidak sah');
        return { ok: false, message: check.reason ?? 'Pintu tidak sah' };
      }

      const norm = normalizeDoorPlacement(state, cmd.x, cmd.y, cmd.dir);
      const doorId = `door_${++state.counters.door}`;
      state.doors.push({
        id: doorId,
        x: norm.x,
        y: norm.y,
        dir: norm.dir,
        roomId: norm.roomId,
      });

      addLedger(state, 'construction', 'Pasang Pintu Bilik', -DOOR_COST_RM);
      state.topologyVersion++;
      state.stationVersion++;
      emitSoundCue(state, 'build', 'Pintu dipasang');
      return { ok: true, createdId: doorId, message: `Pintu dipasang (RM ${DOOR_COST_RM}).` };
    }

    case 'PLACE_FIXTURE': {
      const check = validateFixturePlacement(state, cmd.kind, cmd.x, cmd.y, cmd.rotation);
      if (!check.valid || !check.useTile) {
        emitSoundCue(state, 'error', check.reason ?? 'Peletakan tidak sah');
        return { ok: false, message: check.reason ?? 'Peletakan tidak sah' };
      }

      const def = FIXTURE_DEFS[cmd.kind];
      // Defer edits inside an active service room until it empties!
      if (check.deferredRoomId) {
        const room = state.rooms.find((r) => r.id === check.deferredRoomId);
        if (room) {
          const edit: DeferredFixtureEdit = {
            id: `def_${++state.counters.deferred}`,
            kind: cmd.kind,
            x: cmd.x,
            y: cmd.y,
            rotation: cmd.rotation,
            roomId: room.id,
            cost: def.cost,
          };
          room.deferredEdits.push(edit);
          return {
            ok: true,
            deferred: true,
            createdId: edit.id,
            message: `${def.shortLabel} dijadualkan di ${room.name} sebaik rawatan semasa tamat.`,
          };
        }
      }

      const tile = getTile(state, cmd.x, cmd.y)!;
      const fixId = `fix_${++state.counters.fixture}`;
      state.fixtures.push({
        id: fixId,
        kind: cmd.kind,
        x: cmd.x,
        y: cmd.y,
        rotation: cmd.rotation,
        roomId: tile.roomId,
        useTile: check.useTile,
        ...initFixtureStockFields(cmd.kind),
      });
      tile.fixtureId = fixId;

      addLedger(state, 'furniture', `Beli ${def.label}`, -def.cost);
      state.topologyVersion++;
      state.stationVersion++;
      emitSoundCue(state, 'build', `Pasang ${def.shortLabel}`);
      return { ok: true, createdId: fixId, message: `${def.label} dipasang (RM ${def.cost}).` };
    }

    case 'RESTOCK_FIXTURE': {
      const fix = state.fixtures.find((f) => f.id === cmd.fixtureId);
      if (!fix) return { ok: false, message: 'Peralatan tidak ditemui' };
      const upg = getUpgradeEntry(fix.kind);
      if (!upg || !upg.restockCostRm || !upg.restockBatch || !upg.maxStock) {
        return { ok: false, message: 'Peralatan ini tidak memerlukan tambah stok.' };
      }
      const curStock = fix.stock ?? 0;
      const maxStock = fix.maxStock ?? upg.maxStock;
      if (curStock >= maxStock) {
        return { ok: false, message: `Stok ${upg.shortLabel} sudah penuh (${curStock}/${maxStock}).` };
      }
      if (state.cash < upg.restockCostRm) {
        emitSoundCue(state, 'error', 'Baki tidak mencukupi');
        return { ok: false, message: `Baki tidak mencukupi (perlu RM ${upg.restockCostRm}).` };
      }
      const added = Math.min(maxStock - curStock, upg.restockBatch);
      fix.stock = curStock + added;
      fix.maxStock = maxStock;
      addLedger(state, 'stock', `Tambah Stok ${upg.shortLabel} (+${added})`, -upg.restockCostRm);
      recordOperatingExpense(state, upg.restockCostRm);
      state.stationVersion++;
      emitSoundCue(state, 'build', `Stok ${upg.shortLabel} ditambah`);
      return {
        ok: true,
        message: `Stok ${upg.shortLabel} ditambah ke ${fix.stock}/${maxStock} (RM ${upg.restockCostRm}).`,
      };
    }

    case 'ACCEPT_SCREENING_CONTRACT': {
      if (state.intakeClosed || state.shiftEnded) {
        return { ok: false, message: 'Pendaftaran syif telah ditutup.' };
      }
      // If current screening contract is already completed, cycle cleanly to the next follow-up batch!
      if (state.economy.contract.status === 'completed' || state.economy.contract.status === 'expired') {
        const nextBatch = getNextScreeningBatch(
          state.bius.screeningBatchIndex,
          Boolean(state.campaign?.active)
        );
        if (!nextBatch) {
          return { ok: false, message: 'Semua program saringan komuniti syif ini telah digunakan.' };
        }
        state.bius.screeningBatchIndex++;
        state.economy.contract = nextBatch;
      }
      const contract = state.economy.contract;
      if (contract.status !== 'available') {
        return { ok: false, message: 'Program Saringan Komuniti sedang berjalan.' };
      }
      const { intakeEndTicks, winddownEndTicks } = getShiftTimingTicks(state);
      const deadlineTick = Math.min(
        winddownEndTicks - 4 * TICKS_PER_GAME_MINUTE,
        state.tick + contract.deadlineMinutes * TICKS_PER_GAME_MINUTE
      );
      contract.status = 'active';
      contract.acceptedTick = state.tick;
      contract.deadlineTick = deadlineTick;

      // Schedule the 5 community screening arrivals across the next ~36 game minutes
      const latestSpawnTick = Math.max(
        state.tick + 2 * TICKS_PER_GAME_MINUTE,
        Math.min(intakeEndTicks - 6 * TICKS_PER_GAME_MINUTE, deadlineTick - 18 * TICKS_PER_GAME_MINUTE)
      );
      const spanTicks = Math.max(
        10 * TICKS_PER_GAME_MINUTE,
        latestSpawnTick - (state.tick + 3 * TICKS_PER_GAME_MINUTE)
      );
      const step = Math.floor(spanTicks / Math.max(1, contract.targetCount));
      for (let i = 0; i < contract.targetCount; i++) {
        const spawnTick = Math.min(
          latestSpawnTick,
          state.tick + 3 * TICKS_PER_GAME_MINUTE + i * Math.min(step, 8 * TICKS_PER_GAME_MINUTE)
        );
        state.arrivals.push({
          tick: spawnTick,
          stream: 'walkin',
          spawned: false,
          contractBatchId: contract.id,
        });
      }
      state.arrivals.sort((a, b) => a.tick - b.tick);

      emitSoundCue(state, 'build', 'Program Saringan Komuniti diterima');
      addPA(
        state,
        `Klinik Kesihatan Bandar Kangar menerima ${contract.targetCount} peserta ${contract.label}. Sila pastikan kaunter Daftar dan Bilik Saringan bersedia.`,
        'routine'
      );
      addAlert(
        state,
        'info',
        `${contract.label} Aktif (Bayaran RM ${contract.payoutRm})`,
        `${contract.targetCount} peserta akan tiba berperingkat. Lengkapkan saringan sebelum tarikh akhir untuk menerima bayaran penuh.`
      );
      return {
        ok: true,
        message: `${contract.label} diterima (${contract.targetCount} peserta, bayaran RM ${contract.payoutRm}).`,
      };
    }

    case 'CANCEL_DEFERRED_EDIT': {
      const room = state.rooms.find((r) => r.id === cmd.roomId);
      if (!room) return { ok: false, message: 'Bilik tidak ditemui' };
      const idx = room.deferredEdits.findIndex((e) => e.id === cmd.editId);
      if (idx === -1) return { ok: false, message: 'Suntingan tertangguh tidak ditemui' };
      room.deferredEdits.splice(idx, 1);
      return { ok: true, message: 'Suntingan tertangguh dibatalkan tanpa caj.' };
    }

    case 'TOGGLE_ROOM_CLOSED': {
      const room = state.rooms.find((r) => r.id === cmd.roomId);
      if (!room) return { ok: false, message: 'Bilik tidak ditemui' };
      room.closed = !room.closed;
      if (room.closed) {
        // Release queued & reserved patients cleanly (active service finishes normally)
        const waitingIds = [...room.reservations, ...room.queue];
        for (const pid of waitingIds) {
          const p = state.patients.find((pt) => pt.id === pid);
          if (p) {
            releasePatientSlot(state, p, false);
            tryAssignPatientToNextStation(state, p);
          }
        }
      }
      state.stationVersion++;
      return {
        ok: true,
        message: room.closed ? `${room.name} ditutup sementara.` : `${room.name} dibuka semula.`,
      };
    }

    case 'HIRE_RELIEF': {
      const cand = state.reliefRoster.find((c) => c.id === cmd.candidateId);
      if (!cand) return { ok: false, message: 'Calon staf gantian tidak ditemui' };
      if (cand.hired) return { ok: false, message: 'Staf ini sudah dilantik' };
      if (state.cash < cand.hireCost) {
        emitSoundCue(state, 'error', 'Baki tidak mencukupi');
        return { ok: false, message: `Baki tidak mencukupi (perlu RM ${cand.hireCost})` };
      }

      cand.hired = true;
      const staffId = `staff_${++state.counters.staff}`;

      // Optional initial room assignment if eligible and unoccupied
      let initialRoomId: string | null = null;
      if (cmd.assignRoomId) {
        const room = state.rooms.find((r) => r.id === cmd.assignRoomId);
        if (room && ROOM_DEFS[room.kind].eligibleRoles.includes(cand.role)) {
          initialRoomId = room.id;
        }
      } else if (cand.role !== 'general') {
        // Auto-assign to first eligible room that has no staff assigned yet
        const openUnstaffed = state.rooms.find((r) => {
          if (r.closed || !ROOM_DEFS[r.kind].eligibleRoles.includes(cand.role)) return false;
          return !state.staff.some((s) => s.assignedRoomId === r.id);
        });
        if (openUnstaffed) initialRoomId = openUnstaffed.id;
      }

      const newStaff: StaffMember = {
        id: staffId,
        name: cand.name,
        role: cand.role,
        isRelief: true,
        trait: cand.trait,
        speedMultiplier: cand.speedMultiplier,
        staminaRate: cand.staminaRate,
        x: ENTRANCE_SPAWN_TILE.x,
        y: ENTRANCE_SPAWN_TILE.y - 1,
        tileX: ENTRANCE_SPAWN_TILE.x,
        tileY: ENTRANCE_SPAWN_TILE.y - 1,
        facing: 'N',
        path: [],
        state: 'idle',
        assignedRoomId: initialRoomId,
        pendingAssignedRoomId: null,
        pendingBreak: false,
        onBreak: false,
        fatigue: 5,
        mopTargetTile: null,
        servedCount: 0,
        avatarVariant: cand.avatarVariant,
      };
      state.staff.push(newStaff);

      addLedger(state, 'staffing', `Lantik Staf Gantian: ${cand.name}`, -cand.hireCost);
      state.stationVersion++;
      emitSoundCue(state, 'build', `${cand.name} melapor diri`);
      return {
        ok: true,
        createdId: staffId,
        message: `${cand.name} dilantik (RM ${cand.hireCost}).`,
      };
    }

    case 'ASSIGN_STAFF': {
      const staff = state.staff.find((s) => s.id === cmd.staffId);
      if (!staff) return { ok: false, message: 'Staf tidak ditemui' };

      if (cmd.roomId !== null) {
        const room = state.rooms.find((r) => r.id === cmd.roomId);
        if (!room) return { ok: false, message: 'Bilik tidak ditemui' };
        if (!ROOM_DEFS[room.kind].eligibleRoles.includes(staff.role)) {
          emitSoundCue(state, 'error', 'Peranan tidak serasi');
          return { ok: false, message: `${staff.name} tidak berkelayakan untuk ${room.name}.` };
        }
        // Prevent two staff serving same station simultaneously: unassign any non-serving duplicate
        for (const other of state.staff) {
          if (other.id !== staff.id && other.assignedRoomId === room.id) {
            if (other.state === 'serving') {
              other.pendingAssignedRoomId = UNASSIGN_SENTINEL;
            } else {
              other.assignedRoomId = null;
              other.path = [];
            }
          }
          if (other.id !== staff.id && other.pendingAssignedRoomId === room.id) {
            other.pendingAssignedRoomId = null;
          }
        }
      }

      // If currently mid-service, queue reassignment until current visit completes!
      if (staff.state === 'serving') {
        staff.pendingAssignedRoomId = cmd.roomId ?? UNASSIGN_SENTINEL;
        return {
          ok: true,
          deferred: true,
          message: `${staff.name} akan berpindah sebaik rawatan semasa selesai.`,
        };
      }

      staff.assignedRoomId = cmd.roomId;
      staff.pendingAssignedRoomId = null;
      staff.path = [];
      staff.onBreak = false;
      staff.pendingBreak = false;
      state.stationVersion++;
      return {
        ok: true,
        message: cmd.roomId
          ? `${staff.name} ditugaskan ke ${state.rooms.find((r) => r.id === cmd.roomId)?.name}.`
          : `${staff.name} dilepaskan daripada stesen.`,
      };
    }

    case 'SEND_STAFF_BREAK': {
      const staff = state.staff.find((s) => s.id === cmd.staffId);
      if (!staff) return { ok: false, message: 'Staf tidak ditemui' };
      if (staff.onBreak) return { ok: true, message: `${staff.name} sedang berehat.` };

      if (staff.state === 'serving') {
        staff.pendingBreak = true;
        return {
          ok: true,
          deferred: true,
          message: `${staff.name} akan mula rehat selepas rawatan semasa tamat.`,
        };
      }

      staff.onBreak = true;
      staff.pendingBreak = false;
      staff.mopTargetTile = null;
      staff.path = [];
      staff.state = 'break_walking';
      state.stationVersion++;
      return { ok: true, message: `${staff.name} menuju ke Bilik Rehat.` };
    }

    case 'END_STAFF_BREAK': {
      const staff = state.staff.find((s) => s.id === cmd.staffId);
      if (!staff) return { ok: false, message: 'Staf tidak ditemui' };
      staff.onBreak = false;
      staff.pendingBreak = false;
      staff.path = [];
      staff.state = 'idle';
      state.stationVersion++;
      return { ok: true, message: `${staff.name} kembali bertugas.` };
    }

    case 'DISPATCH_MOP': {
      const generalStaff = cmd.staffId
        ? state.staff.find((s) => s.id === cmd.staffId && s.role === 'general')
        : state.staff.find((s) => s.role === 'general' && !s.onBreak) ??
          state.staff.find((s) => s.role === 'general');

      if (!generalStaff) {
        return { ok: false, message: 'Tiada Pekerja Am tersedia.' };
      }

      let target: GridPos | null = null;
      if (cmd.tile) {
        const t = getTile(state, cmd.tile.x, cmd.tile.y);
        if (t && t.flooded) target = cmd.tile;
      }
      if (!target) {
        target = findNextFloodedTile(state, { x: generalStaff.tileX, y: generalStaff.tileY });
      }
      if (!target) {
        return { ok: false, message: 'Tiada petak banjir untuk dibersihkan.' };
      }

      generalStaff.onBreak = false;
      generalStaff.pendingBreak = false;
      generalStaff.mopTargetTile = target;
      generalStaff.path = [];
      generalStaff.state = 'walking';
      return {
        ok: true,
        message: `${generalStaff.name} dihantar mengemop laluan bertakung air.`,
      };
    }

    case 'DISMISS_ALERT': {
      const al = state.alerts.find((a) => a.id === cmd.alertId);
      if (al) al.dismissed = true;
      return { ok: true, message: 'Notifikasi ditutup.' };
    }

    case 'CONTINUE_SANDBOX': {
      state.sandboxMode = true;
      state.shiftEnded = false;
      state.intakeClosed = false;
      state.speed = 1;
      addPA(
        state,
        'Mod bebas diaktifkan. Klinik Kesihatan Bandar Kangar terus beroperasi tanpa had masa.',
        'routine'
      );
      return { ok: true, message: 'Mod bebas dimulakan.' };
    }

    case 'PURCHASE_BIUS_FACILITY': {
      const bius = state.bius;
      if (!bius.qualified) {
        return {
          ok: false,
          message: `Belum layak. Kekalkan lebihan operasi >= RM ${bius.thresholdRmPerMin.toFixed(2)}/min selama ${bius.sustainMinutesRequired} minit.`,
        };
      }
      if (bius.facilityUnlocked) {
        return { ok: false, message: 'Kemudahan Unit Tindak Balas BIUS sudah dibuka.' };
      }
      if (state.cash < bius.facilityCostRm) {
        emitSoundCue(state, 'error', 'Baki tidak mencukupi untuk kemudahan BIUS');
        return {
          ok: false,
          message: `Baki tunai tidak mencukupi (perlu RM ${bius.facilityCostRm}).`,
        };
      }
      addLedger(
        state,
        'bius',
        'Pembukaan Kemudahan Unit Tindak Balas BIUS Bandar Kangar',
        -bius.facilityCostRm
      );
      bius.facilityUnlocked = true;
      bius.facilityPurchasedTick = state.tick;
      bius.facilityOpenedDay = state.campaign?.active ? state.campaign.currentDay : 1;
      bius.facilityOpenedClockText = formatDayClockFromMinuteOfDay(
        Math.floor(state.tick / TICKS_PER_GAME_MINUTE),
        state.campaign?.hours
      );
      bius.pkdResponseBudgetRm = BIUS_INITIAL_PKD_BUDGET_RM;
      emitSoundCue(state, 'bius_deploy', 'Unit Tindak Balas BIUS dibuka!');
      addPA(
        state,
        'Unit Tindak Balas BIUS Klinik Kesihatan Bandar Kangar kini beroperasi. Dana Tindak Balas PKD berasingan telah diperuntukkan.',
        'routine'
      );
      addAlert(
        state,
        'info',
        'Unit Tindak Balas BIUS Dibuka!',
        `Dana Tindak Balas PKD RM ${BIUS_INITIAL_PKD_BUDGET_RM} sedia menyokong operasi NCD & CD di Bandar Kangar. Pilih 3 staf apabila bersedia.`
      );
      return {
        ok: true,
        message: `Unit Tindak Balas BIUS dibuka (RM ${bius.facilityCostRm}). Operasi kini tersedia!`,
      };
    }

    case 'DEPLOY_BIUS_OPERATION': {
      const bius = state.bius;
      if (!bius.facilityUnlocked) {
        return { ok: false, message: 'BIUS belum dibuka.' };
      }
      if (bius.activeOperation) {
        return { ok: false, message: 'Sedang dikerah… Satu operasi BIUS sedang berjalan.' };
      }
      if (state.shiftEnded) {
        return { ok: false, message: 'Syif klinik telah tamat.' };
      }

      // Revalidate campaign incident status and exact deadline BEFORE mutating any staff or rooms
      let targetIncident: import('../bius/types').CampaignIncident | null = null;
      let campaignAbsMin = 0;
      let campaignEscalated = false;

      if (cmd.incidentId && state.campaign?.active) {
        const inc = state.campaign.incidents.find((i) => i.incidentId === cmd.incidentId);
        if (!inc) {
          return { ok: false, message: 'Insiden gelombang kempen tidak ditemui.' };
        }
        campaignAbsMin = getCurrentCampaignAbsMinute(state);
        if (
          inc.status === 'missed' ||
          inc.deadlinePenaltyApplied ||
          ((inc.status === 'alerted' || inc.status === 'escalated') &&
            campaignAbsMin >= inc.deadlineAbsMinute)
        ) {
          if (!inc.deadlinePenaltyApplied && campaignAbsMin >= inc.deadlineAbsMinute) {
            applyMissedIncidentPenaltyOnce(state, inc, campaignAbsMin);
          }
          return { ok: false, message: 'Gelombang sudah tamat' };
        }
        if (inc.status === 'in_progress') {
          return { ok: false, message: 'Sedang dikerah… Gelombang ini sedang ditangani.' };
        }
        if (inc.status !== 'alerted' && inc.status !== 'escalated') {
          return {
            ok: false,
            message:
              inc.status === 'scheduled'
                ? 'Gelombang ini belum aktif.'
                : 'Gelombang sudah tamat',
          };
        }
        targetIncident = inc;
        campaignEscalated =
          inc.status === 'escalated' || campaignAbsMin >= inc.escalationAbsMinute;
      }

      const deployableNow = getDeployableClinicStaff(state);
      if (deployableNow.length < 3) {
        return { ok: false, message: 'Perlu 3 staf tersedia.' };
      }

      const uniqueIds = Array.from(new Set(cmd.staffIds));
      if (uniqueIds.length !== 3) {
        return { ok: false, message: 'Pilih tepat 3 orang staf klinik untuk skuad BIUS.' };
      }
      const deployedStaff: StaffMember[] = [];
      for (const sid of uniqueIds) {
        const st = deployableNow.find((s) => s.id === sid);
        if (!st) {
          return { ok: false, message: 'Staf dipilih tidak ditemui atau sedang dikerah.' };
        }
        deployedStaff.push(st);
      }

      // All validations passed — now safely mutate clinic stations, staff, and active operation
      const coverageLostRooms = previewDeploymentCoverageGaps(state, uniqueIds);
      for (const st of deployedStaff) {
        for (const room of state.rooms) {
          if (room.activeStaffId === st.id && room.activePatientId) {
            const p = state.patients.find((pt) => pt.id === room.activePatientId);
            room.activePatientId = null;
            room.activeStaffId = null;
            room.activeFixtureId = null;
            room.activeUsedCombined = false;
            room.serviceProgressTicks = 0;
            room.serviceDurationTicks = 0;
            if (p && p.state !== 'finished' && p.state !== 'exiting') {
              p.state = 'waiting';
              p.slotType = 'queue';
              p.targetRoomId = room.id;
              if (!room.queue.includes(p.id)) room.queue.unshift(p.id);
              const waitTile = getRoomWaitingTile(state, room);
              if (waitTile) {
                p.x = waitTile.x;
                p.y = waitTile.y;
                p.tileX = waitTile.x;
                p.tileY = waitTile.y;
              }
            }
          }
        }
        st.state = 'deployed';
        st.onBreak = false;
        st.path = [];
      }
      state.stationVersion++;

      bius.operationCounter++;
      if (targetIncident) {
        targetIncident.status = 'in_progress';
        targetIncident.deployedAtAbsMinute = campaignAbsMin;
        targetIncident.deployedEscalated = campaignEscalated;

        // Assign BIUS music set strictly by order of actual deployments (1,3,5 -> main; 2,4 -> alt)
        // and retain the same set if this incident is ever retried.
        if (!targetIncident.musicSet) {
          bius.deploymentCount = (bius.deploymentCount ?? 0) + 1;
          targetIncident.musicSet = getBiusMusicSetForDeploymentOrder(bius.deploymentCount);
        }
        const deploymentOrder = Math.max(1, bius.deploymentCount ?? bius.operationCounter);

        const instanceId = `bius_op_${bius.operationCounter}_${targetIncident.incidentId}`;
        const createdOp = createCampaignTacticalOperation(
          instanceId,
          targetIncident,
          deployedStaff,
          coverageLostRooms,
          campaignEscalated
        );
        createdOp.musicSet = targetIncident.musicSet;
        createdOp.deploymentOrder = deploymentOrder;
        bius.activeOperation = createdOp;
        emitSoundCue(
          state,
          'bius_deploy',
          `Skuad BIUS dikerah menangani ${targetIncident.monsterNameBm}!`
        );
        return {
          ok: true,
          message: `Skuad BIUS dikerah ke ${targetIncident.operationTitle} (${campaignEscalated ? 'Meningkat' : 'Tindak Balas Awal'}). Masa klinik dibekukan.`,
          createdId: instanceId,
        };
      }

      bius.deploymentCount = (bius.deploymentCount ?? 0) + 1;
      const deploymentOrder = bius.deploymentCount;
      const assignedMusicSet = getBiusMusicSetForDeploymentOrder(deploymentOrder);

      const instanceId = `bius_op_${bius.operationCounter}_${cmd.operationId}`;
      const createdOp = createTacticalOperation(
        instanceId,
        cmd.operationId,
        deployedStaff,
        coverageLostRooms
      );
      createdOp.musicSet = assignedMusicSet;
      createdOp.deploymentOrder = deploymentOrder;
      bius.activeOperation = createdOp;
      emitSoundCue(state, 'bius_deploy', 'Skuad BIUS dikerah ke Bandar Kangar!');
      return {
        ok: true,
        message: `Skuad BIUS dikerah ke ${bius.activeOperation.title}. Masa klinik dibekukan semasa operasi.`,
        createdId: instanceId,
      };
    }

    case 'BIUS_TACTICAL_MOVE': {
      const op = state.bius.activeOperation;
      if (!op) return { ok: false, message: 'Tiada operasi BIUS aktif.' };
      const res = moveTacticalUnit(op, cmd.unitId, cmd.x, cmd.y);
      if (res.ok) emitSoundCue(state, 'bius_action', res.message);
      return res;
    }

    case 'BIUS_TACTICAL_UNDO_MOVE': {
      const op = state.bius.activeOperation;
      if (!op) return { ok: false, message: 'Tiada operasi BIUS aktif.' };
      return undoTacticalUnitMove(op, cmd.unitId);
    }

    case 'BIUS_TACTICAL_ACTION': {
      const op = state.bius.activeOperation;
      if (!op) return { ok: false, message: 'Tiada operasi BIUS aktif.' };
      const res = performTacticalAction(op, cmd.unitId, cmd.targetX, cmd.targetY);
      if (res.ok) {
        emitSoundCue(state, op.status === 'victory' ? 'bius_victory' : 'bius_action', res.message);
      }
      return res;
    }

    case 'BIUS_END_ROUND': {
      const op = state.bius.activeOperation;
      if (!op) return { ok: false, message: 'Tiada operasi BIUS aktif.' };
      const res = endTacticalRound(op);
      if (res.ok) {
        const hadHits = res.steps.some(
          (st) =>
            st.buildingHits.some((b) => !b.blocked) ||
            st.unitHits.some((u) => !u.blocked) ||
            st.civilianHits.some((c) => !c.blocked)
        );
        emitSoundCue(
          state,
          op.status === 'victory' ? 'bius_victory' : hadHits ? 'bius_hit' : 'bius_action',
          res.message
        );
      }
      return { ok: res.ok, message: res.message };
    }

    case 'APPLY_BIUS_RESULT': {
      const bius = state.bius;
      const op = bius.activeOperation;
      if (!op || op.status === 'active' || !op.resultSummary) {
        return { ok: false, message: 'Operasi BIUS belum selesai.' };
      }
      // Strict single-application guard across saves/reloads
      if (op.resultApplied || bius.appliedOperationIds.includes(op.instanceId)) {
        bius.activeOperation = null;
        return { ok: true, message: 'Keputusan operasi telah direkodkan sebelum ini.' };
      }

      const result = op.resultSummary;
      op.resultApplied = true;
      bius.appliedOperationIds.push(op.instanceId);
      bius.activeOperation = null; // Unfreeze clinic simulation cleanly

      const waitingBefore = getWaitingCount(state);
      const completedBefore = getCompletedCount(state);
      const leftBefore = state.patients.filter((p) => p.outcome === 'left').length;

      // Put deployed staff into 'deployed' state and release any active room service slot cleanly
      const deployedSet = new Set(op.deployedStaffIds);
      const savedStaffStates = new Map<string, { onBreak: boolean }>();
      for (const st of state.staff) {
        if (!deployedSet.has(st.id)) continue;
        savedStaffStates.set(st.id, { onBreak: st.onBreak });
        // If staff was mid-service, return their patient safely to the front of the room's queue
        for (const room of state.rooms) {
          if (room.activeStaffId === st.id && room.activePatientId) {
            const p = state.patients.find((pt) => pt.id === room.activePatientId);
            room.activePatientId = null;
            room.activeStaffId = null;
            room.activeFixtureId = null;
            room.activeUsedCombined = false;
            room.serviceProgressTicks = 0;
            room.serviceDurationTicks = 0;
            if (p && p.state !== 'finished' && p.state !== 'exiting') {
              p.state = 'waiting';
              p.slotType = 'queue';
              p.targetRoomId = room.id;
              if (!room.queue.includes(p.id)) room.queue.unshift(p.id);
              const waitTile = getRoomWaitingTile(state, room);
              if (waitTile) {
                p.x = waitTile.x;
                p.y = waitTile.y;
                p.tileX = waitTile.x;
                p.tileY = waitTile.y;
              }
            }
          }
        }
        st.state = 'deployed';
        st.onBreak = false;
        st.path = [];
      }
      state.stationVersion++;

      // Advance the clinic through the exact declared campaign-time absence interval!
      const absenceTicks = op.campaignTimeMinutes * TICKS_PER_GAME_MINUTE;
      for (let i = 0; i < absenceTicks; i++) {
        if (state.shiftEnded) break;
        stepSimulation(state);
      }

      // Return deployed staff to clinic with operation fatigue
      for (const st of state.staff) {
        if (!deployedSet.has(st.id)) continue;
        st.state = 'idle';
        st.onBreak = savedStaffStates.get(st.id)?.onBreak ?? false;
        st.fatigue = Math.min(100, st.fatigue + result.fatigueAddedPerStaff);
        st.path = [];
      }
      state.stationVersion++;

      // Apply confirmed PKD BIUS payouts, reimbursements & bounded repair expenses (outside operating surplus!)
      if (result.pkdPayoutRm > 0) {
        bius.totalBiusPayoutsRm += result.pkdPayoutRm;
        bius.pkdResponseBudgetRm += result.pkdPayoutRm;
        addLedger(
          state,
          'bius',
          `Bayaran Tindak Balas PKD: ${op.title}`,
          result.pkdPayoutRm
        );
      }
      if (result.reimbursementRm > 0) {
        bius.totalBiusReimbursementsRm += result.reimbursementRm;
        addLedger(
          state,
          'bius',
          `Bayaran Balik Bekalan BIUS: ${op.title}`,
          result.reimbursementRm
        );
      }
      if (result.repairExpenseRm > 0) {
        bius.totalBiusExpensesRm += result.repairExpenseRm;
        bius.pkdResponseBudgetRm = Math.max(0, bius.pkdResponseBudgetRm - result.repairExpenseRm);
        addLedger(
          state,
          'bius',
          `Kos Pembaikan & Bekalan Operasi: ${op.title}`,
          -result.repairExpenseRm
        );
      }

      if (result.outcome === 'victory' && !bius.completedOperationIds.includes(op.operationId)) {
        bius.completedOperationIds.push(op.operationId);
      }
      if (result.districtBenefitId) {
        const existing = bius.districtBenefits.find((b) => b.id === result.districtBenefitId);
        if (!existing) {
          bius.districtBenefits.push(createDistrictBenefit(result.districtBenefitId));
        } else {
          existing.active = true;
        }
      }

      const waitingAfter = getWaitingCount(state);
      const completedAfter = getCompletedCount(state);
      const leftAfter = state.patients.filter((p) => p.outcome === 'left').length;

      // Settle campaign wave incident strictly ONCE
      if (op.incidentId && state.campaign?.active) {
        const camp = state.campaign;
        const inc = camp.incidents.find((i) => i.incidentId === op.incidentId);
        if (inc && !inc.rewardSettled) {
          inc.rewardSettled = true;
          inc.resolvedAtAbsMinute = getCurrentCampaignAbsMinute(state);
          inc.outcome = result.outcome;
          if (result.outcome === 'victory') {
            inc.status = op.escalated ? 'resolved_late' : 'resolved_early';
            camp.districtConditionPct = Math.min(100, camp.districtConditionPct + (op.escalated ? 3 : 6));
            camp.clinicIntegrityPct = Math.min(100, camp.clinicIntegrityPct + (op.escalated ? 2 : 4));
          } else if (result.outcome === 'partial') {
            inc.status = 'partial';
            camp.districtConditionPct = Math.max(0, camp.districtConditionPct - 6);
            camp.clinicIntegrityPct = Math.max(0, camp.clinicIntegrityPct - 6);
          } else {
            inc.status = 'failed';
            camp.districtConditionPct = Math.max(0, camp.districtConditionPct - 14);
            camp.clinicIntegrityPct = Math.max(0, camp.clinicIntegrityPct - 16);
          }
          if (camp.clinicIntegrityPct <= 0 && !camp.campaignFailed) {
            camp.campaignFailed = true;
            camp.failureReason = `Integriti Klinik Kesihatan Bandar Kangar merosot ke 0% selepas operasi ${inc.monsterNameBm}.`;
            recordDailyCloseOnce(state);
            camp.dayClosed = true;
            state.shiftEnded = true;
            state.speed = 0;
            freezeCampaignResultOnce(state);
          } else if (state.shiftEnded && camp.currentDay >= camp.totalDays && !camp.frozenResult) {
            freezeCampaignResultOnce(state);
          }
        }
      }

      bius.lastReturnDebrief = {
        instanceId: op.instanceId,
        operationId: op.operationId,
        incidentId: op.incidentId,
        operationTitle: op.title,
        outcome: result.outcome,
        elapsedMinutes: op.campaignTimeMinutes,
        waitingBefore,
        waitingAfter,
        completedDuringAbsence: Math.max(0, completedAfter - completedBefore),
        leftDuringAbsence: Math.max(0, leftAfter - leftBefore),
        coverageLostRooms: op.coverageLostRooms,
        pkdPayoutRm: result.pkdPayoutRm,
        reimbursementRm: result.reimbursementRm,
        repairExpenseRm: result.repairExpenseRm,
        fatigueAdded: result.fatigueAddedPerStaff,
        districtBenefitLabel: result.districtBenefitLabel,
        dismissed: false,
      };

      addPA(
        state,
        `Skuad BIUS telah kembali ke Klinik Kesihatan Bandar Kangar selepas ${op.title} (${op.campaignTimeMinutes} minit).`,
        'routine'
      );

      return {
        ok: true,
        message: `Skuad kembali ke klinik selepas ${op.campaignTimeMinutes} minit (bersih BIUS ${result.netBiusRm >= 0 ? '+' : '-'}RM ${Math.abs(result.netBiusRm)}).`,
      };
    }

    case 'DISMISS_BIUS_DEBRIEF': {
      if (state.bius.lastReturnDebrief) {
        state.bius.lastReturnDebrief.dismissed = true;
      }
      return { ok: true, message: '' };
    }

    case 'START_NEXT_DAY': {
      const camp = state.campaign;
      if (!camp || !camp.active) {
        return { ok: false, message: 'Mod Kempen Lima Hari tidak aktif.' };
      }
      if (!camp.dayClosed) {
        return { ok: false, message: 'Syif hari ini belum tamat.' };
      }
      if (camp.campaignFailed || camp.currentDay >= camp.totalDays) {
        return { ok: false, message: 'Kempen Lima Hari sudah berakhir.' };
      }
      if (state.bius.activeOperation) {
        return { ok: false, message: 'Selesaikan operasi BIUS aktif terlebih dahulu.' };
      }

      const nextDay = camp.currentDay + 1;
      const dayLen = getDayLengthMinutes(camp.hours);

      // Strict once-only overnight recovery guard (survives save/reload cleanly!)
      if (!camp.overnightAppliedDays.includes(nextDay)) {
        camp.overnightAppliedDays.push(nextDay);
        for (const st of state.staff) {
          st.fatigue = Math.max(0, Math.round((st.fatigue - 45) * 10) / 10);
          st.onBreak = false;
          st.pendingBreak = false;
          st.mopTargetTile = null;
          st.path = [];
          if (st.state === 'deployed' || st.state === 'serving' || st.state === 'resting' || st.state === 'break_walking' || st.state === 'mopping') {
            st.state = 'idle';
          }
          if (st.assignedRoomId) {
            const room = state.rooms.find((r) => r.id === st.assignedRoomId);
            if (room) {
              const stand = getRoomStaffStandTile(state, room);
              st.x = stand.x;
              st.y = stand.y;
              st.tileX = stand.x;
              st.tileY = stand.y;
            }
          }
        }
      }

      // Clear previous day's puddles & reset weather cleanly
      for (const tile of state.tiles) {
        tile.flooded = false;
        tile.mopProgress = 0;
      }
      state.weather = {
        phase: 'clear',
        floodTriggered: false,
        floodCleared: false,
        rainIntensity: 0,
      };

      // Clear daily patient queue/slots cleanly while preserving rooms, fixtures, stock, upgrades, cash & roster!
      state.patients = [];
      for (const room of state.rooms) {
        room.activePatientId = null;
        room.activeStaffId = null;
        room.activeFixtureId = null;
        room.activeUsedCombined = false;
        room.serviceProgressTicks = 0;
        room.serviceDurationTicks = 0;
        room.secondaryPatientId = null;
        room.secondaryProgressTicks = 0;
        room.secondaryDurationTicks = 0;
        room.queue = [];
        room.reservations = [];
      }
      resetDialogueForNextDay(state);

      // Refresh screening contract if previous day's was completed or expired
      if (state.economy.contract.status !== 'available') {
        const nextBatch = getNextScreeningBatch(state.bius.screeningBatchIndex, true);
        if (nextBatch) {
          state.bius.screeningBatchIndex++;
          state.economy.contract = nextBatch;
        }
      }

      // Advance campaign day & reset daily clock
      camp.cumulativeMinutesBeforeToday += dayLen;
      camp.currentDay = nextDay;
      camp.dayClosed = false;

      state.tick = 0;
      state.intakeClosed = false;
      state.shiftEnded = false;
      state.speed = 1;
      state.lastOverheadHour = Math.floor(camp.hours.shiftStartMinute / 60);
      state.economy.grantPaid = false;
      state.economy.grantEarnedRm = 0;
      state.economy.visitOperationPaidCount = 0;
      state.economy.visitOperationEarnedRm = 0;
      state.nextPaTick = 22 * TICKS_PER_GAME_MINUTE;
      state.topologyVersion++;
      state.stationVersion++;

      // Deterministic fresh daily arrival schedule for the new day (seeded per day without disturbing wave schedule!)
      const dayArrivalSeed = (state.seed ^ Math.imul(nextDay, 2654435761)) >>> 0;
      state.arrivals = generateArrivalSchedule(dayArrivalSeed);

      const dayName = getDayNameBm(nextDay);
      addPA(
        state,
        `Selamat pagi ${dayName}! Klinik Kesihatan Bandar Kangar memulakan syif Hari ${nextDay}/${camp.totalDays} pada jam 08:00.`,
        'routine'
      );
      addAlert(
        state,
        'info',
        `Hari ${nextDay}/5 Bermula: Syif ${dayName}`,
        'Staf telah pulih daripada rehat semalaman (-45% kelesuan). Susun atur, stok dan baki tunai dibawa ke hari ini.'
      );
      emitSoundCue(state, 'build', `Mula Hari ${nextDay}: ${dayName}`);
      return { ok: true, message: `Syif Hari ${nextDay} (${dayName}) bermula.` };
    }

    case 'SET_CERTIFICATE_NAME': {
      if (!state.campaign) return { ok: false, message: 'Tiada rekod kempen aktif.' };
      // Only updates the display name on the certificate; NEVER mutates frozenResult!
      state.campaign.certificatePlayerName = cmd.name.slice(0, 64);
      return { ok: true, message: 'Nama pada sijil dikemas kini.' };
    }
  }
}

export interface ProjectedPkdGrant {
  completedVisits: number;
  paidOperatingVisits: number;
  legacyUnpaidVisits: number;
  operatingVisitEarnedRm: number;
  medianWaitMinutes: number;
  perVisitRm: number;
  waitBonusRm: number;
  waitBonusEligible: boolean;
  totalProjectedRm: number;
  paid: boolean;
}

export function computeProjectedPkdGrant(state: SimState): ProjectedPkdGrant {
  let completedVisits = 0;
  let paidOperatingVisits = 0;
  let legacyUnpaidVisits = 0;
  const waitMinutesList: number[] = [];
  for (const p of state.patients) {
    const waitMin = p.totalWaitTicks / TICKS_PER_GAME_MINUTE;
    if (p.outcome === 'completed') {
      completedVisits++;
      if (p.visitFeePaid) {
        paidOperatingVisits++;
      } else {
        legacyUnpaidVisits++;
      }
      waitMinutesList.push(waitMin);
    } else if (p.outcome === 'referred' || p.outcome === 'left') {
      waitMinutesList.push(waitMin);
    } else if (p.totalWaitTicks > 0) {
      waitMinutesList.push(waitMin);
    }
  }
  waitMinutesList.sort((a, b) => a - b);
  let medianWaitMinutes = 0;
  if (waitMinutesList.length > 0) {
    const mid = Math.floor(waitMinutesList.length / 2);
    medianWaitMinutes =
      waitMinutesList.length % 2 === 0
        ? (waitMinutesList[mid - 1] + waitMinutesList[mid]) / 2
        : waitMinutesList[mid];
  }

  // Only unpaid legacy visits (from pre-update mid-shift saves) receive the old per-visit closing grant;
  // current visits are already paid immediately via Bayaran Operasi PKD upon completion.
  const perVisitRm = legacyUnpaidVisits * state.economy.grantPerVisitRm;
  const waitMinVisits = state.economy.grantWaitMinVisits ?? 10;
  const waitBonusEligible =
    completedVisits >= waitMinVisits &&
    waitMinutesList.length > 0 &&
    medianWaitMinutes < TARGET_MEDIAN_WAIT_MINUTES;
  const waitBonusRm = waitBonusEligible ? state.economy.grantWaitBonusRm : 0;

  return {
    completedVisits,
    paidOperatingVisits,
    legacyUnpaidVisits,
    operatingVisitEarnedRm: state.economy.visitOperationEarnedRm ?? 0,
    medianWaitMinutes: Math.round(medianWaitMinutes * 10) / 10,
    perVisitRm,
    waitBonusRm,
    waitBonusEligible,
    totalProjectedRm: perVisitRm + waitBonusRm,
    paid: state.economy.grantPaid,
  };
}

export interface RoomBottleneckInfo {
  category: 'staff' | 'queue' | 'equipment' | 'ok';
  label: string;
  detail: string;
}

export function getRoomBottleneckInfo(state: SimState, room: Room): RoomBottleneckInfo {
  const rd = evaluateRoomReadiness(state, room);
  if (room.closed) {
    return { category: 'equipment', label: 'Peralatan / Bilik', detail: 'Bilik ditutup sementara' };
  }
  if (!rd.hasDoor || !rd.furnished) {
    return {
      category: 'equipment',
      label: 'Peralatan',
      detail: rd.reason ?? 'Perabot atau pintu belum lengkap',
    };
  }
  if (room.kind === 'staff_rest') {
    const resting = state.staff.filter((s) => s.onBreak).length;
    const hasRecliner = getRoomFixtures(state, room.id).some((f) => f.kind === 'recliner_chair');
    return {
      category: 'ok',
      label: 'Lancar',
      detail:
        resting > 0
          ? `${resting} staf berehat${hasRecliner ? ' (+25% pulih Kerusi Rehat)' : ''}`
          : hasRecliner
            ? 'Sedia (+25% pulih dengan Kerusi Rehat)'
            : 'Sedia digunakan',
    };
  }
  if (!rd.staffed) {
    return {
      category: 'staff',
      label: 'Staf',
      detail: rd.reason ?? 'Tiada staf bertugas di bilik ini',
    };
  }

  const assigned = state.staff.find((s) => s.assignedRoomId === room.id);
  if (assigned && assigned.fatigue >= 75) {
    return {
      category: 'staff',
      label: 'Staf',
      detail: `${assigned.name} letih (${Math.round(assigned.fatigue)}%) — tempo lebih perlahan`,
    };
  }

  // Check if any installed upgrade/equipment is out of stock or unreachable
  const roomFixtures = getRoomFixtures(state, room.id);
  for (const f of roomFixtures) {
    const upg = getUpgradeEntry(f.kind);
    if (!upg) continue;
    if (!isFixtureReachable(state, f)) {
      return {
        category: 'equipment',
        label: 'Peralatan',
        detail: `${upg.shortLabel} tidak boleh dicapai — semak susunan bilik`,
      };
    }
    if (upg.maxStock && (f.stock ?? 0) <= 0) {
      return {
        category: 'equipment',
        label: 'Peralatan',
        detail: `${upg.shortLabel} kehabisan stok — jatuh ke laluan biasa`,
      };
    }
  }

  const totalWaiting = room.queue.length + room.reservations.length;
  if (totalWaiting >= 4) {
    return {
      category: 'queue',
      label: 'Kapasiti Giliran',
      detail: `Kesesakan tinggi (${room.queue.length} beratur, ${room.reservations.length} dalam perjalanan)`,
    };
  }
  if (totalWaiting >= 2) {
    return {
      category: 'queue',
      label: 'Kapasiti Giliran',
      detail: `Giliran sedang membina (${room.queue.length} menunggu)`,
    };
  }
  if (room.activePatientId || room.secondaryPatientId) {
    const activeCount = (room.activePatientId ? 1 : 0) + (room.secondaryPatientId ? 1 : 0);
    return {
      category: 'ok',
      label: 'Lancar',
      detail:
        activeCount > 1
          ? `Memantau ${activeCount} pesakit serentak — aliran lancar`
          : 'Sedang merawat pesakit — aliran lancar',
    };
  }
  return { category: 'ok', label: 'Lancar', detail: 'Sedia menerima pesakit' };
}

export function getRoomBottleneckSummary(state: SimState, room: Room): string {
  return getRoomBottleneckInfo(state, room).detail;
}

export function getStaffAvailabilityText(state: SimState, staff: StaffMember): string {
  if (staff.state === 'deployed') {
    return 'Dikerah — Unit BIUS';
  }
  if (staff.state === 'serving' && staff.assignedRoomId) {
    const room = state.rooms.find((r) => r.id === staff.assignedRoomId);
    if (room && room.serviceDurationTicks > 0) {
      const remTicks = Math.max(0, room.serviceDurationTicks - room.serviceProgressTicks);
      const remMin = Math.max(1, Math.ceil(remTicks / TICKS_PER_GAME_MINUTE));
      return `Bebas dalam ~${remMin} min`;
    }
  }
  if (staff.onBreak) {
    const restRoom = findRestRoom(state);
    const hasRecliner =
      restRoom !== null &&
      findReachableRoomFixture(state, restRoom, (f) => f.kind === 'recliner_chair') !== null;
    const ratePerMin = hasRecliner ? 7.2 : 5.76;
    const remMin = Math.max(1, Math.ceil(Math.max(0, staff.fatigue - 12) / ratePerMin));
    return `Berehat (~${remMin} min lagi)`;
  }
  if (staff.state === 'mopping' && staff.mopTargetTile) {
    const t = getTile(state, staff.mopTargetTile.x, staff.mopTargetTile.y);
    const pct = t ? Math.round(t.mopProgress) : 0;
    return `Mengemop (${pct}%)`;
  }
  if (staff.state === 'walking') {
    return 'Dalam perjalanan ke stesen';
  }
  return 'Sedia sekarang';
}

export function computeShiftReport(state: SimState): ShiftReport {
  let completedVisits = 0;
  let referredVisits = 0;
  let leftCount = 0;
  let unresolvedCount = 0;
  const waitMinutesList: number[] = [];

  for (const p of state.patients) {
    const waitMin = p.totalWaitTicks / TICKS_PER_GAME_MINUTE;
    if (p.outcome === 'completed') {
      completedVisits++;
      waitMinutesList.push(waitMin);
    } else if (p.outcome === 'referred') {
      referredVisits++;
      waitMinutesList.push(waitMin);
    } else if (p.outcome === 'left') {
      leftCount++;
      waitMinutesList.push(waitMin);
    } else {
      unresolvedCount++;
      if (p.totalWaitTicks > 0) waitMinutesList.push(waitMin);
    }
  }

  waitMinutesList.sort((a, b) => a - b);
  let medianWaitMinutes = 0;
  if (waitMinutesList.length > 0) {
    const mid = Math.floor(waitMinutesList.length / 2);
    medianWaitMinutes =
      waitMinutesList.length % 2 === 0
        ? (waitMinutesList[mid - 1] + waitMinutesList[mid]) / 2
        : waitMinutesList[mid];
  }
  const averageWaitMinutes =
    waitMinutesList.length > 0
      ? waitMinutesList.reduce((acc, v) => acc + v, 0) / waitMinutesList.length
      : 0;

  const spendingByCategory: Record<LedgerCategory, number> = {
    construction: 0,
    furniture: 0,
    staffing: 0,
    supplies: 0,
    overhead: 0,
    stock: 0,
    income: 0,
    bius: 0,
  };
  let totalSpent = 0;
  let totalIncome = 0;
  for (const entry of state.ledger) {
    if (entry.amount < 0) {
      const abs = -entry.amount;
      spendingByCategory[entry.category] += abs;
      totalSpent += abs;
    } else if (entry.category === 'income' || entry.category === 'bius') {
      spendingByCategory[entry.category] += entry.amount;
      totalIncome += entry.amount;
    }
  }

  const avgFatigue =
    state.staff.length > 0
      ? state.staff.reduce((acc, s) => acc + s.fatigue, 0) / state.staff.length
      : 0;

  const visitsMet = completedVisits >= TARGET_COMPLETED_VISITS;
  const medianWaitMet = waitMinutesList.length > 0 && medianWaitMinutes < TARGET_MEDIAN_WAIT_MINUTES;
  const budgetMet = state.cash >= 0;

  return {
    completedVisits,
    referredVisits,
    leftCount,
    unresolvedCount,
    totalArrived: state.patients.length,
    medianWaitMinutes: Math.round(medianWaitMinutes * 10) / 10,
    averageWaitMinutes: Math.round(averageWaitMinutes * 10) / 10,
    remainingCash: state.cash,
    totalSpent,
    totalIncome,
    visitOperationEarnedRm: state.economy.visitOperationEarnedRm ?? 0,
    grantEarnedRm: state.economy.grantEarnedRm,
    contractEarnedRm: state.economy.contractEarnedRm,
    vendingEarnedRm: state.economy.vendingEarnedRm,
    spendingByCategory,
    averageStaffFatigue: Math.round(avgFatigue),
    staffSummary: state.staff.map((s) => ({
      id: s.id,
      name: s.name,
      role: s.role,
      fatigue: Math.round(s.fatigue),
      servedCount: s.servedCount,
      isRelief: s.isRelief,
    })),
    targets: {
      visitsTarget: TARGET_COMPLETED_VISITS,
      visitsMet,
      medianWaitTarget: TARGET_MEDIAN_WAIT_MINUTES,
      medianWaitMet,
      budgetMet,
      allMet: visitsMet && medianWaitMet && budgetMet,
    },
  };
}

// Strict invariant checker for automated tests & debugging
export function checkSimulationInvariants(state: SimState): string[] {
  const errors: string[] = [];

  // 1. Every patient can hold at most ONE reservation, queue entry, or active slot across all rooms
  const slotCounts = new Map<string, number>();
  for (const room of state.rooms) {
    if (room.activePatientId) {
      slotCounts.set(room.activePatientId, (slotCounts.get(room.activePatientId) ?? 0) + 1);
    }
    if (room.secondaryPatientId) {
      slotCounts.set(room.secondaryPatientId, (slotCounts.get(room.secondaryPatientId) ?? 0) + 1);
    }
    for (const pid of room.queue) {
      slotCounts.set(pid, (slotCounts.get(pid) ?? 0) + 1);
    }
    for (const pid of room.reservations) {
      slotCounts.set(pid, (slotCounts.get(pid) ?? 0) + 1);
    }
  }
  for (const [pid, count] of slotCounts.entries()) {
    if (count > 1) {
      errors.push(`Patient ${pid} holds ${count} station slots simultaneously!`);
    }
    const p = state.patients.find((pt) => pt.id === pid);
    if (!p || p.state === 'finished' || p.state === 'exiting') {
      errors.push(`Finished/exiting patient ${pid} leaked a station slot!`);
    }
  }

  // 2. One staff member can serve at most one station at a time
  const activeStaffCounts = new Map<string, number>();
  for (const room of state.rooms) {
    if (room.activeStaffId) {
      activeStaffCounts.set(room.activeStaffId, (activeStaffCounts.get(room.activeStaffId) ?? 0) + 1);
    }
  }
  for (const [sid, count] of activeStaffCounts.entries()) {
    if (count > 1) {
      errors.push(`Staff ${sid} is serving ${count} stations simultaneously!`);
    }
  }

  // 3. Ledger sum matches state.cash exactly
  const ledgerSum = state.ledger.reduce((acc, e) => acc + e.amount, 0);
  if (ledgerSum !== state.cash) {
    errors.push(`Ledger sum (${ledgerSum}) !== state.cash (${state.cash})`);
  }

  return errors;
}

export function getWaitingCount(state: SimState): number {
  let count = 0;
  for (const p of state.patients) {
    if (p.state === 'waiting') count++;
  }
  return count;
}

export function getCompletedCount(state: SimState): number {
  let count = 0;
  for (const p of state.patients) {
    if (p.outcome === 'completed') count++;
  }
  return count;
}

export function getActivePatientsInside(state: SimState): number {
  let count = 0;
  for (const p of state.patients) {
    if (p.state !== 'finished') count++;
  }
  return count;
}
