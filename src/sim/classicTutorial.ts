import { evaluateRoomReadiness } from './mapBuilder';
import { SimState } from './types';

export const CLASSIC_TUTORIAL_SEED = 202601;
export const CLASSIC_TUTORIAL_STARTING_CASH = 5200;

export type ClassicTutorialStepId =
  | 'speed_control'
  | 'inspect_daftar'
  | 'follow_patient'
  | 'build_consult_room'
  | 'install_consult_door'
  | 'furnish_consult_room'
  | 'hire_and_staff_mo'
  | 'clear_rain'
  | 'finish_shift';

export type TutorialUiHighlight =
  | 'none'
  | 'speed'
  | 'build_room'
  | 'place_door'
  | 'place_fixture'
  | 'staff'
  | 'mop';

export interface ClassicTutorialTracker {
  toggledSpeed: boolean;
  inspectedDaftar: boolean;
  inspectedPatient: boolean;
  dispatchedMop: boolean;
}

export interface ClassicCompletionRequirements {
  servedOnePatient: boolean;
  completedVisitsCount: number;
  secondConsultOperational: boolean;
  clinicOperationalAtClose: boolean;
  allMet: boolean;
}

export interface ClassicTutorialStepView {
  id: ClassicTutorialStepId;
  stepNumber: number;
  totalSteps: number;
  title: string;
  objective: string;
  hint: string;
  uiHighlight: TutorialUiHighlight;
  highlightRoomId: string | null;
  highlightFloodedTiles: boolean;
  queueBalanceNote: string | null;
  requirements: ClassicCompletionRequirements;
}

export function createInitialClassicTracker(): ClassicTutorialTracker {
  return {
    toggledSpeed: false,
    inspectedDaftar: false,
    inspectedPatient: false,
    dispatchedMop: false,
  };
}

export function evaluateClassicCompletion(state: SimState): ClassicCompletionRequirements {
  const completedVisitsCount = state.patients.filter((p) => p.outcome === 'completed').length;
  const servedOnePatient = completedVisitsCount >= 1;

  const extraConsultRooms = state.rooms.filter(
    (r) => r.kind === 'consultation' && r.id !== 'room_3'
  );
  const secondConsultOperational = extraConsultRooms.some(
    (r) => evaluateRoomReadiness(state, r).operational
  );

  const hasOperationalCore =
    state.rooms.some((r) => r.kind === 'registration' && evaluateRoomReadiness(state, r).operational) &&
    state.rooms.some((r) => r.kind === 'consultation' && evaluateRoomReadiness(state, r).operational);

  const clinicOperationalAtClose =
    state.shiftEnded && state.cash >= -500 && hasOperationalCore;

  return {
    servedOnePatient,
    completedVisitsCount,
    secondConsultOperational,
    clinicOperationalAtClose,
    allMet: servedOnePatient && secondConsultOperational && clinicOperationalAtClose,
  };
}

export function getPatientWaitingReasonBm(
  state: SimState,
  patientId: string
): { headline: string; detail: string } {
  const p = state.patients.find((pt) => pt.id === patientId);
  if (!p) {
    return { headline: 'Tiada pesakit dipilih', detail: '' };
  }
  if (p.outcome === 'completed') {
    return {
      headline: 'Rawatan selesai — bersedia pulang',
      detail: 'Pesakit telah menyelesaikan semua stesen dan sedang menuju pintu keluar.',
    };
  }
  if (p.outcome === 'referred') {
    return {
      headline: 'Dirujuk ke Hospital Tuanku Fauziah',
      detail: 'Kes memerlukan pemerhatian lanjut atau rujukan hospital.',
    };
  }
  if (p.outcome === 'left') {
    return {
      headline: 'Pulang awal kerana menunggu terlalu lama',
      detail: 'Tambahkan bilik rawatan atau staf supaya giliran bergerak lebih pantas.',
    };
  }
  if (p.state === 'exiting' || p.state === 'finished') {
    return {
      headline: 'Sedang meninggalkan klinik',
      detail: 'Urusan pesakit di klinik telah selesai.',
    };
  }

  const nextService = p.route[p.routeIndex];
  const serviceNameMap: Record<string, string> = {
    registration: 'Kaunter Daftar',
    vitals: 'Bilik Saringan (Tanda Vital)',
    screening: 'Bilik Saringan',
    consultation: 'Bilik Rawatan (MO)',
    pharmacy: 'Farmasi',
    observation: 'Bilik Pemerhatian',
  };
  const targetLabel = nextService ? serviceNameMap[nextService] ?? nextService : 'Discaj';

  if (p.state === 'being_served') {
    return {
      headline: `Sedang dirawat di ${targetLabel}`,
      detail: 'Staf sedang melengkapkan stesen semasa sebelum pesakit beralih ke langkah seterusnya.',
    };
  }
  if (p.state === 'waiting') {
    const targetRoom = p.targetRoomId
      ? state.rooms.find((r) => r.id === p.targetRoomId)
      : null;
    if (targetRoom) {
      const idx = targetRoom.queue.indexOf(p.id);
      const readiness = evaluateRoomReadiness(state, targetRoom);
      if (!readiness.operational) {
        return {
          headline: `Menunggu ${targetRoom.name} beroperasi`,
          detail: readiness.reason ?? 'Bilik sedang menunggu staf atau kelengkapan.',
        };
      }
      return {
        headline: `Menunggu giliran di ${targetRoom.name}`,
        detail:
          idx >= 0
            ? `Kedudukan ke-${idx + 1} dalam giliran. Bilik sedang melayani pesakit terdahulu.`
            : 'Sedang menunggu panggilan staf untuk masuk ke bilik.',
      };
    }
    return {
      headline: `Menunggu slot kosong di ${targetLabel}`,
      detail: 'Klinik akan memanggil pesakit sebaik sahaja stesen tersedia.',
    };
  }
  return {
    headline: `Menuju ke ${targetLabel}`,
    detail: 'Pesakit sedang berjalan melalui koridor ke stesen rawatan seterusnya.',
  };
}

export function evaluateClassicTutorialStep(
  state: SimState,
  tracker: ClassicTutorialTracker
): ClassicTutorialStepView {
  const requirements = evaluateClassicCompletion(state);

  const extraConsultRooms = state.rooms.filter(
    (r) => r.kind === 'consultation' && r.id !== 'room_3'
  );
  const builtSecondConsult = extraConsultRooms[0] ?? null;
  const secondReadiness = builtSecondConsult
    ? evaluateRoomReadiness(state, builtSecondConsult)
    : null;
  const hasDoorOnSecond = Boolean(secondReadiness?.hasDoor);
  const hasFixturesOnSecond = Boolean(
    secondReadiness && secondReadiness.missingFixtures.length === 0
  );
  const secondOperational = requirements.secondConsultOperational;

  const hasFloodedTiles = state.tiles.some((t) => t.flooded);
  const rainDone =
    tracker.dispatchedMop ||
    state.weather.floodCleared ||
    (state.weather.floodTriggered && !hasFloodedTiles);

  // Queue balance feedback once 2nd Bilik Rawatan is open
  const consultRooms = state.rooms.filter((r) => r.kind === 'consultation');
  const queueBalanceNote =
    secondOperational && consultRooms.length >= 2
      ? `Agihan giliran Bilik Rawatan: ${consultRooms
          .map((r) => `${r.name} (${r.queue.length} menunggu, ${r.totalServed} selesai)`)
          .join(' · ')}`
      : null;

  // Automatic catch-up: if later goals are already achieved, advance seamlessly!
  const speedDone = tracker.toggledSpeed || state.tick > 180 || Boolean(builtSecondConsult);
  const daftarDone = tracker.inspectedDaftar || tracker.inspectedPatient || Boolean(builtSecondConsult);
  const followDone =
    tracker.inspectedPatient ||
    requirements.servedOnePatient ||
    Boolean(builtSecondConsult);

  // Priority interrupt during Hujan Lebat once flooded tiles appear so player practices clearing!
  if (hasFloodedTiles && !rainDone && builtSecondConsult && secondOperational) {
    return {
      id: 'clear_rain',
      stepNumber: 6,
      totalSteps: 7,
      title: 'Hujan Lebat: Bersihkan Laluan Bertakung',
      objective: 'Kerah Pekerja Am mengelap air hujan di laluan berbumbung.',
      hint: 'Laluan bertakung melambatkan pesakit. Tekan butang "Kerah Pekerja Am Lap Air" di bar atas untuk mengarahkan Encik Razak mengelap laluan.',
      uiHighlight: 'mop',
      highlightRoomId: null,
      highlightFloodedTiles: true,
      queueBalanceNote,
      requirements,
    };
  }

  if (!speedDone) {
    return {
      id: 'speed_control',
      stepNumber: 1,
      totalSteps: 7,
      title: 'Langkah 1: Kawalan Masa & Jeda',
      objective: 'Cuba tekan Jeda atau lajukan masa (2× / 4×) di bar atas.',
      hint: 'Klinik dibuka pada 08:00. Anda boleh menekan Jeda (Space) semasa membina bilik, atau pilih 2×/4× untuk mempercepat aliran pesakit.',
      uiHighlight: 'speed',
      highlightRoomId: null,
      highlightFloodedTiles: false,
      queueBalanceNote,
      requirements,
    };
  }

  if (!daftarDone) {
    return {
      id: 'inspect_daftar',
      stepNumber: 2,
      totalSteps: 7,
      title: 'Langkah 2: Semak Giliran di Kaunter Daftar',
      objective: 'Klik bilik "Kaunter Daftar" pada peta klinik.',
      hint: 'Setiap pesakit bermula di Kaunter Daftar. Klik bilik Kaunter Daftar (diserlahkan di bahagian bawah kiri) untuk melihat senarai giliran dan status staf.',
      uiHighlight: 'none',
      highlightRoomId: 'room_1',
      highlightFloodedTiles: false,
      queueBalanceNote,
      requirements,
    };
  }

  if (!followDone) {
    return {
      id: 'follow_patient',
      stepNumber: 3,
      totalSteps: 7,
      title: 'Langkah 3: Ikuti Aliran Seorang Pesakit',
      objective: 'Klik mana-mana pesakit di dalam klinik untuk melihat laluan rawatannya.',
      hint: 'Pemeriksa pesakit memaparkan stesen semasa (Daftar → Saringan → Bilik Rawatan → Farmasi/Pemerhatian) serta sebab mereka sedang menunggu.',
      uiHighlight: 'none',
      highlightRoomId: null,
      highlightFloodedTiles: false,
      queueBalanceNote,
      requirements,
    };
  }

  if (!builtSecondConsult) {
    return {
      id: 'build_consult_room',
      stepNumber: 4,
      totalSteps: 7,
      title: 'Langkah 4: Atasi Kesesakan Bilik Rawatan',
      objective: 'Bina "Bilik Rawatan" ke-2 di kawasan Sayap Kosong.',
      hint: 'Klinik hanya ada seorang MO pada permulaan syif. Klik "Bina" di bar bawah, pilih "Bilik Rawatan", kemudian seret petak sekurang-kurangnya 3×3 di kawasan kosong.',
      uiHighlight: 'build_room',
      highlightRoomId: 'room_3',
      highlightFloodedTiles: false,
      queueBalanceNote,
      requirements,
    };
  }

  if (!hasDoorOnSecond) {
    return {
      id: 'install_consult_door',
      stepNumber: 4,
      totalSteps: 7,
      title: 'Langkah 4b: Sambungkan Pintu Bilik Baharu',
      objective: `Pasang pintu masuk pada ${builtSecondConsult.name}.`,
      hint: 'Klik "Pintu" di bar bawah, kemudian klik dinding sempadan bilik baharu yang menghadap koridor supaya pesakit dan doktor dapat masuk.',
      uiHighlight: 'place_door',
      highlightRoomId: builtSecondConsult.id,
      highlightFloodedTiles: false,
      queueBalanceNote,
      requirements,
    };
  }

  if (!hasFixturesOnSecond) {
    const missing = secondReadiness?.missingFixtures ?? [];
    return {
      id: 'furnish_consult_room',
      stepNumber: 4,
      totalSteps: 7,
      title: 'Langkah 4c: Lengkapkan Perabot Bilik Rawatan',
      objective: `Letakkan perabot wajib dalam ${builtSecondConsult.name}: ${missing.join(' & ') || 'Meja MO & Katil Periksa'}.`,
      hint: 'Klik "Perabot" di bar bawah, pilih Meja Doktor (MO) dan Katil Pemeriksaan, kemudian letakkan di dalam bilik baharu (tekan R untuk putar jika perlu).',
      uiHighlight: 'place_fixture',
      highlightRoomId: builtSecondConsult.id,
      highlightFloodedTiles: false,
      queueBalanceNote,
      requirements,
    };
  }

  if (!secondOperational) {
    return {
      id: 'hire_and_staff_mo',
      stepNumber: 5,
      totalSteps: 7,
      title: 'Langkah 5: Lantik MO Gantian (Dr. Nadia)',
      objective: `Buka "Staf", lantik MO gantian (cth. Dr. Nadia) dan tugaskan ke ${builtSecondConsult.name}.`,
      hint: 'Bilik baharu memerlukan seorang Pegawai Perubatan (MO) untuk mula merawat. Sebaik beroperasi, giliran Bilik Rawatan akan terbahagi secara automatik.',
      uiHighlight: 'staff',
      highlightRoomId: builtSecondConsult.id,
      highlightFloodedTiles: false,
      queueBalanceNote,
      requirements,
    };
  }

  if (hasFloodedTiles && !rainDone) {
    return {
      id: 'clear_rain',
      stepNumber: 6,
      totalSteps: 7,
      title: 'Langkah 6: Hujan Lebat — Lap Laluan Bertakung',
      objective: 'Kerah Pekerja Am membersihkan air hujan di laluan berbumbung.',
      hint: 'Tekan butang "Kerah Pekerja Am Lap Air" di bar atas untuk menugaskan Encik Roslan ke petak bertakung yang diserlahkan.',
      uiHighlight: 'mop',
      highlightRoomId: null,
      highlightFloodedTiles: true,
      queueBalanceNote,
      requirements,
    };
  }

  return {
    id: 'finish_shift',
    stepNumber: 7,
    totalSteps: 7,
    title: 'Langkah 7: Tamatkan Syif Isnin (12:00)',
    objective: !requirements.servedOnePatient
      ? 'Tunggu pesakit pertama selesai dirawat dan teruskan syif hingga 12:00.'
      : !state.weather.floodTriggered
        ? 'Pantau giliran, bersedia untuk Hujan Lebat (09:50), dan tamatkan syif pada 12:00.'
        : 'Kekalkan klinik beroperasi hingga 12:00 untuk melengkapkan Classic & membuka tutorial BIUS!',
    hint: 'Anda boleh gunakan kelajuan 2× atau 4× untuk sampai ke laporan tamat syif dengan lebih cepat.',
    uiHighlight: 'none',
    highlightRoomId: null,
    highlightFloodedTiles: hasFloodedTiles,
    queueBalanceNote,
    requirements,
  };
}
