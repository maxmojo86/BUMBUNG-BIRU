import React, { useEffect, useRef, useState } from 'react';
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
  Award,
  MoreHorizontal,
  Pause,
  Play,
  MessageSquare,
} from 'lucide-react';
import {
  formatDayClockFromMinuteOfDay,
  getDayNameBm,
} from '../bius/campaign';
import type { KerahBiusDerivedState } from '../bius/deploymentControl';
import { formatGameClock, TARGET_COMPLETED_VISITS, TICKS_PER_GAME_MINUTE } from '../sim/data';
import { getCompletedCount } from '../sim/engine';
import { normalizeMalayDisplayText } from '../sim/locale';
import { SimSpeed, SimState } from '../sim/types';
import { TutorialUiHighlight } from '../sim/classicTutorial';
import { THEME_PALETTE, VisualTheme } from '../ui/theme';
import { KerahBiusControl, KerahBiusPlacement } from './KerahBiusControl';
import { AtlasButton, AtlasIcon } from './SkinnedUi';
import { MusicVolumeControl } from './MusicVolumeControl';

interface TopHudProps {
  state: SimState;
  theme: VisualTheme;
  biusUnlockPulseKey: number;
  tutorialHighlight?: TutorialUiHighlight;
  kerahBiusPlacement: KerahBiusPlacement;
  kerahBiusDerived: KerahBiusDerivedState;
  muted: boolean;
  musicVolume: number;
  ambientBanterEnabled?: boolean;
  saveToast: string | null;
  onSetSpeed: (speed: SimSpeed) => void;
  onToggleMute: () => void;
  onToggleAmbientBanter?: () => void;
  onChangeMusicVolume: (volume: number) => void;
  onManualSave: () => void;
  onOpenTitle: () => void;
  onDispatchMop: () => void;
  onDismissAlert: (id: string) => void;
  onFocusAlertTarget: (actionType?: string, targetId?: string) => void;
  onToggleAlertsDrawer: () => void;
  onOpenProgramsDrawer: () => void;
  onOpenBiusDrawer: () => void;
  onPressKerahBius: () => void;
  onOpenCertificate?: () => void;
}

export const TopHud: React.FC<TopHudProps> = ({
  state,
  theme,
  biusUnlockPulseKey,
  tutorialHighlight = 'none',
  kerahBiusPlacement,
  kerahBiusDerived,
  muted,
  musicVolume,
  ambientBanterEnabled = true,
  saveToast,
  onSetSpeed,
  onToggleMute,
  onToggleAmbientBanter,
  onChangeMusicVolume,
  onManualSave,
  onOpenTitle,
  onDispatchMop,
  onDismissAlert,
  onFocusAlertTarget,
  onToggleAlertsDrawer,
  onOpenProgramsDrawer,
  onOpenBiusDrawer,
  onPressKerahBius,
  onOpenCertificate,
}) => {
  const [dismissedPaId, setDismissedPaId] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const lastActiveSpeedRef = useRef<Exclude<SimSpeed, 0>>(1);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  if (state.speed !== 0) {
    lastActiveSpeedRef.current = state.speed;
  }

  useEffect(() => {
    if (!moreOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [moreOpen]);

  const pal = THEME_PALETTE[theme];
  const isBius = pal.isBius;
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
  const visitFeeRm = state.economy?.visitOperationFeeRm ?? 90;

  const camp = state.campaign?.active ? state.campaign : null;
  const showHeaderKerahBius = Boolean(camp && kerahBiusPlacement === 'header');
  const clockText = camp
    ? formatDayClockFromMinuteOfDay(Math.floor(state.tick / TICKS_PER_GAME_MINUTE), camp.hours)
    : formatGameClock(state.tick);

  const speeds: Array<{ val: SimSpeed; label: string; title: string }> = [
    { val: 0, label: '', title: 'Jeda (Space)' },
    { val: 1, label: '1×', title: 'Kelajuan 1×' },
    { val: 2, label: '2×', title: 'Kelajuan 2×' },
    { val: 4, label: '4×', title: 'Kelajuan 4×' },
  ];

  const handleTogglePause = () => {
    if (state.speed === 0) {
      onSetSpeed(lastActiveSpeedRef.current);
    } else {
      onSetSpeed(0);
    }
  };

  const handleCycleSpeed = () => {
    const order: Array<Exclude<SimSpeed, 0>> = [1, 2, 4];
    const current = state.speed === 0 ? lastActiveSpeedRef.current : state.speed;
    const next =
      state.speed === 0
        ? current
        : order[(order.indexOf(current) + 1) % order.length];
    onSetSpeed(next);
  };

  const displaySpeedLabel = `${state.speed === 0 ? lastActiveSpeedRef.current : state.speed}×`;

  // Avoid showing duplicate flood toast when the dedicated urgent Hujan Lebat bar is already visible
  const visiblePriorityAlert = activeAlerts.find(
    (a) => !(hasFloodedTiles && a.actionType === 'dispatch_mop')
  );

  return (
    <div
      data-ui-theme={theme}
      className="pointer-events-none fixed top-0 inset-x-0 z-40 flex flex-col"
    >
      {/* Corrugated Blue-Roof Top Motif Bar with safe-area top coverage */}
      <div
        className={`relative w-full overflow-hidden ui-theme-transition ${
          isBius
            ? 'bg-gradient-to-r from-[#0C3B66] via-[#0EA5E9] to-[#0C3B66]'
            : 'bg-[#1D4E9E]'
        }`}
        style={{ paddingTop: 'env(safe-area-inset-top)', minHeight: '6px' }}
      >
        {biusUnlockPulseKey > 0 && isBius && (
          <div
            key={`roof-sweep-${biusUnlockPulseKey}`}
            className="bius-roof-sweep-beam"
            aria-hidden="true"
          />
        )}
      </div>

      {/* Main single-row HUD bar — guaranteed to fit 320px with fixed right Menu Utama */}
      <header
        className={`pointer-events-auto min-h-[54px] px-1.5 sm:px-3 py-1 backdrop-blur-sm border-b flex items-center justify-between gap-1 sm:gap-2.5 ui-theme-transition ${pal.headerSurface}`}
        style={{
          paddingLeft: 'max(0.375rem, env(safe-area-inset-left))',
          paddingRight: 'max(0.375rem, env(safe-area-inset-right))',
        }}
      >
        {/* Left: Brand (lg+), Clock + Weather, Pause & Speed */}
        <div className="flex items-center gap-1 sm:gap-2 min-w-0 shrink-0">
          <div className="hidden lg:flex items-center gap-2 pr-1">
            <AtlasIcon theme={theme} name="emblem" size={19} />
            <span
              className={`font-display font-extrabold text-sm tracking-tight whitespace-nowrap ${pal.titleText}`}
            >
              BUMBUNG BIRU
            </span>
            <span className={`text-xs whitespace-nowrap ${pal.mutedText}`}>
              {state.sandboxMode
                ? 'Bebas'
                : camp
                  ? `H${camp.currentDay}/${camp.totalDays} ${getDayNameBm(camp.currentDay)}`
                  : 'Isnin'}
            </span>
            <div className={`h-4 w-px ml-1 ${pal.dividerBg}`} />
          </div>

          {/* Clock + Weather (+ Day on campaign mobile) */}
          <div
            className="flex flex-col sm:flex-row sm:items-center leading-tight shrink-0 pr-0.5"
            title={isRaining ? 'Hujan Lebat' : 'Cuaca Cerah'}
          >
            <div className="flex items-center gap-1">
              <span
                data-testid="hud-clock"
                className="font-mono text-xs sm:text-sm font-bold tabular-nums whitespace-nowrap"
              >
                {clockText}
              </span>
              {isRaining ? (
                <CloudRain className={`w-3.5 h-3.5 shrink-0 ${pal.accentText}`} aria-hidden="true" />
              ) : (
                <Sun
                  className={`w-3.5 h-3.5 shrink-0 hidden sm:inline ${
                    isBius ? 'text-[#FBBF24]' : 'text-[#B87D1E]'
                  }`}
                  aria-hidden="true"
                />
              )}
            </div>
            {camp && (
              <span className={`text-[10px] font-bold lg:hidden leading-none ${pal.mutedText}`}>
                H{camp.currentDay}/{camp.totalDays}
              </span>
            )}
          </div>

          {/* Compact 44px Pause/Play + 44px Speed Cycle (mobile & tight landscape campaign header) */}
          <div
            className={`flex ${showHeaderKerahBius ? 'md:hidden' : 'sm:hidden'} items-center gap-0.5 rounded-lg border p-0.5 shrink-0 ${
              isBius
                ? 'bg-[#091421] border-[#1F4B70]'
                : 'bg-[#E8E4D8] border-[#D5D0C3]'
            } ${
              tutorialHighlight === 'speed'
                ? 'ring-2 ring-[#F59E0B] ring-offset-1 ring-offset-[#F7F5EF]'
                : ''
            }`}
          >
            <button
              type="button"
              onClick={handleTogglePause}
              title={state.speed === 0 ? 'Sambung Masa (Space)' : 'Jeda Masa (Space)'}
              aria-label={state.speed === 0 ? 'Sambung Masa' : 'Jeda Masa'}
              aria-pressed={state.speed === 0}
              data-testid="hud-pause-toggle"
              className={`min-w-[44px] min-h-[44px] rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                state.speed === 0
                  ? 'bg-[#B86512] text-white'
                  : isBius
                    ? 'text-[#CBE2F5] hover:bg-[#132942]'
                    : 'text-[#253540] hover:bg-white/70'
              }`}
            >
              {state.speed === 0 ? (
                <Play className="w-4 h-4 fill-current" />
              ) : (
                <Pause className="w-4 h-4 fill-current" />
              )}
            </button>
            <button
              type="button"
              onClick={handleCycleSpeed}
              title={`Kelajuan ${displaySpeedLabel} (ketik untuk tukar)`}
              aria-label={`Kelajuan masa ${displaySpeedLabel}`}
              data-testid="hud-speed-cycle"
              className={`min-w-[44px] min-h-[44px] px-1.5 rounded-md font-mono text-xs font-bold tabular-nums flex items-center justify-center transition-colors cursor-pointer ${
                state.speed > 0
                  ? isBius
                    ? 'bg-[#0E649B] text-white'
                    : 'bg-[#1D4E9E] text-white'
                  : isBius
                    ? 'text-[#89AECB]'
                    : 'text-[#556671]'
              }`}
            >
              {displaySpeedLabel}
            </button>
          </div>

          {/* Tablet / Landscape / Desktop: Full 4-button Speed Segmented Control */}
          <div
            className={`hidden ${showHeaderKerahBius ? 'md:flex' : 'sm:flex'} items-center gap-0.5 p-0.5 rounded-lg border ui-theme-transition shrink-0 ${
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
                  aria-pressed={active}
                  onClick={() => onSetSpeed(sp.val)}
                  className={`min-w-[44px] min-h-[44px] px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center justify-center gap-1 focus-visible:outline-2 focus-visible:outline-offset-1 ${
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
                  {sp.val === 0 ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    sp.label
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Center: Always-Visible Baki Tunai + Permanent Campaign BIUS Deployment Control (Desktop & Landscape) */}
        <div className="flex items-center justify-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onOpenProgramsDrawer}
            title={`Baki Tunai semasa (+RM ${visitFeeRm} Bayaran Operasi PKD/lawatan). Ketik untuk pecahan Program & Hasil.`}
            aria-label={`Baki Tunai RM ${state.cash.toLocaleString('en-MY')}. Buka Program dan Hasil`}
            data-testid="hud-cash"
            className="min-h-[44px] px-1.5 sm:px-2.5 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer hover:opacity-85 transition-opacity focus-visible:outline-2 focus-visible:outline-offset-1"
          >
            <span className={`hidden ${showHeaderKerahBius ? 'xl:inline' : 'md:inline'} text-xs font-medium ${pal.mutedText}`}>
              Baki Tunai
            </span>
            <span
              className={`font-mono text-xs sm:text-sm font-bold tabular-nums ${
                state.cash < 0
                  ? pal.dangerText
                  : state.cash < 500
                    ? pal.warnText
                    : pal.titleText
              }`}
            >
              RM {state.cash.toLocaleString('en-MY')}
            </span>
          </button>

          {/* Subtle progress counter on spacious desktop only */}
          <div
            title="Rawatan Selesai"
            className={`hidden ${showHeaderKerahBius ? '2xl:flex' : 'xl:flex'} items-baseline gap-1 text-xs whitespace-nowrap shrink-0`}
          >
            <span className="opacity-35 mr-1" aria-hidden="true">·</span>
            <span className={pal.mutedText}>Selesai</span>
            <span className={`font-mono text-sm font-semibold tabular-nums ${pal.positiveText}`}>
              {completedCount}/{TARGET_COMPLETED_VISITS}
            </span>
          </div>

          {showHeaderKerahBius && (
            <KerahBiusControl
              variant="header"
              theme={theme}
              derived={kerahBiusDerived}
              onPressKerah={onPressKerahBius}
              onOpenWaveDrawer={onOpenBiusDrawer}
            />
          )}
        </div>

        {/* Right: Compact More (⋯) Menu + Fixed Home (Menu Utama) Slot */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {saveToast && (
            <span
              role="status"
              className={`text-xs font-semibold whitespace-nowrap hidden md:inline mr-1 ${pal.positiveText}`}
            >
              {saveToast}
            </span>
          )}

          {/* Compact ⋯ Secondary Controls Menu */}
          <div ref={moreMenuRef} className="relative">
            <AtlasButton
              theme={theme}
              skin="circle"
              active={moreOpen}
              onClick={() => setMoreOpen((v) => !v)}
              title="Lagi Kawalan"
              aria-label="Lagi Kawalan"
              aria-expanded={moreOpen}
              aria-haspopup="menu"
              data-testid="hud-more-button"
              className="w-11 h-11 relative"
            >
              <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
              {activeAlerts.length > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#DC2626] ring-2 ring-[#F7F5EF]"
                />
              )}
            </AtlasButton>

            {moreOpen && (
              <div
                role="menu"
                aria-label="Kawalan Tambahan"
                data-testid="hud-more-menu"
                className={`absolute right-0 top-full mt-1.5 w-64 max-w-[calc(100vw-1rem)] rounded-xl border shadow-lg p-2 space-y-1.5 z-50 backdrop-blur-md ${pal.panelSurface}`}
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onManualSave();
                    setMoreOpen(false);
                  }}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer transition-colors ${
                    isBius ? 'hover:bg-[#142E49] text-[#E6F4FF]' : 'hover:bg-[#ECE7DA] text-[#1A242B]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Save className={`w-4 h-4 ${pal.accentText}`} />
                    <span>Simpan Syif</span>
                  </span>
                  {saveToast && (
                    <span className={`text-[11px] font-medium ${pal.positiveText}`}>{saveToast}</span>
                  )}
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onToggleAlertsDrawer();
                    setMoreOpen(false);
                  }}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer transition-colors ${
                    isBius ? 'hover:bg-[#142E49] text-[#E6F4FF]' : 'hover:bg-[#ECE7DA] text-[#1A242B]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Bell className={`w-4 h-4 ${activeAlerts.length > 0 ? pal.warnText : pal.accentText}`} />
                    <span>Notifikasi &amp; PA</span>
                  </span>
                  <span
                    className={`font-mono text-[11px] font-bold px-1.5 py-0.5 rounded tabular-nums ${
                      activeAlerts.length > 0
                        ? 'bg-[#DC2626] text-white'
                        : isBius
                          ? 'bg-[#122840] text-[#9EC6E8]'
                          : 'bg-[#E5E0D3] text-[#4B5B66]'
                    }`}
                  >
                    {activeAlerts.length}
                  </span>
                </button>

                {onToggleAmbientBanter && (
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={ambientBanterEnabled}
                    data-testid="hud-toggle-ambient-banter"
                    onClick={onToggleAmbientBanter}
                    className={`w-full min-h-[44px] px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer transition-colors ${
                      isBius ? 'hover:bg-[#142E49] text-[#E6F4FF]' : 'hover:bg-[#ECE7DA] text-[#1A242B]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <MessageSquare className={`w-4 h-4 ${ambientBanterEnabled ? pal.positiveText : pal.mutedText}`} />
                      <span>Bual Sembang Klinik</span>
                    </span>
                    <span className={`text-[11px] font-mono ${ambientBanterEnabled ? pal.positiveText : pal.mutedText}`}>
                      {ambientBanterEnabled ? 'AKTIF' : 'MATI'}
                    </span>
                  </button>
                )}

                {state.sandboxMode && camp?.frozenResult && onOpenCertificate && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onOpenCertificate();
                      setMoreOpen(false);
                    }}
                    className={`w-full min-h-[44px] px-3 py-2 rounded-lg flex items-center gap-2.5 text-xs font-semibold cursor-pointer transition-colors ${
                      isBius ? 'hover:bg-[#142E49] text-[#E6F4FF]' : 'hover:bg-[#ECE7DA] text-[#1A242B]'
                    }`}
                  >
                    <Award className={`w-4 h-4 ${pal.positiveText}`} />
                    <span>Sijil Tamat Kempen</span>
                  </button>
                )}

                <div className={`border-t pt-2 mt-1 space-y-1.5 ${pal.borderSubtle}`}>
                  <div className={`px-2 text-[11px] font-semibold ${pal.mutedText}`}>
                    Tetapan Bunyi
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={onToggleMute}
                    className={`w-full min-h-[44px] px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer transition-colors ${
                      isBius ? 'hover:bg-[#142E49] text-[#E6F4FF]' : 'hover:bg-[#ECE7DA] text-[#1A242B]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      {muted ? (
                        <VolumeX className={`w-4 h-4 ${pal.dangerText}`} />
                      ) : (
                        <Volume2 className={`w-4 h-4 ${pal.positiveText}`} />
                      )}
                      <span>{muted ? 'Aktifkan Bunyi' : 'Senyapkan Bunyi'}</span>
                    </span>
                    <span className={`text-[11px] font-mono ${pal.mutedText}`}>
                      {muted ? 'SENYAP' : 'AKTIF'}
                    </span>
                  </button>

                  <div className="px-1 pb-0.5">
                    <MusicVolumeControl
                      theme={theme}
                      muted={muted}
                      musicVolume={musicVolume}
                      onToggleMute={onToggleMute}
                      onChangeMusicVolume={onChangeMusicVolume}
                      showMuteButton={false}
                      className="w-full justify-between"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Fixed right-side Home button — ALWAYS visible and tappable */}
          <AtlasButton
            theme={theme}
            skin="circle"
            onClick={onOpenTitle}
            title="Menu Utama"
            aria-label="Menu Utama"
            data-testid="hud-home-button"
            className="w-11 h-11 shrink-0"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
          </AtlasButton>
        </div>
      </header>

      {/* Mobile save toast pill */}
      {saveToast && (
        <div className="pointer-events-none self-end mr-3 mt-1 md:hidden">
          <span
            role="status"
            className={`inline-block px-2.5 py-1 rounded-md text-xs font-semibold shadow-sm border ${pal.panelSurface} ${pal.positiveText}`}
          >
            {saveToast}
          </span>
        </div>
      )}

      {/* Urgent Action Bar: Hujan Lebat (Lap Air) */}
      {hasFloodedTiles && (
        <div className="pointer-events-auto self-center mt-1.5 px-2 w-full max-w-lg flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={onDispatchMop}
            title="Kerah Pekerja Am Lap Air"
            data-testid="urgent-lap-air"
            className={`min-h-[44px] px-3.5 py-2 text-xs font-bold rounded-xl border shadow-md inline-flex items-center gap-2 transition-colors cursor-pointer ${
              isBius
                ? 'bg-[#0E4B78] border-[#38BDF8] text-white hover:bg-[#136099]'
                : 'bg-[#1D4E9E] border-[#143672] text-white hover:bg-[#163D7D]'
            } ${
              tutorialHighlight === 'mop'
                ? 'ring-2 ring-[#F59E0B] ring-offset-2 ring-offset-[#F7F5EF]'
                : ''
            }`}
          >
            <Droplets className="w-4 h-4 shrink-0" />
            <span>Hujan Lebat · Lap Air</span>
          </button>
        </div>
      )}

      {/* Single Compact Priority Alert Toast */}
      {visiblePriorityAlert && (() => {
        const alert = visiblePriorityAlert;
        const isUrgent = alert.severity === 'urgent';
        const isWarning = alert.severity === 'warning';
        return (
          <div className="pointer-events-auto self-center mt-1.5 w-full max-w-lg px-2 sm:px-4">
            <div
              key={alert.id}
              className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs shadow-sm ui-theme-transition ${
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
              <div className="flex items-center gap-1 shrink-0">
                {alert.actionType && alert.actionType !== 'dispatch_mop' && (
                  <button
                    type="button"
                    onClick={() => onFocusAlertTarget(alert.actionType, alert.actionTargetId)}
                    className={`min-h-[44px] px-3 border border-current/25 font-semibold rounded-md text-[11px] whitespace-nowrap cursor-pointer ${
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
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center opacity-70 hover:opacity-100 rounded cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Transient PA Announcement Strip (lg+ desktop centered between tutorial card and inspector; mobile players view PA in ⋯ -> Notifikasi & PA) */}
      {showLatestPa && latestPa && !visiblePriorityAlert && !hasFloodedTiles && (
        <div
          className={`pointer-events-auto hidden lg:flex self-center mt-1.5 max-w-md px-3 py-1 rounded-lg border items-center gap-2 text-xs ui-theme-transition ${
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
            className="p-1 opacity-65 hover:opacity-100 rounded cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
