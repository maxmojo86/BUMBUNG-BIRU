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
  shortAction: string;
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
      title: 'Hujan Lebat',
      shortAction: 'Ketik "Hujan Lebat · Lap Air"',
      objective: 'Tekan "Lap Air" di bawah bar atas untuk bersihkan laluan bertakung.',
      hint: 'Laluan bertakung melambatkan pergerakan pesakit.',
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
      title: 'Kawalan Masa',
      shortAction: 'Cuba Jeda atau tukar kelajuan 2× / 4×',
      objective: 'Tekan butang Jeda atau kelajuan 2× / 4× di bar atas.',
      hint: 'Tekan Space pada papan kekunci untuk jeda bila-bila masa.',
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
      title: 'Semak Kaunter Daftar',
      shortAction: 'Ketik Kaunter Daftar pada peta',
      objective: 'Pastikan mod Pilih aktif, kemudian ketik bilik Kaunter Daftar pada peta.',
      hint: 'Lihat giliran menunggu dan status staf dalam panel pemeriksa.',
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
      title: 'Ikuti Pesakit',
      shortAction: 'Ketik pesakit untuk lihat laluan rawatan',
      objective: 'Ketik mana-mana pesakit pada peta untuk semak stesen dan masa menunggu.',
      hint: 'Panel pemeriksa memaparkan stesen semasa dan kesabaran pesakit.',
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
      title: 'Bina Bilik Rawatan ke-2',
      shortAction: 'Bina → Bilik (Rawatan), seret 3×3 di Sayap Kosong',
      objective: 'Buka "Bina → Bilik", pilih Rawatan dan seret sekurang-kurangnya 3×3 petak di Sayap Kosong.',
      hint: 'Gunakan Batal di atas bar bawah jika mahu berhenti membina.',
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
      title: 'Pasang Pintu',
      shortAction: `Bina → Pintu, ketik dinding ${builtSecondConsult.name}`,
      objective: `Buka "Bina → Pintu" dan ketik dinding ${builtSecondConsult.name} yang menghadap koridor.`,
      hint: 'Pintu menyambungkan bilik baharu ke laluan pesakit.',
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
      title: 'Pasang Perabot Wajib',
      shortAction: `Bina → Perabot: Meja MO & Katil (${missing.length} lagi)`,
      objective: `Buka "Bina → Perabot", kemudian letakkan Meja MO dan Katil Periksa dalam ${builtSecondConsult.name} (${missing.length} lagi).`,
      hint: 'Ketik butang Putar (atau tekan R) di atas bar bawah untuk memutar perabot.',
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
      title: 'Lantik MO Gantian',
      shortAction: `Urus → Staf & Gantian: lantik MO untuk ${builtSecondConsult.name}`,
      objective: `Buka "Urus → Staf & Gantian", lantik Dr. Nadia dan tugaskan beliau ke ${builtSecondConsult.name}.`,
      hint: 'Giliran Bilik Rawatan akan terbahagi secara automatik sebaik sahaja bilik beroperasi.',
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
      title: 'Lap Laluan Bertakung',
      shortAction: 'Ketik "Hujan Lebat · Lap Air"',
      objective: 'Tekan "Lap Air" di bawah bar atas untuk kerah Pekerja Am.',
      hint: 'Laluan bertakung melambatkan pergerakan pesakit.',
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
    title: 'Tamatkan Syif (12:00)',
    shortAction: !requirements.servedOnePatient
      ? 'Tunggu 1 pesakit selesai & teruskan hingga 12:00'
      : 'Kekalkan operasi klinik hingga 12:00',
    objective: !requirements.servedOnePatient
      ? 'Tunggu pesakit pertama selesai dan teruskan operasi hingga 12:00.'
      : 'Kekalkan klinik beroperasi hingga 12:00 (guna 2× / 4× jika mahu).',
    hint: 'Semak pecahan hasil dan Lebihan Operasi di "Urus → Program & Hasil".',
    uiHighlight: 'none',
    highlightRoomId: null,
    highlightFloodedTiles: hasFloodedTiles,
    queueBalanceNote,
    requirements,
  };
}
