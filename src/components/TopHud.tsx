import React from 'react';
import {
  Pause,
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
} from 'lucide-react';
import { formatGameClock, TARGET_COMPLETED_VISITS } from '../sim/data';
import { getCompletedCount, getWaitingCount } from '../sim/engine';
import { normalizeMalayDisplayText } from '../sim/locale';
import { SimSpeed, SimState } from '../sim/types';

interface TopHudProps {
  state: SimState;
  muted: boolean;
  saveToast: string | null;
  onSetSpeed: (speed: SimSpeed) => void;
  onToggleMute: () => void;
  onManualSave: () => void;
  onOpenTitle: () => void;
  onDispatchMop: () => void;
  onDismissAlert: (id: string) => void;
  onFocusAlertTarget: (actionType?: string, targetId?: string) => void;
  onToggleAlertsDrawer: () => void;
  onOpenBiusDrawer: () => void;
}

export const TopHud: React.FC<TopHudProps> = ({
  state,
  muted,
  saveToast,
  onSetSpeed,
  onToggleMute,
  onManualSave,
  onOpenTitle,
  onDispatchMop,
  onDismissAlert,
  onFocusAlertTarget,
  onToggleAlertsDrawer,
  onOpenBiusDrawer,
}) => {
  const waitingCount = getWaitingCount(state);
  const completedCount = getCompletedCount(state);
  const activeAlerts = state.alerts.filter((a) => !a.dismissed);
  const latestPa = state.paLog[state.paLog.length - 1];
  const isRaining = state.weather.rainIntensity > 0.1;
  const hasFloodedTiles = state.tiles.some((t) => t.flooded);

  const speeds: Array<{ val: SimSpeed; label: string }> = [
    { val: 0, label: 'Jeda' },
    { val: 1, label: '1×' },
    { val: 2, label: '2×' },
    { val: 4, label: '4×' },
  ];

  return (
    <div className="pointer-events-none fixed top-0 inset-x-0 z-30 flex flex-col">
      {/* Main single-row HUD bar */}
      <header className="pointer-events-auto h-14 px-4 bg-[#F7F5EF]/95 backdrop-blur-sm border-b border-[#D5D0C3] flex items-center justify-between gap-4">
        {/* Left: Brand + Clock + Weather */}
        <div className="flex items-center gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="font-display font-extrabold text-base tracking-tight text-[#143672] whitespace-nowrap">
              BUMBUNG BIRU
            </span>
            <span className="text-xs text-[#6B7A84] hidden xl:inline whitespace-nowrap">
              <span className="hidden 2xl:inline">Klinik Kesihatan Bandar Kangar · </span>
              {state.sandboxMode
                ? 'Mod Bebas'
                : state.scenarioId === 'isnin_pagi_gabungan'
                  ? 'Isnin Pagi: Kes Gabungan'
                  : 'Isnin Pagi'}
            </span>
          </div>

          <div className="h-5 w-px bg-[#D5D0C3]" />

          <div className="flex items-center gap-2.5">
            <span className="font-mono text-base font-semibold text-[#1A242B] tabular-nums whitespace-nowrap">
              {formatGameClock(state.tick)}
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#4A5A64] whitespace-nowrap">
              {isRaining ? (
                <>
                  <CloudRain className="w-3.5 h-3.5 text-[#1D4E9E]" />
                  <span className="text-[#1D4E9E] font-semibold">Hujan Lebat</span>
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5 text-[#B87D1E]" />
                  <span>Cerah</span>
                </>
              )}
            </span>
          </div>

          {/* Speed Segmented Control */}
          <div className="flex items-center gap-0.5 p-0.5 bg-[#E8E4D8] rounded-md">
            {speeds.map((sp) => {
              const active = state.speed === sp.val;
              return (
                <button
                  key={sp.val}
                  onClick={() => onSetSpeed(sp.val)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 ${
                    active
                      ? sp.val === 0
                        ? 'bg-[#B86512] text-white'
                        : 'bg-[#1D4E9E] text-white'
                      : 'text-[#3A4A54] hover:text-[#1A242B]'
                  }`}
                >
                  {sp.val === 0 && <Pause className="w-3 h-3" />}
                  {sp.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Center: Key Clinic Metrics (clean unboxed tabular numerals) */}
        <div className="hidden md:flex items-center gap-5 text-xs">
          <div className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="text-[#5E6E78]">Baki</span>
            <span
              className={`font-mono text-sm font-semibold tabular-nums ${
                state.cash < 0 ? 'text-[#C0392B]' : state.cash < 500 ? 'text-[#B86512]' : 'text-[#1A242B]'
              }`}
            >
              RM {state.cash.toLocaleString('en-MY')}
            </span>
          </div>

          <span className="text-[#CFCAC0]" aria-hidden="true">·</span>

          <div className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="text-[#5E6E78]">Menunggu</span>
            <span
              className={`font-mono text-sm font-semibold tabular-nums ${
                waitingCount >= 6 ? 'text-[#B86512]' : 'text-[#1A242B]'
              }`}
            >
              {waitingCount}
            </span>
          </div>

          <span className="text-[#CFCAC0]" aria-hidden="true">·</span>

          <div className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="text-[#5E6E78]">Selesai</span>
            <span className="font-mono text-sm font-semibold tabular-nums text-[#1F6E61]">
              {completedCount}/{TARGET_COMPLETED_VISITS}
            </span>
          </div>

          <span className="text-[#CFCAC0] hidden xl:inline" aria-hidden="true">·</span>

          <button
            onClick={onOpenBiusDrawer}
            title="Lebihan Operasi / Minit (Syarat Unit BIUS)"
            className="hidden xl:flex items-baseline gap-1.5 whitespace-nowrap cursor-pointer hover:opacity-80"
          >
            <span className="text-[#5E6E78]">Lebihan</span>
            <span
              className={`font-mono text-sm font-semibold tabular-nums ${
                state.bius.rollingSurplusPerMin >= state.bius.thresholdRmPerMin
                  ? 'text-[#1F6E61]'
                  : state.bius.rollingSurplusPerMin < 0
                    ? 'text-[#C0392B]'
                    : 'text-[#1A242B]'
              }`}
            >
              RM {state.bius.rollingSurplusPerMin.toFixed(2)}/m
            </span>
            {state.bius.qualified && !state.bius.facilityUnlocked && (
              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#1D4E9E]">
                <Shield className="w-3 h-3" />
                Layak BIUS
              </span>
            )}
            {state.bius.facilityUnlocked && (
              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#1F6E61]">
                <Shield className="w-3 h-3" />
                BIUS Aktif
              </span>
            )}
          </button>
        </div>

        {/* Right: Alerts, Save, Mute, Title */}
        <div className="flex items-center gap-2 shrink-0">
          {saveToast && (
            <span className="text-xs font-medium text-[#1F6E61] whitespace-nowrap hidden sm:inline">
              {saveToast}
            </span>
          )}

          <button
            onClick={onToggleAlertsDrawer}
            title="Notifikasi & PA"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeAlerts.length > 0
                ? 'bg-[#FFF5E8] border-[#DFB273] text-[#8E4B0A]'
                : 'bg-white border-[#D5D0C3] text-[#3A4A54] hover:bg-[#ECE8DD]'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span className="font-mono tabular-nums">{activeAlerts.length}</span>
          </button>

          <button
            onClick={onManualSave}
            title="Simpan Syif"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold bg-white hover:bg-[#ECE8DD] text-[#2A3842] border border-[#D5D0C3] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-[#1D4E9E]" />
            <span className="hidden lg:inline">Simpan Syif</span>
          </button>

          <button
            onClick={onToggleMute}
            title={muted ? 'Aktifkan Bunyi' : 'Senyapkan Bunyi'}
            className="inline-flex items-center justify-center w-8 h-8 bg-white hover:bg-[#ECE8DD] text-[#2A3842] border border-[#D5D0C3] rounded-md transition-colors shrink-0 cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-[#C0392B]" /> : <Volume2 className="w-4 h-4 text-[#1F6E61]" />}
          </button>

          <button
            onClick={onOpenTitle}
            title="Menu Utama"
            className="inline-flex items-center justify-center w-8 h-8 bg-white hover:bg-[#ECE8DD] text-[#2A3842] border border-[#D5D0C3] rounded-md transition-colors shrink-0 cursor-pointer"
          >
            <Home className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Visual PA System Announcement Strip (visual equivalent of PA audio chime) */}
      {latestPa && (
        <div className="pointer-events-auto self-center mt-2 max-w-2xl mx-4 px-3.5 py-1.5 bg-[#1B2A38]/92 text-[#F5F2EA] rounded-md border border-[#2F4559] flex items-center gap-2.5 text-xs">
          <Megaphone className="w-3.5 h-3.5 text-[#8AB4F8] shrink-0" />
          <span className="font-mono text-[11px] text-[#A8B8C6] tabular-nums shrink-0">
            {formatGameClock(latestPa.tick)}
          </span>
          <span className="truncate">{normalizeMalayDisplayText(latestPa.text)}</span>
        </div>
      )}

      {/* Priority Active Alert Banner (e.g., Hujan Lebat flooded corridor with dispatch action) */}
      {activeAlerts.length > 0 && (
        <div className="pointer-events-auto self-center mt-2 w-full max-w-xl px-4 space-y-1.5">
          {activeAlerts.slice(0, 2).map((alert) => {
            const isUrgent = alert.severity === 'urgent';
            const isWarning = alert.severity === 'warning';
            return (
              <div
                key={alert.id}
                className={`px-3.5 py-2.5 rounded-lg border flex items-start justify-between gap-3 text-xs shadow-sm ${
                  isUrgent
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
                        onClick={onDispatchMop}
                        className="px-2.5 py-1 bg-[#1D4E9E] hover:bg-[#163D7D] text-white font-semibold rounded text-[11px] whitespace-nowrap cursor-pointer"
                      >
                        Hantar Pekerja Am (Mop)
                      </button>
                    )}
                    {alert.actionType && alert.actionType !== 'dispatch_mop' && (
                      <button
                        onClick={() => onFocusAlertTarget(alert.actionType, alert.actionTargetId)}
                        className="px-2.5 py-1 bg-white/80 hover:bg-white border border-current/25 font-semibold rounded text-[11px] whitespace-nowrap cursor-pointer"
                      >
                        Lihat Perincian
                      </button>
                    )}
                  </div>
                </div>
                <button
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
