import React from 'react';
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
} from 'lucide-react';
import { DOOR_COST_RM, FIXTURE_DEFS, ROOM_DEFS } from '../sim/data';
import { FixtureKind, RoomKind, Rotation } from '../sim/types';
import { ToolMode } from '../render/isoRenderer';
import { TutorialUiHighlight } from '../sim/classicTutorial';
import { THEME_PALETTE, VisualTheme } from '../ui/theme';
import { AtlasButton, AtlasIcon } from './SkinnedUi';

export type DrawerMode = 'none' | 'staff' | 'ledger' | 'alerts' | 'upgrades' | 'programs' | 'bius';

interface BuildToolbarProps {
  theme: VisualTheme;
  biusUnlockPulseKey: number;
  tutorialHighlight?: TutorialUiHighlight;
  tool: ToolMode;
  drawer: DrawerMode;
  cash: number;
  zoom: number;
  biusReady?: boolean;
  biusUnlocked?: boolean;
  feedbackToast: { text: string; ok: boolean } | null;
  onSelectTool: (tool: ToolMode) => void;
  onRotateFixture: () => void;
  onToggleDrawer: (drawer: DrawerMode) => void;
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
  cash,
  zoom,
  biusReady,
  biusUnlocked,
  feedbackToast,
  onSelectTool,
  onRotateFixture,
  onToggleDrawer,
  onZoomIn,
  onZoomOut,
  onResetCamera,
}) => {
  const pal = THEME_PALETTE[theme];
  const isBius = pal.isBius;
  const isRoomMode = tool.type === 'build_room';
  const isFixtureMode = tool.type === 'place_fixture';
  const isDoorMode = tool.type === 'place_door';

  return (
    <div
      data-ui-theme={theme}
      className="pointer-events-none fixed bottom-0 inset-x-0 z-30 p-2.5 sm:p-3 flex flex-col items-center gap-2"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      {/* Action Feedback Toast */}
      {feedbackToast && (
        <div
          className={`pointer-events-auto px-3.5 py-1.5 rounded-md text-xs font-semibold border shadow-sm ${
            feedbackToast.ok
              ? 'bg-[#163D36] border-[#266357] text-white'
              : 'bg-[#8E251B] border-[#B43B2E] text-white'
          }`}
        >
          {feedbackToast.text}
        </div>
      )}

      {/* Contextual Sub-Bar for Room Types */}
      {isRoomMode && (
        <div
          className={`pointer-events-auto backdrop-blur-sm border rounded-xl px-3 py-2 flex flex-wrap items-center justify-center gap-2 max-w-4xl shadow-sm ui-theme-transition ${pal.subBarSurface}`}
        >
          <span className={`text-[11px] font-semibold mr-1 whitespace-nowrap ${pal.mutedText}`}>
            Seret segi empat di Sayap Kosong:
          </span>
          {BUILDABLE_ROOMS.map((rk) => {
            const def = ROOM_DEFS[rk];
            const active = tool.kind === rk;
            const minCost = def.minW * def.minH * def.costPerTile;
            return (
              <AtlasButton
                key={rk}
                theme={theme}
                skin={active ? 'primary' : 'secondary'}
                active={active}
                onClick={() => onSelectTool({ type: 'build_room', kind: rk })}
                className="!min-h-[34px] !px-2.5 !py-1"
              >
                <span>{def.shortLabel}</span>
                <span className="font-mono text-[11px] opacity-85">
                  RM {def.costPerTile}/petak (min {minCost})
                </span>
              </AtlasButton>
            );
          })}
        </div>
      )}

      {/* Contextual Sub-Bar for Fixtures + Rotation */}
      {isFixtureMode && (
        <div
          className={`pointer-events-auto backdrop-blur-sm border rounded-xl px-3 py-2 flex flex-col gap-2 max-w-4xl shadow-sm ui-theme-transition ${pal.subBarSurface}`}
        >
          <div className={`flex items-center justify-between gap-4 border-b pb-1.5 ${pal.borderSubtle}`}>
            <span className={`text-[11px] font-semibold ${pal.bodyText}`}>
              Pasang {FIXTURE_DEFS[tool.kind].label} · RM {FIXTURE_DEFS[tool.kind].cost} (Baki selepas beli:{' '}
              <span className="font-mono tabular-nums">
                RM {(cash - FIXTURE_DEFS[tool.kind].cost).toLocaleString('en-MY')}
              </span>
              )
            </span>
            <AtlasButton
              theme={theme}
              skin="primary"
              onClick={onRotateFixture}
              className="!min-h-[32px] !py-1 !px-2.5"
            >
              <RotateCw className="w-3.5 h-3.5" />
              Putar ({tool.rotation}°) [R]
            </AtlasButton>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PLACEABLE_FIXTURES.flatMap((g) => g.items).map((fk) => {
              const def = FIXTURE_DEFS[fk];
              const active = tool.kind === fk;
              const unaffordable = cash < def.cost;
              return (
                <button
                  key={fk}
                  type="button"
                  onClick={() =>
                    onSelectTool({ type: 'place_fixture', kind: fk, rotation: tool.rotation as Rotation })
                  }
                  className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? isBius
                        ? 'bg-[#0E649B] border-[#38BDF8] text-white font-semibold'
                        : 'bg-[#1F6E61] border-[#155248] text-white font-semibold'
                      : unaffordable
                        ? isBius
                          ? 'bg-[#0C1929] border-[#1C3854] text-[#5B7792]'
                          : 'bg-[#F0ECE2] border-[#DBD6C9] text-[#8E9AA2]'
                        : pal.tabInactive
                  }`}
                >
                  {def.shortLabel}{' '}
                  <span className={`font-mono text-[11px] ${active ? 'opacity-90' : pal.mutedText}`}>
                    RM {def.cost}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Contextual Hint for Door Mode */}
      {isDoorMode && (
        <div
          className={`pointer-events-auto border rounded-lg px-3.5 py-1.5 text-xs shadow-sm ui-theme-transition ${pal.subBarSurface}`}
        >
          Klik pada dinding sempadan antara bilik baharu dan laluan dalaman untuk memasang pintu (RM {DOOR_COST_RM}).
        </div>
      )}

      {/* Main Bottom Dock + Camera Zoom Controls */}
      <div className="w-full max-w-6xl flex items-end justify-between gap-2 sm:gap-4">
        <div className="w-24 hidden xl:block" />

        {/* Primary Tool Dock */}
        <div
          className={`pointer-events-auto backdrop-blur-sm border rounded-xl p-1.5 flex items-center gap-1 shadow-sm overflow-x-auto max-w-full ui-theme-transition ${pal.dockSurface}`}
        >
          <AtlasButton
            theme={theme}
            skin={tool.type === 'select' ? 'primary' : 'secondary'}
            active={tool.type === 'select'}
            onClick={() => onSelectTool({ type: 'select' })}
          >
            <MousePointer2 className="w-3.5 h-3.5" />
            <span>Pilih</span>
          </AtlasButton>

          <div className={`h-5 w-px mx-0.5 shrink-0 ${pal.dividerBg}`} />

          <AtlasButton
            theme={theme}
            skin={isRoomMode ? 'primary' : 'secondary'}
            active={isRoomMode}
            onClick={() => onSelectTool({ type: 'build_room', kind: 'consultation' })}
            className={tutorialHighlight === 'build_room' ? 'ring-2 ring-[#F59E0B] ring-offset-2' : ''}
          >
            <SquarePlus className="w-3.5 h-3.5" />
            <span>Bina Bilik</span>
          </AtlasButton>

          <AtlasButton
            theme={theme}
            skin={isDoorMode ? 'primary' : 'secondary'}
            active={isDoorMode}
            onClick={() => onSelectTool({ type: 'place_door' })}
            className={tutorialHighlight === 'place_door' ? 'ring-2 ring-[#F59E0B] ring-offset-2' : ''}
          >
            <DoorOpen className="w-3.5 h-3.5" />
            <span>Pintu</span>
          </AtlasButton>

          <AtlasButton
            theme={theme}
            skin={isFixtureMode ? 'primary' : 'secondary'}
            active={isFixtureMode}
            onClick={() =>
              onSelectTool({ type: 'place_fixture', kind: 'consultation_desk', rotation: 0 })
            }
            className={tutorialHighlight === 'place_fixture' ? 'ring-2 ring-[#F59E0B] ring-offset-2' : ''}
          >
            <Armchair className="w-3.5 h-3.5" />
            <span>Perabot</span>
          </AtlasButton>

          <AtlasButton
            theme={theme}
            skin={drawer === 'upgrades' ? 'primary' : 'secondary'}
            active={drawer === 'upgrades'}
            icon="wrench"
            iconSize={15}
            onClick={() => onToggleDrawer(drawer === 'upgrades' ? 'none' : 'upgrades')}
          >
            <span>Naik Taraf</span>
          </AtlasButton>

          <AtlasButton
            theme={theme}
            skin={drawer === 'programs' ? 'primary' : 'secondary'}
            active={drawer === 'programs'}
            onClick={() => onToggleDrawer(drawer === 'programs' ? 'none' : 'programs')}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Program &amp; Hasil</span>
          </AtlasButton>

          <div className={`h-5 w-px mx-0.5 shrink-0 ${pal.dividerBg}`} />

          <AtlasButton
            theme={theme}
            skin={drawer === 'staff' ? 'primary' : 'secondary'}
            active={drawer === 'staff'}
            onClick={() => onToggleDrawer(drawer === 'staff' ? 'none' : 'staff')}
            className={tutorialHighlight === 'staff' ? 'ring-2 ring-[#F59E0B] ring-offset-2' : ''}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Staf &amp; Gantian</span>
          </AtlasButton>

          <AtlasButton
            theme={theme}
            skin={drawer === 'ledger' ? 'primary' : 'secondary'}
            active={drawer === 'ledger'}
            onClick={() => onToggleDrawer(drawer === 'ledger' ? 'none' : 'ledger')}
          >
            <ReceiptText className="w-3.5 h-3.5" />
            <span>Lejar RM</span>
          </AtlasButton>

          <div className={`h-5 w-px mx-0.5 shrink-0 ${pal.dividerBg}`} />

          {/* Unit BIUS Control — receives restrained one-shot pulse on facility unlock */}
          <AtlasButton
            key={`bius-btn-${biusUnlockPulseKey}`}
            theme={theme}
            skin={drawer === 'bius' || biusUnlocked || biusReady ? 'primary' : 'secondary'}
            active={drawer === 'bius'}
            onClick={() => onToggleDrawer(drawer === 'bius' ? 'none' : 'bius')}
            className={biusUnlockPulseKey > 0 && isBius ? 'bius-unlock-pulse' : ''}
            data-testid="unit-bius-button"
          >
            <AtlasIcon theme={theme} name="emblem" size={16} />
            <span>Unit BIUS</span>
          </AtlasButton>
        </div>

        {/* Camera Zoom Controls */}
        <div
          className={`pointer-events-auto border rounded-lg p-1 flex items-center gap-1 shadow-sm shrink-0 ui-theme-transition ${pal.dockSurface}`}
        >
          <button
            type="button"
            onClick={onZoomOut}
            title="Zum Keluar"
            aria-label="Zum Keluar"
            className={`p-1.5 rounded cursor-pointer transition-colors ${
              isBius ? 'text-[#C8E0F4] hover:bg-[#173352]' : 'text-[#2F3E47] hover:bg-[#E8E4D8]'
            }`}
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className={`font-mono text-[11px] font-semibold px-1 tabular-nums ${pal.mutedText}`}>
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={onZoomIn}
            title="Zum Masuk"
            aria-label="Zum Masuk"
            className={`p-1.5 rounded cursor-pointer transition-colors ${
              isBius ? 'text-[#C8E0F4] hover:bg-[#173352]' : 'text-[#2F3E47] hover:bg-[#E8E4D8]'
            }`}
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onResetCamera}
            title="Pusatkan Peta"
            aria-label="Pusatkan Peta"
            className={`p-1.5 rounded cursor-pointer transition-colors ${
              isBius ? 'text-[#C8E0F4] hover:bg-[#173352]' : 'text-[#2F3E47] hover:bg-[#E8E4D8]'
            }`}
          >
            <LocateFixed className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
