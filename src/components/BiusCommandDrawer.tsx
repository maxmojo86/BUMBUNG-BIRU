import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Shield,
  CheckCircle2,
  AlertTriangle,
  BookOpen,
  Users,
  Rocket,
  Sparkles,
  CalendarClock,
} from 'lucide-react';
import { ROLE_SHORT_LABELS } from '../sim/data';
import { SimCommand, SimState } from '../sim/types';
import {
  computeCampaignScoreBreakdown,
  formatDayClockFromMinuteOfDay,
  getDayNameBm,
  WAVE_RULES_VERSION,
} from '../bius/campaign';
import {
  BIUS_MONSTER_DOSSIER,
  BIUS_OPERATIONS_META,
  BIUS_POSTER_SHEET_1,
  BIUS_POSTER_SHEET_2,
} from '../bius/dossier';
import {
  BIUS_INITIAL_PKD_BUDGET_RM,
  getDeployableClinicStaff,
  getRollingOperatingBreakdown,
  previewDeploymentCoverageGaps,
} from '../bius/economy';
import { ROLE_TACTICAL_ACTIONS } from '../bius/tacticsEngine';
import { BiusOperationId, CampaignIncident } from '../bius/types';

interface BiusCommandDrawerProps {
  state: SimState;
  onClose: () => void;
  onOpenStaffDrawer: () => void;
  onCommand: (cmd: SimCommand) => void;
}

function getIncidentStatusMeta(status: CampaignIncident['status']): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'scheduled':
      return { label: 'Dijadualkan', className: 'text-[#5E6E78]' };
    case 'alerted':
      return { label: 'Amaran Awal', className: 'text-[#1D4E9E] font-bold' };
    case 'escalated':
      return { label: 'Meningkat!', className: 'text-[#C0392B] font-bold' };
    case 'in_progress':
      return { label: 'Sedang Dikerah', className: 'text-[#1D4E9E] font-bold' };
    case 'resolved_early':
      return { label: 'Selesai Awal', className: 'text-[#1F6E61] font-bold' };
    case 'resolved_late':
      return { label: 'Selesai Lewat', className: 'text-[#B86512] font-bold' };
    case 'partial':
      return { label: 'Separa', className: 'text-[#B86512] font-semibold' };
    case 'missed':
      return { label: 'Terlepas', className: 'text-[#991B1B] font-bold' };
    case 'failed':
      return { label: 'Gagal', className: 'text-[#991B1B] font-bold' };
  }
}

export const BiusCommandDrawer: React.FC<BiusCommandDrawerProps> = ({
  state,
  onClose,
  onOpenStaffDrawer,
  onCommand,
}) => {
  const bius = state.bius;
  const camp = state.campaign?.active ? state.campaign : null;

  const [selectedOpId, setSelectedOpId] = useState<BiusOperationId>('op_tekanan_kangar');
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [showDossier, setShowDossier] = useState(false);
  const [dossierSeries, setDossierSeries] = useState<'I' | 'II'>('I');

  const activeCampaignIncidents = useMemo(
    () =>
      camp
        ? camp.incidents.filter((inc) => inc.status === 'alerted' || inc.status === 'escalated')
        : [],
    [camp]
  );

  // Keep selectedIncidentId pinned to an active deployable incident in Kempen Lima Hari
  useEffect(() => {
    if (!camp) return;
    if (
      selectedIncidentId &&
      activeCampaignIncidents.some((inc) => inc.incidentId === selectedIncidentId)
    ) {
      return;
    }
    setSelectedIncidentId(activeCampaignIncidents[0]?.incidentId ?? null);
  }, [camp, activeCampaignIncidents, selectedIncidentId]);

  const selectedIncident = useMemo(
    () =>
      activeCampaignIncidents.find((inc) => inc.incidentId === selectedIncidentId) ??
      activeCampaignIncidents[0] ??
      null,
    [activeCampaignIncidents, selectedIncidentId]
  );

  const deployableStaff = useMemo(() => getDeployableClinicStaff(state), [state]);
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>(() => {
    const preferred = ['mo', 'general', 'nurse', 'clerk', 'pharmacist'];
    const picked: string[] = [];
    for (const r of preferred) {
      const found = deployableStaff.find((s) => s.role === r && !picked.includes(s.id));
      if (found) picked.push(found.id);
      if (picked.length === 3) break;
    }
    return picked;
  });

  // Ensure selected IDs stay valid if staff changes
  const validSelectedIds = selectedStaffIds.filter((id) =>
    deployableStaff.some((s) => s.id === id)
  );
  const coverageGaps = useMemo(
    () => previewDeploymentCoverageGaps(state, validSelectedIds),
    [state, validSelectedIds]
  );

  const rolling = getRollingOperatingBreakdown(state);
  const sustainPct = Math.min(
    100,
    Math.round((bius.consecutiveQualifiedMinutes / Math.max(1, bius.sustainMinutesRequired)) * 100)
  );
  const afterFacilityPurchase = state.cash - bius.facilityCostRm;
  const selectedOpMeta = BIUS_OPERATIONS_META.find((o) => o.id === selectedOpId)!;
  const campaignScore = camp ? computeCampaignScoreBreakdown(state) : null;

  const toggleStaff = (staffId: string) => {
    setSelectedStaffIds((prev) => {
      if (prev.includes(staffId)) {
        return prev.filter((id) => id !== staffId);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), staffId];
      }
      return [...prev, staffId];
    });
  };

  const deployAbsenceMinutes = camp
    ? selectedIncident?.status === 'escalated'
      ? 22
      : 18
    : selectedOpMeta.campaignTimeMinutes;

  const canDeploy = camp
    ? validSelectedIds.length === 3 && Boolean(selectedIncident) && !state.shiftEnded
    : validSelectedIds.length === 3 && !state.shiftEnded;

  return (
    <>
      {/* Header */}
      <div className="px-4 py-3 border-b border-[#DED9CC] flex items-center justify-between">
        <div>
          <h2 className="font-display font-bold text-sm text-[#143672] flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-[#1D4E9E]" />
            Unit Tindak Balas BIUS
          </h2>
          <div className="text-[11px] text-[#5E6E78]">
            Klinik Kesihatan Bandar Kangar · Perlis
            {camp && ` · Hari ${camp.currentDay}/${camp.totalDays} (${getDayNameBm(camp.currentDay)})`}
          </div>
        </div>
        <button
          onClick={onClose}
          aria-label="Tutup panel Unit BIUS"
          className="p-1 text-[#5E6E78] hover:text-[#1A242B] rounded cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
        {/* Campaign Header Summary (Kempen Lima Hari) */}
        {camp && campaignScore && (
          <section className="p-3 bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#143672]">
                Kempen Lima Hari · Kod {camp.kodPermainan}
              </span>
              <span className="font-mono text-[11px] font-bold text-[#1D4E9E] tabular-nums">
                {campaignScore.totalScore}/1,000 ({campaignScore.grade})
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#334155]">
              <span>
                Daerah <strong className="font-mono tabular-nums">{camp.districtConditionPct}%</strong> ·
                Integriti <strong className="font-mono tabular-nums">{camp.clinicIntegrityPct}%</strong>
              </span>
              <span className="font-mono text-[10px] text-[#5E6E78]">{WAVE_RULES_VERSION}</span>
            </div>
          </section>
        )}

        {/* 1. Sustainable Operating Profit Tracker */}
        <section className="p-3 bg-white border border-[#DED9CC] rounded-lg space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-[#1A242B]">Lebihan Operasi / Minit</span>
            <span
              className={`font-mono text-sm font-bold tabular-nums ${
                bius.rollingSurplusPerMin >= bius.thresholdRmPerMin
                  ? 'text-[#1F6E61]'
                  : bius.rollingSurplusPerMin >= 0
                    ? 'text-[#143672]'
                    : 'text-[#C0392B]'
              }`}
            >
              RM {bius.rollingSurplusPerMin.toFixed(2)}/min
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px] pt-1 border-t border-[#EAE5D8]">
            <div>
              <span className="text-[#5E6E78]">Hasil Operasi (60m)</span>
              <div className="font-mono font-semibold text-[#1F6E61] tabular-nums">
                +RM {rolling.windowIncomeRm.toFixed(0)}
              </div>
            </div>
            <div>
              <span className="text-[#5E6E78]">Belanja Berulang (60m)</span>
              <div className="font-mono font-semibold text-[#8E251B] tabular-nums">
                -RM {rolling.windowExpenseRm.toFixed(0)}
              </div>
            </div>
          </div>

          <div className="text-[10px] text-[#5E6E78] leading-snug">
            Tetingkap bergulir {rolling.samplesCollected}/{bius.windowMinutes} minit. Hanya hasil operasi nyata
            (saringan dibayar &amp; mesin layan diri) tolak kos berulang dikira — baki awal, binaan &amp; hasil
            belum diterima dikecualikan.
          </div>

          {/* Qualification progress bar */}
          {bius.qualified ? (
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#1F6E61] pt-1 border-t border-[#EAE5D8]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Kelayakan BIUS disahkan (
                {bius.qualifiedDay ? `${getDayNameBm(bius.qualifiedDay)} ${bius.qualifiedClockText}` : `Minit ${bius.qualifiedAtMinute}`}
                {' · '}RM {bius.qualifiedSurplusPerMin?.toFixed(2)}/min)
              </span>
            </div>
          ) : (
            <div className="space-y-1 pt-1 border-t border-[#EAE5D8]">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#4A5A64]">
                  Sasaran: &ge; RM {bius.thresholdRmPerMin.toFixed(2)}/min selama{' '}
                  {bius.sustainMinutesRequired} min
                </span>
                <span className="font-mono font-semibold tabular-nums text-[#1D4E9E]">
                  {bius.consecutiveQualifiedMinutes}/{bius.sustainMinutesRequired}m
                </span>
              </div>
              <div className="h-2 w-full bg-[#E6E1D5] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#1D4E9E]"
                  style={{ width: `${sustainPct}%` }}
                />
              </div>
              {!bius.windowComplete && (
                <div className="text-[10px] text-[#6E7E88]">
                  Menunggu tetingkap penuh 60 minit pertama ({rolling.samplesCollected}/60 min). Jalankan
                  Program Saringan Komuniti &amp; Mesin Layan Diri untuk membina lebihan mampan.
                </div>
              )}
            </div>
          )}
        </section>

        {/* 2. One-Time BIUS Facility Purchase Card (after qualification, before unlock) */}
        {bius.qualified && !bius.facilityUnlocked && (
          <section className="p-3 bg-[#EFF6FF] border border-[#93C5FD] rounded-lg space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-bold text-[#143672]">Tawaran Kemudahan Unit BIUS</div>
                <div className="text-[11px] text-[#334155]">
                  Pembelian sekali sahaja — membuka pengerahan skuad klinik di Bandar Kangar.
                </div>
              </div>
              <span className="font-mono font-bold text-[#143672] tabular-nums shrink-0">
                RM {bius.facilityCostRm}
              </span>
            </div>

            <div className="text-[11px] text-[#1E3A5F] space-y-1">
              <div>
                · Baki klinik selepas beli:{' '}
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    afterFacilityPurchase >= 0 ? 'text-[#1F6E61]' : 'text-[#C0392B]'
                  }`}
                >
                  RM {afterFacilityPurchase.toLocaleString('en-MY')}
                </span>
              </div>
              <div>
                · Dana Tindak Balas PKD berasingan:{' '}
                <span className="font-mono font-semibold text-[#1F6E61] tabular-nums">
                  +RM {BIUS_INITIAL_PKD_BUDGET_RM.toLocaleString('en-MY')}
                </span>
              </div>
              <div>· Peranan skuad: MO, Jururawat, Ahli Farmasi, Pekerja Am &amp; Kerani.</div>
            </div>

            <button
              disabled={afterFacilityPurchase < 0}
              onClick={() => onCommand({ type: 'PURCHASE_BIUS_FACILITY' })}
              className={`w-full py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                afterFacilityPurchase >= 0
                  ? 'bg-[#1D4E9E] hover:bg-[#163D7D] text-white'
                  : 'bg-[#CBD5E1] text-[#64748B] cursor-not-allowed'
              }`}
            >
              Beli Kemudahan Unit BIUS (RM {bius.facilityCostRm})
            </button>
          </section>
        )}

        {/* 2B. Campaign 5-Day Wave Schedule (visible throughout Kempen Lima Hari) */}
        {camp && (
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#4A5A64] flex items-center gap-1.5">
                <CalendarClock className="w-3.5 h-3.5 text-[#1D4E9E]" />
                Jadual 5 Gelombang Bandar Kangar
              </span>
              <span className="font-mono text-[10px] text-[#5E6E78] tabular-nums">
                {camp.incidents.filter((i) => i.status.startsWith('resolved_')).length}/{camp.incidents.length} selesai
              </span>
            </div>

            <div className="space-y-1.5">
              {camp.incidents.map((inc) => {
                const isDeployable = inc.status === 'alerted' || inc.status === 'escalated';
                const isSelected = selectedIncident?.incidentId === inc.incidentId && isDeployable;
                const statusMeta = getIncidentStatusMeta(inc.status);
                const alertClock = `${getDayNameBm(inc.alertDay)} ${formatDayClockFromMinuteOfDay(inc.alertMinuteOfDay, camp.hours)}`;
                const escClock = `${getDayNameBm(inc.escalationDay)} ${formatDayClockFromMinuteOfDay(inc.escalationMinuteOfDay, camp.hours)}`;
                return (
                  <button
                    key={inc.incidentId}
                    type="button"
                    disabled={!isDeployable}
                    onClick={() => isDeployable && setSelectedIncidentId(inc.incidentId)}
                    className={`w-full text-left p-2.5 rounded-lg border transition-colors space-y-1 ${
                      isSelected
                        ? inc.status === 'escalated'
                          ? 'bg-[#FDF1EE] border-[#DC2626] cursor-pointer'
                          : 'bg-[#EFF6FF] border-[#1D4E9E] cursor-pointer'
                        : isDeployable
                          ? 'bg-white border-[#93C5FD] hover:bg-[#F5F8FD] cursor-pointer'
                          : 'bg-[#F8F6F0] border-[#E2DACB] opacity-85 cursor-default'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#143672] truncate">
                        G{inc.waveNumber}: {inc.monsterNameBm}{' '}
                        <span className="font-mono text-[10px] text-[#5E6E78]">({inc.category})</span>
                      </span>
                      <span className={`text-[10px] whitespace-nowrap shrink-0 ${statusMeta.className}`}>
                        {statusMeta.label}
                      </span>
                    </div>
                    <div className="text-[10px] text-[#4A5A64] flex flex-wrap items-center justify-between gap-1">
                      <span>{inc.districtArea}</span>
                      <span className="font-mono tabular-nums text-[#1D4E9E]">
                        {alertClock} → {escClock}
                      </span>
                    </div>
                    <div className="text-[10px] text-[#34434D] leading-snug">{inc.baseWarningBm}</div>
                    {(inc.status === 'alerted' || inc.status === 'escalated' || inc.status === 'scheduled') && (
                      <div className="text-[10px] text-[#9A3412] leading-snug">
                        Jika lewat: {inc.escalationWarningBm.replace(/^Eskalasi Lewat:\s*/i, '')}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* 3. Unlocked Operations & 3-Staff Squad Deployment */}
        {bius.facilityUnlocked && (
          <>
            {/* Separate PKD Response Budget */}
            <div className="grid grid-cols-2 gap-2 p-2.5 bg-white border border-[#DED9CC] rounded-lg">
              <div>
                <div className="text-[10px] text-[#5E6E78]">Dana Tindak Balas PKD</div>
                <div className="font-mono text-sm font-bold text-[#143672] tabular-nums">
                  RM {bius.pkdResponseBudgetRm.toLocaleString('en-MY')}
                </div>
              </div>
              <div className="border-l border-[#EAE5D8] pl-2.5">
                <div className="text-[10px] text-[#5E6E78]">
                  {camp ? 'Gelombang Ditangani' : 'Operasi Selesai'}
                </div>
                <div className="font-mono text-sm font-bold text-[#1F6E61] tabular-nums">
                  {camp
                    ? `${camp.incidents.filter((i) => i.status.startsWith('resolved_')).length}/${camp.incidents.length}`
                    : `${bius.completedOperationIds.length}/2`}
                </div>
              </div>
            </div>

            {/* Classic 2-Operation Picker (non-campaign scenarios only) */}
            {!camp && (
              <section className="space-y-2">
                <div className="font-semibold text-[#4A5A64]">Pilih Operasi Bandar Kangar</div>
                {BIUS_OPERATIONS_META.map((op) => {
                  const active = selectedOpId === op.id;
                  const done = bius.completedOperationIds.includes(op.id);
                  return (
                    <button
                      key={op.id}
                      onClick={() => setSelectedOpId(op.id)}
                      className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer space-y-1 ${
                        active
                          ? 'bg-[#EFF6FF] border-[#1D4E9E]'
                          : 'bg-white border-[#DED9CC] hover:bg-[#F2EFE7]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#143672]">
                          {op.title}{' '}
                          <span className="font-mono text-[10px] text-[#5E6E78]">({op.category})</span>
                        </span>
                        {done && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#1F6E61]">
                            <CheckCircle2 className="w-3 h-3" />
                            Selesai
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-medium text-[#1A242B]">{op.kaijuNameBm}</div>
                      <div className="text-[10px] text-[#5E6E78] leading-snug">{op.objectiveSummary}</div>
                      <div className="text-[10px] text-[#1F6E61] font-medium">{op.rewardRangeText}</div>
                    </button>
                  );
                })}
              </section>
            )}

            {/* 3-Staff Roster Picker */}
            <section className="space-y-2 pt-2 border-t border-[#DED9CC]">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#4A5A64]">
                  Pilih 3 Staf Skuad ({validSelectedIds.length}/3)
                </span>
                <button
                  onClick={onOpenStaffDrawer}
                  className="text-[11px] font-semibold text-[#1D4E9E] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Users className="w-3 h-3" />
                  Lantik / Urus Staf
                </button>
              </div>

              <div className="space-y-1.5">
                {deployableStaff.map((st) => {
                  const picked = validSelectedIds.includes(st.id);
                  const room = st.assignedRoomId
                    ? state.rooms.find((r) => r.id === st.assignedRoomId)
                    : null;
                  const roleAction = ROLE_TACTICAL_ACTIONS[st.role];
                  return (
                    <button
                      key={st.id}
                      onClick={() => toggleStaff(st.id)}
                      className={`w-full text-left p-2 rounded-lg border transition-colors cursor-pointer ${
                        picked
                          ? 'bg-[#1D4E9E] border-[#143672] text-white'
                          : 'bg-white border-[#DED9CC] text-[#1A242B] hover:bg-[#F2EFE7]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[11px] truncate">
                          {st.name} · {ROLE_SHORT_LABELS[st.role]}
                        </span>
                        <span
                          className={`font-mono text-[10px] tabular-nums shrink-0 ${
                            picked
                              ? 'text-[#DBEAFE]'
                              : st.fatigue >= 75
                                ? 'text-[#C0392B] font-semibold'
                                : 'text-[#5E6E78]'
                          }`}
                        >
                          Lesu {Math.round(st.fatigue)}%
                        </span>
                      </div>
                      <div
                        className={`text-[10px] mt-0.5 ${
                          picked ? 'text-[#CFE0FA]' : 'text-[#5E6E78]'
                        }`}
                      >
                        {roleAction.nameBm} · {room ? room.name : 'Rondaan'}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Coverage Loss & Declared Absence Preview */}
              <div className="p-2.5 bg-[#FEF8EC] border border-[#E0BE7E] rounded-lg space-y-1 text-[11px] text-[#6E4409]">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  Kesan Ketidakhadiran ({deployAbsenceMinutes} minit masa syif)
                </div>
                {coverageGaps.length > 0 ? (
                  <p className="leading-snug">
                    Stesen berikut akan kehilangan liputan semasa skuad bertugas:{' '}
                    <span className="font-semibold">
                      {coverageGaps.map((g) => g.roomName).join(', ')}
                    </span>
                    . Anda boleh melantik staf gantian dahulu atau teruskan.
                  </p>
                ) : (
                  <p className="leading-snug">
                    Semua stesen klinikal utama masih mempunyai liputan gantian atau baki staf.
                  </p>
                )}
              </div>

              {camp && !selectedIncident && (
                <div className="p-2 bg-[#F2EFE7] border border-[#DED9CC] rounded-md text-[11px] text-[#5E6E78]">
                  Tiada gelombang aktif buat masa ini. Pantau jadual di atas — pengerahan dibuka sebaik
                  sahaja amaran gelombang tiba.
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={onClose}
                  className="px-3 py-2 text-xs font-semibold bg-white hover:bg-[#ECE8DD] border border-[#CFCAC0] rounded-md text-[#2A3842] cursor-pointer"
                >
                  Tangguh
                </button>
                <button
                  disabled={!canDeploy}
                  onClick={() => {
                    if (camp && selectedIncident) {
                      onCommand({
                        type: 'DEPLOY_BIUS_OPERATION',
                        operationId: 'op_campaign_wave',
                        incidentId: selectedIncident.incidentId,
                        staffIds: validSelectedIds,
                      });
                    } else if (!camp) {
                      onCommand({
                        type: 'DEPLOY_BIUS_OPERATION',
                        operationId: selectedOpId,
                        staffIds: validSelectedIds,
                      });
                    }
                  }}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    canDeploy
                      ? 'bg-[#1D4E9E] hover:bg-[#163D7D] text-white'
                      : 'bg-[#D5D0C3] text-[#7B8A94] cursor-not-allowed'
                  }`}
                >
                  <Rocket className="w-3.5 h-3.5" />
                  {camp && selectedIncident
                    ? `Kerah: G${selectedIncident.waveNumber} (${selectedIncident.monsterNameBm})`
                    : 'Kerahkan Skuad BIUS'}
                </button>
              </div>
            </section>
          </>
        )}

        {/* 4. Active District Benefits & Clinic Follow-Up Objectives */}
        {bius.districtBenefits.length > 0 && (
          <section className="space-y-2 pt-2 border-t border-[#DED9CC]">
            <div className="font-semibold text-[#1F6E61] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Faedah Daerah Bandar Kangar
            </div>
            {bius.districtBenefits.map((b) => (
              <div
                key={b.id}
                className="p-2.5 bg-[#EAF3F0] border border-[#BBDAD0] rounded-lg space-y-1 text-[11px]"
              >
                <div className="font-bold text-[#154A41]">{b.label}</div>
                <div className="text-[#1F6E61]">{b.effectText}</div>
                <div className="text-[#2D4D46] pt-1 border-t border-[#C9E3DA] flex items-center justify-between gap-2">
                  <span>{b.followupLabel}</span>
                  <span className="font-mono font-bold tabular-nums shrink-0">
                    {b.followupProgress}/{b.followupTarget}
                  </span>
                </div>
              </div>
            ))}
          </section>
        )}

        {/* 5. Full 12 BIUS! Disease Monsters Dossier Trigger */}
        <section className="pt-2 border-t border-[#DED9CC]">
          <button
            onClick={() => setShowDossier(true)}
            className="w-full py-2 px-3 bg-white hover:bg-[#ECE8DD] border border-[#CFCAC0] rounded-lg text-xs font-semibold text-[#143672] flex items-center justify-center gap-2 cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-[#1D4E9E]" />
            Dossier 12 Raksasa BIUS! (12/12 Boleh Dikerah)
          </button>
        </section>
      </div>

      {/* Dossier Modal showing all 12 BIUS! Disease Monsters I & II + Supplied Posters */}
      {showDossier && (
        <div className="fixed inset-0 z-50 bg-[#0B1520]/80 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[88vh] bg-[#F7F5EF] border border-[#CFCAC0] rounded-xl shadow-xl flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 bg-[#143672] text-white flex items-center justify-between gap-4">
              <div>
                <h3 className="font-display font-extrabold text-base">
                  Dossier 12 Raksasa Penyakit BIUS! — Bandar Kangar
                </h3>
                <p className="text-[11px] text-[#CFE0FA]">
                  Semua 12 entiti NCD &amp; CD (BIUS! Disease Monsters I &amp; II) aktif dalam Kempen Lima Hari
                </p>
              </div>
              <button
                onClick={() => setShowDossier(false)}
                className="p-1.5 text-white/80 hover:text-white rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Series Toggle */}
            <div className="px-5 py-2.5 border-b border-[#DED9CC] bg-[#EFECE4] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {(['I', 'II'] as const).map((sr) => (
                  <button
                    key={sr}
                    onClick={() => setDossierSeries(sr)}
                    className={`px-3 py-1 text-xs font-bold rounded cursor-pointer ${
                      dossierSeries === sr
                        ? 'bg-[#1D4E9E] text-white'
                        : 'bg-white border border-[#CFCAC0] text-[#2A3842] hover:bg-[#E5E0D3]'
                    }`}
                  >
                    BIUS! Disease Monsters {sr} ({sr === 'I' ? '#1–#6' : '#7–#12'})
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-[#5E6E78] hidden sm:inline">
                Rujukan rasmi visual kaiju BIUS!
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Supplied Reference Poster */}
              <div className="lg:col-span-5">
                <div className="rounded-lg overflow-hidden border border-[#CFCAC0] bg-white">
                  <img
                    src={dossierSeries === 'I' ? BIUS_POSTER_SHEET_1 : BIUS_POSTER_SHEET_2}
                    alt={`Poster BIUS! Disease Monsters ${dossierSeries}`}
                    className="w-full h-auto object-contain"
                  />
                </div>
              </div>

              {/* 6 Monster Entries for Selected Series */}
              <div className="lg:col-span-7 space-y-2.5">
                {BIUS_MONSTER_DOSSIER.filter((m) => m.series === dossierSeries).map((m) => (
                  <div
                    key={m.id}
                    className="p-3 rounded-lg border bg-white border-[#1D4E9E]/50 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-bold text-[#143672]">
                        #{m.number} {m.nameBm}{' '}
                        <span className="font-mono text-[10px] text-[#5E6E78]">({m.category})</span>
                      </div>
                      <span className="text-[10px] font-bold text-[#1F6E61] whitespace-nowrap">
                        AKTIF (12/12)
                      </span>
                    </div>
                    <div className="text-[11px] text-[#3A4A54] leading-snug">{m.summaryBm}</div>
                    <div className="text-[10px] font-medium text-[#1D4E9E]">
                      Asas: {m.basePatternBm}
                    </div>
                    <div className="text-[10px] font-medium text-[#9A3412]">
                      Lewat: {m.escalationPatternBm}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
