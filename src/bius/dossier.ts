import { BiusOperationId, KaijuId } from './types';

export interface BiusMonsterDossierEntry {
  number: number;
  id: KaijuId;
  playableKaijuId: KaijuId;
  operationId?: BiusOperationId;
  series: 'I' | 'II';
  category: 'NCD' | 'CD';
  nameEn: string;
  titleEn: string;
  nameBm: string;
  summaryBm: string;
  tacticalTraitBm: string;
  basePatternBm: string;
  escalationPatternBm: string;
  status: 'playable' | 'locked';
  sheetImage: string;
}

export const BIUS_POSTER_SHEET_1 = '/assets/aistudio/53FA6030-89A8-47D5-B3DB-A16E2890A717_db34eb25.png';
export const BIUS_POSTER_SHEET_2 = '/assets/aistudio/541cecad-bafd-4d9d-8b3e-2e34d900b89f_2f20ddbf.jpg';

export const BIUS_MONSTER_DOSSIER: readonly BiusMonsterDossierEntry[] = [
  // BIUS! Disease Monsters I
  {
    number: 1,
    id: 'dengue',
    playableKaijuId: 'dengue',
    operationId: 'op_bayang_nyamuk',
    series: 'I',
    category: 'CD',
    nameEn: 'Dengue Fever',
    titleEn: 'The Mosquito King',
    nameBm: 'Demam Denggi · Raja Nyamuk',
    summaryBm:
      'Gergasi berbadan belang dan bersayap koyak yang menyebarkan penanda kawanan nyamuk di sekitar pasar dan perumahan Bandar Kangar.',
    tacticalTraitBm: 'Menandakan zon pengambilan dengan simbol kawanan nyamuk.',
    basePatternBm: 'Menandakan petak pengambilan dengan simbol kawanan. Bersihkan tanda atau alihkan laluan penduduk sebelum selesai.',
    escalationPatternBm: 'Eskalasi Lewat: Satu titik pengambilan tambahan bermula dalam keadaan bertanda kawanan.',
    status: 'playable',
    sheetImage: BIUS_POSTER_SHEET_1,
  },
  {
    number: 2,
    id: 'diabetes_mellitus',
    playableKaijuId: 'diabetes_mellitus',
    series: 'I',
    category: 'NCD',
    nameEn: 'Diabetes Mellitus',
    titleEn: 'The Sugar Hoarder',
    nameBm: 'Diabetes Melitus · Penimbun Gula',
    summaryBm:
      'Entiti berat berkristal merah dengan saluran insulin berselirat yang menarik simpanan kristal ke arahnya di sepanjang garisan pautan.',
    tacticalTraitBm: 'Menarik simpanan kristal terpaut ke arah kaiju.',
    basePatternBm: 'Menarik simpanan kristal terpaut sepanjang garisan kelihatan. Musnahkan simpanan atau putuskan pautannya sebelum tiba.',
    escalationPatternBm: 'Eskalasi Lewat: Satu simpanan kristal terpaut bermula lebih dekat dengan kaiju.',
    status: 'playable',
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
      'Gergasi berperisai besi dengan tolok tekanan menaik dan tiub salur darah berdenyut di sekitar Klinik Kesihatan Bandar Kangar.',
    tacticalTraitBm: 'Gelombang kejutan lurus mengikut arah kaiju.',
    basePatternBm: 'Tolok tekanan menandakan gelombang kejutan lurus. Pesongkan arah kaiju atau lindungi lorong dengan perisai/penghalang.',
    escalationPatternBm: 'Eskalasi Lewat: Gelombang kejutan turut mengancam petak sisi bersebelahan lorong utama.',
    status: 'playable',
    sheetImage: BIUS_POSTER_SHEET_1,
  },
  {
    number: 4,
    id: 'asthma',
    playableKaijuId: 'asthma',
    series: 'I',
    category: 'NCD',
    nameEn: 'Asthma',
    titleEn: 'The Smog Wraith',
    nameBm: 'Asma · Hantu Jerebu',
    summaryBm:
      'Susuk berkabus bertopeng penyedut yang menyapu jalur jerebu bergerak merentasi jalan Bandar Kangar.',
    tacticalTraitBm: 'Menyapu jalur jerebu bergerak merentasi papan.',
    basePatternBm: 'Menyapu jalur jerebu bergerak merentasi papan. Selaraskan lintasan atau berlindung di laluan kaki lima berbumbung.',
    escalationPatternBm: 'Eskalasi Lewat: Dua jalur jerebu menyapu mengikut urutan yang diisytiharkan.',
    status: 'playable',
    sheetImage: BIUS_POSTER_SHEET_1,
  },
  {
    number: 5,
    id: 'chronic_kidney_disease',
    playableKaijuId: 'chronic_kidney_disease',
    series: 'I',
    category: 'NCD',
    nameEn: 'Chronic Kidney Disease',
    titleEn: 'The Filtered',
    nameBm: 'Penyakit Buah Pinggang Kronik · Sang Penapis',
    summaryBm:
      'Entiti lembap dengan tangki dan tiub dialisis yang menambat dirinya pada sauh laluan merentasi lorong utama.',
    tacticalTraitBm: 'Menambat dua sauh saluran yang memotong laluan.',
    basePatternBm: 'Menambat diri pada dua sauh merentasi laluan. Lepaskan satu sauh untuk membuka semula laluan skuad.',
    escalationPatternBm: 'Eskalasi Lewat: Tambatan ketiga bermula aktif dan memisahkan sebahagian skuad.',
    status: 'playable',
    sheetImage: BIUS_POSTER_SHEET_1,
  },
  {
    number: 6,
    id: 'hyperlipidaemia',
    playableKaijuId: 'hyperlipidaemia',
    series: 'I',
    category: 'NCD',
    nameEn: 'Hyperlipidaemia',
    titleEn: 'The Plaque Serpent',
    nameBm: 'Hiperlipidemia · Ular Plak',
    summaryBm:
      'Makhluk menjalar berlapis plak kuning berlilin yang melingkar di sepanjang laluan bertanda dan menyempitkan ruang gerak.',
    tacticalTraitBm: 'Badan berpetak bergerak di laluan bertanda.',
    basePatternBm: 'Badan berpetaknya mengikut laluan bertanda. Bergerak melalui ruang kosong sebaik ekornya melintasi petak.',
    escalationPatternBm: 'Eskalasi Lewat: Badan yang lebih panjang meninggalkan ruang laluan selamat yang lebih sempit.',
    status: 'playable',
    sheetImage: BIUS_POSTER_SHEET_1,
  },

  // BIUS! Disease Monsters II
  {
    number: 7,
    id: 'pneumonia',
    playableKaijuId: 'pneumonia',
    series: 'II',
    category: 'CD',
    nameEn: 'Pneumonia',
    titleEn: 'The Lung Flood',
    nameBm: 'Pneumonia · Banjir Paru-paru',
    summaryBm:
      'Sosok berat bertopeng pernafasan lusuh yang membanjiri petak rendah dengan takungan air sementara.',
    tacticalTraitBm: 'Banjir sementara pada petak rendah (CD berjangkit).',
    basePatternBm: 'Air menenggelami petak rendah bertanda buat sementara. Gunakan laluan tinggi & jambatan untuk membawa penduduk keluar.',
    escalationPatternBm: 'Eskalasi Lewat: Satu laluan rendah utama bermula dalam keadaan banjir.',
    status: 'playable',
    sheetImage: BIUS_POSTER_SHEET_2,
  },
  {
    number: 8,
    id: 'heart_failure',
    playableKaijuId: 'heart_failure',
    series: 'II',
    category: 'NCD',
    nameEn: 'Heart Failure',
    titleEn: 'The Drowned Pump',
    nameBm: 'Kegagalan Jantung · Pam Tenggelam',
    summaryBm:
      'Gergasi bengkak dengan teras merah berdenyut yang memancarkan nadi tarikan ke dalam dan tolakan ke luar secara berselang-seli.',
    tacticalTraitBm: 'Denyutan tarikan dalaman & tolakan luaran berselang-seli.',
    basePatternBm: 'Berselang-seli antara denyutan tarikan ke dalam dan tolakan ke luar. Semak petak pendaratan dalam ramalan.',
    escalationPatternBm: 'Eskalasi Lewat: Denyutan luaran mencapai satu petak objektif tambahan.',
    status: 'playable',
    sheetImage: BIUS_POSTER_SHEET_2,
  },
  {
    number: 9,
    id: 'gout',
    playableKaijuId: 'gout',
    series: 'II',
    category: 'NCD',
    nameEn: 'Gout',
    titleEn: 'The Crystal Tyrant',
    nameBm: 'Gout · Tiran Kristal',
    summaryBm:
      'Penguasa bermahkota bertongkat kristal asid urik merah tajam yang menumbuhkan bongkah kristal pepejal di persimpangan.',
    tacticalTraitBm: 'Menumbuhkan kristal pepejal di persimpangan bertanda.',
    basePatternBm: 'Menaikkan kristal pepejal di persimpangan bertanda. Bersihkan kristal dengan Pekerja Am atau pilih laluan alternatif.',
    escalationPatternBm: 'Eskalasi Lewat: Gugusan kristal bermula sedia terpasang di persimpangan utama.',
    status: 'playable',
    sheetImage: BIUS_POSTER_SHEET_2,
  },
  {
    number: 10,
    id: 'osteoarthritis',
    playableKaijuId: 'osteoarthritis',
    series: 'II',
    category: 'NCD',
    nameEn: 'Osteoarthritis',
    titleEn: 'The Grinding Elder',
    nameBm: 'Osteoartritis · Tua Pengisar',
    summaryBm:
      'Susuk bertongkat tulang haus yang meretakkan petak jalan lalu memecahkannya pada hentakan berat berikutnya.',
    tacticalTraitBm: 'Meretakkan jalan sebelum memecahkannya pada pusingan berikutnya.',
    basePatternBm: 'Meretakkan petak jalan, kemudian memecahkannya pada langkah berat seterusnya. Kukuhkan lintasan atau pindahkan melalui laluan lain.',
    escalationPatternBm: 'Eskalasi Lewat: Satu lintasan kritikal bermula retak dengan tempoh pembaikan yang lebih singkat.',
    status: 'playable',
    sheetImage: BIUS_POSTER_SHEET_2,
  },
  {
    number: 11,
    id: 'gerd',
    playableKaijuId: 'gerd',
    series: 'II',
    category: 'NCD',
    nameEn: 'GERD',
    titleEn: 'The Acid Maw',
    nameBm: 'GERD · Rahang Asid',
    summaryBm:
      'Pemangsa membongkok yang melengkungkan percikan asid ke petak pendaratan bertanda dan meninggalkan lopak sementara.',
    tacticalTraitBm: 'Percikan asid melengkung meninggalkan lopak sementara.',
    basePatternBm: 'Melengkungkan percikan ke petak pendaratan bertanda, meninggalkan lopak jangka pendek. Rancang lintasan melalui ruang kering.',
    escalationPatternBm: 'Eskalasi Lewat: Lopak asid kekal satu pusingan tambahan.',
    status: 'playable',
    sheetImage: BIUS_POSTER_SHEET_2,
  },
  {
    number: 12,
    id: 'tuberculosis',
    playableKaijuId: 'tuberculosis',
    series: 'II',
    category: 'CD',
    nameEn: 'Tuberculosis',
    titleEn: 'The Cavern Wraith',
    nameBm: 'Tuberkulosis · Jelmaan Rongga',
    summaryBm:
      'Bayangan berjubah koyak yang memancarkan gema fiksyen melalui rantaian koridor berbumbung di pekan.',
    tacticalTraitBm: 'Gema melalui rantaian koridor berbumbung bertanda.',
    basePatternBm: 'Menghantar gema melalui rantaian koridor berbumbung bertanda. Putuskan rantaian dengan penghalang/perisai atau pindah melalui jalan terbuka.',
    escalationPatternBm: 'Eskalasi Lewat: Gema kedua bermula dari satu lagi pintu keluar bertanda dan selesai selepas gema pertama.',
    status: 'playable',
    sheetImage: BIUS_POSTER_SHEET_2,
  },
];

export const MONSTER_DOSSIER_BY_ID: Record<KaijuId, BiusMonsterDossierEntry> = Object.fromEntries(
  BIUS_MONSTER_DOSSIER.map((entry) => [entry.id, entry])
) as Record<KaijuId, BiusMonsterDossierEntry>;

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
