import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Shield,
  Footprints,
  Crosshair,
  Undo2,
  Play,
  Anchor,
  Compass,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  Clock,
  FastForward,
  RotateCcw,
  Home,
} from 'lucide-react';
import { ROLE_SHORT_LABELS } from '../sim/data';
import { SimCommand } from '../sim/types';
import {
  createMonsterAnimPlayback,
  syncMonsterAnimPlayback,
} from '../bius/monsterSpriteCache';
import {
  renderTacticalBoard,
  screenToTacticalTile,
} from '../bius/pixelArtRenderer';
import {
  computeTurnForecast,
  getReachableMoveTiles,
  getTacticalTile,
  getValidActionTargets,
  isNcdOperation,
  ROLE_TACTICAL_ACTIONS,
  tileKey,
} from '../bius/tacticsEngine';
import { TacticalOperationState } from '../bius/types';
import { MusicVolumeControl } from './MusicVolumeControl';

interface BiusTacticalViewProps {
  operation: TacticalOperationState;
  onCommand: (cmd: SimCommand) => { ok: boolean; message: string };
  onReplayTutorial?: () => void;
  onReturnTitle?: () => void;
  muted: boolean;
  musicVolume: number;
  onToggleMute: () => void;
  onChangeMusicVolume: (volume: number) => void;
}

export const BiusTacticalView: React.FC<BiusTacticalViewProps> = ({
  operation,
  onCommand,
  onReplayTutorial,
  onReturnTitle,
  muted,
  musicVolume,
  onToggleMute,
  onChangeMusicVolume,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const monsterPlaybackRef = useRef(createMonsterAnimPlayback());
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(
    operation.units[0]?.id ?? null
  );
  const [actionMode, setActionMode] = useState<'move' | 'action'>('move');
  const [hoveredTile, setHoveredTile] = useState<{ x: number; y: number } | null>(null);
  const [hoveredIntentId, setHoveredIntentId] = useState<string | null>(null);
  const [skipAnim, setSkipAnim] = useState<boolean>(false);
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null);

  // Brief BIUS suit-up transition cue (respects prefers-reduced-motion)
  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);
  const [showSuitUp, setShowSuitUp] = useState<boolean>(
    () => operation.round === 1 && operation.turnLog.length <= 1 && !reducedMotion
  );

  // Reset animation playback cleanly when switching operations
  useEffect(() => {
    monsterPlaybackRef.current = createMonsterAnimPlayback();
  }, [operation.instanceId]);

  useEffect(() => {
    if (!showSuitUp) return;
    const t = window.setTimeout(() => setShowSuitUp(false), 900);
    return () => window.clearTimeout(t);
  }, [showSuitUp]);

  // Keep a valid living unit selected
  useEffect(() => {
    const cur = operation.units.find((u) => u.id === selectedUnitId && u.hp > 0);
    if (!cur) {
      const firstAlive = operation.units.find((u) => u.hp > 0);
      setSelectedUnitId(firstAlive?.id ?? null);
    }
  }, [operation, selectedUnitId]);

  const selectedUnit = operation.units.find((u) => u.id === selectedUnitId) ?? null;
  const isNcd = isNcdOperation(operation);

  // Live deterministic forecast using the EXACT same resolution code as Tamat Giliran
  const forecast = useMemo(() => computeTurnForecast(operation), [operation]);

  const reachableMoveTiles = useMemo(
    () => (selectedUnitId ? getReachableMoveTiles(operation, selectedUnitId) : []),
    [operation, selectedUnitId]
  );

  const validActionTargets = useMemo(
    () => (selectedUnitId ? getValidActionTargets(operation, selectedUnitId) : []),
    [operation, selectedUnitId]
  );

  const threatHighlighted = useMemo(() => {
    if (hoveredIntentId) return true;
    if (!hoveredTile) return false;
    return Boolean(forecast.threatMap[tileKey(hoveredTile.x, hoveredTile.y)]);
  }, [hoveredIntentId, hoveredTile, forecast]);

  // Auto-switch between move/action mode smoothly when a unit finishes one half of its turn
  useEffect(() => {
    if (!selectedUnit) return;
    if (actionMode === 'move' && selectedUnit.movedThisRound && !selectedUnit.actedThisRound) {
      setActionMode('action');
    } else if (actionMode === 'action' && selectedUnit.actedThisRound && !selectedUnit.movedThisRound) {
      setActionMode('move');
    }
  }, [selectedUnit, actionMode]);

  // Canvas 60fps animation loop for crisp elevated pixel-art tactical board
  useEffect(() => {
    let rafId = 0;
    const draw = (now: number) => {
      const nowSec = now / 1000;
      syncMonsterAnimPlayback(monsterPlaybackRef.current, operation, nowSec);
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        const targetW = Math.max(1, Math.floor(rect.width * dpr));
        const targetH = Math.max(1, Math.floor(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          renderTacticalBoard(ctx, rect.width, rect.height, operation, {
            selectedUnitId,
            actionMode,
            hoveredTile,
            reachableMoveTiles,
            validActionTargets,
            forecast,
            animTime: nowSec,
            reducedMotion,
            skipAnim,
            monsterPlayback: monsterPlaybackRef.current,
            threatHighlighted,
          });
        }
      }
      rafId = window.requestAnimationFrame(draw);
    };
    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    operation,
    selectedUnitId,
    actionMode,
    hoveredTile,
    reachableMoveTiles,
    validActionTargets,
    forecast,
    reducedMotion,
    skipAnim,
    threatHighlighted,
  ]);

  const showNotice = (text: string, ok: boolean) => {
    setToast({ text, ok });
    window.setTimeout(() => setToast(null), 2600);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const hit = screenToTacticalTile(
      e.clientX - rect.left,
      e.clientY - rect.top,
      rect.width,
      rect.height,
      operation.width,
      operation.height
    );
    setHoveredTile(hit);
  };

  const handleCanvasClick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (operation.status !== 'active') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const hit = screenToTacticalTile(
      e.clientX - rect.left,
      e.clientY - rect.top,
      rect.width,
      rect.height,
      operation.width,
      operation.height
    );
    if (!hit) return;

    // 1. If in Action mode and target is a valid action target -> execute action!
    if (
      selectedUnit &&
      actionMode === 'action' &&
      !selectedUnit.actedThisRound &&
      validActionTargets.some((t) => t.x === hit.x && t.y === hit.y)
    ) {
      const res = onCommand({
        type: 'BIUS_TACTICAL_ACTION',
        unitId: selectedUnit.id,
        targetX: hit.x,
        targetY: hit.y,
      });
      showNotice(res.message, res.ok);
      return;
    }

    // 2. If in Move mode and target is a valid reachable tile -> move unit!
    if (
      selectedUnit &&
      actionMode === 'move' &&
      !selectedUnit.movedThisRound &&
      reachableMoveTiles.some((t) => t.x === hit.x && t.y === hit.y)
    ) {
      const res = onCommand({
        type: 'BIUS_TACTICAL_MOVE',
        unitId: selectedUnit.id,
        x: hit.x,
        y: hit.y,
      });
      showNotice(res.message, res.ok);
      return;
    }

    // 3. Otherwise, clicking a squad unit selects it!
    const clickedUnit = operation.units.find(
      (u) => u.hp > 0 && u.x === hit.x && u.y === hit.y
    );
    if (clickedUnit) {
      setSelectedUnitId(clickedUnit.id);
      if (clickedUnit.movedThisRound && !clickedUnit.actedThisRound) {
        setActionMode('action');
      } else {
        setActionMode('move');
      }
      return;
    }
  };

  const hoveredTileObj = hoveredTile
    ? getTacticalTile(operation, hoveredTile.x, hoveredTile.y)
    : null;
  const activeHazards = operation.tiles.filter(
    (t) => t.swarm || t.flooded || t.smog || t.echoChain || (t.acidTurns ?? 0) > 0
  ).length;
  const buildingTiles = operation.tiles.filter((t) => t.buildingMaxHp && t.buildingMaxHp > 0);
  const intactBuildings = buildingTiles.filter((t) => (t.buildingHp ?? 0) > 0).length;

  const isTutorial = operation.operationId === 'op_tutorial_bius';
  const clinicProtectedNow = useMemo(() => {
    const hasClinicShield = operation.tiles.some(
      (t) => t.terrain === 'clinic_roof' && t.shielded
    );
    const hasFrontBarrier = operation.tiles.some((t) => t.barrierHp > 0);
    const shockwaveDeflected = operation.kaiju.facing !== 'S';
    return hasClinicShield || hasFrontBarrier || shockwaveDeflected;
  }, [operation]);
  const debrisTile = getTacticalTile(operation, 7, 6);
  const routeCleared = Boolean(debrisTile && !debrisTile.debris);
  const civEvacuated = operation.evacuatedCount >= operation.evacuationTarget;

  return (
    <div
      data-ui-theme="bius"
      className="fixed inset-0 z-40 bg-[#0F1B29] text-[#F1F5F9] flex flex-col overflow-hidden"
    >
      {/* Brief BIUS Suit-Up Deployment Transition Cue */}
      {showSuitUp && (
        <div
          onClick={() => setShowSuitUp(false)}
          className="fixed inset-0 z-50 bg-[#0B1726]/95 flex flex-col items-center justify-center p-6 text-center cursor-pointer"
        >
          <div className="w-14 h-14 rounded-lg bg-[#1D4E9E] border-2 border-[#60A5FA] flex items-center justify-center mb-4">
            <Shield className="w-8 h-8 text-[#E0F2FE]" />
          </div>
          <div className="font-mono text-xs tracking-[0.2em] text-[#7DD3FC] uppercase">
            Unit Tindak Balas BIUS · Bandar Kangar
            {operation.escalated ? ' · TAHAP MENINGKAT' : ''}
          </div>
          <h2 className="font-display text-3xl font-extrabold text-white mt-2">
            {operation.title}
          </h2>
          <p className="text-sm text-[#CBD5E1] mt-1.5 max-w-md">
            Skuad klinik memakai kelengkapan taktikal BIUS — {operation.units.map((u) => u.name).join(', ')}.
          </p>
        </div>
      )}

      {/* Top Tactical Header */}
      <header className="h-14 px-4 bg-[#122234] border-b border-[#253B54] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#38BDF8] shrink-0" />
            <span className="font-display font-extrabold text-sm tracking-tight text-white whitespace-nowrap">
              UNIT BIUS · {operation.title.toUpperCase()}
            </span>
          </div>
          {operation.escalated && (
            <span className="font-mono text-[10px] font-bold text-[#FCA5A5] uppercase whitespace-nowrap">
              · Peningkatan Lewat
            </span>
          )}
          {operation.isFridayFinale && (
            <span className="font-mono text-[10px] font-bold text-[#FDE047] uppercase whitespace-nowrap">
              · Kemuncak Jumaat
            </span>
          )}
          <span className="text-[#475569] hidden lg:inline">·</span>
          <span className="text-xs text-[#94A3B8] truncate hidden lg:inline">
            {operation.districtArea}
          </span>
        </div>

        {/* Unboxed Tabular Objectives Readout + Skip Animation Toggle */}
        <div className="flex items-center gap-4 text-xs shrink-0">
          <div className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="text-[#94A3B8]">Pusingan</span>
            <span className="font-mono text-sm font-bold tabular-nums text-[#FDE047]">
              {operation.round}/{operation.maxRounds}
            </span>
          </div>

          <span className="text-[#334155]">·</span>

          {isTutorial ? (
            <>
              <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                <span className="text-[#94A3B8]">Klinik Utuh</span>
                <span className="font-mono text-sm font-bold tabular-nums text-[#7DD3FC]">
                  {intactBuildings}/{buildingTiles.length}
                </span>
              </div>
              <span className="text-[#334155]">·</span>
              <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                <span className="text-[#94A3B8]">Penduduk</span>
                <span className="font-mono text-sm font-bold tabular-nums text-[#34D399]">
                  {operation.evacuatedCount}/{operation.evacuationTarget}
                </span>
              </div>
              <span className="text-[#334155] hidden sm:inline">·</span>
              <div className="hidden sm:flex items-baseline gap-1.5 whitespace-nowrap">
                <span className="text-[#94A3B8]">Penstabilan</span>
                <span className="font-mono text-sm font-bold tabular-nums text-[#FDE047]">
                  {operation.stabilisationProgress}/{operation.stabilisationTarget}
                </span>
              </div>
            </>
          ) : isNcd ? (
            <>
              <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                <span className="text-[#94A3B8]">Penstabilan</span>
                <span className="font-mono text-sm font-bold tabular-nums text-[#34D399]">
                  {operation.stabilisationProgress}/{operation.stabilisationTarget}
                </span>
              </div>
              <span className="text-[#334155]">·</span>
              <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                <span className="text-[#94A3B8]">Bangunan Utuh</span>
                <span className="font-mono text-sm font-bold tabular-nums text-[#7DD3FC]">
                  {intactBuildings}/{buildingTiles.length}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                <span className="text-[#94A3B8]">Dipindahkan</span>
                <span className="font-mono text-sm font-bold tabular-nums text-[#34D399]">
                  {operation.evacuatedCount}/{operation.evacuationTarget}
                </span>
              </div>
              <span className="text-[#334155]">·</span>
              <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                <span className="text-[#94A3B8]">Bahaya Aktif</span>
                <span
                  className={`font-mono text-sm font-bold tabular-nums ${
                    activeHazards <= operation.swarmTargetMax ? 'text-[#34D399]' : 'text-[#F87171]'
                  }`}
                >
                  {activeHazards} (&le;{operation.swarmTargetMax})
                </span>
              </div>
            </>
          )}

          <MusicVolumeControl
            theme="bius"
            muted={muted}
            musicVolume={musicVolume}
            onToggleMute={onToggleMute}
            onChangeMusicVolume={onChangeMusicVolume}
            compact
            className="hidden md:inline-flex"
          />

          <button
            type="button"
            onClick={() => setSkipAnim((v) => !v)}
            title="Langkau animasi serangan & impak raksasa"
            className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              skipAnim
                ? 'bg-[#1D4E9E] border-[#60A5FA] text-white'
                : 'bg-[#16283D] border-[#2C4766] text-[#CBD5E1] hover:bg-[#1E3552]'
            }`}
          >
            <FastForward className="w-3 h-3" />
            <span>{skipAnim ? 'Animasi Dilangkau' : 'Langkau Animasi'}</span>
          </button>

          {isTutorial && onReturnTitle ? (
            <button
              type="button"
              onClick={onReturnTitle}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded border bg-[#16283D] border-[#2C4766] text-[#E2E8F0] hover:bg-[#1E3552] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Home className="w-3 h-3" />
              <span>Menu Utama</span>
            </button>
          ) : (
            <div className="hidden 2xl:flex items-center gap-1.5 text-[11px] text-[#94A3B8] whitespace-nowrap">
              <Clock className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>Ketidakhadiran {operation.campaignTimeMinutes} min</span>
            </div>
          )}
        </div>
      </header>

      {/* Guided 3-Round BIUS! Tutorial Taktikal Coach Bar */}
      {isTutorial && operation.status === 'active' && (
        <div className="bg-[#112B45] border-b border-[#2A6294] px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="font-bold text-[#7DD3FC] flex items-center gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#0C2035] border border-[#38BDF8]/50 text-[#BAE6FD]">
                Panduan Pusingan {operation.round}/3
              </span>
              <span>
                {operation.round === 1
                  ? 'Lindungi Klinik daripada Gelombang Tekanan'
                  : operation.round === 2
                    ? 'Buka Laluan Runtuhan & Iringi Pak Cik Hamid'
                    : 'Gabungkan Pergerakan, Perlindungan & Penstabilan'}
              </span>
            </div>
            <p className="text-[11px] text-[#E2E8F0] leading-snug">
              {operation.round === 1
                ? 'Semak petak Klinik Kesihatan yang terancam pada Ramalan Giliran di kanan. Pilih Dr. Nadia untuk pasang Perisai BIUS pada bumbung klinik (3,6)/(4,6) atau Encik Razak untuk bina Penghalang di hadapan klinik, perhatikan ramalan berubah, kemudian tekan Tamat Giliran.'
                : operation.round === 2
                  ? 'Laluan hijau putus-putus ke Zon Selamat (8,6) tersekat oleh runtuhan di (7,6). Gerakkan Encik Razak ke (7,5) untuk bersihkan runtuhan (7,6), kemudian gunakan Jururawat Aina (Iring & Rawat) pada Pak Cik Hamid (6,6) untuk memindahkannya ke Zon Selamat.'
                  : 'Pusingan akhir: kawal sendiri skuad anda — pastikan klinik kekal terlindung, penduduk selamat di Zon Selamat, dan aktifkan Pad Penstabilan atau Perisai BIUS pada Hipertensi untuk menamatkan latihan.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono shrink-0">
            {operation.round === 1 && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-1 rounded border ${
                  clinicProtectedNow
                    ? 'bg-[#0F3D34] border-[#34D399] text-[#A7F3D0]'
                    : 'bg-[#172D45] border-[#3B5978] text-[#CBD5E1]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {clinicProtectedNow ? 'Klinik Dilindungi — Sedia Tamat Giliran' : 'Pasang Perisai / Penghalang'}
              </span>
            )}
            {operation.round === 2 && (
              <>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded border ${
                    routeCleared
                      ? 'bg-[#0F3D34] border-[#34D399] text-[#A7F3D0]'
                      : 'bg-[#172D45] border-[#3B5978] text-[#CBD5E1]'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {routeCleared ? 'Runtuhan (7,6) Dibersihkan' : 'Bersihkan (7,6)'}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded border ${
                    civEvacuated
                      ? 'bg-[#0F3D34] border-[#34D399] text-[#A7F3D0]'
                      : 'bg-[#172D45] border-[#3B5978] text-[#CBD5E1]'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {civEvacuated ? 'Pak Cik Hamid Selamat' : 'Iringi ke Zon Selamat (8,6)'}
                </span>
              </>
            )}
            {operation.round >= 3 && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded border bg-[#172D45] border-[#38BDF8]/50 text-[#BAE6FD]">
                Penstabilan {operation.stabilisationProgress}/{operation.stabilisationTarget} · Penduduk{' '}
                {operation.evacuatedCount}/{operation.evacuationTarget}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Main Split: Elevated Pixel-Art Board + Right Live Forecast Panel */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left/Center Canvas Board + Bottom Squad Dock */}
        <div className="flex-1 flex flex-col min-w-0 relative">
          <div className="flex-1 relative min-h-0">
            <canvas
              ref={canvasRef}
              onPointerMove={handleCanvasPointerMove}
              onPointerDown={handleCanvasClick}
              className="block w-full h-full cursor-pointer"
            />

            {/* Compact Top-Left Tile & Non-Color Symbol Legend */}
            <div className="pointer-events-none absolute top-3 left-3 bg-[#0F1B29]/88 border border-[#273E57] rounded-lg px-3 py-2 text-[11px] text-[#CBD5E1] space-y-1 max-w-sm">
              <div className="font-semibold text-[#F8FAFC] flex items-center justify-between gap-2">
                <span>
                  {operation.kaiju.name} ({operation.kaiju.category})
                </span>
                {operation.escalated && (
                  <span className="font-mono text-[10px] text-[#FCA5A5]">MENINGKAT</span>
                )}
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[10px] text-[#94A3B8]">
                <span>⇄ Ikut Kaiju</span>
                <span>⚓ Petak Tetap</span>
                <span>SHD Perisai</span>
                <span>▥ Penghalang</span>
              </div>
              {hoveredTileObj && (
                <div className="pt-1 border-t border-[#253B54] text-[#E2E8F0]">
                  Petak ({hoveredTileObj.x},{hoveredTileObj.y}):{' '}
                  <span className="font-semibold text-[#7DD3FC]">
                    {hoveredTileObj.buildingLabel ??
                      (hoveredTileObj.terrain === 'longkang'
                        ? 'Longkang Konkrit'
                        : hoveredTileObj.terrain === 'bridge'
                          ? 'Jambatan Longkang'
                          : hoveredTileObj.terrain === 'walkway'
                            ? 'Kaki Lima Berbumbung'
                            : hoveredTileObj.terrain === 'stabiliser_pad'
                              ? 'Pad Penstabilan BIUS'
                              : hoveredTileObj.terrain === 'pickup_zone'
                                ? 'Zon Pengambilan Selamat'
                                : hoveredTileObj.terrain === 'shophouse'
                                  ? 'Deretan Kedai Bandar Kangar'
                                  : 'Jalan Bandar Kangar')}
                  </span>
                  {hoveredTileObj.swarm && ' · Penanda Kawanan'}
                  {hoveredTileObj.flooded && ' · Air Banjir'}
                  {hoveredTileObj.smog && ' · Kabus Asma'}
                  {hoveredTileObj.cracked && ' · Turapan Retak'}
                  {hoveredTileObj.broken && ' · Turapan Pecah'}
                  {(hoveredTileObj.acidTurns ?? 0) > 0 && ` · Asid Refluks (${hoveredTileObj.acidTurns}p)`}
                  {hoveredTileObj.echoChain && ' · Rantaian Gema TB'}
                  {hoveredTileObj.crystalCache && ' · Kristal Glukosa'}
                  {hoveredTileObj.crystalWall && ' · Dinding Kristal Gout'}
                  {hoveredTileObj.tetherAnchor && ' · Tambatan Renal'}
                  {hoveredTileObj.serpentSegment && ' · Segmen Plak'}
                  {hoveredTileObj.lowGround && ' · Tanah Rendah'}
                  {hoveredTileObj.debris && ' · Runtuhan'}
                  {hoveredTileObj.shielded && ' · Dilindungi Perisai'}
                  {hoveredTileObj.barrierHp > 0 && ` · Penghalang (${hoveredTileObj.barrierHp} HP)`}
                </div>
              )}
            </div>

            {/* Action Feedback Toast */}
            {toast && (
              <div
                className={`pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 px-4 py-2 rounded-md text-xs font-semibold border shadow-md ${
                  toast.ok
                    ? 'bg-[#113D36] border-[#267A6B] text-white'
                    : 'bg-[#7F1D1D] border-[#DC2626] text-white'
                }`}
              >
                {toast.text}
              </div>
            )}
          </div>

          {/* Bottom Squad Action Control Dock */}
          <div className="bg-[#122234] border-t border-[#253B54] p-3 shrink-0">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {operation.units.map((u) => {
                const isSelected = u.id === selectedUnitId;
                const roleMeta = ROLE_TACTICAL_ACTIONS[u.role];
                const isDown = u.hp <= 0;
                return (
                  <div
                    key={u.id}
                    onClick={() => {
                      if (!isDown) setSelectedUnitId(u.id);
                    }}
                    className={`p-2.5 rounded-lg border transition-colors cursor-pointer space-y-2 ${
                      isDown
                        ? 'bg-[#17212D] border-[#2B3746] opacity-55 cursor-not-allowed'
                        : isSelected
                          ? 'bg-[#1A3352] border-[#38BDF8]'
                          : 'bg-[#16283D] border-[#29405B] hover:border-[#4B6B91]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {u.name}
                        </div>
                        <div className="text-[11px] text-[#94A3B8]">
                          {ROLE_SHORT_LABELS[u.role]} · Lesu {u.fatigueStart}%
                          {u.defensiveCharge ? ' · Caj Pertahanan' : ''}
                        </div>
                      </div>
                      <div className="font-mono text-[11px] font-bold tabular-nums text-[#34D399] shrink-0">
                        HP {u.hp}/{u.maxHp}
                      </div>
                    </div>

                    <div className="text-[11px] text-[#CBD5E1] leading-snug">
                      <span className="font-semibold text-[#7DD3FC]">{roleMeta.nameBm}:</span>{' '}
                      {roleMeta.shortDescBm}
                    </div>

                    {!isDown && (
                      <div className="flex items-center gap-1.5 pt-0.5">
                        <button
                          disabled={u.movedThisRound || operation.status !== 'active'}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedUnitId(u.id);
                            setActionMode('move');
                          }}
                          className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                            u.movedThisRound
                              ? 'bg-[#1E2E42] text-[#64748B] cursor-not-allowed'
                              : isSelected && actionMode === 'move'
                                ? 'bg-[#0284C7] text-white'
                                : 'bg-[#213B5C] hover:bg-[#2A4C75] text-[#E0F2FE]'
                          }`}
                        >
                          <Footprints className="w-3.5 h-3.5" />
                          {u.movedThisRound ? 'Sudah Gerak' : `Gerak (${u.moveRange})`}
                        </button>

                        <button
                          disabled={u.actedThisRound || operation.status !== 'active'}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedUnitId(u.id);
                            setActionMode('action');
                          }}
                          className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                            u.actedThisRound
                              ? 'bg-[#1E2E42] text-[#64748B] cursor-not-allowed'
                              : isSelected && actionMode === 'action'
                                ? 'bg-[#CA8A04] text-[#0F172A]'
                                : 'bg-[#213B5C] hover:bg-[#2A4C75] text-[#FEF08A]'
                          }`}
                        >
                          <Crosshair className="w-3.5 h-3.5" />
                          {u.actedThisRound ? 'Selesai' : roleMeta.nameBm}
                        </button>

                        {u.movedThisRound && !u.actedThisRound && u.moveStartPos && (
                          <button
                            title="Batal Pergerakan"
                            onClick={(e) => {
                              e.stopPropagation();
                              const res = onCommand({ type: 'BIUS_TACTICAL_UNDO_MOVE', unitId: u.id });
                              showNotice(res.message, res.ok);
                            }}
                            className="p-1.5 bg-[#263C56] hover:bg-[#335175] text-[#E2E8F0] rounded cursor-pointer"
                          >
                            <Undo2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Forecast, Declared Attacks & End-Round Sidebar */}
        <aside className="w-80 lg:w-88 bg-[#122234] border-l border-[#253B54] flex flex-col shrink-0">
          <div className="px-4 py-3 border-b border-[#253B54]">
            <h2 className="font-display font-bold text-sm text-white">
              Ramalan Giliran Musuh
            </h2>
            <p className="text-[11px] text-[#94A3B8] mt-0.5">
              Tertib serangan yang diisytiharkan — dikira secara langsung mengikut kedudukan semasa.
            </p>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
            {/* Projected Outcome Summary */}
            <div className="grid grid-cols-2 gap-2 p-2.5 bg-[#0F1B29] border border-[#253B54] rounded-lg">
              <div>
                <div className="text-[10px] text-[#94A3B8]">Bangunan Selepas Giliran</div>
                <div className="font-mono text-sm font-bold tabular-nums text-[#7DD3FC]">
                  {forecast.projectedBuildingsIntact}/{forecast.projectedTotalBuildings} utuh
                </div>
              </div>
              {!isNcd ? (
                <div>
                  <div className="text-[10px] text-[#94A3B8]">Bahaya Selepas Giliran</div>
                  <div className="font-mono text-sm font-bold tabular-nums text-[#FDE047]">
                    {forecast.projectedSwarmCount} petak
                  </div>
                </div>
              ) : (
                <div>
                  <div className="text-[10px] text-[#94A3B8]">Arah Semasa Kaiju</div>
                  <div className="font-mono text-sm font-bold tabular-nums text-[#FB923C]">
                    Menghala {operation.kaiju.facing}
                  </div>
                </div>
              )}
            </div>

            {/* Ordered Enemy Intents */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-[#94A3B8]">
                Tertib Serangan Diisytiharkan
              </div>
              {forecast.steps.map((step) => {
                const isTileAnchored = step.anchorType === 'tile_anchored';
                const realHits =
                  step.buildingHits.filter((b) => !b.blocked).length +
                  step.unitHits.filter((u) => !u.blocked).length +
                  step.civilianHits.filter((c) => !c.blocked).length;
                return (
                  <div
                    key={step.intentId}
                    onMouseEnter={() => setHoveredIntentId(step.intentId)}
                    onMouseLeave={() => setHoveredIntentId(null)}
                    className={`p-2.5 rounded-lg border space-y-1.5 transition-colors ${
                      step.cancelled
                        ? 'bg-[#132234] border-[#264D47] opacity-85'
                        : hoveredIntentId === step.intentId
                          ? 'bg-[#1D3552] border-[#60A5FA]'
                          : 'bg-[#16283D] border-[#2A425E]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-white flex items-center gap-1.5">
                        <span
                          className={`inline-flex items-center justify-center w-5 h-5 border text-white font-mono text-[11px] rounded ${
                            step.cancelled
                              ? 'bg-[#114B42] border-[#34D399]'
                              : 'bg-[#7F1D1D] border-[#F87171]'
                          }`}
                        >
                          {step.order}
                        </span>
                        <span className={step.cancelled ? 'line-through text-[#94A3B8]' : ''}>
                          {step.label}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#CBD5E1] shrink-0">
                        {isTileAnchored ? (
                          <>
                            <Anchor className="w-3 h-3 text-[#FACC15]" />
                            Petak Tetap
                          </>
                        ) : (
                          <>
                            <Compass className="w-3 h-3 text-[#38BDF8]" />
                            Ikut Kaiju
                          </>
                        )}
                      </span>
                    </div>

                    <div
                      className={`text-[11px] font-medium ${
                        step.cancelled
                          ? 'text-[#34D399]'
                          : realHits > 0
                            ? 'text-[#FCA5A5]'
                            : 'text-[#6EE7B7]'
                      }`}
                    >
                      {step.summaryLine}
                    </div>

                    {step.buildingHits.map((bh, i) => (
                      <div key={i} className="text-[11px] text-[#E2E8F0]">
                        · {bh.label}:{' '}
                        {bh.blocked ? (
                          <span className="text-[#7DD3FC] font-semibold">Dilindungi (0)</span>
                        ) : (
                          <span className="text-[#F87171] font-mono font-semibold">-{bh.damage} HP</span>
                        )}
                      </div>
                    ))}
                    {step.unitHits.map((uh, i) => (
                      <div key={i} className="text-[11px] text-[#E2E8F0]">
                        · Skuad {uh.name}:{' '}
                        {uh.blocked ? (
                          <span className="text-[#7DD3FC] font-semibold">Ditahan Caj</span>
                        ) : (
                          <span className="text-[#F87171] font-mono font-semibold">-{uh.damage} HP</span>
                        )}
                      </div>
                    ))}
                    {step.civilianHits.map((ch, i) => (
                      <div key={i} className="text-[11px] text-[#FDE68A]">
                        · Penduduk {ch.label}: -{ch.damage} HP
                      </div>
                    ))}
                    {step.displacements.map((d, i) => (
                      <div key={i} className="text-[11px] text-[#FCD34D]">
                        · Tolakan: {d.label} ({d.from.x},{d.from.y}) → ({d.to.x},{d.to.y})
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>

            {/* Recent Turn Log */}
            <div className="space-y-1.5 border-t border-[#253B54] pt-3">
              <div className="text-[11px] font-semibold text-[#94A3B8]">Log Operasi</div>
              <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                {[...operation.turnLog].reverse().slice(0, 8).map((line, i) => (
                  <div
                    key={i}
                    className="text-[11px] text-[#CBD5E1] leading-snug py-1 border-b border-[#1E334B] last:border-0"
                  >
                    {line}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* End Round Primary CTA */}
          <div className="p-3 border-t border-[#253B54] bg-[#0F1B29]">
            <button
              disabled={operation.status !== 'active'}
              onClick={() => {
                const res = onCommand({ type: 'BIUS_END_ROUND' });
                showNotice(res.message, res.ok);
              }}
              className="w-full py-2.5 px-4 bg-[#1D4E9E] hover:bg-[#2563EB] disabled:bg-[#334155] text-white font-semibold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4" />
              Tamat Giliran (Laksana Ramalan)
            </button>
          </div>
        </aside>
      </div>

      {/* Operation Completion Result Modal */}
      {operation.status !== 'active' && operation.resultSummary && (
        <div className="fixed inset-0 z-50 bg-[#070E17]/80 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[#F7F5EF] text-[#1A242B] border border-[#CFCAC0] rounded-xl shadow-xl overflow-hidden">
            <div
              className={`h-2 ${
                operation.resultSummary.outcome === 'victory'
                  ? 'bg-[#1F6E61]'
                  : operation.resultSummary.outcome === 'partial'
                    ? 'bg-[#B86512]'
                    : 'bg-[#8E251B]'
              }`}
            />
            <div className="p-6 space-y-4">
              <div>
                <div className="text-xs font-semibold text-[#5E6E78]">
                  Laporan Operasi BIUS · {operation.title}
                </div>
                <h3 className="font-display text-xl font-extrabold text-[#143672] mt-1">
                  {operation.resultSummary.headline}
                </h3>
                <p className="text-xs text-[#3A4A54] mt-1.5 leading-relaxed">
                  {operation.resultSummary.detail}
                </p>
              </div>

              {/* Objective Checklist */}
              <div className="space-y-1.5 bg-white border border-[#DED9CC] rounded-lg p-3 text-xs">
                {operation.resultSummary.objectivesSummary.map((obj, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#1A242B] flex items-center gap-1.5">
                      {obj.met ? (
                        <CheckCircle2 className="w-4 h-4 text-[#1F6E61]" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-[#B86512]" />
                      )}
                      {obj.label}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[#4A5A64]">
                      {obj.detail}
                    </span>
                  </div>
                ))}
              </div>

              {isTutorial ? (
                <>
                  <div className="text-[11px] text-[#5E6E78]">
                    Tutorial BIUS! ini tidak mengubah simpanan kempen Survive The Week anda.
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    {onReplayTutorial && (
                      <button
                        type="button"
                        onClick={onReplayTutorial}
                        className="flex-1 py-2.5 px-4 bg-[#1D4E9E] hover:bg-[#163D7D] text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        Ulang Tutorial
                      </button>
                    )}
                    {onReturnTitle && (
                      <button
                        type="button"
                        onClick={onReturnTitle}
                        className="flex-1 py-2.5 px-4 bg-white hover:bg-[#EFECE4] text-[#143672] border border-[#CFCAC0] text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Home className="w-4 h-4" />
                        Kembali ke Menu Utama
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  {/* Financial & Campaign Return Summary */}
                  <div className="grid grid-cols-2 gap-2.5 text-xs bg-white border border-[#DED9CC] rounded-lg p-3">
                    <div className="flex justify-between">
                      <span className="text-[#5E6E78]">Ganjaran PKD</span>
                      <span className="font-mono font-semibold text-[#1F6E61] tabular-nums">
                        +RM {operation.resultSummary.pkdPayoutRm}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#5E6E78]">Bayaran Bekalan</span>
                      <span className="font-mono font-semibold text-[#1F6E61] tabular-nums">
                        +RM {operation.resultSummary.reimbursementRm}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#5E6E78]">Kos Pembaikan</span>
                      <span className="font-mono font-semibold text-[#8E251B] tabular-nums">
                        -RM {operation.resultSummary.repairExpenseRm}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#5E6E78]">Kelesuan Skuad</span>
                      <span className="font-mono font-semibold text-[#B86512] tabular-nums">
                        +{operation.resultSummary.fatigueAddedPerStaff}%
                      </span>
                    </div>
                  </div>

                  {operation.resultSummary.districtBenefitLabel && (
                    <div className="p-3 bg-[#EAF3F0] border border-[#BBDAD0] rounded-lg text-xs text-[#154A41]">
                      <span className="font-bold">Faedah Daerah Dibuka: </span>
                      {operation.resultSummary.districtBenefitLabel}
                    </div>
                  )}

                  <div className="text-[11px] text-[#5E6E78]">
                    Kembali ke Klinik Kesihatan Bandar Kangar akan memajukan masa syif sebanyak{' '}
                    <span className="font-mono font-semibold">{operation.campaignTimeMinutes} minit</span>{' '}
                    ketika skuad keluar bertugas.
                  </div>

                  <button
                    onClick={() => onCommand({ type: 'APPLY_BIUS_RESULT' })}
                    className="w-full py-2.5 px-4 bg-[#1D4E9E] hover:bg-[#163D7D] text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Kembali ke Klinik Kesihatan Bandar Kangar
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
