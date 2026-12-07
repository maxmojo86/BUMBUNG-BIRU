import React from 'react';
import {
  computeCampaignScoreBreakdown,
  formatDayClockFromMinuteOfDay,
  getDayNameBm,
  getTomorrowForecastIncidents,
} from '../bius/campaign';
import { SimState } from '../sim/types';

interface DailyCloseModalProps {
  state: SimState;
  onStartNextDay: () => void;
  onOpenBiusPanel: () => void;
  onReturnTitle: () => void;
}

export const DailyCloseModal: React.FC<DailyCloseModalProps> = ({
  state,
  onStartNextDay,
  onOpenBiusPanel,
  onReturnTitle,
}) => {
  const camp = state.campaign;
  if (!camp || !camp.active) return null;

  const todayRecord =
    camp.dailyRecords.find((r) => r.day === camp.currentDay) ??
    camp.dailyRecords[camp.dailyRecords.length - 1];
  const score = computeCampaignScoreBreakdown(state);
  const tomorrowWaves = getTomorrowForecastIncidents(camp);
  const nextDayName = getDayNameBm(camp.currentDay + 1);
  const unresolvedActiveWaves = camp.incidents.filter(
    (i) => i.status === 'alerted' || i.status === 'escalated'
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101C26]/70 p-4 backdrop-blur-[2px]">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#1D4E9E]/30 bg-[#FAF8F3] shadow-2xl">
        {/* Cobalt Roof Header */}
        <div className="border-b border-[#1D4E9E]/20 bg-[#1D4E9E] px-6 py-4 text-white">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-blue-100">
                Kempen Lima Hari · Klinik Kesihatan Bandar Kangar, Perlis
              </div>
              <h2 className="mt-0.5 font-display text-xl font-bold tracking-tight">
                Syif {getDayNameBm(camp.currentDay)} Tamat (Hari {camp.currentDay}/{camp.totalDays})
              </h2>
            </div>
            <div className="text-right font-mono text-xs text-blue-100">
              <div>Kod Permainan: {camp.kodPermainan}</div>
              <div>Skor Semasa: {score.totalScore}/1,000 ({score.grade})</div>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-[#1A242B]">
          {/* Daily Metrics Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-[#D8D1C2] bg-white px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-[#5A6770]">Lawatan Selesai</div>
              <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-[#1A242B]">
                {todayRecord?.completedVisits ?? 0}
              </div>
              <div className="text-[11px] text-[#6B7780]">
                Belum selesai: {todayRecord?.unresolvedCount ?? 0} · Pulang: {todayRecord?.leftCount ?? 0}
              </div>
            </div>

            <div className="rounded-lg border border-[#D8D1C2] bg-white px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-[#5A6770]">Median Masa Tunggu</div>
              <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-[#1A242B]">
                {(todayRecord?.medianWaitMinutes ?? 0).toFixed(1)} min
              </div>
              <div className="text-[11px] text-[#6B7780]">
                Purata: {(todayRecord?.averageWaitMinutes ?? 0).toFixed(1)} min
              </div>
            </div>

            <div className="rounded-lg border border-[#D8D1C2] bg-white px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-[#5A6770]">Tunai & Lebihan</div>
              <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-[#1D4E9E]">
                RM {state.cash.toLocaleString('ms-MY')}
              </div>
              <div className="font-mono text-[11px] tabular-nums text-[#35635B]">
                {state.bius.rollingSurplusPerMin >= 0 ? '+' : ''}
                RM {state.bius.rollingSurplusPerMin.toFixed(2)}/min
              </div>
            </div>

            <div className="rounded-lg border border-[#D8D1C2] bg-white px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-[#5A6770]">Daerah & Integriti</div>
              <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-[#1A242B]">
                {camp.districtConditionPct}% / {camp.clinicIntegrityPct}%
              </div>
              <div className="text-[11px] text-[#6B7780]">
                BIUS: {state.bius.facilityUnlocked ? 'Aktif' : state.bius.qualified ? 'Layak Dibeli' : 'Belum Layak'}
              </div>
            </div>
          </div>

          {/* Pending Unresolved Active Waves Notice */}
          {unresolvedActiveWaves.length > 0 && (
            <div className="rounded-lg border border-amber-400/70 bg-amber-50 px-4 py-3 text-xs text-amber-950">
              <div className="font-semibold">
                Amaran Gelombang Aktif Belum Ditangani ({unresolvedActiveWaves.length})
              </div>
              <p className="mt-1 leading-relaxed text-amber-900">
                Gelombang yang masih aktif dibawa ke syif esok bersama jam tarikh akhirnya. Pastikan Unit
                Tindak Balas BIUS dibuka dan skuad dikerah sebelum peningkatan ancaman.
              </p>
            </div>
          )}

          {/* Tomorrow's Forecast Section */}
          <div className="rounded-lg border border-[#D8D1C2] bg-white p-4">
            <div className="flex items-center justify-between border-b border-[#ECE6D9] pb-2">
              <h3 className="font-display text-sm font-bold text-[#1A242B]">
                Ramalan Esok · Hari {camp.currentDay + 1} ({nextDayName}, 08:00–12:20)
              </h3>
              <span className="font-mono text-[11px] text-[#5A6770]">
                Rehat semalaman: -45% kelesuan staf
              </span>
            </div>

            {tomorrowWaves.length === 0 ? (
              <p className="mt-3 text-xs text-[#5A6770]">
                Tiada gelombang raksasa baharu dijadualkan esok. Gunakan syif esok untuk mengukuhkan lebihan
                operasi, menambah naik taraf bilik, atau membuka kemudahan Unit Tindak Balas BIUS.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {tomorrowWaves.map((inc) => (
                  <div
                    key={inc.incidentId}
                    className="rounded-md border border-[#E2DACB] bg-[#FAF8F3] px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold text-[#1A242B]">
                        Gelombang {inc.waveNumber}: {inc.monsterNameBm} ({inc.category}) — {inc.operationTitle}
                      </div>
                      <div className="font-mono text-[11px] tabular-nums text-[#1D4E9E]">
                        Amaran {getDayNameBm(inc.alertDay)}{' '}
                        {formatDayClockFromMinuteOfDay(inc.alertMinuteOfDay, camp.hours)} · Meningkat{' '}
                        {getDayNameBm(inc.escalationDay)}{' '}
                        {formatDayClockFromMinuteOfDay(inc.escalationMinuteOfDay, camp.hours)}
                      </div>
                    </div>
                    <div className="mt-1 text-[11px] text-[#4E5B64]">
                      Kawasan: {inc.districtArea} · Corak asas: {inc.baseWarningBm}
                    </div>
                    <div className="mt-0.5 text-[11px] font-medium text-[#9A3412]">
                      Jika lewat: {inc.escalationWarningBm.replace(/^Eskalasi Lewat:\s*/i, '')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Carry-forward Summary */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6DFD1] pt-3 text-xs text-[#5A6770]">
            <span>
              Dibawa ke {nextDayName}: susun atur bilik ({state.rooms.length}), perabot & naik taraf (
              {state.fixtures.length}), roster staf ({state.staff.length}), stok, tunai, dan status BIUS.
            </span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2DACB] bg-[#F2EEE4] px-6 py-3.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onReturnTitle}
              className="rounded-lg border border-[#C9C0AE] bg-white px-3.5 py-2 text-xs font-semibold text-[#3C4952] transition hover:bg-[#F5F2EA]"
            >
              Ke Skrin Utama
            </button>
            <button
              type="button"
              onClick={onOpenBiusPanel}
              className="rounded-lg border border-[#1D4E9E]/35 bg-white px-3.5 py-2 text-xs font-semibold text-[#1D4E9E] transition hover:bg-blue-50"
            >
              Semak Panel BIUS
            </button>
          </div>
          <button
            type="button"
            onClick={onStartNextDay}
            className="rounded-lg bg-[#1D4E9E] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#163D7D]"
          >
            Mula Hari Seterusnya ({nextDayName}) →
          </button>
        </div>
      </div>
    </div>
  );
};
