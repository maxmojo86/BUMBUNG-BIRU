import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Shield, X } from 'lucide-react';
import {
  createDeployMusicDirective,
  createDirectLoopDirective,
  createReturnMusicDirective,
  getClinicLoopForSimState,
  getDestinationLoopForScreen,
  getTitleLoop,
} from './audio/musicRouting';
import { ClinicSoundEngine, loadAudioSettings } from './audio/soundEngine';
import { onBiusArtLoaded, preloadBiusTacticalArt } from './bius/biusArtAtlas';
import { deriveKerahBiusState } from './bius/deploymentControl';
import { onMonsterSpritesLoaded, preloadMonsterSpriteSheets } from './bius/monsterSpriteCache';
import {
  createBiusTutorialOperation,
  endTacticalRound,
  moveTacticalUnit,
  performTacticalAction,
  undoTacticalUnitMove,
} from './bius/tacticsEngine';
import { TacticalOperationState } from './bius/types';
import { BiusTacticalView } from './components/BiusTacticalView';
import { BuildToolbar, DockSheetMode, DrawerMode } from './components/BuildToolbar';
import { CampaignCertificateModal } from './components/CampaignCertificateModal';
import { ClinicDialogueOverlay } from './components/ClinicDialogueOverlay';
import { ClassicTutorialGuide } from './components/ClassicTutorialGuide';
import { DailyCloseModal } from './components/DailyCloseModal';
import { DevSpritePreview } from './components/DevSpritePreview';
import { InspectorPanel } from './components/InspectorPanel';
import {
  BiusSquadPickerModal,
  KerahBiusControl,
  useKerahBiusPlacement,
} from './components/KerahBiusControl';
import { OnboardingBrief } from './components/OnboardingBrief';
import { PatientRecordsPage } from './components/PatientRecordsPage';
import { ShiftReportModal } from './components/ShiftReportModal';
import { TitleModeId, TitleScreen } from './components/TitleScreen';
import { TopHud } from './components/TopHud';
import {
  applyPlayerAddressChoice,
  buildDialogueCanvasVisuals,
  createInitialDialogueRuntime,
  dismissPlayerAddress,
  forceTriggerConversation,
  loadAmbientBanterPreference,
  openPlayerAddressDialog,
  saveAmbientBanterPreference,
  stepDialogueRuntime,
} from './dialogue/dialogueEngine';
import type {
  ActivePlayerAddressSession,
  ConversationEncounterType,
  DialogueCanvasVisuals,
  DialogueRuntimeState,
} from './dialogue/types';
import {
  Camera,
  ClinicTutorialOverlay,
  HoverState,
  hitTestEntity,
  renderClinicCanvas,
  screenToTileAndEdge,
  SelectionState,
  ToolMode,
} from './render/isoRenderer';
import { resetAnimationTrackers } from './render/characterSprites';
import { onPropSpritesLoaded, preloadPropSpriteSheets } from './render/propSpriteCache';
import { spriteAtlasCache } from './render/spriteCache';
import {
  CLASSIC_TUTORIAL_SEED,
  ClassicTutorialTracker,
  createInitialClassicTracker,
  evaluateClassicCompletion,
  evaluateClassicTutorialStep,
} from './sim/classicTutorial';
import { FIXED_DT_MS, TICKS_PER_GAME_MINUTE } from './sim/data';
import { applyCommand, computeShiftReport, stepSimulation } from './sim/engine';
import { createInitialClinicState } from './sim/mapBuilder';
import {
  loadClassicTutorialState,
  loadPlayerProfile,
  markBiusTutorialCompleted,
  markClassicTutorialCompleted,
  PlayerProfile,
  saveClassicTutorialState,
  updateTutorialProgressNote,
} from './sim/profile';
import { loadAutosaveFromStorage, saveAutosaveToStorage } from './sim/saveLoad';
import { Rotation, SavePayload, ScenarioId, SimCommand, SimSpeed, SimState } from './sim/types';
import { deriveVisualTheme } from './ui/theme';
import {
  ClassicGestureCallbacks,
  createClassicGestureState,
  handleClassicPointerCancel,
  handleClassicPointerDown,
  handleClassicPointerMove,
  handleClassicPointerUp,
  normalizePointerKind,
  resetClassicGestureState,
  safeReleasePointerCapture,
  safeSetPointerCapture,
  supportsPointerEvents,
  zoomCameraAtPoint,
} from './ui/canvasGestures';

type AppScreen = 'TITLE' | 'RECORDS' | 'PLAYING' | 'BIUS_TUTORIAL';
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
  const [titleSelectedMode, setTitleSelectedMode] = useState<TitleModeId>(() =>
    loadAutosaveFromStorage() ? 'survive' : 'classic'
  );
  const [savedClassicTutorial, setSavedClassicTutorial] = useState<SavePayload | null>(() =>
    loadClassicTutorialState()
  );
  const [profile, setProfile] = useState<PlayerProfile>(() => loadPlayerProfile());
  const [standaloneBiusOp, setStandaloneBiusOp] = useState<TacticalOperationState | null>(null);
  const [classicTracker, setClassicTracker] = useState<ClassicTutorialTracker>(() =>
    createInitialClassicTracker()
  );
  const [simVersion, setSimVersion] = useState(0); // triggers React HUD sync
  const [tool, setTool] = useState<ToolMode>({ type: 'select' });
  const [drawer, setDrawer] = useState<DrawerMode>('none');
  const [activeSheet, setActiveSheet] = useState<DockSheetMode>('none');
  const [selection, setSelection] = useState<SelectionState>({ kind: 'none' });
  const [muted, setMuted] = useState<boolean>(() => loadAudioSettings().muted);
  const [musicVolume, setMusicVolume] = useState<number>(() => loadAudioSettings().musicVolume);
  const [showOnboarding, setShowOnboarding] = useState(true);
  const [showCertificateOverride, setShowCertificateOverride] = useState(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<{ text: string; ok: boolean } | null>(null);
  const [cameraZoomDisplay, setCameraZoomDisplay] = useState(1);
  const [selectedBiusSquadIds, setSelectedBiusSquadIds] = useState<string[]>([]);
  const [squadPickerIncidentId, setSquadPickerIncidentId] = useState<string | null>(null);
  const [squadPickerError, setSquadPickerError] = useState<string | null>(null);
  const [isDeployingBius, setIsDeployingBius] = useState(false);
  const deployingBiusRef = useRef(false);
  const kerahBiusPlacement = useKerahBiusPlacement();
  const [showSpritePreview, setShowSpritePreview] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('preview') === 'sprites';
  });
  const [ambientBanterEnabled, setAmbientBanterEnabled] = useState<boolean>(() =>
    loadAmbientBanterPreference()
  );
  const ambientBanterRef = useRef<boolean>(ambientBanterEnabled);
  ambientBanterRef.current = ambientBanterEnabled;
  const [showDevDialogueBar, setShowDevDialogueBar] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('dev') === 'dialogue';
  });
  const dialogueRuntimeRef = useRef<DialogueRuntimeState>(createInitialDialogueRuntime());
  const lastDialogueVisualsRef = useRef<DialogueCanvasVisuals>({
    actorOverrides: {},
    activeBubble: null,
  });
  const [dialogueOverlaySession, setDialogueOverlaySession] =
    useState<ActivePlayerAddressSession | null>(null);
  const lastOverlaySigRef = useRef<string>('');

  const syncDialogueOverlay = useCallback(() => {
    const pa = dialogueRuntimeRef.current.activePlayerAddress;
    const sig = pa ? `${pa.eventId}:${pa.phase}:${pa.selectedChoiceId ?? ''}` : '';
    if (sig !== lastOverlaySigRef.current) {
      lastOverlaySigRef.current = sig;
      setDialogueOverlaySession(pa ? { ...pa } : null);
    }
  }, []);

  const resetDialogueRuntime = useCallback(() => {
    dialogueRuntimeRef.current = createInitialDialogueRuntime();
    lastDialogueVisualsRef.current = { actorOverrides: {}, activeBubble: null };
    lastOverlaySigRef.current = '';
    setDialogueOverlaySession(null);
  }, []);

  const simRef = useRef<SimState>(createInitialClinicState(DEFAULT_SEED, 'kempen_5_hari'));
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraRef = useRef<Camera>(
    createCenteredCamera(
      typeof window !== 'undefined' ? window.innerWidth : 1440,
      typeof window !== 'undefined' ? window.innerHeight : 900
    )
  );
  const hoverRef = useRef<HoverState>({ tile: null, edgeDir: 'S', dragStart: null });
  const gestureRef = useRef(createClassicGestureState());
  const viewportSizeRef = useRef<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 1440,
    h: typeof window !== 'undefined' ? window.innerHeight : 900,
  });
  const toolRef = useRef<ToolMode>(tool);
  toolRef.current = tool;
  const activeSheetRef = useRef<DockSheetMode>(activeSheet);
  activeSheetRef.current = activeSheet;
  const drawerRef = useRef<DrawerMode>(drawer);
  drawerRef.current = drawer;
  const squadPickerRef = useRef<string | null>(squadPickerIncidentId);
  squadPickerRef.current = squadPickerIncidentId;
  const showOnboardingRef = useRef<boolean>(showOnboarding);
  showOnboardingRef.current = showOnboarding;
  const keysHeldRef = useRef<Set<string>>(new Set());
  const soundRef = useRef<ClinicSoundEngine | null>(null);
  const lastProcessedCueIdRef = useRef<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [biusUnlockPulseKey, setBiusUnlockPulseKey] = useState(0);
  const prevBiusUnlockRef = useRef<{ runKey: string; unlocked: boolean }>({
    runKey: '',
    unlocked: false,
  });
  const tutorialOverlayRef = useRef<ClinicTutorialOverlay | null>(null);
  const classicEarlyTutorialRef = useRef<boolean>(false);
  const recordedClassicUnlockForTickRef = useRef<string | null>(null);

  // Initialize Web Audio sound + music engine, first-tap unlock listeners, and sprite sheets once
  useEffect(() => {
    const initialAudio = loadAudioSettings();
    const engine = new ClinicSoundEngine(initialAudio);
    soundRef.current = engine;

    // Queue Title Screen loop directly (no cue on initial load); starts immediately on first gesture
    const initialSave = loadAutosaveFromStorage();
    engine.applyMusicDirective(createDirectLoopDirective(getTitleLoop(initialSave), 0.35));

    const handleFirstInteraction = () => {
      soundRef.current?.unlock();
    };
    window.addEventListener('pointerdown', handleFirstInteraction, { capture: true, passive: true });
    window.addEventListener('touchstart', handleFirstInteraction, { capture: true, passive: true });
    window.addEventListener('keydown', handleFirstInteraction, { capture: true });

    spriteAtlasCache.loadAll(() => setSimVersion((v) => v + 1));
    preloadPropSpriteSheets();
    const unsubProps = onPropSpritesLoaded(() => setSimVersion((v) => v + 1));
    preloadMonsterSpriteSheets();
    const unsubMonsters = onMonsterSpritesLoaded(() => setSimVersion((v) => v + 1));
    preloadBiusTacticalArt();
    const unsubBiusArt = onBiusArtLoaded(() => setSimVersion((v) => v + 1));
    return () => {
      window.removeEventListener('pointerdown', handleFirstInteraction, { capture: true });
      window.removeEventListener('touchstart', handleFirstInteraction, { capture: true });
      window.removeEventListener('keydown', handleFirstInteraction, { capture: true });
      unsubProps();
      unsubMonsters();
      unsubBiusArt();
      engine.dispose();
    };
  }, []);

  const showFeedback = useCallback((text: string, ok: boolean) => {
    setFeedbackToast({ text, ok });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setFeedbackToast(null), 3200);
  }, []);

  const persistAutosave = useCallback((silent = true) => {
    // Strict save isolation: Classic Tutorial saves to its own slot and NEVER overwrites Survive The Week!
    if (simRef.current.tutorialMode) {
      const ok = saveClassicTutorialState(simRef.current);
      if (ok) {
        setSavedClassicTutorial(loadClassicTutorialState());
        if (!silent) {
          setSaveToast('Tutorial Disimpan');
          window.setTimeout(() => setSaveToast(null), 2200);
        }
      }
      return;
    }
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
      const departingOpMusicSet = simRef.current.bius.activeOperation?.musicSet ?? 'main';
      const res = applyCommand(simRef.current, cmd);
      if (simRef.current.tutorialMode && res.ok) {
        if (cmd.type === 'SET_SPEED') {
          setClassicTracker((prev) => (prev.toggledSpeed ? prev : { ...prev, toggledSpeed: true }));
        } else if (cmd.type === 'DISPATCH_MOP') {
          setClassicTracker((prev) =>
            prev.dispatchedMop ? prev : { ...prev, dispatchedMop: true }
          );
        }
      }
      setSimVersion((v) => v + 1);
      if (!silentToast && res.message) {
        showFeedback(res.message, res.ok);
      }

      // Music transitions triggered strictly on confirmed deployment, return, or new campaign day
      if (res.ok) {
        if (cmd.type === 'DEPLOY_BIUS_OPERATION') {
          const opSet = simRef.current.bius.activeOperation?.musicSet ?? 'main';
          soundRef.current?.applyMusicDirective(createDeployMusicDirective(opSet));
        } else if (cmd.type === 'APPLY_BIUS_RESULT') {
          const clinicLoop = getClinicLoopForSimState(simRef.current);
          soundRef.current?.applyMusicDirective(
            createReturnMusicDirective(departingOpMusicSet, clinicLoop)
          );
        } else if (cmd.type === 'START_NEXT_DAY') {
          const nextClinicLoop = getClinicLoopForSimState(simRef.current);
          soundRef.current?.applyMusicDirective(createDirectLoopDirective(nextClinicLoop, 0.65));
        }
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
    resetDialogueRuntime();
    simRef.current = createInitialClinicState(seed, scenarioId);
    prevBiusUnlockRef.current = {
      runKey: `${seed}_${scenarioId}`,
      unlocked: false,
    };
    setBiusUnlockPulseKey(0);
    lastProcessedCueIdRef.current = null;
    setTool({ type: 'select' });
    setDrawer('none');
    setActiveSheet('none');
    setSelection({ kind: 'none' });
    setSelectedBiusSquadIds([]);
    setSquadPickerIncidentId(null);
    setSquadPickerError(null);
    setIsDeployingBius(false);
    deployingBiusRef.current = false;
    setShowOnboarding(true);
    setShowCertificateOverride(false);
    cameraRef.current = createCenteredCamera(window.innerWidth, window.innerHeight);
    setCameraZoomDisplay(cameraRef.current.zoom);
    setScreen('PLAYING');
    setSimVersion((v) => v + 1);
    saveAutosaveToStorage(simRef.current);
    const saved = loadAutosaveFromStorage();
    setSavedGame(saved);
    soundRef.current?.applyMusicDirective(
      createDirectLoopDirective(getDestinationLoopForScreen('PLAYING', simRef.current, saved), 0.45)
    );
  }, []);

  const continueSavedShift = useCallback(() => {
    soundRef.current?.unlock();
    const loaded = loadAutosaveFromStorage();
    if (!loaded) return;
    resetAnimationTrackers(loaded.state);
    resetDialogueRuntime();
    simRef.current = loaded.state;
    prevBiusUnlockRef.current = {
      runKey: `${loaded.state.seed}_${loaded.state.scenarioId}`,
      unlocked: Boolean(loaded.state.bius.facilityUnlocked),
    };
    setBiusUnlockPulseKey(0);
    const cues = loaded.state.soundCues;
    lastProcessedCueIdRef.current = cues.length > 0 ? cues[cues.length - 1].id : null;
    setTool({ type: 'select' });
    setDrawer('none');
    setActiveSheet('none');
    setSelection({ kind: 'none' });
    setSelectedBiusSquadIds([]);
    setSquadPickerIncidentId(null);
    setSquadPickerError(null);
    setIsDeployingBius(false);
    deployingBiusRef.current = false;
    setShowOnboarding(false);
    setShowCertificateOverride(false);
    cameraRef.current = createCenteredCamera(window.innerWidth, window.innerHeight);
    setCameraZoomDisplay(cameraRef.current.zoom);
    setScreen('PLAYING');
    setSimVersion((v) => v + 1);
    // Save/resume starts the destination loop directly (no spurious deployment cue)
    soundRef.current?.applyMusicDirective(
      createDirectLoopDirective(
        getDestinationLoopForScreen('PLAYING', loaded.state, loaded),
        0.45
      )
    );
  }, []);

  const startClassicTutorial = useCallback(() => {
    soundRef.current?.unlock();
    resetAnimationTrackers();
    resetDialogueRuntime();
    simRef.current = createInitialClinicState(CLASSIC_TUTORIAL_SEED, 'isnin_pagi', {
      tutorialMode: true,
    });
    prevBiusUnlockRef.current = {
      runKey: `classic_tut_${CLASSIC_TUTORIAL_SEED}`,
      unlocked: false,
    };
    recordedClassicUnlockForTickRef.current = null;
    setBiusUnlockPulseKey(0);
    setClassicTracker(createInitialClassicTracker());
    lastProcessedCueIdRef.current = null;
    setTool({ type: 'select' });
    setDrawer('none');
    setActiveSheet('none');
    setSelection({ kind: 'none' });
    setShowOnboarding(false);
    setShowCertificateOverride(false);
    cameraRef.current = createCenteredCamera(window.innerWidth, window.innerHeight);
    setCameraZoomDisplay(cameraRef.current.zoom);
    setScreen('PLAYING');
    setSimVersion((v) => v + 1);
    // Save ONLY to isolated tutorial slot so any active campaign autosave remains untouched
    saveClassicTutorialState(simRef.current);
    setSavedClassicTutorial(loadClassicTutorialState());
    soundRef.current?.applyMusicDirective(createDirectLoopDirective('classic_main', 0.45));
  }, []);

  const continueClassicTutorial = useCallback(() => {
    soundRef.current?.unlock();
    const loaded = loadClassicTutorialState();
    if (!loaded) {
      startClassicTutorial();
      return;
    }
    loaded.state.tutorialMode = true;
    resetAnimationTrackers(loaded.state);
    resetDialogueRuntime();
    simRef.current = loaded.state;
    prevBiusUnlockRef.current = {
      runKey: `classic_tut_${loaded.state.seed}`,
      unlocked: false,
    };
    recordedClassicUnlockForTickRef.current = null;
    setBiusUnlockPulseKey(0);
    setClassicTracker(createInitialClassicTracker());
    const cues = loaded.state.soundCues;
    lastProcessedCueIdRef.current = cues.length > 0 ? cues[cues.length - 1].id : null;
    setTool({ type: 'select' });
    setDrawer('none');
    setActiveSheet('none');
    setSelection({ kind: 'none' });
    setShowOnboarding(false);
    setShowCertificateOverride(false);
    cameraRef.current = createCenteredCamera(window.innerWidth, window.innerHeight);
    setCameraZoomDisplay(cameraRef.current.zoom);
    setScreen('PLAYING');
    setSimVersion((v) => v + 1);
    soundRef.current?.applyMusicDirective(createDirectLoopDirective('classic_main', 0.45));
  }, [startClassicTutorial]);

  const startBiusTutorial = useCallback(() => {
    soundRef.current?.unlock();
    const comingFromClassic =
      (screen === 'TITLE' && getTitleLoop(savedGame) === 'classic_main') ||
      (screen === 'PLAYING' && !simRef.current.bius.activeOperation);
    const op = createBiusTutorialOperation(`tut_bius_${Date.now()}`);
    setStandaloneBiusOp(op);
    setScreen('BIUS_TUTORIAL');
    if (comingFromClassic) {
      soundRef.current?.applyMusicDirective(createDeployMusicDirective('main'));
    } else {
      soundRef.current?.applyMusicDirective(createDirectLoopDirective('bius_main', 0.35));
    }
  }, [screen, savedGame]);

  const returnFromBiusTutorialToTitle = useCallback(() => {
    soundRef.current?.unlock();
    const titleLoop = getTitleLoop(savedGame);
    setStandaloneBiusOp(null);
    setScreen('TITLE');
    if (titleLoop === 'classic_main') {
      soundRef.current?.applyMusicDirective(createReturnMusicDirective('main', 'classic_main'));
    } else {
      soundRef.current?.applyMusicDirective(createDirectLoopDirective('bius_main', 0.35));
    }
  }, [savedGame]);

  const returnFromClinicToTitle = useCallback(() => {
    resetDialogueRuntime();
    setSquadPickerIncidentId(null);
    setSquadPickerError(null);
    setIsDeployingBius(false);
    deployingBiusRef.current = false;
    persistAutosave(true);
    const latestSaved = loadAutosaveFromStorage();
    setSavedGame(latestSaved);
    setScreen('TITLE');
    soundRef.current?.applyMusicDirective(
      createDirectLoopDirective(getTitleLoop(latestSaved), 0.5)
    );
  }, [persistAutosave, resetDialogueRuntime]);

  const handleDeployBiusOperation = useCallback(
    (cmd: Extract<SimCommand, { type: 'DEPLOY_BIUS_OPERATION' }>) => {
      if (deployingBiusRef.current || simRef.current.bius.activeOperation) {
        return;
      }
      deployingBiusRef.current = true;
      setIsDeployingBius(true);
      setSquadPickerError(null);
      try {
        const res = executeCommand(cmd);
        if (res.ok) {
          setSquadPickerIncidentId(null);
          setSquadPickerError(null);
          setDrawer('none');
          setActiveSheet('none');
        } else {
          setSquadPickerError(res.message || 'Pengerahan BIUS tidak dapat diteruskan.');
        }
      } finally {
        deployingBiusRef.current = false;
        setIsDeployingBius(false);
      }
    },
    [executeCommand]
  );

  const handlePressKerahBius = useCallback(() => {
    const live = deriveKerahBiusState(
      simRef.current,
      selectedBiusSquadIds,
      deployingBiusRef.current
    );
    if (!live.canClick || !live.activeIncident) return;
    if (live.hasValidSquad) {
      handleDeployBiusOperation({
        type: 'DEPLOY_BIUS_OPERATION',
        operationId: 'op_campaign_wave',
        incidentId: live.activeIncident.incidentId,
        staffIds: live.validSelectedStaffIds,
      });
      return;
    }
    setSquadPickerError(null);
    setActiveSheet('none');
    setSquadPickerIncidentId(live.activeIncident.incidentId);
  }, [selectedBiusSquadIds, handleDeployBiusOperation]);

  const handleBiusTutorialCommand = useCallback(
    (cmd: SimCommand): { ok: boolean; message: string } => {
      soundRef.current?.unlock();
      if (!standaloneBiusOp) {
        return { ok: false, message: 'Tiada sesi tutorial BIUS! aktif.' };
      }
      // Clone operation state cleanly for React immutability
      const nextOp: TacticalOperationState = JSON.parse(JSON.stringify(standaloneBiusOp));
      let result: { ok: boolean; message: string } = { ok: false, message: '' };

      if (cmd.type === 'BIUS_TACTICAL_MOVE') {
        result = moveTacticalUnit(nextOp, cmd.unitId, cmd.x, cmd.y);
      } else if (cmd.type === 'BIUS_TACTICAL_UNDO_MOVE') {
        result = undoTacticalUnitMove(nextOp, cmd.unitId);
      } else if (cmd.type === 'BIUS_TACTICAL_ACTION') {
        result = performTacticalAction(nextOp, cmd.unitId, cmd.targetX, cmd.targetY);
      } else if (cmd.type === 'BIUS_END_ROUND') {
        const roundRes = endTacticalRound(nextOp);
        result = { ok: roundRes.ok, message: roundRes.message };
      }

      if (result.ok) {
        setStandaloneBiusOp(nextOp);
        updateTutorialProgressNote({ biusLastRoundReached: nextOp.round });
        if (nextOp.status === 'victory') {
          const updated = markBiusTutorialCompleted();
          setProfile(updated);
          soundRef.current?.playCue('bius_victory');
        } else if (cmd.type === 'BIUS_TACTICAL_ACTION') {
          soundRef.current?.playCue('bius_action');
        } else if (cmd.type === 'BIUS_END_ROUND') {
          soundRef.current?.playCue('pa_chime');
        } else {
          soundRef.current?.playCue('build');
        }
      }
      return result;
    },
    [standaloneBiusOp]
  );

  const handleToggleMute = useCallback(() => {
    soundRef.current?.unlock();
    setMuted((prev) => {
      const next = !prev;
      soundRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handleChangeMusicVolume = useCallback((volume: number) => {
    soundRef.current?.unlock();
    soundRef.current?.setMusicVolume(volume);
    setMusicVolume(volume);
  }, []);

  const handleToggleAmbientBanter = useCallback(() => {
    setAmbientBanterEnabled((prev) => {
      const next = !prev;
      saveAmbientBanterPreference(next);
      if (!next) {
        dialogueRuntimeRef.current.activeAmbient = null;
      }
      return next;
    });
  }, []);

  const getPrefersReducedMotion = useCallback(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const handleAcceptDialogueInvite = useCallback(() => {
    if (openPlayerAddressDialog(dialogueRuntimeRef.current)) {
      syncDialogueOverlay();
      setSimVersion((v) => v + 1);
    }
  }, [syncDialogueOverlay]);

  const handleDismissDialogue = useCallback(() => {
    if (dismissPlayerAddress(dialogueRuntimeRef.current, getPrefersReducedMotion())) {
      syncDialogueOverlay();
      setSimVersion((v) => v + 1);
    }
  }, [getPrefersReducedMotion, syncDialogueOverlay]);

  const handleSelectDialogueChoice = useCallback(
    (choiceId: string) => {
      const res = applyPlayerAddressChoice(simRef.current, dialogueRuntimeRef.current, choiceId);
      if (res.applied) {
        persistAutosave(true);
      }
      syncDialogueOverlay();
      setSimVersion((v) => v + 1);
    },
    [persistAutosave, syncDialogueOverlay]
  );

  const handleForceDevConversation = useCallback(
    (type: ConversationEncounterType, scriptId?: string) => {
      const res = forceTriggerConversation(simRef.current, dialogueRuntimeRef.current, type, {
        scriptId,
        prefersReducedMotion: getPrefersReducedMotion(),
      });
      syncDialogueOverlay();
      setSimVersion((v) => v + 1);
      return res;
    },
    [getPrefersReducedMotion, syncDialogueOverlay]
  );

  // Development-only window helper to test all 5 conversation types & reply branches directly
  useEffect(() => {
    if (!import.meta.env.DEV || typeof window === 'undefined') return;
    (window as unknown as Record<string, unknown>).__BUMBUNG_DIALOGUE_DEV__ = {
      trigger: (type: ConversationEncounterType, scriptId?: string) =>
        handleForceDevConversation(type, scriptId),
      accept: handleAcceptDialogueInvite,
      dismiss: handleDismissDialogue,
      choose: handleSelectDialogueChoice,
      getState: () => ({
        runtime: dialogueRuntimeRef.current,
        persistent: simRef.current.dialogue,
        speed: simRef.current.speed,
      }),
    };
    return () => {
      delete (window as unknown as Record<string, unknown>).__BUMBUNG_DIALOGUE_DEV__;
    };
  }, [
    handleForceDevConversation,
    handleAcceptDialogueInvite,
    handleDismissDialogue,
    handleSelectDialogueChoice,
  ]);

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
      if (import.meta.env.DEV && e.shiftKey && key === 'c') {
        e.preventDefault();
        setShowDevDialogueBar((v) => !v);
        return;
      }
      if (key === ' ') {
        if (dialogueRuntimeRef.current.activePlayerAddress?.phase === 'open') {
          return;
        }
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
        if (dialogueRuntimeRef.current.activePlayerAddress) {
          handleDismissDialogue();
          return;
        }
        hoverRef.current.dragStart = null;
        setTool({ type: 'select' });
        setActiveSheet('none');
        setDrawer('none');
        setSelection({ kind: 'none' });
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
  }, [screen, executeCommand, handleRotateFixture, handleDismissDialogue]);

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

      // Advance fixed-step simulation strictly according to sim speed (0, 1, 2, 4).
      // Freeze clinic clock completely while a BIUS tactical board OR player-address reply sheet is open
      // (transient UI pause gate — never mutates state.speed!).
      const state = simRef.current;
      const dialoguePaused = dialogueRuntimeRef.current.activePlayerAddress?.phase === 'open';
      let waveStatusChanged = false;
      if (state.speed > 0 && !state.shiftEnded && !state.bius.activeOperation && !dialoguePaused) {
        const prevWaveSig = state.campaign?.active
          ? state.campaign.incidents.map((i) => i.status).join(',')
          : '';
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
            if (state.tutorialMode) {
              saveClassicTutorialState(state);
              setSavedClassicTutorial(loadClassicTutorialState());
            } else {
              saveAutosaveToStorage(state);
              setSavedGame(loadAutosaveFromStorage());
            }
            break;
          }
        }
        if (stepped && state.campaign?.active) {
          const nextWaveSig = state.campaign.incidents.map((i) => i.status).join(',');
          if (nextWaveSig !== prevWaveSig) {
            waveStatusChanged = true;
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

        // Periodic autosave every 30 in-game minutes (respecting save isolation)
        if (state.tick - lastAutosaveTick >= 30 * TICKS_PER_GAME_MINUTE) {
          lastAutosaveTick = state.tick;
          if (state.tutorialMode) {
            saveClassicTutorialState(state);
          } else {
            saveAutosaveToStorage(state);
          }
        }
      } else {
        accumulator = 0;
      }

      // Sync ambient rain audio with simulation weather
      soundRef.current?.setRainIntensity(state.weather.rainIntensity);

      // Step ambient & rare player-address conversation presentation runtime (wall-clock, non-blocking)
      const canvas = canvasRef.current;
      const rect = canvas?.getBoundingClientRect();
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      stepDialogueRuntime(state, dialogueRuntimeRef.current, dtMs, {
        ambientEnabled: ambientBanterRef.current,
        viewport: rect
          ? { camera: cameraRef.current, width: rect.width, height: rect.height }
          : null,
        quiet: {
          toolIsSelect: toolRef.current.type === 'select',
          isDragging:
            hoverRef.current.dragStart !== null || gestureRef.current.activePointers.size > 0,
          drawerOpen: drawerRef.current !== 'none',
          sheetOpen: activeSheetRef.current !== 'none',
          modalOpen: showOnboardingRef.current || state.shiftEnded,
          hasUrgentAlert: state.alerts.some((a) => !a.dismissed && a.severity === 'urgent'),
          hasFlood: state.tiles.some((t) => t.flooded),
          isEarlyTutorial: classicEarlyTutorialRef.current,
          squadPickerOpen: squadPickerRef.current !== null,
          prefersReducedMotion,
        },
      });
      syncDialogueOverlay();
      const dialogueVisuals = buildDialogueCanvasVisuals(state, dialogueRuntimeRef.current);
      lastDialogueVisualsRef.current = dialogueVisuals;

      // Sync React HUD ~5 times/sec or immediately when a wave changes status or shift ends
      if (now - lastUiSyncTime >= 200 || state.shiftEnded || waveStatusChanged) {
        lastUiSyncTime = now;
        setSimVersion((v) => v + 1);
      }

      // Render Isometric Canvas 2D
      if (canvas && rect) {
        const dpr = window.devicePixelRatio || 1;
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
            now / 1000,
            tutorialOverlayRef.current,
            dialogueVisuals
          );
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [screen, tool, selection, syncDialogueOverlay]);

  const executeCommandRef = useRef(executeCommand);
  executeCommandRef.current = executeCommand;

  // Build stable callbacks for the shared Classic canvas gesture state machine
  const getGestureCallbacks = useCallback((): ClassicGestureCallbacks => {
    const updateHoverAt = (sx: number, sy: number) => {
      const hit = screenToTileAndEdge(
        sx,
        sy,
        cameraRef.current,
        simRef.current.width,
        simRef.current.height
      );
      hoverRef.current.tile = hit.tile;
      hoverRef.current.edgeDir = hit.edgeDir;
      return hit;
    };

    return {
      getToolType: () => toolRef.current.type,
      onUpdateHover: (sx, sy) => {
        updateHoverAt(sx, sy);
      },
      onStartRoomDrag: (sx, sy) => {
        const hit = updateHoverAt(sx, sy);
        hoverRef.current.dragStart = hit.tile ? { ...hit.tile } : null;
      },
      onCancelRoomDrag: () => {
        hoverRef.current.dragStart = null;
      },
      onCommitRoomDrag: (sx, sy) => {
        const curTool = toolRef.current;
        const hit = updateHoverAt(sx, sy);
        const start = hoverRef.current.dragStart;
        const end = hit.tile ?? hoverRef.current.tile;
        hoverRef.current.dragStart = null;

        if (curTool.type === 'build_room' && start && end) {
          const x = Math.min(start.x, end.x);
          const y = Math.min(start.y, end.y);
          const w = Math.abs(end.x - start.x) + 1;
          const h = Math.abs(end.y - start.y) + 1;

          const res = executeCommandRef.current({
            type: 'BUILD_ROOM',
            kind: curTool.kind,
            x,
            y,
            w,
            h,
          });
          if (res.ok && res.createdId) {
            setSelection({ kind: 'room', id: res.createdId });
            setTool({ type: 'place_door' }); // Helpful flow: straight to placing door on new room!
          }
        }
      },
      onCommitTapAction: (sx, sy) => {
        const curTool = toolRef.current;
        const hit = updateHoverAt(sx, sy);

        if (curTool.type === 'place_door') {
          if (hit.tile) {
            executeCommandRef.current({
              type: 'PLACE_DOOR',
              x: hit.tile.x,
              y: hit.tile.y,
              dir: hit.edgeDir,
            });
          }
          return;
        }

        if (curTool.type === 'place_fixture') {
          if (hit.tile) {
            executeCommandRef.current({
              type: 'PLACE_FIXTURE',
              kind: curTool.kind,
              x: hit.tile.x,
              y: hit.tile.y,
              rotation: curTool.rotation,
            });
          }
          return;
        }

        // Select mode: hit-test patients -> staff -> rooms -> tiles
        const sel = hitTestEntity(
          simRef.current,
          sx,
          sy,
          cameraRef.current,
          lastDialogueVisualsRef.current
        );
        setSelection(sel);
        if (simRef.current.tutorialMode) {
          if (sel.kind === 'room' && sel.id === 'room_1') {
            setClassicTracker((prev) =>
              prev.inspectedDaftar ? prev : { ...prev, inspectedDaftar: true }
            );
          } else if (sel.kind === 'patient') {
            setClassicTracker((prev) =>
              prev.inspectedPatient ? prev : { ...prev, inspectedPatient: true }
            );
          }
        }
        if (sel.kind !== 'none') {
          setDrawer('none');
          setActiveSheet('none');
        } else if (activeSheetRef.current !== 'none') {
          setActiveSheet('none');
        }
      },
      onPanBy: (dx, dy) => {
        cameraRef.current.panX += dx;
        cameraRef.current.panY += dy;
      },
      onPinchZoom: (factor, midX, midY, panDx, panDy) => {
        const panned = {
          panX: cameraRef.current.panX + panDx,
          panY: cameraRef.current.panY + panDy,
          zoom: cameraRef.current.zoom,
        };
        const nextCam = zoomCameraAtPoint(panned, panned.zoom * factor, midX, midY, 0.58, 1.8);
        cameraRef.current = nextCam;
        setCameraZoomDisplay(nextCam.zoom);
      },
    };
  }, []);

  // Reset unfinished gesture / room-drag state when changing tool, leaving PLAYING, or unmounting
  useEffect(() => {
    hoverRef.current.dragStart = null;
    resetClassicGestureState(gestureRef.current);
    return () => {
      hoverRef.current.dragStart = null;
      resetClassicGestureState(gestureRef.current);
    };
  }, [screen, tool.type]);

  // Keep clinic camera smoothly centered across mobile portrait <-> landscape rotations
  useEffect(() => {
    if (screen !== 'PLAYING') return;
    viewportSizeRef.current = { w: window.innerWidth, h: window.innerHeight };

    const handleViewportResize = () => {
      const nextW = window.innerWidth;
      const nextH = window.innerHeight;
      const prev = viewportSizeRef.current;
      if (nextW !== prev.w || nextH !== prev.h) {
        cameraRef.current.panX += (nextW - prev.w) * 0.5;
        cameraRef.current.panY += (nextH - prev.h) * 0.5;
        viewportSizeRef.current = { w: nextW, h: nextH };
      }
      hoverRef.current.dragStart = null;
      resetClassicGestureState(gestureRef.current);
    };

    window.addEventListener('resize', handleViewportResize);
    window.addEventListener('orientationchange', handleViewportResize);
    return () => {
      window.removeEventListener('resize', handleViewportResize);
      window.removeEventListener('orientationchange', handleViewportResize);
    };
  }, [screen]);

  // Legacy Touch Events fallback ONLY for older/in-app browsers without PointerEvent
  useEffect(() => {
    if (screen !== 'PLAYING' || supportsPointerEvents()) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cb = getGestureCallbacks();

    const getLocal = (t: Touch) => {
      const rect = canvas.getBoundingClientRect();
      return { sx: t.clientX - rect.left, sy: t.clientY - rect.top };
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
      soundRef.current?.unlock();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        const { sx, sy } = getLocal(t);
        handleClassicPointerDown(
          gestureRef.current,
          { pointerId: t.identifier, pointerType: 'touch', button: 0, sx, sy },
          cb
        );
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        const { sx, sy } = getLocal(t);
        handleClassicPointerMove(
          gestureRef.current,
          { pointerId: t.identifier, pointerType: 'touch', sx, sy },
          cb
        );
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        const { sx, sy } = getLocal(t);
        handleClassicPointerUp(
          gestureRef.current,
          { pointerId: t.identifier, sx, sy },
          cb
        );
      }
    };

    const onTouchCancel = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        handleClassicPointerCancel(gestureRef.current, t.identifier, cb);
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
      hoverRef.current.dragStart = null;
      resetClassicGestureState(gestureRef.current);
    };
  }, [screen, getGestureCallbacks]);

  // Standard Pointer Events handlers for Classic canvas (mouse, touch, pen)
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!supportsPointerEvents()) return;
    soundRef.current?.unlock();
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const pointerType = normalizePointerKind(e.pointerType);

    if (pointerType !== 'mouse') {
      e.preventDefault();
    }

    const cb = getGestureCallbacks();
    const { shouldCapture } = handleClassicPointerDown(
      gestureRef.current,
      {
        pointerId: e.pointerId,
        pointerType,
        button: e.button,
        sx,
        sy,
      },
      cb
    );
    if (shouldCapture) {
      safeSetPointerCapture(e.currentTarget, e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!supportsPointerEvents()) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const pointerType = normalizePointerKind(e.pointerType);

    handleClassicPointerMove(
      gestureRef.current,
      {
        pointerId: e.pointerId,
        pointerType,
        sx,
        sy,
      },
      getGestureCallbacks()
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!supportsPointerEvents()) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    handleClassicPointerUp(
      gestureRef.current,
      {
        pointerId: e.pointerId,
        sx,
        sy,
      },
      getGestureCallbacks()
    );
    safeReleasePointerCapture(e.currentTarget, e.pointerId);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!supportsPointerEvents()) return;
    handleClassicPointerCancel(gestureRef.current, e.pointerId, getGestureCallbacks());
    safeReleasePointerCapture(e.currentTarget, e.pointerId);
  };

  const handleLostPointerCapture = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!supportsPointerEvents()) return;
    // Only triggers cleanup if capture was lost unexpectedly before pointerup removed pointerId
    handleClassicPointerCancel(gestureRef.current, e.pointerId, getGestureCallbacks());
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    const nextCam = zoomCameraAtPoint(
      cameraRef.current,
      cameraRef.current.zoom * factor,
      mx,
      my,
      0.58,
      1.8
    );
    cameraRef.current = nextCam;
    setCameraZoomDisplay(nextCam.zoom);
  };

  const adjustZoom = (factor: number) => {
    const cx = window.innerWidth * 0.5;
    const cy = window.innerHeight * 0.5;
    const nextCam = zoomCameraAtPoint(
      cameraRef.current,
      cameraRef.current.zoom * factor,
      cx,
      cy,
      0.58,
      1.8
    );
    cameraRef.current = nextCam;
    setCameraZoomDisplay(nextCam.zoom);
  };

  const resetCamera = () => {
    cameraRef.current = createCenteredCamera(window.innerWidth, window.innerHeight);
    setCameraZoomDisplay(cameraRef.current.zoom);
  };

  const currentSimState = simRef.current;
  const currentRunKey = `${currentSimState.seed}_${currentSimState.scenarioId}`;
  const isBiusUnlockedNow = Boolean(currentSimState.bius.facilityUnlocked);

  // Detect live Classic -> BIUS facility purchase transition to trigger cyan roof sweep + Unit BIUS pulse
  useEffect(() => {
    if (screen !== 'PLAYING') return;
    const prev = prevBiusUnlockRef.current;
    if (prev.runKey === currentRunKey && !prev.unlocked && isBiusUnlockedNow) {
      setBiusUnlockPulseKey((k) => k + 1);
    }
    prevBiusUnlockRef.current = { runKey: currentRunKey, unlocked: isBiusUnlockedNow };
  }, [screen, currentRunKey, isBiusUnlockedNow, simVersion]);

  // Persist Classic tutorial completion -> unlocks BIUS! Tutorial Taktikal permanently on profile
  useEffect(() => {
    if (screen !== 'PLAYING') return;
    const st = simRef.current;
    if (!st.tutorialMode || !st.shiftEnded) return;
    const completion = evaluateClassicCompletion(st);
    const key = `${st.seed}_${st.tick}`;
    if (completion.allMet && recordedClassicUnlockForTickRef.current !== key) {
      recordedClassicUnlockForTickRef.current = key;
      const res = markClassicTutorialCompleted();
      setProfile(res.profile);
    }
  }, [screen, simVersion]);

  if (screen === 'RECORDS') {
    return <PatientRecordsPage onBack={() => setScreen('TITLE')} />;
  }

  if (screen === 'TITLE') {
    return (
      <>
        <TitleScreen
          savedGame={savedGame}
          savedClassicTutorial={savedClassicTutorial}
          profile={profile}
          defaultSeed={DEFAULT_SEED}
          selectedMode={titleSelectedMode}
          onSelectMode={setTitleSelectedMode}
          onOpenPatientRecords={() => setScreen('RECORDS')}
          onStartClassicTutorial={startClassicTutorial}
          onContinueClassicTutorial={continueClassicTutorial}
          onStartBiusTutorial={startBiusTutorial}
          onStartNewCampaign={(seed) => startShiftWithSeed(seed, 'kempen_5_hari')}
          onContinueCampaign={continueSavedShift}
          onReplayCampaignSeed={(seed) => startShiftWithSeed(seed, 'kempen_5_hari')}
          muted={muted}
          musicVolume={musicVolume}
          onToggleMute={handleToggleMute}
          onChangeMusicVolume={handleChangeMusicVolume}
        />
        {showSpritePreview && <DevSpritePreview onClose={() => setShowSpritePreview(false)} />}
      </>
    );
  }

  if (screen === 'BIUS_TUTORIAL' && standaloneBiusOp) {
    return (
      <BiusTacticalView
        operation={standaloneBiusOp}
        onCommand={handleBiusTutorialCommand}
        onReplayTutorial={startBiusTutorial}
        onReturnTitle={returnFromBiusTutorialToTitle}
        muted={muted}
        musicVolume={musicVolume}
        onToggleMute={handleToggleMute}
        onChangeMusicVolume={handleChangeMusicVolume}
      />
    );
  }

  // Reference simVersion so React re-renders HUD panels reliably
  void simVersion;
  const state = simRef.current;
  const visualTheme = deriveVisualTheme(state.bius.facilityUnlocked);

  const isClassicTutorial = Boolean(state.tutorialMode);
  const classicStepView = isClassicTutorial
    ? evaluateClassicTutorialStep(state, classicTracker)
    : null;
  tutorialOverlayRef.current = classicStepView
    ? {
        highlightRoomId: classicStepView.highlightRoomId,
        highlightFloodedTiles: classicStepView.highlightFloodedTiles,
      }
    : null;
  classicEarlyTutorialRef.current = Boolean(
    isClassicTutorial && classicStepView && classicStepView.stepNumber <= 3
  );
  const classicCompletion = isClassicTutorial ? evaluateClassicCompletion(state) : null;

  const isCampaign = Boolean(state.campaign?.active);
  const kerahBiusDerived = deriveKerahBiusState(state, selectedBiusSquadIds, isDeployingBius);
  const showBottomKerahBiusBar = Boolean(
    isCampaign &&
      kerahBiusPlacement === 'bottom' &&
      !state.bius.activeOperation &&
      !state.shiftEnded
  );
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
    <div
      data-ui-theme={visualTheme}
      className="relative w-screen game-shell overflow-hidden overscroll-none bg-[#DCE2D2]"
    >
      {/* Full-viewport Isometric Canvas 2D */}
      <canvas
        ref={canvasRef}
        data-testid="classic-clinic-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onLostPointerCapture={handleLostPointerCapture}
        onWheel={handleWheel}
        onContextMenu={(e) => e.preventDefault()}
        className={`block w-full h-full touch-none select-none game-surface ${
          tool.type === 'select' ? 'cursor-default' : 'cursor-crosshair'
        }`}
      />

      {/* Top HUD & Visual PA / Weather Alerts */}
      <TopHud
        state={state}
        theme={visualTheme}
        biusUnlockPulseKey={biusUnlockPulseKey}
        tutorialHighlight={classicStepView?.uiHighlight ?? 'none'}
        kerahBiusPlacement={kerahBiusPlacement}
        kerahBiusDerived={kerahBiusDerived}
        muted={muted}
        musicVolume={musicVolume}
        ambientBanterEnabled={ambientBanterEnabled}
        saveToast={saveToast}
        onSetSpeed={(speed: SimSpeed) => executeCommand({ type: 'SET_SPEED', speed }, true)}
        onToggleMute={handleToggleMute}
        onToggleAmbientBanter={handleToggleAmbientBanter}
        onChangeMusicVolume={handleChangeMusicVolume}
        onManualSave={() => persistAutosave(false)}
        onOpenTitle={returnFromClinicToTitle}
        onDispatchMop={() => executeCommand({ type: 'DISPATCH_MOP' })}
        onDismissAlert={(alertId) => executeCommand({ type: 'DISMISS_ALERT', alertId }, true)}
        onFocusAlertTarget={(actionType, targetId) => {
          setActiveSheet('none');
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
        onToggleAlertsDrawer={() => {
          setActiveSheet('none');
          setDrawer((d) => (d === 'alerts' ? 'none' : 'alerts'));
        }}
        onOpenProgramsDrawer={() => {
          setActiveSheet('none');
          setDrawer((d) => (d === 'programs' ? 'none' : 'programs'));
        }}
        onOpenBiusDrawer={() => {
          setActiveSheet('none');
          setDrawer((d) => (d === 'bius' ? 'none' : 'bius'));
        }}
        onPressKerahBius={handlePressKerahBius}
        onOpenCertificate={() => setShowCertificateOverride(true)}
      />

      {/* Classic Guided Monday Tutorial Overlay OR Gentle Morning Onboarding Checklist */}
      {isClassicTutorial && classicStepView && !state.shiftEnded && !state.bius.activeOperation ? (
        <ClassicTutorialGuide
          stepView={classicStepView}
          offsetForUrgentBanner={
            state.tiles.some((t) => t.flooded) ||
            state.alerts.some((a) => !a.dismissed)
          }
        />
      ) : (
        showOnboarding &&
        !state.shiftEnded &&
        !state.bius.activeOperation && (
          <OnboardingBrief state={state} onDismiss={() => setShowOnboarding(false)} />
        )
      )}

      {/* Post-Operation BIUS Clinic Return Debrief Card */}
      {state.bius.lastReturnDebrief &&
        !state.bius.lastReturnDebrief.dismissed &&
        !state.bius.activeOperation && (
          <aside
            className="pointer-events-auto fixed left-4 z-30 w-96 max-w-[calc(100vw-2rem)] bg-[#F7F5EF]/98 backdrop-blur-sm border border-[#1D4E9E] rounded-xl shadow-lg p-4 space-y-2.5 text-xs"
            style={{
              bottom: showBottomKerahBiusBar
                ? 'calc(9rem + env(safe-area-inset-bottom))'
                : 'calc(5.5rem + env(safe-area-inset-bottom))',
            }}
          >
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
                type="button"
                onClick={() => executeCommand({ type: 'DISMISS_BIUS_DEBRIEF' }, true)}
                aria-label="Tutup taklimat kepulangan BIUS"
                className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center text-[#5E6E78] hover:text-[#1A242B] rounded cursor-pointer shrink-0"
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
        theme={visualTheme}
        state={state}
        drawer={drawer}
        selection={selection}
        selectedBiusSquadIds={selectedBiusSquadIds}
        isDeployingBius={isDeployingBius}
        reserveBottomBiusBar={showBottomKerahBiusBar}
        onChangeSelectedBiusSquadIds={setSelectedBiusSquadIds}
        onDeployBiusOperation={handleDeployBiusOperation}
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

      {/* Rare Player-Address Conversation Invitation & Reply Sheet */}
      {!state.bius.activeOperation && !state.shiftEnded && (
        <ClinicDialogueOverlay
          session={dialogueOverlaySession}
          theme={visualTheme}
          reserveBottomBiusBar={showBottomKerahBiusBar}
          onAcceptInvite={handleAcceptDialogueInvite}
          onDismiss={handleDismissDialogue}
          onSelectChoice={handleSelectDialogueChoice}
        />
      )}

      {/* Dev-Only Conversation Trigger Strip (?dev=dialogue or Shift+C in DEV) */}
      {import.meta.env.DEV && showDevDialogueBar && !state.bius.activeOperation && (
        <div
          data-testid="dev-dialogue-bar"
          className="fixed left-2 top-16 z-50 bg-[#0F1B28]/95 text-[#E2EEF9] border border-[#38BDF8]/50 rounded-xl p-2 shadow-xl text-[11px] space-y-1.5 max-w-[260px]"
        >
          <div className="flex items-center justify-between gap-2 font-bold text-[#7DD3FC]">
            <span>DEV: Uji Perbualan Klinik</span>
            <button
              type="button"
              onClick={() => setShowDevDialogueBar(false)}
              className="p-0.5 hover:text-white cursor-pointer"
              aria-label="Tutup panel dev perbualan"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {(
              [
                ['staff_staff', 'Staf↔Staf'],
                ['patient_patient', 'Pesakit↔Pesakit'],
                ['staff_patient', 'Staf↔Pesakit'],
                ['player_staff', 'Staf→Pemain'],
                ['player_patient', 'Pesakit→Pemain'],
              ] as const
            ).map(([t, lbl]) => (
              <button
                key={t}
                type="button"
                onClick={() => handleForceDevConversation(t)}
                className="px-2 py-1 rounded bg-[#1A334D] hover:bg-[#244A6E] text-left font-semibold cursor-pointer"
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Mobile & Tablet Portrait: Fixed Full-Width Kerah BIUS Action Area above Bottom Controls */}
      {showBottomKerahBiusBar && (
        <KerahBiusControl
          variant="bottom"
          theme={visualTheme}
          derived={kerahBiusDerived}
          onPressKerah={handlePressKerahBius}
          onOpenWaveDrawer={() => {
            setActiveSheet('none');
            setDrawer((d) => (d === 'bius' ? 'none' : 'bius'));
          }}
        />
      )}

      {/* Bottom Build & Management Toolbar */}
      <BuildToolbar
        theme={visualTheme}
        biusUnlockPulseKey={biusUnlockPulseKey}
        tutorialHighlight={classicStepView?.uiHighlight ?? 'none'}
        tool={tool}
        drawer={drawer}
        activeSheet={activeSheet}
        cash={state.cash}
        zoom={cameraZoomDisplay}
        biusReady={state.bius.qualified && !state.bius.facilityUnlocked}
        biusUnlocked={state.bius.facilityUnlocked}
        activeWaveCount={kerahBiusDerived.activeIncidents.length}
        reserveBottomBiusBar={showBottomKerahBiusBar}
        feedbackToast={feedbackToast}
        onSelectTool={(nextTool) => {
          hoverRef.current.dragStart = null;
          setTool(nextTool);
          if (nextTool.type !== 'select') {
            setDrawer('none');
            setSelection({ kind: 'none' });
          }
        }}
        onRotateFixture={handleRotateFixture}
        onToggleDrawer={(d) => {
          setActiveSheet('none');
          setDrawer(d);
        }}
        onChangeSheet={(sheet) => {
          setActiveSheet(sheet);
          if (sheet !== 'none') {
            setDrawer('none');
            setSelection({ kind: 'none' });
          }
        }}
        onZoomIn={() => adjustZoom(1.16)}
        onZoomOut={() => adjustZoom(0.86)}
        onResetCamera={resetCamera}
      />

      {/* Compact BIUS Squad Picker Modal (opened when Kerah BIUS is pressed without 3 preselected valid staff) */}
      {squadPickerIncidentId && !state.bius.activeOperation && !state.shiftEnded && (
        <BiusSquadPickerModal
          theme={visualTheme}
          state={state}
          incidentId={squadPickerIncidentId}
          selectedStaffIds={selectedBiusSquadIds}
          isDeploying={isDeployingBius}
          errorMessage={squadPickerError}
          onChangeSelectedStaffIds={(nextIds) => {
            setSelectedBiusSquadIds(nextIds);
            if (squadPickerError && !squadPickerError.includes('tamat')) {
              setSquadPickerError(null);
            }
          }}
          onConfirmDeploy={(incId, staffIds) =>
            handleDeployBiusOperation({
              type: 'DEPLOY_BIUS_OPERATION',
              operationId: 'op_campaign_wave',
              incidentId: incId,
              staffIds,
            })
          }
          onClose={() => {
            setSquadPickerIncidentId(null);
            setSquadPickerError(null);
          }}
        />
      )}

      {/* Elevated Pixel-Art BIUS Tactical Operation Layer */}
      {state.bius.activeOperation && (
        <BiusTacticalView
          operation={state.bius.activeOperation}
          onCommand={(cmd) => executeCommand(cmd, true)}
          muted={muted}
          musicVolume={musicVolume}
          onToggleMute={handleToggleMute}
          onChangeMusicVolume={handleChangeMusicVolume}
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
          onReturnTitle={returnFromClinicToTitle}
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
            returnFromClinicToTitle();
          }}
        />
      )}

      {/* Classic Isnin Pagi / Tutorial Isnin / Kes Gabungan Shift Completion Report Modal */}
      {showClassicShiftReport && (
        <ShiftReportModal
          report={computeShiftReport(state)}
          seed={state.seed}
          tutorialCompletion={classicCompletion}
          onReplaySeed={() =>
            isClassicTutorial
              ? startClassicTutorial()
              : startShiftWithSeed(state.seed, state.scenarioId)
          }
          onNewShift={() =>
            isClassicTutorial
              ? startClassicTutorial()
              : startShiftWithSeed(Math.floor(Date.now() % 899999) + 100000, state.scenarioId)
          }
          onContinueSandbox={() => executeCommand({ type: 'CONTINUE_SANDBOX' })}
          onReturnTitle={returnFromClinicToTitle}
          onStartBiusTutorial={
            isClassicTutorial && classicCompletion?.allMet ? startBiusTutorial : undefined
          }
        />
      )}

      {/* Development Sprite Preview (Clinic Characters + 12 BIUS! Monsters) */}
      {showSpritePreview && <DevSpritePreview onClose={() => setShowSpritePreview(false)} />}
    </div>
  );
}
