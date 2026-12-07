import { HOURLY_OVERHEAD_RM, INITIAL_RELIEF_ROSTER, TICKS_PER_GAME_MINUTE } from '../sim/data';
import { ScreeningContractState, SimState, StaffMember } from '../sim/types';
import { BiusCampaignState, CoverageGapPreview, DistrictBenefitState } from './types';

// Configurable sustainable operating profit qualification targets
export const BIUS_WINDOW_MINUTES = 60;
export const BIUS_SURPLUS_THRESHOLD_RM_PER_MIN = 4.0;
export const BIUS_SUSTAIN_MINUTES = 20;
export const BIUS_FACILITY_COST_RM = 1200;
export const BIUS_INITIAL_PKD_BUDGET_RM = 1500;
export const BIUS_SHIFT_DURATION_MINUTES = 240;

export interface ScreeningBatchTemplate {
  id: string;
  label: string;
  payoutRm: number;
  targetCount: number;
  deadlineMinutes: number;
  requiredCapacityNote: string;
}

export const FOLLOWUP_SCREENING_BATCHES: readonly ScreeningBatchTemplate[] = [
  {
    id: 'contract_ncd_kangar_2',
    label: 'Program Saringan NCD Bandar Kangar',
    payoutRm: 750,
    targetCount: 4,
    deadlineMinutes: 75,
    requiredCapacityNote: '1 Bilik Saringan beroperasi (Troli Tanda Vital disarankan).',
  },
  {
    id: 'contract_keluarga_kangar_3',
    label: 'Program Saringan Kesihatan Keluarga Bandar Kangar',
    payoutRm: 750,
    targetCount: 4,
    deadlineMinutes: 75,
    requiredCapacityNote: 'Kaunter Daftar & Bilik Saringan aktif.',
  },
  {
    id: 'contract_komuniti_kangar_4',
    label: 'Program Saringan Berkala Daerah Kangar',
    payoutRm: 750,
    targetCount: 4,
    deadlineMinutes: 75,
    requiredCapacityNote: 'Kaunter Daftar & Bilik Saringan aktif.',
  },
];

export function createDefaultBiusState(): BiusCampaignState {
  return {
    windowMinutes: BIUS_WINDOW_MINUTES,
    thresholdRmPerMin: BIUS_SURPLUS_THRESHOLD_RM_PER_MIN,
    sustainMinutesRequired: BIUS_SUSTAIN_MINUTES,
    facilityCostRm: BIUS_FACILITY_COST_RM,
    minuteSamples: [],
    lastSampledMinute: 0,
    currentMinuteIncomeAcc: 0,
    currentMinuteExpenseAcc: 0,
    rollingWindowNetRm: 0,
    rollingSurplusPerMin: 0,
    windowComplete: false,
    consecutiveQualifiedMinutes: 0,
    qualified: false,
    qualifiedAtTick: null,
    qualifiedAtMinute: null,
    qualifiedSurplusPerMin: null,
    facilityUnlocked: false,
    facilityPurchasedTick: null,
    pkdResponseBudgetRm: 0,
    totalBiusPayoutsRm: 0,
    totalBiusReimbursementsRm: 0,
    totalBiusExpensesRm: 0,
    completedOperationIds: [],
    appliedOperationIds: [],
    operationCounter: 0,
    activeOperation: null,
    districtBenefits: [],
    lastReturnDebrief: null,
    screeningBatchIndex: 0,
  };
}

export function getNextScreeningBatch(batchIndex: number): ScreeningContractState | null {
  const tpl = FOLLOWUP_SCREENING_BATCHES[batchIndex];
  if (!tpl) return null;
  return {
    id: tpl.id,
    label: tpl.label,
    status: 'available',
    payoutRm: tpl.payoutRm,
    targetCount: tpl.targetCount,
    completedCount: 0,
    acceptedTick: null,
    deadlineTick: null,
    deadlineMinutes: tpl.deadlineMinutes,
    paid: false,
    requiredCapacityNote: tpl.requiredCapacityNote,
  };
}

/**
 * Record realised operating income (vending sales) in the current in-game minute.
 * Starting allocation, capex, projected grants, and one-off BIUS rewards are NEVER passed here.
 */
export function recordOperatingIncome(state: SimState, amountRm: number): void {
  if (amountRm <= 0 || !state.bius) return;
  state.bius.currentMinuteIncomeAcc += amountRm;
}

/**
 * Record realised recurring operating expense (clinical supplies, vending/consumable stock).
 * Capex (rooms, doors, furniture, upgrades, BIUS facility) and BIUS repair costs are NEVER passed here.
 */
export function recordOperatingExpense(state: SimState, amountRm: number): void {
  if (amountRm <= 0 || !state.bius) return;
  state.bius.currentMinuteExpenseAcc += amountRm;
}

/**
 * Allocate a newly-realised (paid!) community screening contract payout across the
 * in-game minutes it actually covered [acceptedMinute+1 .. completedMinute].
 * Only called AFTER contract.paid becomes true, so projected contracts never qualify early,
 * and an early one-off windfall naturally rolls out of the 60-min window if followed by losses.
 */
export function allocateRealisedContractIncome(
  state: SimState,
  payoutRm: number,
  acceptedTick: number,
  completedTick: number
): void {
  const bius = state.bius;
  if (!bius || payoutRm <= 0) return;

  const startMin = Math.max(1, Math.floor(acceptedTick / TICKS_PER_GAME_MINUTE) + 1);
  const endMin = Math.max(startMin, Math.ceil(completedTick / TICKS_PER_GAME_MINUTE));
  const spanMins = Math.max(1, endMin - startMin + 1);
  const perMin = payoutRm / spanMins;

  let allocatedToPast = 0;
  for (const sample of bius.minuteSamples) {
    if (sample.minute >= startMin && sample.minute <= endMin) {
      sample.incomeRm = Number((sample.incomeRm + perMin).toFixed(4));
      sample.netRm = Number((sample.incomeRm - sample.expenseRm).toFixed(4));
      allocatedToPast += perMin;
    }
  }
  const remainder = Math.max(0, payoutRm - allocatedToPast);
  if (remainder > 0.001) {
    bius.currentMinuteIncomeAcc += remainder;
  }

  recomputeRollingOperatingRate(state, false);
}

function getPerMinuteRecurringFixedCost(state: SimState): number {
  // Base hourly clinic utilities & permanent team operations spread across the 60 minutes it covers
  let costPerMin = HOURLY_OVERHEAD_RM / 60;
  // Hired relief staff shift fees spread evenly over the 240-minute shift period they cover
  for (const st of state.staff) {
    if (!st.isRelief) continue;
    const cand = INITIAL_RELIEF_ROSTER.find((c) => c.name === st.name && c.role === st.role);
    const shiftFee = cand ? cand.hireCost : 500;
    costPerMin += shiftFee / BIUS_SHIFT_DURATION_MINUTES;
  }
  return costPerMin;
}

export function recomputeRollingOperatingRate(state: SimState, advanceStreak: boolean): void {
  const bius = state.bius;
  if (!bius) return;

  const winMins = bius.windowMinutes;
  const totalSamples = bius.minuteSamples.length;
  bius.windowComplete = totalSamples >= winMins;

  const slice = totalSamples > winMins ? bius.minuteSamples.slice(totalSamples - winMins) : bius.minuteSamples;
  const sumNet = slice.reduce((acc, s) => acc + s.netRm, 0);
  const denom = Math.max(1, Math.min(winMins, totalSamples));

  bius.rollingWindowNetRm = Number(sumNet.toFixed(2));
  bius.rollingSurplusPerMin = totalSamples > 0 ? Number((sumNet / denom).toFixed(2)) : 0;

  // Also verify trailing 30-min realised operating activity so an early lump-sum windfall
  // followed by pure operating losses (zero recent operating income) cannot qualify while bleeding cash.
  const recentSpan = Math.min(30, slice.length);
  const recentSlice = slice.slice(slice.length - recentSpan);
  const recentIncome = recentSlice.reduce((acc, s) => acc + s.incomeRm, 0);

  if (advanceStreak) {
    if (bius.windowComplete && bius.rollingSurplusPerMin >= bius.thresholdRmPerMin && recentIncome > 0) {
      bius.consecutiveQualifiedMinutes++;
      if (!bius.qualified && bius.consecutiveQualifiedMinutes >= bius.sustainMinutesRequired) {
        bius.qualified = true;
        bius.qualifiedAtTick = state.tick;
        bius.qualifiedAtMinute = Math.floor(state.tick / TICKS_PER_GAME_MINUTE);
        bius.qualifiedSurplusPerMin = bius.rollingSurplusPerMin;
      }
    } else {
      bius.consecutiveQualifiedMinutes = 0;
    }
  }
}

/**
 * Called strictly on simulation ticks (`state.tick % TICKS_PER_GAME_MINUTE === 0`).
 * Deterministic across 1x/2x/4x speeds and frozen whenever paused!
 */
export function stepBiusOperatingTracker(state: SimState): boolean {
  const bius = state.bius;
  if (!bius || state.tick <= 0) return false;
  if (state.tick % TICKS_PER_GAME_MINUTE !== 0) return false;

  const minute = Math.floor(state.tick / TICKS_PER_GAME_MINUTE);
  if (minute <= bius.lastSampledMinute) return false;

  const wasQualified = bius.qualified;

  const recurringFixed = getPerMinuteRecurringFixedCost(state);
  const incomeRm = Number(bius.currentMinuteIncomeAcc.toFixed(4));
  const expenseRm = Number((bius.currentMinuteExpenseAcc + recurringFixed).toFixed(4));
  const netRm = Number((incomeRm - expenseRm).toFixed(4));

  bius.minuteSamples.push({
    minute,
    incomeRm,
    expenseRm,
    netRm,
  });
  // Keep last 120 minutes in memory (plenty for 60m rolling window + history)
  if (bius.minuteSamples.length > 140) {
    bius.minuteSamples.splice(0, bius.minuteSamples.length - 140);
  }

  bius.lastSampledMinute = minute;
  bius.currentMinuteIncomeAcc = 0;
  bius.currentMinuteExpenseAcc = 0;

  recomputeRollingOperatingRate(state, true);

  return !wasQualified && bius.qualified;
}

export function getRollingOperatingBreakdown(state: SimState): {
  windowIncomeRm: number;
  windowExpenseRm: number;
  windowNetRm: number;
  ratePerMin: number;
  samplesCollected: number;
  windowMinutes: number;
} {
  const bius = state.bius;
  if (!bius) {
    return {
      windowIncomeRm: 0,
      windowExpenseRm: 0,
      windowNetRm: 0,
      ratePerMin: 0,
      samplesCollected: 0,
      windowMinutes: BIUS_WINDOW_MINUTES,
    };
  }
  const win = bius.windowMinutes;
  const slice =
    bius.minuteSamples.length > win
      ? bius.minuteSamples.slice(bius.minuteSamples.length - win)
      : bius.minuteSamples;
  const windowIncomeRm = Number(slice.reduce((a, s) => a + s.incomeRm, 0).toFixed(2));
  const windowExpenseRm = Number(slice.reduce((a, s) => a + s.expenseRm, 0).toFixed(2));
  const windowNetRm = Number((windowIncomeRm - windowExpenseRm).toFixed(2));
  const denom = Math.max(1, slice.length);
  return {
    windowIncomeRm,
    windowExpenseRm,
    windowNetRm,
    ratePerMin: slice.length > 0 ? Number((windowNetRm / denom).toFixed(2)) : 0,
    samplesCollected: slice.length,
    windowMinutes: win,
  };
}

export function previewDeploymentCoverageGaps(
  state: SimState,
  selectedStaffIds: string[]
): CoverageGapPreview[] {
  const selectedSet = new Set(selectedStaffIds);
  const gaps: CoverageGapPreview[] = [];

  for (const room of state.rooms) {
    if (room.kind === 'staff_rest' || room.closed) continue;
    const assigned = state.staff.filter((s) => s.assignedRoomId === room.id && s.state !== 'deployed');
    const remainingAfterDeploy = assigned.filter((s) => !selectedSet.has(s.id));
    const departing = assigned.filter((s) => selectedSet.has(s.id));
    if (departing.length > 0 && remainingAfterDeploy.length === 0) {
      for (const st of departing) {
        gaps.push({
          roomId: room.id,
          roomName: room.name,
          staffId: st.id,
          staffName: st.name,
          role: st.role,
        });
      }
    }
  }
  return gaps;
}

export function getDeployableClinicStaff(state: SimState): StaffMember[] {
  return state.staff.filter((s) => s.state !== 'deployed');
}

export function getActiveDistrictBenefitModifiers(state: SimState): {
  patienceDecayMultiplier: number;
  screeningSpeedMultiplier: number;
} {
  const benefits = state.bius?.districtBenefits ?? [];
  let patienceMult = 1.0;
  let screeningMult = 1.0;

  for (const b of benefits) {
    if (!b.active) continue;
    if (b.id === 'tekanan_kangar') {
      patienceMult *= 0.88; // +12% waiting resilience
      screeningMult *= 0.9; // 10% faster screening
    } else if (b.id === 'bebas_denggi') {
      patienceMult *= 0.9; // +10% waiting resilience
      screeningMult *= 0.88; // 12% faster screening
    }
  }
  return { patienceDecayMultiplier: patienceMult, screeningSpeedMultiplier: screeningMult };
}

export function createDistrictBenefit(id: 'tekanan_kangar' | 'bebas_denggi'): DistrictBenefitState {
  if (id === 'tekanan_kangar') {
    return {
      id,
      label: 'Program Kawalan Tekanan Bandar Kangar',
      effectText: 'Kesabaran ruang menunggu +12% & saringan 10% lebih pantas.',
      active: true,
      followupLabel: 'Kekalkan faedah: Selesaikan 4 lawatan susulan/saringan selepas kembali ke klinik.',
      followupTarget: 4,
      followupProgress: 0,
      followupCompleted: false,
    };
  }
  return {
    id,
    label: 'Zon Bebas Denggi Bandar Kangar',
    effectText: 'Kesabaran menunggu +10% & saringan walk-in 12% lebih pantas.',
    active: true,
    followupLabel: 'Kekalkan faedah: Selesaikan 4 saringan/lawatan pesakit walk-in selepas kembali.',
    followupTarget: 4,
    followupProgress: 0,
    followupCompleted: false,
  };
}
