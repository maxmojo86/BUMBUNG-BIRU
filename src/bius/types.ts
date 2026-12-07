import { Direction, StaffRole } from '../sim/types';

export type BiusOperationId = 'op_tekanan_kangar' | 'op_bayang_nyamuk';
export type KaijuId = 'hypertension' | 'dengue';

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
}

export type IntentAnchorType = 'kaiju_linked' | 'tile_anchored';
export type KaijuIntentKind =
  | 'shockwave'
  | 'tile_tremor'
  | 'wing_gust'
  | 'swarm_strike'
  | 'swarm_seed';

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
}

export interface TacticalForecast {
  steps: ForecastStep[];
  threatMap: Record<string, TileThreatInfo>;
  projectedBuildingsIntact: number;
  projectedTotalBuildings: number;
  projectedCiviliansSafe: number;
  projectedSwarmCount: number;
  reopenedPathCount: number;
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
}

export interface OperatingMinuteSample {
  minute: number; // 1-based in-game minute index (tick / 36)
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
  thresholdRmPerMin: number; // 4.0
  sustainMinutesRequired: number; // 20
  facilityCostRm: number; // 1200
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
  qualifiedSurplusPerMin: number | null;
  facilityUnlocked: boolean;
  facilityPurchasedTick: number | null;
  // Separate PKD response budget & confirmed BIUS totals
  pkdResponseBudgetRm: number;
  totalBiusPayoutsRm: number;
  totalBiusReimbursementsRm: number;
  totalBiusExpensesRm: number;
  // Operations & persistence guards
  completedOperationIds: BiusOperationId[];
  appliedOperationIds: string[];
  operationCounter: number;
  activeOperation: TacticalOperationState | null;
  // Active district benefits & clinic follow-up objectives
  districtBenefits: DistrictBenefitState[];
  // Post-operation return debrief shown cleanly in clinic mode
  lastReturnDebrief: BiusReturnDebrief | null;
  // Follow-up repeatable community screening batches counter
  screeningBatchIndex: number;
}
