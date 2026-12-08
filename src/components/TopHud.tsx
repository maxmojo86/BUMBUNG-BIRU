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
import { getCompletedCount, getWaitingCount } from '../sim/engine';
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
  const pal = THEME_PALETTE[theme];
  const isBius = pal.isBius;
  const waitingCount = getWaitingCount(state);
  const completedCount = getCompletedCount(state);
  const activeAlerts = state.alerts.filter((a) => !a.dismissed);
  const latestPa = state.paLog[state.paLog.length - 1];
  const isRaining = state.weather.rainIntensity > 0.1;
  const hasFloodedTiles = state.tiles.some((t) => t.flooded);

  const camp = state.campaign?.active ? state.campaign : null;
  const clockText = camp
    ? formatDayClockFromMinuteOfDay(Math.floor(state.tick / TICKS_PER_GAME_MINUTE), camp.hours)
    : formatGameClock(state.tick);
  const activeCampaignWaves = camp
    ? camp.incidents.filter((inc) => inc.status === 'alerted' || inc.status === 'escalated')
    : [];
  const hasEscalatedWave = activeCampaignWaves.some((inc) => inc.status === 'escalated');
  const campaignScore = camp ? computeCampaignScoreBreakdown(state) : null;

  const speeds: Array<{ val: SimSpeed; label: string; icon: 'pause' | 'play' | 'ff' }> = [
    { val: 0, label: 'Jeda', icon: 'pause' },
    { val: 1, label: '1×', icon: 'play' },
    { val: 2, label: '2×', icon: 'ff' },
    { val: 4, label: '4×', icon: 'ff' },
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
        className={`pointer-events-auto h-14 px-3 sm:px-4 backdrop-blur-sm border-b flex items-center justify-between gap-2 sm:gap-3 ui-theme-transition ${pal.headerSurface}`}
      >
        {/* Left: Brand + Day + Clock + Weather + Speed */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <AtlasIcon theme={theme} name="emblem" size={20} className="hidden sm:block" />
            <span
              className={`font-display font-extrabold text-sm sm:text-base tracking-tight whitespace-nowrap ${pal.titleText}`}
            >
              BUMBUNG BIRU
            </span>
            <span className={`text-xs hidden xl:inline whitespace-nowrap ${pal.mutedText}`}>
              <span className="hidden 2xl:inline">Klinik Kesihatan Bandar Kangar · </span>
              {state.sandboxMode
                ? 'Mod Bebas'
                : camp
                  ? `Hari ${camp.currentDay}/${camp.totalDays} · ${getDayNameBm(camp.currentDay)}`
                  : state.scenarioId === 'isnin_pagi_gabungan'
                    ? 'Isnin Pagi: Kes Gabungan'
                    : 'Isnin Pagi'}
            </span>
          </div>

          <div className={`h-5 w-px ${pal.dividerBg}`} />

          <div className="flex items-center gap-2">
            {camp && (
              <span className={`text-xs font-bold xl:hidden whitespace-nowrap ${pal.titleText}`}>
                H{camp.currentDay}/5 {getDayNameBm(camp.currentDay)}
              </span>
            )}
            <span className="font-mono text-sm sm:text-base font-semibold tabular-nums whitespace-nowrap">
              {clockText}
            </span>
            <span className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap ${pal.mutedText}`}>
              {isRaining ? (
                <>
                  <CloudRain className={`w-3.5 h-3.5 ${pal.accentText}`} />
                  <span className={`font-semibold hidden sm:inline ${pal.accentText}`}>Hujan Lebat</span>
                </>
              ) : (
                <>
                  <Sun className={`w-3.5 h-3.5 ${isBius ? 'text-[#FBBF24]' : 'text-[#B87D1E]'}`} />
                  <span className="hidden sm:inline">Cerah</span>
                </>
              )}
            </span>
          </div>

          {/* Speed Segmented Control using Classic/BIUS atlas icons & states */}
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
                  onClick={() => onSetSpeed(sp.val)}
                  className={`px-2 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 focus-visible:outline-2 focus-visible:outline-offset-1 ${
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

        {/* Center: Key Clinic & Campaign Metrics (clean unboxed tabular numerals) */}
        <div className="hidden md:flex items-center gap-3.5 text-xs min-w-0">
          <div className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className={pal.mutedText}>Baki</span>
            <span
              className={`font-mono text-sm font-semibold tabular-nums ${
                state.cash < 0 ? pal.dangerText : state.cash < 500 ? pal.warnText : ''
              }`}
            >
              RM {state.cash.toLocaleString('en-MY')}
            </span>
          </div>

          <span className="opacity-35" aria-hidden="true">·</span>

          <div className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className={pal.mutedText}>Menunggu</span>
            <span
              className={`font-mono text-sm font-semibold tabular-nums ${
                waitingCount >= 6 ? pal.warnText : ''
              }`}
            >
              {waitingCount}
            </span>
          </div>

          <span className="opacity-35" aria-hidden="true">·</span>

          <div className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className={pal.mutedText}>Selesai</span>
            <span className={`font-mono text-sm font-semibold tabular-nums ${pal.positiveText}`}>
              {completedCount}/{TARGET_COMPLETED_VISITS}
            </span>
          </div>

          {camp && (
            <>
              <span className="opacity-35 hidden lg:inline" aria-hidden="true">·</span>
              <div
                title="Keadaan Daerah & Integriti Klinik"
                className="hidden lg:flex items-baseline gap-1.5 whitespace-nowrap"
              >
                <span className={pal.mutedText}>Daerah/Klinik</span>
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

          <span className="opacity-35 hidden xl:inline" aria-hidden="true">·</span>

          <button
            type="button"
            onClick={onOpenBiusDrawer}
            title="Lebihan Operasi / Minit (Syarat Unit BIUS)"
            className="hidden xl:flex items-baseline gap-1.5 whitespace-nowrap cursor-pointer hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 rounded"
          >
            <span className={pal.mutedText}>Lebihan</span>
            <span
              className={`font-mono text-sm font-semibold tabular-nums ${
                state.bius.rollingSurplusPerMin >= state.bius.thresholdRmPerMin
                  ? pal.positiveText
                  : state.bius.rollingSurplusPerMin < 0
                    ? pal.dangerText
                    : ''
              }`}
            >
              RM {state.bius.rollingSurplusPerMin.toFixed(2)}/m
            </span>
            {state.bius.qualified && !state.bius.facilityUnlocked && (
              <span className={`inline-flex items-center gap-0.5 text-[11px] font-bold ${pal.accentText}`}>
                <Shield className="w-3 h-3" />
                Layak BIUS
              </span>
            )}
            {state.bius.facilityUnlocked && (
              <span className={`inline-flex items-center gap-0.5 text-[11px] font-bold ${pal.positiveText}`}>
                <Shield className="w-3 h-3" />
                BIUS Aktif
              </span>
            )}
          </button>

          {campaignScore && (
            <>
              <span className="opacity-35 hidden 2xl:inline" aria-hidden="true">·</span>
              <div className="hidden 2xl:flex items-baseline gap-1 whitespace-nowrap">
                <span className={pal.mutedText}>Skor</span>
                <span className={`font-mono text-sm font-semibold tabular-nums ${pal.titleText}`}>
                  {campaignScore.totalScore}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Right: Active Wave Alert, Certificate (sandbox), Alerts, Save, Mute, Title */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {saveToast && (
            <span className={`text-xs font-medium whitespace-nowrap hidden sm:inline ${pal.positiveText}`}>
              {saveToast}
            </span>
          )}

          {activeCampaignWaves.length > 0 && (
            <button
              type="button"
              onClick={onOpenBiusDrawer}
              title="Buka panel Unit Tindak Balas BIUS untuk gelombang aktif"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
              <span>
                {hasEscalatedWave ? 'Gelombang Meningkat' : 'Gelombang Aktif'} ({activeCampaignWaves.length})
              </span>
            </button>
          )}

          {state.sandboxMode && camp?.frozenResult && onOpenCertificate && (
            <AtlasButton
              theme={theme}
              skin="secondary"
              icon="printer"
              iconSize={15}
              onClick={onOpenCertificate}
              title="Lihat & Cetak Sijil Tamat Kempen (Rekod Dibekukan)"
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
              title="Kerah Pekerja Am Lap Air di laluan bertakung"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
              <span>Kerah Pekerja Am Lap Air</span>
            </button>
          )}

          <AtlasButton
            theme={theme}
            skin={activeAlerts.length > 0 ? 'primary' : 'secondary'}
            onClick={onToggleAlertsDrawer}
            title="Notifikasi & PA"
            className="!min-h-[32px] !py-1 !px-2.5"
          >
            <Bell className="w-3.5 h-3.5" />
            <span className="font-mono tabular-nums">{activeAlerts.length}</span>
          </AtlasButton>

          <AtlasButton
            theme={theme}
            skin="secondary"
            onClick={onManualSave}
            title="Simpan Syif"
            className="!min-h-[32px] !py-1 !px-2.5"
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Simpan Syif</span>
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
            className="w-9 h-9"
          >
            {muted ? (
              <VolumeX className={`w-4 h-4 ${pal.dangerText}`} />
            ) : (
              <Volume2 className={`w-4 h-4 ${pal.positiveText}`} />
            )}
          </AtlasButton>

          <AtlasButton
            theme={theme}
            skin="circle"
            onClick={onOpenTitle}
            title="Menu Utama"
            aria-label="Menu Utama"
            className="w-9 h-9"
          >
            <Home className="w-4 h-4" />
          </AtlasButton>
        </div>
      </header>

      {/* Visual PA System Announcement Strip */}
      {latestPa && (
        <div
          className={`pointer-events-auto self-center mt-2 max-w-2xl mx-4 px-3.5 py-1.5 rounded-md border flex items-center gap-2.5 text-xs ui-theme-transition ${
            isBius
              ? 'bg-[#091727]/94 text-[#E6F4FF] border-[#25608D]'
              : 'bg-[#1B2A38]/92 text-[#F5F2EA] border-[#2F4559]'
          }`}
        >
          <Megaphone className={`w-3.5 h-3.5 shrink-0 ${isBius ? 'text-[#38BDF8]' : 'text-[#8AB4F8]'}`} />
          <span className="font-mono text-[11px] text-[#A8B8C6] tabular-nums shrink-0">
            {formatGameClock(latestPa.tick)}
          </span>
          <span className="truncate">{normalizeMalayDisplayText(latestPa.text)}</span>
        </div>
      )}

      {/* Priority Active Alert Banner */}
      {activeAlerts.length > 0 && (
        <div className="pointer-events-auto self-center mt-2 w-full max-w-xl px-4 space-y-1.5">
          {activeAlerts.slice(0, 2).map((alert) => {
            const isUrgent = alert.severity === 'urgent';
            const isWarning = alert.severity === 'warning';
            return (
              <div
                key={alert.id}
                className={`px-3.5 py-2.5 rounded-lg border flex items-start justify-between gap-3 text-xs shadow-sm ui-theme-transition ${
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
                <div className="space-y-1 min-w-0">
                  <div className="font-semibold flex items-center gap-1.5">
                    {alert.actionType === 'dispatch_mop' && <Droplets className="w-3.5 h-3.5 shrink-0" />}
                    <span>{normalizeMalayDisplayText(alert.title)}</span>
                  </div>
                  <p className="opacity-90 leading-snug">{normalizeMalayDisplayText(alert.detail)}</p>
                  <div className="flex items-center gap-2 pt-0.5">
                    {alert.actionType === 'dispatch_mop' && hasFloodedTiles && (
                      <button
                        type="button"
                        onClick={onDispatchMop}
                        className="px-2.5 py-1 bg-[#1D4E9E] hover:bg-[#163D7D] text-white font-semibold rounded text-[11px] whitespace-nowrap cursor-pointer"
                      >
                        Hantar Pekerja Am (Mop)
                      </button>
                    )}
                    {alert.actionType && alert.actionType !== 'dispatch_mop' && (
                      <button
                        type="button"
                        onClick={() => onFocusAlertTarget(alert.actionType, alert.actionTargetId)}
                        className={`px-2.5 py-1 border border-current/25 font-semibold rounded text-[11px] whitespace-nowrap cursor-pointer ${
                          isBius ? 'bg-white/10 hover:bg-white/20' : 'bg-white/80 hover:bg-white'
                        }`}
                      >
                        Lihat Perincian
                      </button>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDismissAlert(alert.id)}
                  aria-label="Tutup amaran"
                  className="p-1 opacity-70 hover:opacity-100 rounded cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
