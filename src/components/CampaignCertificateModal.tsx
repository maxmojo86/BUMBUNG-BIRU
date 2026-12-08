import React from 'react';
import { getDayNameBm } from '../bius/campaign';
import { SimState } from '../sim/types';

interface CampaignCertificateModalProps {
  state: SimState;
  onSetCertificateName: (name: string) => void;
  onContinueSandbox: () => void;
  onStartNewCampaign: () => void;
  onReturnTitle: () => void;
}

export const CampaignCertificateModal: React.FC<CampaignCertificateModalProps> = ({
  state,
  onSetCertificateName,
  onContinueSandbox,
  onStartNewCampaign,
  onReturnTitle,
}) => {
  const camp = state.campaign;
  if (!camp || !camp.frozenResult) return null;

  const res = camp.frozenResult;
  const bd = res.breakdown;
  const displayName = camp.certificatePlayerName.trim() || 'Pengurus Klinik Kesihatan Bandar Kangar';

  const handlePrint = () => {
    window.print();
  };

  if (!res.survived) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101C26]/75 p-4 backdrop-blur-[2px]">
        <div className="w-full max-w-2xl overflow-hidden rounded-xl border border-red-800/30 bg-[#FAF8F3] shadow-2xl">
          <div className="bg-[#7F1D1D] px-6 py-4 text-white">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-red-100">
              Laporan Penutupan Kempen · Bandar Kangar, Perlis
            </div>
            <h2 className="mt-0.5 font-display text-xl font-bold">
              Kempen Lima Hari Tidak Dapat Disempurnakan
            </h2>
          </div>

          <div className="space-y-4 px-6 py-5 text-sm text-[#1A242B]">
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-950 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold">Punca Penutupan:</span>
                <span className="font-mono font-semibold text-red-900">
                  Hari Dicapai: Hari {camp.currentDay}/{camp.totalDays} ({getDayNameBm(camp.currentDay)})
                </span>
              </div>
              <p className="leading-relaxed">{res.failureReason ?? 'Operasi klinik terpaksa dihentikan.'}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-[#D8D1C2] bg-white p-3">
                <div className="text-[11px] text-[#5A6770]">Skor Akhir</div>
                <div className="font-mono text-lg font-bold tabular-nums">{bd.totalScore}/1,000</div>
              </div>
              <div className="rounded-lg border border-[#D8D1C2] bg-white p-3">
                <div className="text-[11px] text-[#5A6770]">Lawatan Selesai</div>
                <div className="font-mono text-lg font-bold tabular-nums">{res.totalCompletedVisits}</div>
              </div>
              <div className="rounded-lg border border-[#D8D1C2] bg-white p-3">
                <div className="text-[11px] text-[#5A6770]">Gelombang Ditangani</div>
                <div className="font-mono text-lg font-bold tabular-nums">
                  {res.wavesHandledEarly + res.wavesHandledLate}/{res.totalWaves}
                </div>
              </div>
              <div className="rounded-lg border border-[#D8D1C2] bg-white p-3">
                <div className="text-[11px] text-[#5A6770]">Kod Permainan</div>
                <div className="font-mono text-base font-bold tabular-nums">{res.kodPermainan}</div>
              </div>
            </div>

            <p className="text-xs text-[#5A6770]">
              Sijil Tamat Kempen hanya dianugerahkan apabila Klinik Kesihatan Bandar Kangar kekal beroperasi
              hingga tamat syif Jumaat. Cuba semula kod permainan yang sama atau mulakan kempen baharu.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2DACB] bg-[#F2EEE4] px-6 py-3.5">
            <button
              type="button"
              onClick={onReturnTitle}
              className="rounded-lg border border-[#C9C0AE] bg-white px-4 py-2 text-xs font-semibold text-[#3C4952] hover:bg-[#F5F2EA]"
            >
              Ke Skrin Utama
            </button>
            <button
              type="button"
              onClick={onStartNewCampaign}
              className="rounded-lg bg-[#1D4E9E] px-5 py-2 text-xs font-bold text-white hover:bg-[#163D7D]"
            >
              Kempen Baharu
            </button>
          </div>
        </div>
      </div>
    );
  }

  const scoreRows: Array<{ label: string; value: number; max: number }> = [
    { label: 'Perkhidmatan Klinik (Lawatan & Masa Tunggu)', value: bd.clinicService, max: 250 },
    { label: 'Perlindungan Daerah & Integriti Klinik', value: bd.districtProtection, max: 200 },
    { label: 'Keputusan Operasi CD (Berjangkit)', value: bd.cdOutcomes, max: 150 },
    { label: 'Keputusan Operasi NCD (Tidak Berjangkit)', value: bd.ncdOutcomes, max: 150 },
    { label: 'Tindak Balas Awal Sebelum Peningkatan', value: bd.earlyContainment, max: 150 },
    { label: 'Pengurusan Kewangan & Lebihan Operasi', value: bd.financialStewardship, max: 100 },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#101C26]/75 p-4 backdrop-blur-[2px]">
      <div className="flex max-h-[96vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#1D4E9E]/35 bg-[#F4F0E6] shadow-2xl">
        {/* Non-print Action & Player Name Bar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[#DCD4C4] bg-white px-5 py-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label htmlFor="cert-player-name" className="text-xs font-semibold text-[#3C4952]">
              Nama pada Sijil (Pilihan):
            </label>
            <input
              id="cert-player-name"
              type="text"
              value={camp.certificatePlayerName}
              onChange={(e) => onSetCertificateName(e.target.value)}
              placeholder="Cth. Dr. Aiman Hakim"
              maxLength={64}
              className="w-56 rounded-md border border-[#C9C0AE] bg-[#FAF8F3] px-2.5 py-1.5 text-xs text-[#1A242B] focus:border-[#1D4E9E] focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="rounded-lg bg-[#1D4E9E] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#163D7D]"
            >
              Cetak Sijil / Simpan PDF
            </button>
            <button
              type="button"
              onClick={onContinueSandbox}
              className="rounded-lg border border-[#1F6E61]/40 bg-white px-3.5 py-2 text-xs font-semibold text-[#1F6E61] transition hover:bg-teal-50"
            >
              Teruskan Mod Bebas
            </button>
            <button
              type="button"
              onClick={onStartNewCampaign}
              className="rounded-lg border border-[#C9C0AE] bg-white px-3.5 py-2 text-xs font-semibold text-[#3C4952] transition hover:bg-[#F5F2EA]"
            >
              Kempen Baharu
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="rounded-lg border border-[#C9C0AE] bg-white px-3 py-2 text-xs font-semibold text-[#5A6770] transition hover:bg-[#F5F2EA]"
            >
              Tutup
            </button>
          </div>
        </div>

        {/* Printable A4 Landscape Certificate Sheet */}
        <div className="overflow-y-auto p-4 sm:p-6">
          <div
            id="sijil-tamat-kempen-print-root"
            className="mx-auto aspect-[297/202] w-full max-w-[920px] rounded-md border-2 border-[#1D4E9E] bg-[#FBF9F4] p-3 text-[#141C24] shadow-md"
          >
            <div className="flex h-full flex-col justify-between border border-[#B89D62] px-7 py-5">
              {/* Top Official Header Band */}
              <div className="flex items-start justify-between border-b border-[#D9CEB8] pb-3.5">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#1D4E9E]">
                    BUMBUNG BIRU · UNIT TINDAK BALAS BIUS
                  </div>
                  <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#142030]">
                    SIJIL TAMAT KEMPEN LIMA HARI
                  </h1>
                  <div className="mt-0.5 text-xs font-medium text-[#4C5A64]">
                    {res.clinicName} · {res.locationLabel}
                  </div>
                </div>

                {/* Grade Crest Box */}
                <div className="flex items-center gap-3 border border-[#1D4E9E] bg-[#1D4E9E] px-4 py-2 text-white">
                  <div className="text-right">
                    <div className="text-[9px] font-semibold uppercase tracking-[0.14em] text-blue-100">
                      Skor Akhir
                    </div>
                    <div className="font-mono text-xl font-bold tabular-nums leading-tight">
                      {bd.totalScore}
                      <span className="text-xs font-normal text-blue-200"> / 1,000</span>
                    </div>
                  </div>
                  <div className="flex h-11 w-11 items-center justify-center border border-blue-200/70 bg-white font-display text-2xl font-extrabold text-[#1D4E9E]">
                    {bd.grade}
                  </div>
                </div>
              </div>

              {/* Recipient Line */}
              <div className="py-3 text-center">
                <div className="text-[11px] uppercase tracking-[0.16em] text-[#5C6972]">
                  Dengan ini diperakui bahawa
                </div>
                <div className="mt-1 font-display text-2xl font-bold text-[#1A242B]">
                  {displayName}
                </div>
                <p className="mx-auto mt-1 max-w-2xl text-xs leading-relaxed text-[#46545E]">
                  telah menyempurnakan pengurusan syif Isnin hingga Jumaat di {res.clinicName} serta
                  menyelaraskan operasi Unit Tindak Balas BIUS di {res.locationLabel} dengan klinik kekal
                  beroperasi sepenuhnya.
                </p>
              </div>

              {/* Two-Column Breakdown & Verified Record */}
              <div className="grid grid-cols-12 gap-5 border-y border-[#E2D9C6] py-3.5">
                {/* Left 7 cols: 6-Category Normalised Score Breakdown */}
                <div className="col-span-7 space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#1D4E9E]">
                    Pecahan Skor Terhad (Maksimum 1,000)
                  </div>
                  {scoreRows.map((row) => {
                    const pct = Math.round((row.value / row.max) * 100);
                    return (
                      <div key={row.label} className="space-y-0.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-[#2A3740]">{row.label}</span>
                          <span className="font-mono font-bold tabular-nums text-[#142030]">
                            {row.value}/{row.max}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden bg-[#E7E0D0]">
                          <div className="h-full bg-[#1D4E9E]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Right 5 cols: Verified Campaign Metrics & Seed Record */}
                <div className="col-span-5 flex flex-col justify-start space-y-2 border-l border-[#E2D9C6] pl-5 text-[11px]">
                  <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#1D4E9E]">
                    Rekod Rasmi Kempen (Dibekukan)
                  </div>
                  <dl className="space-y-1.5">
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#5A6770]">Kod Permainan</dt>
                      <dd className="font-mono font-bold tabular-nums text-[#142030]">
                        {res.kodPermainan}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#5A6770]">Versi Peraturan Gelombang</dt>
                      <dd className="font-mono font-semibold text-[#142030]">{res.waveRulesVersion}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#5A6770]">Pembukaan Unit BIUS</dt>
                      <dd className="font-mono font-semibold text-[#1F6E61]">
                        {res.biusOpenedDayName && res.biusOpenedClockText
                          ? `${res.biusOpenedDayName}, ${res.biusOpenedClockText}`
                          : 'Tidak Dibuka'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#5A6770]">Jumlah Lawatan / Median</dt>
                      <dd className="font-mono font-semibold tabular-nums text-[#142030]">
                        {res.totalCompletedVisits} · {res.averageMedianWaitMinutes.toFixed(1)} min
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#5A6770]">Gelombang (Awal / Lewat / Terlepas)</dt>
                      <dd className="font-mono font-semibold tabular-nums text-[#142030]">
                        {res.wavesHandledEarly} / {res.wavesHandledLate} / {res.wavesMissed}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#5A6770]">Daerah / Integriti / Tunai</dt>
                      <dd className="font-mono font-semibold tabular-nums text-[#142030]">
                        {res.finalDistrictConditionPct}% · {res.finalClinicIntegrityPct}% · RM{' '}
                        {res.finalCashRm.toLocaleString('ms-MY')}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              {/* Official Signature Footer */}
              <div className="flex items-end justify-between pt-3 text-[11px] text-[#5A6770]">
                <div>
                  <div className="font-semibold text-[#1A242B]">Tarikh Tamat Kempen</div>
                  <div className="font-mono text-xs text-[#142030]">{res.completionDateDisplay}</div>
                </div>
                <div className="text-center">
                  <div className="mx-auto mb-1 h-px w-44 bg-[#9AA5AE]" />
                  <div className="font-semibold text-[#1A242B]">Pegawai Kesihatan Daerah (Fiksyen)</div>
                  <div className="text-[10px]">Pejabat Kesihatan Daerah Bandar Kangar, Perlis</div>
                </div>
                <div className="text-right font-mono text-[10px] text-[#6B7780]">
                  <div>BUMBUNG BIRU · {res.waveRulesVersion}</div>
                  <div>Rekod skor dibekukan pada penutupan Jumaat</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
