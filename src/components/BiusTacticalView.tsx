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
  RotateCw,
  ZoomIn,
  ZoomOut,
  Maximize2,
  LocateFixed,
  Home,
  ListChecks,
  X,
} from 'lucide-react';
import { ROLE_SHORT_LABELS } from '../sim/data';
import { SimCommand } from '../sim/types';
import { preloadBiusTacticalArt } from '../bius/biusArtAtlas';
import {
  createMonsterAnimPlayback,
  syncMonsterAnimPlayback,
} from '../bius/monsterSpriteCache';
import {
  ActiveCivilianWalk,
  ActiveStaffAnim,
  CIVILIAN_EVAC_FADE_SEC,
  CIVILIAN_STEP_DURATION_SEC,
  clampTacticalCamera,
  DEFAULT_TACTICAL_CAMERA,
  deltaToIsoFacing,
  focusTacticalCameraOnTiles,
  hitTestTacticalCivilian,
  IsoFacing,
  renderTacticalBoard,
  rotateTacticalCameraClockwise,
  screenToTacticalTile,
  STAFF_ACTION_DURATION_SEC,
  STAFF_STEP_DURATION_SEC,
  TACTICAL_CAMERA_MAX_ZOOM,
  TACTICAL_CAMERA_MIN_ZOOM,
  TacticalCameraState,
  zoomTacticalCameraAtPoint,
} from '../bius/pixelArtRenderer';
import {
  computeTurnForecast,
  getReachableMoveTiles,
  getTacticalTile,
  getValidActionTargets,
  isNcdOperation,
  isTileWalkableForUnit,
  ROLE_TACTICAL_ACTIONS,
  tileKey,
} from '../bius/tacticsEngine';
import { TacticalOperationState } from '../bius/types';
import {
  computePinchMetrics,
  MIN_PINCH_DISTANCE_PX,
  safeReleasePointerCapture,
  safeSetPointerCapture,
  supportsPointerEvents,
  TAP_MOVEMENT_THRESHOLD_PX,
} from '../ui/canvasGestures';
import { MusicVolumeControl } from './MusicVolumeControl';

function findStaffMovePath(
  op: TacticalOperationState,
  unitId: string,
  from: { x: number; y: number },
  to: { x: number; y: number }
): Array<{ x: number; y: number }> {
  if (from.x === to.x && from.y === to.y) return [from];
  const visited = new Set<string>([tileKey(from.x, from.y)]);
  const parent = new Map<string, { x: number; y: number }>();
  const queue: Array<{ x: number; y: number }> = [from];
  const dirs = [
    { dx: 1, dy: 0 },
    { dx: -1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: 0, dy: -1 },
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.x === to.x && cur.y === to.y) {
      const path: Array<{ x: number; y: number }> = [];
      let node: { x: number; y: number } | undefined = cur;
      while (node) {
        path.push(node);
        const k = tileKey(node.x, node.y);
        if (node.x === from.x && node.y === from.y) break;
        node = parent.get(k);
      }
      return path.reverse();
    }
    for (const d of dirs) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      const nk = tileKey(nx, ny);
      if (visited.has(nk)) continue;
      const isDest = nx === to.x && ny === to.y;
      if (!isDest && !isTileWalkableForUnit(op, nx, ny, unitId)) continue;
      visited.add(nk);
      parent.set(nk, cur);
      queue.push({ x: nx, y: ny });
    }
  }
  return [from, to];
}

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
  const lastWalkSeqRef = useRef<number>(operation.civilianWalkSeq ?? 0);
  const activeWalksRef = useRef<ActiveCivilianWalk[]>([]);
  const activeStaffAnimsRef = useRef<ActiveStaffAnim[]>([]);
  const staffFacingsRef = useRef<Record<string, IsoFacing>>({});
  const toastTimerRef = useRef<number | null>(null);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(
    operation.units[0]?.id ?? null
  );
  const [actionMode, setActionMode] = useState<'move' | 'action'>('move');
  const [hoveredTile, setHoveredTile] = useState<{ x: number; y: number } | null>(null);
  const [hoveredIntentId, setHoveredIntentId] = useState<string | null>(null);
  const [skipAnim, setSkipAnim] = useState<boolean>(false);
  const [showLog, setShowLog] = useState<boolean>(false);
  const [mobileForecastOpen, setMobileForecastOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null);
  const [camera, setCamera] = useState<TacticalCameraState>(DEFAULT_TACTICAL_CAMERA);
  const cameraRef = useRef<TacticalCameraState>(DEFAULT_TACTICAL_CAMERA);
  const [isDraggingCamera, setIsDraggingCamera] = useState<boolean>(false);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{
    mode: 'idle' | 'tap' | 'pan' | 'pinch';
    pointerId: number | null;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
    pinchDist: number;
    pinchMidX: number;
    pinchMidY: number;
  }>({
    mode: 'idle',
    pointerId: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
    pinchDist: 0,
    pinchMidX: 0,
    pinchMidY: 0,
  });

  const applyCamera = (next: TacticalCameraState) => {
    cameraRef.current = next;
    setCamera(next);
  };

  // Brief BIUS suit-up transition cue (respects prefers-reduced-motion)
  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);
  const [showSuitUp, setShowSuitUp] = useState<boolean>(
    () => operation.round === 1 && operation.turnLog.length <= 1 && !reducedMotion
  );

  // Ensure BIUS tactical art atlas & sprites are preloaded on mount
  useEffect(() => {
    preloadBiusTacticalArt();
  }, []);

  // Reset animation playback & camera cleanly when switching operations
  useEffect(() => {
    monsterPlaybackRef.current = createMonsterAnimPlayback();
    lastWalkSeqRef.current = operation.civilianWalkSeq ?? 0;
    activeWalksRef.current = [];
    activeStaffAnimsRef.current = [];
    staffFacingsRef.current = {};
    activePointersRef.current.clear();
    gestureRef.current.mode = 'idle';
    setIsDraggingCamera(false);
    applyCamera(DEFAULT_TACTICAL_CAMERA);
    setMobileForecastOpen(false);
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

      // Sync newly recorded civilian step animations so each civilian visibly walks before disappearing
      const recentWalks = operation.recentCivilianWalks ?? [];
      if (recentWalks.length > 0) {
        const unseen = recentWalks
          .filter((ev) => ev.seq > lastWalkSeqRef.current)
          .sort((a, b) => a.seq - b.seq);
        if (unseen.length > 0) {
          lastWalkSeqRef.current = unseen[unseen.length - 1].seq;
          if (!skipAnim && !reducedMotion) {
            for (const ev of unseen) {
              activeWalksRef.current = [
                ...activeWalksRef.current.filter((w) => w.civilianId !== ev.civilianId),
                {
                  seq: ev.seq,
                  civilianId: ev.civilianId,
                  label: ev.label,
                  path: ev.path,
                  evacuated: ev.evacuated,
                  startTime: nowSec,
                },
              ];
            }
          }
        }
      }
      if (activeWalksRef.current.length > 0) {
        activeWalksRef.current = activeWalksRef.current.filter((w) => {
          const steps = Math.max(1, w.path.length - 1);
          const totalDur =
            steps * CIVILIAN_STEP_DURATION_SEC + (w.evacuated ? CIVILIAN_EVAC_FADE_SEC : 0.08);
          return nowSec <= w.startTime + totalDur;
        });
      }

      if (activeStaffAnimsRef.current.length > 0) {
        activeStaffAnimsRef.current = activeStaffAnimsRef.current.filter((a) => {
          const dur =
            a.kind === 'action'
              ? STAFF_ACTION_DURATION_SEC
              : Math.max(1, a.path.length - 1) * STAFF_STEP_DURATION_SEC;
          return nowSec <= a.startTime + dur + 0.05;
        });
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        const targetW = Math.max(1, Math.floor(rect.width * dpr));
        const targetH = Math.max(1, Math.floor(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
          if (cameraRef.current.zoom > 1.001 && rect.width > 0 && rect.height > 0) {
            const clamped = clampTacticalCamera(
              cameraRef.current,
              rect.width,
              rect.height,
              operation.width,
              operation.height
            );
            if (
              Math.abs(clamped.panX - cameraRef.current.panX) > 0.5 ||
              Math.abs(clamped.panY - cameraRef.current.panY) > 0.5
            ) {
              cameraRef.current = clamped;
              setCamera(clamped);
            }
          }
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
            camera: cameraRef.current,
            reducedMotion,
            skipAnim,
            monsterPlayback: monsterPlaybackRef.current,
            activeCivilianWalks: activeWalksRef.current,
            activeStaffAnims: activeStaffAnimsRef.current,
            staffFacings: staffFacingsRef.current,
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

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showNotice = (text: string, ok: boolean) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ text, ok });
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToast(null);
    }, 3200);
  };

  const triggerStaffMoveAnim = (
    unitId: string,
    from: { x: number; y: number },
    to: { x: number; y: number }
  ) => {
    const prevFacing = staffFacingsRef.current[unitId] ?? (from.x >= 5 ? 'sw' : 'se');
    const path = findStaffMovePath(operation, unitId, from, to);
    const lastSegA = path[Math.max(0, path.length - 2)];
    const lastSegB = path[path.length - 1];
    const endFacing = deltaToIsoFacing(lastSegB.x - lastSegA.x, lastSegB.y - lastSegA.y, prevFacing);
    // Keep front-facing SE/SW idle after finishing a move so staff faces stay recognizable
    staffFacingsRef.current[unitId] =
      endFacing === 'sw' || endFacing === 'nw' ? 'sw' : 'se';
    if (reducedMotion || skipAnim) return;
    activeStaffAnimsRef.current = [
      ...activeStaffAnimsRef.current.filter((a) => a.unitId !== unitId),
      {
        unitId,
        kind: 'move',
        path,
        facing: endFacing,
        startTime: performance.now() / 1000,
      },
    ];
  };

  const triggerStaffActionAnim = (
    unitId: string,
    from: { x: number; y: number },
    target: { x: number; y: number }
  ) => {
    const prevFacing = staffFacingsRef.current[unitId] ?? (from.x >= 5 ? 'sw' : 'se');
    const actionFacing = deltaToIsoFacing(target.x - from.x, target.y - from.y, prevFacing);
    staffFacingsRef.current[unitId] =
      actionFacing === 'sw' || actionFacing === 'nw' ? 'sw' : 'se';
    if (reducedMotion || skipAnim) return;
    activeStaffAnimsRef.current = [
      ...activeStaffAnimsRef.current.filter((a) => a.unitId !== unitId),
      {
        unitId,
        kind: 'action',
        path: [from],
        facing: actionFacing,
        startTime: performance.now() / 1000,
      },
    ];
  };

  // Mouse-wheel zoom around the cursor (passive: false so page does not scroll)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const factor = Math.max(0.75, Math.min(1.35, Math.exp(-e.deltaY * 0.0016)));
      const next = zoomTacticalCameraAtPoint(
        cameraRef.current,
        cameraRef.current.zoom * factor,
        sx,
        sy,
        rect.width,
        rect.height,
        operation.width,
        operation.height
      );
      applyCamera(next);
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [operation.width, operation.height]);

  const handleRotateMap = () => {
    const rect = canvasRef.current?.getBoundingClientRect();
    const w = rect?.width || 640;
    const h = rect?.height || 480;
    applyCamera(
      rotateTacticalCameraClockwise(
        cameraRef.current,
        w,
        h,
        operation.width,
        operation.height
      )
    );
  };

  const handleZoomByStep = (delta: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    const w = rect?.width || 640;
    const h = rect?.height || 480;
    applyCamera(
      zoomTacticalCameraAtPoint(
        cameraRef.current,
        cameraRef.current.zoom + delta,
        w * 0.5,
        h * 0.5,
        w,
        h,
        operation.width,
        operation.height
      )
    );
  };

  const handleFitFullMap = () => {
    applyCamera({
      rotation: cameraRef.current.rotation,
      zoom: 1,
      panX: 0,
      panY: 0,
    });
  };

  const handleFocusTutorialRubble = () => {
    const rect = canvasRef.current?.getBoundingClientRect();
    const w = rect?.width || 640;
    const h = rect?.height || 480;
    const repairTiles = [
      { x: 7, y: 5 },
      { x: 6, y: 6 },
      { x: 7, y: 6 },
      { x: 8, y: 6 },
    ];
    applyCamera(
      focusTacticalCameraOnTiles(
        cameraRef.current,
        repairTiles,
        w,
        h,
        operation.width,
        operation.height,
        w < 500 ? 1.32 : 1.45,
        w < 500 ? 1.85 : 1.95
      )
    );
  };

  const resolveBoardPointerTarget = (
    sx: number,
    sy: number,
    width: number,
    height: number
  ): { x: number; y: number } | null => {
    // While Aina's Laluan Selamat is active, clicking or tapping anywhere on a visible civilian sprite
    // resolves to that civilian's tile (while keeping direct floor-tile targeting available too).
    if (
      selectedUnit?.role === 'nurse' &&
      actionMode === 'action' &&
      !selectedUnit.actedThisRound
    ) {
      const civHit = hitTestTacticalCivilian(sx, sy, width, height, operation, {
        camera: cameraRef.current,
        activeCivilianWalks: activeWalksRef.current,
        animTime: performance.now() / 1000,
        reducedMotion,
        skipAnim,
      });
      if (civHit) {
        return { x: civHit.x, y: civHit.y };
      }
    }
    return screenToTacticalTile(
      sx,
      sy,
      width,
      height,
      operation.width,
      operation.height,
      cameraRef.current
    );
  };

  const commitBoardTap = (sx: number, sy: number, width: number, height: number) => {
    if (operation.status !== 'active') return;
    const hit = resolveBoardPointerTarget(sx, sy, width, height);
    if (!hit) return;

    // 1. If in Action mode and target is a valid action target -> execute action!
    if (
      selectedUnit &&
      actionMode === 'action' &&
      !selectedUnit.actedThisRound &&
      validActionTargets.some((t) => t.x === hit.x && t.y === hit.y)
    ) {
      const unitOrigin = { x: selectedUnit.x, y: selectedUnit.y };
      const res = onCommand({
        type: 'BIUS_TACTICAL_ACTION',
        unitId: selectedUnit.id,
        targetX: hit.x,
        targetY: hit.y,
      });
      if (res.ok) {
        triggerStaffActionAnim(selectedUnit.id, unitOrigin, hit);
      }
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
      const unitOrigin = { x: selectedUnit.x, y: selectedUnit.y };
      const res = onCommand({
        type: 'BIUS_TACTICAL_MOVE',
        unitId: selectedUnit.id,
        x: hit.x,
        y: hit.y,
      });
      if (res.ok) {
        triggerStaffMoveAnim(selectedUnit.id, unitOrigin, hit);
      }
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
    }
  };

  const processBoardPointerDown = (
    pointerId: number,
    sx: number,
    sy: number
  ) => {
    activePointersRef.current.set(pointerId, { x: sx, y: sy });

    if (activePointersRef.current.size === 1) {
      gestureRef.current = {
        mode: 'tap',
        pointerId,
        startX: sx,
        startY: sy,
        lastX: sx,
        lastY: sy,
        moved: false,
        pinchDist: 0,
        pinchMidX: 0,
        pinchMidY: 0,
      };
    } else if (activePointersRef.current.size >= 2) {
      const pts = Array.from(activePointersRef.current.values());
      const pinch = computePinchMetrics(pts[0], pts[1]);
      gestureRef.current = {
        mode: 'pinch',
        pointerId: null,
        startX: pinch.midX,
        startY: pinch.midY,
        lastX: pinch.midX,
        lastY: pinch.midY,
        moved: true,
        pinchDist: pinch.distance,
        pinchMidX: pinch.midX,
        pinchMidY: pinch.midY,
      };
      setIsDraggingCamera(true);
    }
  };

  const processBoardPointerMove = (
    pointerId: number,
    sx: number,
    sy: number,
    rectWidth: number,
    rectHeight: number
  ) => {
    if (activePointersRef.current.has(pointerId)) {
      activePointersRef.current.set(pointerId, { x: sx, y: sy });
    }

    const g = gestureRef.current;

    // Two-finger pinch zoom & pan around live midpoint
    if (g.mode === 'pinch' && activePointersRef.current.size >= 2) {
      const pts = Array.from(activePointersRef.current.values());
      const next = computePinchMetrics(pts[0], pts[1]);
      const ratio = next.distance / Math.max(MIN_PINCH_DISTANCE_PX, g.pinchDist);

      const panned = clampTacticalCamera(
        {
          ...cameraRef.current,
          panX: cameraRef.current.panX + (next.midX - g.pinchMidX),
          panY: cameraRef.current.panY + (next.midY - g.pinchMidY),
        },
        rectWidth,
        rectHeight,
        operation.width,
        operation.height
      );
      const nextCam = zoomTacticalCameraAtPoint(
        panned,
        panned.zoom * ratio,
        next.midX,
        next.midY,
        rectWidth,
        rectHeight,
        operation.width,
        operation.height
      );
      g.pinchDist = next.distance;
      g.pinchMidX = next.midX;
      g.pinchMidY = next.midY;
      g.moved = true;
      applyCamera(nextCam);
      return;
    }

    // Single-pointer drag-to-pan while zoomed
    if (
      (g.mode === 'tap' || g.mode === 'pan') &&
      g.pointerId === pointerId &&
      activePointersRef.current.size === 1
    ) {
      const totalMove = Math.hypot(sx - g.startX, sy - g.startY);
      const dx = sx - g.lastX;
      const dy = sy - g.lastY;
      g.lastX = sx;
      g.lastY = sy;

      if (totalMove >= TAP_MOVEMENT_THRESHOLD_PX) {
        g.moved = true;
        if (cameraRef.current.zoom > 1.001) {
          g.mode = 'pan';
          setIsDraggingCamera(true);
        }
      }

      if (g.mode === 'pan' && cameraRef.current.zoom > 1.001) {
        const nextCam = clampTacticalCamera(
          {
            ...cameraRef.current,
            panX: cameraRef.current.panX + dx,
            panY: cameraRef.current.panY + dy,
          },
          rectWidth,
          rectHeight,
          operation.width,
          operation.height
        );
        applyCamera(nextCam);
        return;
      }
    }

    // Desktop hover readout when not actively dragging/pinching
    if (activePointersRef.current.size === 0) {
      const hit = resolveBoardPointerTarget(sx, sy, rectWidth, rectHeight);
      setHoveredTile(hit);
    }
  };

  const processBoardPointerUp = (
    pointerId: number,
    sx: number,
    sy: number,
    rectWidth: number,
    rectHeight: number
  ) => {
    const wasTracked = activePointersRef.current.has(pointerId);
    activePointersRef.current.delete(pointerId);
    const g = gestureRef.current;

    const shouldCommitTap =
      wasTracked &&
      g.mode === 'tap' &&
      !g.moved &&
      g.pointerId === pointerId &&
      activePointersRef.current.size === 0;

    if (activePointersRef.current.size === 0) {
      g.mode = 'idle';
      g.pointerId = null;
      g.moved = false;
      setIsDraggingCamera(false);
    } else {
      // Remaining finger after pinch lifts must never trigger an accidental tap
      g.moved = true;
    }

    if (shouldCommitTap) {
      commitBoardTap(sx, sy, rectWidth, rectHeight);
    }
  };

  const processBoardPointerCancel = (pointerId: number) => {
    if (!activePointersRef.current.has(pointerId)) return;
    activePointersRef.current.delete(pointerId);
    if (activePointersRef.current.size === 0) {
      gestureRef.current.mode = 'idle';
      gestureRef.current.pointerId = null;
      gestureRef.current.moved = false;
      setIsDraggingCamera(false);
    } else {
      gestureRef.current.moved = true;
    }
  };

  const boardHandlersRef = useRef({
    down: processBoardPointerDown,
    move: processBoardPointerMove,
    up: processBoardPointerUp,
    cancel: processBoardPointerCancel,
  });
  boardHandlersRef.current = {
    down: processBoardPointerDown,
    move: processBoardPointerMove,
    up: processBoardPointerUp,
    cancel: processBoardPointerCancel,
  };

  // Clear active pointer state on unmount and provide Touch Events fallback ONLY when PointerEvent is absent
  useEffect(() => {
    const resetAllPointers = () => {
      activePointersRef.current.clear();
      gestureRef.current.mode = 'idle';
      gestureRef.current.pointerId = null;
      gestureRef.current.moved = false;
      setIsDraggingCamera(false);
    };

    if (supportsPointerEvents()) {
      return resetAllPointers;
    }

    const canvas = canvasRef.current;
    if (!canvas) return resetAllPointers;

    const onTouchStart = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        boardHandlersRef.current.down(t.identifier, t.clientX - rect.left, t.clientY - rect.top);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        boardHandlersRef.current.move(
          t.identifier,
          t.clientX - rect.left,
          t.clientY - rect.top,
          rect.width,
          rect.height
        );
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        boardHandlersRef.current.up(
          t.identifier,
          t.clientX - rect.left,
          t.clientY - rect.top,
          rect.width,
          rect.height
        );
      }
    };

    const onTouchCancel = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        boardHandlersRef.current.cancel(e.changedTouches[i].identifier);
      }
    };

    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd, { passive: false });
    canvas.addEventListener('touchcancel', onTouchCancel, { passive: false });
    return () => {
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      canvas.removeEventListener('touchend', onTouchEnd);
      canvas.removeEventListener('touchcancel', onTouchCancel);
      resetAllPointers();
    };
  }, []);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!supportsPointerEvents()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.pointerType !== 'mouse') {
      e.preventDefault();
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    safeSetPointerCapture(e.currentTarget, e.pointerId);
    processBoardPointerDown(e.pointerId, sx, sy);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!supportsPointerEvents()) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    processBoardPointerMove(e.pointerId, sx, sy, rect.width, rect.height);
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!supportsPointerEvents()) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    processBoardPointerUp(e.pointerId, sx, sy, rect.width, rect.height);
    safeReleasePointerCapture(e.currentTarget, e.pointerId);
  };

  const handleCanvasPointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!supportsPointerEvents()) return;
    processBoardPointerCancel(e.pointerId);
    safeReleasePointerCapture(e.currentTarget, e.pointerId);
  };

  const handleCanvasLostPointerCapture = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!supportsPointerEvents()) return;
    processBoardPointerCancel(e.pointerId);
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
  const razakUnit = operation.units.find((u) => u.role === 'general');
  const razakAt75 = Boolean(razakUnit && razakUnit.x === 7 && razakUnit.y === 5);

  const tutorialCoachText =
    operation.round === 1
      ? 'Pasang Perisai BIUS (Dr. Nadia) pada bumbung klinik atau bina Penghalang (Encik Razak), lalu tekan Tamat Giliran.'
      : operation.round === 2
        ? !routeCleared && !razakAt75
          ? 'Pilih Encik Razak → tekan Gerak ke (7,5), kemudian Baiki Laluan pada runtuhan (7,6).'
          : !routeCleared && razakAt75
            ? 'Tekan Baiki Laluan pada Encik Razak dan pilih runtuhan (7,6) untuk membuka laluan.'
            : !civEvacuated
              ? 'Pilih Jururawat Aina → tekan Laluan Selamat dan klik Pak Cik Hamid di (6,6) untuk laluan (6,6) → (7,6) → (8,6).'
              : 'Pak Cik Hamid selamat di Zon Selamat (8,6)! Lindungi klinik jika perlu, lalu tekan Tamat Giliran.'
        : 'Lindungi klinik, selamatkan penduduk, dan stabilkan Hipertensi di Pad Penstabilan.';

  const handleEndRound = () => {
    setMobileForecastOpen(false);
    const res = onCommand({ type: 'BIUS_END_ROUND' });
    showNotice(res.message, res.ok);
  };

  const renderForecastContent = () => (
    <>
      {/* Projected Outcome Summary */}
      <div className="grid grid-cols-2 gap-2 p-2.5 bg-[#0F1B29] border border-[#253B54] rounded-lg">
        <div>
          <div className="text-[10px] text-[#94A3B8]">Bangunan Selepas Giliran</div>
          <div className="font-mono text-sm font-bold tabular-nums text-[#7DD3FC]">
            {forecast.projectedBuildingsIntact}/{forecast.projectedTotalBuildings} utuh
          </div>
        </div>
        {isTutorial || !isNcd ? (
          <div>
            <div className="text-[10px] text-[#94A3B8]">
              {isTutorial ? 'Penduduk Selepas Giliran' : 'Penduduk / Bahaya'}
            </div>
            <div className="font-mono text-sm font-bold tabular-nums text-[#34D399]">
              {forecast.projectedEvacuatedCount}/{operation.evacuationTarget} selamat
              {!isTutorial && (
                <span className="text-[#FDE047] font-normal text-[11px]">
                  {' '}· {forecast.projectedSwarmCount} bahaya
                </span>
              )}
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

      {/* Planned Civilian Evacuation Routes */}
      {Object.keys(forecast.civilianRoutes).length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-[#94A3B8]">
            Laluan Pemindahan Penduduk
          </div>
          {Object.values(forecast.civilianRoutes).map((route) => {
            const civ = operation.civilians.find((c) => c.id === route.civilianId);
            const move = forecast.projectedCivilianMoves.find(
              (m) => m.civilianId === route.civilianId
            );
            const civLabel = civ?.label ?? move?.label ?? route.civilianId;
            const stepsToPickup = Math.max(0, route.path.length - 1);
            const pathText = route.path.map((p) => `(${p.x},${p.y})`).join(' → ');
            return (
              <div
                key={route.civilianId}
                className={`p-2 rounded-lg border text-[11px] space-y-1 ${
                  route.reachable
                    ? 'bg-[#0F2A27] border-[#1F6E61] text-[#D1FAE5]'
                    : 'bg-[#2C181B] border-[#991B1B] text-[#FECACA]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-semibold">
                  <span>{civLabel}</span>
                  <span className="font-mono text-[10px]">
                    {route.reachable
                      ? move?.evacuated
                        ? 'Tamat Giliran: Selamat!'
                        : move && move.movedSteps > 0
                          ? `Tamat Giliran: → (${move.to.x},${move.to.y})`
                          : `${stepsToPickup} petak`
                      : 'Tersekat'}
                  </span>
                </div>
                {route.reachable ? (
                  <div className="font-mono text-[10px] text-[#6EE7B7] leading-snug break-words">
                    {pathText}
                  </div>
                ) : (
                  <div className="text-[10px] text-[#FCA5A5] leading-snug">
                    {route.blockedReasonBm ?? 'Tiada laluan selamat buat masa ini.'}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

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

      {/* Collapsible Turn Log */}
      <div className="border-t border-[#253B54] pt-2.5">
        <button
          type="button"
          onClick={() => setShowLog((v) => !v)}
          className="w-full flex items-center justify-between text-[11px] font-semibold text-[#94A3B8] hover:text-white cursor-pointer"
        >
          <span>Log Operasi ({operation.turnLog.length})</span>
          <span>{showLog ? 'Sembunyi' : 'Lihat'}</span>
        </button>
        {showLog && (
          <div className="mt-1.5 space-y-1 max-h-36 overflow-y-auto pr-1">
            {[...operation.turnLog].reverse().slice(0, 8).map((line, i) => (
              <div
                key={i}
                className="text-[11px] text-[#CBD5E1] leading-snug py-1 border-b border-[#1E334B] last:border-0"
              >
                {line}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );

  return (
    <div
      data-ui-theme="bius"
      className="fixed inset-0 z-40 game-shell overscroll-none bg-[#0F1B29] text-[#F1F5F9] flex flex-col overflow-hidden"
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
      <header
        className="min-h-12 md:h-13 px-2.5 md:px-4 py-1 md:py-0 bg-[#122234] border-b border-[#253B54] flex items-center justify-between gap-2 md:gap-3 shrink-0"
        style={{
          paddingTop: 'max(0.25rem, env(safe-area-inset-top))',
          paddingLeft: 'max(0.625rem, env(safe-area-inset-left))',
          paddingRight: 'max(0.625rem, env(safe-area-inset-right))',
        }}
      >
        <div className="flex items-center gap-1.5 md:gap-2 min-w-0">
          <Shield className="w-4 h-4 text-[#38BDF8] shrink-0" />
          <span className="font-display font-extrabold text-xs md:text-sm tracking-tight text-white truncate">
            {operation.title}
          </span>
          {operation.escalated && (
            <span className="hidden sm:inline font-mono text-[10px] font-bold text-[#FCA5A5] uppercase whitespace-nowrap">
              · Meningkat
            </span>
          )}
          {operation.isFridayFinale && (
            <span className="hidden sm:inline font-mono text-[10px] font-bold text-[#FDE047] uppercase whitespace-nowrap">
              · Kemuncak
            </span>
          )}
        </div>

        {/* Unboxed Tabular Objectives Readout + Skip Animation Toggle */}
        <div className="flex items-center gap-2 md:gap-4 text-[11px] md:text-xs shrink-0">
          <div className="flex items-baseline gap-1 whitespace-nowrap">
            <span className="hidden md:inline text-[#94A3B8]">Pusingan</span>
            <span className="md:hidden text-[#94A3B8]">P</span>
            <span className="font-mono text-xs md:text-sm font-bold tabular-nums text-[#FDE047]">
              {operation.round}/{operation.maxRounds}
            </span>
          </div>

          <span className="text-[#334155]">·</span>

          {isTutorial ? (
            <>
              <div className="flex items-baseline gap-1 whitespace-nowrap">
                <span className="hidden md:inline text-[#94A3B8]">Klinik Utuh</span>
                <span className="md:hidden text-[#94A3B8]">K</span>
                <span className="font-mono text-xs md:text-sm font-bold tabular-nums text-[#7DD3FC]">
                  {intactBuildings}/{buildingTiles.length}
                </span>
              </div>
              <span className="text-[#334155]">·</span>
              <div className="flex items-baseline gap-1 whitespace-nowrap">
                <span className="hidden md:inline text-[#94A3B8]">Penduduk</span>
                <span className="md:hidden text-[#94A3B8]">W</span>
                <span className="font-mono text-xs md:text-sm font-bold tabular-nums text-[#34D399]">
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
              <div className="flex items-baseline gap-1 whitespace-nowrap">
                <span className="hidden md:inline text-[#94A3B8]">Penstabilan</span>
                <span className="md:hidden text-[#94A3B8]">S</span>
                <span className="font-mono text-xs md:text-sm font-bold tabular-nums text-[#34D399]">
                  {operation.stabilisationProgress}/{operation.stabilisationTarget}
                </span>
              </div>
              <span className="text-[#334155]">·</span>
              <div className="flex items-baseline gap-1 whitespace-nowrap">
                <span className="hidden md:inline text-[#94A3B8]">Bangunan Utuh</span>
                <span className="md:hidden text-[#94A3B8]">B</span>
                <span className="font-mono text-xs md:text-sm font-bold tabular-nums text-[#7DD3FC]">
                  {intactBuildings}/{buildingTiles.length}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-baseline gap-1 whitespace-nowrap">
                <span className="hidden md:inline text-[#94A3B8]">Dipindahkan</span>
                <span className="md:hidden text-[#94A3B8]">W</span>
                <span className="font-mono text-xs md:text-sm font-bold tabular-nums text-[#34D399]">
                  {operation.evacuatedCount}/{operation.evacuationTarget}
                </span>
              </div>
              <span className="text-[#334155]">·</span>
              <div className="flex items-baseline gap-1 whitespace-nowrap">
                <span className="hidden md:inline text-[#94A3B8]">Bahaya Aktif</span>
                <span className="md:hidden text-[#94A3B8]">B</span>
                <span
                  className={`font-mono text-xs md:text-sm font-bold tabular-nums ${
                    activeHazards <= operation.swarmTargetMax ? 'text-[#34D399]' : 'text-[#F87171]'
                  }`}
                >
                  {activeHazards}
                  <span className="hidden sm:inline"> (&le;{operation.swarmTargetMax})</span>
                </span>
              </div>
            </>
          )}

          <div className="hidden md:flex items-center">
            <MusicVolumeControl
              theme="bius"
              muted={muted}
              musicVolume={musicVolume}
              onToggleMute={onToggleMute}
              onChangeMusicVolume={onChangeMusicVolume}
              compact
            />
          </div>

          <button
            type="button"
            onClick={() => setSkipAnim((v) => !v)}
            title="Langkau animasi serangan & impak raksasa"
            className={`hidden sm:inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              skipAnim
                ? 'bg-[#1D4E9E] border-[#60A5FA] text-white'
                : 'bg-[#16283D] border-[#2C4766] text-[#CBD5E1] hover:bg-[#1E3552]'
            }`}
          >
            <FastForward className="w-3 h-3" />
            <span>{skipAnim ? 'Laju' : 'Animasi'}</span>
          </button>

          {isTutorial && onReturnTitle ? (
            <button
              type="button"
              onClick={onReturnTitle}
              title="Menu Utama"
              aria-label="Menu Utama"
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded border bg-[#16283D] border-[#2C4766] text-[#E2E8F0] hover:bg-[#1E3552] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Home className="w-4 h-4" />
              <span className="hidden sm:inline">Menu</span>
            </button>
          ) : (
            <div className="hidden 2xl:flex items-center gap-1 text-[11px] text-[#94A3B8] whitespace-nowrap">
              <Clock className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>{operation.campaignTimeMinutes}m</span>
            </div>
          )}
        </div>
      </header>

      {/* Guided 3-Round BIUS! Tutorial Taktikal Coach Bar */}
      {isTutorial && operation.status === 'active' && (
        <div
          data-testid="bius-tutorial-coach"
          className="bg-[#112B45] border-b border-[#2A6294] px-2.5 md:px-4 py-1.5 text-xs flex flex-wrap items-center justify-between gap-1.5 md:gap-2 shrink-0"
        >
          <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
            <div className="min-w-0 flex items-start md:items-center gap-1.5 md:gap-2">
              <span className="font-mono text-[10px] font-bold text-[#7DD3FC] shrink-0 mt-0.5 md:mt-0">
                P{operation.round}/3
              </span>
              <span className="text-[11px] text-[#E2E8F0] leading-snug">
                {tutorialCoachText}
              </span>
            </div>
            {operation.round === 2 && !routeCleared && (
              <button
                type="button"
                data-testid="bius-focus-rubble"
                onClick={handleFocusTutorialRubble}
                title="Zum ke kawasan runtuhan (7,6)"
                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-md bg-[#92400E] hover:bg-[#B45309] border border-[#FACC15] text-[#FEF9C3] text-[11px] font-bold shadow-sm transition-colors cursor-pointer"
              >
                <LocateFixed className="w-3.5 h-3.5 text-[#FDE047]" />
                <span>Lihat runtuhan</span>
              </button>
            )}
          </div>
          <div className="hidden sm:flex flex-wrap items-center gap-2 text-[11px] font-mono shrink-0">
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
              data-testid="bius-tactical-canvas"
              data-camera-rotation={camera.rotation}
              data-camera-zoom={camera.zoom.toFixed(2)}
              data-camera-pan-x={camera.panX.toFixed(1)}
              data-camera-pan-y={camera.panY.toFixed(1)}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerCancel}
              onLostPointerCapture={handleCanvasLostPointerCapture}
              onContextMenu={(e) => e.preventDefault()}
              onPointerLeave={() => {
                if (activePointersRef.current.size === 0) {
                  setHoveredTile(null);
                }
              }}
              className={`block w-full h-full touch-none select-none game-surface ${
                isDraggingCamera
                  ? 'cursor-grabbing'
                  : camera.zoom > 1.001
                    ? 'cursor-grab'
                    : 'cursor-pointer'
              }`}
            />

            {/* Compact Top-Left Kaiju & Hovered Tile Readout */}
            <div className="pointer-events-none absolute top-2 left-2 md:top-3 md:left-3 bg-[#0F1B29]/85 border border-[#273E57] rounded-lg px-2 py-1 md:px-2.5 md:py-1.5 text-[10px] md:text-[11px] text-[#CBD5E1] space-y-0.5 md:space-y-1 max-w-[210px] md:max-w-xs">
              <div className="font-semibold text-[#F8FAFC] flex items-center justify-between gap-2">
                <span className="truncate">
                  {operation.kaiju.name} · {operation.kaiju.category}
                </span>
                {operation.escalated && (
                  <span className="font-mono text-[10px] text-[#FCA5A5]">MENINGKAT</span>
                )}
              </div>
              {hoveredTileObj && (
                <div className="pt-0.5 md:pt-1 border-t border-[#253B54] text-[#E2E8F0]">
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

            {/* Compact Lower-Right Tactical Camera Controls (44px touch targets) */}
            <div
              role="group"
              aria-label="Kawalan Kamera Peta Taktikal"
              data-testid="bius-camera-controls"
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute bottom-2 right-2 md:bottom-3 md:right-3 z-20 flex items-center gap-1 bg-[#0F1B29]/90 border border-[#2B435E] rounded-xl p-1 shadow-lg backdrop-blur-sm"
            >
              <button
                type="button"
                onClick={handleRotateMap}
                title="Putar Peta"
                aria-label="Putar Peta"
                className="w-11 h-11 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg bg-[#182B41] hover:bg-[#233E5C] active:bg-[#2B4C70] text-[#E2E8F0] border border-[#2C4766] transition-colors cursor-pointer"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleZoomByStep(-0.3)}
                disabled={camera.zoom <= TACTICAL_CAMERA_MIN_ZOOM + 0.01}
                title="Zum Keluar"
                aria-label="Zum Keluar"
                className={`w-11 h-11 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border transition-colors ${
                  camera.zoom <= TACTICAL_CAMERA_MIN_ZOOM + 0.01
                    ? 'bg-[#122030] text-[#475569] border-[#1E3147] cursor-not-allowed'
                    : 'bg-[#182B41] hover:bg-[#233E5C] active:bg-[#2B4C70] text-[#E2E8F0] border-[#2C4766] cursor-pointer'
                }`}
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleZoomByStep(0.3)}
                disabled={camera.zoom >= TACTICAL_CAMERA_MAX_ZOOM - 0.01}
                title="Zum Masuk"
                aria-label="Zum Masuk"
                className={`w-11 h-11 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border transition-colors ${
                  camera.zoom >= TACTICAL_CAMERA_MAX_ZOOM - 0.01
                    ? 'bg-[#122030] text-[#475569] border-[#1E3147] cursor-not-allowed'
                    : 'bg-[#182B41] hover:bg-[#233E5C] active:bg-[#2B4C70] text-[#E2E8F0] border-[#2C4766] cursor-pointer'
                }`}
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleFitFullMap}
                title="Papar Seluruh Peta"
                aria-label="Papar Seluruh Peta"
                className="w-11 h-11 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg bg-[#182B41] hover:bg-[#233E5C] active:bg-[#2B4C70] text-[#E2E8F0] border border-[#2C4766] transition-colors cursor-pointer"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>

            {/* Action Feedback Toast */}
            {toast && (
              <div
                data-testid="bius-toast"
                className={`pointer-events-none absolute bottom-16 md:bottom-16 left-1/2 -translate-x-1/2 max-w-[92%] text-center px-3.5 py-2 rounded-md text-xs font-semibold border shadow-md z-10 ${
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
          <div
            className="bg-[#122234] border-t border-[#253B54] p-2 md:p-3 shrink-0"
            style={{
              paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
              paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
              paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
            }}
          >
            {/* Desktop 3-Column Full Squad Cards */}
            <div className="hidden md:grid md:grid-cols-3 gap-2.5">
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

                    <div className="text-[11px] text-[#94A3B8] truncate" title={roleMeta.shortDescBm}>
                      <span className="font-semibold text-[#7DD3FC]">{roleMeta.nameBm}</span>
                      {' · '}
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
                              const from = { x: u.x, y: u.y };
                              const to = u.moveStartPos ? { ...u.moveStartPos } : null;
                              const res = onCommand({ type: 'BIUS_TACTICAL_UNDO_MOVE', unitId: u.id });
                              if (res.ok && to) {
                                triggerStaffMoveAnim(u.id, from, to);
                              }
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

            {/* Phone / Compact Dock: 3-unit selector + selected-unit actions + Ramalan toggle & Tamat Giliran */}
            <div className="md:hidden space-y-2">
              <div className="grid grid-cols-3 gap-1.5">
                {operation.units.map((u) => {
                  const isSelected = u.id === selectedUnitId;
                  const isDown = u.hp <= 0;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      disabled={isDown}
                      onClick={() => {
                        setSelectedUnitId(u.id);
                        if (u.movedThisRound && !u.actedThisRound) setActionMode('action');
                        else setActionMode('move');
                      }}
                      className={`min-h-[44px] px-2 py-1.5 rounded-lg border text-left transition-colors ${
                        isDown
                          ? 'bg-[#17212D] border-[#2B3746] opacity-55 cursor-not-allowed'
                          : isSelected
                            ? 'bg-[#1A3352] border-[#38BDF8] cursor-pointer'
                            : 'bg-[#16283D] border-[#29405B] cursor-pointer'
                      }`}
                    >
                      <div className="text-[11px] font-bold text-white truncate">{u.name}</div>
                      <div className="flex items-center justify-between text-[10px] font-mono text-[#94A3B8] mt-0.5">
                        <span className="text-[#34D399]">HP {u.hp}</span>
                        <span>
                          <span className={u.movedThisRound ? 'text-[#475569]' : 'text-[#38BDF8]'}>G</span>
                          {'·'}
                          <span className={u.actedThisRound ? 'text-[#475569]' : 'text-[#FACC15]'}>T</span>
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedUnit && selectedUnit.hp > 0 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={selectedUnit.movedThisRound || operation.status !== 'active'}
                    onClick={() => setActionMode('move')}
                    className={`flex-1 min-h-[44px] inline-flex items-center justify-center gap-1 px-2.5 py-2 text-[11px] font-semibold rounded-lg transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                      selectedUnit.movedThisRound
                        ? 'bg-[#1E2E42] text-[#64748B] cursor-not-allowed'
                        : actionMode === 'move'
                          ? 'bg-[#0284C7] text-white cursor-pointer'
                          : 'bg-[#213B5C] text-[#E0F2FE] cursor-pointer'
                    }`}
                  >
                    <Footprints className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      {selectedUnit.movedThisRound ? 'Sudah Gerak' : `Gerak (${selectedUnit.moveRange})`}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={selectedUnit.actedThisRound || operation.status !== 'active'}
                    onClick={() => setActionMode('action')}
                    className={`flex-1 min-h-[44px] inline-flex items-center justify-center gap-1 px-2.5 py-2 text-[11px] font-semibold rounded-lg transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                      selectedUnit.actedThisRound
                        ? 'bg-[#1E2E42] text-[#64748B] cursor-not-allowed'
                        : actionMode === 'action'
                          ? 'bg-[#CA8A04] text-[#0F172A] cursor-pointer'
                          : 'bg-[#213B5C] text-[#FEF08A] cursor-pointer'
                    }`}
                  >
                    <Crosshair className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      {selectedUnit.actedThisRound
                        ? 'Selesai'
                        : ROLE_TACTICAL_ACTIONS[selectedUnit.role].nameBm}
                    </span>
                  </button>

                  {selectedUnit.movedThisRound &&
                    !selectedUnit.actedThisRound &&
                    selectedUnit.moveStartPos && (
                      <button
                        type="button"
                        title="Batal Pergerakan"
                        aria-label="Batal Pergerakan"
                        onClick={() => {
                          const from = { x: selectedUnit.x, y: selectedUnit.y };
                          const to = selectedUnit.moveStartPos ? { ...selectedUnit.moveStartPos } : null;
                          const res = onCommand({
                            type: 'BIUS_TACTICAL_UNDO_MOVE',
                            unitId: selectedUnit.id,
                          });
                          if (res.ok && to) {
                            triggerStaffMoveAnim(selectedUnit.id, from, to);
                          }
                          showNotice(res.message, res.ok);
                        }}
                        className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center bg-[#263C56] text-[#E2E8F0] rounded-lg cursor-pointer shrink-0"
                      >
                        <Undo2 className="w-4 h-4" />
                      </button>
                    )}
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="bius-mobile-forecast-toggle"
                  aria-expanded={mobileForecastOpen}
                  onClick={() => setMobileForecastOpen((v) => !v)}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#16283D] border border-[#2C4766] text-[#E2E8F0] text-xs font-semibold rounded-lg cursor-pointer shrink-0"
                >
                  <ListChecks className="w-3.5 h-3.5 text-[#38BDF8]" />
                  <span>Ramalan ({forecast.steps.length})</span>
                </button>
                <button
                  type="button"
                  data-testid="bius-mobile-end-round-btn"
                  disabled={operation.status !== 'active'}
                  onClick={handleEndRound}
                  className="flex-1 min-h-[44px] py-2 px-3 bg-[#1D4E9E] hover:bg-[#2563EB] disabled:bg-[#334155] disabled:cursor-not-allowed disabled:opacity-60 text-white font-semibold text-xs rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Tamat Giliran
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Desktop Right Forecast, Declared Attacks & End-Round Sidebar */}
        <aside className="hidden md:flex w-76 lg:w-80 bg-[#122234] border-l border-[#253B54] flex-col shrink-0">
          <div className="px-4 py-2.5 border-b border-[#253B54]">
            <h2 className="font-display font-bold text-sm text-white">
              Ramalan Giliran
            </h2>
          </div>

          <div className="flex-1 overflow-y-auto game-scroll p-4 space-y-4 text-xs">
            {renderForecastContent()}
          </div>

          {/* End Round Primary CTA */}
          <div className="p-3 border-t border-[#253B54] bg-[#0F1B29]">
            <button
              type="button"
              data-testid="bius-end-round-btn"
              disabled={operation.status !== 'active'}
              onClick={handleEndRound}
              className="w-full min-h-[44px] py-2.5 px-4 bg-[#1D4E9E] hover:bg-[#2563EB] disabled:bg-[#334155] disabled:cursor-not-allowed disabled:opacity-60 text-white font-semibold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4" />
              Tamat Giliran (Laksana Ramalan)
            </button>
          </div>
        </aside>
      </div>

      {/* Phone Collapsible Ramalan Giliran Bottom Drawer */}
      {mobileForecastOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-[#070E17]/65 flex flex-col justify-end"
          onClick={() => setMobileForecastOpen(false)}
        >
          <div
            data-testid="bius-mobile-forecast-panel"
            onClick={(e) => e.stopPropagation()}
            className="bg-[#122234] border-t-2 border-[#38BDF8] rounded-t-xl max-h-[72dvh] flex flex-col shadow-2xl"
          >
            <div className="px-4 py-2 border-b border-[#253B54] flex items-center justify-between">
              <h2 className="font-display font-bold text-sm text-white">
                Ramalan Giliran
              </h2>
              <button
                type="button"
                aria-label="Tutup Ramalan Giliran"
                onClick={() => setMobileForecastOpen(false)}
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#94A3B8] hover:text-white rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto game-scroll p-3.5 space-y-3 text-xs">
              {renderForecastContent()}
            </div>
            <div
              className="p-3 border-t border-[#253B54] bg-[#0F1B29]"
              style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
            >
              <button
                type="button"
                disabled={operation.status !== 'active'}
                onClick={handleEndRound}
                className="w-full min-h-[44px] py-2.5 px-4 bg-[#1D4E9E] hover:bg-[#2563EB] disabled:bg-[#334155] disabled:cursor-not-allowed disabled:opacity-60 text-white font-semibold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                Tamat Giliran (Laksana Ramalan)
              </button>
            </div>
          </div>
        </div>
      )}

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
