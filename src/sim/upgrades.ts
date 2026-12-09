import { FIXTURE_DEFS } from './data';
import {
  EconomyState,
  Fixture,
  FixtureKind,
  MaladyId,
  RoomKind,
  ScenarioId,
} from './types';

export type UpgradeCategory = 'room_upgrade' | 'specialist' | 'combination' | 'waiting' | 'income';
export type UpgradeEffectKind = 'speed' | 'capacity' | 'patience' | 'recovery' | 'combined' | 'income';

export const EFFECT_TYPE_LABELS: Record<UpgradeEffectKind, string> = {
  speed: 'Masa Rawatan Lebih Singkat',
  capacity: 'Kapasiti Perkhidmatan Tambahan',
  patience: 'Kesabaran Menunggu',
  recovery: 'Pemulihan Kelesuan Staf',
  combined: 'Rawatan Kes Gabungan Serentak',
  income: 'Hasil Tambahan Klinik',
};

export interface UpgradeCatalogueEntry {
  kind: FixtureKind;
  label: string;
  shortLabel: string;
  priceRm: number;
  category: UpgradeCategory;
  effectType: UpgradeEffectKind;
  effectSummary: string;
  targetLabel: string;
  eligibilityText: string;
  operatingCostText: string;
  stockOnPurchase?: number;
  maxStock?: number;
  restockBatch?: number;
  restockCostRm?: number;
  // Specialist or combination malady targeting
  specialistMalady?: MaladyId;
  serviceSaving?: number; // fraction of matching treatment step saved (0.25..0.35)
  combinationPair?: [MaladyId, MaladyId];
  combinationTimeRatio?: number; // ~0.70 of equivalent sequential treatment time
  // Visual cue color on canvas when active
  cueColor: string;
}

export const MALADY_SHORT_NAMES: Record<MaladyId, string> = {
  bayang_tertinggal: 'Bayang Tertinggal',
  otot_onomatopia: 'Otot Onomatopia',
  pipi_belon: 'Pipi Belon',
  sendi_tanah_liat: 'Sendi Tanah Liat',
  demam_piksel: 'Demam Piksel',
  hujan_peribadi: 'Hujan Peribadi',
};

export function canonicalPairKey(a: MaladyId, b: MaladyId): string {
  return a < b ? `${a}__${b}` : `${b}__${a}`;
}

// Minimum service duration floors & stacked reduction cap
export const MAX_STACKED_SPEED_REDUCTION = 0.5; // Cap total time reduction at 50%
export const MIN_SERVICE_TICKS_BY_ROOM: Record<RoomKind, number> = {
  registration: 54, // 1.5 min floor
  screening: 72, // 2.0 min floor
  consultation: 126, // 3.5 min floor
  pharmacy: 64, // ~1.8 min floor
  observation: 180, // 5.0 min floor
  staff_rest: 36,
};

// Consultation timing split:
// Basic examination portion (4.0 min) + Malady-specific portion (5.5 min) = 9.5 min total.
// - Set Pemeriksaan Bersepadu shortens the basic examination portion by 15% (-0.6 min).
// - Specialist equipment shortens the matching treatment step by 28-32% overall (reducing the malady portion).
// - Sequential Kes Gabungan step 2 = brief check (2.5 min) + malady 2 (5.5 min) = 8.0 min -> 17.5 min total.
// - Combination fixture completes BOTH in ~70% of sequential time (~12.25 min) in one equipped session!
export const CONSULT_BASIC_PORTION_MINUTES = 4.0;
export const CONSULT_MALADY_PORTION_MINUTES = 5.5;
export const CONSULT_SEQ_STEP2_BASIC_MINUTES = 2.5;
export const INTEGRATED_EXAM_BASIC_SAVING = 0.15;
export const COMBINED_SESSION_TIME_RATIO = 0.7;

export const FAST_REG_SUSULAN_SAVING = 0.25;
export const VITALS_TROLLEY_ROUTINE_SAVING = 0.2;
export const PREPACK_PHARMACY_SAVING = 0.25;
export const RECLINER_RECOVERY_BOOST = 0.25;

// Waiting area patience modifiers (strictly patience only — 0% effect on service duration!)
export const BACKREST_BENCH_PATIENCE_REDUCTION = 0.18;
export const BACKREST_BENCH_RADIUS_TILES = 5.5;
export const WALL_FAN_PATIENCE_REDUCTION = 0.16;
export const WALL_FAN_RADIUS_TILES = 6.5;
export const WAITING_PATIENCE_MIN_MULTIPLIER = 0.42;

// Vending machine economics
export const VENDING_SELL_PRICE_RM = 12;
export const VENDING_PATIENCE_BOOST = 6;

type RawUpgradeSpec = Omit<UpgradeCatalogueEntry, 'label' | 'shortLabel' | 'priceRm'>;

const RAW_UPGRADE_SPECS: readonly RawUpgradeSpec[] = [
  // 1. ROOM UPGRADES
  {
    kind: 'fast_reg_terminal',
    category: 'room_upgrade',
    effectType: 'speed',
    effectSummary: 'Masa pendaftaran susulan -25%',
    targetLabel: 'Kaunter Daftar',
    eligibilityText: 'Pesakit aliran Susulan apabila kerani bertugas dan terminal boleh dicapai.',
    operatingCostText: 'Tiada kos stok',
    cueColor: '#1D4E9E',
  },
  {
    kind: 'vitals_trolley',
    category: 'room_upgrade',
    effectType: 'speed',
    effectSummary: 'Masa saringan rutin -20%',
    targetLabel: 'Bilik Saringan',
    eligibilityText: 'Tanda vital & saringan rutin (bukan kes segera) apabila jururawat hadir dan troli boleh dicapai.',
    operatingCostText: 'Tiada kos stok',
    cueColor: '#1F6E61',
  },
  {
    kind: 'integrated_exam_set',
    category: 'room_upgrade',
    effectType: 'speed',
    effectSummary: 'Bahagian pemeriksaan asas -15%',
    targetLabel: 'Bilik Rawatan MO',
    eligibilityText: 'Semua rundingan MO; boleh digabung dengan peralatan pakar (had potongan 50%).',
    operatingCostText: 'Tiada kos stok',
    cueColor: '#2563A8',
  },
  {
    kind: 'prepack_med_rack',
    category: 'room_upgrade',
    effectType: 'speed',
    effectSummary: 'Masa serahan farmasi -25%',
    targetLabel: 'Farmasi',
    eligibilityText: 'Serahan ubat apabila pek tersedia; guna 1 pek setiap lawatan dan berundur ke serahan biasa jika habis.',
    operatingCostText: 'RM 60 / 10 pek (termasuk 8 pek awal)',
    stockOnPurchase: 8,
    maxStock: 20,
    restockBatch: 10,
    restockCostRm: 60,
    cueColor: '#2E6AB8',
  },
  {
    kind: 'extra_obs_chair',
    category: 'room_upgrade',
    effectType: 'capacity',
    effectSummary: 'Kapasiti +1 tempat pemerhatian',
    targetLabel: 'Bilik Pemerhatian',
    eligibilityText: 'Membolehkan 2 pesakit dipantau serentak dengan pemasa berasingan apabila jururawat/MO hadir.',
    operatingCostText: 'Kos bekalan biasa setiap lawatan',
    cueColor: '#B86E2B',
  },
  {
    kind: 'recliner_chair',
    category: 'room_upgrade',
    effectType: 'recovery',
    effectSummary: 'Pemulihan lesu staf +25%',
    targetLabel: 'Bilik Rehat Staf',
    eligibilityText: 'Staf yang berehat di Bilik Rehat pulih lebih cepat dan kembali bertugas lebih awal.',
    operatingCostText: 'Tiada kos stok',
    cueColor: '#5B7A47',
  },

  // 2. WAITING AREA UPGRADES (Patience only — no change to service time)
  {
    kind: 'backrest_bench',
    category: 'waiting',
    effectType: 'patience',
    effectSummary: 'Kesabaran menunggu +18% (zon sekitar, 0% ubah tempoh rawatan)',
    targetLabel: 'Ruang Menunggu & Koridor',
    eligibilityText: 'Mengurangkan penyusutan kesabaran pesakit berhampiran tanpa mengubah tempoh rawatan.',
    operatingCostText: 'Tiada kos stok',
    cueColor: '#2E6AB8',
  },
  {
    kind: 'wall_fan',
    category: 'waiting',
    effectType: 'patience',
    effectSummary: 'Kesabaran menunggu +16% (zon sekitar, 0% ubah tempoh rawatan)',
    targetLabel: 'Ruang Menunggu & Koridor',
    eligibilityText: 'Menyejukkan ruang menunggu dan mengurangkan pesakit pulang awal tanpa memendekkan rawatan.',
    operatingCostText: 'Tiada kos stok',
    cueColor: '#3D8480',
  },

  // 3. SIX SPECIALIST SINGLE-MALADY TREATMENT ITEMS (28-32% saving on matching step)
  {
    kind: 'spec_bayang',
    category: 'specialist',
    effectType: 'speed',
    effectSummary: 'Rawatan Bayang Tertinggal -30%',
    targetLabel: 'Bilik Rawatan MO',
    eligibilityText: 'Pesakit dengan simptom Bayang Tertinggal (tunggal atau langkah berkaitan Kes Gabungan).',
    operatingCostText: 'Tiada kos stok tambahan',
    specialistMalady: 'bayang_tertinggal',
    serviceSaving: 0.3,
    cueColor: '#3B4D70',
  },
  {
    kind: 'spec_otot',
    category: 'specialist',
    effectType: 'speed',
    effectSummary: 'Rawatan Otot Onomatopia -30%',
    targetLabel: 'Bilik Rawatan MO',
    eligibilityText: 'Pesakit dengan simptom Otot Onomatopia (tunggal atau langkah berkaitan Kes Gabungan).',
    operatingCostText: 'Tiada kos stok tambahan',
    specialistMalady: 'otot_onomatopia',
    serviceSaving: 0.3,
    cueColor: '#C24632',
  },
  {
    kind: 'spec_pipi',
    category: 'specialist',
    effectType: 'speed',
    effectSummary: 'Rawatan Pipi Belon -32%',
    targetLabel: 'Bilik Rawatan MO',
    eligibilityText: 'Pesakit dengan simptom Pipi Belon (tunggal atau langkah berkaitan Kes Gabungan).',
    operatingCostText: 'Tiada kos stok tambahan',
    specialistMalady: 'pipi_belon',
    serviceSaving: 0.32,
    cueColor: '#9E5882',
  },
  {
    kind: 'spec_sendi',
    category: 'specialist',
    effectType: 'speed',
    effectSummary: 'Rawatan Sendi Tanah Liat -30%',
    targetLabel: 'Bilik Rawatan MO',
    eligibilityText: 'Pesakit dengan simptom Sendi Tanah Liat (tunggal atau langkah berkaitan Kes Gabungan).',
    operatingCostText: 'Tiada kos stok tambahan',
    specialistMalady: 'sendi_tanah_liat',
    serviceSaving: 0.3,
    cueColor: '#A0744C',
  },
  {
    kind: 'spec_piksel',
    category: 'specialist',
    effectType: 'speed',
    effectSummary: 'Rawatan Demam Piksel -32%',
    targetLabel: 'Bilik Rawatan MO',
    eligibilityText: 'Pesakit dengan simptom Demam Piksel (tunggal atau langkah berkaitan Kes Gabungan).',
    operatingCostText: 'Tiada kos stok tambahan',
    specialistMalady: 'demam_piksel',
    serviceSaving: 0.32,
    cueColor: '#2B79B8',
  },
  {
    kind: 'spec_hujan',
    category: 'specialist',
    effectType: 'speed',
    effectSummary: 'Rawatan Hujan Peribadi -30%',
    targetLabel: 'Bilik Rawatan MO',
    eligibilityText: 'Pesakit dengan simptom Hujan Peribadi (tunggal atau langkah berkaitan Kes Gabungan).',
    operatingCostText: 'Tiada kos stok tambahan',
    specialistMalady: 'hujan_peribadi',
    serviceSaving: 0.3,
    cueColor: '#4B6FA3',
  },

  // 4. THREE PAIR-SPECIFIC COMBINATION FIXTURES
  {
    kind: 'combo_pipi_sendi',
    category: 'combination',
    effectType: 'combined',
    effectSummary: 'Selesai 2 rawatan serentak (~70% masa berperingkat)',
    targetLabel: 'Bilik Rawatan MO',
    eligibilityText: 'Kes Gabungan Pipi Belon + Sendi Tanah Liat; langkau langkah rawatan kedua.',
    operatingCostText: '1 bahan guna habis/sesi · RM 125 / 5 stok (termasuk 4 awal)',
    stockOnPurchase: 4,
    maxStock: 12,
    restockBatch: 5,
    restockCostRm: 125,
    combinationPair: ['pipi_belon', 'sendi_tanah_liat'],
    combinationTimeRatio: COMBINED_SESSION_TIME_RATIO,
    cueColor: '#8E4B76',
  },
  {
    kind: 'combo_bayang_hujan',
    category: 'combination',
    effectType: 'combined',
    effectSummary: 'Selesai 2 rawatan serentak (~70% masa berperingkat)',
    targetLabel: 'Bilik Rawatan MO',
    eligibilityText: 'Kes Gabungan Bayang Tertinggal + Hujan Peribadi; langkau langkah rawatan kedua.',
    operatingCostText: '1 bahan guna habis/sesi · RM 125 / 5 stok (termasuk 4 awal)',
    stockOnPurchase: 4,
    maxStock: 12,
    restockBatch: 5,
    restockCostRm: 125,
    combinationPair: ['bayang_tertinggal', 'hujan_peribadi'],
    combinationTimeRatio: COMBINED_SESSION_TIME_RATIO,
    cueColor: '#3A5F8F',
  },
  {
    kind: 'combo_piksel_otot',
    category: 'combination',
    effectType: 'combined',
    effectSummary: 'Selesai 2 rawatan serentak (~70% masa berperingkat)',
    targetLabel: 'Bilik Rawatan MO',
    eligibilityText: 'Kes Gabungan Demam Piksel + Otot Onomatopia; langkau langkah rawatan kedua.',
    operatingCostText: '1 bahan guna habis/sesi · RM 125 / 5 stok (termasuk 4 awal)',
    stockOnPurchase: 4,
    maxStock: 12,
    restockBatch: 5,
    restockCostRm: 125,
    combinationPair: ['demam_piksel', 'otot_onomatopia'],
    combinationTimeRatio: COMBINED_SESSION_TIME_RATIO,
    cueColor: '#B54738',
  },

  // 5. CLINIC FUNDING FIXTURE
  {
    kind: 'vending_machine',
    category: 'income',
    effectType: 'income',
    effectSummary: 'Jualan RM 12/unit (margin RM 6)',
    targetLabel: 'Ruang Menunggu & Koridor',
    eligibilityText: 'Pengunjung menunggu boleh membeli air/snek secara pilihan; tiada perkhidmatan asas bergantung padanya.',
    operatingCostText: 'RM 60 / 10 unit stok (termasuk 10 unit awal)',
    stockOnPurchase: 10,
    maxStock: 25,
    restockBatch: 10,
    restockCostRm: 60,
    cueColor: '#1D4E9E',
  },
];

export const UPGRADE_CATALOGUE: readonly UpgradeCatalogueEntry[] = RAW_UPGRADE_SPECS.map((spec) => {
  const fdef = FIXTURE_DEFS[spec.kind];
  return {
    ...spec,
    label: fdef.label,
    shortLabel: fdef.shortLabel,
    priceRm: fdef.cost,
  };
});

export const UPGRADE_BY_KIND: Partial<Record<FixtureKind, UpgradeCatalogueEntry>> = Object.fromEntries(
  UPGRADE_CATALOGUE.map((u) => [u.kind, u])
);

export function getUpgradeEntry(kind: FixtureKind): UpgradeCatalogueEntry | null {
  return UPGRADE_BY_KIND[kind] ?? null;
}

export function isStockedFixture(kind: FixtureKind): boolean {
  const entry = UPGRADE_BY_KIND[kind];
  return Boolean(entry && typeof entry.maxStock === 'number');
}

export function getSpecialistFixtureForMalady(malady: MaladyId): FixtureKind | null {
  const found = UPGRADE_CATALOGUE.find((u) => u.specialistMalady === malady);
  return found ? found.kind : null;
}

export function getCombinationFixtureForPair(a: MaladyId, b: MaladyId): UpgradeCatalogueEntry | null {
  const target = canonicalPairKey(a, b);
  return (
    UPGRADE_CATALOGUE.find(
      (u) => u.combinationPair && canonicalPairKey(u.combinationPair[0], u.combinationPair[1]) === target
    ) ?? null
  );
}

export const VISIT_OPERATION_FEE_RM = 90;
export const VISIT_OPERATION_FEE_LABEL = 'Bayaran Operasi PKD';

export function createDefaultEconomyState(scenarioId: ScenarioId | string): EconomyState {
  const isGabungan = scenarioId === 'isnin_pagi_gabungan';
  return {
    visitOperationFeeRm: VISIT_OPERATION_FEE_RM,
    visitOperationPaidCount: 0,
    visitOperationEarnedRm: 0,
    firstVisitPayoutNotified: false,
    grantPerVisitRm: 25,
    grantWaitBonusRm: 350,
    grantWaitMinVisits: 10,
    grantPaid: false,
    grantEarnedRm: 0,
    contract: {
      id: isGabungan ? 'contract_komuniti_gabungan' : 'contract_komuniti_asas',
      label: 'Program Saringan Komuniti Bandar Kangar',
      status: 'available',
      payoutRm: isGabungan ? 700 : 650,
      targetCount: 5,
      completedCount: 0,
      acceptedTick: null,
      deadlineTick: null,
      deadlineMinutes: 80,
      paid: false,
      requiredCapacityNote:
        '1 Bilik Saringan beroperasi (disarankan Troli Tanda Vital jika giliran sudah sesak)',
    },
    contractEarnedRm: 0,
    vendingSalesCount: 0,
    vendingEarnedRm: 0,
  };
}

export function initFixtureStockFields(kind: FixtureKind): Partial<Fixture> {
  const entry = UPGRADE_BY_KIND[kind];
  if (!entry || typeof entry.stockOnPurchase !== 'number') return {};
  return {
    stock: entry.stockOnPurchase,
    maxStock: entry.maxStock ?? entry.stockOnPurchase,
    totalUses: 0,
    totalRevenue: 0,
  };
}
