/**
 * Automated end-to-end verification for the three playable modes in BUMBUNG BIRU:
 *   1. Classic (Tutorial Isnin) — guided steps, RM 5,200 budget, 2nd consult room, Hujan Lebat mop, closing & persistent BIUS! unlock
 *   2. BIUS! (Tutorial Taktikal) — 3-round Hypertension encounter, clinic shield/barrier forecast update, debris clearing, Pak Cik Hamid evacuation, stabilisation & defeat anim event
 *   3. Survive The Week (Kempen Isnin–Jumaat) — deterministic Kod Permainan wave schedule, strict save isolation from tutorials, legacy save hydration
 */
import assert from 'node:assert/strict';
import {
  computeTurnForecast,
  createBiusTutorialOperation,
  endTacticalRound,
  getTacticalTile,
  moveTacticalUnit,
  performTacticalAction,
} from '../src/bius/tacticsEngine';
import {
  CLASSIC_TUTORIAL_SEED,
  CLASSIC_TUTORIAL_STARTING_CASH,
  createInitialClassicTracker,
  evaluateClassicCompletion,
  evaluateClassicTutorialStep,
  getPatientWaitingReasonBm,
} from '../src/sim/classicTutorial';
import { applyCommand, stepSimulation } from '../src/sim/engine';
import { createInitialClinicState, evaluateRoomReadiness } from '../src/sim/mapBuilder';
import {
  CLASSIC_TUTORIAL_STORAGE_KEY,
  loadClassicTutorialState,
  loadPlayerProfile,
  markBiusTutorialCompleted,
  markClassicTutorialCompleted,
  PLAYER_PROFILE_STORAGE_KEY,
  saveClassicTutorialState,
} from '../src/sim/profile';
import {
  AUTOSAVE_STORAGE_KEY,
  loadAutosaveFromStorage,
  saveAutosaveToStorage,
} from '../src/sim/saveLoad';

// Minimal in-memory localStorage polyfill for Node verification
class MemoryStorage {
  private store = new Map<string, string>();
  getItem(key: string): string | null {
    return this.store.has(key) ? this.store.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  clear(): void {
    this.store.clear();
  }
}

const memStorage = new MemoryStorage();
(globalThis as unknown as { localStorage: MemoryStorage; window: { localStorage: MemoryStorage } }).localStorage = memStorage;
(globalThis as unknown as { window: { localStorage: MemoryStorage } }).window = {
  localStorage: memStorage,
};

function runClassicTutorialVerification() {
  // 1. Fresh profile starts locked
  const initialProfile = loadPlayerProfile();
  assert.equal(initialProfile.classicCompleted, false, 'Fresh profile should keep BIUS! locked');

  // 2. Start Classic Tutorial with fixed seed & RM 5,200 budget
  const state = createInitialClinicState(CLASSIC_TUTORIAL_SEED, 'isnin_pagi', {
    tutorialMode: true,
  });
  assert.equal(state.tutorialMode, true, 'Classic tutorial should set tutorialMode=true');
  assert.equal(state.seed, CLASSIC_TUTORIAL_SEED, 'Classic tutorial should use fixed seed');
  assert.equal(
    state.cash,
    CLASSIC_TUTORIAL_STARTING_CASH,
    'Classic tutorial starting budget must be RM 5,200'
  );

  const tracker = createInitialClassicTracker();
  let step = evaluateClassicTutorialStep(state, tracker);
  assert.equal(step.id, 'speed_control', 'Step 1 should prompt speed/pause controls');
  assert.equal(step.uiHighlight, 'speed');

  // Toggle speed -> moves to inspect_daftar
  applyCommand(state, { type: 'SET_SPEED', speed: 2 });
  tracker.toggledSpeed = true;
  step = evaluateClassicTutorialStep(state, tracker);
  assert.equal(step.id, 'inspect_daftar', 'Step 2 should highlight Daftar room');
  assert.equal(step.highlightRoomId, 'room_1');

  // Advance simulation briefly so patients arrive and enter queue
  for (let i = 0; i < 400; i++) stepSimulation(state);
  assert.ok(state.patients.length >= 1, 'Patients should arrive during morning opening');
  const firstPatient = state.patients[0];
  const waitReason = getPatientWaitingReasonBm(state, firstPatient.id);
  assert.ok(waitReason.headline.length > 0 && waitReason.detail.length > 0);

  tracker.inspectedDaftar = true;
  step = evaluateClassicTutorialStep(state, tracker);
  assert.equal(step.id, 'follow_patient', 'Step 3 should ask player to inspect a patient');

  tracker.inspectedPatient = true;
  step = evaluateClassicTutorialStep(state, tracker);
  assert.equal(step.id, 'build_consult_room', 'Step 4 should guide building 2nd Bilik Rawatan');
  assert.equal(step.uiHighlight, 'build_room');

  // Build 2nd Bilik Rawatan at an open interior location (x=15, y=8, w=4, h=3)
  const buildRes = applyCommand(state, {
    type: 'BUILD_ROOM',
    kind: 'consultation',
    x: 15,
    y: 8,
    w: 4,
    h: 3,
  });
  assert.equal(buildRes.ok, true, `Build 2nd consultation room failed: ${buildRes.message}`);
  const room2Id = buildRes.createdId!;
  step = evaluateClassicTutorialStep(state, tracker);
  assert.equal(step.id, 'install_consult_door', 'Step 5 should guide installing door on 2nd consult room');
  assert.equal(step.uiHighlight, 'place_door');

  // Install door on west wall (x=15, y=9, dir='W' connecting into interior corridor x=14, y=9)
  const doorRes = applyCommand(state, {
    type: 'PLACE_DOOR',
    x: 15,
    y: 9,
    dir: 'W',
  });
  assert.equal(doorRes.ok, true, `Place door failed: ${doorRes.message}`);
  step = evaluateClassicTutorialStep(state, tracker);
  assert.equal(step.id, 'furnish_consult_room', 'Step 6 should guide furnishing desk & exam bed');
  assert.equal(step.uiHighlight, 'place_fixture');

  const deskRes = applyCommand(state, {
    type: 'PLACE_FIXTURE',
    kind: 'consultation_desk',
    x: 16,
    y: 8,
    rotation: 0,
  });
  assert.equal(deskRes.ok, true, `Place consultation desk failed: ${deskRes.message}`);
  const bedRes = applyCommand(state, {
    type: 'PLACE_FIXTURE',
    kind: 'exam_bed',
    x: 18,
    y: 9,
    rotation: 270,
  });
  assert.equal(bedRes.ok, true, `Place exam bed failed: ${bedRes.message}`);

  step = evaluateClassicTutorialStep(state, tracker);
  assert.equal(step.id, 'hire_and_staff_mo', 'Step 7 should guide hiring & assigning relief MO');
  assert.equal(step.uiHighlight, 'staff');

  const moCandidate = state.reliefRoster.find((c) => c.role === 'mo');
  assert.ok(moCandidate, 'Relief roster must contain a relief MO candidate (e.g., Dr. Nadia)');
  const hireRes = applyCommand(state, {
    type: 'HIRE_RELIEF',
    candidateId: moCandidate.id,
    assignRoomId: room2Id,
  });
  assert.equal(hireRes.ok, true, `Hire relief MO failed: ${hireRes.message}`);

  const room2 = state.rooms.find((r) => r.id === room2Id)!;
  assert.equal(
    evaluateRoomReadiness(state, room2).operational,
    true,
    '2nd consultation room must now be operational'
  );

  // Run simulation until Hujan Lebat floods tiles, verify clear_rain step + DISPATCH_MOP, then run to shift close
  let sawRainStep = false;
  let mopped = false;
  let guard = 0;
  while (!state.shiftEnded && guard < 15000) {
    stepSimulation(state);
    guard++;
    const curStep = evaluateClassicTutorialStep(state, tracker);
    if (curStep.id === 'clear_rain' && !mopped) {
      sawRainStep = true;
      assert.equal(curStep.highlightFloodedTiles, true);
      assert.equal(curStep.uiHighlight, 'mop');
      const mopRes = applyCommand(state, { type: 'DISPATCH_MOP' });
      assert.equal(mopRes.ok, true, `DISPATCH_MOP failed: ${mopRes.message}`);
      tracker.dispatchedMop = true;
      mopped = true;
    }
  }

  assert.equal(state.shiftEnded, true, 'Classic tutorial must reach shift closing');
  assert.equal(sawRainStep, true, 'Hujan Lebat rain-clearing practice step must trigger during Isnin shift');

  const completion = evaluateClassicCompletion(state);
  assert.equal(completion.servedOnePatient, true, 'Must serve at least 1 completed patient');
  assert.equal(completion.secondConsultOperational, true, '2nd consult room must stay operational');
  assert.equal(completion.clinicOperationalAtClose, true, 'Clinic must remain operational at closing');
  assert.equal(completion.allMet, true, 'All 3 Classic tutorial completion criteria must be met');

  // Persist unlock and verify survival across reloads
  const { newlyUnlocked, profile } = markClassicTutorialCompleted();
  assert.equal(newlyUnlocked, true, 'First completion should report newlyUnlocked=true');
  assert.equal(profile.classicCompleted, true);
  assert.equal(
    loadPlayerProfile().classicCompleted,
    true,
    'BIUS! unlock must persist in bumbung_biru_player_profile_v1'
  );

  console.log(
    `[PASS] Classic Tutorial: completed=${completion.completedVisitsCount} visits, cash=RM ${state.cash}, rainPractice=${sawRainStep}, BIUS! unlocked=${profile.classicCompleted}`
  );
}

function runBiusTutorialVerification() {
  const op = createBiusTutorialOperation('verify_bius_tut');
  assert.equal(op.operationId, 'op_tutorial_bius');
  assert.equal(op.maxRounds, 3);
  assert.equal(op.kaiju.id, 'hypertension');
  assert.equal(op.units.length, 3);

  // Round 1: verify clinic threatened in initial forecast
  const f1Before = computeTurnForecast(op);
  const clinicHitsBefore = f1Before.steps.flatMap((s) => s.buildingHits).filter((b) => !b.blocked);
  assert.ok(clinicHitsBefore.length >= 1, 'Round 1 forecast must show threatened clinic tiles');

  // Move Dr. Nadia to (3,5) and shield (3,6); move Encik Razak to (4,5) or shield (4,6) via barrier
  assert.equal(moveTacticalUnit(op, 'tut_mo', 3, 5).ok, true, 'Dr. Nadia should move to (3,5)');
  assert.equal(
    performTacticalAction(op, 'tut_mo', 3, 6).ok,
    true,
    'Dr. Nadia should shield clinic tile (3,6)'
  );
  // Encik Razak moves to (5,4)? Wait (5,4) is longkang; move to (4,5) -> place barrier at (4,4) bridge to block column x=4!
  assert.equal(moveTacticalUnit(op, 'tut_general', 4, 5).ok, true, 'Encik Razak should move to (4,5)');
  assert.equal(
    performTacticalAction(op, 'tut_general', 4, 4).ok,
    true,
    'Encik Razak should place barrier on bridge (4,4) blocking column 4 shockwave'
  );

  const f1After = computeTurnForecast(op);
  const clinicHitsAfter = f1After.steps.flatMap((s) => s.buildingHits).filter((b) => !b.blocked);
  assert.equal(
    clinicHitsAfter.length,
    0,
    'Forecast must update immediately to show 0 unblocked clinic hits after shield + barrier'
  );

  const r1End = endTacticalRound(op);
  assert.equal(r1End.ok, true);
  assert.equal(op.round, 2, 'Should advance to Round 2');
  const intactAfterR1 = op.tiles.filter((t) => (t.buildingHp ?? 0) === 2).length;
  assert.equal(intactAfterR1, 3, 'All 3 clinic tiles must remain at full HP after Round 1');

  // Round 2: verify debris at (7,6) exists, clear with Encik Razak, then escort Pak Cik Hamid to (8,6)
  assert.equal(getTacticalTile(op, 7, 6)?.debris, true, 'Debris at (7,6) must block evacuation route');
  assert.equal(
    moveTacticalUnit(op, 'tut_general', 7, 5).ok,
    true,
    'Encik Razak must be able to reach (7,5) adjacent to debris (7,6)'
  );
  assert.equal(
    performTacticalAction(op, 'tut_general', 7, 6).ok,
    true,
    'Encik Razak must clear debris at (7,6)'
  );
  assert.equal(getTacticalTile(op, 7, 6)?.debris, false, 'Debris at (7,6) should now be cleared');

  // Jururawat Aina escorts Pak Cik Hamid at (6,6) -> advances 2 tiles straight to Zon Selamat (8,6)
  assert.equal(
    performTacticalAction(op, 'tut_nurse', 6, 6).ok,
    true,
    'Jururawat Aina should escort Pak Cik Hamid'
  );
  assert.equal(op.evacuatedCount, 1, 'Pak Cik Hamid must reach Zon Selamat (8,6)');

  // Protect clinic again in Round 2 (Dr. Nadia shields (3,6))
  assert.equal(performTacticalAction(op, 'tut_mo', 3, 6).ok, true);
  const r2End = endTacticalRound(op);
  assert.equal(r2End.ok, true);
  assert.equal(op.round, 3, 'Should advance to Round 3');

  // Round 3: Stabilise Hypertension (target = 2) -> Dr. Nadia moves to (2,3) & hits Hypertension at (3,2) (+1), Jururawat Aina activates pad (4,5) (+1)
  assert.equal(moveTacticalUnit(op, 'tut_mo', 2, 3).ok, true, 'Dr. Nadia should move to (2,3)');
  assert.equal(
    performTacticalAction(op, 'tut_mo', 3, 2).ok,
    true,
    'Dr. Nadia should strike Hypertension to stabilise & deflect'
  );
  if (op.status === 'active') {
    assert.equal(moveTacticalUnit(op, 'tut_nurse', 4, 5).ok, true, 'Jururawat Aina moves to pad (4,5)');
    assert.equal(
      performTacticalAction(op, 'tut_nurse', 4, 5).ok,
      true,
      'Jururawat Aina activates stabiliser pad (4,5)'
    );
  }

  // Check victory triggered cleanly with defeat animation event (frames 7-8)
  if (op.status === 'active') {
    endTacticalRound(op);
  }
  assert.equal(op.status, 'victory', 'BIUS! Tutorial must finish in victory');
  assert.equal(op.kaijuDefeated, true, 'kaijuDefeated must be true for defeat frames 7-8');
  assert.equal(
    op.lastAnimEvent?.kind,
    'monster_defeated',
    'Rules engine must emit monster_defeated animation event'
  );

  const profAfterBius = markBiusTutorialCompleted();
  assert.equal(profAfterBius.biusTutorialCompleted, true);
  assert.equal(profAfterBius.classicCompleted, true);

  console.log(
    `[PASS] BIUS! Tutorial Taktikal: status=${op.status}, evacuated=${op.evacuatedCount}/1, stab=${op.stabilisationProgress}/${op.stabilisationTarget}, kaijuDefeated=${op.kaijuDefeated}`
  );
}

function runSaveIsolationAndCampaignChecks() {
  // 1. Save an active Survive The Week campaign
  const campA = createInitialClinicState(202604, 'kempen_5_hari');
  campA.cash = 4123;
  assert.equal(saveAutosaveToStorage(campA), true);
  const rawBefore = memStorage.getItem(AUTOSAVE_STORAGE_KEY);
  assert.ok(rawBefore, 'Campaign autosave should exist');

  // 2. Start & save Classic Tutorial — must go ONLY to CLASSIC_TUTORIAL_STORAGE_KEY
  const tutState = createInitialClinicState(CLASSIC_TUTORIAL_SEED, 'isnin_pagi', {
    tutorialMode: true,
  });
  tutState.cash = 4999;
  assert.equal(saveClassicTutorialState(tutState), true);
  assert.ok(memStorage.getItem(CLASSIC_TUTORIAL_STORAGE_KEY), 'Classic tutorial save should exist');

  // Verify campaign autosave is byte-for-byte untouched!
  const rawAfter = memStorage.getItem(AUTOSAVE_STORAGE_KEY);
  assert.equal(rawAfter, rawBefore, 'Starting/saving Classic Tutorial must NOT overwrite campaign save');

  const loadedCamp = loadAutosaveFromStorage();
  assert.ok(loadedCamp);
  assert.equal(loadedCamp.state.scenarioId, 'kempen_5_hari');
  assert.equal(loadedCamp.state.cash, 4123);

  const loadedTut = loadClassicTutorialState();
  assert.ok(loadedTut);
  assert.equal(loadedTut.state.tutorialMode, true);
  assert.equal(loadedTut.state.cash, 4999);

  // 3. Deterministic Kod Permainan wave schedule check
  const campB = createInitialClinicState(202604, 'kempen_5_hari');
  assert.deepEqual(
    campA.campaign!.incidents.map((i) => ({
      w: i.waveNumber,
      m: i.monsterId,
      d: i.alertDay,
      t: i.alertMinuteOfDay,
    })),
    campB.campaign!.incidents.map((i) => ({
      w: i.waveNumber,
      m: i.monsterId,
      d: i.alertDay,
      t: i.alertMinuteOfDay,
    })),
    'Identical Kod Permainan must produce identical 5-day monster wave schedules'
  );

  // 4. Legacy Isnin Pagi save hydration check (no campaign, no tutorialMode)
  const legacyState = createInitialClinicState(112233, 'isnin_pagi');
  const legacyPayload = {
    saveVersion: 1,
    savedAtIso: new Date().toISOString(),
    state: legacyState,
  };
  delete (legacyPayload.state as unknown as Record<string, unknown>).tutorialMode;
  delete (legacyPayload.state as unknown as Record<string, unknown>).campaign;
  memStorage.setItem(AUTOSAVE_STORAGE_KEY, JSON.stringify(legacyPayload));
  const hydratedLegacy = loadAutosaveFromStorage();
  assert.ok(hydratedLegacy, 'Legacy save must still hydrate cleanly');
  assert.equal(hydratedLegacy.state.scenarioId, 'isnin_pagi');
  assert.equal(hydratedLegacy.state.seed, 112233);

  // 5. Player profile remains intact after starting new campaign or loading legacy saves
  assert.ok(memStorage.getItem(PLAYER_PROFILE_STORAGE_KEY));
  assert.equal(loadPlayerProfile().classicCompleted, true);

  console.log(
    '[PASS] Save Isolation & Determinism: campaign autosave untouched, legacy save hydrated, Kod Permainan deterministic, profile persisted'
  );
}

runClassicTutorialVerification();
runBiusTutorialVerification();
runSaveIsolationAndCampaignChecks();
console.log('ALL MODE VERIFICATION CHECKS PASSED!');
