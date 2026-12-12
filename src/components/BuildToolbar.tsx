import React, { useEffect, useRef, useState } from 'react';
import {
  MousePointer2,
  SquarePlus,
  DoorOpen,
  Armchair,
  Users,
  ReceiptText,
  RotateCw,
  ZoomIn,
  ZoomOut,
  LocateFixed,
  TrendingUp,
  Hammer,
  SlidersHorizontal,
  X,
  Wrench,
  Shield,
  Map as MapIcon,
} from 'lucide-react';
import { DOOR_COST_RM, FIXTURE_DEFS, ROOM_DEFS } from '../sim/data';
import { FixtureKind, RoomKind, Rotation } from '../sim/types';
import { ToolMode } from '../render/isoRenderer';
import { TutorialUiHighlight } from '../sim/classicTutorial';
import { THEME_PALETTE, VisualTheme } from '../ui/theme';
import { AtlasButton } from './SkinnedUi';

export type DrawerMode = 'none' | 'staff' | 'ledger' | 'alerts' | 'upgrades' | 'programs' | 'bius';
export type DockSheetMode = 'none' | 'bina' | 'urus';

interface BuildToolbarProps {
  theme: VisualTheme;
  biusUnlockPulseKey: number;
  tutorialHighlight?: TutorialUiHighlight;
  tool: ToolMode;
  drawer: DrawerMode;
  activeSheet: DockSheetMode;
  cash: number;
  zoom: number;
  biusReady?: boolean;
  biusUnlocked?: boolean;
  activeWaveCount?: number;
  reserveBottomBiusBar?: boolean;
  feedbackToast: { text: string; ok: boolean } | null;
  onSelectTool: (tool: ToolMode) => void;
  onRotateFixture: () => void;
  onToggleDrawer: (drawer: DrawerMode) => void;
  onChangeSheet: (sheet: DockSheetMode) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetCamera: () => void;
}

const BUILDABLE_ROOMS: RoomKind[] = [
  'consultation',
  'observation',
  'screening',
  'pharmacy',
  'staff_rest',
];

const PLACEABLE_FIXTURES: Array<{ group: string; items: FixtureKind[] }> = [
  {
    group: 'Bilik Rawatan & Pemerhatian',
    items: ['consultation_desk', 'exam_bed', 'obs_bed', 'obs_monitor'],
  },
  {
    group: 'Saringan, Farmasi & Rehat',
    items: ['screening_desk', 'vitals_monitor', 'pharmacy_counter', 'med_shelf', 'rest_table', 'rest_chair'],
  },
  {
    group: 'Ruang Menunggu & Koridor',
    items: ['bench', 'sign'],
  },
];

export const BuildToolbar: React.FC<BuildToolbarProps> = ({
  theme,
  biusUnlockPulseKey,
  tutorialHighlight = 'none',
  tool,
  drawer,
  activeSheet,
  cash,
  zoom,
  biusReady,
  biusUnlocked,
  activeWaveCount = 0,
  reserveBottomBiusBar = false,
  feedbackToast,
  onSelectTool,
  onRotateFixture,
  onToggleDrawer,
  onChangeSheet,
  onZoomIn,
  onZoomOut,
  onResetCamera,
}) => {
  const [mapMenuOpen, setMapMenuOpen] = useState(false);
  const mapMenuRef = useRef<HTMLDivElement | null>(null);

  const pal = THEME_PALETTE[theme];
  const isBius = pal.isBius;
  const isBuilding = tool.type !== 'select';
  const isRoomMode = tool.type === 'build_room';
  const isFixtureMode = tool.type === 'place_fixture';
  const isDoorMode = tool.type === 'place_door';

  const highlightBina =
    tutorialHighlight === 'build_room' ||
    tutorialHighlight === 'place_door' ||
    tutorialHighlight === 'place_fixture';
  const highlightUrus = tutorialHighlight === 'staff';

  useEffect(() => {
    if (activeSheet !== 'none' || drawer !== 'none') {
      setMapMenuOpen(false);
    }
  }, [activeSheet, drawer]);

  useEffect(() => {
    if (!mapMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (mapMenuRef.current && !mapMenuRef.current.contains(e.target as Node)) {
        setMapMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMapMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mapMenuOpen]);

  const activeToolSummary = (() => {
    if (isRoomMode) {
      const def = ROOM_DEFS[tool.kind];
      return {
        label: def.shortLabel,
        meta: `RM ${def.costPerTile}/p · seret ${def.minW}×${def.minH}`,
      };
    }
    if (isDoorMode) {
      return {
        label: 'Pasang Pintu',
        meta: `RM ${DOOR_COST_RM} · ketik dinding`,
      };
    }
    if (isFixtureMode) {
      const def = FIXTURE_DEFS[tool.kind];
      return {
        label: def.shortLabel,
        meta: `RM ${def.cost} · ${tool.rotation}°`,
      };
    }
    return null;
  })();

  const handlePickBuildTool = (nextTool: ToolMode) => {
    onSelectTool(nextTool);
    onChangeSheet('none');
  };

  const handlePickManageDrawer = (targetDrawer: DrawerMode) => {
    onSelectTool({ type: 'select' });
    onChangeSheet('none');
    onToggleDrawer(targetDrawer);
  };

  const handleSelectModeClick = () => {
    onSelectTool({ type: 'select' });
    onChangeSheet('none');
    if (drawer !== 'none') {
      onToggleDrawer('none');
    }
  };

  const handleToggleSheet = (sheet: 'bina' | 'urus') => {
    if (activeSheet === sheet) {
      onChangeSheet('none');
    } else {
      onChangeSheet(sheet);
    }
  };

  const showMapMenuTrigger = activeSheet === 'none' && drawer === 'none';

  return (
    <>
      {/* Compact Floating Map Menu (Zoom & Recenter) */}
      {showMapMenuTrigger && (
        <div
          ref={mapMenuRef}
          data-ui-theme={theme}
          className="pointer-events-auto fixed right-2 sm:right-4 z-30 flex flex-col items-end gap-1.5"
          style={{
            bottom: reserveBottomBiusBar
              ? isBuilding
                ? 'calc(12.75rem + env(safe-area-inset-bottom))'
                : 'calc(9rem + env(safe-area-inset-bottom))'
              : isBuilding
                ? 'calc(8.75rem + env(safe-area-inset-bottom))'
                : 'calc(5rem + env(safe-area-inset-bottom))',
            right: 'max(0.5rem, env(safe-area-inset-right))',
          }}
        >
          {mapMenuOpen && (
            <div
              role="menu"
              aria-label="Kawalan Peta dan Zum"
              data-testid="map-menu-popover"
              className={`rounded-xl border shadow-lg p-1.5 flex flex-col gap-1 backdrop-blur-md ui-theme-transition ${pal.panelSurface}`}
            >
              <button
                type="button"
                role="menuitem"
                onClick={onZoomIn}
                aria-label="Zum Masuk"
                className={`min-h-[44px] px-3 rounded-lg flex items-center gap-2 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                  isBius ? 'text-[#E6F4FF] hover:bg-[#142E49]' : 'text-[#1A242B] hover:bg-[#ECE7DA]'
                }`}
              >
                <ZoomIn className="w-4 h-4 shrink-0" />
                <span>Zum Masuk</span>
              </button>

              <div
                className={`px-3 py-1 text-center font-mono text-[11px] font-bold tabular-nums border-y ${pal.borderSubtle} ${pal.mutedText}`}
              >
                {Math.round(zoom * 100)}%
              </div>

              <button
                type="button"
                role="menuitem"
                onClick={onZoomOut}
                aria-label="Zum Keluar"
                className={`min-h-[44px] px-3 rounded-lg flex items-center gap-2 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                  isBius ? 'text-[#E6F4FF] hover:bg-[#142E49]' : 'text-[#1A242B] hover:bg-[#ECE7DA]'
                }`}
              >
                <ZoomOut className="w-4 h-4 shrink-0" />
                <span>Zum Keluar</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onResetCamera();
                  setMapMenuOpen(false);
                }}
                aria-label="Pusatkan Peta"
                className={`min-h-[44px] px-3 rounded-lg flex items-center gap-2 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                  isBius ? 'text-[#7DD3FC] hover:bg-[#142E49]' : 'text-[#143672] hover:bg-[#ECE7DA]'
                }`}
              >
                <LocateFixed className="w-4 h-4 shrink-0" />
                <span>Pusatkan Peta</span>
              </button>
            </div>
          )}

          <AtlasButton
            theme={theme}
            skin="circle"
            active={mapMenuOpen}
            onClick={() => setMapMenuOpen((v) => !v)}
            title="Kawalan Peta & Zum"
            aria-label="Kawalan Peta"
            aria-expanded={mapMenuOpen}
            aria-haspopup="menu"
            data-testid="map-menu-toggle"
            className="w-11 h-11 shadow-md"
          >
            <MapIcon className="w-4 h-4" aria-hidden="true" />
          </AtlasButton>
        </div>
      )}

      {/* Bottom Sheet + Active Build Strip + Fixed 3-Button Dock */}
      <div
        data-ui-theme={theme}
        className="pointer-events-none fixed bottom-0 inset-x-0 z-30 px-2 sm:px-3 pt-1 flex flex-col items-center gap-1.5"
        style={{
          paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
          paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
          paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
        }}
      >
        {/* Stack sheets, active build strip, and feedback toast cleanly above portrait Kerah BIUS bar */}
        <div
          className="pointer-events-none w-full flex flex-col items-center gap-1.5"
          style={{
            marginBottom: reserveBottomBiusBar ? '4.5rem' : undefined,
          }}
        >
        {/* Action Feedback Toast */}
        {feedbackToast && (
          <div
            role="status"
            className={`pointer-events-auto px-3.5 py-1.5 rounded-lg text-xs font-semibold border shadow-sm max-w-[calc(100vw-1rem)] text-center ${
              feedbackToast.ok
                ? 'bg-[#163D36] border-[#266357] text-white'
                : 'bg-[#8E251B] border-[#B43B2E] text-white'
            }`}
          >
            {feedbackToast.text}
          </div>
        )}

        {/* BINA Sheet (Bilik, Pintu, Perabot) — vertically scrollable, closes when item picked */}
        {activeSheet === 'bina' && (
          <section
            aria-label="Menu Bina"
            data-testid="sheet-bina"
            className={`pointer-events-auto w-full max-w-lg ${
              reserveBottomBiusBar ? 'max-h-[48vh]' : 'max-h-[58vh]'
            } backdrop-blur-md border rounded-2xl shadow-lg flex flex-col overflow-hidden ui-theme-transition ${pal.panelSurface}`}
          >
            <div className={`px-3.5 py-2 border-b flex items-center justify-between gap-2 shrink-0 ${pal.borderSubtle}`}>
              <div className="min-w-0">
                <h2 className={`font-display font-bold text-sm ${pal.titleText}`}>Bina</h2>
                <div className={`text-[11px] font-mono tabular-nums ${pal.mutedText}`}>
                  Baki Tunai: RM {cash.toLocaleString('en-MY')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onChangeSheet('none')}
                aria-label="Tutup menu bina"
                className={`min-w-[44px] min-h-[44px] -mr-1.5 flex items-center justify-center rounded-lg cursor-pointer ${pal.mutedText} hover:opacity-100`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto game-scroll p-3 space-y-4">
              {/* Bilik */}
              <div className="space-y-2">
                <div className={`flex items-center gap-1.5 text-xs font-bold ${pal.titleText}`}>
                  <SquarePlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Bilik</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {BUILDABLE_ROOMS.map((rk) => {
                    const def = ROOM_DEFS[rk];
                    const active = isRoomMode && tool.kind === rk;
                    const minCost = def.minW * def.minH * def.costPerTile;
                    const highlightItem =
                      tutorialHighlight === 'build_room' && rk === 'consultation';
                    return (
                      <button
                        key={rk}
                        type="button"
                        data-build-room={rk}
                        onClick={() => handlePickBuildTool({ type: 'build_room', kind: rk })}
                        className={`min-h-[48px] px-2.5 py-2 rounded-xl border text-left flex flex-col justify-center transition-colors cursor-pointer ${
                          active
                            ? isBius
                              ? 'bg-[#0E649B] border-[#38BDF8] text-white'
                              : 'bg-[#1D4E9E] border-[#143672] text-white'
                            : pal.cardSurface
                        } ${highlightItem ? 'ring-2 ring-[#F59E0B] ring-offset-1' : ''}`}
                      >
                        <span className="text-xs font-bold leading-tight">{def.shortLabel}</span>
                        <span
                          className={`font-mono text-[10px] tabular-nums mt-0.5 ${
                            active ? 'opacity-90' : pal.mutedText
                          }`}
                        >
                          RM {def.costPerTile}/p · min RM {minCost}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pintu */}
              <div className={`space-y-2 pt-2 border-t ${pal.borderSubtle}`}>
                <div className={`flex items-center gap-1.5 text-xs font-bold ${pal.titleText}`}>
                  <DoorOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pintu</span>
                </div>
                <button
                  type="button"
                  data-build-door="true"
                  onClick={() => handlePickBuildTool({ type: 'place_door' })}
                  className={`w-full min-h-[48px] px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                    isDoorMode
                      ? isBius
                        ? 'bg-[#0E649B] border-[#38BDF8] text-white'
                        : 'bg-[#1D4E9E] border-[#143672] text-white'
                      : pal.cardSurface
                  } ${tutorialHighlight === 'place_door' ? 'ring-2 ring-[#F59E0B] ring-offset-1' : ''}`}
                >
                  <div>
                    <div className="text-xs font-bold">Pasang Pintu</div>
                    <div className={`text-[11px] ${isDoorMode ? 'opacity-90' : pal.mutedText}`}>
                      Sambungkan bilik ke laluan koridor
                    </div>
                  </div>
                  <span className={`font-mono text-xs font-bold tabular-nums shrink-0 ${isDoorMode ? '' : pal.accentText}`}>
                    RM {DOOR_COST_RM}
                  </span>
                </button>
              </div>

              {/* Perabot */}
              <div className={`space-y-2.5 pt-2 border-t ${pal.borderSubtle}`}>
                <div className={`flex items-center gap-1.5 text-xs font-bold ${pal.titleText}`}>
                  <Armchair className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Perabot</span>
                </div>
                {PLACEABLE_FIXTURES.map((group) => (
                  <div key={group.group} className="space-y-1.5">
                    <div className={`text-[11px] font-semibold ${pal.mutedText}`}>{group.group}</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {group.items.map((fk) => {
                        const def = FIXTURE_DEFS[fk];
                        const active = isFixtureMode && tool.kind === fk;
                        const unaffordable = cash < def.cost;
                        const highlightItem =
                          tutorialHighlight === 'place_fixture' &&
                          (fk === 'consultation_desk' || fk === 'exam_bed');
                        return (
                          <button
                            key={fk}
                            type="button"
                            data-build-fixture={fk}
                            onClick={() =>
                              handlePickBuildTool({
                                type: 'place_fixture',
                                kind: fk,
                                rotation: (isFixtureMode ? tool.rotation : 0) as Rotation,
                              })
                            }
                            className={`min-h-[48px] px-2.5 py-2 rounded-xl border text-left flex flex-col justify-center transition-colors cursor-pointer ${
                              active
                                ? isBius
                                  ? 'bg-[#0E649B] border-[#38BDF8] text-white'
                                  : 'bg-[#1F6E61] border-[#155248] text-white'
                                : unaffordable
                                  ? isBius
                                    ? 'bg-[#0C1929] border-[#1C3854] text-[#5B7792]'
                                    : 'bg-[#F0ECE2] border-[#DBD6C9] text-[#8E9AA2]'
                                  : pal.cardSurface
                            } ${highlightItem ? 'ring-2 ring-[#F59E0B] ring-offset-1' : ''}`}
                          >
                            <span className="text-xs font-bold leading-tight">{def.shortLabel}</span>
                            <span
                              className={`font-mono text-[10px] tabular-nums mt-0.5 ${
                                active ? 'opacity-90' : pal.mutedText
                              }`}
                            >
                              RM {def.cost}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* URUS Sheet (Staf & Gantian, Naik Taraf, Program & Hasil + Lejar & Unit BIUS) */}
        {activeSheet === 'urus' && (
          <section
            aria-label="Menu Urus"
            data-testid="sheet-urus"
            className={`pointer-events-auto w-full max-w-lg ${
              reserveBottomBiusBar ? 'max-h-[48vh]' : 'max-h-[58vh]'
            } backdrop-blur-md border rounded-2xl shadow-lg flex flex-col overflow-hidden ui-theme-transition ${pal.panelSurface}`}
          >
            <div className={`px-3.5 py-2 border-b flex items-center justify-between gap-2 shrink-0 ${pal.borderSubtle}`}>
              <h2 className={`font-display font-bold text-sm ${pal.titleText}`}>Urus Klinik</h2>
              <button
                type="button"
                onClick={() => onChangeSheet('none')}
                aria-label="Tutup menu urus"
                className={`min-w-[44px] min-h-[44px] -mr-1.5 flex items-center justify-center rounded-lg cursor-pointer ${pal.mutedText} hover:opacity-100`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto game-scroll p-3 space-y-2">
              <button
                type="button"
                data-manage-item="staff"
                onClick={() => handlePickManageDrawer('staff')}
                className={`w-full min-h-[52px] px-3 py-2.5 rounded-xl border flex items-center gap-3 text-left transition-colors cursor-pointer ${
                  drawer === 'staff'
                    ? isBius
                      ? 'bg-[#0E649B] border-[#38BDF8] text-white'
                      : 'bg-[#1D4E9E] border-[#143672] text-white'
                    : pal.cardSurface
                } ${tutorialHighlight === 'staff' ? 'ring-2 ring-[#F59E0B] ring-offset-1' : ''}`}
              >
                <Users className="w-5 h-5 shrink-0" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold">Staf &amp; Gantian</div>
                  <div className={`text-[11px] truncate ${drawer === 'staff' ? 'opacity-90' : pal.mutedText}`}>
                    Lantik gantian, tugaskan bilik dan urus rehat
                  </div>
                </div>
              </button>

              <button
                type="button"
                data-manage-item="upgrades"
                onClick={() => handlePickManageDrawer('upgrades')}
                className={`w-full min-h-[52px] px-3 py-2.5 rounded-xl border flex items-center gap-3 text-left transition-colors cursor-pointer ${
                  drawer === 'upgrades'
                    ? isBius
                      ? 'bg-[#0E649B] border-[#38BDF8] text-white'
                      : 'bg-[#1D4E9E] border-[#143672] text-white'
                    : pal.cardSurface
                }`}
              >
                <Wrench className="w-5 h-5 shrink-0" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold">Naik Taraf</div>
                  <div className={`text-[11px] truncate ${drawer === 'upgrades' ? 'opacity-90' : pal.mutedText}`}>
                    Peralatan bilik, pakar, gabungan dan ruang menunggu
                  </div>
                </div>
              </button>

              <button
                type="button"
                data-manage-item="programs"
                onClick={() => handlePickManageDrawer('programs')}
                className={`w-full min-h-[52px] px-3 py-2.5 rounded-xl border flex items-center gap-3 text-left transition-colors cursor-pointer ${
                  drawer === 'programs'
                    ? isBius
                      ? 'bg-[#0E649B] border-[#38BDF8] text-white'
                      : 'bg-[#1D4E9E] border-[#143672] text-white'
                    : pal.cardSurface
                }`}
              >
                <TrendingUp className="w-5 h-5 shrink-0" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold">Program &amp; Hasil</div>
                  <div className={`text-[11px] truncate ${drawer === 'programs' ? 'opacity-90' : pal.mutedText}`}>
                    Lebihan Operasi, Bayaran Operasi PKD dan kontrak
                  </div>
                </div>
              </button>

              <div className={`pt-2 border-t grid grid-cols-2 gap-2 ${pal.borderSubtle}`}>
                <button
                  type="button"
                  data-manage-item="ledger"
                  onClick={() => handlePickManageDrawer('ledger')}
                  className={`min-h-[48px] px-3 py-2 rounded-xl border flex items-center gap-2 text-left transition-colors cursor-pointer ${
                    drawer === 'ledger'
                      ? isBius
                        ? 'bg-[#0E649B] border-[#38BDF8] text-white'
                        : 'bg-[#1D4E9E] border-[#143672] text-white'
                      : pal.cardSurface
                  }`}
                >
                  <ReceiptText className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="text-xs font-bold">Lejar RM</span>
                </button>

                <button
                  key={`bius-sheet-btn-${biusUnlockPulseKey}`}
                  type="button"
                  data-testid="unit-bius-button"
                  data-manage-item="bius"
                  onClick={() => handlePickManageDrawer('bius')}
                  className={`min-h-[48px] px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                    drawer === 'bius' || biusReady || activeWaveCount > 0
                      ? isBius
                        ? 'bg-[#0E649B] border-[#38BDF8] text-white'
                        : 'bg-[#143672] border-[#1D4E9E] text-white'
                      : pal.cardSurface
                  } ${biusUnlockPulseKey > 0 && isBius ? 'bius-unlock-pulse' : ''}`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="text-xs font-bold truncate">Unit BIUS</span>
                  </span>
                  {activeWaveCount > 0 ? (
                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#DC2626] text-white shrink-0">
                      {activeWaveCount}
                    </span>
                  ) : biusReady ? (
                    <span className="text-[10px] font-bold opacity-90 shrink-0">Sedia</span>
                  ) : biusUnlocked ? (
                    <span className="text-[10px] font-bold opacity-85 shrink-0">Aktif</span>
                  ) : null}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Active Build Strip above dock while building */}
        {isBuilding && activeSheet === 'none' && activeToolSummary && (
          <div
            data-testid="active-build-strip"
            className={`pointer-events-auto w-full max-w-md backdrop-blur-md border rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 shadow-md ui-theme-transition ${pal.subBarSurface}`}
          >
            <div className="min-w-0 flex-1">
              <div className={`text-xs font-bold truncate ${pal.titleText}`}>
                {activeToolSummary.label}
              </div>
              <div className={`text-[11px] font-mono tabular-nums truncate ${pal.mutedText}`}>
                {activeToolSummary.meta}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isFixtureMode && (
                <AtlasButton
                  theme={theme}
                  skin="primary"
                  onClick={onRotateFixture}
                  title="Putar Perabot (R)"
                  aria-label={`Putar perabot, sudut semasa ${tool.rotation} darjah`}
                  data-testid="build-rotate-btn"
                  className="!min-h-[44px] !px-2.5 sm:!px-3 !py-1.5 !gap-1.5"
                >
                  <RotateCw className="w-4 h-4" aria-hidden="true" />
                  <span>Putar</span>
                </AtlasButton>
              )}

              <AtlasButton
                theme={theme}
                skin="secondary"
                onClick={() => onSelectTool({ type: 'select' })}
                title="Batal alat binaan (Esc)"
                aria-label="Batal alat binaan"
                data-testid="build-cancel-btn"
                className="!min-h-[44px] !px-2.5 sm:!px-3 !py-1.5 !gap-1.5"
              >
                <X className="w-4 h-4" aria-hidden="true" />
                <span>Batal</span>
              </AtlasButton>
            </div>
          </div>
        )}
        </div>

        {/* Fixed 3-Button Bottom Dock — fits 320px without horizontal scrolling */}
        <nav
          aria-label="Bar Kawalan Klinik"
          data-testid="bottom-dock"
          className={`pointer-events-auto w-full max-w-md backdrop-blur-md border rounded-2xl p-1.5 grid grid-cols-3 gap-1.5 shadow-md ui-theme-transition ${pal.dockSurface}`}
        >
          <AtlasButton
            theme={theme}
            skin={tool.type === 'select' && activeSheet === 'none' && drawer === 'none' ? 'primary' : 'secondary'}
            active={tool.type === 'select' && activeSheet === 'none' && drawer === 'none'}
            onClick={handleSelectModeClick}
            data-testid="dock-pilih"
            className="!min-h-[44px] !px-2 !py-2 !gap-1.5 w-full"
          >
            <MousePointer2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Pilih</span>
          </AtlasButton>

          <AtlasButton
            theme={theme}
            skin={activeSheet === 'bina' || isBuilding ? 'primary' : 'secondary'}
            active={activeSheet === 'bina' || isBuilding}
            aria-expanded={activeSheet === 'bina'}
            onClick={() => handleToggleSheet('bina')}
            data-testid="dock-bina"
            className={`!min-h-[44px] !px-2 !py-2 !gap-1.5 w-full ${
              highlightBina ? 'ring-2 ring-[#F59E0B] ring-offset-1' : ''
            }`}
          >
            <Hammer className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Bina</span>
          </AtlasButton>

          <AtlasButton
            theme={theme}
            skin={activeSheet === 'urus' || drawer !== 'none' ? 'primary' : 'secondary'}
            active={activeSheet === 'urus' || drawer !== 'none'}
            aria-expanded={activeSheet === 'urus'}
            onClick={() => handleToggleSheet('urus')}
            data-testid="dock-urus"
            className={`!min-h-[44px] !px-2 !py-2 !gap-1.5 w-full relative ${
              highlightUrus ? 'ring-2 ring-[#F59E0B] ring-offset-1' : ''
            }`}
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Urus</span>
            {(activeWaveCount > 0 || biusReady) && (
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full shrink-0 ${
                  activeWaveCount > 0 ? 'bg-[#EF4444]' : 'bg-[#38BDF8]'
                }`}
              />
            )}
          </AtlasButton>
        </nav>
      </div>
    </>
  );
};
