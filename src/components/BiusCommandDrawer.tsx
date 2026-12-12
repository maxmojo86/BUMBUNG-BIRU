import React, { useEffect, useState } from 'react';
import {
  X,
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
  getActionableCampaignIncidents,
  getSuggestedBiusSquadIds,
} from '../bius/deploymentControl';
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
import { THEME_PALETTE, VisualTheme } from '../ui/theme';
import { AtlasButton, AtlasIcon, AtlasProgressBar } from './SkinnedUi';

interface BiusCommandDrawerProps {
  theme: VisualTheme;
  state: SimState;
  selectedStaffIds: string[];
  isDeploying: boolean;
  onChangeSelectedStaffIds: (nextIds: string[]) => void;
  onDeployOperation: (cmd: Extract<SimCommand, { type: 'DEPLOY_BIUS_OPERATION' }>) => void;
  onClose: () => void;
  onOpenStaffDrawer: () => void;
  onCommand: (cmd: SimCommand) => void;
}

function getIncidentStatusMeta(
  status: CampaignIncident['status'],
  isBius: boolean
): { label: string; className: string } {
  switch (status) {
    case 'scheduled':
      return { label: 'Dijadualkan', className: isBius ? 'text-[#8DB0CE]' : 'text-[#5E6E78]' };
    case 'alerted':
      return { label: 'Amaran Awal', className: isBius ? 'text-[#38BDF8] font-bold' : 'text-[#1D4E9E] font-bold' };
    case 'escalated':
      return { label: 'Meningkat!', className: isBius ? 'text-[#F87171] font-bold' : 'text-[#C0392B] font-bold' };
    case 'in_progress':
      return { label: 'Sedang Dikerah', className: isBius ? 'text-[#38BDF8] font-bold' : 'text-[#1D4E9E] font-bold' };
    case 'resolved_early':
      return { label: 'Selesai Awal', className: isBius ? 'text-[#34D399] font-bold' : 'text-[#1F6E61] font-bold' };
    case 'resolved_late':
      return { label: 'Selesai Lewat', className: isBius ? 'text-[#FBBF24] font-bold' : 'text-[#B86512] font-bold' };
    case 'partial':
      return { label: 'Separa', className: isBius ? 'text-[#FBBF24] font-semibold' : 'text-[#B86512] font-semibold' };
    case 'missed':
      return { label: 'Terlepas', className: isBius ? 'text-[#FCA5A5] font-bold' : 'text-[#991B1B] font-bold' };
    case 'failed':
      return { label: 'Gagal', className: isBius ? 'text-[#FCA5A5] font-bold' : 'text-[#991B1B] font-bold' };
  }
}

export const BiusCommandDrawer: React.FC<BiusCommandDrawerProps> = ({
  theme,
  state,
  selectedStaffIds,
  isDeploying,
  onChangeSelectedStaffIds,
  onDeployOperation,
  onClose,
  onOpenStaffDrawer,
  onCommand,
}) => {
  const pal = THEME_PALETTE[theme];
  const isBius = pal.isBius;
  const bius = state.bius;
  const camp = state.campaign?.active ? state.campaign : null;

  const [selectedOpId, setSelectedOpId] = useState<BiusOperationId>('op_tekanan_kangar');
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [showDossier, setShowDossier] = useState(false);
  const [dossierSeries, setDossierSeries] = useState<'I' | 'II'>('I');

  // Always derive live from SimState (never memoized on mutable object references!)
  const activeCampaignIncidents = camp ? getActionableCampaignIncidents(state) : [];
  const activeIncidentIdsKey = activeCampaignIncidents.map((inc) => inc.incidentId).join(',');

  useEffect(() => {
    if (!camp) return;
    if (
      selectedIncidentId &&
      activeCampaignIncidents.some((inc) => inc.incidentId === selectedIncidentId)
    ) {
      return;
    }
    setSelectedIncidentId(activeCampaignIncidents[0]?.incidentId ?? null);
  }, [camp, activeIncidentIdsKey, selectedIncidentId]);

  const selectedIncident =
    activeCampaignIncidents.find((inc) => inc.incidentId === selectedIncidentId) ??
    activeCampaignIncidents[0] ??
    null;

  const deployableStaff = getDeployableClinicStaff(state);
  const validSelectedIds = Array.from(new Set(selectedStaffIds)).filter((id) =>
    deployableStaff.some((s) => s.id === id)
  );
  const coverageGaps = previewDeploymentCoverageGaps(state, validSelectedIds);

  const rolling = getRollingOperatingBreakdown(state);
  const sustainPct = Math.min(
    100,
    Math.round((bius.consecutiveQualifiedMinutes / Math.max(1, bius.sustainMinutesRequired)) * 100)
  );
  const afterFacilityPurchase = state.cash - bius.facilityCostRm;
  const selectedOpMeta = BIUS_OPERATIONS_META.find((o) => o.id === selectedOpId)!;
  const campaignScore = camp ? computeCampaignScoreBreakdown(state) : null;

  const toggleStaff = (staffId: string) => {
    if (validSelectedIds.includes(staffId)) {
      onChangeSelectedStaffIds(validSelectedIds.filter((id) => id !== staffId));
      return;
    }
    if (validSelectedIds.length >= 3) {
      onChangeSelectedStaffIds([...validSelectedIds.slice(1), staffId]);
      return;
    }
    onChangeSelectedStaffIds([...validSelectedIds, staffId]);
  };

  const handleAutoPick = () => {
    onChangeSelectedStaffIds(getSuggestedBiusSquadIds(state));
  };

  const deployAbsenceMinutes = camp
    ? selectedIncident?.status === 'escalated'
      ? 22
      : 18
    : selectedOpMeta.campaignTimeMinutes;

  const busyDeploying = isDeploying || Boolean(state.bius.activeOperation);
  const canDeploy = camp
    ? !busyDeploying && validSelectedIds.length === 3 && Boolean(selectedIncident) && !state.shiftEnded
    : !busyDeploying && validSelectedIds.length === 3 && !state.shiftEnded;

  return (
    <>
      {/* Header */}
      <div className={`px-4 py-3 border-b flex items-center justify-between ${pal.borderSubtle}`}>
        <div>
          <h2 className={`font-display font-bold text-sm flex items-center gap-1.5 ${pal.titleText}`}>
            <AtlasIcon theme={theme} name="emblem" size={18} />
            Unit Tindak Balas BIUS
          </h2>
          <div className={`text-[11px] ${pal.mutedText}`}>
            Klinik Kesihatan Bandar Kangar · Perlis
            {camp && ` · Hari ${camp.currentDay}/${camp.totalDays} (${getDayNameBm(camp.currentDay)})`}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel Unit BIUS"
          className={`min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded cursor-pointer shrink-0 ${pal.mutedText} hover:opacity-100`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto game-scroll p-3.5 space-y-4 text-xs">
        {/* Campaign Header Summary (Kempen Lima Hari) */}
        {camp && campaignScore && (
          <section
            className={`p-3 rounded-lg border space-y-1.5 ${
              isBius
                ? 'bg-[#102944] border-[#296391]'
                : 'bg-[#EFF6FF] border-[#BFDBFE]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`font-bold ${pal.titleText}`}>
                Kempen Lima Hari · Kod {camp.kodPermainan}
              </span>
              <span className={`font-mono text-[11px] font-bold tabular-nums ${pal.accentText}`}>
                {campaignScore.totalScore}/1,000 ({campaignScore.grade})
              </span>
            </div>
            <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] ${pal.bodyText}`}>
              <span>
                Daerah <strong className="font-mono tabular-nums">{camp.districtConditionPct}%</strong> ·
                Integriti <strong className="font-mono tabular-nums">{camp.clinicIntegrityPct}%</strong>
              </span>
              <span className={`font-mono text-[10px] ${pal.mutedText}`}>{WAVE_RULES_VERSION}</span>
            </div>
          </section>
        )}

        {/* 1. Sustainable Operating Profit Tracker */}
        <section className={`p-3 rounded-lg border space-y-2 ${pal.cardSurface}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold">Lebihan Operasi / Minit</span>
            <span
              className={`font-mono text-sm font-bold tabular-nums ${
                bius.rollingSurplusPerMin >= bius.thresholdRmPerMin
                  ? pal.positiveText
                  : bius.rollingSurplusPerMin >= 0
                    ? pal.titleText
                    : pal.dangerText
              }`}
            >
              RM {bius.rollingSurplusPerMin.toFixed(2)}/min
            </span>
          </div>

          <div className={`grid grid-cols-2 gap-2 text-[11px] pt-1 border-t ${pal.borderSubtle}`}>
            <div>
              <span className={pal.mutedText}>Hasil Operasi (60m)</span>
              <div className={`font-mono font-semibold tabular-nums ${pal.positiveText}`}>
                +RM {rolling.windowIncomeRm.toFixed(0)}
              </div>
            </div>
            <div>
              <span className={pal.mutedText}>Belanja Berulang (60m)</span>
              <div className={`font-mono font-semibold tabular-nums ${pal.dangerText}`}>
                -RM {rolling.windowExpenseRm.toFixed(0)}
              </div>
            </div>
          </div>

          <div className={`text-[10px] leading-snug ${pal.mutedText}`}>
            Tetingkap bergulir {rolling.samplesCollected}/{bius.windowMinutes} minit. Hanya hasil operasi nyata
            (Bayaran Operasi PKD setiap lawatan selesai, kontrak saringan &amp; mesin layan diri) tolak kos
            berulang dikira — baki awal, perbelanjaan peluasan &amp; bonus tamat syif dikecualikan.
          </div>

          {/* Qualification progress bar — live dynamic value over clean atlas track */}
          {bius.qualified ? (
            <div className={`flex items-center gap-1.5 text-[11px] font-semibold pt-1 border-t ${pal.borderSubtle} ${pal.positiveText}`}>
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Kelayakan BIUS disahkan (
                {bius.qualifiedDay
                  ? `${getDayNameBm(bius.qualifiedDay)} ${bius.qualifiedClockText}`
                  : `Minit ${bius.qualifiedAtMinute}`}
                {' · '}RM {bius.qualifiedSurplusPerMin?.toFixed(2)}/min)
              </span>
            </div>
          ) : (
            <div className={`space-y-1.5 pt-1.5 border-t ${pal.borderSubtle}`}>
              <div className="flex justify-between text-[11px]">
                <span className={pal.bodyText}>
                  Sasaran: &ge; RM {bius.thresholdRmPerMin.toFixed(2)}/min selama{' '}
                  {bius.sustainMinutesRequired} min
                </span>
                <span className={`font-mono font-semibold tabular-nums ${pal.accentText}`}>
                  {bius.consecutiveQualifiedMinutes}/{bius.sustainMinutesRequired}m
                </span>
              </div>
              <AtlasProgressBar
                theme={theme}
                percent={sustainPct}
                tone="accent"
                heightPx={14}
                ariaLabel="Kemajuan kelayakan lebihan mampan Unit BIUS"
              />
              {!bius.windowComplete && (
                <div className={`text-[10px] ${pal.mutedText}`}>
                  Menunggu tetingkap penuh 60 minit pertama ({rolling.samplesCollected}/60 min). Selesaikan
                  lawatan pesakit dengan lancar (dan tambah kontrak saringan atau mesin layan diri jika mahu).
                </div>
              )}
            </div>
          )}
        </section>

        {/* 2. One-Time BIUS Facility Purchase Card (after qualification, before unlock — theme stays Classic!) */}
        {bius.qualified && !bius.facilityUnlocked && (
          <section className="p-3 bg-[#EFF6FF] border border-[#93C5FD] rounded-lg space-y-2.5 text-[#1A242B]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-bold text-[#143672]">Tawaran Kemudahan Unit BIUS</div>
                <div className="text-[11px] text-[#334155]">
                  Pembelian sekali sahaja — membuka pengerahan skuad klinik &amp; antara muka taktikal BIUS.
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

            <AtlasButton
              theme={theme}
              skin="primary"
              disabled={afterFacilityPurchase < 0}
              onClick={() => onCommand({ type: 'PURCHASE_BIUS_FACILITY' })}
              className="w-full"
            >
              Beli Kemudahan Unit BIUS (RM {bius.facilityCostRm})
            </AtlasButton>
          </section>
        )}

        {/* 2B. Campaign 5-Day Wave Schedule */}
        {camp && (
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className={`font-semibold flex items-center gap-1.5 ${pal.bodyText}`}>
                <CalendarClock className={`w-3.5 h-3.5 ${pal.accentText}`} />
                Jadual 5 Gelombang Bandar Kangar
              </span>
              <span className={`font-mono text-[10px] tabular-nums ${pal.mutedText}`}>
                {camp.incidents.filter((i) => i.status.startsWith('resolved_')).length}/{camp.incidents.length} selesai
              </span>
            </div>

            <div className="space-y-1.5">
              {camp.incidents.map((inc) => {
                const isDeployable = inc.status === 'alerted' || inc.status === 'escalated';
                const isSelected = selectedIncident?.incidentId === inc.incidentId && isDeployable;
                const statusMeta = getIncidentStatusMeta(inc.status, isBius);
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
                          ? isBius
                            ? 'bg-[#3A1418] border-[#F87171] cursor-pointer'
                            : 'bg-[#FDF1EE] border-[#DC2626] cursor-pointer'
                          : isBius
                            ? 'bg-[#123354] border-[#38BDF8] cursor-pointer'
                            : 'bg-[#EFF6FF] border-[#1D4E9E] cursor-pointer'
                        : isDeployable
                          ? isBius
                            ? 'bg-[#13263D] border-[#2D6794] hover:bg-[#193452] cursor-pointer'
                            : 'bg-white border-[#93C5FD] hover:bg-[#F5F8FD] cursor-pointer'
                          : `${pal.cardMutedSurface} opacity-85 cursor-default`
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`font-bold truncate ${pal.titleText}`}>
                        G{inc.waveNumber}: {inc.monsterNameBm}{' '}
                        <span className={`font-mono text-[10px] ${pal.mutedText}`}>({inc.category})</span>
                      </span>
                      <span className={`text-[10px] whitespace-nowrap shrink-0 ${statusMeta.className}`}>
                        {statusMeta.label}
                      </span>
                    </div>
                    <div className={`text-[10px] flex flex-wrap items-center justify-between gap-1 ${pal.mutedText}`}>
                      <span>{inc.districtArea}</span>
                      <span className={`font-mono tabular-nums ${pal.accentText}`}>
                        {alertClock} → {escClock}
                      </span>
                    </div>
                    <div className={`text-[10px] leading-snug ${pal.bodyText}`}>{inc.baseWarningBm}</div>
                    {(inc.status === 'alerted' || inc.status === 'escalated' || inc.status === 'scheduled') && (
                      <div className={`text-[10px] leading-snug ${isBius ? 'text-[#FBBF24]' : 'text-[#9A3412]'}`}>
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
            <div className={`grid grid-cols-2 gap-2 p-2.5 rounded-lg border ${pal.cardSurface}`}>
              <div>
                <div className={`text-[10px] ${pal.mutedText}`}>Dana Tindak Balas PKD</div>
                <div className={`font-mono text-sm font-bold tabular-nums ${pal.titleText}`}>
                  RM {bius.pkdResponseBudgetRm.toLocaleString('en-MY')}
                </div>
              </div>
              <div className={`border-l pl-2.5 ${pal.borderSubtle}`}>
                <div className={`text-[10px] ${pal.mutedText}`}>
                  {camp ? 'Gelombang Ditangani' : 'Operasi Selesai'}
                </div>
                <div className={`font-mono text-sm font-bold tabular-nums ${pal.positiveText}`}>
                  {camp
                    ? `${camp.incidents.filter((i) => i.status.startsWith('resolved_')).length}/${camp.incidents.length}`
                    : `${bius.completedOperationIds.length}/2`}
                </div>
              </div>
            </div>

            {/* Classic 2-Operation Picker (non-campaign scenarios only) */}
            {!camp && (
              <section className="space-y-2">
                <div className={`font-semibold ${pal.bodyText}`}>Pilih Operasi Bandar Kangar</div>
                {BIUS_OPERATIONS_META.map((op) => {
                  const active = selectedOpId === op.id;
                  const done = bius.completedOperationIds.includes(op.id);
                  return (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() => setSelectedOpId(op.id)}
                      className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer space-y-1 ${
                        active
                          ? isBius
                            ? 'bg-[#123354] border-[#38BDF8]'
                            : 'bg-[#EFF6FF] border-[#1D4E9E]'
                          : `${pal.cardSurface} hover:opacity-95`
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`font-bold ${pal.titleText}`}>
                          {op.title}{' '}
                          <span className={`font-mono text-[10px] ${pal.mutedText}`}>({op.category})</span>
                        </span>
                        {done && (
                          <span className={`inline-flex items-center gap-0.5 text-[10px] font-semibold ${pal.positiveText}`}>
                            <CheckCircle2 className="w-3 h-3" />
                            Selesai
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-medium">{op.kaijuNameBm}</div>
                      <div className={`text-[10px] leading-snug ${pal.mutedText}`}>{op.objectiveSummary}</div>
                      <div className={`text-[10px] font-medium ${pal.positiveText}`}>{op.rewardRangeText}</div>
                    </button>
                  );
                })}
              </section>
            )}

            {/* 3-Staff Roster Picker */}
            <section className={`space-y-2 pt-2 border-t ${pal.borderSubtle}`}>
              <div className="flex items-center justify-between gap-2">
                <span className={`font-semibold ${pal.bodyText}`}>
                  Pilih 3 Staf Skuad ({validSelectedIds.length}/3)
                </span>
                <div className="flex items-center gap-2.5">
                  {deployableStaff.length >= 3 && validSelectedIds.length < 3 && (
                    <button
                      type="button"
                      onClick={handleAutoPick}
                      className={`text-[11px] font-semibold hover:underline cursor-pointer ${pal.accentText}`}
                    >
                      Cadang 3
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenStaffDrawer}
                    className={`text-[11px] font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer ${pal.accentText}`}
                  >
                    <Users className="w-3 h-3" />
                    Lantik / Urus Staf
                  </button>
                </div>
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
                      type="button"
                      onClick={() => toggleStaff(st.id)}
                      className={`w-full text-left p-2 rounded-lg border transition-colors cursor-pointer ${
                        picked
                          ? isBius
                            ? 'bg-[#0E5282] border-[#38BDF8] text-white'
                            : 'bg-[#1D4E9E] border-[#143672] text-white'
                          : `${pal.cardSurface} hover:opacity-95`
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
                                ? `${pal.dangerText} font-semibold`
                                : pal.mutedText
                          }`}
                        >
                          Lesu {Math.round(st.fatigue)}%
                        </span>
                      </div>
                      <div className={`text-[10px] mt-0.5 ${picked ? 'text-[#CFE0FA]' : pal.mutedText}`}>
                        {roleAction.nameBm} · {room ? room.name : 'Rondaan'}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Coverage Loss & Declared Absence Preview */}
              <div
                className={`p-2.5 rounded-lg border space-y-1 text-[11px] ${
                  isBius
                    ? 'bg-[#2B200C] border-[#B45309] text-[#FDE68A]'
                    : 'bg-[#FEF8EC] border-[#E0BE7E] text-[#6E4409]'
                }`}
              >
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
                <div className={`p-2 rounded-md border text-[11px] ${pal.cardMutedSurface}`}>
                  Tiada gelombang aktif buat masa ini. Pantau jadual di atas — pengerahan dibuka sebaik
                  sahaja amaran gelombang tiba.
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <AtlasButton theme={theme} skin="secondary" onClick={onClose}>
                  Tangguh
                </AtlasButton>
                <AtlasButton
                  theme={theme}
                  skin="primary"
                  disabled={!canDeploy}
                  onClick={() => {
                    if (camp && selectedIncident) {
                      onDeployOperation({
                        type: 'DEPLOY_BIUS_OPERATION',
                        operationId: 'op_campaign_wave',
                        incidentId: selectedIncident.incidentId,
                        staffIds: validSelectedIds,
                      });
                    } else if (!camp) {
                      onDeployOperation({
                        type: 'DEPLOY_BIUS_OPERATION',
                        operationId: selectedOpId,
                        staffIds: validSelectedIds,
                      });
                    }
                  }}
                  className="flex-1"
                >
                  <Rocket className="w-3.5 h-3.5" />
                  <span className="truncate">
                    {busyDeploying
                      ? 'Sedang dikerah…'
                      : camp && selectedIncident
                        ? `Kerah: G${selectedIncident.waveNumber} (${selectedIncident.monsterNameBm})`
                        : 'Kerahkan Skuad BIUS'}
                  </span>
                </AtlasButton>
              </div>
            </section>
          </>
        )}

        {/* 4. Active District Benefits & Clinic Follow-Up Objectives */}
        {bius.districtBenefits.length > 0 && (
          <section className={`space-y-2 pt-2 border-t ${pal.borderSubtle}`}>
            <div className={`font-semibold flex items-center gap-1.5 ${pal.positiveText}`}>
              <Sparkles className="w-3.5 h-3.5" />
              Faedah Daerah Bandar Kangar
            </div>
            {bius.districtBenefits.map((b) => (
              <div
                key={b.id}
                className={`p-2.5 rounded-lg border space-y-1 text-[11px] ${
                  isBius
                    ? 'bg-[#0E2D28] border-[#1F7566] text-[#D1FAE5]'
                    : 'bg-[#EAF3F0] border-[#BBDAD0] text-[#154A41]'
                }`}
              >
                <div className="font-bold">{b.label}</div>
                <div className="opacity-90">{b.effectText}</div>
                <div className="pt-1 border-t border-current/15 flex items-center justify-between gap-2">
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
        <section className={`pt-2 border-t ${pal.borderSubtle}`}>
          <AtlasButton
            theme={theme}
            skin="secondary"
            onClick={() => setShowDossier(true)}
            className="w-full"
          >
            <BookOpen className="w-4 h-4" />
            <span>Dossier 12 Raksasa BIUS! (12/12 Boleh Dikerah)</span>
          </AtlasButton>
        </section>
      </div>

      {/* Dossier Modal showing all 12 BIUS! Disease Monsters I & II + Supplied Posters */}
      {showDossier && (
        <div className="fixed inset-0 z-50 bg-[#0B1520]/80 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[88vh] bg-[#F7F5EF] text-[#1A242B] border border-[#CFCAC0] rounded-xl shadow-xl flex flex-col overflow-hidden">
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
                type="button"
                onClick={() => setShowDossier(false)}
                className="p-1.5 text-white/80 hover:text-white rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-2.5 border-b border-[#DED9CC] bg-[#EFECE4] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {(['I', 'II'] as const).map((sr) => (
                  <button
                    key={sr}
                    type="button"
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
              <div className="lg:col-span-5">
                <div className="rounded-lg overflow-hidden border border-[#CFCAC0] bg-white">
                  <img
                    src={dossierSeries === 'I' ? BIUS_POSTER_SHEET_1 : BIUS_POSTER_SHEET_2}
                    alt={`Poster BIUS! Disease Monsters ${dossierSeries}`}
                    className="w-full h-auto object-contain"
                  />
                </div>
              </div>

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
