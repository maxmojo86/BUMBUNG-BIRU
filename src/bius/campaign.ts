import {
  SHIFT_END_MINUTE,
  SHIFT_START_MINUTE,
  TARGET_COMPLETED_VISITS,
  TICKS_PER_GAME_MINUTE,
  WINDDOWN_MINUTES,
} from '../sim/data';
import type { SimState } from '../sim/types';
import { MONSTER_DOSSIER_BY_ID } from './dossier';
import type {
  CampaignHoursConfig,
  CampaignIncident,
  CampaignScoreBreakdown,
  CampaignState,
  DailyCloseRecord,
  FrozenCampaignResult,
  KaijuId,
} from './types';

export const WAVE_RULES_VERSION = 'K5H-W1.0';
export const CAMPAIGN_DAY_NAMES = ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat'] as const;

export const DEFAULT_CAMPAIGN_HOURS: CampaignHoursConfig = {
  shiftStartMinute: SHIFT_START_MINUTE, // 480 (08:00)
  intakeEndMinute: SHIFT_END_MINUTE, // 720 (12:00)
  winddownMinutes: WINDDOWN_MINUTES, // 20 (12:20 close)
};

export function getDayLengthMinutes(hours: CampaignHoursConfig = DEFAULT_CAMPAIGN_HOURS): number {
  return hours.intakeEndMinute + hours.winddownMinutes - hours.shiftStartMinute; // 260 min
}

export function getDayNameBm(day: number): string {
  return CAMPAIGN_DAY_NAMES[Math.max(0, Math.min(4, day - 1))] ?? 'Isnin';
}

export function formatDayClockFromMinuteOfDay(
  minuteOfDay: number,
  hours: CampaignHoursConfig = DEFAULT_CAMPAIGN_HOURS
): string {
  const abs = hours.shiftStartMinute + Math.max(0, Math.floor(minuteOfDay));
  const h = Math.floor(abs / 60) % 24;
  const m = abs % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getCurrentCampaignAbsMinute(state: SimState): number {
  const camp = state.campaign;
  const minuteToday = Math.floor(state.tick / TICKS_PER_GAME_MINUTE);
  if (!camp || !camp.active) return minuteToday;
  return camp.cumulativeMinutesBeforeToday + minuteToday;
}

// ---------------------------------------------------------------------------
// Dedicated Isolated Deterministic PRNG for Five-Day Wave Generation
// Clinic actions, animations, frame rate & tactical previews NEVER touch this!
// ---------------------------------------------------------------------------

function hashString32(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function createWaveRng(kodPermainan: number, rulesVersion: string): () => number {
  let a = ((kodPermainan >>> 0) ^ hashString32(rulesVersion)) >>> 0;
  if (a === 0) a = 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ALL_CD_MONSTERS: readonly KaijuId[] = ['dengue', 'pneumonia', 'tuberculosis'];
const ALL_NCD_MONSTERS: readonly KaijuId[] = [
  'hypertension',
  'diabetes_mellitus',
  'asthma',
  'chronic_kidney_disease',
  'hyperlipidaemia',
  'heart_failure',
  'gout',
  'osteoarthritis',
  'gerd',
];
const ALL_12_MONSTERS: readonly KaijuId[] = [...ALL_CD_MONSTERS, ...ALL_NCD_MONSTERS];

const BANDAR_KANGAR_DISTRICTS: readonly string[] = [
  'Sekitar Klinik Kesihatan Bandar Kangar & Dewan Komuniti',
  'Pasar Pagi & Taman Perumahan Bandar Kangar',
  'Deretan Kedai & Kaki Lima Pekan Kangar',
  'Taman Sena & Longkang Utama Bandar Kangar',
  'Medan Niaga & Laluan Masjid Bandar Kangar',
];

const OPERATION_TITLES: Record<KaijuId, string> = {
  dengue: 'Bayang Nyamuk',
  diabetes_mellitus: 'Himpunan Kristal Gula',
  hypertension: 'Tekanan di Kangar',
  asthma: 'Jerebu Lorong Kangar',
  chronic_kidney_disease: 'Tambatan Longkang Utama',
  hyperlipidaemia: 'Lingkaran Ular Plak',
  pneumonia: 'Banjir Rendah Kangar',
  heart_failure: 'Denyutan Pam Tenggelam',
  gout: 'Simpang Kristal Gout',
  osteoarthritis: 'Retakan Jambatan Kangar',
  gerd: 'Percikan Asid Kaki Lima',
  tuberculosis: 'Gema Koridor Kangar',
};

function pickFrom<T>(rng: () => number, items: readonly T[]): T {
  const idx = Math.floor(rng() * items.length);
  return items[Math.max(0, Math.min(items.length - 1, idx))];
}

function shuffleInPlace<T>(rng: () => number, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Deterministically generate the five-day wave schedule from Kod Permainan + waveRulesVersion.
 * Guarantees:
 * - 5 distinct monsters drawn from the 12-monster roster (all 12 reachable across normal codes)
 * - At least 1 CD and at least 1 NCD wave
 * - Manageable opening (Wave 1 alerts Tuesday morning so a well-run clinic opening BIUS on Monday/early Tuesday handles it early!)
 * - Stronger Friday finale (Wave 5)
 * - Zero unavoidable deadline conflicts (non-overlapping, well-spaced windows)
 */
export function generateCampaignWaveSchedule(
  kodPermainan: number,
  rulesVersion: string = WAVE_RULES_VERSION,
  hours: CampaignHoursConfig = DEFAULT_CAMPAIGN_HOURS
): CampaignIncident[] {
  const rng = createWaveRng(kodPermainan, rulesVersion);
  const dayLen = getDayLengthMinutes(hours); // 260m

  // Pick 5 unique monsters guaranteeing >= 1 CD and >= 1 NCD, while keeping every monster reachable!
  const chosen: KaijuId[] = [];
  const cdCount = rng() < 0.55 ? 2 : 1; // 1 or 2 CD waves per week -> balanced ~30% CD / 70% NCD matching 3/12 roster!
  const cdPool = shuffleInPlace(rng, [...ALL_CD_MONSTERS]);
  const ncdPool = shuffleInPlace(rng, [...ALL_NCD_MONSTERS]);

  for (let i = 0; i < cdCount; i++) chosen.push(cdPool[i]);
  for (let i = 0; i < 5 - cdCount; i++) chosen.push(ncdPool[i]);
  shuffleInPlace(rng, chosen);

  // Ensure manageable opening on Wave 1 (swap out heavy multi-echo/finale if needed while still keeping every monster reachable across slots 1..5)
  // Actually ALL 12 monsters have readable base patterns, and shuffling guarantees uniform reachability across all 5 slots!
  // Let's keep all 12 eligible and simply ensure Wave 5 is flagged as the stronger Friday finale!
  void ALL_12_MONSTERS;

  // Non-overlapping 5-wave timetable across Days 2..5 (Monday builds surplus -> opens BIUS early!)
  // Day 1 = abs 0..259, Day 2 = 260..519, Day 3 = 520..779, Day 4 = 780..1039, Day 5 = 1040..1299
  interface WaveSlotSpec {
    waveNumber: number;
    alertDay: number;
    alertMinBase: number;
    escDay: number;
    escMinBase: number;
    deadDay: number;
    deadMinBase: number;
    isFridayFinale: boolean;
  }

  const slots: readonly WaveSlotSpec[] = [
    // Wave 1 (Selasa pagi): manageable opening; gives Monday + early Tuesday to open BIUS and deploy EARLY!
    { waveNumber: 1, alertDay: 2, alertMinBase: 20, escDay: 2, escMinBase: 115, deadDay: 2, deadMinBase: 210, isFridayFinale: false },
    // Wave 2 (Rabu pagi): mid-week pressure
    { waveNumber: 2, alertDay: 3, alertMinBase: 15, escDay: 3, escMinBase: 95, deadDay: 3, deadMinBase: 180, isFridayFinale: false },
    // Wave 3 (Rabu lewat -> Khamis awal): bridges Wednesday afternoon into Thursday morning
    { waveNumber: 3, alertDay: 3, alertMinBase: 205, escDay: 4, escMinBase: 30, deadDay: 4, deadMinBase: 100, isFridayFinale: false },
    // Wave 4 (Khamis lewat): finishes cleanly before Friday finale
    { waveNumber: 4, alertDay: 4, alertMinBase: 122, escDay: 4, escMinBase: 182, deadDay: 4, deadMinBase: 238, isFridayFinale: false },
    // Wave 5 (Jumaat kemuncak): stronger Friday operation
    { waveNumber: 5, alertDay: 5, alertMinBase: 28, escDay: 5, escMinBase: 125, deadDay: 5, deadMinBase: 235, isFridayFinale: true },
  ];

  const usedDistricts = shuffleInPlace(rng, [...BANDAR_KANGAR_DISTRICTS]);
  let prevDeadlineAbs = 0;

  return slots.map((slot, idx) => {
    const monsterId = chosen[idx];
    const dossier = MONSTER_DOSSIER_BY_ID[monsterId];
    const jitter = Math.floor(rng() * 13) - 6; // -6..+6 min deterministic timing variation
    const clampMin = (m: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, m));

    const rawAlertMinute = clampMin(slot.alertMinBase + jitter, 5, 220);
    const alertAbsMinute = Math.max(
      prevDeadlineAbs > 0 ? prevDeadlineAbs + 5 : 0,
      (slot.alertDay - 1) * dayLen + rawAlertMinute
    );
    const finalAlertDay = Math.floor(alertAbsMinute / dayLen) + 1;
    const alertMinuteOfDay = alertAbsMinute % dayLen;

    const escalationMinuteOfDay = clampMin(slot.escMinBase + Math.round(jitter * 0.5), 15, 225);
    const escalationAbsMinute = Math.max(
      alertAbsMinute + 45,
      (slot.escDay - 1) * dayLen + escalationMinuteOfDay
    );

    const deadlineMinuteOfDay = clampMin(slot.deadMinBase + Math.round(jitter * 0.3), 55, 242);
    const deadlineAbsMinute = Math.max(
      escalationAbsMinute + 45,
      (slot.deadDay - 1) * dayLen + deadlineMinuteOfDay
    );
    prevDeadlineAbs = deadlineAbsMinute;

    const finalEscDay = Math.floor(escalationAbsMinute / dayLen) + 1;
    const finalEscMin = escalationAbsMinute % dayLen;
    const finalDeadDay = Math.floor(deadlineAbsMinute / dayLen) + 1;
    const finalDeadMin = deadlineAbsMinute % dayLen;

    const mapVariant = Math.floor(rng() * 3); // 0, 1, or 2
    const targetShiftOffset = Math.floor(rng() * 3) - 1; // -1, 0, or +1
    const districtArea = usedDistricts[idx % usedDistricts.length] ?? pickFrom(rng, BANDAR_KANGAR_DISTRICTS);
    const infectiousMission = dossier.category === 'CD';

    return {
      incidentId: `inc_${kodPermainan}_w${slot.waveNumber}_${monsterId}`,
      waveNumber: slot.waveNumber,
      monsterId,
      monsterNameBm: dossier.nameBm,
      monsterTitleEn: `${dossier.nameEn} — ${dossier.titleEn}`,
      category: dossier.category,
      infectiousMission,
      operationTitle: slot.isFridayFinale
        ? `${OPERATION_TITLES[monsterId]} (Kemuncak Jumaat)`
        : OPERATION_TITLES[monsterId],
      districtArea,
      mapVariant,
      targetShiftOffset,
      isFridayFinale: slot.isFridayFinale,
      alertDay: finalAlertDay,
      alertMinuteOfDay,
      alertAbsMinute,
      escalationDay: finalEscDay,
      escalationMinuteOfDay: finalEscMin,
      escalationAbsMinute,
      deadlineDay: finalDeadDay,
      deadlineMinuteOfDay: finalDeadMin,
      deadlineAbsMinute,
      baseWarningBm: dossier.basePatternBm,
      escalationWarningBm: dossier.escalationPatternBm,
      status: 'scheduled',
      deployedAtAbsMinute: null,
      deployedEscalated: false,
      resolvedAtAbsMinute: null,
      outcome: null,
      deadlinePenaltyApplied: false,
      rewardSettled: false,
    };
  });
}

export function createInitialCampaignState(
  kodPermainan: number,
  hours: CampaignHoursConfig = DEFAULT_CAMPAIGN_HOURS
): CampaignState {
  return {
    active: true,
    kodPermainan,
    waveRulesVersion: WAVE_RULES_VERSION,
    hours: { ...hours },
    currentDay: 1,
    totalDays: 5,
    cumulativeMinutesBeforeToday: 0,
    dayClosed: false,
    campaignEnded: false,
    campaignFailed: false,
    failureReason: null,
    clinicIntegrityPct: 100,
    districtConditionPct: 100,
    peakRollingSurplusPerMin: 0,
    incidents: generateCampaignWaveSchedule(kodPermainan, WAVE_RULES_VERSION, hours),
    dailyRecords: [],
    overnightAppliedDays: [],
    frozenResult: null,
    certificatePlayerName: '',
  };
}

// ---------------------------------------------------------------------------
// Normalised & Capped Weekly Campaign Scoring (max 1,000 pts)
// Ensures no Kod Permainan scores higher simply by offering more targets!
// ---------------------------------------------------------------------------

export function computeCampaignScoreBreakdown(state: SimState): CampaignScoreBreakdown {
  const camp = state.campaign;
  if (!camp) {
    return {
      clinicService: 0,
      districtProtection: 0,
      cdOutcomes: 0,
      ncdOutcomes: 0,
      earlyContainment: 0,
      financialStewardship: 0,
      totalScore: 0,
      grade: 'D',
    };
  }

  // 1. Clinic Service (max 250): average daily completion ratio + wait efficiency
  const records: DailyCloseRecord[] = [...camp.dailyRecords];
  // Include live in-progress day if not yet recorded
  const todayRecorded = records.some((r) => r.day === camp.currentDay);
  if (!todayRecorded) {
    const completedToday = state.patients.filter((p) => p.outcome === 'completed').length;
    const waits = state.patients
      .filter((p) => p.outcome === 'completed' || p.outcome === 'referred')
      .map((p) => p.totalWaitTicks / TICKS_PER_GAME_MINUTE)
      .sort((a, b) => a - b);
    const medWait = waits.length > 0 ? waits[Math.floor(waits.length / 2)] : 0;
    records.push({
      day: camp.currentDay,
      dayNameBm: getDayNameBm(camp.currentDay),
      completedVisits: completedToday,
      referredVisits: 0,
      leftCount: 0,
      unresolvedCount: 0,
      medianWaitMinutes: Number(medWait.toFixed(1)),
      averageWaitMinutes: Number(medWait.toFixed(1)),
      endingCashRm: state.cash,
      rollingSurplusPerMin: state.bius.rollingSurplusPerMin,
      districtConditionPct: camp.districtConditionPct,
      clinicIntegrityPct: camp.clinicIntegrityPct,
      wavesResolvedToday: 0,
      wavesMissedToday: 0,
      settled: false,
    });
  }

  const dayCount = Math.max(1, records.length);
  const avgVisitRatio =
    records.reduce((acc, r) => acc + Math.min(1, r.completedVisits / TARGET_COMPLETED_VISITS), 0) /
    dayCount;
  const avgMedianWait = records.reduce((acc, r) => acc + r.medianWaitMinutes, 0) / dayCount;
  const waitScoreFactor =
    avgMedianWait <= 20 ? 1 : Math.max(0, 1 - (avgMedianWait - 20) / 25);
  const clinicService = Math.min(250, Math.round(avgVisitRatio * 150 + waitScoreFactor * 100));

  // 2. District Protection (max 200): final district condition & clinic integrity
  const districtProtection = Math.min(
    200,
    Math.round((camp.districtConditionPct / 100) * 120 + (camp.clinicIntegrityPct / 100) * 80)
  );

  // 3 & 4. CD Outcomes (max 150) & NCD Outcomes (max 150) — strictly normalised by wave count!
  const outcomeValue = (inc: CampaignIncident): number => {
    if (inc.outcome === 'victory') return 1.0;
    if (inc.outcome === 'partial') return 0.55;
    return 0;
  };
  const cdWaves = camp.incidents.filter((i) => i.category === 'CD');
  const ncdWaves = camp.incidents.filter((i) => i.category === 'NCD');

  const cdRatio =
    cdWaves.length > 0
      ? cdWaves.reduce((acc, i) => acc + outcomeValue(i), 0) / cdWaves.length
      : 0;
  const ncdRatio =
    ncdWaves.length > 0
      ? ncdWaves.reduce((acc, i) => acc + outcomeValue(i), 0) / ncdWaves.length
      : 0;

  const cdOutcomes = Math.min(150, Math.round(cdRatio * 150));
  const ncdOutcomes = Math.min(150, Math.round(ncdRatio * 150));

  // 5. Early Containment (max 150) — normalised by total wave count!
  const earlyResolved = camp.incidents.filter(
    (i) => i.status === 'resolved_early' && i.outcome === 'victory'
  ).length;
  const earlyContainment = Math.min(
    150,
    Math.round((earlyResolved / Math.max(1, camp.incidents.length)) * 150)
  );

  // 6. Financial Stewardship (max 100) — operating surplus achievement + closing cash
  const surplusNorm = Math.min(
    1,
    Math.max(0, camp.peakRollingSurplusPerMin / Math.max(1, state.bius.thresholdRmPerMin))
  );
  const cashNorm = Math.min(1, Math.max(0, state.cash / 3000));
  const financialStewardship = Math.min(100, Math.round(surplusNorm * 55 + cashNorm * 45));

  const totalScore = Math.min(
    1000,
    clinicService +
      districtProtection +
      cdOutcomes +
      ncdOutcomes +
      earlyContainment +
      financialStewardship
  );

  const grade: CampaignScoreBreakdown['grade'] =
    totalScore >= 880
      ? 'S'
      : totalScore >= 760
        ? 'A'
        : totalScore >= 640
          ? 'B'
          : totalScore >= 500
            ? 'C'
            : 'D';

  return {
    clinicService,
    districtProtection,
    cdOutcomes,
    ncdOutcomes,
    earlyContainment,
    financialStewardship,
    totalScore,
    grade,
  };
}

export function buildFrozenCampaignResult(state: SimState): FrozenCampaignResult {
  const camp = state.campaign!;
  const breakdown = computeCampaignScoreBreakdown(state);
  const now = new Date();
  const completionDateDisplay = now.toLocaleDateString('ms-MY', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const totalCompletedVisits = camp.dailyRecords.reduce((a, r) => a + r.completedVisits, 0);
  const avgMedianWait =
    camp.dailyRecords.length > 0
      ? Number(
          (
            camp.dailyRecords.reduce((a, r) => a + r.medianWaitMinutes, 0) /
            camp.dailyRecords.length
          ).toFixed(1)
        )
      : 0;

  const wavesHandledEarly = camp.incidents.filter((i) => i.status === 'resolved_early').length;
  const wavesHandledLate = camp.incidents.filter(
    (i) => i.status === 'resolved_late' || i.status === 'partial'
  ).length;
  const wavesMissed = camp.incidents.filter(
    (i) => i.status === 'missed' || i.status === 'failed'
  ).length;

  const openedDay = state.bius.facilityOpenedDay ?? state.bius.qualifiedDay ?? null;
  const openedClock = state.bius.facilityOpenedClockText ?? state.bius.qualifiedClockText ?? null;

  return {
    frozenAtIso: now.toISOString(),
    completionDateDisplay,
    kodPermainan: camp.kodPermainan,
    waveRulesVersion: camp.waveRulesVersion,
    clinicName: 'Klinik Kesihatan Bandar Kangar',
    locationLabel: 'Bandar Kangar, Perlis',
    survived: !camp.campaignFailed,
    failureReason: camp.failureReason,
    biusOpenedDay: openedDay,
    biusOpenedDayName: openedDay ? getDayNameBm(openedDay) : null,
    biusOpenedClockText: openedClock,
    totalCompletedVisits,
    averageMedianWaitMinutes: avgMedianWait,
    finalCashRm: state.cash,
    finalDistrictConditionPct: camp.districtConditionPct,
    finalClinicIntegrityPct: camp.clinicIntegrityPct,
    wavesHandledEarly,
    wavesHandledLate,
    wavesMissed,
    totalWaves: camp.incidents.length,
    breakdown,
  };
}

export function getTomorrowForecastIncidents(camp: CampaignState): CampaignIncident[] {
  const nextDay = camp.currentDay + 1;
  if (nextDay > camp.totalDays) return [];
  return camp.incidents.filter(
    (i) =>
      i.alertDay === nextDay ||
      i.escalationDay === nextDay ||
      i.deadlineDay === nextDay
  );
}
