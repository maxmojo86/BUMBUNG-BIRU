import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Lock,
  Rocket,
  Shield,
  Users,
  X,
} from 'lucide-react';
import {
  deriveKerahBiusState,
  formatRemainingInGameTime,
  getSuggestedBiusSquadIds,
  KerahBiusDerivedState,
} from '../bius/deploymentControl';
import { getCurrentCampaignAbsMinute } from '../bius/campaign';
import { getDeployableClinicStaff, previewDeploymentCoverageGaps } from '../bius/economy';
import { ROLE_TACTICAL_ACTIONS } from '../bius/tacticsEngine';
import { ROLE_SHORT_LABELS } from '../sim/data';
import { SimState } from '../sim/types';
import { THEME_PALETTE, VisualTheme } from '../ui/theme';

export type KerahBiusPlacement = 'header' | 'bottom';

const HEADER_PLACEMENT_QUERY =
  '(min-width: 1024px), (min-width: 768px) and (orientation: landscape), (min-width: 600px) and (max-height: 500px) and (orientation: landscape)';

export function useKerahBiusPlacement(): KerahBiusPlacement {
  const [placement, setPlacement] = useState<KerahBiusPlacement>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return 'header';
    }
    return window.matchMedia(HEADER_PLACEMENT_QUERY).matches ? 'header' : 'bottom';
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(HEADER_PLACEMENT_QUERY);
    const update = () => {
      setPlacement(mq.matches ? 'header' : 'bottom');
    };
    update();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', update);
    } else {
      mq.addListener(update);
    }
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      if (typeof mq.removeEventListener === 'function') {
        mq.removeEventListener('change', update);
      } else {
        mq.removeListener(update);
      }
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return placement;
}

interface KerahBiusControlProps {
  variant: KerahBiusPlacement;
  theme: VisualTheme;
  derived: KerahBiusDerivedState;
  onPressKerah: () => void;
  onOpenWaveDrawer: () => void;
}

export const KerahBiusControl: React.FC<KerahBiusControlProps> = ({
  variant,
  theme,
  derived,
  onPressKerah,
  onOpenWaveDrawer,
}) => {
  if (!derived.isCampaign) return null;

  const pal = THEME_PALETTE[theme];
  const isBius = pal.isBius;
  const isReady = derived.status === 'ready';
  const isDeploying = derived.status === 'deploying';
  const isLocked = derived.status === 'locked';
  const isEscalated = derived.isEscalated && isReady;

  const buttonAccentClasses = isReady
    ? isEscalated
      ? 'bg-[#B91C1C] hover:bg-[#991B1B] active:bg-[#7F1D1D] border-[#FCA5A5] text-white shadow-[0_0_12px_rgba(239,68,68,0.45)]'
      : 'bg-[#0284C7] hover:bg-[#0369A1] active:bg-[#075985] border-[#7DD3FC] text-white shadow-[0_0_12px_rgba(14,165,233,0.4)]'
    : isDeploying
      ? isBius
        ? 'bg-[#123B5E] border-[#38BDF8] text-[#E0F2FE] cursor-wait'
        : 'bg-[#1D4E9E] border-[#60A5FA] text-white cursor-wait'
      : isBius
        ? 'bg-[#0E2034] border-[#1F3F5E] text-[#7A9BB8] cursor-not-allowed'
        : 'bg-[#E8E4D8] border-[#CFCAC0] text-[#6B7A85] cursor-not-allowed';

  const buttonFocusClasses =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]';

  const statusContent = (() => {
    if (isDeploying) {
      return (
        <span className="truncate font-semibold" data-testid="kerah-bius-status">
          Sedang dikerah…
        </span>
      );
    }
    if (isLocked) {
      return (
        <span className="truncate" data-testid="kerah-bius-status">
          BIUS belum dibuka.
        </span>
      );
    }
    if (derived.status === 'no_wave') {
      return (
        <span className="truncate" data-testid="kerah-bius-status">
          Tiada gelombang aktif.
        </span>
      );
    }
    if (derived.status === 'insufficient_staff') {
      return (
        <span className="truncate font-semibold" data-testid="kerah-bius-status">
          Perlu 3 staf tersedia.
        </span>
      );
    }
    return (
      <span className="flex items-center gap-1.5 min-w-0" data-testid="kerah-bius-status">
        <span className="font-bold truncate">
          {derived.activeIncident?.monsterNameBm}
        </span>
        <span
          className={`inline-flex items-center gap-0.5 font-mono text-[11px] font-bold tabular-nums px-1.5 py-0.5 rounded shrink-0 ${
            isEscalated
              ? 'bg-[#DC2626] text-white'
              : isBius
                ? 'bg-[#0B3A5E] text-[#7DD3FC]'
                : 'bg-[#DBEAFE] text-[#143672]'
          }`}
          data-testid="kerah-bius-remaining"
        >
          <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
          {derived.remainingTimeLabel}
        </span>
      </span>
    );
  })();

  const statusToneClasses = isReady
    ? isEscalated
      ? isBius
        ? 'bg-[#381317] border-[#F87171] text-[#FECACA]'
        : 'bg-[#FDF1EE] border-[#DC2626] text-[#991B1B]'
      : isBius
        ? 'bg-[#0E2B47] border-[#38BDF8] text-[#E0F2FE]'
        : 'bg-[#EFF6FF] border-[#1D4E9E] text-[#143672]'
    : derived.status === 'insufficient_staff'
      ? isBius
        ? 'bg-[#2E200B] border-[#F59E0B] text-[#FDE68A]'
        : 'bg-[#FEF8EC] border-[#D97706] text-[#7C4A03]'
      : isBius
        ? 'bg-[#0B1B2C] border-[#1D3B57] text-[#9BB8D1]'
        : 'bg-[#EFECE4] border-[#D5D0C3] text-[#4E5E69]';

  if (variant === 'header') {
    return (
      <div
        data-testid="kerah-bius-control"
        data-placement="header"
        data-bius-state={derived.status}
        className="flex items-center gap-1.5 min-w-0 shrink"
      >
        <button
          type="button"
          onClick={onOpenWaveDrawer}
          title="Buka panel Unit BIUS & jadual gelombang"
          aria-label={`Status gelombang BIUS: ${derived.statusText}. Buka panel Unit BIUS`}
          data-testid="hud-bius-wave-status"
          className={`min-h-[44px] px-2.5 py-1 rounded-lg border text-xs flex items-center gap-1.5 min-w-0 max-w-[165px] lg:max-w-[240px] cursor-pointer transition-colors hover:opacity-90 ${statusToneClasses} ${buttonFocusClasses}`}
        >
          {isLocked ? (
            <Lock className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
          ) : isEscalated || derived.status === 'insufficient_staff' ? (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Shield className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          <div className="min-w-0 flex-1 text-left leading-tight">{statusContent}</div>
        </button>

        <button
          type="button"
          disabled={!derived.canClick}
          aria-busy={isDeploying}
          aria-label={
            isReady
              ? `Kerah BIUS untuk ${derived.activeIncident?.monsterNameBm}, baki masa ${derived.remainingTimeLabel}`
              : `${derived.actionLabel} — ${derived.statusText}`
          }
          onClick={onPressKerah}
          data-testid="kerah-bius-button"
          className={`min-h-[44px] min-w-[44px] px-3 py-1.5 rounded-lg border text-xs font-extrabold tracking-tight inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
            derived.canClick ? 'cursor-pointer' : ''
          } ${buttonAccentClasses} ${buttonFocusClasses}`}
        >
          <Rocket className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{derived.actionLabel}</span>
        </button>
      </div>
    );
  }

  // Mobile & tablet portrait: fixed, full-width action area above the bottom dock with safe-area padding
  return (
    <div
      data-ui-theme={theme}
      data-testid="kerah-bius-control"
      data-placement="bottom"
      data-bius-state={derived.status}
      className="pointer-events-none fixed inset-x-0 z-40 px-2 sm:px-3"
      style={{
        bottom: 'calc(4.5rem + env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
      }}
    >
      <div
        className={`pointer-events-auto w-full rounded-2xl border p-1.5 shadow-lg backdrop-blur-md flex items-center gap-2 ui-theme-transition ${
          isReady
            ? isEscalated
              ? isBius
                ? 'bg-[#2B1014]/96 border-[#F87171]'
                : 'bg-[#FEF2F2]/96 border-[#DC2626]'
              : isBius
                ? 'bg-[#092138]/96 border-[#38BDF8]'
                : 'bg-[#EFF6FF]/96 border-[#1D4E9E]'
            : pal.dockSurface
        }`}
      >
        <button
          type="button"
          onClick={onOpenWaveDrawer}
          title="Buka panel Unit BIUS & jadual gelombang"
          aria-label={`Status gelombang BIUS: ${derived.statusText}. Buka panel Unit BIUS`}
          data-testid="hud-bius-wave-status"
          className={`min-h-[44px] px-2.5 py-1.5 rounded-xl border text-xs flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer transition-colors hover:opacity-90 ${statusToneClasses} ${buttonFocusClasses}`}
        >
          {isLocked ? (
            <Lock className="w-4 h-4 shrink-0 opacity-80" aria-hidden="true" />
          ) : isEscalated || derived.status === 'insufficient_staff' ? (
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <div className="min-w-0 flex-1 leading-tight">
            {isReady && (
              <div className="text-[10px] font-bold uppercase tracking-wide opacity-80">
                {isEscalated
                  ? `Gelombang ${derived.activeIncident?.waveNumber} · Meningkat`
                  : `Gelombang ${derived.activeIncident?.waveNumber} Aktif`}
              </div>
            )}
            <div className="min-w-0">{statusContent}</div>
          </div>
        </button>

        <button
          type="button"
          disabled={!derived.canClick}
          aria-busy={isDeploying}
          aria-label={
            isReady
              ? `Kerah BIUS untuk ${derived.activeIncident?.monsterNameBm}, baki masa ${derived.remainingTimeLabel}`
              : `${derived.actionLabel} — ${derived.statusText}`
          }
          onClick={onPressKerah}
          data-testid="kerah-bius-button"
          className={`min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-xl border text-xs font-extrabold tracking-tight inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
            derived.canClick ? 'cursor-pointer' : ''
          } ${buttonAccentClasses} ${buttonFocusClasses}`}
        >
          <Rocket className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{derived.actionLabel}</span>
        </button>
      </div>
    </div>
  );
};

interface BiusSquadPickerModalProps {
  theme: VisualTheme;
  state: SimState;
  incidentId: string;
  selectedStaffIds: string[];
  isDeploying: boolean;
  errorMessage: string | null;
  onChangeSelectedStaffIds: (nextIds: string[]) => void;
  onConfirmDeploy: (incidentId: string, staffIds: string[]) => void;
  onClose: () => void;
}

export const BiusSquadPickerModal: React.FC<BiusSquadPickerModalProps> = ({
  theme,
  state,
  incidentId,
  selectedStaffIds,
  isDeploying,
  errorMessage,
  onChangeSelectedStaffIds,
  onConfirmDeploy,
  onClose,
}) => {
  const pal = THEME_PALETTE[theme];
  const isBius = pal.isBius;
  const camp = state.campaign?.active ? state.campaign : null;
  const targetIncident =
    camp?.incidents.find((inc) => inc.incidentId === incidentId) ?? null;

  const absMin = getCurrentCampaignAbsMinute(state);
  const incidentExpired = Boolean(
    !targetIncident ||
      targetIncident.status === 'missed' ||
      targetIncident.deadlinePenaltyApplied ||
      (targetIncident.status !== 'alerted' && targetIncident.status !== 'escalated') ||
      absMin >= targetIncident.deadlineAbsMinute
  );
  const remainingMinutes = targetIncident
    ? Math.max(0, targetIncident.deadlineAbsMinute - absMin)
    : 0;
  const isEscalated = Boolean(
    targetIncident &&
      !incidentExpired &&
      (targetIncident.status === 'escalated' || absMin >= targetIncident.escalationAbsMinute)
  );

  const deployableStaff = getDeployableClinicStaff(state);
  const deployableSet = new Set(deployableStaff.map((s) => s.id));
  const validSelectedIds = Array.from(new Set(selectedStaffIds)).filter((id) =>
    deployableSet.has(id)
  );
  const selectedStaffMembers = validSelectedIds
    .map((id) => deployableStaff.find((s) => s.id === id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));
  const coverageGaps = previewDeploymentCoverageGaps(state, validSelectedIds);
  const uncoveredRoomNames = Array.from(new Set(coverageGaps.map((g) => g.roomName)));

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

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

  const liveError = errorMessage ?? (incidentExpired ? 'Gelombang sudah tamat' : null);
  const canConfirm = validSelectedIds.length === 3 && !isDeploying;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bius-squad-picker-title"
      data-testid="bius-squad-picker"
      data-ui-theme={theme}
      className="fixed inset-0 z-50 bg-[#0B1520]/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2 sm:p-4"
      style={{
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
      }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className={`w-full max-w-md max-h-[90dvh] sm:max-h-[85dvh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ui-theme-transition ${pal.panelSurface}`}
      >
        {/* Pinned Header */}
        <div
          className={`px-4 py-3 border-b flex items-start justify-between gap-2 shrink-0 ${pal.borderSubtle}`}
        >
          <div className="min-w-0">
            <h2
              id="bius-squad-picker-title"
              className={`font-display font-bold text-sm flex items-center gap-1.5 ${pal.titleText}`}
            >
              <Shield className="w-4 h-4 shrink-0 text-[#0284C7]" aria-hidden="true" />
              <span className="truncate">Pilih Skuad BIUS (3 Staf)</span>
            </h2>
            {targetIncident && (
              <div className={`mt-0.5 text-xs flex flex-wrap items-center gap-1.5 ${pal.mutedText}`}>
                <span className="font-semibold">
                  G{targetIncident.waveNumber}: {targetIncident.monsterNameBm}
                </span>
                {!incidentExpired ? (
                  <span
                    className={`inline-flex items-center gap-0.5 font-mono text-[11px] font-bold px-1.5 py-0.5 rounded tabular-nums ${
                      isEscalated
                        ? 'bg-[#DC2626] text-white'
                        : isBius
                          ? 'bg-[#0B3A5E] text-[#7DD3FC]'
                          : 'bg-[#DBEAFE] text-[#143672]'
                    }`}
                  >
                    <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                    Baki {formatRemainingInGameTime(remainingMinutes)}
                  </span>
                ) : (
                  <span className="font-bold text-[#DC2626]">Tamat</span>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pemilih skuad BIUS"
            className={`min-w-[44px] min-h-[44px] -mr-2 -mt-1 flex items-center justify-center rounded-lg cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#38BDF8] ${pal.mutedText} hover:opacity-100`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Pinned Selected Squad Summary + Coverage Warnings + Expiry Error */}
        <div className={`px-4 py-2.5 border-b space-y-2 shrink-0 ${pal.borderSubtle}`}>
          {liveError && (
            <div
              role="alert"
              data-testid="squad-picker-error"
              className="p-2.5 rounded-xl border bg-[#7F1D1D] border-[#F87171] text-white text-xs font-bold flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{liveError}</span>
            </div>
          )}

          {/* 3 Selected Squad Slots */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className={`font-semibold flex items-center gap-1 ${pal.titleText}`}>
                <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Skuad Dipilih ({validSelectedIds.length}/3)
              </span>
              {deployableStaff.length >= 3 && validSelectedIds.length < 3 && (
                <button
                  type="button"
                  onClick={handleAutoPick}
                  className={`text-[11px] font-bold underline cursor-pointer ${pal.accentText}`}
                >
                  Cadang 3 Staf
                </button>
              )}
            </div>
            <div
              className="grid grid-cols-3 gap-1.5"
              data-testid="squad-picker-selected-slots"
            >
              {[0, 1, 2].map((slotIdx) => {
                const member = selectedStaffMembers[slotIdx];
                return (
                  <div
                    key={slotIdx}
                    className={`px-2 py-1.5 rounded-lg border text-[11px] leading-tight min-h-[40px] flex flex-col justify-center ${
                      member
                        ? isBius
                          ? 'bg-[#0E4A75] border-[#38BDF8] text-white'
                          : 'bg-[#1D4E9E] border-[#143672] text-white'
                        : pal.cardMutedSurface
                    }`}
                  >
                    {member ? (
                      <>
                        <div className="font-bold truncate">{member.name}</div>
                        <div className="text-[10px] opacity-85 truncate">
                          {ROLE_SHORT_LABELS[member.role]}
                        </div>
                      </>
                    ) : (
                      <span className={`text-[10px] ${pal.mutedText}`}>
                        Slot {slotIdx + 1} kosong
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Uncovered Rooms Warning */}
          <div
            data-testid="squad-picker-coverage-warning"
            className={`p-2 rounded-lg border text-[11px] leading-snug ${
              uncoveredRoomNames.length > 0
                ? isBius
                  ? 'bg-[#2B200C] border-[#B45309] text-[#FDE68A]'
                  : 'bg-[#FEF8EC] border-[#E0BE7E] text-[#6E4409]'
                : isBius
                  ? 'bg-[#0E2D28] border-[#1F7566] text-[#A7F3D0]'
                  : 'bg-[#EAF3F0] border-[#BBDAD0] text-[#154A41]'
            }`}
          >
            {uncoveredRoomNames.length > 0 ? (
              <span>
                <strong>Bilik tanpa liputan:</strong> {uncoveredRoomNames.join(', ')}.
              </span>
            ) : (
              <span>Semua bilik aktif masih mempunyai liputan staf.</span>
            )}
          </div>
        </div>

        {/* Scrollable Staff Roster */}
        <div
          data-testid="squad-picker-roster"
          className="flex-1 min-h-0 overflow-y-auto p-3 space-y-1.5"
        >
          {deployableStaff.length < 3 && (
            <div className={`p-2.5 rounded-lg border text-xs font-semibold ${pal.cardMutedSurface}`}>
              Perlu 3 staf tersedia. ({deployableStaff.length}/3 tersedia sekarang)
            </div>
          )}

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
                data-squad-staff-id={st.id}
                aria-pressed={picked}
                onClick={() => toggleStaff(st.id)}
                className={`w-full min-h-[48px] px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-2 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#38BDF8] ${
                  picked
                    ? isBius
                      ? 'bg-[#0E4A75] border-[#38BDF8] text-white'
                      : 'bg-[#1D4E9E] border-[#143672] text-white'
                    : pal.cardSurface
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold truncate">
                    {st.name}{' '}
                    <span className="font-normal opacity-85">
                      ({ROLE_SHORT_LABELS[st.role]})
                    </span>
                  </div>
                  <div className={`text-[11px] truncate ${picked ? 'text-[#DBEAFE]' : pal.mutedText}`}>
                    {roleAction.nameBm} · {room ? room.name : 'Rondaan'} · Lesu {Math.round(st.fatigue)}%
                  </div>
                </div>
                <span
                  className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                    picked
                      ? 'bg-white text-[#143672] border-white'
                      : isBius
                        ? 'border-[#335C81]'
                        : 'border-[#C7C1B5]'
                  }`}
                  aria-hidden="true"
                >
                  {picked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </span>
              </button>
            );
          })}
        </div>

        {/* Pinned Footer — always visible while roster scrolls */}
        <div
          data-testid="squad-picker-footer"
          className={`px-4 py-3 border-t flex items-center gap-2 shrink-0 ${pal.borderSubtle} ${
            isBius ? 'bg-[#091829]' : 'bg-[#F1EEE5]'
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            className={`min-h-[44px] px-4 rounded-xl border text-xs font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#38BDF8] ${pal.cardSurface}`}
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            aria-busy={isDeploying}
            data-testid="squad-picker-deploy"
            onClick={() => onConfirmDeploy(incidentId, validSelectedIds)}
            className={`min-h-[44px] flex-1 px-4 rounded-xl border text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] ${
              canConfirm
                ? 'bg-[#0284C7] hover:bg-[#0369A1] border-[#7DD3FC] text-white cursor-pointer shadow-md'
                : isBius
                  ? 'bg-[#0E2034] border-[#1F3F5E] text-[#7A9BB8] cursor-not-allowed'
                  : 'bg-[#E2DDD0] border-[#CFCAC0] text-[#7C8994] cursor-not-allowed'
            }`}
          >
            <Rocket className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{isDeploying ? 'Sedang dikerah…' : 'Kerah Sekarang'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
