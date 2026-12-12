import type { AmbientExchangeScript, PlayerAddressScript } from './types';

/**
 * Pure authored dialogue data for BUMBUNG BIRU clinic conversations.
 * Separated from scheduling and rendering so scripts stay easy to audit and expand.
 * Spelling follows in-game Bahasa Melayu ("syif") with light Perlis clinic flavour.
 */

export const AMBIENT_EXCHANGE_SCRIPTS: readonly AmbientExchangeScript[] = [
  // =========================================================================
  // 1. STAFF <-> STAFF (includes all 3 user-supplied canonical examples)
  // =========================================================================
  {
    id: 'ss_bumbung_bocor_baldi_vip',
    type: 'staff_staff',
    preferWhenRain: true,
    speakerA: { kind: 'staff', staffRole: 'mo', staffNameIncludes: 'nadia' },
    speakerB: { kind: 'staff', staffRole: 'nurse' },
    lines: [
      {
        speaker: 'A',
        text: 'Bumbung bocor tadi tu sempat tampal ke?',
        speakerExpression: 'worried',
        listenerExpression: 'neutral',
      },
      {
        speaker: 'B',
        text: 'Sempat, Encik Razak dah letak baldi VIP.',
        speakerExpression: 'amused',
        listenerExpression: 'amused',
      },
    ],
  },
  {
    id: 'ss_kopi_pantri_pekat',
    type: 'staff_staff',
    speakerA: { kind: 'staff', staffRole: 'clerk' },
    speakerB: { kind: 'staff', staffRole: 'general' },
    lines: [
      {
        speaker: 'A',
        text: 'Kopi pantri pagi ni pekat lain macam.',
        speakerExpression: 'amused',
        listenerExpression: 'neutral',
      },
      {
        speaker: 'B',
        text: 'Baguslah, syif Isnin memang perlukan kuasa tambahan.',
        speakerExpression: 'amused',
        listenerExpression: 'amused',
      },
    ],
  },
  {
    id: 'ss_stok_parasetamol',
    type: 'staff_staff',
    speakerA: { kind: 'staff', staffRole: 'mo', staffNameIncludes: 'faizal' },
    speakerB: { kind: 'staff', staffRole: 'pharmacist' },
    lines: [
      {
        speaker: 'A',
        text: 'Stok parasetamol selamat sampai petang?',
        speakerExpression: 'worried',
        listenerExpression: 'neutral',
      },
      {
        speaker: 'B',
        text: 'Selamat, tapi kalau hujan lebat mungkin sesak sikit.',
        speakerExpression: 'neutral',
        listenerExpression: 'worried',
      },
    ],
  },
  {
    id: 'ss_harumanis_pantri',
    type: 'staff_staff',
    speakerA: { kind: 'staff', moodTone: 'positive' },
    speakerB: { kind: 'staff' },
    lines: [
      {
        speaker: 'A',
        text: 'Ada jiran hantar mempelam ke pantri pagi tadi.',
        speakerExpression: 'amused',
        listenerExpression: 'amused',
      },
      {
        speaker: 'B',
        text: 'Simpan sikit, nanti habis sebelum waktu rehat.',
        speakerExpression: 'amused',
        listenerExpression: 'amused',
      },
    ],
  },
  {
    id: 'ss_syif_laju_kipas',
    type: 'staff_staff',
    speakerA: { kind: 'staff' },
    speakerB: { kind: 'staff' },
    lines: [
      {
        speaker: 'A',
        text: 'Aliran pagi ni rancak, tapi semua masih terkawal.',
        speakerExpression: 'neutral',
        listenerExpression: 'neutral',
      },
      {
        speaker: 'B',
        text: 'Asalkan kipas dewan berpusing, hati pun sejuk.',
        speakerExpression: 'amused',
        listenerExpression: 'amused',
      },
    ],
  },
  {
    id: 'ss_angin_utara_rehat',
    type: 'staff_staff',
    speakerA: { kind: 'staff', moodTone: 'negative' },
    speakerB: { kind: 'staff' },
    lines: [
      {
        speaker: 'A',
        text: 'Syif hari ni terasa panjang sikit, bahu pun lenguh.',
        speakerExpression: 'worried',
        listenerExpression: 'worried',
      },
      {
        speaker: 'B',
        text: 'Tarik nafas dulu, nanti kita gilir masuk pantri.',
        speakerExpression: 'amused',
        listenerExpression: 'neutral',
      },
    ],
  },
  {
    id: 'ss_hujan_kangar_mop',
    type: 'staff_staff',
    preferWhenRain: true,
    speakerA: { kind: 'staff' },
    speakerB: { kind: 'staff', staffRole: 'general' },
    lines: [
      {
        speaker: 'A',
        text: 'Langit Kangar gelap betul luar tingkap tu.',
        speakerExpression: 'worried',
        listenerExpression: 'neutral',
      },
      {
        speaker: 'B',
        text: 'Mop saya sentiasa sedia di selekoh lobi.',
        speakerExpression: 'amused',
        listenerExpression: 'amused',
      },
    ],
  },

  // =========================================================================
  // 2. PATIENT <-> PATIENT (includes all 3 user-supplied canonical examples)
  // =========================================================================
  {
    id: 'pp_awan_dari_kangar',
    type: 'patient_patient',
    speakerA: { kind: 'patient', malady: 'pipi_belon', waitingOnly: true },
    speakerB: { kind: 'patient', malady: 'hujan_peribadi', waitingOnly: true },
    lines: [
      {
        speaker: 'A',
        text: 'Awan atas kepala cik tu ikut dari rumah ke?',
        speakerExpression: 'worried',
        listenerExpression: 'neutral',
      },
      {
        speaker: 'B',
        text: 'Dari Kangar lagi, cik. Payung pun dah mengalah.',
        speakerExpression: 'amused',
        listenerExpression: 'amused',
      },
    ],
  },
  {
    id: 'pp_siku_kluk_kraak',
    type: 'patient_patient',
    speakerA: { kind: 'patient', malady: 'sendi_tanah_liat', waitingOnly: true },
    speakerB: { kind: 'patient', malady: 'otot_onomatopia', waitingOnly: true },
    lines: [
      {
        speaker: 'A',
        text: "Siku saya bunyi 'kluk' bila angkat cawan.",
        speakerExpression: 'worried',
        listenerExpression: 'neutral',
      },
      {
        speaker: 'B',
        text: "Sama, tadi saya regang bahu terus keluar 'KRAAK!'.",
        speakerExpression: 'amused',
        listenerExpression: 'amused',
      },
    ],
  },
  {
    id: 'pp_bayang_merajuk',
    type: 'patient_patient',
    speakerA: { kind: 'patient', malady: 'demam_piksel', waitingOnly: true },
    speakerB: { kind: 'patient', malady: 'bayang_tertinggal', waitingOnly: true },
    lines: [
      {
        speaker: 'A',
        text: 'Awak perasan tak bayang awak lambat setengah langkah?',
        speakerExpression: 'worried',
        listenerExpression: 'annoyed',
      },
      {
        speaker: 'B',
        text: 'Jangan tegur, nanti dia makin merajuk.',
        speakerExpression: 'annoyed',
        listenerExpression: 'amused',
      },
    ],
  },
  {
    id: 'pp_lobi_nyaman_bangku',
    type: 'patient_patient',
    speakerA: { kind: 'patient', waitingOnly: true, moodTone: 'positive' },
    speakerB: { kind: 'patient', waitingOnly: true },
    lines: [
      {
        speaker: 'A',
        text: 'Angin kipas sini sedap juga sambil tunggu nombor.',
        speakerExpression: 'amused',
        listenerExpression: 'amused',
      },
      {
        speaker: 'B',
        text: 'Betul, tadi di luar panas terik bukan main.',
        speakerExpression: 'amused',
        listenerExpression: 'amused',
      },
    ],
  },
  {
    id: 'pp_tunggu_giliran_sabar',
    type: 'patient_patient',
    speakerA: { kind: 'patient', waitingOnly: true, moodTone: 'negative' },
    speakerB: { kind: 'patient', waitingOnly: true },
    lines: [
      {
        speaker: 'A',
        text: 'Harap nombor kita naik cepat sikit lepas ni.',
        speakerExpression: 'worried',
        listenerExpression: 'worried',
      },
      {
        speaker: 'B',
        text: 'Nampak jururawat bergerak laju, sekejap lagi sampailah.',
        speakerExpression: 'neutral',
        listenerExpression: 'neutral',
      },
    ],
  },
  {
    id: 'pp_sarapan_kuala_perlis',
    type: 'patient_patient',
    speakerA: { kind: 'patient', waitingOnly: true },
    speakerB: { kind: 'patient', waitingOnly: true },
    lines: [
      {
        speaker: 'A',
        text: 'Lepas habis rawatan nanti ingat nak singgah makan laksa.',
        speakerExpression: 'amused',
        listenerExpression: 'amused',
      },
      {
        speaker: 'B',
        text: 'Wah, jangan lupa makan ubat dulu sebelum jalan.',
        speakerExpression: 'amused',
        listenerExpression: 'amused',
      },
    ],
  },

  // =========================================================================
  // 3. STAFF <-> PATIENT (includes all 3 user-supplied canonical examples)
  // =========================================================================
  {
    id: 'sp_nombor_tiket_bola',
    type: 'staff_patient',
    speakerA: { kind: 'staff', staffRole: 'clerk' },
    speakerB: { kind: 'patient', waitingOnly: true },
    lines: [
      {
        speaker: 'A',
        text: 'Nombor giliran masih simpan ya?',
        speakerExpression: 'neutral',
        listenerExpression: 'neutral',
      },
      {
        speaker: 'B',
        text: 'Ada, saya pegang macam tiket bola.',
        speakerExpression: 'amused',
        listenerExpression: 'amused',
      },
    ],
  },
  {
    id: 'sp_duduk_kipas_sejuk',
    type: 'staff_patient',
    speakerA: { kind: 'staff', staffRole: 'nurse' },
    speakerB: { kind: 'patient', waitingOnly: true },
    lines: [
      {
        speaker: 'A',
        text: 'Boleh duduk dulu, nanti nama dipanggil.',
        speakerExpression: 'amused',
        listenerExpression: 'neutral',
      },
      {
        speaker: 'B',
        text: 'Baik misi, kipas sini pun sejuk.',
        speakerExpression: 'amused',
        listenerExpression: 'amused',
      },
    ],
  },
  {
    id: 'sp_ubat_ikut_masa',
    type: 'staff_patient',
    speakerA: { kind: 'staff', staffRole: 'pharmacist' },
    speakerB: { kind: 'patient', recoveredOnly: true },
    lines: [
      {
        speaker: 'A',
        text: 'Ubat ikut masa ya, jangan lupa minum air.',
        speakerExpression: 'amused',
        listenerExpression: 'amused',
      },
      {
        speaker: 'B',
        text: 'Terima kasih, rasa ringan terus lepas keluar bilik.',
        speakerExpression: 'amused',
        listenerExpression: 'amused',
      },
    ],
  },
  {
    id: 'sp_sapaan_doktor_mesra',
    type: 'staff_patient',
    speakerA: { kind: 'staff', staffRole: 'mo' },
    speakerB: { kind: 'patient', waitingOnly: true },
    lines: [
      {
        speaker: 'A',
        text: 'Sabar sekejap ya, giliran hampir tiba.',
        speakerExpression: 'amused',
        listenerExpression: 'neutral',
      },
      {
        speaker: 'B',
        text: 'Baik doktor, saya tunggu elok-elok di sini.',
        speakerExpression: 'amused',
        listenerExpression: 'amused',
      },
    ],
  },
  {
    id: 'sp_lantai_kering_razak',
    type: 'staff_patient',
    preferWhenRain: true,
    speakerA: { kind: 'staff', staffRole: 'general' },
    speakerB: { kind: 'patient', waitingOnly: true },
    lines: [
      {
        speaker: 'A',
        text: 'Hati-hati sikit dekat pintu, lantai baru dilap.',
        speakerExpression: 'worried',
        listenerExpression: 'neutral',
      },
      {
        speaker: 'B',
        text: 'Terima kasih encik, berkilat bersih jadinya.',
        speakerExpression: 'amused',
        listenerExpression: 'amused',
      },
    ],
  },
  {
    id: 'sp_pulih_ucap_selamat',
    type: 'staff_patient',
    speakerA: { kind: 'staff' },
    speakerB: { kind: 'patient', recoveredOnly: true },
    lines: [
      {
        speaker: 'A',
        text: 'Dah nampak ceria semula, hati-hati pulang ya.',
        speakerExpression: 'amused',
        listenerExpression: 'amused',
      },
      {
        speaker: 'B',
        text: 'Terima kasih semua, lega betul rasa badan.',
        speakerExpression: 'amused',
        listenerExpression: 'amused',
      },
    ],
  },
];

// =========================================================================
// RARE PLAYER-ADDRESSING CONVERSATIONS (includes all 4 canonical examples)
// =========================================================================
export const PLAYER_ADDRESS_SCRIPTS: readonly PlayerAddressScript[] = [
  // 1. Canonical Staff — Encik Razak (rain / spill)
  {
    id: 'pa_staff_razak_mop',
    type: 'player_staff',
    preferWhenRain: true,
    speaker: { kind: 'staff', staffRole: 'general' },
    inviteCue: 'Encik Razak ingin bercakap sekejap.',
    promptLine: 'Tuan, mop saya dah kerja lebih masa sejak hujan turun tadi.',
    choices: [
      {
        id: 'praise_rest',
        label: 'Terima kasih Razak, rehat sekejap lepas ni.',
        reactionLine: 'Fuh, lega dengar! Lepas kering lobi ni saya minum air kejap.',
        reactionExpression: 'amused',
        moodDelta: 2,
      },
      {
        id: 'steady_keep_going',
        label: 'Bagus kerja awak, pantau pintu masuk dulu ya.',
        reactionLine: 'Beres tuan, selagi baldi ni teguh saya jaga.',
        reactionExpression: 'amused',
        moodDelta: 1,
      },
      {
        id: 'hurry_up',
        label: 'Jangan lengah, lantai basah lambatkan laluan.',
        reactionLine: 'Baik tuan… saya percepatkan lagi pusingan mop.',
        reactionExpression: 'annoyed',
        moodDelta: -1,
      },
    ],
  },

  // 2. Canonical Staff — Puan Salmah (queue mix-up)
  {
    id: 'pa_staff_salmah_giliran',
    type: 'player_staff',
    speaker: { kind: 'staff', staffRole: 'clerk' },
    inviteCue: 'Puan Salmah memanggil anda dari kaunter.',
    promptLine: 'Maaf ganggu sekejap — dua pak cik tadi tertukar nombor giliran.',
    choices: [
      {
        id: 'calm_order',
        label: 'Tak mengapa, panggil ikut masa daftar mereka.',
        reactionLine: 'Elok sangat tu tuan, dua-dua pak cik pun dah tersenyum semula.',
        reactionExpression: 'amused',
        moodDelta: 2,
      },
      {
        id: 'note_carefully',
        label: 'Catat semula perlahan-lahan, jangan kelam-kabut.',
        reactionLine: 'Terima kasih tuan, saya kemaskan rekod kaunter sekarang.',
        reactionExpression: 'amused',
        moodDelta: 1,
      },
      {
        id: 'strict_check',
        label: 'Lain kali semak dua kali sebelum serah tiket.',
        reactionLine: 'Maaf tuan, saya akan lebih berhati-hati selepas ini.',
        reactionExpression: 'worried',
        moodDelta: -1,
      },
    ],
  },

  // 3. Extra Staff — Dr. Nadia / MO check-in
  {
    id: 'pa_staff_nadia_aliran',
    type: 'player_staff',
    speaker: { kind: 'staff', staffRole: 'mo' },
    inviteCue: 'Pegawai Perubatan menghampiri anda.',
    promptLine: 'Syif hari ni meriah betul, tapi bilik rawatan masih bernafas.',
    choices: [
      {
        id: 'team_spirit',
        label: 'Tahniah pasukan, kerja yang sangat kemas hari ni.',
        reactionLine: 'Seronok dengar tuan! Pesakit pun nampak lebih tenang.',
        reactionExpression: 'amused',
        moodDelta: 2,
      },
      {
        id: 'stay_focused',
        label: 'Teruskan rentak ini sampai tutup syif nanti.',
        reactionLine: 'Insya-Allah tuan, kami cuba kekalkan tempo sekata.',
        reactionExpression: 'amused',
        moodDelta: 1,
      },
      {
        id: 'push_faster',
        label: 'Kalau boleh lajukan lagi, barisan luar masih panjang.',
        reactionLine: 'Baik tuan, kami cuba kejar mana yang sempat.',
        reactionExpression: 'worried',
        moodDelta: -1,
      },
    ],
  },

  // 4. Extra Staff — Cik Aminah / Nurse
  {
    id: 'pa_staff_aminah_kipas',
    type: 'player_staff',
    speaker: { kind: 'staff', staffRole: 'nurse' },
    inviteCue: 'Jururawat ingin berkongsi sesuatu.',
    promptLine: 'Tuan, kipas tengah tu bunyi macam cengkerik, tapi anginnya kuat.',
    choices: [
      {
        id: 'laugh_keep',
        label: 'Asalkan pesakit selesa, biarlah ia berlagu sikit.',
        reactionLine: 'Haha betul juga, bunyi latar klinik kampung!',
        reactionExpression: 'amused',
        moodDelta: 2,
      },
      {
        id: 'remind_check',
        label: 'Baik, nanti lepas syif kita minta Razak tengokkan.',
        reactionLine: 'Terima kasih tuan, senang hati pesakit yang menunggu.',
        reactionExpression: 'amused',
        moodDelta: 1,
      },
      {
        id: 'ignore_busy',
        label: 'Tak sempat fikir kipas sekarang, tumpu saringan dulu.',
        reactionLine: 'Oh, baik tuan… saya sambung panggil nama sekarang.',
        reactionExpression: 'annoyed',
        moodDelta: -1,
      },
    ],
  },

  // 5. Canonical Patient — Hujan Peribadi waiting
  {
    id: 'pa_pat_hujan_lantai_basah',
    type: 'player_patient',
    speaker: { kind: 'patient', malady: 'hujan_peribadi' },
    inviteCue: 'Seorang pesakit memandang ke arah anda.',
    promptLine: 'Tuan, lantai basah sikit bawah kerusi saya… bukan sengaja.',
    choices: [
      {
        id: 'reassure_mop',
        label: 'Tak mengapa, nanti Encik Razak bantu lapkan.',
        reactionLine: 'Alhamdulillah, lega sangat! Malu pula dengan awan sendiri.',
        reactionExpression: 'amused',
        moodDelta: 2,
      },
      {
        id: 'sit_near_fan',
        label: 'Duduk dekat kipas sikit supaya cepat kering.',
        reactionLine: 'Cadangan bijak tu tuan, rasa sejuk pun selesa.',
        reactionExpression: 'amused',
        moodDelta: 1,
      },
      {
        id: 'fold_umbrella',
        label: 'Cuba tahan awan tu sikit, lantai nanti licin.',
        reactionLine: 'Alamak… saya cuba pujuk awan ni duduk diam ya.',
        reactionExpression: 'worried',
        moodDelta: -1,
      },
    ],
  },

  // 6. Canonical Patient — Bayang Tertinggal
  {
    id: 'pa_pat_bayang_lewat',
    type: 'player_patient',
    speaker: { kind: 'patient', malady: 'bayang_tertinggal' },
    inviteCue: 'Pesakit di hadapan ingin bertanya sesuatu.',
    promptLine: 'Kalau bayang saya lambat masuk bilik rawatan, kira datang lewat ke?',
    choices: [
      {
        id: 'joke_welcome',
        label: 'Asalkan tuan sampai dulu, bayang boleh menyusul.',
        reactionLine: 'Haha, nasib baik! Kalau tak jenuh saya tarik dia.',
        reactionExpression: 'amused',
        moodDelta: 2,
      },
      {
        id: 'register_both',
        label: 'Kita kira sekali dalam satu nombor giliran, jangan risau.',
        reactionLine: 'Baguslah macam tu, terima kasih tuan.',
        reactionExpression: 'amused',
        moodDelta: 1,
      },
      {
        id: 'hurry_shadow',
        label: 'Cepat sikit panggil bayang tu masuk sekali.',
        reactionLine: 'Hish, bukan senang nak suruh bayang ikut arahan…',
        reactionExpression: 'annoyed',
        moodDelta: -1,
      },
    ],
  },

  // 7. Extra Patient — Generic waiting patient (works for any malady)
  {
    id: 'pa_pat_dewan_menunggu',
    type: 'player_patient',
    speaker: { kind: 'patient', waitingOnly: true },
    inviteCue: 'Seorang pesakit melambai perlahan ke arah anda.',
    promptLine: 'Tuan, suasana klinik hari ni teratur — cuma bunyi mesin nombor tu mendebarkan.',
    choices: [
      {
        id: 'warm_comfort',
        label: 'Bertenang ya, pasukan kami uruskan seorang demi seorang.',
        reactionLine: 'Terima kasih tuan, rasa jauh lebih selesa menunggu.',
        reactionExpression: 'amused',
        moodDelta: 2,
      },
      {
        id: 'light_banter',
        label: 'Anggap saja macam tunggu cabutan bertuah pagi ni.',
        reactionLine: 'Haha, harap nombor saya menang giliran cepat!',
        reactionExpression: 'amused',
        moodDelta: 1,
      },
      {
        id: 'curt_wait',
        label: 'Tunggu saja sampai skrin panggil nombor awak.',
        reactionLine: 'Oh… baiklah tuan, saya duduk diam saja.',
        reactionExpression: 'worried',
        moodDelta: -1,
      },
    ],
  },

  // 8. Extra Patient — Recovered patient brief farewell
  {
    id: 'pa_pat_pulih_terima_kasih',
    type: 'player_patient',
    speaker: { kind: 'patient', recoveredOnly: true },
    inviteCue: 'Pesakit yang baru pulih singgah sekejap.',
    promptLine: 'Terima kasih banyak tuan, rasa macam dapat nyawa baharu lepas keluar bilik.',
    choices: [
      {
        id: 'wish_well',
        label: 'Syukur dah sihat! Berehat cukup bila sampai rumah nanti.',
        reactionLine: 'Terima kasih tuan, nanti saya cerita pada jiran klinik ni terbaik!',
        reactionExpression: 'amused',
        moodDelta: 2,
      },
      {
        id: 'remind_meds',
        label: 'Jangan lupa habiskan ubat ikut aturan farmasi ya.',
        reactionLine: 'Siap tuan, ubat dah saya simpan elok dalam beg.',
        reactionExpression: 'amused',
        moodDelta: 1,
      },
    ],
  },
];
