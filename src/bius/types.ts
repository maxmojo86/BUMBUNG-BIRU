import { Direction, StaffRole } from '../sim/types';

export type BiusOperationId =
  | 'op_tekanan_kangar'
  | 'op_bayang_nyamuk'
  | 'op_campaign_wave'
  | 'op_tutorial_bius';

export type BiusMusicSet = 'main' | 'alt';

export type KaijuId =
  | 'dengue'
  | 'diabetes_mellitus'
  | 'hypertension'
  | 'asthma'
  | 'chronic_kidney_disease'
  | 'hyperlipidaemia'
  | 'pneumonia'
  | 'heart_failure'
  | 'gout'
  | 'osteoarthritis'
  | 'gerd'
  | 'tuberculosis';

export type TacticalTerrain =
  | 'road'
  | 'walkway'
  | 'shophouse'
  | 'longkang'
  | 'bridge'
  | 'clinic_roof'
  | 'hall_roof'
  | 'market_roof'
  | 'residential'
  | 'stabiliser_pad'
  | 'pickup_zone';

export interface TacticalTile {
  x: number;
  y: number;
  terrain: TacticalTerrain;
  buildingId?: string;
  buildingLabel?: string;
  buildingHp?: number;
  buildingMaxHp?: number;
  shielded: boolean;
  barrierHp: number;
  debris: boolean;
  swarm: boolean;
  coordinated: boolean;
  stabilised: boolean;
  // Additional fictional tactical hazards for all 12 BIUS! monsters
  lowGround?: boolean;
  flooded?: boolean;
  smog?: boolean;
  acidTurns?: number;
  cracked?: boolean;
  broken?: boolean;
  crystalWall?: boolean;
  crystalCache?: boolean;
  tetherAnchor?: boolean;
  echoChain?: boolean;
  serpentSegment?: boolean;
}

export interface TacticalUnit {
  id: string; // Clinic StaffMember.id
  name: string;
  role: StaffRole;
  avatarVariant: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  fatigueStart: number;
  moveRange: number;
  movedThisRound: boolean;
  actedThisRound: boolean;
  defensiveCharge: boolean;
  moveStartPos: { x: number; y: number } | null;
}

export interface TacticalCivilian {
  id: string;
  label: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  evacuated: boolean;
  injured: boolean;
}

export interface TacticalKaiju {
  id: KaijuId;
  name: string;
  subtitle: string;
  category: 'NCD' | 'CD';
  x: number;
  y: number;
  w: number;
  h: number;
  facing: Direction;
  pressureGauge: number; // 0..100
  stabilisedHits: number;
  hp?: number;
  maxHp?: number;
}

export type IntentAnchorType = 'kaiju_linked' | 'tile_anchored';
export type KaijuIntentKind =
  | 'shockwave'
  | 'tile_tremor'
  | 'wing_gust'
  | 'swarm_strike'
  | 'swarm_seed'
  | 'crystal_pull'
  | 'smog_sweep'
  | 'tether_snap'
  | 'serpent_slither'
  | 'lung_flood'
  | 'pump_pulse'
  | 'gout_crystal'
  | 'crack_step'
  | 'acid_arc'
  | 'cavern_echo';

export interface KaijuIntent {
  id: string;
  order: number;
  label: string;
  anchorType: IntentAnchorType;
  kind: KaijuIntentKind;
  originX: number;
  originY: number;
  dir?: Direction;
  targetTiles?: Array<{ x: number; y: number }>;
  damage: number;
  pushDir?: Direction;
  spreadsSwarm?: boolean;
  range?: number;
  /** Hypertension escalated flanking corridor tiles */
  flanking?: boolean;
  /** Heart Failure pulse direction */
  pulseMode?: 'inward' | 'outward';
  /** GERD acid puddle linger rounds */
  acidDuration?: number;
}

export interface ForecastDisplacement {
  entityKind: 'unit' | 'civilian';
  entityId: string;
  label: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
}

export interface ForecastStep {
  intentId: string;
  order: number;
  label: string;
  anchorType: IntentAnchorType;
  kind: KaijuIntentKind;
  affectedTiles: Array<{ x: number; y: number }>;
  blockedByBarrierTiles: Array<{ x: number; y: number }>;
  shieldedTiles: Array<{ x: number; y: number }>;
  buildingHits: Array<{ x: number; y: number; label: string; damage: number; blocked: boolean }>;
  unitHits: Array<{ unitId: string; name: string; damage: number; blocked: boolean }>;
  civilianHits: Array<{ civilianId: string; label: string; damage: number; blocked: boolean }>;
  displacements: ForecastDisplacement[];
  spawnedSwarmTiles: Array<{ x: number; y: number }>;
  /** True if attack was completely cancelled/neutralised before releasing */
  cancelled?: boolean;
  summaryLine: string;
}

export interface TileThreatInfo {
  orders: number[];
  maxDamage: number;
  blocked: boolean;
  shielded: boolean;
  anchorTypes: IntentAnchorType[];
  pushDir?: Direction;
  spreadsSwarm: boolean;
  hazardTag?: string;
}

export interface CivilianEvacuationPlan {
  civilianId: string;
  reachable: boolean;
  path: Array<{ x: number; y: number }>;
  nextStep: { x: number; y: number } | null;
  blockedAt: { x: number; y: number } | null;
  blockedReasonBm: string | null;
}

export interface ProjectedCivilianMove {
  civilianId: string;
  label: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
  movedSteps: number;
  evacuated: boolean;
  blockedReasonBm: string | null;
}

export interface CivilianWalkEvent {
  seq: number;
  civilianId: string;
  label: string;
  path: Array<{ x: number; y: number }>;
  evacuated: boolean;
}

export interface TacticalForecast {
  steps: ForecastStep[];
  threatMap: Record<string, TileThreatInfo>;
  projectedBuildingsIntact: number;
  projectedTotalBuildings: number;
  projectedCiviliansSafe: number;
  projectedEvacuatedCount: number;
  projectedSwarmCount: number;
  reopenedPathCount: number;
  civilianRoutes: Record<string, CivilianEvacuationPlan>;
  projectedCivilianMoves: ProjectedCivilianMove[];
}

export interface TacticalAnimEvent {
  id: string;
  seq: number;
  round: number;
  kind: 'attack_release' | 'monster_hit' | 'monster_defeated' | 'mission_contained';
  intentId?: string;
}

export interface TacticalOperationResult {
  outcome: 'victory' | 'partial' | 'defeat';
  headline: string;
  detail: string;
  pkdPayoutRm: number;
  reimbursementRm: number;
  repairExpenseRm: number;
  netBiusRm: number;
  fatigueAddedPerStaff: number;
  objectivesSummary: Array<{ label: string; met: boolean; detail: string }>;
  districtBenefitId: 'tekanan_kangar' | 'bebas_denggi' | null;
  districtBenefitLabel: string | null;
  /** True only if monster itself was defeated (plays frames 7-8); false if contained/evacuated while active */
  kaijuDefeated?: boolean;
  earlyDeployment?: boolean;
}

export interface CoverageGapPreview {
  roomId: string;
  roomName: string;
  staffId: string;
  staffName: string;
  role: StaffRole;
}

export interface TacticalOperationState {
  instanceId: string;
  operationId: BiusOperationId;
  incidentId?: string;
  escalated?: boolean;
  isFridayFinale?: boolean;
  mapVariant?: number;
  title: string;
  subtitle: string;
  districtArea: string;
  round: number;
  maxRounds: number;
  campaignTimeMinutes: number;
  width: number;
  height: number;
  tiles: TacticalTile[];
  units: TacticalUnit[];
  civilians: TacticalCivilian[];
  kaiju: TacticalKaiju;
  intents: KaijuIntent[];
  stabilisationProgress: number;
  stabilisationTarget: number;
  evacuatedCount: number;
  evacuationTarget: number;
  swarmTargetMax: number;
  initialBuildingCount: number;
  turnLog: string[];
  status: 'active' | 'victory' | 'partial' | 'defeat';
  resultSummary: TacticalOperationResult | null;
  resultApplied: boolean;
  deployedStaffIds: string[];
  coverageLostRooms: CoverageGapPreview[];
  // Monster-specific deterministic board state
  serpentPath?: Array<{ x: number; y: number }>;
  serpentHeadIndex?: number;
  serpentLength?: number;
  pumpPhase?: 'inward' | 'outward';
  // Deterministic animation event log (renderer binds frames 3/4/5-6/7-8 cleanly without affecting rules)
  animEventSeq?: number;
  lastAnimEvent?: TacticalAnimEvent | null;
  civilianWalkSeq?: number;
  recentCivilianWalks?: CivilianWalkEvent[];
  kaijuDefeated?: boolean;
  // Assigned on confirmed deployment and retained across retries and save/resume
  musicSet?: BiusMusicSet;
  deploymentOrder?: number;
}

export interface OperatingMinuteSample {
  minute: number; // 1-based cumulative in-game minute index
  incomeRm: number; // realised operating income allocated to this minute
  expenseRm: number; // recurring operating expense allocated to this minute
  netRm: number;
}

export interface DistrictBenefitState {
  id: 'tekanan_kangar' | 'bebas_denggi';
  label: string;
  effectText: string;
  active: boolean;
  followupLabel: string;
  followupTarget: number;
  followupProgress: number;
  followupCompleted: boolean;
}

export interface BiusReturnDebrief {
  instanceId: string;
  operationId: BiusOperationId;
  incidentId?: string;
  operationTitle: string;
  outcome: 'victory' | 'partial' | 'defeat';
  elapsedMinutes: number;
  waitingBefore: number;
  waitingAfter: number;
  completedDuringAbsence: number;
  leftDuringAbsence: number;
  coverageLostRooms: CoverageGapPreview[];
  pkdPayoutRm: number;
  reimbursementRm: number;
  repairExpenseRm: number;
  fatigueAdded: number;
  districtBenefitLabel: string | null;
  dismissed: boolean;
}

export interface BiusCampaignState {
  // Configurable sustainable-profit qualification parameters
  windowMinutes: number; // 60
  thresholdRmPerMin: number; // 4.0 classic, 3.0 Kempen Lima Hari
  sustainMinutesRequired: number; // 20 classic, 15 Kempen Lima Hari
  facilityCostRm: number; // 1200 classic, 950 Kempen Lima Hari
  // Rolling operating profit history (one sample per completed in-game minute)
  minuteSamples: OperatingMinuteSample[];
  lastSampledMinute: number;
  currentMinuteIncomeAcc: number;
  currentMinuteExpenseAcc: number;
  // Rolling live readouts
  rollingWindowNetRm: number;
  rollingSurplusPerMin: number;
  windowComplete: boolean;
  consecutiveQualifiedMinutes: number;
  // Permanent qualification & unlock state
  qualified: boolean;
  qualifiedAtTick: number | null;
  qualifiedAtMinute: number | null;
  qualifiedDay?: number | null;
  qualifiedClockText?: string | null;
  qualifiedSurplusPerMin: number | null;
  facilityUnlocked: boolean;
  facilityPurchasedTick: number | null;
  facilityOpenedDay?: number | null;
  facilityOpenedClockText?: string | null;
  // Separate PKD response budget & confirmed BIUS totals
  pkdResponseBudgetRm: number;
  totalBiusPayoutsRm: number;
  totalBiusReimbursementsRm: number;
  totalBiusExpensesRm: number;
  // Operations & persistence guards
  completedOperationIds: BiusOperationId[];
  appliedOperationIds: string[];
  operationCounter: number;
  /** Tracks actual distinct deployment count (1st, 2nd, 3rd...) for BIUS music set alternation */
  deploymentCount?: number;
  activeOperation: TacticalOperationState | null;
  // Active district benefits & clinic follow-up objectives
  districtBenefits: DistrictBenefitState[];
  // Post-operation return debrief shown cleanly in clinic mode
  lastReturnDebrief: BiusReturnDebrief | null;
  // Follow-up repeatable community screening batches counter
  screeningBatchIndex: number;
}

// ---------------------------------------------------------------------------
// Kempen Lima Hari (Monday - Friday) Campaign Progression & Certificate Types
// ---------------------------------------------------------------------------

export interface CampaignHoursConfig {
  shiftStartMinute: number; // default 480 (08:00)
  intakeEndMinute: number; // default 720 (12:00)
  winddownMinutes: number; // default 20 (12:20 close)
}

export type CampaignIncidentStatus =
  | 'scheduled'
  | 'alerted'
  | 'escalated'
  | 'in_progress'
  | 'resolved_early'
  | 'resolved_late'
  | 'partial'
  | 'failed'
  | 'missed';

export interface CampaignIncident {
  incidentId: string; // unique ID per incident even if monster/map repeats
  waveNumber: number; // 1..5
  monsterId: KaijuId;
  monsterNameBm: string;
  monsterTitleEn: string;
  category: 'CD' | 'NCD';
  /** Pneumonia explicitly marks when it represents an infectious CD mission */
  infectiousMission?: boolean;
  operationTitle: string;
  districtArea: string;
  mapVariant: number; // 0 | 1 | 2
  targetShiftOffset: number; // deterministic board layout variation
  isFridayFinale: boolean;
  // Schedule in absolute campaign minutes (day 1 = 0..259, day 2 = 260..519, etc.)
  alertDay: number;
  alertMinuteOfDay: number; // minutes since shiftStartMinute (e.g., 25 = 08:25)
  alertAbsMinute: number;
  escalationDay: number;
  escalationMinuteOfDay: number;
  escalationAbsMinute: number;
  deadlineDay: number;
  deadlineMinuteOfDay: number;
  deadlineAbsMinute: number;
  // Warning copy describing exact early vs late mechanical difference
  baseWarningBm: string;
  escalationWarningBm: string;
  // Mutable progression state (persisted)
  status: CampaignIncidentStatus;
  deployedAtAbsMinute: number | null;
  deployedEscalated: boolean;
  resolvedAtAbsMinute: number | null;
  outcome: 'victory' | 'partial' | 'defeat' | 'missed' | null;
  deadlinePenaltyApplied: boolean;
  rewardSettled: boolean;
  /** Retained across retries so replaying the same incident keeps its assigned BIUS music set */
  musicSet?: BiusMusicSet;
}

export interface DailyCloseRecord {
  day: number; // 1..5
  dayNameBm: string;
  completedVisits: number;
  referredVisits: number;
  leftCount: number;
  unresolvedCount: number;
  medianWaitMinutes: number;
  averageWaitMinutes: number;
  endingCashRm: number;
  rollingSurplusPerMin: number;
  districtConditionPct: number;
  clinicIntegrityPct: number;
  wavesResolvedToday: number;
  wavesMissedToday: number;
  settled: boolean;
}

export interface CampaignScoreBreakdown {
  clinicService: number; // max 250
  districtProtection: number; // max 200
  cdOutcomes: number; // max 150 (normalised)
  ncdOutcomes: number; // max 150 (normalised)
  earlyContainment: number; // max 150 (normalised)
  financialStewardship: number; // max 100
  totalScore: number; // max 1000
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
}

export interface FrozenCampaignResult {
  frozenAtIso: string;
  completionDateDisplay: string;
  kodPermainan: number;
  waveRulesVersion: string;
  clinicName: string;
  locationLabel: string;
  survived: boolean;
  failureReason: string | null;
  biusOpenedDay: number | null;
  biusOpenedDayName: string | null;
  biusOpenedClockText: string | null;
  totalCompletedVisits: number;
  averageMedianWaitMinutes: number;
  finalCashRm: number;
  finalDistrictConditionPct: number;
  finalClinicIntegrityPct: number;
  wavesHandledEarly: number;
  wavesHandledLate: number;
  wavesMissed: number;
  totalWaves: number;
  breakdown: CampaignScoreBreakdown;
}

export interface CampaignState {
  active: boolean;
  kodPermainan: number;
  waveRulesVersion: string;
  hours: CampaignHoursConfig;
  currentDay: number; // 1..5 (Isnin..Jumaat)
  totalDays: number; // 5
  cumulativeMinutesBeforeToday: number; // (currentDay - 1) * dayLengthMinutes
  dayClosed: boolean;
  campaignEnded: boolean;
  campaignFailed: boolean;
  failureReason: string | null;
  // Health & district meters (failure rule: clinicIntegrityPct <= 0 or close cash < -1500)
  clinicIntegrityPct: number; // 0..100
  districtConditionPct: number; // 0..100
  peakRollingSurplusPerMin: number;
  // Deterministic 5-day wave schedule (never mutated by clinic RNG or previews)
  incidents: CampaignIncident[];
  // Daily records & idempotency guards
  dailyRecords: DailyCloseRecord[];
  overnightAppliedDays: number[]; // prevents double overnight recovery on reload
  // Frozen final result record (created once after Friday close + any active op; immutable thereafter)
  frozenResult: FrozenCampaignResult | null;
  // Editable display name for printing certificate (does not alter frozen numeric record)
  certificatePlayerName: string;
}
