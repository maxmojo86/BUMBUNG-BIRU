import { BiusOperationId, KaijuId } from './types';

export interface BiusMonsterDossierEntry {
  number: number;
  id: string;
  playableKaijuId?: KaijuId;
  operationId?: BiusOperationId;
  series: 'I' | 'II';
  category: 'NCD' | 'CD';
  nameEn: string;
  titleEn: string;
  nameBm: string;
  summaryBm: string;
  tacticalTraitBm: string;
  status: 'playable' | 'locked';
  sheetImage: string;
}

export const BIUS_POSTER_SHEET_1 = '/assets/aistudio/53FA6030-89A8-47D5-B3DB-A16E2890A717_db34eb25.png';
export const BIUS_POSTER_SHEET_2 = '/assets/aistudio/541cecad-bafd-4d9d-8b3e-2e34d900b89f_2f20ddbf.jpg';

export const BIUS_MONSTER_DOSSIER: readonly BiusMonsterDossierEntry[] = [
  // BIUS! Disease Monsters I
  {
    number: 1,
    id: 'dengue_fever',
    playableKaijuId: 'dengue',
    operationId: 'op_bayang_nyamuk',
    series: 'I',
    category: 'CD',
    nameEn: 'Dengue Fever',
    titleEn: 'The Mosquito King',
    nameBm: 'Demam Denggi · Raja Nyamuk',
    summaryBm:
      'Gergasi berbadan belang dan bersayap koyak yang menyebarkan penanda kawanan nyamuk di sekitar pasar dan perumahan Bandar Kangar.',
    tacticalTraitBm: 'Menghalang laluan pemindahan & mengancam titik pengambilan selamat.',
    status: 'playable',
    sheetImage: BIUS_POSTER_SHEET_1,
  },
  {
    number: 2,
    id: 'diabetes_mellitus',
    series: 'I',
    category: 'NCD',
    nameEn: 'Diabetes Mellitus',
    titleEn: 'The Sugar Hoarder',
    nameBm: 'Diabetes Melitus · Penimbun Gula',
    summaryBm:
      'Entiti berat berkristal merah dengan saluran insulin berselirat yang memerangkap petak bekalan.',
    tacticalTraitBm: 'Bakal hadir — perangkap kristal & saliran perlahan.',
    status: 'locked',
    sheetImage: BIUS_POSTER_SHEET_1,
  },
  {
    number: 3,
    id: 'hypertension',
    playableKaijuId: 'hypertension',
    operationId: 'op_tekanan_kangar',
    series: 'I',
    category: 'NCD',
    nameEn: 'Hypertension',
    titleEn: 'The Pressure Brute',
    nameBm: 'Hipertensi · Gergasi Tekanan',
    summaryBm:
      'Gergasi berperisai besi dengan tolok tekanan yang sentiasa meningkat dan tiub salur darah berdenyut di sekitar Klinik Kesihatan Bandar Kangar.',
    tacticalTraitBm: 'Tolok tekanan menaik menandakan gelombang kejutan berarah yang boleh disekat penghalang.',
    status: 'playable',
    sheetImage: BIUS_POSTER_SHEET_1,
  },
  {
    number: 4,
    id: 'asthma',
    series: 'I',
    category: 'NCD',
    nameEn: 'Asthma',
    titleEn: 'The Smog Wraith',
    nameBm: 'Asma · Hantu Jerebu',
    summaryBm:
      'Susuk berkabus bertopeng penyedut yang menyelubungi lorong sempit dan menjejaskan jarak penglihatan.',
    tacticalTraitBm: 'Bakal hadir — kepulan asap menyekat lorong.',
    status: 'locked',
    sheetImage: BIUS_POSTER_SHEET_1,
  },
  {
    number: 5,
    id: 'chronic_kidney_disease',
    series: 'I',
    category: 'NCD',
    nameEn: 'Chronic Kidney Disease',
    titleEn: 'The Filtered',
    nameBm: 'Penyakit Buah Pinggang Kronik · Sang Penapis',
    summaryBm:
      'Entiti lembap dengan tangki dan tiub dialisis yang mengumpul cecair berat di saluran longkang.',
    tacticalTraitBm: 'Bakal hadir — limpahan saliran berperingkat.',
    status: 'locked',
    sheetImage: BIUS_POSTER_SHEET_1,
  },
  {
    number: 6,
    id: 'hyperlipidaemia',
    series: 'I',
    category: 'NCD',
    nameEn: 'Hyperlipidaemia',
    titleEn: 'The Plaque Serpent',
    nameBm: 'Hiperlipidemia · Ular Plak',
    summaryBm:
      'Makhluk menjalar berlapis plak kuning berlilin yang menyempitkan laluan utama sedikit demi sedikit.',
    tacticalTraitBm: 'Bakal hadir — penyempitan laluan & halangan berlilin.',
    status: 'locked',
    sheetImage: BIUS_POSTER_SHEET_1,
  },

  // BIUS! Disease Monsters II
  {
    number: 7,
    id: 'pneumonia',
    series: 'II',
    category: 'CD',
    nameEn: 'Pneumonia',
    titleEn: 'The Lung Flood',
    nameBm: 'Pneumonia · Banjir Paru-paru',
    summaryBm:
      'Sosok berat bertopeng pernafasan lusuh yang membanjiri zon rendah dengan takungan berkabus.',
    tacticalTraitBm: 'Bakal hadir — petak banjir yang memperlahankan pergerakan.',
    status: 'locked',
    sheetImage: BIUS_POSTER_SHEET_2,
  },
  {
    number: 8,
    id: 'heart_failure',
    series: 'II',
    category: 'NCD',
    nameEn: 'Heart Failure',
    titleEn: 'The Drowned Pump',
    nameBm: 'Kegagalan Jantung · Pam Tenggelam',
    summaryBm:
      'Gergasi bengkak dengan teras merah berdenyut dan tangki cecair tekanan rendah di bahu.',
    tacticalTraitBm: 'Bakal hadir — denyutan berfasa & zon limpahan.',
    status: 'locked',
    sheetImage: BIUS_POSTER_SHEET_2,
  },
  {
    number: 9,
    id: 'gout',
    series: 'II',
    category: 'NCD',
    nameEn: 'Gout',
    titleEn: 'The Crystal Tyrant',
    nameBm: 'Gout · Tiran Kristal',
    summaryBm:
      'Penguasa bermahkota bertongkat kristal asid urik merah tajam yang memecahkan jalan konkrit.',
    tacticalTraitBm: 'Bakal hadir — letusan kristal di persimpangan.',
    status: 'locked',
    sheetImage: BIUS_POSTER_SHEET_2,
  },
  {
    number: 10,
    id: 'osteoarthritis',
    series: 'II',
    category: 'NCD',
    nameEn: 'Osteoarthritis',
    titleEn: 'The Grinding Elder',
    nameBm: 'Osteoartritis · Tua Pengisar',
    summaryBm:
      'Susuk bertongkat tulang haus yang menghentak bumi dan menyekat laluan dengan serpihan batu.',
    tacticalTraitBm: 'Bakal hadir — runtuhan serpihan berperingkat.',
    status: 'locked',
    sheetImage: BIUS_POSTER_SHEET_2,
  },
  {
    number: 11,
    id: 'gerd',
    series: 'II',
    category: 'NCD',
    nameEn: 'GERD',
    titleEn: 'The Acid Maw',
    nameBm: 'GERD · Rahang Asid',
    summaryBm:
      'Pemangsa membongkok yang memuntahkan aliran asid kuning menyala di lorong kaki lima.',
    tacticalTraitBm: 'Bakal hadir — petak asid sementara yang membahayakan laluan.',
    status: 'locked',
    sheetImage: BIUS_POSTER_SHEET_2,
  },
  {
    number: 12,
    id: 'tuberculosis',
    series: 'II',
    category: 'CD',
    nameEn: 'Tuberculosis',
    titleEn: 'The Cavern Wraith',
    nameBm: 'Tuberkulosis · Jelmaan Rongga',
    summaryBm:
      'Bayangan kurus berjubah koyak yang melepaskan awan zarah udara merentasi blok berjiran.',
    tacticalTraitBm: 'Bakal hadir — zon aerosol bawaan udara.',
    status: 'locked',
    sheetImage: BIUS_POSTER_SHEET_2,
  },
];

export interface OperationBriefingMeta {
  id: BiusOperationId;
  title: string;
  category: 'NCD' | 'CD';
  kaijuId: KaijuId;
  kaijuNameBm: string;
  districtArea: string;
  campaignTimeMinutes: number;
  maxRounds: number;
  rewardRangeText: string;
  objectiveSummary: string;
  districtBenefitPreview: string;
}

export const BIUS_OPERATIONS_META: readonly OperationBriefingMeta[] = [
  {
    id: 'op_tekanan_kangar',
    title: 'Tekanan di Kangar',
    category: 'NCD',
    kaijuId: 'hypertension',
    kaijuNameBm: 'Hipertensi · Gergasi Tekanan',
    districtArea: 'Sekitar Klinik Kesihatan Bandar Kangar & Dewan Komuniti',
    campaignTimeMinutes: 25,
    maxRounds: 6,
    rewardRangeText: 'RM 650–950 (Dana Tindak Balas PKD)',
    objectiveSummary:
      'Lindungi Klinik Kesihatan Bandar Kangar & Dewan Komuniti daripada gelombang tekanan sambil melengkapkan 4/4 mata penstabilan.',
    districtBenefitPreview:
      'Faedah Daerah: Program Kawalan Tekanan Bandar Kangar (kesabaran ruang menunggu +12% & saringan 10% lebih pantas).',
  },
  {
    id: 'op_bayang_nyamuk',
    title: 'Bayang Nyamuk',
    category: 'CD',
    kaijuId: 'dengue',
    kaijuNameBm: 'Demam Denggi · Raja Nyamuk',
    districtArea: 'Kawasan Perumahan & Pasar Pagi Bandar Kangar',
    campaignTimeMinutes: 25,
    maxRounds: 6,
    rewardRangeText: 'RM 650–950 (Dana Tindak Balas PKD)',
    objectiveSummary:
      'Bersihkan penanda kawanan, buka semula laluan longkang & pasar, dan pindahkan sekurang-kurangnya 3/4 penduduk walaupun Raja Nyamuk masih berada di papan.',
    districtBenefitPreview:
      'Faedah Daerah: Zon Bebas Denggi Bandar Kangar (kesabaran menunggu +10% & kecekapan saringan walk-in +12%).',
  },
];
