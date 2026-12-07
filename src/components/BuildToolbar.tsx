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
  Wrench,
  TrendingUp,
  Shield,
} from 'lucide-react';
import { DOOR_COST_RM, FIXTURE_DEFS, ROOM_DEFS } from '../sim/data';
import { FixtureKind, RoomKind, Rotation } from '../sim/types';
import { ToolMode } from '../render/isoRenderer';

export type DrawerMode = 'none' | 'staff' | 'ledger' | 'alerts' | 'upgrades' | 'programs' | 'bius';

interface BuildToolbarProps {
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
  const isRoomMode = tool.type === 'build_room';
  const isFixtureMode = tool.type === 'place_fixture';
  const isDoorMode = tool.type === 'place_door';

  return (
    <div className="pointer-events-none fixed bottom-0 inset-x-0 z-30 p-3 flex flex-col items-center gap-2">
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
        <div className="pointer-events-auto bg-[#F7F5EF]/95 backdrop-blur-sm border border-[#CFCAC0] rounded-lg px-3 py-2 flex flex-wrap items-center justify-center gap-2 max-w-4xl shadow-sm">
          <span className="text-[11px] font-semibold text-[#5A6A74] mr-1 whitespace-nowrap">
            Seret segi empat di Sayap Kosong:
          </span>
          {BUILDABLE_ROOMS.map((rk) => {
            const def = ROOM_DEFS[rk];
            const active = tool.kind === rk;
            const minCost = def.minW * def.minH * def.costPerTile;
            return (
              <button
                key={rk}
                onClick={() => onSelectTool({ type: 'build_room', kind: rk })}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#1D4E9E] border-[#143672] text-white'
                    : 'bg-white border-[#D5D0C3] text-[#1A242B] hover:bg-[#ECE8DD]'
                }`}
              >
                {def.shortLabel}{' '}
                <span className={`font-mono text-[11px] ${active ? 'text-[#CFE0FA]' : 'text-[#5E6E78]'}`}>
                  RM {def.costPerTile}/petak (min {minCost})
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Contextual Sub-Bar for Fixtures + Rotation */}
      {isFixtureMode && (
        <div className="pointer-events-auto bg-[#F7F5EF]/95 backdrop-blur-sm border border-[#CFCAC0] rounded-lg px-3 py-2 flex flex-col gap-2 max-w-4xl shadow-sm">
          <div className="flex items-center justify-between gap-4 border-b border-[#E2DDD0] pb-1.5">
            <span className="text-[11px] font-semibold text-[#4A5A64]">
              Pasang {FIXTURE_DEFS[tool.kind].label} · RM {FIXTURE_DEFS[tool.kind].cost} (Baki selepas beli:{' '}
              <span className="font-mono tabular-nums">
                RM {(cash - FIXTURE_DEFS[tool.kind].cost).toLocaleString('en-MY')}
              </span>
              )
            </span>
            <button
              onClick={onRotateFixture}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#1D4E9E] hover:bg-[#163D7D] text-white text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              Putar ({tool.rotation}°) [R]
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PLACEABLE_FIXTURES.flatMap((g) => g.items).map((fk) => {
              const def = FIXTURE_DEFS[fk];
              const active = tool.kind === fk;
              const unaffordable = cash < def.cost;
              return (
                <button
                  key={fk}
                  onClick={() =>
                    onSelectTool({ type: 'place_fixture', kind: fk, rotation: tool.rotation as Rotation })
                  }
                  className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#1F6E61] border-[#155248] text-white font-semibold'
                      : unaffordable
                      ? 'bg-[#F0ECE2] border-[#DBD6C9] text-[#8E9AA2]'
                      : 'bg-white border-[#D5D0C3] text-[#1A242B] hover:bg-[#ECE8DD]'
                  }`}
                >
                  {def.shortLabel}{' '}
                  <span className={`font-mono text-[11px] ${active ? 'text-[#C6EAE3]' : 'text-[#5E6E78]'}`}>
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
        <div className="pointer-events-auto bg-[#F7F5EF]/95 border border-[#CFCAC0] rounded-lg px-3.5 py-1.5 text-xs text-[#2B3A42] shadow-sm">
          Klik pada dinding sempadan antara bilik baharu dan laluan dalaman untuk memasang pintu (RM {DOOR_COST_RM}).
        </div>
      )}

      {/* Main Bottom Dock + Camera Zoom Controls */}
      <div className="w-full max-w-6xl flex items-end justify-between gap-4">
        <div className="w-28 hidden md:block" />

        {/* Primary Tool Dock */}
        <div className="pointer-events-auto bg-[#F7F5EF]/95 backdrop-blur-sm border border-[#CFCAC0] rounded-xl p-1.5 flex items-center gap-1 shadow-sm">
          <button
            onClick={() => onSelectTool({ type: 'select' })}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tool.type === 'select'
                ? 'bg-[#1A242B] text-white'
                : 'text-[#2F3E47] hover:bg-[#E8E4D8]'
            }`}
          >
            <MousePointer2 className="w-4 h-4" />
            Pilih
          </button>

          <div className="h-5 w-px bg-[#D5D0C3] mx-0.5" />

          <button
            onClick={() => onSelectTool({ type: 'build_room', kind: 'consultation' })}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isRoomMode
                ? 'bg-[#1D4E9E] text-white'
                : 'text-[#2F3E47] hover:bg-[#E8E4D8]'
            }`}
          >
            <SquarePlus className="w-4 h-4" />
            Bina Bilik
          </button>

          <button
            onClick={() => onSelectTool({ type: 'place_door' })}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isDoorMode
                ? 'bg-[#1D4E9E] text-white'
                : 'text-[#2F3E47] hover:bg-[#E8E4D8]'
            }`}
          >
            <DoorOpen className="w-4 h-4" />
            Pintu
          </button>

          <button
            onClick={() =>
              onSelectTool({ type: 'place_fixture', kind: 'consultation_desk', rotation: 0 })
            }
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isFixtureMode
                ? 'bg-[#1F6E61] text-white'
                : 'text-[#2F3E47] hover:bg-[#E8E4D8]'
            }`}
          >
            <Armchair className="w-4 h-4" />
            Perabot
          </button>

          <button
            onClick={() => onToggleDrawer(drawer === 'upgrades' ? 'none' : 'upgrades')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              drawer === 'upgrades'
                ? 'bg-[#1F6E61] text-white'
                : 'text-[#2F3E47] hover:bg-[#E8E4D8]'
            }`}
          >
            <Wrench className="w-4 h-4" />
            Naik Taraf
          </button>

          <button
            onClick={() => onToggleDrawer(drawer === 'programs' ? 'none' : 'programs')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              drawer === 'programs'
                ? 'bg-[#1F6E61] text-white'
                : 'text-[#2F3E47] hover:bg-[#E8E4D8]'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            Program &amp; Hasil
          </button>

          <div className="h-5 w-px bg-[#D5D0C3] mx-0.5" />

          <button
            onClick={() => onToggleDrawer(drawer === 'staff' ? 'none' : 'staff')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              drawer === 'staff'
                ? 'bg-[#1D4E9E] text-white'
                : 'text-[#2F3E47] hover:bg-[#E8E4D8]'
            }`}
          >
            <Users className="w-4 h-4" />
            Staf &amp; Gantian
          </button>

          <button
            onClick={() => onToggleDrawer(drawer === 'ledger' ? 'none' : 'ledger')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              drawer === 'ledger'
                ? 'bg-[#1D4E9E] text-white'
                : 'text-[#2F3E47] hover:bg-[#E8E4D8]'
            }`}
          >
            <ReceiptText className="w-4 h-4" />
            Lejar RM
          </button>

          <div className="h-5 w-px bg-[#D5D0C3] mx-0.5" />

          <button
            onClick={() => onToggleDrawer(drawer === 'bius' ? 'none' : 'bius')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              drawer === 'bius'
                ? 'bg-[#143672] text-white'
                : biusUnlocked
                  ? 'bg-[#E6F2EF] text-[#154A41] hover:bg-[#D5EAE4]'
                  : biusReady
                    ? 'bg-[#E5EFFB] text-[#143672] hover:bg-[#D4E4F8]'
                    : 'text-[#2F3E47] hover:bg-[#E8E4D8]'
            }`}
          >
            <Shield className="w-4 h-4" />
            Unit BIUS
          </button>
        </div>

        {/* Camera Zoom Controls */}
        <div className="pointer-events-auto bg-[#F7F5EF]/95 border border-[#CFCAC0] rounded-lg p-1 flex items-center gap-1 shadow-sm shrink-0">
          <button
            onClick={onZoomOut}
            title="Zum Keluar"
            className="p-1.5 text-[#2F3E47] hover:bg-[#E8E4D8] rounded cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="font-mono text-[11px] font-semibold text-[#4A5A64] px-1 tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={onZoomIn}
            title="Zum Masuk"
            className="p-1.5 text-[#2F3E47] hover:bg-[#E8E4D8] rounded cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={onResetCamera}
            title="Pusatkan Peta"
            className="p-1.5 text-[#2F3E47] hover:bg-[#E8E4D8] rounded cursor-pointer"
          >
            <LocateFixed className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
