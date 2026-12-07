import {
  FixtureKind,
  GridPos,
  PatientStream,
  ReliefCandidate,
  RoomKind,
  ServiceKind,
  StaffRole,
} from './types';

export const MAP_WIDTH = 22;
export const MAP_HEIGHT = 16;

// Fixed simulation timing:
// 10 ticks per real second at 1x speed.
// 36 ticks = 1 in-game minute (3.6 real seconds at 1x).
// 240 in-game minutes (08:00 - 12:00) = 8,640 ticks = 14.4 real minutes at 1x!
export const TICKS_PER_REAL_SECOND = 10;
export const FIXED_DT_MS = 1000 / TICKS_PER_REAL_SECOND; // 100 ms
export const TICKS_PER_GAME_MINUTE = 36;

export const SHIFT_START_MINUTE = 8 * 60; // 08:00
export const SHIFT_END_MINUTE = 12 * 60; // 12:00 (intake closes)
export const WINDDOWN_MINUTES = 20; // 12:20 hard shift end
export const SHIFT_END_TICKS = (SHIFT_END_MINUTE - SHIFT_START_MINUTE) * TICKS_PER_GAME_MINUTE; // 8640
export const WINDDOWN_END_TICKS =
  (SHIFT_END_MINUTE + WINDDOWN_MINUTES - SHIFT_START_MINUTE) * TICKS_PER_GAME_MINUTE; // 9360

// Scripted Hujan Lebat event timing
export const HUJAN_WARNING_TICK = (9 * 60 + 45 - SHIFT_START_MINUTE) * TICKS_PER_GAME_MINUTE; // 09:45 (3780)
export const HUJAN_FLOOD_TICK = (9 * 60 + 50 - SHIFT_START_MINUTE) * TICKS_PER_GAME_MINUTE; // 09:50 (3960)
export const HUJAN_CLEAR_TICK = (10 * 60 + 45 - SHIFT_START_MINUTE) * TICKS_PER_GAME_MINUTE; // 10:45 (5940)

export const FLOOD_BREEZEWAY_TILES: readonly GridPos[] = [
  { x: 5, y: 5 },
  { x: 5, y: 6 },
  { x: 5, y: 7 },
];

export const ENTRANCE_SPAWN_TILE: GridPos = { x: 4, y: 15 };
export const ENTRANCE_EXIT_TILE: GridPos = { x: 5, y: 15 };

// Economy constants (RM)
export const STARTING_ALLOCATION_RM = 4500;
export const DOOR_COST_RM = 120;
export const HOURLY_OVERHEAD_RM = 150;

// Clear targets
export const TARGET_COMPLETED_VISITS = 20;
export const TARGET_MEDIAN_WAIT_MINUTES = 25;

// Movement speeds (tiles per tick; 10 ticks = 1 real second)
export const PATIENT_WALK_SPEED = 0.24; // ~2.4 tiles/sec at 1x
export const STAFF_WALK_SPEED = 0.29; // ~2.9 tiles/sec at 1x

// Unavailable fallback timeout (in ticks): 20 in-game minutes
export const UNAVAILABLE_FALLBACK_TICKS = 20 * TICKS_PER_GAME_MINUTE;

export interface RoomDefinition {
  kind: RoomKind;
  shortLabel: string;
  fullLabel: string;
  description: string;
  minW: number;
  minH: number;
  costPerTile: number;
  requiredFixtures: FixtureKind[];
  servicesProvided: ServiceKind[];
  eligibleRoles: StaffRole[];
  baseServiceMinutes: number;
  supplyCostPerVisit: number;
  floorColor: string;
  accentColor: string;
  buildable: boolean;
}

export const ROOM_DEFS: Record<RoomKind, RoomDefinition> = {
  registration: {
    kind: 'registration',
    shortLabel: 'Daftar',
    fullLabel: 'Kaunter Daftar',
    description: 'Pendaftaran pesakit baharu, janji temu dan kad rawatan.',
    minW: 3,
    minH: 3,
    costPerTile: 75,
    requiredFixtures: ['registration_desk'],
    servicesProvided: ['registration'],
    eligibleRoles: ['clerk'],
    baseServiceMinutes: 3.5,
    supplyCostPerVisit: 2,
    floorColor: '#EAE6DA',
    accentColor: '#2E6AB8',
    buildable: false,
  },
  screening: {
    kind: 'screening',
    shortLabel: 'Saringan',
    fullLabel: 'Bilik Saringan',
    description: 'Pemeriksaan tanda vital, saringan walk-in dan kes segera.',
    minW: 3,
    minH: 3,
    costPerTile: 80,
    requiredFixtures: ['screening_desk', 'vitals_monitor'],
    servicesProvided: ['vitals', 'screening'],
    eligibleRoles: ['nurse'],
    baseServiceMinutes: 5.0,
    supplyCostPerVisit: 5,
    floorColor: '#E1ECE9',
    accentColor: '#2A8577',
    buildable: true,
  },
  consultation: {
    kind: 'consultation',
    shortLabel: 'Bilik Rawatan',
    fullLabel: 'Bilik Rawatan MO',
    description: 'Rundingan dan pemeriksaan oleh Pegawai Perubatan (MO).',
    minW: 3,
    minH: 3,
    costPerTile: 80,
    requiredFixtures: ['consultation_desk', 'exam_bed'],
    servicesProvided: ['consultation'],
    eligibleRoles: ['mo'],
    baseServiceMinutes: 9.5,
    supplyCostPerVisit: 9,
    floorColor: '#E4EBE8',
    accentColor: '#1D4E9E',
    buildable: true,
  },
  pharmacy: {
    kind: 'pharmacy',
    shortLabel: 'Farmasi',
    fullLabel: 'Kaunter Farmasi',
    description: 'Pendispensan ubat-ubatan dan nasihat dos pesakit.',
    minW: 3,
    minH: 3,
    costPerTile: 80,
    requiredFixtures: ['pharmacy_counter', 'med_shelf'],
    servicesProvided: ['pharmacy'],
    eligibleRoles: ['pharmacist'],
    baseServiceMinutes: 4.5,
    supplyCostPerVisit: 10,
    floorColor: '#E6E9F0',
    accentColor: '#3B6EA5',
    buildable: true,
  },
  observation: {
    kind: 'observation',
    shortLabel: 'Pemerhatian',
    fullLabel: 'Bilik Pemerhatian',
    description: 'Pemantauan sementara bagi kes pemerhatian sebelum discaj atau rujukan.',
    minW: 3,
    minH: 3,
    costPerTile: 85,
    requiredFixtures: ['obs_bed', 'obs_monitor'],
    servicesProvided: ['observation'],
    eligibleRoles: ['nurse', 'mo'],
    baseServiceMinutes: 12.0,
    supplyCostPerVisit: 14,
    floorColor: '#ECE8E2',
    accentColor: '#B86E2B',
    buildable: true,
  },
  staff_rest: {
    kind: 'staff_rest',
    shortLabel: 'Bilik Rehat',
    fullLabel: 'Bilik Rehat Staf',
    description: 'Ruang rehat dengan cerek elektrik untuk memulihkan kelesuan staf.',
    minW: 3,
    minH: 3,
    costPerTile: 70,
    requiredFixtures: ['rest_table', 'rest_chair'],
    servicesProvided: [],
    eligibleRoles: [],
    baseServiceMinutes: 0,
    supplyCostPerVisit: 0,
    floorColor: '#EDE7DB',
    accentColor: '#6C7A56',
    buildable: true,
  },
};

export interface FixtureDefinition {
  kind: FixtureKind;
  label: string;
  shortLabel: string;
  cost: number;
  // Use-tile offset relative to fixture tile at rotation 0 (facing East: +x)
  useOffset: { dx: number; dy: number };
  allowedRooms: RoomKind[];
  corridorAllowed: boolean;
  isPrimaryUseFixture: boolean; // where active patient stands during service
  description: string;
}

export const FIXTURE_DEFS: Record<FixtureKind, FixtureDefinition> = {
  registration_desk: {
    kind: 'registration_desk',
    label: 'Meja Kaunter Daftar',
    shortLabel: 'Kaunter',
    cost: 350,
    useOffset: { dx: 1, dy: 0 },
    allowedRooms: ['registration'],
    corridorAllowed: false,
    isPrimaryUseFixture: true,
    description: 'Kaunter pendaftaran dengan skrin nombor giliran.',
  },
  screening_desk: {
    kind: 'screening_desk',
    label: 'Meja Saringan',
    shortLabel: 'Meja Saring',
    cost: 320,
    useOffset: { dx: 1, dy: 0 },
    allowedRooms: ['screening'],
    corridorAllowed: false,
    isPrimaryUseFixture: true,
    description: 'Meja penilaian awal jururawat saringan.',
  },
  vitals_monitor: {
    kind: 'vitals_monitor',
    label: 'Alat Tanda Vital',
    shortLabel: 'Tanda Vital',
    cost: 260,
    useOffset: { dx: 1, dy: 0 },
    allowedRooms: ['screening'],
    corridorAllowed: false,
    isPrimaryUseFixture: false,
    description: 'Pemantau tekanan darah dan suhu badan.',
  },
  consultation_desk: {
    kind: 'consultation_desk',
    label: 'Meja Doktor (MO)',
    shortLabel: 'Meja MO',
    cost: 450,
    useOffset: { dx: 1, dy: 0 },
    allowedRooms: ['consultation'],
    corridorAllowed: false,
    isPrimaryUseFixture: true,
    description: 'Meja rundingan MO dengan komputer rekod pesakit.',
  },
  exam_bed: {
    kind: 'exam_bed',
    label: 'Katil Pemeriksaan',
    shortLabel: 'Katil Periksa',
    cost: 380,
    useOffset: { dx: 1, dy: 0 },
    allowedRooms: ['consultation'],
    corridorAllowed: false,
    isPrimaryUseFixture: false,
    description: 'Katil pemeriksaan bertirai hijau pudar.',
  },
  pharmacy_counter: {
    kind: 'pharmacy_counter',
    label: 'Kaunter Farmasi',
    shortLabel: 'Kaunter Ubat',
    cost: 480,
    useOffset: { dx: 1, dy: 0 },
    allowedRooms: ['pharmacy'],
    corridorAllowed: false,
    isPrimaryUseFixture: true,
    description: 'Tingkap serahan ubat dan penerangan dos.',
  },
  med_shelf: {
    kind: 'med_shelf',
    label: 'Rak Ubat',
    shortLabel: 'Rak Ubat',
    cost: 240,
    useOffset: { dx: 1, dy: 0 },
    allowedRooms: ['pharmacy'],
    corridorAllowed: false,
    isPrimaryUseFixture: false,
    description: 'Rak simpanan ubat-ubatan berlabel.',
  },
  obs_bed: {
    kind: 'obs_bed',
    label: 'Katil Pemerhatian',
    shortLabel: 'Katil Pantau',
    cost: 520,
    useOffset: { dx: 1, dy: 0 },
    allowedRooms: ['observation'],
    corridorAllowed: false,
    isPrimaryUseFixture: true,
    description: 'Katil pemerhatian pesakit dengan pengadang sisi.',
  },
  obs_monitor: {
    kind: 'obs_monitor',
    label: 'Tiang IV & Monitor',
    shortLabel: 'Monitor IV',
    cost: 340,
    useOffset: { dx: 1, dy: 0 },
    allowedRooms: ['observation'],
    corridorAllowed: false,
    isPrimaryUseFixture: false,
    description: 'Peralatan pemantauan titisan dan nadi pesakit.',
  },
  rest_table: {
    kind: 'rest_table',
    label: 'Meja Pantri & Cerek',
    shortLabel: 'Meja Rehat',
    cost: 180,
    useOffset: { dx: 1, dy: 0 },
    allowedRooms: ['staff_rest'],
    corridorAllowed: false,
    isPrimaryUseFixture: true,
    description: 'Meja kopi O dan cerek elektrik untuk staf berehat.',
  },
  rest_chair: {
    kind: 'rest_chair',
    label: 'Kerusi Rehat Staf',
    shortLabel: 'Kerusi Rehat',
    cost: 120,
    useOffset: { dx: 1, dy: 0 },
    allowedRooms: ['staff_rest'],
    corridorAllowed: false,
    isPrimaryUseFixture: false,
    description: 'Kerusi rehat ringkas untuk memulihkan tenaga.',
  },
  bench: {
    kind: 'bench',
    label: 'Bangku Plastik Menunggu',
    shortLabel: 'Bangku',
    cost: 150,
    useOffset: { dx: 0, dy: 1 },
    allowedRooms: [],
    corridorAllowed: true,
    isPrimaryUseFixture: false,
    description: 'Kerusi plastik biru klasik; memperlahankan penurunan kesabaran pesakit.',
  },
  sign: {
    kind: 'sign',
    label: 'Papan Tanda Arah',
    shortLabel: 'Papan Tanda',
    cost: 90,
    useOffset: { dx: 0, dy: 1 },
    allowedRooms: [],
    corridorAllowed: true,
    isPrimaryUseFixture: false,
    description: 'Membantu pesakit bergerak lebih yakin dan mengurangkan resah menunggu.',
  },
  // Room upgrades
  fast_reg_terminal: {
    kind: 'fast_reg_terminal',
    label: 'Terminal Daftar Pantas',
    shortLabel: 'Terminal Daftar',
    cost: 420,
    useOffset: { dx: 1, dy: 0 },
    allowedRooms: ['registration'],
    corridorAllowed: false,
    isPrimaryUseFixture: false,
    description: 'Memendekkan pendaftaran susulan sebanyak 25% apabila kerani bertugas.',
  },
  vitals_trolley: {
    kind: 'vitals_trolley',
    label: 'Troli Tanda Vital',
    shortLabel: 'Troli Vital',
    cost: 460,
    useOffset: { dx: 0, dy: 1 },
    allowedRooms: ['screening'],
    corridorAllowed: false,
    isPrimaryUseFixture: false,
    description: 'Memendekkan saringan rutin sebanyak 20% apabila jururawat bekerja dan troli boleh dicapai.',
  },
  integrated_exam_set: {
    kind: 'integrated_exam_set',
    label: 'Set Pemeriksaan Bersepadu',
    shortLabel: 'Set Periksa',
    cost: 560,
    useOffset: { dx: 0, dy: 1 },
    allowedRooms: ['consultation'],
    corridorAllowed: false,
    isPrimaryUseFixture: false,
    description: 'Memendekkan bahagian pemeriksaan asas rundingan MO sebanyak 15%.',
  },
  prepack_med_rack: {
    kind: 'prepack_med_rack',
    label: 'Rak Ubat Prabungkus',
    shortLabel: 'Rak Prabungkus',
    cost: 440,
    useOffset: { dx: 0, dy: 1 },
    allowedRooms: ['pharmacy'],
    corridorAllowed: false,
    isPrimaryUseFixture: false,
    description: 'Memendekkan serahan farmasi sebanyak 25% (guna 1 pek stok setiap lawatan).',
  },
  extra_obs_chair: {
    kind: 'extra_obs_chair',
    label: 'Kerusi Pemerhatian Tambahan',
    shortLabel: 'Kerusi Pantau+',
    cost: 540,
    useOffset: { dx: 0, dy: 1 },
    allowedRooms: ['observation'],
    corridorAllowed: false,
    isPrimaryUseFixture: false,
    description: 'Menambah tempat pemerhatian kedua dengan pemasa berasingan apabila jururawat/MO bertugas.',
  },
  recliner_chair: {
    kind: 'recliner_chair',
    label: 'Kerusi Rehat (Naik Taraf)',
    shortLabel: 'Kerusi Rehat+',
    cost: 340,
    useOffset: { dx: 0, dy: 1 },
    allowedRooms: ['staff_rest'],
    corridorAllowed: false,
    isPrimaryUseFixture: false,
    description: 'Meningkatkan pemulihan kelesuan staf semasa rehat sebanyak 25%.',
  },
  backrest_bench: {
    kind: 'backrest_bench',
    label: 'Bangku Bersandar',
    shortLabel: 'Bangku Sandar',
    cost: 240,
    useOffset: { dx: 0, dy: 1 },
    allowedRooms: [],
    corridorAllowed: true,
    isPrimaryUseFixture: false,
    description: 'Meningkatkan kesabaran pesakit di ruang menunggu sekitar tanpa mengubah tempoh rawatan.',
  },
  wall_fan: {
    kind: 'wall_fan',
    label: 'Kipas Dinding',
    shortLabel: 'Kipas Dinding',
    cost: 210,
    useOffset: { dx: 0, dy: 1 },
    allowedRooms: [],
    corridorAllowed: true,
    isPrimaryUseFixture: false,
    description: 'Menyejukkan ruang menunggu dan mengurangkan pesakit pulang awal tanpa memendekkan rawatan.',
  },
  // Six specialist single-malady treatment items
  spec_bayang: {
    kind: 'spec_bayang',
    label: 'Lampu Penjajar Bayang',
    shortLabel: 'Lampu Bayang',
    cost: 640,
    useOffset: { dx: 0, dy: 1 },
    allowedRooms: ['consultation'],
    corridorAllowed: false,
    isPrimaryUseFixture: false,
    description: 'Peralatan pakar Bayang Tertinggal: jimat 30% masa rawatan berkaitan.',
  },
  spec_otot: {
    kind: 'spec_otot',
    label: 'Pelaras Sendi Senyap',
    shortLabel: 'Pelaras Otot',
    cost: 660,
    useOffset: { dx: 0, dy: 1 },
    allowedRooms: ['consultation'],
    corridorAllowed: false,
    isPrimaryUseFixture: false,
    description: 'Peralatan pakar Otot Onomatopia: jimat 30% masa rawatan berkaitan.',
  },
  spec_pipi: {
    kind: 'spec_pipi',
    label: 'Topeng Imbang Tekanan',
    shortLabel: 'Topeng Tekanan',
    cost: 680,
    useOffset: { dx: 0, dy: 1 },
    allowedRooms: ['consultation'],
    corridorAllowed: false,
    isPrimaryUseFixture: false,
    description: 'Peralatan pakar Pipi Belon: jimat 32% masa rawatan berkaitan.',
  },
  spec_sendi: {
    kind: 'spec_sendi',
    label: 'Acuan Sendi Suam',
    shortLabel: 'Acuan Sendi',
    cost: 660,
    useOffset: { dx: 0, dy: 1 },
    allowedRooms: ['consultation'],
    corridorAllowed: false,
    isPrimaryUseFixture: false,
    description: 'Peralatan pakar Sendi Tanah Liat: jimat 30% masa rawatan berkaitan.',
  },
  spec_piksel: {
    kind: 'spec_piksel',
    label: 'Penapis Piksel',
    shortLabel: 'Penapis Piksel',
    cost: 680,
    useOffset: { dx: 0, dy: 1 },
    allowedRooms: ['consultation'],
    corridorAllowed: false,
    isPrimaryUseFixture: false,
    description: 'Peralatan pakar Demam Piksel: jimat 32% masa rawatan berkaitan.',
  },
  spec_hujan: {
    kind: 'spec_hujan',
    label: 'Penangkap Awan',
    shortLabel: 'Penangkap Awan',
    cost: 640,
    useOffset: { dx: 0, dy: 1 },
    allowedRooms: ['consultation'],
    corridorAllowed: false,
    isPrimaryUseFixture: false,
    description: 'Peralatan pakar Hujan Peribadi: jimat 30% masa rawatan berkaitan.',
  },
  // Three pair-specific combination fixtures
  combo_pipi_sendi: {
    kind: 'combo_pipi_sendi',
    label: 'Pod Tekanan dan Acuan',
    shortLabel: 'Pod Pipi+Sendi',
    cost: 920,
    useOffset: { dx: 0, dy: 1 },
    allowedRooms: ['consultation'],
    corridorAllowed: false,
    isPrimaryUseFixture: false,
    description: 'Merawat Kes Gabungan Pipi Belon + Sendi Tanah Liat dalam satu sesi (~70% masa berperingkat).',
  },
  combo_bayang_hujan: {
    kind: 'combo_bayang_hujan',
    label: 'Kabin Bayang dan Awan',
    shortLabel: 'Kabin Bayang+Awan',
    cost: 920,
    useOffset: { dx: 0, dy: 1 },
    allowedRooms: ['consultation'],
    corridorAllowed: false,
    isPrimaryUseFixture: false,
    description: 'Merawat Kes Gabungan Bayang Tertinggal + Hujan Peribadi dalam satu sesi (~70% masa berperingkat).',
  },
  combo_piksel_otot: {
    kind: 'combo_piksel_otot',
    label: 'Stesen Piksel dan Sendi',
    shortLabel: 'Stesen Piksel+Otot',
    cost: 920,
    useOffset: { dx: 0, dy: 1 },
    allowedRooms: ['consultation'],
    corridorAllowed: false,
    isPrimaryUseFixture: false,
    description: 'Merawat Kes Gabungan Demam Piksel + Otot Onomatopia dalam satu sesi (~70% masa berperingkat).',
  },
  // Vending machine
  vending_machine: {
    kind: 'vending_machine',
    label: 'Mesin Layan Diri',
    shortLabel: 'Mesin Layan Diri',
    cost: 380,
    useOffset: { dx: 0, dy: 1 },
    allowedRooms: [],
    corridorAllowed: true,
    isPrimaryUseFixture: false,
    description: 'Menjual air & snek pilihan (RM 12/unit, kos stok RM 60/10 unit) kepada pengunjung menunggu.',
  },
};

export const ROLE_LABELS: Record<StaffRole, string> = {
  clerk: 'Kerani Daftar',
  nurse: 'Jururawat',
  mo: 'Pegawai Perubatan (MO)',
  pharmacist: 'Pegawai Farmasi',
  general: 'Pekerja Am',
};

export const ROLE_SHORT_LABELS: Record<StaffRole, string> = {
  clerk: 'Kerani',
  nurse: 'Jururawat',
  mo: 'MO',
  pharmacist: 'Farmasi',
  general: 'Pekerja Am',
};

export const SERVICE_LABELS: Record<ServiceKind, string> = {
  registration: 'Daftar',
  vitals: 'Tanda Vital',
  screening: 'Saringan',
  consultation: 'Bilik Rawatan',
  pharmacy: 'Farmasi',
  observation: 'Pemerhatian',
};

export const STREAM_LABELS: Record<PatientStream, string> = {
  susulan: 'Susulan',
  walkin: 'Walk-in',
  observation: 'Pemerhatian',
  urgent: 'Segera',
};

export const PATIENT_NAMES: readonly string[] = [
  'Encik Roslan',
  'Puan Aminah',
  'Pak Cik Hashim',
  'Mak Cik Mariam',
  'Saudara Syafiq',
  'Cik Nurul Huda',
  'Encik Muthu',
  'Puan Mei Ling',
  'Haji Ismail',
  'Puan Rohani',
  'Saudara Danial',
  'Cik Aisyah',
  'Encik Lim Boon',
  'Puan Zaiton',
  'Encik Azizi',
  'Mak Cik Kalsom',
  'Saudara Hakimi',
  'Puan Salbiah',
  'Encik Rajan',
  'Cik Farah',
  'Pak Cik Deraman',
  'Puan Noraini',
  'Encik Khairul',
  'Puan Chong Yoke',
  'Saudara Irfan',
  'Cik Balqis',
  'Encik Saiful',
  'Puan Hasnah',
  'Pak Cik Salleh',
  'Cik Sangeetha',
  'Encik Firdaus',
  'Puan Halimah',
  'Saudara Amirul',
  'Puan Ramlah',
  'Encik Tan Wei',
  'Cik Izzati',
  'Encik Yusof',
  'Puan Rokiah',
];

export const INITIAL_RELIEF_ROSTER: readonly Omit<ReliefCandidate, 'hired'>[] = [
  {
    id: 'relief_mo_1',
    name: 'Dr. Nadia Zulkifli',
    role: 'mo',
    hireCost: 950,
    trait: 'Cekap & tenang · Rawatan lebih pantas (+12%)',
    speedMultiplier: 1.12,
    staminaRate: 0.92,
    avatarVariant: 4,
  },
  {
    id: 'relief_nurse_1',
    name: 'Jururawat Faridah',
    role: 'nurse',
    hireCost: 620,
    trait: 'Berpengalaman di wad · Sesuai untuk Saringan & Pemerhatian',
    speedMultiplier: 1.08,
    staminaRate: 0.9,
    avatarVariant: 5,
  },
  {
    id: 'relief_clerk_1',
    name: 'Encik Azman',
    role: 'clerk',
    hireCost: 420,
    trait: 'Pantas menaip · Mempercepatkan urusan kad rawatan',
    speedMultiplier: 1.1,
    staminaRate: 1.0,
    avatarVariant: 6,
  },
  {
    id: 'relief_pharm_1',
    name: 'Puan Liyana',
    role: 'pharmacist',
    hireCost: 680,
    trait: 'Teliti & jelas · Serahan ubat lancar tanpa kesilapan',
    speedMultiplier: 1.1,
    staminaRate: 0.95,
    avatarVariant: 7,
  },
  {
    id: 'relief_gen_1',
    name: 'Encik Kamal',
    role: 'general',
    hireCost: 350,
    trait: 'Pantas mengemop · Sedia membersihkan laluan basah',
    speedMultiplier: 1.25,
    staminaRate: 0.85,
    avatarVariant: 8,
  },
];

export const AMBIENT_PA_LINES: readonly string[] = [
  'Nombor giliran 1042, sila ke Bilik Rawatan 1... eh, maaf, 1024. Nombor 1024 ya.',
  'Kepada pemilik motosikal plat R warna biru di luar, lampu hadapan masih menyala.',
  'Perhatian... kipas siling baris belakang sedang diperiksa. Harap bersabar ya semua.',
  'Sila pastikan kad rawatan biru tidak dilipat menjadi kapal terbang kertas.',
  'Pesakit susulan yang sudah ambil tanda vital, sila duduk dahulu sehingga nama dipanggil... [bunyi mikrofon berdesing]',
  'Peringatan mesra: air minuman di ruang menunggu sudah diisi semula. Gelas ada di sebelah.',
  'Kaunter Farmasi dibuka seperti biasa. Sila semak nama pada plastik ubat sebelum pulang.',
  'Doktor sedang memeriksa pesakit. Jangan ketuk pintu ya, nanti semua terkejut.',
];

export function formatGameClock(tick: number): string {
  const totalMinutes = SHIFT_START_MINUTE + Math.floor(tick / TICKS_PER_GAME_MINUTE);
  const hours = Math.floor(totalMinutes / 60) % 24;
  const mins = totalMinutes % 60;
  const hh = String(hours).padStart(2, '0');
  const mm = String(mins).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function ticksToGameMinutes(ticks: number): number {
  return ticks / TICKS_PER_GAME_MINUTE;
}
