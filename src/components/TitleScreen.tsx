import React, { useState } from 'react';
import { Play, RotateCcw, FolderOpen, Copy, Check } from 'lucide-react';
import { formatDayClockFromMinuteOfDay, getDayNameBm, WAVE_RULES_VERSION } from '../bius/campaign';
import { formatGameClock, TICKS_PER_GAME_MINUTE } from '../sim/data';
import { SavePayload, ScenarioId } from '../sim/types';

interface TitleScreenProps {
  savedGame: SavePayload | null;
  defaultSeed: number;
  onStartNew: (seed: number, scenarioId: ScenarioId) => void;
  onContinue: () => void;
  onReplaySeed: (seed: number, scenarioId: ScenarioId) => void;
}

const HERO_IMAGE_PATH = '/src/assets/images/bumbung_biru_clinic_hero_1796601027888.jpg';

export const TitleScreen: React.FC<TitleScreenProps> = ({
  savedGame,
  defaultSeed,
  onStartNew,
  onContinue,
  onReplaySeed,
}) => {
  const [imgError, setImgError] = useState(false);
  const [seedInput, setSeedInput] = useState(String(defaultSeed));
  const [scenarioId, setScenarioId] = useState<ScenarioId>('kempen_5_hari');
  const [copiedCode, setCopiedCode] = useState(false);

  const isCampaign = scenarioId === 'kempen_5_hari';
  const isGabungan = scenarioId === 'isnin_pagi_gabungan';

  const parsedSeed = () => {
    const n = parseInt(seedInput, 10);
    return Number.isFinite(n) && n > 0 ? n : defaultSeed;
  };

  const handleCopyCode = () => {
    const codeText = String(parsedSeed());
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(codeText).then(() => {
        setCopiedCode(true);
        window.setTimeout(() => setCopiedCode(false), 1800);
      }).catch(() => {});
    }
  };

  const savedLabel = (() => {
    if (!savedGame) return '';
    const st = savedGame.state;
    if (st.campaign?.active) {
      const minOfDay = Math.floor(st.tick / TICKS_PER_GAME_MINUTE);
      const clock = formatDayClockFromMinuteOfDay(minOfDay, st.campaign.hours);
      return `Hari ${st.campaign.currentDay}/${st.campaign.totalDays} · ${getDayNameBm(st.campaign.currentDay)} ${clock} · RM ${st.cash}`;
    }
    return `${formatGameClock(st.tick)} · RM ${st.cash}`;
  })();

  return (
    <div className="min-h-screen w-full bg-[#F5F2EA] text-[#1A242B] flex flex-col justify-between overflow-y-auto">
      {/* Subtle cobalt-blue corrugated top eaves bar */}
      <div className="h-2.5 w-full bg-[#1D4E9E]" />

      <main className="mx-auto w-full max-w-6xl px-6 py-10 lg:py-14 flex-1 flex flex-col justify-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          {/* Left editorial briefing */}
          <div className="lg:col-span-5 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="text-xs font-medium text-[#52626D] flex items-center gap-2">
                <span>Klinik Kesihatan Bandar Kangar, Perlis</span>
                <span aria-hidden="true">·</span>
                <span>
                  {isCampaign
                    ? `Kempen Lima Hari (${WAVE_RULES_VERSION})`
                    : isGabungan
                      ? 'Senario 02: Kes Gabungan'
                      : 'Senario 01: Isnin Pagi'}
                </span>
              </div>

              <h1
                className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-[#143672] leading-[1.06]"
                style={{ textWrap: 'balance' }}
              >
                BUMBUNG BIRU
              </h1>

              <p className="text-[15px] leading-relaxed text-[#34434D]">
                {isCampaign
                  ? 'Kendalikan Klinik Kesihatan Bandar Kangar dari Isnin hingga Jumaat. Bina lebihan operasi mampan untuk membuka Unit Tindak Balas BIUS, kerahkan staf klinik menghadapi lima gelombang daripada 12 raksasa penyakit BIUS!, dan tamatkan Jumaat untuk Sijil Tamat Kempen.'
                  : isGabungan
                    ? 'Syif pagi di Bandar Kangar yang sarat dengan Kes Gabungan dua gejala serentak dan peruntukan permulaan sederhana. Rancang naik taraf peralatan pakar atau gabungan, serta bina lebihan operasi mampan untuk membuka Unit Tindak Balas BIUS.'
                    : 'Urus Klinik Kesihatan Bandar Kangar di Perlis dari jam 08:00 hingga 12:00 tengah hari. Tangani giliran pesakit, bina bilik baharu, capai lebihan operasi mampan dan kerahkan staf anda dalam operasi taktikal Unit Tindak Balas BIUS.'}
              </p>
            </div>

            {/* Scenario Switcher (Kempen Lima Hari + 2 classic Isnin Pagi scenarios) */}
            <div className="space-y-2">
              <button
                onClick={() => setScenarioId('kempen_5_hari')}
                className={`w-full p-3 text-left rounded-lg border transition-colors cursor-pointer ${
                  isCampaign
                    ? 'bg-[#1D4E9E] border-[#143672] text-white'
                    : 'bg-white border-[#CFCAC0] text-[#1A242B] hover:bg-[#ECE8DD]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">Kempen Lima Hari (Isnin–Jumaat)</span>
                  <span className={`font-mono text-[11px] ${isCampaign ? 'text-[#D6E5FA]' : 'text-[#1F6E61] font-semibold'}`}>
                    12 Raksasa BIUS!
                  </span>
                </div>
                <div className={`text-[11px] mt-0.5 ${isCampaign ? 'text-[#D6E5FA]' : 'text-[#5E6E78]'}`}>
                  5 syif berturut-turut · 5 gelombang berbenih · Skor &amp; Sijil Tamat Kempen · RM 4,500
                </div>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setScenarioId('isnin_pagi')}
                  className={`p-2.5 text-left rounded-lg border transition-colors cursor-pointer ${
                    scenarioId === 'isnin_pagi'
                      ? 'bg-[#1D4E9E] border-[#143672] text-white'
                      : 'bg-white border-[#CFCAC0] text-[#1A242B] hover:bg-[#ECE8DD]'
                  }`}
                >
                  <div className="text-xs font-bold">Isnin Pagi</div>
                  <div className={`text-[11px] mt-0.5 ${scenarioId === 'isnin_pagi' ? 'text-[#D6E5FA]' : 'text-[#5E6E78]'}`}>
                    Syif Klasik · RM 4,500
                  </div>
                </button>
                <button
                  onClick={() => setScenarioId('isnin_pagi_gabungan')}
                  className={`p-2.5 text-left rounded-lg border transition-colors cursor-pointer ${
                    isGabungan
                      ? 'bg-[#1D4E9E] border-[#143672] text-white'
                      : 'bg-white border-[#CFCAC0] text-[#1A242B] hover:bg-[#ECE8DD]'
                  }`}
                >
                  <div className="text-xs font-bold">Isnin Pagi: Kes Gabungan</div>
                  <div className={`text-[11px] mt-0.5 ${isGabungan ? 'text-[#D6E5FA]' : 'text-[#5E6E78]'}`}>
                    Cabaran Naik Taraf · RM 3,600
                  </div>
                </button>
              </div>
            </div>

            {/* Scenario Targets — clean unboxed typographic strip */}
            <div className="border-t border-b border-[#D8D3C5] py-4 grid grid-cols-3 gap-4">
              <div>
                <div className="text-xs text-[#5E6E78]">
                  {isCampaign ? 'Tempoh Kempen' : 'Sasaran Lawatan'}
                </div>
                <div className="font-mono text-lg font-semibold text-[#1A242B] tabular-nums mt-0.5">
                  {isCampaign ? 'Isnin–Jumaat' : '20+ selesai'}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#5E6E78]">
                  {isCampaign ? 'Gelombang BIUS!' : 'Median Menunggu'}
                </div>
                <div className="font-mono text-lg font-semibold text-[#1A242B] tabular-nums mt-0.5">
                  {isCampaign ? '5 berbenih' : '< 25 minit'}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#5E6E78]">Peruntukan Awal</div>
                <div className="font-mono text-lg font-semibold text-[#1D4E9E] tabular-nums mt-0.5">
                  {isGabungan ? 'RM 3,600' : 'RM 4,500'}
                </div>
              </div>
            </div>

            {/* Action buttons */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() => onStartNew(Math.floor(Date.now() % 899999) + 100000, scenarioId)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#1D4E9E] hover:bg-[#163D7D] text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4E9E]"
                >
                  <Play className="w-4 h-4" />
                  {isCampaign ? 'Kempen Baharu' : 'Syif Baharu'}
                </button>

                {savedGame && (
                  <button
                    onClick={onContinue}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 bg-white hover:bg-[#ECE8DD] text-[#1A242B] border border-[#C8C2B4] text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FolderOpen className="w-4 h-4 text-[#1D4E9E]" />
                    Sambung ({savedLabel})
                  </button>
                )}
              </div>

              {/* Deterministic Seed Replay Row */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <label htmlFor="seed-input" className="text-xs text-[#5E6E78] whitespace-nowrap">
                  Kod Permainan:
                </label>
                <input
                  id="seed-input"
                  type="text"
                  inputMode="numeric"
                  value={seedInput}
                  onChange={(e) => setSeedInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 8))}
                  className="w-24 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#CFCAC0] rounded-md text-[#1A242B] focus:outline-none focus:border-[#1D4E9E]"
                />
                <button
                  type="button"
                  onClick={handleCopyCode}
                  title="Salin Kod Permainan"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white hover:bg-[#ECE8DD] border border-[#CFCAC0] text-[#34434D] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedCode ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#1F6E61]" />
                      Disalin
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Salin
                    </>
                  )}
                </button>
                <button
                  onClick={() => onReplaySeed(parsedSeed(), scenarioId)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1D4E9E] hover:bg-[#1D4E9E]/10 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Main Semula dengan Kod Ini
                </button>
              </div>
            </div>
          </div>

          {/* Right Hero Artwork — iconic cobalt-blue roof silhouette */}
          <div className="lg:col-span-7 flex flex-col">
            <div className="relative w-full h-full min-h-[300px] lg:min-h-[420px] rounded-xl overflow-hidden border border-[#CFCAC0] bg-[#DCE4DC]">
              {!imgError ? (
                <img
                  src={HERO_IMAGE_PATH}
                  alt="Ilustrasi Klinik Kesihatan Bandar Kangar berbumbung logam biru kobalt di Perlis"
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                /* Crisp architectural cobalt-blue roof fallback SVG */
                <div className="w-full h-full flex items-center justify-center p-8 bg-gradient-to-b from-[#DCE7EC] to-[#C8D8C2]">
                  <svg viewBox="0 0 640 360" className="w-full h-full max-w-lg" aria-hidden="true">
                    <rect x="0" y="255" width="640" height="105" fill="#B5C49E" />
                    <rect x="115" y="160" width="410" height="120" fill="#7EA8A3" stroke="#2D4245" strokeWidth="3" />
                    <polygon points="85,165 320,62 555,165" fill="#1D4E9E" stroke="#122F63" strokeWidth="3" />
                    <polygon points="105,165 235,108 355,165" fill="#2A61B8" stroke="#122F63" strokeWidth="2.5" />
                    <rect x="165" y="195" width="90" height="85" fill="#DCE9E6" stroke="#2D4245" strokeWidth="2" />
                    <rect x="295" y="195" width="75" height="50" fill="#E9EFEF" stroke="#2D4245" strokeWidth="2" />
                    <rect x="405" y="195" width="75" height="50" fill="#E9EFEF" stroke="#2D4245" strokeWidth="2" />
                  </svg>
                </div>
              )}

              {/* Measured bottom caption scrim */}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#111B24]/85 via-[#111B24]/45 to-transparent px-5 py-4 flex items-end justify-between gap-4">
                <div className="text-xs text-[#F2EFE8]">
                  <span className="font-semibold">
                    {isCampaign ? 'Kempen Lima Hari · Isnin–Jumaat (08:00–12:20)' : 'Isnin, 08:00 pagi'}
                  </span>
                  <span className="mx-2 opacity-60">·</span>
                  <span className="opacity-90">
                    {isCampaign
                      ? 'Klinik Kesihatan Bandar Kangar, 5 staf permulaan, 5 gelombang berbenih daripada 12 raksasa BIUS!'
                      : '5 staf permulaan, 1 MO bertugas, ramalan hujan lebat pertengahan syif'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-[#DED9CC] px-6 py-3 text-xs text-[#64747E] flex flex-wrap items-center justify-between gap-4 max-w-6xl mx-auto w-full">
        <div>Kawalan: Seret klik kanan / WASD untuk gerak peta · Roda tetikus untuk zum · R untuk putar perabot · Space untuk jeda</div>
        <div>Simulasi luar talian sepenuhnya</div>
      </footer>
    </div>
  );
};
