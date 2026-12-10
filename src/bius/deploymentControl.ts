import { getCurrentCampaignAbsMinute } from './campaign';
import { getDeployableClinicStaff } from './economy';
import type { CampaignIncident } from './types';
import type { SimState, StaffMember } from '../sim/types';

export type KerahBiusButtonState =
  | 'locked'
  | 'no_wave'
  | 'insufficient_staff'
  | 'deploying'
  | 'ready';

export interface KerahBiusDerivedState {
  isCampaign: boolean;
  status: KerahBiusButtonState;
  canClick: boolean;
  actionLabel: string;
  statusText: string;
  activeIncident: CampaignIncident | null;
  activeIncidents: CampaignIncident[];
  remainingMinutes: number;
  remainingTimeLabel: string;
  isEscalated: boolean;
  deployableStaff: StaffMember[];
  validSelectedStaffIds: string[];
  hasValidSquad: boolean;
  waveSummaryLabel: string;
}

export function formatRemainingInGameTime(minutesRemaining: number): string {
  const mins = Math.max(0, Math.ceil(minutesRemaining));
  if (mins <= 0) return '< 1 min';
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hours}j ${rem}m` : `${hours}j`;
}

/**
 * Returns all currently actionable campaign incidents (alerted or escalated and strictly before deadline).
 * Always reads live SimState (never memoized on mutable object identity).
 */
export function getActionableCampaignIncidents(state: SimState): CampaignIncident[] {
  const camp = state.campaign;
  if (!camp || !camp.active || camp.campaignEnded) return [];
  const absMin = getCurrentCampaignAbsMinute(state);
  return camp.incidents
    .filter(
      (inc) =>
        (inc.status === 'alerted' || inc.status === 'escalated') &&
        !inc.deadlinePenaltyApplied &&
        absMin < inc.deadlineAbsMinute
    )
    .sort((a, b) => {
      const aEsc = a.status === 'escalated' || absMin >= a.escalationAbsMinute ? 0 : 1;
      const bEsc = b.status === 'escalated' || absMin >= b.escalationAbsMinute ? 0 : 1;
      if (aEsc !== bEsc) return aEsc - bEsc;
      return a.deadlineAbsMinute - b.deadlineAbsMinute;
    });
}

export function getSuggestedBiusSquadIds(state: SimState): string[] {
  const deployable = getDeployableClinicStaff(state);
  const preferredRoles = ['mo', 'general', 'nurse', 'clerk', 'pharmacist'];
  const picked: string[] = [];
  for (const role of preferredRoles) {
    const candidate = deployable.find((s) => s.role === role && !picked.includes(s.id));
    if (candidate) picked.push(candidate.id);
    if (picked.length === 3) break;
  }
  if (picked.length < 3) {
    for (const s of deployable) {
      if (!picked.includes(s.id)) picked.push(s.id);
      if (picked.length === 3) break;
    }
  }
  return picked;
}

export function deriveKerahBiusState(
  state: SimState,
  selectedSquadIds: string[],
  isDeploying: boolean
): KerahBiusDerivedState {
  const isCampaign = Boolean(state.campaign?.active);
  const deployableStaff = getDeployableClinicStaff(state);
  const deployableIdSet = new Set(deployableStaff.map((s) => s.id));
  const validSelectedStaffIds = Array.from(new Set(selectedSquadIds)).filter((id) =>
    deployableIdSet.has(id)
  );
  const hasValidSquad = validSelectedStaffIds.length === 3;

  const activeIncidents = getActionableCampaignIncidents(state);
  const activeIncident = activeIncidents[0] ?? null;
  const absMin = getCurrentCampaignAbsMinute(state);
  const remainingMinutes = activeIncident
    ? Math.max(0, activeIncident.deadlineAbsMinute - absMin)
    : 0;
  const remainingTimeLabel = activeIncident ? formatRemainingInGameTime(remainingMinutes) : '';
  const isEscalated = Boolean(
    activeIncident &&
      (activeIncident.status === 'escalated' || absMin >= activeIncident.escalationAbsMinute)
  );

  const waveSummaryLabel = activeIncident
    ? `${activeIncident.monsterNameBm} · ${remainingTimeLabel}`
    : !state.bius.facilityUnlocked
      ? 'BIUS belum dibuka.'
      : 'Tiada gelombang aktif.';

  if (isDeploying || Boolean(state.bius.activeOperation)) {
    return {
      isCampaign,
      status: 'deploying',
      canClick: false,
      actionLabel: 'Sedang dikerah…',
      statusText: 'Sedang dikerah…',
      activeIncident,
      activeIncidents,
      remainingMinutes,
      remainingTimeLabel,
      isEscalated,
      deployableStaff,
      validSelectedStaffIds,
      hasValidSquad,
      waveSummaryLabel,
    };
  }

  if (!state.bius.facilityUnlocked) {
    return {
      isCampaign,
      status: 'locked',
      canClick: false,
      actionLabel: 'Kerah BIUS',
      statusText: 'BIUS belum dibuka.',
      activeIncident,
      activeIncidents,
      remainingMinutes,
      remainingTimeLabel,
      isEscalated,
      deployableStaff,
      validSelectedStaffIds,
      hasValidSquad,
      waveSummaryLabel,
    };
  }

  if (!activeIncident || state.shiftEnded) {
    return {
      isCampaign,
      status: 'no_wave',
      canClick: false,
      actionLabel: 'Kerah BIUS',
      statusText: 'Tiada gelombang aktif.',
      activeIncident: null,
      activeIncidents: [],
      remainingMinutes: 0,
      remainingTimeLabel: '',
      isEscalated: false,
      deployableStaff,
      validSelectedStaffIds,
      hasValidSquad,
      waveSummaryLabel: 'Tiada gelombang aktif.',
    };
  }

  if (deployableStaff.length < 3) {
    return {
      isCampaign,
      status: 'insufficient_staff',
      canClick: false,
      actionLabel: 'Kerah BIUS',
      statusText: 'Perlu 3 staf tersedia.',
      activeIncident,
      activeIncidents,
      remainingMinutes,
      remainingTimeLabel,
      isEscalated,
      deployableStaff,
      validSelectedStaffIds,
      hasValidSquad,
      waveSummaryLabel,
    };
  }

  return {
    isCampaign,
    status: 'ready',
    canClick: true,
    actionLabel: 'Kerah BIUS',
    statusText: `${activeIncident.monsterNameBm} · ${remainingTimeLabel}`,
    activeIncident,
    activeIncidents,
    remainingMinutes,
    remainingTimeLabel,
    isEscalated,
    deployableStaff,
    validSelectedStaffIds,
    hasValidSquad,
    waveSummaryLabel,
  };
}
