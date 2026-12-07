import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Shield, X } from 'lucide-react';
import { ClinicSoundEngine } from './audio/soundEngine';
import { onMonsterSpritesLoaded, preloadMonsterSpriteSheets } from './bius/monsterSpriteCache';
import { BiusTacticalView } from './components/BiusTacticalView';
import { BuildToolbar, DrawerMode } from './components/BuildToolbar';
import { CampaignCertificateModal } from './components/CampaignCertificateModal';
import { DailyCloseModal } from './components/DailyCloseModal';
import { DevSpritePreview } from './components/DevSpritePreview';
import { InspectorPanel } from './components/InspectorPanel';
import { OnboardingBrief } from './components/OnboardingBrief';
import { ShiftReportModal } from './components/ShiftReportModal';
import { TitleScreen } from './components/TitleScreen';
import { TopHud } from './components/TopHud';
import {
  Camera,
  HoverState,
  hitTestEntity,
  renderClinicCanvas,
  screenToTileAndEdge,
  SelectionState,
  ToolMode,
} from './render/isoRenderer';
import { resetAnimationTrackers } from './render/characterSprites';
import { spriteAtlasCache } from './render/spriteCache';
import { FIXED_DT_MS, TICKS_PER_GAME_MINUTE } from './sim/data';
import { applyCommand, computeShiftReport, stepSimulation } from './sim/engine';
import { createInitialClinicState } from './sim/mapBuilder';
import { loadAutosaveFromStorage, saveAutosaveToStorage } from './sim/saveLoad';
import { Rotation, SavePayload, ScenarioId, SimCommand, SimSpeed, SimState } from './sim/types';

type AppScreen = 'TITLE' | 'PLAYING';
const DEFAULT_SEED = 202604;

function createCenteredCamera(viewportW: number, viewportH: number): Camera {
  // Center the 22x16 isometric clinic nicely in viewport
  const zoom = Math.max(0.75, Math.min(1.12, Math.min(viewportW / 1460, viewportH / 840)));
  return {
    panX: viewportW * 0.44,
    panY: Math.max(84, viewportH * 0.14),
    zoom,
  };
}

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('TITLE');
  const [savedGame, setSavedGame] = useState<SavePayload | null>(() => loadAutosaveFromStorage());
  const [simVersion, setSimVersion] = useState(0); // triggers React HUD sync
  const [tool, setTool] = useState<ToolMode>({ type: 'select' });
  const [drawer, setDrawer] = useState<DrawerMode>('none');
  const [selection, setSelection] = useState<SelectionState>({ kind: 'none' });
  const [muted, setMuted] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(true);
  const [showCertificateOverride, setShowCertificateOverride] = useState(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<{ text: string; ok: boolean } | null>(null);
  const [cameraZoomDisplay, setCameraZoomDisplay] = useState(1);
  const [showSpritePreview, setShowSpritePreview] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('preview') === 'sprites';
  });

  const simRef = useRef<SimState>(createInitialClinicState(DEFAULT_SEED, 'kempen_5_hari'));
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraRef = useRef<Camera>(
    createCenteredCamera(
      typeof window !== 'undefined' ? window.innerWidth : 1440,
      typeof window !== 'undefined' ? window.innerHeight : 900
    )
  );
  const hoverRef = useRef<HoverState>({ tile: null, edgeDir: 'S', dragStart: null });
  const panDragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });
  const keysHeldRef = useRef<Set<string>>(new Set());
  const soundRef = useRef<ClinicSoundEngine | null>(null);
  const lastProcessedCueIdRef = useRef<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Initialize Web Audio sound engine and preload isometric + monster sprite sheets once
  useEffect(() => {
    soundRef.current = new ClinicSoundEngine();
    spriteAtlasCache.loadAll(() => setSimVersion((v) => v + 1));
    preloadMonsterSpriteSheets();
    const unsubMonsters = onMonsterSpritesLoaded(() => setSimVersion((v) => v + 1));
    return () => {
      unsubMonsters();
      soundRef.current?.dispose();
    };
  }, []);

  const showFeedback = useCallback((text: string, ok: boolean) => {
    setFeedbackToast({ text, ok });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setFeedbackToast(null), 3200);
  }, []);

  const persistAutosave = useCallback((silent = true) => {
    const ok = saveAutosaveToStorage(simRef.current);
    if (ok) {
      setSavedGame(loadAutosaveFromStorage());
      if (!silent) {
        setSaveToast('Disimpan');
        window.setTimeout(() => setSaveToast(null), 2200);
      }
    }
  }, []);

  const executeCommand = useCallback(
    (cmd: SimCommand, silentToast = false) => {
      soundRef.current?.unlock();
      const res = applyCommand(simRef.current, cmd);
      setSimVersion((v) => v + 1);
      if (!silentToast && res.message) {
        showFeedback(res.message, res.ok);
      }
      // Process newly emitted sound cues immediately (important while clinic loop is frozen in BIUS mode)
      const cues = simRef.current.soundCues;
      if (cues.length > 0) {
        const latestCue = cues[cues.length - 1];
        if (latestCue.id !== lastProcessedCueIdRef.current) {
          lastProcessedCueIdRef.current = latestCue.id;
          soundRef.current?.playCue(latestCue.kind);
        }
      }
      // Autosave on structural/staffing/upgrade/contract/BIUS/campaign changes
      if (
        res.ok &&
        (cmd.type === 'BUILD_ROOM' ||
          cmd.type === 'PLACE_DOOR' ||
          cmd.type === 'PLACE_FIXTURE' ||
          cmd.type === 'RESTOCK_FIXTURE' ||
          cmd.type === 'ACCEPT_SCREENING_CONTRACT' ||
          cmd.type === 'HIRE_RELIEF' ||
          cmd.type === 'ASSIGN_STAFF' ||
          cmd.type === 'PURCHASE_BIUS_FACILITY' ||
          cmd.type === 'DEPLOY_BIUS_OPERATION' ||
          cmd.type === 'BIUS_TACTICAL_MOVE' ||
          cmd.type === 'BIUS_TACTICAL_UNDO_MOVE' ||
          cmd.type === 'BIUS_TACTICAL_ACTION' ||
          cmd.type === 'BIUS_END_ROUND' ||
          cmd.type === 'APPLY_BIUS_RESULT' ||
          cmd.type === 'START_NEXT_DAY' ||
          cmd.type === 'SET_CERTIFICATE_NAME' ||
          cmd.type === 'CONTINUE_SANDBOX')
      ) {
        persistAutosave(true);
      }
      return res;
    },
    [persistAutosave, showFeedback]
  );

  const startShiftWithSeed = useCallback((seed: number, scenarioId: ScenarioId = 'kempen_5_hari') => {
    soundRef.current?.unlock();
    resetAnimationTrackers();
    simRef.current = createInitialClinicState(seed, scenarioId);
    lastProcessedCueIdRef.current = null;
    setTool({ type: 'select' });
    setDrawer('none');
    setSelection({ kind: 'none' });
    setShowOnboarding(true);
    setShowCertificateOverride(false);
    cameraRef.current = createCenteredCamera(window.innerWidth, window.innerHeight);
    setCameraZoomDisplay(cameraRef.current.zoom);
    setScreen('PLAYING');
    setSimVersion((v) => v + 1);
    saveAutosaveToStorage(simRef.current);
    setSavedGame(loadAutosaveFromStorage());
  }, []);

  const continueSavedShift = useCallback(() => {
    soundRef.current?.unlock();
    const loaded = loadAutosaveFromStorage();
    if (!loaded) return;
    resetAnimationTrackers(loaded.state);
    simRef.current = loaded.state;
    const cues = loaded.state.soundCues;
    lastProcessedCueIdRef.current = cues.length > 0 ? cues[cues.length - 1].id : null;
    setTool({ type: 'select' });
    setDrawer('none');
    setSelection({ kind: 'none' });
    setShowOnboarding(false);
    setShowCertificateOverride(false);
    cameraRef.current = createCenteredCamera(window.innerWidth, window.innerHeight);
    setCameraZoomDisplay(cameraRef.current.zoom);
    setScreen('PLAYING');
    setSimVersion((v) => v + 1);
  }, []);

  const handleToggleMute = useCallback(() => {
    soundRef.current?.unlock();
    setMuted((prev) => {
      const next = !prev;
      soundRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handleRotateFixture = useCallback(() => {
    setTool((prev) => {
      if (prev.type !== 'place_fixture') return prev;
      const nextRot = ((prev.rotation + 90) % 360) as Rotation;
      return { ...prev, rotation: nextRot };
    });
  }, []);

  // Keyboard shortcuts (Space pause, 1/2/3 speed, R rotate, Esc cancel, WASD pan)
  useEffect(() => {
    if (screen !== 'PLAYING') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const key = e.key.toLowerCase();
      keysHeldRef.current.add(key);

      if (e.shiftKey && key === 'd') {
        e.preventDefault();
        setShowSpritePreview((v) => !v);
        return;
      }
      if (key === ' ') {
        e.preventDefault();
        const cur = simRef.current.speed;
        executeCommand({ type: 'SET_SPEED', speed: cur === 0 ? 1 : 0 }, true);
      } else if (key === '1') {
        executeCommand({ type: 'SET_SPEED', speed: 1 }, true);
      } else if (key === '2') {
        executeCommand({ type: 'SET_SPEED', speed: 2 }, true);
      } else if (key === '3' || key === '4') {
        executeCommand({ type: 'SET_SPEED', speed: 4 }, true);
      } else if (key === 'r') {
        handleRotateFixture();
      } else if (key === 'escape') {
        hoverRef.current.dragStart = null;
        setTool({ type: 'select' });
        setDrawer('none');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysHeldRef.current.delete(e.key.toLowerCase());
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [screen, executeCommand, handleRotateFixture]);

  // Fixed-timestep simulation loop + 60fps Canvas 2D render loop
  useEffect(() => {
    if (screen !== 'PLAYING') {
      soundRef.current?.setAmbientActive(false);
      soundRef.current?.setRainIntensity(0);
      return;
    }

    soundRef.current?.setAmbientActive(true);
    let rafId = 0;
    let lastFrameTime = performance.now();
    let accumulator = 0;
    let lastUiSyncTime = performance.now();
    let lastAutosaveTick = simRef.current.tick;

    const frame = (now: number) => {
      const dtMs = Math.min(100, now - lastFrameTime);
      lastFrameTime = now;
      const dtSec = dtMs / 1000;

      // Keyboard WASD/Arrow smooth panning
      const keys = keysHeldRef.current;
      const panSpeed = 480 * dtSec;
      if (keys.has('w') || keys.has('arrowup')) cameraRef.current.panY += panSpeed;
      if (keys.has('s') || keys.has('arrowdown')) cameraRef.current.panY -= panSpeed;
      if (keys.has('a') || keys.has('arrowleft')) cameraRef.current.panX += panSpeed;
      if (keys.has('d') || keys.has('arrowright')) cameraRef.current.panX -= panSpeed;

      // Advance fixed-step simulation strictly according to sim speed (0, 1, 2, 4)
      // Freeze clinic clock completely while a BIUS tactical operation board is open!
      const state = simRef.current;
      if (state.speed > 0 && !state.shiftEnded && !state.bius.activeOperation) {
        accumulator += dtMs * state.speed;
        let stepped = false;
        let maxSteps = 12;
        while (accumulator >= FIXED_DT_MS && maxSteps > 0) {
          stepSimulation(state);
          accumulator -= FIXED_DT_MS;
          stepped = true;
          maxSteps--;
          if (state.shiftEnded) {
            accumulator = 0;
            saveAutosaveToStorage(state);
            setSavedGame(loadAutosaveFromStorage());
            break;
          }
        }

        // Process newly emitted sound cues
        if (stepped && state.soundCues.length > 0) {
          const latestCue = state.soundCues[state.soundCues.length - 1];
          if (latestCue.id !== lastProcessedCueIdRef.current) {
            lastProcessedCueIdRef.current = latestCue.id;
            soundRef.current?.playCue(latestCue.kind);
          }
        }

        // Periodic autosave every 30 in-game minutes
        if (state.tick - lastAutosaveTick >= 30 * TICKS_PER_GAME_MINUTE) {
          lastAutosaveTick = state.tick;
          saveAutosaveToStorage(state);
        }
      } else {
        accumulator = 0;
      }

      // Sync ambient rain audio with simulation weather
      soundRef.current?.setRainIntensity(state.weather.rainIntensity);

      // Sync React HUD ~5 times/sec or immediately when shift ends
      if (now - lastUiSyncTime >= 200 || state.shiftEnded) {
        lastUiSyncTime = now;
        setSimVersion((v) => v + 1);
      }

      // Render Isometric Canvas 2D
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        const targetW = Math.floor(rect.width * dpr);
        const targetH = Math.floor(rect.height * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          renderClinicCanvas(
            ctx,
            rect.width,
            rect.height,
            state,
            cameraRef.current,
            tool,
            hoverRef.current,
            selection,
            now / 1000
          );
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [screen, tool, selection]);

  // Canvas pointer handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    soundRef.current?.unlock();
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    // Right-click or middle-click pans camera
    if (e.button === 1 || e.button === 2) {
      panDragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (e.button !== 0) return;

    const hit = screenToTileAndEdge(
      sx,
      sy,
      cameraRef.current,
      simRef.current.width,
      simRef.current.height
    );
    hoverRef.current.tile = hit.tile;
    hoverRef.current.edgeDir = hit.edgeDir;

    if (tool.type === 'build_room') {
      if (hit.tile) {
        hoverRef.current.dragStart = { ...hit.tile };
      }
      return;
    }

    if (tool.type === 'place_door') {
      if (hit.tile) {
        executeCommand({
          type: 'PLACE_DOOR',
          x: hit.tile.x,
          y: hit.tile.y,
          dir: hit.edgeDir,
        });
      }
      return;
    }

    if (tool.type === 'place_fixture') {
      if (hit.tile) {
        executeCommand({
          type: 'PLACE_FIXTURE',
          kind: tool.kind,
          x: hit.tile.x,
          y: hit.tile.y,
          rotation: tool.rotation,
        });
      }
      return;
    }

    // Select mode: hit-test patients -> staff -> rooms -> tiles
    const sel = hitTestEntity(simRef.current, sx, sy, cameraRef.current);
    setSelection(sel);
    if (sel.kind !== 'none') {
      setDrawer('none');
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (panDragRef.current.active) {
      const dx = e.clientX - panDragRef.current.lastX;
      const dy = e.clientY - panDragRef.current.lastY;
      cameraRef.current.panX += dx;
      cameraRef.current.panY += dy;
      panDragRef.current.lastX = e.clientX;
      panDragRef.current.lastY = e.clientY;
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const hit = screenToTileAndEdge(
      sx,
      sy,
      cameraRef.current,
      simRef.current.width,
      simRef.current.height
    );
    hoverRef.current.tile = hit.tile;
    hoverRef.current.edgeDir = hit.edgeDir;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (panDragRef.current.active) {
      panDragRef.current.active = false;
      return;
    }

    if (tool.type === 'build_room' && hoverRef.current.dragStart && hoverRef.current.tile) {
      const s = hoverRef.current.dragStart;
      const t = hoverRef.current.tile;
      const x = Math.min(s.x, t.x);
      const y = Math.min(s.y, t.y);
      const w = Math.abs(t.x - s.x) + 1;
      const h = Math.abs(t.y - s.y) + 1;
      hoverRef.current.dragStart = null;

      const res = executeCommand({ type: 'BUILD_ROOM', kind: tool.kind, x, y, w, h });
      if (res.ok && res.createdId) {
        setSelection({ kind: 'room', id: res.createdId });
        setTool({ type: 'place_door' }); // Helpful flow: straight to placing door on new room!
      }
      return;
    }
    hoverRef.current.dragStart = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const oldZoom = cameraRef.current.zoom;
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    const newZoom = Math.max(0.58, Math.min(1.8, oldZoom * factor));
    // Zoom toward cursor
    cameraRef.current.panX = mx - ((mx - cameraRef.current.panX) * newZoom) / oldZoom;
    cameraRef.current.panY = my - ((my - cameraRef.current.panY) * newZoom) / oldZoom;
    cameraRef.current.zoom = newZoom;
    setCameraZoomDisplay(newZoom);
  };

  const adjustZoom = (factor: number) => {
    const cx = window.innerWidth * 0.5;
    const cy = window.innerHeight * 0.5;
    const oldZoom = cameraRef.current.zoom;
    const newZoom = Math.max(0.58, Math.min(1.8, oldZoom * factor));
    cameraRef.current.panX = cx - ((cx - cameraRef.current.panX) * newZoom) / oldZoom;
    cameraRef.current.panY = cy - ((cy - cameraRef.current.panY) * newZoom) / oldZoom;
    cameraRef.current.zoom = newZoom;
    setCameraZoomDisplay(newZoom);
  };

  const resetCamera = () => {
    cameraRef.current = createCenteredCamera(window.innerWidth, window.innerHeight);
    setCameraZoomDisplay(cameraRef.current.zoom);
  };

  if (screen === 'TITLE') {
    return (
      <>
        <TitleScreen
          savedGame={savedGame}
          defaultSeed={DEFAULT_SEED}
          onStartNew={startShiftWithSeed}
          onContinue={continueSavedShift}
          onReplaySeed={startShiftWithSeed}
        />
        {showSpritePreview && <DevSpritePreview onClose={() => setShowSpritePreview(false)} />}
      </>
    );
  }

  // Reference simVersion so React re-renders HUD panels reliably
  void simVersion;
  const state = simRef.current;
  const isCampaign = Boolean(state.campaign?.active);
  const showCampaignCertificate = Boolean(
    isCampaign &&
      state.campaign?.frozenResult &&
      (state.shiftEnded || showCertificateOverride) &&
      !state.bius.activeOperation
  );
  const showDailyClose = Boolean(
    isCampaign &&
      !showCampaignCertificate &&
      state.shiftEnded &&
      state.campaign?.dayClosed &&
      !state.bius.activeOperation
  );
  const showClassicShiftReport = Boolean(
    !isCampaign && state.shiftEnded && !state.bius.activeOperation
  );

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#DCE2D2]">
      {/* Full-viewport Isometric Canvas 2D */}
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        onContextMenu={(e) => e.preventDefault()}
        className={`block w-full h-full ${
          tool.type === 'select' ? 'cursor-default' : 'cursor-crosshair'
        }`}
      />

      {/* Top HUD & Visual PA / Weather Alerts */}
      <TopHud
        state={state}
        muted={muted}
        saveToast={saveToast}
        onSetSpeed={(speed: SimSpeed) => executeCommand({ type: 'SET_SPEED', speed }, true)}
        onToggleMute={handleToggleMute}
        onManualSave={() => persistAutosave(false)}
        onOpenTitle={() => {
          persistAutosave(true);
          setScreen('TITLE');
        }}
        onDispatchMop={() => executeCommand({ type: 'DISPATCH_MOP' })}
        onDismissAlert={(alertId) => executeCommand({ type: 'DISMISS_ALERT', alertId }, true)}
        onFocusAlertTarget={(actionType, targetId) => {
          if (actionType === 'focus_staff' && targetId) {
            setDrawer('none');
            setSelection({ kind: 'staff', id: targetId });
          } else if (actionType === 'focus_room' && targetId) {
            setDrawer('none');
            setSelection({ kind: 'room', id: targetId });
          } else if (actionType === 'open_bius') {
            setSelection({ kind: 'none' });
            setDrawer('bius');
          }
        }}
        onToggleAlertsDrawer={() => setDrawer((d) => (d === 'alerts' ? 'none' : 'alerts'))}
        onOpenBiusDrawer={() => setDrawer((d) => (d === 'bius' ? 'none' : 'bius'))}
        onOpenCertificate={() => setShowCertificateOverride(true)}
      />

      {/* Gentle Morning Onboarding Checklist */}
      {showOnboarding && !state.shiftEnded && !state.bius.activeOperation && (
        <OnboardingBrief state={state} onDismiss={() => setShowOnboarding(false)} />
      )}

      {/* Post-Operation BIUS Clinic Return Debrief Card */}
      {state.bius.lastReturnDebrief &&
        !state.bius.lastReturnDebrief.dismissed &&
        !state.bius.activeOperation && (
          <aside className="pointer-events-auto fixed left-4 bottom-24 z-30 w-96 max-w-[calc(100vw-2rem)] bg-[#F7F5EF]/98 backdrop-blur-sm border border-[#1D4E9E] rounded-xl shadow-lg p-4 space-y-2.5 text-xs">
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#DED9CC]">
              <div>
                <div className="font-display font-bold text-sm text-[#143672] flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-[#1D4E9E]" />
                  Taklimat Kepulangan BIUS · {state.bius.lastReturnDebrief.operationTitle}
                </div>
                <div className="text-[11px] text-[#5E6E78] mt-0.5">
                  Ketidakhadiran {state.bius.lastReturnDebrief.elapsedMinutes} minit selesai · Skuad kembali ke klinik
                </div>
              </div>
              <button
                onClick={() => executeCommand({ type: 'DISMISS_BIUS_DEBRIEF' }, true)}
                aria-label="Tutup taklimat kepulangan BIUS"
                className="p-1 text-[#5E6E78] hover:text-[#1A242B] rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px] bg-white border border-[#DED9CC] rounded-lg p-2.5">
              <div>
                <div className="text-[#5E6E78]">Giliran Menunggu</div>
                <div className="font-mono font-semibold tabular-nums text-[#1A242B]">
                  {state.bius.lastReturnDebrief.waitingBefore} → {state.bius.lastReturnDebrief.waitingAfter}
                </div>
              </div>
              <div>
                <div className="text-[#5E6E78]">Semasa Skuad Keluar</div>
                <div className="font-mono font-semibold tabular-nums text-[#1F6E61]">
                  {state.bius.lastReturnDebrief.completedDuringAbsence} selesai ·{' '}
                  <span className="text-[#B86512]">{state.bius.lastReturnDebrief.leftDuringAbsence} pulang</span>
                </div>
              </div>
              <div>
                <div className="text-[#5E6E78]">Ganjaran &amp; Bekalan PKD</div>
                <div className="font-mono font-semibold tabular-nums text-[#1F6E61]">
                  +RM {state.bius.lastReturnDebrief.pkdPayoutRm + state.bius.lastReturnDebrief.reimbursementRm}
                </div>
              </div>
              <div>
                <div className="text-[#5E6E78]">Pembaikan &amp; Lesu</div>
                <div className="font-mono font-semibold tabular-nums text-[#8E251B]">
                  -RM {state.bius.lastReturnDebrief.repairExpenseRm} · +{state.bius.lastReturnDebrief.fatigueAdded}%
                </div>
              </div>
            </div>

            {state.bius.lastReturnDebrief.coverageLostRooms.length > 0 && (
              <div className="text-[11px] text-[#6E4409]">
                <span className="font-semibold">Jurang liputan semasa operasi: </span>
                {state.bius.lastReturnDebrief.coverageLostRooms.map((g) => g.roomName).join(', ')}.
              </div>
            )}

            {state.bius.lastReturnDebrief.districtBenefitLabel && (
              <div className="text-[11px] text-[#154A41] font-semibold">
                Faedah Daerah Aktif: {state.bius.lastReturnDebrief.districtBenefitLabel}
              </div>
            )}
          </aside>
        )}

      {/* Right Contextual Inspector / Upgrades / Programs / Staff / Ledger / Alerts / BIUS Panel */}
      <InspectorPanel
        state={state}
        drawer={drawer}
        selection={selection}
        onClose={() => {
          setDrawer('none');
          setSelection({ kind: 'none' });
        }}
        onSelect={(sel) => {
          setDrawer('none');
          setSelection(sel);
        }}
        onSelectFixtureToPlace={(kind) => {
          hoverRef.current.dragStart = null;
          setDrawer('none');
          setSelection({ kind: 'none' });
          setTool({ type: 'place_fixture', kind, rotation: 0 });
        }}
        onOpenStaffDrawer={() => setDrawer('staff')}
        onCommand={(cmd) => executeCommand(cmd)}
      />

      {/* Bottom Build & Management Toolbar */}
      <BuildToolbar
        tool={tool}
        drawer={drawer}
        cash={state.cash}
        zoom={cameraZoomDisplay}
        biusReady={state.bius.qualified && !state.bius.facilityUnlocked}
        biusUnlocked={state.bius.facilityUnlocked}
        feedbackToast={feedbackToast}
        onSelectTool={(nextTool) => {
          hoverRef.current.dragStart = null;
          setTool(nextTool);
        }}
        onRotateFixture={handleRotateFixture}
        onToggleDrawer={(d) => setDrawer(d)}
        onZoomIn={() => adjustZoom(1.16)}
        onZoomOut={() => adjustZoom(0.86)}
        onResetCamera={resetCamera}
      />

      {/* Elevated Pixel-Art BIUS Tactical Operation Layer */}
      {state.bius.activeOperation && (
        <BiusTacticalView
          operation={state.bius.activeOperation}
          onCommand={(cmd) => executeCommand(cmd, true)}
        />
      )}

      {/* Kempen Lima Hari: Monday–Thursday Daily Close & Tomorrow Forecast Modal */}
      {showDailyClose && (
        <DailyCloseModal
          state={state}
          onStartNextDay={() => {
            setDrawer('none');
            executeCommand({ type: 'START_NEXT_DAY' });
          }}
          onOpenBiusPanel={() => setDrawer('bius')}
          onReturnTitle={() => {
            persistAutosave(true);
            setScreen('TITLE');
          }}
        />
      )}

      {/* Kempen Lima Hari: Friday Printable Certificate (or Failure Debrief) Modal */}
      {showCampaignCertificate && (
        <CampaignCertificateModal
          state={state}
          onSetCertificateName={(name) =>
            executeCommand({ type: 'SET_CERTIFICATE_NAME', name }, true)
          }
          onContinueSandbox={() => {
            setShowCertificateOverride(false);
            if (!state.sandboxMode) {
              executeCommand({ type: 'CONTINUE_SANDBOX' });
            }
          }}
          onStartNewCampaign={() =>
            startShiftWithSeed(Math.floor(Date.now() % 899999) + 100000, 'kempen_5_hari')
          }
          onReturnTitle={() => {
            setShowCertificateOverride(false);
            if (state.sandboxMode) {
              return;
            }
            persistAutosave(true);
            setScreen('TITLE');
          }}
        />
      )}

      {/* Classic Isnin Pagi / Kes Gabungan Shift Completion Report Modal */}
      {showClassicShiftReport && (
        <ShiftReportModal
          report={computeShiftReport(state)}
          seed={state.seed}
          onReplaySeed={() => startShiftWithSeed(state.seed, state.scenarioId)}
          onNewShift={() =>
            startShiftWithSeed(Math.floor(Date.now() % 899999) + 100000, state.scenarioId)
          }
          onContinueSandbox={() => executeCommand({ type: 'CONTINUE_SANDBOX' })}
        />
      )}

      {/* Development Sprite Preview (Clinic Characters + 12 BIUS! Monsters) */}
      {showSpritePreview && <DevSpritePreview onClose={() => setShowSpritePreview(false)} />}
    </div>
  );
}
