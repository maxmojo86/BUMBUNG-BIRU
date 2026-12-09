import React from 'react';
import {
  Volume2,
  VolumeX,
  Save,
  Home,
  CloudRain,
  Sun,
  Bell,
  Megaphone,
  Droplets,
  X,
  Shield,
  Award,
  AlertTriangle,
} from 'lucide-react';
import {
  computeCampaignScoreBreakdown,
  formatDayClockFromMinuteOfDay,
  getDayNameBm,
} from '../bius/campaign';
import { formatGameClock, TARGET_COMPLETED_VISITS, TICKS_PER_GAME_MINUTE } from '../sim/data';
import { computeProjectedPkdGrant, getCompletedCount, getWaitingCount } from '../sim/engine';
import { normalizeMalayDisplayText } from '../sim/locale';
import { SimSpeed, SimState } from '../sim/types';
import { TutorialUiHighlight } from '../sim/classicTutorial';
import { THEME_PALETTE, VisualTheme } from '../ui/theme';
import { AtlasButton, AtlasIcon } from './SkinnedUi';
import { MusicVolumeControl } from './MusicVolumeControl';

interface TopHudProps {
  state: SimState;
  theme: VisualTheme;
  biusUnlockPulseKey: number;
  tutorialHighlight?: TutorialUiHighlight;
  muted: boolean;
  musicVolume: number;
  saveToast: string | null;
  onSetSpeed: (speed: SimSpeed) => void;
  onToggleMute: () => void;
  onChangeMusicVolume: (volume: number) => void;
  onManualSave: () => void;
  onOpenTitle: () => void;
  onDispatchMop: () => void;
  onDismissAlert: (id: string) => void;
  onFocusAlertTarget: (actionType?: string, targetId?: string) => void;
  onToggleAlertsDrawer: () => void;
  onOpenBiusDrawer: () => void;
  onOpenCertificate?: () => void;
}

export const TopHud: React.FC<TopHudProps> = ({
  state,
  theme,
  biusUnlockPulseKey,
  tutorialHighlight = 'none',
  muted,
  musicVolume,
  saveToast,
  onSetSpeed,
  onToggleMute,
  onChangeMusicVolume,
  onManualSave,
  onOpenTitle,
  onDispatchMop,
  onDismissAlert,
  onFocusAlertTarget,
  onToggleAlertsDrawer,
  onOpenBiusDrawer,
  onOpenCertificate,
}) => {
  const [dismissedPaId, setDismissedPaId] = React.useState<string | null>(null);
  const pal = THEME_PALETTE[theme];
  const isBius = pal.isBius;
  const waitingCount = getWaitingCount(state);
  const completedCount = getCompletedCount(state);
  const activeAlerts = state.alerts.filter((a) => !a.dismissed);
  const latestPa = state.paLog[state.paLog.length - 1];
  const showLatestPa = Boolean(
    latestPa &&
      latestPa.id !== dismissedPaId &&
      state.tick - latestPa.tick <= 180
  );
  const isRaining = state.weather.rainIntensity > 0.1;
  const hasFloodedTiles = state.tiles.some((t) => t.flooded);
  const projectedGrant = computeProjectedPkdGrant(state);
  const projectedClosingBonusRm = projectedGrant.paid ? 0 : projectedGrant.totalProjectedRm;
  const visitFeeRm = state.economy?.visitOperationFeeRm ?? 90;

  const camp = state.campaign?.active ? state.campaign : null;
  const clockText = camp
    ? formatDayClockFromMinuteOfDay(Math.floor(state.tick / TICKS_PER_GAME_MINUTE), camp.hours)
    : formatGameClock(state.tick);
  const activeCampaignWaves = camp
    ? camp.incidents.filter((inc) => inc.status === 'alerted' || inc.status === 'escalated')
    : [];
  const hasEscalatedWave = activeCampaignWaves.some((inc) => inc.status === 'escalated');
  const campaignScore = camp ? computeCampaignScoreBreakdown(state) : null;

  const speeds: Array<{ val: SimSpeed; label: string; title: string; icon: 'pause' | 'play' | 'ff' }> = [
    { val: 0, label: '', title: 'Jeda (Space)', icon: 'pause' },
    { val: 1, label: '1×', title: 'Kelajuan 1×', icon: 'play' },
    { val: 2, label: '2×', title: 'Kelajuan 2×', icon: 'ff' },
    { val: 4, label: '4×', title: 'Kelajuan 4×', icon: 'ff' },
  ];

  return (
    <div
      data-ui-theme={theme}
      className="pointer-events-none fixed top-0 inset-x-0 z-30 flex flex-col"
    >
      {/* Corrugated Blue-Roof Top Motif Bar with one-shot Cyan Sweep on BIUS Facility Unlock */}
      <div
        className={`relative h-1.5 w-full overflow-hidden ui-theme-transition ${
          isBius
            ? 'bg-gradient-to-r from-[#0C3B66] via-[#0EA5E9] to-[#0C3B66]'
            : 'bg-[#1D4E9E]'
        }`}
      >
        {biusUnlockPulseKey > 0 && isBius && (
          <div
            key={`roof-sweep-${biusUnlockPulseKey}`}
            className="bius-roof-sweep-beam"
            aria-hidden="true"
          />
        )}
      </div>

      {/* Main single-row HUD bar */}
      <header
        className={`pointer-events-auto h-13 px-3 sm:px-4 backdrop-blur-sm border-b flex items-center justify-between gap-2 sm:gap-3 ui-theme-transition ${pal.headerSurface}`}
      >
        {/* Left: Brand + Day + Clock + Weather + Speed */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <div className="flex items-center gap-2">
            <AtlasIcon theme={theme} name="emblem" size={19} className="hidden sm:block" />
            <span
              className={`font-display font-extrabold text-sm tracking-tight whitespace-nowrap ${pal.titleText}`}
            >
              BUMBUNG BIRU
            </span>
            <span className={`text-xs hidden lg:inline whitespace-nowrap ${pal.mutedText}`}>
              {state.sandboxMode
                ? 'Bebas'
                : camp
                  ? `H${camp.currentDay}/${camp.totalDays} ${getDayNameBm(camp.currentDay)}`
                  : 'Isnin'}
            </span>
          </div>

          <div className={`h-4 w-px ${pal.dividerBg}`} />

          <div className="flex items-center gap-1.5">
            {camp && (
              <span className={`text-xs font-bold lg:hidden whitespace-nowrap ${pal.titleText}`}>
                H{camp.currentDay}
              </span>
            )}
            <span className="font-mono text-sm font-semibold tabular-nums whitespace-nowrap">
              {clockText}
            </span>
            <span
              title={isRaining ? 'Hujan Lebat' : 'Cuaca Cerah'}
              className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap ${pal.mutedText}`}
            >
              {isRaining ? (
                <>
                  <CloudRain className={`w-3.5 h-3.5 ${pal.accentText}`} />
                  <span className={`font-semibold hidden sm:inline ${pal.accentText}`}>Hujan</span>
                </>
              ) : (
                <Sun className={`w-3.5 h-3.5 ${isBius ? 'text-[#FBBF24]' : 'text-[#B87D1E]'}`} />
              )}
            </span>
          </div>

          {/* Speed Segmented Control */}
          <div
            className={`flex items-center gap-0.5 p-0.5 rounded-lg border ui-theme-transition ${
              isBius
                ? 'bg-[#091421] border-[#1F4B70]'
                : 'bg-[#E8E4D8] border-[#D5D0C3]'
            } ${
              tutorialHighlight === 'speed'
                ? 'ring-2 ring-[#F59E0B] ring-offset-2 ring-offset-[#F7F5EF]'
                : ''
            }`}
          >
            {speeds.map((sp) => {
              const active = state.speed === sp.val;
              return (
                <button
                  key={sp.val}
                  type="button"
                  title={sp.title}
                  aria-label={sp.title}
                  onClick={() => onSetSpeed(sp.val)}
                  className={`px-2 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center justify-center gap-1 focus-visible:outline-2 focus-visible:outline-offset-1 ${
                    active
                      ? sp.val === 0
                        ? 'bg-[#B86512] text-white'
                        : isBius
                          ? 'bg-[#0E649B] text-white shadow-[0_0_8px_rgba(56,189,248,0.35)]'
                          : 'bg-[#1D4E9E] text-white'
                      : isBius
                        ? 'text-[#A8C6E0] hover:text-white hover:bg-[#132942]'
                        : 'text-[#3A4A54] hover:text-[#1A242B] hover:bg-white/60'
                  }`}
                >
                  {sp.val === 0 && <AtlasIcon theme={theme} name={sp.icon} size={13} />}
                  {sp.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Center: Clean Unboxed Tabular Metrics */}
        <div className="hidden md:flex items-center gap-3 text-xs min-w-0">
          <div
            title={`Baki Tunai semasa (Bayaran Operasi PKD +RM ${visitFeeRm} setiap lawatan selesai)`}
            className="flex items-baseline gap-1 whitespace-nowrap"
          >
            <span className={`hidden xl:inline ${pal.mutedText}`}>Tunai</span>
            <span
              className={`font-mono text-sm font-bold tabular-nums ${
                state.cash < 0 ? pal.dangerText : state.cash < 500 ? pal.warnText : ''
              }`}
            >
              RM {state.cash.toLocaleString('en-MY')}
            </span>
          </div>

          <span className="opacity-35" aria-hidden="true">·</span>

          <button
            type="button"
            onClick={onOpenBiusDrawer}
            title="Lebihan Operasi bergulir 60 minit (hasil operasi nyata tolak kos berulang; perbelanjaan peluasan dikecualikan)"
            className="flex items-baseline gap-1 whitespace-nowrap cursor-pointer hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 rounded"
          >
            <span className={pal.mutedText}>Lebihan</span>
            <span
              className={`font-mono text-sm font-semibold tabular-nums ${
                state.bius.rollingSurplusPerMin >= state.bius.thresholdRmPerMin
                  ? pal.positiveText
                  : state.bius.rollingSurplusPerMin > 0
                    ? pal.positiveText
                    : state.bius.rollingSurplusPerMin < 0
                      ? pal.dangerText
                      : ''
              }`}
            >
              {state.bius.rollingSurplusPerMin >= 0 ? '+' : ''}RM {state.bius.rollingSurplusPerMin.toFixed(1)}/m
            </span>
            {state.bius.qualified && !state.bius.facilityUnlocked && (
              <Shield className={`w-3.5 h-3.5 self-center ${pal.accentText}`} />
            )}
            {state.bius.facilityUnlocked && (
              <Shield className={`w-3.5 h-3.5 self-center ${pal.positiveText}`} />
            )}
          </button>

          <span className="opacity-35 hidden xl:inline" aria-hidden="true">·</span>

          <div
            title={
              projectedGrant.paid
                ? `Bonus tamat syif telah dibayar (RM ${state.economy.grantEarnedRm})`
                : `Anggaran bonus masa tunggu tamat syif (+RM ${state.economy.grantWaitBonusRm} jika >= ${state.economy.grantWaitMinVisits} lawatan & median < 25 min)`
            }
            className="hidden xl:flex items-baseline gap-1 whitespace-nowrap"
          >
            <span className={pal.mutedText}>Bonus</span>
            <span
              className={`font-mono text-sm font-semibold tabular-nums ${
                projectedClosingBonusRm > 0 ? pal.positiveText : pal.mutedText
              }`}
            >
              +RM {projectedClosingBonusRm}
            </span>
          </div>

          <span className="opacity-35" aria-hidden="true">·</span>

          <div title="Pesakit Menunggu" className="flex items-baseline gap-1 whitespace-nowrap">
            <span className={pal.mutedText}>Giliran</span>
            <span
              className={`font-mono text-sm font-semibold tabular-nums ${
                waitingCount >= 6 ? pal.warnText : ''
              }`}
            >
              {waitingCount}
            </span>
          </div>

          <span className="opacity-35" aria-hidden="true">·</span>

          <div title="Rawatan Selesai" className="flex items-baseline gap-1 whitespace-nowrap">
            <span className={pal.mutedText}>Selesai</span>
            <span className={`font-mono text-sm font-semibold tabular-nums ${pal.positiveText}`}>
              {completedCount}/{TARGET_COMPLETED_VISITS}
            </span>
          </div>

          {camp && (
            <>
              <span className="opacity-35 hidden lg:inline" aria-hidden="true">·</span>
              <div
                title="Keadaan Daerah / Integriti Klinik"
                className="hidden lg:flex items-baseline gap-1 whitespace-nowrap"
              >
                <span className={pal.mutedText}>Klinik</span>
                <span
                  className={`font-mono text-sm font-semibold tabular-nums ${
                    camp.clinicIntegrityPct < 45 || camp.districtConditionPct < 45
                      ? pal.dangerText
                      : ''
                  }`}
                >
                  {camp.districtConditionPct}%/{camp.clinicIntegrityPct}%
                </span>
              </div>
            </>
          )}

          {campaignScore && (
            <>
              <span className="opacity-35 hidden 2xl:inline" aria-hidden="true">·</span>
              <div title="Skor Kempen" className="hidden 2xl:flex items-baseline gap-1 whitespace-nowrap">
                <span className={pal.mutedText}>Skor</span>
                <span className={`font-mono text-sm font-semibold tabular-nums ${pal.titleText}`}>
                  {campaignScore.totalScore}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Right: Priority Action, Alerts, Save, Audio, Home */}
        <div className="flex items-center gap-1.5 shrink-0">
          {saveToast && (
            <span className={`text-xs font-medium whitespace-nowrap hidden sm:inline ${pal.positiveText}`}>
              {saveToast}
            </span>
          )}

          {activeCampaignWaves.length > 0 && (
            <button
              type="button"
              onClick={onOpenBiusDrawer}
              title="Buka Unit BIUS untuk gelombang aktif"
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                hasEscalatedWave
                  ? isBius
                    ? 'bg-[#3D1418] border-[#F87171] text-[#FECACA] hover:bg-[#521A20]'
                    : 'bg-[#FDF1EE] border-[#DC2626] text-[#991B1B] hover:bg-[#FEE2E2]'
                  : isBius
                    ? 'bg-[#10304F] border-[#38BDF8] text-[#E0F2FE] hover:bg-[#17416A]'
                    : 'bg-[#EFF6FF] border-[#1D4E9E] text-[#143672] hover:bg-[#DBEAFE]'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Gelombang ({activeCampaignWaves.length})</span>
            </button>
          )}

          {state.sandboxMode && camp?.frozenResult && onOpenCertificate && (
            <AtlasButton
              theme={theme}
              skin="secondary"
              icon="printer"
              iconSize={15}
              onClick={onOpenCertificate}
              title="Lihat & Cetak Sijil Tamat Kempen"
              className="!min-h-[32px] !py-1 !px-2.5"
            >
              <Award className="w-3.5 h-3.5 hidden" />
              <span>Sijil</span>
            </AtlasButton>
          )}

          {hasFloodedTiles && (
            <button
              type="button"
              onClick={onDispatchMop}
              title="Kerah Pekerja Am Lap Air"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isBius
                  ? 'bg-[#0E4B78] border-[#38BDF8] text-white hover:bg-[#136099]'
                  : 'bg-[#1D4E9E] border-[#143672] text-white hover:bg-[#163D7D]'
              } ${
                tutorialHighlight === 'mop'
                  ? 'ring-2 ring-[#F59E0B] ring-offset-2 ring-offset-[#F7F5EF]'
                  : ''
              }`}
            >
              <Droplets className="w-3.5 h-3.5" />
              <span>Lap Air</span>
            </button>
          )}

          <AtlasButton
            theme={theme}
            skin={activeAlerts.length > 0 ? 'primary' : 'secondary'}
            onClick={onToggleAlertsDrawer}
            title="Notifikasi & PA"
            aria-label={`Notifikasi dan PA (${activeAlerts.length})`}
            className="!min-h-[32px] !py-1 !px-2"
          >
            <Bell className="w-3.5 h-3.5" />
            <span className="font-mono tabular-nums">{activeAlerts.length}</span>
          </AtlasButton>

          <AtlasButton
            theme={theme}
            skin="circle"
            onClick={onManualSave}
            title="Simpan Syif"
            aria-label="Simpan Syif"
            className="w-8 h-8"
          >
            <Save className="w-3.5 h-3.5" />
          </AtlasButton>

          <MusicVolumeControl
            theme={theme}
            muted={muted}
            musicVolume={musicVolume}
            onToggleMute={onToggleMute}
            onChangeMusicVolume={onChangeMusicVolume}
            compact
            showMuteButton={false}
            className="hidden sm:inline-flex"
          />

          <AtlasButton
            theme={theme}
            skin="circle"
            onClick={onToggleMute}
            title={muted ? 'Aktifkan Bunyi' : 'Senyapkan Bunyi'}
            aria-label={muted ? 'Aktifkan Bunyi' : 'Senyapkan Bunyi'}
            className="w-8 h-8"
          >
            {muted ? (
              <VolumeX className={`w-3.5 h-3.5 ${pal.dangerText}`} />
            ) : (
              <Volume2 className={`w-3.5 h-3.5 ${pal.positiveText}`} />
            )}
          </AtlasButton>

          <AtlasButton
            theme={theme}
            skin="circle"
            onClick={onOpenTitle}
            title="Menu Utama"
            aria-label="Menu Utama"
            className="w-8 h-8"
          >
            <Home className="w-3.5 h-3.5" />
          </AtlasButton>
        </div>
      </header>

      {/* Transient PA Announcement Strip (auto-hides after ~5 game min or manual close) */}
      {showLatestPa && latestPa && (
        <div
          className={`pointer-events-auto self-center mt-1.5 max-w-xl mx-4 px-3 py-1 rounded-md border flex items-center gap-2 text-xs ui-theme-transition ${
            isBius
              ? 'bg-[#091727]/92 text-[#E6F4FF] border-[#25608D]'
              : 'bg-[#1B2A38]/90 text-[#F5F2EA] border-[#2F4559]'
          }`}
        >
          <Megaphone className={`w-3.5 h-3.5 shrink-0 ${isBius ? 'text-[#38BDF8]' : 'text-[#8AB4F8]'}`} />
          <span className="truncate">{normalizeMalayDisplayText(latestPa.text)}</span>
          <button
            type="button"
            onClick={() => setDismissedPaId(latestPa.id)}
            aria-label="Tutup pengumuman PA"
            className="p-0.5 opacity-65 hover:opacity-100 rounded cursor-pointer shrink-0"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Single Compact Priority Alert Toast */}
      {activeAlerts.length > 0 && (() => {
        const alert = activeAlerts[0];
        const isUrgent = alert.severity === 'urgent';
        const isWarning = alert.severity === 'warning';
        return (
          <div className="pointer-events-auto self-center mt-1.5 w-full max-w-lg px-4">
            <div
              key={alert.id}
              className={`px-3 py-2 rounded-lg border flex items-center justify-between gap-2.5 text-xs shadow-sm ui-theme-transition ${
                isBius
                  ? isUrgent
                    ? 'bg-[#361317]/95 border-[#EF4444] text-[#FEE2E2]'
                    : isWarning
                      ? 'bg-[#33240C]/95 border-[#F59E0B] text-[#FEF3C7]'
                      : 'bg-[#0F243B]/95 border-[#38BDF8] text-[#E0F2FE]'
                  : isUrgent
                    ? 'bg-[#FDF1EE] border-[#DF9D93] text-[#6E1E14]'
                    : isWarning
                      ? 'bg-[#FEF8EC] border-[#E0BE7E] text-[#6E4409]'
                      : 'bg-[#F2F6FB] border-[#BACCE4] text-[#183868]'
              }`}
            >
              <div className="flex items-start gap-2 min-w-0">
                {alert.actionType === 'dispatch_mop' && <Droplets className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                <div className="min-w-0">
                  <div className="font-semibold truncate" title={normalizeMalayDisplayText(alert.detail)}>
                    {normalizeMalayDisplayText(alert.title)}
                  </div>
                  {alert.severity === 'info' && alert.title.includes('Bayaran Operasi PKD') && (
                    <div className="text-[11px] opacity-85 leading-snug mt-0.5">
                      {normalizeMalayDisplayText(alert.detail)}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {alert.actionType === 'dispatch_mop' && hasFloodedTiles && (
                  <button
                    type="button"
                    onClick={onDispatchMop}
                    className="px-2 py-0.5 bg-[#1D4E9E] hover:bg-[#163D7D] text-white font-semibold rounded text-[11px] whitespace-nowrap cursor-pointer"
                  >
                    Lap Air
                  </button>
                )}
                {alert.actionType && alert.actionType !== 'dispatch_mop' && (
                  <button
                    type="button"
                    onClick={() => onFocusAlertTarget(alert.actionType, alert.actionTargetId)}
                    className={`px-2 py-0.5 border border-current/25 font-semibold rounded text-[11px] whitespace-nowrap cursor-pointer ${
                      isBius ? 'bg-white/10 hover:bg-white/20' : 'bg-white/80 hover:bg-white'
                    }`}
                  >
                    Lihat
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDismissAlert(alert.id)}
                  aria-label="Tutup amaran"
                  className="p-0.5 opacity-70 hover:opacity-100 rounded cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
