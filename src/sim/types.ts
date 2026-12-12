import type { BiusCampaignState, BiusOperationId, CampaignState } from '../bius/types';
import type { ClinicDialoguePersistentState } from '../dialogue/types';

export type Direction = 'N' | 'E' | 'S' | 'W';
export type Rotation = 0 | 90 | 180 | 270;

export interface GridPos {
  x: number;
  y: number;
}

export type TileZone =
  | 'exterior'
  | 'porch'
  | 'hall'
  | 'corridor'
  | 'breezeway'
  | 'courtyard'
  | 'vacant_wing'
  | 'room';

export interface Tile {
  x: number;
  y: number;
  zone: TileZone;
  roomId: string | null;
  fixtureId: string | null;
  flooded: boolean;
  mopProgress: number; // 0..100 when general worker clears rainwater
}

export interface Door {
  id: string;
  x: number;
  y: number;
  dir: Direction; // Edge of tile (x,y) facing neighbor
  roomId: string | null; // null for main clinic entrance doors
}

export type RoomKind =
  | 'registration'
  | 'screening'
  | 'consultation'
  | 'pharmacy'
  | 'observation'
  | 'staff_rest';

export type ServiceKind =
  | 'registration'
  | 'vitals'
  | 'screening'
  | 'consultation'
  | 'pharmacy'
  | 'observation';

export type MaladyId =
  | 'bayang_tertinggal'
  | 'otot_onomatopia'
  | 'pipi_belon'
  | 'sendi_tanah_liat'
  | 'demam_piksel'
  | 'hujan_peribadi';

export type ScenarioId = 'isnin_pagi' | 'isnin_pagi_gabungan' | 'kempen_5_hari';

export type FixtureKind =
  // Basic required & standard fixtures
  | 'registration_desk'
  | 'screening_desk'
  | 'vitals_monitor'
  | 'consultation_desk'
  | 'exam_bed'
  | 'pharmacy_counter'
  | 'med_shelf'
  | 'obs_bed'
  | 'obs_monitor'
  | 'rest_table'
  | 'rest_chair'
  | 'bench'
  | 'sign'
  // Room upgrades
  | 'fast_reg_terminal'
  | 'vitals_trolley'
  | 'integrated_exam_set'
  | 'prepack_med_rack'
  | 'extra_obs_chair'
  | 'recliner_chair'
  | 'backrest_bench'
  | 'wall_fan'
  // 6 Specialist single-malady treatment fixtures
  | 'spec_bayang'
  | 'spec_otot'
  | 'spec_pipi'
  | 'spec_sendi'
  | 'spec_piksel'
  | 'spec_hujan'
  // 3 Combination Kes Gabungan fixtures
  | 'combo_pipi_sendi'
  | 'combo_bayang_hujan'
  | 'combo_piksel_otot'
  // Clinic funding fixture
  | 'vending_machine';

export interface Fixture {
  id: string;
  kind: FixtureKind;
  x: number;
  y: number;
  rotation: Rotation;
  roomId: string | null;
  useTile: GridPos;
  // Optional persisted stock & usage stats (for stocked upgrades, combo fixtures, and vending machines)
  stock?: number;
  maxStock?: number;
  totalUses?: number;
  totalRevenue?: number;
}

export interface DeferredFixtureEdit {
  id: string;
  kind: FixtureKind;
  x: number;
  y: number;
  rotation: Rotation;
  roomId: string;
  cost: number;
}

export interface Room {
  id: string;
  name: string;
  kind: RoomKind;
  x: number;
  y: number;
  w: number;
  h: number;
  // Primary station slot (invariant: each patient appears in at most one slot across all rooms)
  activePatientId: string | null;
  activeStaffId: string | null;
  serviceProgressTicks: number;
  serviceDurationTicks: number;
  // Active treatment cue & modifiers for primary slot
  activeFixtureId?: string | null;
  activeTreatmentLabel?: string | null;
  activeUsedCombined: boolean;
  // Secondary monitored observation slot (enabled by extra_obs_chair in observation rooms)
  secondaryPatientId: string | null;
  secondaryProgressTicks: number;
  secondaryDurationTicks: number;
  secondaryFixtureId?: string | null;
  queue: string[];
  reservations: string[];
  // Operational flags & deferred edits
  closed: boolean;
  deferredEdits: DeferredFixtureEdit[];
  totalServed: number;
}

export type StaffRole = 'clerk' | 'nurse' | 'mo' | 'pharmacist' | 'general';

export type StaffState =
  | 'idle'
  | 'walking'
  | 'serving'
  | 'resting'
  | 'mopping'
  | 'break_walking'
  | 'deployed';

export interface StaffMember {
  id: string;
  name: string;
  role: StaffRole;
  isRelief: boolean;
  trait: string;
  speedMultiplier: number; // e.g., 1.0 baseline, 1.15 fast
  staminaRate: number; // fatigue gain multiplier
  x: number; // floating grid coord for smooth movement
  y: number;
  tileX: number;
  tileY: number;
  facing: Direction;
  path: GridPos[];
  state: StaffState;
  assignedRoomId: string | null;
  pendingAssignedRoomId: string | null;
  pendingBreak: boolean;
  onBreak: boolean;
  fatigue: number; // 0..100
  mopTargetTile: GridPos | null;
  servedCount: number;
  avatarVariant: number;
}

export type PatientStream = 'susulan' | 'walkin' | 'observation' | 'urgent';

export type PatientState =
  | 'arriving'
  | 'walking'
  | 'waiting'
  | 'being_served'
  | 'exiting'
  | 'finished';

export type PatientOutcome = 'completed' | 'referred' | 'left' | 'unresolved';

export interface TreatmentRequirement {
  malady: MaladyId;
  completed: boolean;
  treatedWith?: string; // FixtureKind or 'basic'
}

export interface Patient {
  id: string;
  queueNumber: string; // e.g. "1001"
  name: string;
  stream: PatientStream;
  priority: number; // 1 for urgent, 0 for normal
  route: ServiceKind[];
  routeIndex: number;
  state: PatientState;
  x: number;
  y: number;
  tileX: number;
  tileY: number;
  facing: Direction;
  path: GridPos[];
  // Station linkage
  targetRoomId: string | null; // current reserved / queued / active room
  slotType: 'none' | 'reservation' | 'queue' | 'active';
  // Timers & metrics (in ticks)
  spawnTick: number;
  finishTick: number | null;
  totalWaitTicks: number;
  currentWaitTicks: number;
  unavailableWaitTicks: number;
  patience: number; // 0..100
  maxPatience: number;
  delayReason: string | null;
  outcome: PatientOutcome | null;
  outcomeRecorded: boolean;
  avatarVariant: number;
  seatedBenchId: string | null;
  // Malady & Kes Gabungan clinical tracking
  maladies: MaladyId[];
  treatmentReqs: TreatmentRequirement[];
  activeTreatmentMaladies: MaladyId[];
  treatmentRouteMode: 'single' | 'sequential' | 'combined';
  treatmentNotice: string | null;
  // Economy / Contract flags (persisted to prevent double-counting on reload)
  contractBatchId?: string | null;
  contractCounted?: boolean;
  boughtVending?: boolean;
  visitFeePaid?: boolean;
}

export type LedgerCategory =
  | 'construction'
  | 'furniture'
  | 'staffing'
  | 'supplies'
  | 'stock'
  | 'overhead'
  | 'income'
  | 'bius';

export interface LedgerEntry {
  id: string;
  tick: number;
  category: LedgerCategory;
  label: string;
  amount: number; // negative for expenses, positive for opening allocation & income
}

export type AlertSeverity = 'info' | 'warning' | 'urgent';

export interface ClinicAlert {
  id: string;
  tick: number;
  severity: AlertSeverity;
  title: string;
  detail: string;
  affectedTiles?: GridPos[];
  actionType?: 'dispatch_mop' | 'focus_room' | 'focus_staff';
  actionTargetId?: string;
  dismissed: boolean;
}

export interface PAAnnouncement {
  id: string;
  tick: number;
  text: string;
  tone: 'routine' | 'weather' | 'humour' | 'urgent';
}

export interface TransitionLogEntry {
  id: string;
  tick: number;
  entityId: string;
  from: string;
  to: string;
  note: string;
}

export interface WeatherState {
  phase: 'clear' | 'warning' | 'heavy_rain' | 'clearing';
  rainIntensity: number; // 0..1
  floodTriggered: boolean;
  floodCleared: boolean;
}

export interface ScheduledArrival {
  tick: number;
  stream: PatientStream;
  spawned: boolean;
  forcedMaladies?: MaladyId[];
  contractBatchId?: string;
}

export type SimSpeed = 0 | 1 | 2 | 4;

export interface ReliefCandidate {
  id: string;
  name: string;
  role: StaffRole;
  hireCost: number;
  trait: string;
  speedMultiplier: number;
  staminaRate: number;
  avatarVariant: number;
  hired: boolean;
}

export interface SimSoundCue {
  id: string;
  tick: number;
  kind:
    | 'pa_chime'
    | 'rain_start'
    | 'build'
    | 'error'
    | 'patient_arrive'
    | 'shift_end'
    | 'mop_done'
    | 'bius_deploy'
    | 'bius_action'
    | 'bius_hit'
    | 'bius_victory';
  visualLabel: string;
}

export interface ScreeningContractState {
  id: string;
  label: string;
  status: 'available' | 'active' | 'completed' | 'expired';
  payoutRm: number;
  targetCount: number;
  completedCount: number;
  acceptedTick: number | null;
  deadlineTick: number | null;
  deadlineMinutes: number;
  paid: boolean;
  requiredCapacityNote: string;
}

export interface EconomyState {
  visitOperationFeeRm: number;
  visitOperationPaidCount: number;
  visitOperationEarnedRm: number;
  firstVisitPayoutNotified?: boolean;
  grantPerVisitRm: number; // Legacy closing per-visit rate for pre-update unpaid completed visits
  grantWaitBonusRm: number;
  grantWaitMinVisits: number;
  grantPaid: boolean;
  grantEarnedRm: number;
  contract: ScreeningContractState;
  contractEarnedRm: number;
  vendingSalesCount: number;
  vendingEarnedRm: number;
}

export interface SimState {
  version: number;
  scenarioId: ScenarioId;
  tutorialMode?: boolean;
  seed: number;
  rngState: number;
  tick: number;
  speed: SimSpeed;
  sandboxMode: boolean;
  shiftEnded: boolean;
  intakeClosed: boolean;
  // Spatial map
  width: number;
  height: number;
  tiles: Tile[]; // row-major y * width + x
  doors: Door[];
  rooms: Room[];
  fixtures: Fixture[];
  topologyVersion: number;
  stationVersion: number;
  // Agents
  staff: StaffMember[];
  reliefRoster: ReliefCandidate[];
  patients: Patient[];
  arrivals: ScheduledArrival[];
  // Economy
  cash: number;
  startingCash: number;
  ledger: LedgerEntry[];
  lastOverheadHour: number;
  economy: EconomyState;
  bius: BiusCampaignState;
  campaign?: CampaignState | null;
  dialogue?: ClinicDialoguePersistentState;
  // Events & logs
  weather: WeatherState;
  alerts: ClinicAlert[];
  paLog: PAAnnouncement[];
  soundCues: SimSoundCue[];
  transitionLog: TransitionLogEntry[];
  nextPaTick: number;
  paScriptIndex: number;
  // Stable ID counters
  counters: {
    patient: number;
    queueNum: number;
    room: number;
    fixture: number;
    door: number;
    staff: number;
    ledger: number;
    alert: number;
    pa: number;
    log: number;
    cue: number;
    deferred: number;
  };
}

export type SimCommand =
  | { type: 'SET_SPEED'; speed: SimSpeed }
  | { type: 'BUILD_ROOM'; kind: RoomKind; x: number; y: number; w: number; h: number }
  | { type: 'PLACE_DOOR'; x: number; y: number; dir: Direction }
  | { type: 'PLACE_FIXTURE'; kind: FixtureKind; x: number; y: number; rotation: Rotation }
  | { type: 'RESTOCK_FIXTURE'; fixtureId: string }
  | { type: 'ACCEPT_SCREENING_CONTRACT' }
  | { type: 'CANCEL_DEFERRED_EDIT'; roomId: string; editId: string }
  | { type: 'TOGGLE_ROOM_CLOSED'; roomId: string }
  | { type: 'HIRE_RELIEF'; candidateId: string; assignRoomId?: string | null }
  | { type: 'ASSIGN_STAFF'; staffId: string; roomId: string | null }
  | { type: 'SEND_STAFF_BREAK'; staffId: string }
  | { type: 'END_STAFF_BREAK'; staffId: string }
  | { type: 'DISPATCH_MOP'; staffId?: string; tile?: GridPos }
  | { type: 'DISMISS_ALERT'; alertId: string }
  | { type: 'CONTINUE_SANDBOX' }
  | { type: 'PURCHASE_BIUS_FACILITY' }
  | { type: 'DEPLOY_BIUS_OPERATION'; operationId: BiusOperationId; staffIds: string[]; incidentId?: string }
  | { type: 'BIUS_TACTICAL_MOVE'; unitId: string; x: number; y: number }
  | { type: 'BIUS_TACTICAL_UNDO_MOVE'; unitId: string }
  | { type: 'BIUS_TACTICAL_ACTION'; unitId: string; targetX: number; targetY: number }
  | { type: 'BIUS_END_ROUND' }
  | { type: 'APPLY_BIUS_RESULT' }
  | { type: 'DISMISS_BIUS_DEBRIEF' }
  | { type: 'START_NEXT_DAY' }
  | { type: 'SET_CERTIFICATE_NAME'; name: string };

export interface CommandResult {
  ok: boolean;
  message: string;
  deferred?: boolean;
  createdId?: string;
}

export interface ShiftReport {
  completedVisits: number;
  referredVisits: number;
  leftCount: number;
  unresolvedCount: number;
  totalArrived: number;
  medianWaitMinutes: number;
  averageWaitMinutes: number;
  remainingCash: number;
  totalSpent: number;
  totalIncome: number;
  visitOperationEarnedRm: number;
  grantEarnedRm: number;
  contractEarnedRm: number;
  vendingEarnedRm: number;
  spendingByCategory: Record<LedgerCategory, number>;
  averageStaffFatigue: number;
  staffSummary: Array<{
    id: string;
    name: string;
    role: StaffRole;
    fatigue: number;
    servedCount: number;
    isRelief: boolean;
  }>;
  targets: {
    visitsTarget: number;
    visitsMet: boolean;
    medianWaitTarget: number;
    medianWaitMet: boolean;
    budgetMet: boolean;
    allMet: boolean;
  };
}

export interface SavePayload {
  saveVersion: number;
  savedAtIso: string;
  state: SimState;
}
