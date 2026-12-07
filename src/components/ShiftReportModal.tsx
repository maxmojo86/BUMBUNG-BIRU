import React from 'react';
import { Check, X, RotateCcw, Play, Sparkles } from 'lucide-react';
import { ROLE_SHORT_LABELS } from '../sim/data';
import { ShiftReport } from '../sim/types';

interface ShiftReportModalProps {
  report: ShiftReport;
  seed: number;
  onReplaySeed: () => void;
  onNewShift: () => void;
  onContinueSandbox: () => void;
}

export const ShiftReportModal: React.FC<ShiftReportModalProps> = ({
  report,
  seed,
  onReplaySeed,
  onNewShift,
  onContinueSandbox,
}) => {
  const { targets } = report;

  return (
    <div className="fixed inset-0 z-50 bg-[#14202B]/65 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-2xl bg-[#F7F5EF] border border-[#CFCAC0] rounded-xl shadow-lg overflow-hidden my-auto">
        {/* Top cobalt accent strip */}
        <div className="h-2 bg-[#1D4E9E]" />

        <div className="p-6 space-y-6 max-h-[88vh] overflow-y-auto">
          <div className="flex items-start justify-between gap-4 border-b border-[#DED9CC] pb-4">
            <div>
              <div className="text-xs text-[#5E6E78]">
                Laporan Tamat Syif · Klinik Kesihatan Bandar Kangar · Isnin Pagi (08:00–12:00) · Kod Simulasi {seed}
              </div>
              <h2 className="font-display text-2xl font-extrabold text-[#143672] mt-1">
                {targets.allMet
                  ? 'Syif Isnin Pagi Berjaya!'
                  : 'Syif Isnin Pagi Tamat — Perlu Penambahbaikan'}
              </h2>
            </div>
          </div>

          {/* 3 Clear Targets Evaluation */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 bg-white border border-[#DED9CC] rounded-lg space-y-1">
              <div className="flex items-center justify-between text-xs text-[#5E6E78]">
                <span>Lawatan Selesai</span>
                <span
                  className={`inline-flex items-center gap-0.5 font-semibold ${
                    targets.visitsMet ? 'text-[#1F6E61]' : 'text-[#C0392B]'
                  }`}
                >
                  {targets.visitsMet ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                  {targets.visitsMet ? 'Tercapai' : 'Belum'}
                </span>
              </div>
              <div className="font-mono text-2xl font-bold tabular-nums text-[#1A242B]">
                {report.completedVisits}
              </div>
              <div className="text-[11px] text-[#6E7E88]">Sasaran: &ge; {targets.visitsTarget}</div>
            </div>

            <div className="p-3.5 bg-white border border-[#DED9CC] rounded-lg space-y-1">
              <div className="flex items-center justify-between text-xs text-[#5E6E78]">
                <span>Median Menunggu</span>
                <span
                  className={`inline-flex items-center gap-0.5 font-semibold ${
                    targets.medianWaitMet ? 'text-[#1F6E61]' : 'text-[#C0392B]'
                  }`}
                >
                  {targets.medianWaitMet ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                  {targets.medianWaitMet ? 'Tercapai' : 'Melebihi'}
                </span>
              </div>
              <div className="font-mono text-2xl font-bold tabular-nums text-[#1A242B]">
                {report.medianWaitMinutes} min
              </div>
              <div className="text-[11px] text-[#6E7E88]">Sasaran: &lt; {targets.medianWaitTarget} minit</div>
            </div>

            <div className="p-3.5 bg-white border border-[#DED9CC] rounded-lg space-y-1">
              <div className="flex items-center justify-between text-xs text-[#5E6E78]">
                <span>Baki Peruntukan</span>
                <span
                  className={`inline-flex items-center gap-0.5 font-semibold ${
                    targets.budgetMet ? 'text-[#1F6E61]' : 'text-[#C0392B]'
                  }`}
                >
                  {targets.budgetMet ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                  {targets.budgetMet ? 'Positif' : 'Defisit'}
                </span>
              </div>
              <div
                className={`font-mono text-2xl font-bold tabular-nums ${
                  report.remainingCash < 0 ? 'text-[#C0392B]' : 'text-[#143672]'
                }`}
              >
                RM {report.remainingCash.toLocaleString('en-MY')}
              </div>
              <div className="text-[11px] text-[#6E7E88]">
                Jumlah dibelanja: RM {report.totalSpent.toLocaleString('en-MY')}
              </div>
            </div>
          </div>

          {/* Outcome Breakdown (each patient counted once) */}
          <div className="grid grid-cols-4 gap-3 border-t border-b border-[#DED9CC] py-3 text-center">
            <div>
              <div className="text-[11px] text-[#5E6E78]">Jumlah Tiba</div>
              <div className="font-mono text-base font-semibold tabular-nums">{report.totalArrived}</div>
            </div>
            <div>
              <div className="text-[11px] text-[#5E6E78]">Dirujuk</div>
              <div className="font-mono text-base font-semibold tabular-nums text-[#B86512]">
                {report.referredVisits}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#5E6E78]">Pulang Awal</div>
              <div className="font-mono text-base font-semibold tabular-nums text-[#C0392B]">
                {report.leftCount}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#5E6E78]">Belum Selesai</div>
              <div className="font-mono text-base font-semibold tabular-nums text-[#4A5A64]">
                {report.unresolvedCount}
              </div>
            </div>
          </div>

          {/* Staff Fatigue & Spending Split */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
            <div className="space-y-2">
              <div className="font-semibold text-[#1A242B]">
                Kelesuan Staf (Purata {report.averageStaffFatigue}%)
              </div>
              <div className="space-y-1.5">
                {report.staffSummary.map((st) => (
                  <div
                    key={st.id}
                    className="flex items-center justify-between py-1 border-b border-[#EAE5D8] last:border-0"
                  >
                    <span className="text-[#2A3842] truncate">
                      {st.name}{' '}
                      <span className="text-[#6E7E88]">({ROLE_SHORT_LABELS[st.role]})</span>
                    </span>
                    <span className="font-mono tabular-nums text-[#1A242B] shrink-0">
                      {st.servedCount} kes · {st.fatigue}%
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-[#1A242B]">Pecahan Kewangan</div>
              <div className="space-y-1.5">
                <div className="flex justify-between py-1 border-b border-[#EAE5D8]">
                  <span className="text-[#4A5A64]">Binaan &amp; Pintu</span>
                  <span className="font-mono tabular-nums">-RM {report.spendingByCategory.construction}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#EAE5D8]">
                  <span className="text-[#4A5A64]">Perabot &amp; Naik Taraf</span>
                  <span className="font-mono tabular-nums">-RM {report.spendingByCategory.furniture}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#EAE5D8]">
                  <span className="text-[#4A5A64]">Staf Gantian</span>
                  <span className="font-mono tabular-nums">-RM {report.spendingByCategory.staffing}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#EAE5D8]">
                  <span className="text-[#4A5A64]">Bekalan Klinikal &amp; Stok</span>
                  <span className="font-mono tabular-nums">
                    -RM {report.spendingByCategory.supplies + report.spendingByCategory.stock}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#EAE5D8]">
                  <span className="text-[#4A5A64]">Utiliti &amp; Operasi</span>
                  <span className="font-mono tabular-nums">-RM {report.spendingByCategory.overhead}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#EAE5D8] text-[#1F6E61] font-medium">
                  <span>Geran Prestasi PKD</span>
                  <span className="font-mono tabular-nums">+RM {report.grantEarnedRm}</span>
                </div>
                {report.contractEarnedRm > 0 && (
                  <div className="flex justify-between py-1 border-b border-[#EAE5D8] text-[#1F6E61] font-medium">
                    <span>Program Saringan Komuniti</span>
                    <span className="font-mono tabular-nums">+RM {report.contractEarnedRm}</span>
                  </div>
                )}
                {report.vendingEarnedRm > 0 && (
                  <div className="flex justify-between py-1 text-[#1F6E61] font-medium">
                    <span>Jualan Mesin Layan Diri</span>
                    <span className="font-mono tabular-nums">+RM {report.vendingEarnedRm}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-[#DED9CC]">
            <button
              onClick={onReplaySeed}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-white hover:bg-[#ECE8DD] text-[#1A242B] border border-[#C8C2B4] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Ulang Syif Ini
            </button>
            <button
              onClick={onNewShift}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-white hover:bg-[#ECE8DD] text-[#1A242B] border border-[#C8C2B4] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Syif Baharu
            </button>
            <button
              onClick={onContinueSandbox}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1D4E9E] hover:bg-[#163D7D] text-white rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Teruskan Mod Bebas
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
