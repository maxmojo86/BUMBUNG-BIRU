import { SavePayload, SimState } from './types';
import {
  createDefaultEconomyState,
  initFixtureStockFields,
  VISIT_OPERATION_FEE_RM,
} from './upgrades';
import { createDefaultBiusState } from '../bius/economy';
import { ensureDialoguePersistentState } from '../dialogue/dialogueEngine';
import { getBiusMusicSetForDeploymentOrder } from '../audio/musicRouting';
import { getDefaultPatientMaladies } from '../render/cosmetics';

export const SAVE_VERSION = 1;
export const AUTOSAVE_STORAGE_KEY = 'bumbung_biru_autosave_v1';

export function serializeSimState(state: SimState): string {
  const payload: SavePayload = {
    saveVersion: SAVE_VERSION,
    savedAtIso: new Date().toISOString(),
    state,
  };
  return JSON.stringify(payload);
}

function hydrateLegacySaveState(s: SimState): SimState {
  if (
    !s.scenarioId ||
    (s.scenarioId !== 'isnin_pagi' &&
      s.scenarioId !== 'isnin_pagi_gabungan' &&
      s.scenarioId !== 'kempen_5_hari')
  ) {
    s.scenarioId = 'isnin_pagi';
  }
  if (!s.economy || !s.economy.contract) {
    s.economy = createDefaultEconomyState(s.scenarioId);
    // If loading an already-ended legacy shift, mark grantPaid so reload never injects duplicate money
    if (s.shiftEnded) {
      s.economy.grantPaid = true;
    }
  } else {
    if (typeof s.economy.visitOperationFeeRm !== 'number') {
      s.economy.visitOperationFeeRm = VISIT_OPERATION_FEE_RM;
    }
    if (typeof s.economy.visitOperationPaidCount !== 'number') {
      s.economy.visitOperationPaidCount = 0;
    }
    if (typeof s.economy.visitOperationEarnedRm !== 'number') {
      s.economy.visitOperationEarnedRm = 0;
    }
    if (typeof s.economy.firstVisitPayoutNotified !== 'boolean') {
      s.economy.firstVisitPayoutNotified = s.economy.visitOperationPaidCount > 0;
    }
  }
  if (!s.bius) {
    s.bius = createDefaultBiusState(s.scenarioId);
  } else {
    const defBius = createDefaultBiusState(s.scenarioId);
    const hydratedCount =
      typeof s.bius.deploymentCount === 'number'
        ? s.bius.deploymentCount
        : typeof s.bius.operationCounter === 'number'
          ? s.bius.operationCounter
          : 0;
    s.bius = {
      ...defBius,
      ...s.bius,
      deploymentCount: hydratedCount,
      minuteSamples: Array.isArray(s.bius.minuteSamples) ? s.bius.minuteSamples : [],
      completedOperationIds: Array.isArray(s.bius.completedOperationIds) ? s.bius.completedOperationIds : [],
      appliedOperationIds: Array.isArray(s.bius.appliedOperationIds) ? s.bius.appliedOperationIds : [],
      districtBenefits: Array.isArray(s.bius.districtBenefits) ? s.bius.districtBenefits : [],
    };
    if (s.bius.activeOperation && !s.bius.activeOperation.musicSet) {
      const order =
        s.bius.activeOperation.deploymentOrder ?? Math.max(1, hydratedCount);
      s.bius.activeOperation.deploymentOrder = order;
      s.bius.activeOperation.musicSet =
        s.bius.activeOperation.operationId === 'op_tutorial_bius'
          ? 'main'
          : getBiusMusicSetForDeploymentOrder(order);
    }
  }
  if (s.campaign === undefined) {
    s.campaign = null;
  } else if (s.campaign) {
    if (!Array.isArray(s.campaign.incidents)) s.campaign.incidents = [];
    if (!Array.isArray(s.campaign.dailyRecords)) s.campaign.dailyRecords = [];
    if (!Array.isArray(s.campaign.overnightAppliedDays)) s.campaign.overnightAppliedDays = [];
    if (s.campaign.certificatePlayerName === undefined) s.campaign.certificatePlayerName = '';
  }
  for (const room of s.rooms) {
    if (room.activeUsedCombined === undefined) room.activeUsedCombined = false;
    if (room.secondaryPatientId === undefined) room.secondaryPatientId = null;
    if (room.secondaryProgressTicks === undefined) room.secondaryProgressTicks = 0;
    if (room.secondaryDurationTicks === undefined) room.secondaryDurationTicks = 0;
    if (room.secondaryFixtureId === undefined) room.secondaryFixtureId = null;
  }
  for (const p of s.patients) {
    if (!Array.isArray(p.maladies) || p.maladies.length === 0) {
      p.maladies = getDefaultPatientMaladies(s.seed, p.id);
    }
    if (!Array.isArray(p.treatmentReqs)) {
      const done = p.outcome === 'completed';
      p.treatmentReqs = p.maladies.map((m) => ({ malady: m, completed: done }));
    }
    if (!Array.isArray(p.activeTreatmentMaladies)) {
      p.activeTreatmentMaladies = [];
    }
    if (!p.treatmentRouteMode) {
      p.treatmentRouteMode = p.maladies.length >= 2 ? 'sequential' : 'single';
    }
    if (p.treatmentNotice === undefined) {
      p.treatmentNotice = p.maladies.length >= 2 ? 'Rawatan berperingkat' : null;
    }
    if (p.visitFeePaid === undefined) {
      // Pre-update completed visits remain false so shift closing honours the legacy grant rate;
      // future visits completed after reload will pay Bayaran Operasi PKD once and set this true.
      p.visitFeePaid = false;
    }
  }
  for (const fix of s.fixtures) {
    if (fix.stock === undefined) {
      const defaults = initFixtureStockFields(fix.kind);
      if (defaults.stock !== undefined) {
        fix.stock = defaults.stock;
        fix.maxStock = defaults.maxStock;
        fix.totalUses = defaults.totalUses ?? 0;
        fix.totalRevenue = defaults.totalRevenue ?? 0;
      }
    }
  }
  ensureDialoguePersistentState(s);
  return s;
}

export function deserializeSimState(json: string): SavePayload | null {
  try {
    const parsed = JSON.parse(json) as Partial<SavePayload>;
    if (!parsed || parsed.saveVersion !== SAVE_VERSION || !parsed.state) {
      return null;
    }
    const s = parsed.state;
    if (
      typeof s.seed !== 'number' ||
      typeof s.tick !== 'number' ||
      !Array.isArray(s.tiles) ||
      !Array.isArray(s.rooms) ||
      !Array.isArray(s.staff) ||
      !Array.isArray(s.patients) ||
      !Array.isArray(s.ledger)
    ) {
      return null;
    }
    hydrateLegacySaveState(s);
    return parsed as SavePayload;
  } catch {
    return null;
  }
}

export function saveAutosaveToStorage(state: SimState): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(AUTOSAVE_STORAGE_KEY, serializeSimState(state));
    return true;
  } catch {
    return false;
  }
}

export function loadAutosaveFromStorage(): SavePayload | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(AUTOSAVE_STORAGE_KEY);
    if (!raw) return null;
    return deserializeSimState(raw);
  } catch {
    return null;
  }
}

export function hasAutosaveInStorage(): boolean {
  return loadAutosaveFromStorage() !== null;
}

export function clearAutosaveInStorage(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(AUTOSAVE_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}
