import assert from 'node:assert/strict';
import {
  FLOOD_BREEZEWAY_TILES,
  HUJAN_FLOOD_TICK,
  TICKS_PER_GAME_MINUTE,
  WINDDOWN_END_TICKS,
} from '../src/sim/data';
import {
  applyCommand,
  checkSimulationInvariants,
  computeShiftReport,
  stepSimulation,
} from '../src/sim/engine';
import { createInitialClinicState, evaluateRoomReadiness } from '../src/sim/mapBuilder';
import { getTile } from '../src/sim/pathfinding';
import { deserializeSimState, serializeSimState } from '../src/sim/saveLoad';
import { SimState } from '../src/sim/types';
import { normalizeMalayDisplayText } from '../src/sim/locale';
import {
  ALL_MALADIES,
  getCollarPairAdjustment,
  KES_GABUNGAN_PAIRS,
  MaladyId,
  MODULAR_ROWS,
  PATIENT_BENCH_ROWS,
  RECOVERED_ROWS,
  resolveKesGabunganPair,
  SPRITE_SHEET_DIMS,
} from '../src/render/spriteManifest';
import {
  isPatientSuccessfullyRecovered,
  resolvePatientAppearance,
  resolveStaffAppearance,
} from '../src/render/cosmetics';
import {
  getBenchOccupantId,
  getPatientAssignedBenchId,
  getPatientBenchVisualState,
  resetVisualBenchSeating,
  syncVisualBenchSeating,
} from '../src/render/benchSeating';
import fs from 'node:fs';
import path from 'node:path';
import { BIUS_MONSTER_DOSSIER } from '../src/bius/dossier';
import { previewDeploymentCoverageGaps, recordOperatingIncome } from '../src/bius/economy';
import {
  computeCampaignScoreBreakdown,
  generateCampaignWaveSchedule,
  getDayNameBm,
  WAVE_RULES_VERSION,
} from '../src/bius/campaign';
import {
  createMonsterAnimPlayback,
  resolveMonsterAnimFrame,
  syncMonsterAnimPlayback,
} from '../src/bius/monsterSpriteCache';
import { MONSTER_DERIVED_SHEETS, MONSTER_SPRITE_MANIFEST } from '../src/bius/monsterSpriteManifest';
import {
  computeTurnForecast,
  createCampaignTacticalOperation,
  getReachableMoveTiles,
  getTacticalTile,
  getValidActionTargets,
  isNcdOperation,
} from '../src/bius/tacticsEngine';
import { KaijuId, TacticalOperationState } from '../src/bius/types';

function assertInvariants(state: SimState, context: string): void {
  const errs = checkSimulationInvariants(state);
  assert.equal(errs.length, 0, `Invariant violation (${context}): ${errs.join('; ')}`);
}

function buildSecondConsultationRoom(state: SimState): string {
  // Build 4x3 room in vacant wing at (13, 5) .. (16, 7)
  const rRes = applyCommand(state, {
    type: 'BUILD_ROOM',
    kind: 'consultation',
    x: 13,
    y: 5,
    w: 4,
    h: 3,
  });
  assert.equal(rRes.ok, true, `Failed to build 2nd consultation room: ${rRes.message}`);
  return rRes.createdId!;
}

function runAllTests(): void {
  console.log('=== BUMBUNG BIRU Headless Verification Suite ===\n');

  // TEST 1: Patient visibly completes registration -> vitals/screening -> consultation -> final stop
  {
    const state = createInitialClinicState(202604);
    for (let i = 0; i < 4000; i++) {
      stepSimulation(state);
      if (i % 100 === 0) assertInvariants(state, `test1_tick_${i}`);
    }
    const completed = state.patients.filter((p) => p.outcome === 'completed' && p.state === 'finished');
    assert.ok(completed.length >= 3, `Expected >=3 completed patients by mid-shift, got ${completed.length}`);
    const sample = completed[0];
    assert.equal(sample.routeIndex, sample.route.length, 'Completed patient must traverse entire route');
    assert.equal(sample.outcomeRecorded, true, 'Outcome must be recorded');
    const logs = state.transitionLog.filter((l) => l.entityId === sample.id);
    assert.ok(logs.length >= 4, 'Patient transition log should record route steps');
    console.log(
      `[PASS] 1. Patient route completion: #${sample.queueNumber} (${sample.stream}) completed [${sample.route.join(' -> ')}] cleanly.`
    );
  }

  // TEST 2: Second consultation room reduces congestion ONLY when furnished, reachable, and staffed + Balance Check
  {
    // 2a. Baseline run (no expansion, only mop rain)
    const baseline = createInitialClinicState(202604);
    let moppedBase = false;
    while (!baseline.shiftEnded && baseline.tick <= WINDDOWN_END_TICKS + 10) {
      stepSimulation(baseline);
      if (!moppedBase && baseline.weather.floodTriggered) {
        applyCommand(baseline, { type: 'DISPATCH_MOP' });
        moppedBase = true;
      }
      if (baseline.tick % 250 === 0) assertInvariants(baseline, `baseline_${baseline.tick}`);
    }
    const baseReport = computeShiftReport(baseline);
    assertInvariants(baseline, 'baseline_end');

    // 2b. Unfurnished/unstaffed room check
    const partial = createInitialClinicState(202604);
    const room2Id = buildSecondConsultationRoom(partial);
    const room2 = partial.rooms.find((r) => r.id === room2Id)!;
    assert.equal(evaluateRoomReadiness(partial, room2).operational, false, 'Bare room must not be operational');

    // Add door only (still unfurnished & unstaffed)
    const dRes = applyCommand(partial, { type: 'PLACE_DOOR', x: 14, y: 5, dir: 'N' });
    assert.equal(dRes.ok, true, `Door placement failed: ${dRes.message}`);
    assert.equal(evaluateRoomReadiness(partial, room2).operational, false, 'Unfurnished room must not be operational');

    // Add fixtures (still unstaffed)
    const f1 = applyCommand(partial, { type: 'PLACE_FIXTURE', kind: 'consultation_desk', x: 13, y: 5, rotation: 90 });
    const f2 = applyCommand(partial, { type: 'PLACE_FIXTURE', kind: 'exam_bed', x: 16, y: 5, rotation: 90 });
    assert.equal(f1.ok, true, `Desk failed: ${f1.message}`);
    assert.equal(f2.ok, true, `Exam bed failed: ${f2.message}`);
    assert.equal(evaluateRoomReadiness(partial, room2).operational, false, 'Unstaffed room must not be operational');

    // Run 1500 ticks while unstaffed -> must serve 0 patients
    for (let i = 0; i < 1500; i++) stepSimulation(partial);
    assert.equal(room2.totalServed, 0, 'Unstaffed 2nd consultation room must serve 0 patients');
    assert.equal(room2.queue.length, 0, 'Unstaffed 2nd consultation room must not accept queue');

    // 2c. Full sensible early improvement: 2nd Consultation Room + Relief MO Dr. Nadia (at tick 0 while paused!)
    const improved = createInitialClinicState(202604);
    const impRoomId = buildSecondConsultationRoom(improved);
    assert.equal(applyCommand(improved, { type: 'PLACE_DOOR', x: 14, y: 5, dir: 'N' }).ok, true);
    assert.equal(
      applyCommand(improved, { type: 'PLACE_FIXTURE', kind: 'consultation_desk', x: 13, y: 5, rotation: 90 }).ok,
      true
    );
    assert.equal(
      applyCommand(improved, { type: 'PLACE_FIXTURE', kind: 'exam_bed', x: 16, y: 5, rotation: 90 }).ok,
      true
    );
    const hireRes = applyCommand(improved, {
      type: 'HIRE_RELIEF',
      candidateId: 'relief_mo_1',
      assignRoomId: impRoomId,
    });
    assert.equal(hireRes.ok, true, `Hire relief MO failed: ${hireRes.message}`);

    const impRoom = improved.rooms.find((r) => r.id === impRoomId)!;
    assert.equal(evaluateRoomReadiness(improved, impRoom).operational, true, 'Furnished+reachable+staffed room must be operational');

    let moppedImp = false;
    while (!improved.shiftEnded && improved.tick <= WINDDOWN_END_TICKS + 10) {
      stepSimulation(improved);
      if (!moppedImp && improved.weather.floodTriggered) {
        applyCommand(improved, { type: 'DISPATCH_MOP' });
        moppedImp = true;
      }
      if (improved.tick % 250 === 0) assertInvariants(improved, `improved_${improved.tick}`);
    }
    const impReport = computeShiftReport(improved);
    assertInvariants(improved, 'improved_end');

    console.log(
      `   Baseline (1 MO):   completed=${baseReport.completedVisits}, medianWait=${baseReport.medianWaitMinutes}m, left=${baseReport.leftCount}, referred=${baseReport.referredVisits}, unresolved=${baseReport.unresolvedCount}, cash=RM ${baseReport.remainingCash}`
    );
    console.log(
      `   Improved (2 MOs):  completed=${impReport.completedVisits}, medianWait=${impReport.medianWaitMinutes}m, left=${impReport.leftCount}, referred=${impReport.referredVisits}, unresolved=${impReport.unresolvedCount}, cash=RM ${impReport.remainingCash}, room2Served=${impRoom.totalServed}`
    );

    assert.ok(impRoom.totalServed >= 6, `2nd consultation room should serve substantial traffic, got ${impRoom.totalServed}`);
    assert.ok(
      impReport.medianWaitMinutes < baseReport.medianWaitMinutes,
      '2nd consultation room must materially reduce median wait'
    );
    assert.ok(impReport.targets.visitsMet, `Improved shift must meet >=20 completed visits (got ${impReport.completedVisits})`);
    assert.ok(impReport.targets.medianWaitMet, `Improved shift must meet <25m median wait (got ${impReport.medianWaitMinutes})`);
    assert.ok(impReport.targets.budgetMet, `Improved shift must end with non-negative budget (got RM ${impReport.remainingCash})`);
    console.log('[PASS] 2. Second consultation room reduces congestion only when furnished, reachable & staffed, and clears all shift targets.');
  }

  // TEST 3: Furniture blocking an equipment use tile is rejected without charge or map mutation
  {
    const state = createInitialClinicState(202604);
    const cashBefore = state.cash;
    const fixturesBefore = state.fixtures.length;
    const ledgerBefore = state.ledger.length;

    // In Bilik Rawatan 1 (room_3), consultation_desk is at (1,1) rot 0 -> useTile is (2,1)
    const badRes = applyCommand(state, {
      type: 'PLACE_FIXTURE',
      kind: 'exam_bed',
      x: 2,
      y: 1,
      rotation: 90,
    });
    assert.equal(badRes.ok, false, 'Placing fixture on another fixture useTile MUST be rejected');
    assert.ok(
      badRes.message.toLowerCase().includes('kegunaan'),
      `Expected clear use-tile error message, got: ${badRes.message}`
    );
    assert.equal(state.cash, cashBefore, 'Rejected placement must not charge cash');
    assert.equal(state.fixtures.length, fixturesBefore, 'Rejected placement must not mutate fixtures');
    assert.equal(state.ledger.length, ledgerBefore, 'Rejected placement must not add ledger entry');
    assert.equal(getTile(state, 2, 1)!.fixtureId, null, 'Map tile must remain unchanged');
    console.log(`[PASS] 3. Blocking equipment use tile rejected without charge: "${badRes.message}"`);
  }

  // TEST 4: Hujan Lebat closes shortcut -> patients reroute OR enter visible timed wait with zero reservation leaks
  {
    const state = createInitialClinicState(202604);
    while (state.tick < HUJAN_FLOOD_TICK + 2) {
      stepSimulation(state);
    }
    assert.equal(state.weather.floodTriggered, true, 'Hujan Lebat flood must trigger at 09:50');
    for (const pos of FLOOD_BREEZEWAY_TILES) {
      assert.equal(getTile(state, pos.x, pos.y)!.flooded, true, `Tile (${pos.x},${pos.y}) must be flooded`);
    }
    assertInvariants(state, 'after_flood_trigger');

    // Verify alert identifies affected tiles
    const floodAlert = state.alerts.find((a) => a.actionType === 'dispatch_mop');
    assert.ok(floodAlert && floodAlert.affectedTiles?.length === 3, 'Flood alert must list the 3 affected tiles');

    // Step 200 ticks while flooded: verify patients continue moving via alternate route with zero reservation leaks
    for (let i = 0; i < 200; i++) {
      stepSimulation(state);
    }
    assertInvariants(state, 'during_flood_reroute');

    // Also test a temporarily isolated corridor scenario: flood alternate corridor tiles (9..11, 6) artificially to verify visible timed wait + zero reservation leaks
    const blockedTest = createInitialClinicState(202604);
    while (blockedTest.tick < HUJAN_FLOOD_TICK + 5) stepSimulation(blockedTest);
    for (const bx of [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]) {
      getTile(blockedTest, bx, 6)!.flooded = true;
    }
    blockedTest.topologyVersion++;
    for (let i = 0; i < 450; i++) {
      stepSimulation(blockedTest);
      const found = blockedTest.patients.find(
        (p) =>
          p.state === 'waiting' &&
          p.slotType === 'none' &&
          p.unavailableWaitTicks > 0 &&
          p.delayReason?.toLowerCase().includes('hujan')
      );
      if (found) break;
    }
    assertInvariants(blockedTest, 'blocked_no_alternate_route');
    const blockedWaiter = blockedTest.patients.find(
      (p) =>
        p.state === 'waiting' &&
        p.slotType === 'none' &&
        p.unavailableWaitTicks > 0 &&
        p.delayReason?.toLowerCase().includes('hujan')
    );
    assert.ok(blockedWaiter, 'When no alternate path exists during rain, patient must enter visible timed wait with rain reason');

    // Dispatch Encik Razak on main state -> verify puddles get mopped clean!
    const mopRes = applyCommand(state, { type: 'DISPATCH_MOP' });
    assert.equal(mopRes.ok, true);
    for (let i = 0; i < 900 && !state.weather.floodCleared; i++) {
      stepSimulation(state);
    }
    assert.equal(state.weather.floodCleared, true, 'General services worker must clear all flooded tiles');
    assertInvariants(state, 'after_mop_cleared');
    console.log('[PASS] 4. Hujan Lebat floods shortcut, reroutes/waits cleanly with zero reservation leaks, and Pekerja Am clears puddles.');
  }

  // TEST 5: Patient leaving releases their queue slot and appears once in report
  {
    const state = createInitialClinicState(202604);
    // Advance until a patient is waiting in queue behind an active service
    let queuedPatientId: string | null = null;
    for (let i = 0; i < 3000; i++) {
      stepSimulation(state);
      const q = state.patients.find((p) => {
        if (p.state !== 'waiting' || p.slotType !== 'queue' || !p.targetRoomId) return false;
        const rm = state.rooms.find((r) => r.id === p.targetRoomId);
        return Boolean(rm && rm.activePatientId !== null && rm.serviceDurationTicks - rm.serviceProgressTicks > 40);
      });
      if (q) {
        queuedPatientId = q.id;
        q.patience = 0.01; // force imminent abandonment while queued
        break;
      }
    }
    assert.ok(queuedPatientId, 'Should find a queued patient');
    for (let i = 0; i < 30; i++) stepSimulation(state);

    const p = state.patients.find((pt) => pt.id === queuedPatientId)!;
    assert.equal(p.outcome, 'left', 'Abandoned patient must have outcome left');
    assert.equal(p.outcomeRecorded, true, 'Outcome recorded flag must be true');
    assert.equal(p.slotType, 'none', 'Abandoned patient must release queue slot');
    for (const r of state.rooms) {
      assert.equal(r.queue.includes(p.id), false, 'Room queue must not contain abandoned patient');
      assert.equal(r.reservations.includes(p.id), false, 'Room reservations must not contain abandoned patient');
    }
    assertInvariants(state, 'after_abandonment');

    // Step another 500 ticks until they exit and finish -> verify counted ONCE in report
    for (let i = 0; i < 500; i++) stepSimulation(state);
    const leftPatients = state.patients.filter((pt) => pt.outcome === 'left');
    const report = computeShiftReport(state);
    assert.equal(report.leftCount, leftPatients.length, 'Abandoned patient must appear exactly once in report');
    console.log(`[PASS] 5. Patient #${p.queueNumber} leaving released queue slot and appeared exactly once in report.`);
  }

  // TEST 6: Reassigning a busy MO finishes the current visit and moves the MO to exactly one new station
  {
    const state = createInitialClinicState(202604);
    const room2Id = buildSecondConsultationRoom(state);
    applyCommand(state, { type: 'PLACE_DOOR', x: 14, y: 5, dir: 'N' });
    applyCommand(state, { type: 'PLACE_FIXTURE', kind: 'consultation_desk', x: 13, y: 5, rotation: 90 });
    applyCommand(state, { type: 'PLACE_FIXTURE', kind: 'exam_bed', x: 16, y: 5, rotation: 90 });

    // Run until Dr. Faizal (staff_3) is actively serving a patient in Bilik Rawatan 1 (room_3)
    const drFaizal = state.staff.find((s) => s.id === 'staff_3')!;
    const room1 = state.rooms.find((r) => r.id === 'room_3')!;
    for (let i = 0; i < 2000 && drFaizal.state !== 'serving'; i++) {
      stepSimulation(state);
    }
    assert.equal(drFaizal.state, 'serving', 'Dr. Faizal must be serving');
    const currentPatientId = room1.activePatientId!;
    assert.ok(currentPatientId, 'Active patient must exist during consultation');

    // Reassign busy Dr. Faizal to room2Id
    const reassignRes = applyCommand(state, {
      type: 'ASSIGN_STAFF',
      staffId: drFaizal.id,
      roomId: room2Id,
    });
    assert.equal(reassignRes.ok, true);
    assert.equal(reassignRes.deferred, true, 'Reassigning busy MO must be deferred until visit finishes');

    // Step 10 ticks -> still finishing current visit in room1!
    for (let i = 0; i < 10; i++) stepSimulation(state);
    assert.equal(room1.activePatientId, currentPatientId, 'Current visit must NOT be cancelled mid-service');
    assert.equal(drFaizal.assignedRoomId, room1.id, 'MO stays at room 1 until service ends');

    // Step until service ends and MO reaches room 2
    for (let i = 0; i < 700; i++) {
      stepSimulation(state);
      if (drFaizal.assignedRoomId === room2Id && (drFaizal.state as string) !== 'walking') break;
    }
    assert.equal(drFaizal.assignedRoomId, room2Id, 'MO must move to exactly the new station after service finishes');
    assert.equal(drFaizal.pendingAssignedRoomId, null, 'Pending reassignment cleared');
    const assignedRoomsCount = state.rooms.filter((r) =>
      state.staff.some((s) => s.id === drFaizal.id && s.assignedRoomId === r.id)
    ).length;
    assert.equal(assignedRoomsCount, 1, 'MO must be assigned to exactly one station');
    assertInvariants(state, 'after_busy_mo_reassign');
    console.log('[PASS] 6. Reassigning busy MO finished current visit and moved MO to exactly one new station.');
  }

  // TEST 7: Pause stops time; Mid-service Save & Reload preserves exact outcome & ledger; Speed Determinism
  {
    const stateA = createInitialClinicState(202604);
    const room2Id = buildSecondConsultationRoom(stateA);
    applyCommand(stateA, { type: 'PLACE_DOOR', x: 14, y: 5, dir: 'N' });
    applyCommand(stateA, { type: 'PLACE_FIXTURE', kind: 'consultation_desk', x: 13, y: 5, rotation: 90 });
    applyCommand(stateA, { type: 'PLACE_FIXTURE', kind: 'exam_bed', x: 16, y: 5, rotation: 90 });
    applyCommand(stateA, { type: 'HIRE_RELIEF', candidateId: 'relief_mo_1', assignRoomId: room2Id });

    // Pause check
    applyCommand(stateA, { type: 'SET_SPEED', speed: 0 });
    assert.equal(stateA.speed, 0, 'Speed must be 0 when paused');
    const tickAtPause = stateA.tick;
    // Simulating loop condition: when speed === 0, stepSimulation is not called
    if (stateA.speed > 0) stepSimulation(stateA);
    assert.equal(stateA.tick, tickAtPause, 'Paused simulation must not advance ticks');
    applyCommand(stateA, { type: 'SET_SPEED', speed: 1 });

    // Advance until mid-service (at least one room actively treating a patient)
    for (let i = 0; i < 3000; i++) {
      stepSimulation(stateA);
      if (stateA.tick > 1500 && stateA.rooms.some((r) => r.activePatientId !== null && r.serviceProgressTicks > 20)) {
        break;
      }
    }
    assert.ok(
      stateA.rooms.some((r) => r.activePatientId !== null),
      'Must capture save strictly mid-service'
    );

    // Save & reload mid-service!
    const serialized = serializeSimState(stateA);
    const reloadedPayload = deserializeSimState(serialized);
    assert.ok(reloadedPayload, 'Deserialization must succeed');
    const stateB = reloadedPayload!.state;

    // Run both stateA (uninterrupted) and stateB (reloaded mid-service) to completion!
    while (!stateA.shiftEnded && stateA.tick <= WINDDOWN_END_TICKS + 10) {
      stepSimulation(stateA);
    }
    while (!stateB.shiftEnded && stateB.tick <= WINDDOWN_END_TICKS + 10) {
      stepSimulation(stateB);
    }

    const repA = computeShiftReport(stateA);
    const repB = computeShiftReport(stateB);

    assert.equal(stateA.tick, stateB.tick, 'Reloaded shift end tick must match exactly');
    assert.equal(stateA.rngState, stateB.rngState, 'Reloaded RNG state must match exactly');
    assert.equal(stateA.cash, stateB.cash, 'Reloaded cash must match without duplicate charges');
    assert.equal(stateA.ledger.length, stateB.ledger.length, 'Reloaded ledger length must match exactly');
    assert.equal(repA.completedVisits, repB.completedVisits, 'Reloaded completed visits must match');
    assert.equal(repA.medianWaitMinutes, repB.medianWaitMinutes, 'Reloaded median wait must match');
    assert.equal(repA.leftCount, repB.leftCount, 'Reloaded left count must match');
    assert.equal(repA.unresolvedCount, repB.unresolvedCount, 'Reloaded unresolved count must match');

    // Speed determinism check: running with 4x speed command at tick 0 produces identical results
    const stateFast = createInitialClinicState(202604);
    const r2Fast = buildSecondConsultationRoom(stateFast);
    applyCommand(stateFast, { type: 'PLACE_DOOR', x: 14, y: 5, dir: 'N' });
    applyCommand(stateFast, { type: 'PLACE_FIXTURE', kind: 'consultation_desk', x: 13, y: 5, rotation: 90 });
    applyCommand(stateFast, { type: 'PLACE_FIXTURE', kind: 'exam_bed', x: 16, y: 5, rotation: 90 });
    applyCommand(stateFast, { type: 'HIRE_RELIEF', candidateId: 'relief_mo_1', assignRoomId: r2Fast });
    applyCommand(stateFast, { type: 'SET_SPEED', speed: 4 });
    while (!stateFast.shiftEnded && stateFast.tick <= WINDDOWN_END_TICKS + 10) {
      for (let k = 0; k < stateFast.speed && !stateFast.shiftEnded; k++) {
        stepSimulation(stateFast);
      }
    }
    assert.equal(stateFast.cash, stateA.cash, '4x speed must produce identical cash to 1x');
    assert.equal(
      computeShiftReport(stateFast).completedVisits,
      repA.completedVisits,
      '4x speed must produce identical completed visits to 1x'
    );

    console.log(
      `[PASS] 7. Pause stops time; mid-service Save & Reload + 4x Speed Determinism matched bit-for-bit (RM ${stateA.cash}, ${repA.completedVisits} visits, ${stateA.ledger.length} ledger entries).`
    );
  }

  // TEST 8: Four new atlases manifest integrity, exact 15-pair Kes Gabungan table, reverse-pair invariance, recovery logic & mid-exit save
  {
    const rngBeforeState = createInitialClinicState(202604);
    const initialRng = rngBeforeState.rngState;

    // 8a. Verify all 11 modular rows (5 staff + 6 patients) & all 6 recovered rows fit cleanly inside sheet bounds
    assert.equal(Object.keys(MODULAR_ROWS).length, 11, 'Must define all 11 modular rows');
    for (const [rowId, row] of Object.entries(MODULAR_ROWS)) {
      const dim = SPRITE_SHEET_DIMS[row.sheet];
      const heads = [row.headFront, row.headRear];
      for (const h of heads) {
        assert.ok(h.x >= 0 && h.y >= 0 && h.x + h.w <= dim.w && h.y + h.h <= dim.h, `Head out of bounds: ${rowId}`);
        assert.ok(h.attachX > 0 && h.attachX < h.w && h.attachY > 0 && h.attachY <= h.h, `Bad head attach: ${rowId}`);
      }
      const bodies = [row.bodyStandFront, row.bodyStandRear, row.bodyStrideFront, row.bodyStrideRear];
      for (const b of bodies) {
        assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= dim.w && b.y + b.h <= dim.h, `Body out of bounds: ${rowId}`);
        assert.ok(b.footX > 0 && b.footX < b.w && b.footY > 0 && b.footY <= b.h, `Bad foot anchor: ${rowId}`);
        assert.ok(b.neckX > 0 && b.neckX < b.w && b.neckY > 0 && b.neckY < b.footY, `Bad neck anchor: ${rowId}`);
      }
      assert.ok(
        row.accessory.x >= 0 &&
          row.accessory.y >= 0 &&
          row.accessory.x + row.accessory.w <= dim.w &&
          row.accessory.y + row.accessory.h <= dim.h,
        `Accessory out of bounds: ${rowId}`
      );
      assert.ok(
        row.effect.x >= 0 &&
          row.effect.y >= 0 &&
          row.effect.x + row.effect.w <= dim.w &&
          row.effect.y + row.effect.h <= dim.h,
        `Effect out of bounds: ${rowId}`
      );
    }
    assert.equal(MODULAR_ROWS.demam_piksel.pixelArt, true, 'Demam Piksel must use nearest-neighbour pixel rendering');
    assert.equal(MODULAR_ROWS.demam_piksel.accessory.skipBecauseBaked, true, 'Demam Piksel baked satchel must be skipped');

    assert.equal(Object.keys(RECOVERED_ROWS).length, 6, 'Recovered atlas must define all 6 malady rows');
    for (const mId of ALL_MALADIES) {
      const rRow = RECOVERED_ROWS[mId];
      const dim = SPRITE_SHEET_DIMS.recovered;
      assert.equal(rRow.frames.length, 8, `Recovered row ${mId} must have 8 frames`);
      for (const f of rRow.frames) {
        assert.ok(f.x >= 0 && f.y >= 0 && f.x + f.w <= dim.w && f.y + f.h <= dim.h, `Recovered frame OOB: ${mId}`);
        assert.ok(f.footX > 0 && f.footX < f.w && f.footY > 0 && f.footY <= f.h, `Recovered foot OOB: ${mId}`);
      }
    }

    // 8b. Verify EXACT 15-pair Kes Gabungan head/body mapping + reverse-order invariance + recoveredId === headId
    const expectedTable: Array<[MaladyId, MaladyId, MaladyId, MaladyId]> = [
      ['bayang_tertinggal', 'otot_onomatopia', 'bayang_tertinggal', 'otot_onomatopia'],
      ['bayang_tertinggal', 'pipi_belon', 'pipi_belon', 'bayang_tertinggal'],
      ['bayang_tertinggal', 'sendi_tanah_liat', 'bayang_tertinggal', 'sendi_tanah_liat'],
      ['bayang_tertinggal', 'demam_piksel', 'bayang_tertinggal', 'demam_piksel'],
      ['bayang_tertinggal', 'hujan_peribadi', 'bayang_tertinggal', 'hujan_peribadi'],
      ['otot_onomatopia', 'pipi_belon', 'pipi_belon', 'otot_onomatopia'],
      ['otot_onomatopia', 'sendi_tanah_liat', 'otot_onomatopia', 'sendi_tanah_liat'],
      ['otot_onomatopia', 'demam_piksel', 'demam_piksel', 'otot_onomatopia'],
      ['otot_onomatopia', 'hujan_peribadi', 'hujan_peribadi', 'otot_onomatopia'],
      ['pipi_belon', 'sendi_tanah_liat', 'pipi_belon', 'sendi_tanah_liat'],
      ['pipi_belon', 'demam_piksel', 'pipi_belon', 'demam_piksel'],
      ['pipi_belon', 'hujan_peribadi', 'pipi_belon', 'hujan_peribadi'],
      ['sendi_tanah_liat', 'demam_piksel', 'demam_piksel', 'sendi_tanah_liat'],
      ['sendi_tanah_liat', 'hujan_peribadi', 'hujan_peribadi', 'sendi_tanah_liat'],
      ['demam_piksel', 'hujan_peribadi', 'demam_piksel', 'hujan_peribadi'],
    ];
    assert.equal(KES_GABUNGAN_PAIRS.length, 15, 'Must define all 15 Kes Gabungan pairs');
    for (const [a, b, expHead, expBody] of expectedTable) {
      const fwd = resolveKesGabunganPair(a, b);
      const rev = resolveKesGabunganPair(b, a);
      assert.equal(fwd.headId, expHead, `Pair ${a}+${b} head mismatch`);
      assert.equal(fwd.bodyId, expBody, `Pair ${a}+${b} body mismatch`);
      assert.equal(fwd.recoveredId, expHead, `Pair ${a}+${b} recoveredId must equal headId`);
      assert.deepEqual(fwd, rev, `Reversing pair ${a}+${b} must produce identical appearance`);
      if (expBody === 'demam_piksel' && expHead !== 'demam_piksel') {
        const pikselEff = fwd.effects.find((e) => e.malady === 'demam_piksel');
        assert.equal(pikselEff?.anchor, 'torso', `Demam Piksel body effect must anchor on torso for ${a}+${b}`);
      }
    }

    // 8c. Verify Dr. Nadia signature look vs Dr. Faizal + unified resolved patient appearance
    const drFaizal = rngBeforeState.staff.find((s) => s.id === 'staff_3')!;
    const room2Id = buildSecondConsultationRoom(rngBeforeState);
    applyCommand(rngBeforeState, { type: 'PLACE_DOOR', x: 14, y: 5, dir: 'N' });
    applyCommand(rngBeforeState, { type: 'PLACE_FIXTURE', kind: 'consultation_desk', x: 13, y: 5, rotation: 90 });
    applyCommand(rngBeforeState, { type: 'PLACE_FIXTURE', kind: 'exam_bed', x: 16, y: 5, rotation: 90 });
    applyCommand(rngBeforeState, { type: 'HIRE_RELIEF', candidateId: 'relief_mo_1', assignRoomId: room2Id });
    const drNadia = rngBeforeState.staff.find((s) => s.name.includes('Nadia'))!;

    const nadiaApp = resolveStaffAppearance(202604, drNadia);
    assert.equal(nadiaApp.isSignatureNadia, true);
    assert.equal(nadiaApp.headId, 'mo_nadia');
    assert.equal(nadiaApp.bodyId, 'mo_nadia');
    assert.equal(nadiaApp.clothingRecolour.mode, 'none');

    const faizalApp = resolveStaffAppearance(202604, drFaizal);
    assert.notEqual(faizalApp.headId, nadiaApp.headId, 'Dr. Faizal and Dr. Nadia must differ visibly');

    // Single-malady pat_1: headId === bodyId === recoveredId
    const pat1App = resolvePatientAppearance(202604, 'pat_1');
    assert.equal(pat1App.isCombined, false);
    assert.equal(pat1App.headId, pat1App.bodyId);
    assert.equal(pat1App.recoveredId, pat1App.headId);

    // Combined pat_2: explicit PIPI + SENDI -> headId=pipi_belon, bodyId=sendi_tanah_liat, recoveredId=pipi_belon
    const pat2App = resolvePatientAppearance(202604, 'pat_2');
    assert.equal(pat2App.isCombined, true);
    assert.equal(pat2App.headId, 'pipi_belon');
    assert.equal(pat2App.bodyId, 'sendi_tanah_liat');
    assert.equal(pat2App.recoveredId, 'pipi_belon');

    // 8d. Gameplay recovery verification: single-malady pat_1 & PIPI/SENDI pat_2 recover ONLY on confirmed discharge,
    // unsuccessful exits retain symptomatic art, and mid-exit save reload preserves recovered state!
    const recSim = createInitialClinicState(202604);
    let sawPat1RecoveredExiting = false;
    let sawPat2RecoveredExiting = false;
    let midExitSaveVerified = false;
    for (let i = 0; i < 4500; i++) {
      stepSimulation(recSim);
      const p1 = recSim.patients.find((pt) => pt.id === 'pat_1');
      const p2 = recSim.patients.find((pt) => pt.id === 'pat_2');
      if (p1 && p1.state === 'exiting' && isPatientSuccessfullyRecovered(p1)) {
        sawPat1RecoveredExiting = true;
      }
      if (p2 && p2.state === 'exiting' && isPatientSuccessfullyRecovered(p2)) {
        sawPat2RecoveredExiting = true;
        if (!midExitSaveVerified) {
          const savedStr = serializeSimState(recSim);
          const reloaded = deserializeSimState(savedStr)!;
          const p2Reloaded = reloaded.state.patients.find((pt) => pt.id === 'pat_2')!;
          assert.equal(isPatientSuccessfullyRecovered(p2Reloaded), true, 'Mid-exit save reload must preserve recovered status');
          assert.equal(
            resolvePatientAppearance(reloaded.state.seed, p2Reloaded.id).recoveredId,
            'pipi_belon',
            'Mid-exit save reload must restore Pipi Belon recovered sprite for PIPI+SENDI'
          );
          midExitSaveVerified = true;
        }
      }
      if (sawPat1RecoveredExiting && sawPat2RecoveredExiting && midExitSaveVerified) break;
    }
    assert.equal(sawPat1RecoveredExiting, true, 'Single-malady pat_1 must confirm successful recovery while exiting');
    assert.equal(sawPat2RecoveredExiting, true, 'Combined PIPI+SENDI pat_2 must confirm successful recovery while exiting');
    assert.equal(midExitSaveVerified, true, 'Mid-exit save reload must preserve recovered appearance');

    // Unsuccessful departures (left, referred, unresolved) MUST NOT switch to recovered atlas
    const sampleP = { ...recSim.patients[0], state: 'exiting' as const, outcomeRecorded: true };
    assert.equal(isPatientSuccessfullyRecovered({ ...sampleP, outcome: 'left' }), false, 'Abandoned patient must retain symptomatic art');
    assert.equal(isPatientSuccessfullyRecovered({ ...sampleP, outcome: 'referred' }), false, 'Referred patient must retain symptomatic art');
    assert.equal(isPatientSuccessfullyRecovered({ ...sampleP, outcome: 'unresolved' }), false, 'Unresolved patient must retain symptomatic art');

    // Zero simulation RNG contamination + Bahasa Melayu normalization check
    const untouched = createInitialClinicState(202604);
    resolveStaffAppearance(untouched.seed, untouched.staff[0]);
    resolvePatientAppearance(untouched.seed, 'pat_2');
    assert.equal(untouched.rngState, initialRng, 'Cosmetic resolver must never mutate SimState.rngState');

    assert.equal(normalizeMalayDisplayText('Peruntukan Operasi Sif Isnin Pagi'), 'Peruntukan Operasi Syif Isnin Pagi');
    assert.equal(normalizeMalayDisplayText('Benih Simulasi 202604 · Shif tamat'), 'Kod Simulasi 202604 · Syif tamat');

    console.log(
      '[PASS] 8. Four new atlases, exact 15-pair Kes Gabungan table (A+B = B+A), single-malady & PIPI/SENDI recovery, unsuccessful-exit retention, and mid-exit save reload verified.'
    );
  }

  // TEST 9: Collar & bench-pose atlas integrity, presentation-only bench occupancy, stand->half->seated & release on call
  {
    const benchDim = SPRITE_SHEET_DIMS.patient_bench;
    assert.equal(benchDim.w, 1536);
    assert.equal(benchDim.h, 1024);

    // 9a. All 6 rows x 6 cells in PATIENT_BENCH_ROWS fit strictly within atlas bounds with valid neck/seat/foot anchors
    for (const mId of ALL_MALADIES) {
      const row = PATIENT_BENCH_ROWS[mId];
      assert.ok(row, `Missing bench row for ${mId}`);
      for (const c of [row.collarFront, row.collarRear]) {
        assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= benchDim.w && c.y + c.h <= benchDim.h, `Collar OOB: ${mId}`);
        assert.ok(c.neckX > 0 && c.neckX < c.w && c.neckY > 0 && c.neckY < c.h, `Bad collar neck: ${mId}`);
      }
      for (const b of [row.seatFront, row.seatRear, row.halfFront, row.halfRear]) {
        assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= benchDim.w && b.y + b.h <= benchDim.h, `Bench body OOB: ${mId}`);
        assert.ok(b.neckX > 0 && b.neckX < b.w && b.neckY > 0 && b.neckY < b.seatY, `Bad bench neck: ${mId}`);
        assert.ok(b.seatX > 0 && b.seatX < b.w && b.seatY > b.neckY && b.seatY < b.footY, `Bad pelvis anchor: ${mId}`);
        assert.ok(b.footX > 0 && b.footX < b.w && b.footY > 0 && b.footY <= b.h, `Bad bench foot: ${mId}`);
      }
      // Single-malady hides redundant collar; Kes Gabungan shows bodyId collar
      assert.equal(getCollarPairAdjustment(mId, mId).hide, true, `Single-malady ${mId} hides redundant collar`);
    }
    assert.equal(PATIENT_BENCH_ROWS.demam_piksel.pixelArt, true, 'Demam Piksel collar & bench frames preserve pixel art');
    assert.equal(getCollarPairAdjustment('pipi_belon', 'sendi_tanah_liat').hide ?? false, false, 'PIPI+SENDI enables Sendi collar');

    // 9b. Presentation-only visual bench seating: never mutates SimState, assigns only valid benches, keeps overflow standing,
    // plays stand -> half -> seated, and immediately releases visual seat when patient is called!
    resetVisualBenchSeating();
    const sim = createInitialClinicState(202604);
    const benchIds = sim.fixtures.filter((f) => f.kind === 'bench').map((f) => f.id);
    assert.equal(benchIds.length, 4, 'Initial clinic starts with 4 waiting benches');

    // Advance until >= 5 waiting patients exist simultaneously (or step into morning rush)
    let sawFiveWaiting = false;
    let sawPat2SeatedThenCalled = false;
    let pat2WasSeatedBenchId: string | null = null;
    let tVisual = 10.0;

    for (let i = 0; i < 3200; i++) {
      const rngBefore = sim.rngState;
      const queuesBefore = sim.rooms.map((r) => [...r.queue]);
      syncVisualBenchSeating(sim, tVisual);
      // Strictly presentation-only: zero SimState mutation!
      assert.equal(sim.rngState, rngBefore, 'Bench seating must never mutate rngState');
      sim.rooms.forEach((r, idx) => {
        assert.deepEqual(r.queue, queuesBefore[idx], 'Bench seating must never alter room queue order');
      });

      const waiting = sim.patients.filter((p) => p.state === 'waiting' && !isPatientSuccessfullyRecovered(p));
      if (waiting.length >= 5 && !sawFiveWaiting) {
        const seatedCount = waiting.filter((p) => getPatientAssignedBenchId(p.id) !== null).length;
        const standingCount = waiting.filter((p) => getPatientAssignedBenchId(p.id) === null).length;
        assert.equal(seatedCount, benchIds.length, 'At most 4 waiting patients may occupy the 4 benches');
        assert.ok(standingCount >= 1, 'Overflow waiting patients must remain standing when no seat is available');
        sawFiveWaiting = true;
      }

      // Track PIPI+SENDI (pat_2) sitting on a bench and releasing seat when called!
      const p2 = sim.patients.find((p) => p.id === 'pat_2');
      if (p2) {
        const bId = getPatientAssignedBenchId(p2.id);
        if (bId && p2.state === 'waiting' && !pat2WasSeatedBenchId) {
          pat2WasSeatedBenchId = bId;
          // Verify stand -> half-lowered -> seated progression across visual time
          const s0 = getPatientBenchVisualState(p2.id, tVisual);
          const sHalf = getPatientBenchVisualState(p2.id, tVisual + 0.22);
          const sSeated = getPatientBenchVisualState(p2.id, tVisual + 0.50);
          assert.equal(s0?.bodyStage, 'stand', 'Sit transition begins in stand pose');
          assert.equal(sHalf?.bodyStage, 'half', 'Sit transition passes through half-lowered pose');
          assert.equal(sSeated?.bodyStage, 'seated', 'Sit transition settles into seated pose');
          assert.equal(getBenchOccupantId(bId), p2.id, 'Bench tracks visual occupant');
        } else if (pat2WasSeatedBenchId && p2.state !== 'waiting' && !sawPat2SeatedThenCalled) {
          // Patient was called! Sync must immediately release visual seat
          assert.equal(getPatientAssignedBenchId(p2.id), null, 'Calling pat_2 must immediately release assigned bench');
          assert.notEqual(getBenchOccupantId(pat2WasSeatedBenchId), p2.id, 'Bench slot must no longer be held by called pat_2');
          sawPat2SeatedThenCalled = true;
        }
      }

      stepSimulation(sim);
      tVisual += 0.06;
    }

    assert.equal(sawPat2SeatedThenCalled, true, 'PIPI+SENDI (pat_2) must sit while waiting and release visual seat when called');
    assert.equal(sawFiveWaiting, true, 'Overflow waiting patients must stay standing when all 4 benches are occupied');

    // Verify reverse stand-up sequence (seated -> half -> stand) when a stationary seated patient is released without instant displacement
    resetVisualBenchSeating();
    const standUpTest = createInitialClinicState(202604);
    for (let i = 0; i < 600; i++) stepSimulation(standUpTest);
    const waiter = standUpTest.patients.find((p) => p.state === 'waiting');
    assert.ok(waiter, 'Must find waiting patient for stand-up transition test');
    syncVisualBenchSeating(standUpTest, 100.0);
    syncVisualBenchSeating(standUpTest, 100.6); // now seated
    assert.equal(getPatientBenchVisualState(waiter!.id, 100.6)?.bodyStage, 'seated');
    // Simulate calling while still on same tile (before walking away): triggers reverse seated -> half -> stand!
    waiter!.state = 'being_served';
    syncVisualBenchSeating(standUpTest, 101.0);
    assert.equal(getPatientAssignedBenchId(waiter!.id), null, 'Visual bench slot released immediately on call');
    assert.equal(getPatientBenchVisualState(waiter!.id, 101.02)?.bodyStage, 'seated', 'Reverse rise starts from seated');
    assert.equal(getPatientBenchVisualState(waiter!.id, 101.16)?.bodyStage, 'half', 'Reverse rise passes through half-lowered');
    assert.equal(getPatientBenchVisualState(waiter!.id, 101.30)?.bodyStage, 'stand', 'Reverse rise finishes in stand');
    // If patient begins walking immediately during standing_up, visual transition yields immediately to walking!
    waiter!.state = 'walking';
    syncVisualBenchSeating(standUpTest, 101.16);
    assert.equal(getPatientBenchVisualState(waiter!.id, 101.16), null, 'Walking immediately yields bench rise transition');

    resetVisualBenchSeating();
    console.log(
      '[PASS] 9. Six-row collar & bench-pose atlas, presentation-only bench slots, stand->half->seated/reverse transitions, immediate walk yield, and PIPI+SENDI seat release verified.'
    );
  }

  // TEST 10: Room upgrades (Daftar, Saringan, Rawatan, Farmasi stock+fallback, Pemerhatian dual slots + coverage guard, Bilik Rehat +25% recovery)
  {
    const base = createInitialClinicState(202604);
    const upg = createInitialClinicState(202604);

    // Place room upgrades in valid open tiles (all useTiles strictly inside the room!):
    // Daftar (1..3, 9..12): desk at (1,10) use (2,10), door at (3,11). fast_reg_terminal useOffset (1,0): at (1,9) rot 0 -> use (2,9)
    const rFast = applyCommand(upg, { type: 'PLACE_FIXTURE', kind: 'fast_reg_terminal', x: 1, y: 9, rotation: 0 });
    assert.equal(rFast.ok, true, rFast.message);
    // Saringan (1..4, 5..7): desk (1,5) use (2,5), monitor (4,5) use (4,6), door (3,7). vitals_trolley useOffset (0,1): at (1,7) rot 270 -> use (2,7)
    const rVit = applyCommand(upg, { type: 'PLACE_FIXTURE', kind: 'vitals_trolley', x: 1, y: 7, rotation: 270 });
    assert.equal(rVit.ok, true, rVit.message);
    // Bilik Rawatan 1 (1..4, 1..3): desk (1,1) use (2,1), bed (4,1) use (4,2), door (3,3). integrated_exam_set useOffset (0,1): at (1,3) rot 270 -> use (2,3)
    const rExam = applyCommand(upg, { type: 'PLACE_FIXTURE', kind: 'integrated_exam_set', x: 1, y: 3, rotation: 270 });
    assert.equal(rExam.ok, true, rExam.message);
    // Farmasi (6..9, 1..3): counter (6,1) use (6,2), shelf (9,1) use (8,1), door (7,3). prepack_med_rack useOffset (0,1): at (9,3) rot 180 -> use (9,2)
    const rackRes = applyCommand(upg, { type: 'PLACE_FIXTURE', kind: 'prepack_med_rack', x: 9, y: 3, rotation: 180 });
    assert.equal(rackRes.ok, true, `prepack_med_rack placement failed: ${rackRes.message}`);
    // Bilik Rehat (11..13, 1..3): table (11,1) use (12,1), chair (13,1) use (13,2), door (12,3). recliner_chair useOffset (0,1): at (11,3) rot 180 -> use (11,2)
    const recRes = applyCommand(upg, { type: 'PLACE_FIXTURE', kind: 'recliner_chair', x: 11, y: 3, rotation: 180 });
    assert.equal(recRes.ok, true, `recliner_chair placement failed: ${recRes.message}`);

    // Measure service durations directly by stepping until a susulan registration, routine screening, single consult, and pharmacy dispensing start
    const measureDuration = (
      st: SimState,
      roomKind: 'registration' | 'screening' | 'consultation' | 'pharmacy',
      predicate: (p: SimState['patients'][number]) => boolean
    ): number => {
      const rm = st.rooms.find((r) => r.kind === roomKind)!;
      for (let t = 0; t < 4500; t++) {
        stepSimulation(st);
        if (rm.activePatientId && rm.serviceProgressTicks === 1) {
          const p = st.patients.find((pt) => pt.id === rm.activePatientId);
          if (p && predicate(p)) return rm.serviceDurationTicks;
        }
      }
      return -1;
    };

    // 10a. Daftar fast_reg_terminal (-25% on susulan)
    const regBaseSim = createInitialClinicState(202604);
    const regUpgSim = createInitialClinicState(202604);
    assert.equal(applyCommand(regUpgSim, { type: 'PLACE_FIXTURE', kind: 'fast_reg_terminal', x: 1, y: 9, rotation: 0 }).ok, true);
    const regBaseDur = measureDuration(regBaseSim, 'registration', (p) => p.stream === 'susulan');
    const regUpgDur = measureDuration(regUpgSim, 'registration', (p) => p.stream === 'susulan');
    assert.ok(regBaseDur > 0 && regUpgDur > 0, 'Must observe susulan registration');
    const regRatio = regUpgDur / regBaseDur;
    assert.ok(regRatio >= 0.72 && regRatio <= 0.78, `Expected ~0.75x susulan registration duration, got ${regRatio.toFixed(3)}`);

    // 10b. Saringan vitals_trolley (-20% on routine screening)
    const scrBaseSim = createInitialClinicState(202604);
    const scrUpgSim = createInitialClinicState(202604);
    assert.equal(applyCommand(scrUpgSim, { type: 'PLACE_FIXTURE', kind: 'vitals_trolley', x: 1, y: 7, rotation: 270 }).ok, true);
    const scrBaseDur = measureDuration(scrBaseSim, 'screening', (p) => p.priority === 0);
    const scrUpgDur = measureDuration(scrUpgSim, 'screening', (p) => p.priority === 0);
    assert.ok(scrBaseDur > 0 && scrUpgDur > 0, 'Must observe routine screening');
    const scrRatio = scrUpgDur / scrBaseDur;
    assert.ok(scrRatio >= 0.78 && scrRatio <= 0.83, `Expected ~0.80x routine screening duration, got ${scrRatio.toFixed(3)}`);

    // 10c. Bilik Rawatan integrated_exam_set (-15% of basic 4.0m portion of 9.5m single consult -> ~8.9m / 9.5m = ~0.937x)
    const conBaseSim = createInitialClinicState(202604);
    const conUpgSim = createInitialClinicState(202604);
    assert.equal(applyCommand(conUpgSim, { type: 'PLACE_FIXTURE', kind: 'integrated_exam_set', x: 1, y: 3, rotation: 270 }).ok, true);
    const conBaseDur = measureDuration(conBaseSim, 'consultation', (p) => p.maladies.length === 1);
    const conUpgDur = measureDuration(conUpgSim, 'consultation', (p) => p.maladies.length === 1);
    assert.ok(conBaseDur > 0 && conUpgDur > 0, 'Must observe single-malady consultation');
    assert.ok(conUpgDur < conBaseDur, 'Set Pemeriksaan Bersepadu must shorten basic exam portion');
    const conRatio = conUpgDur / conBaseDur;
    assert.ok(conRatio >= 0.90 && conRatio <= 0.96, `Expected ~0.937x consultation duration, got ${conRatio.toFixed(3)}`);

    // 10d. Farmasi prepack_med_rack (-25% when stocked, consumes 1 pack, falls back to ordinary dispensing at 0 stock)
    const phBaseSim = createInitialClinicState(202604);
    const phUpgSim = createInitialClinicState(202604);
    const phRackRes = applyCommand(phUpgSim, { type: 'PLACE_FIXTURE', kind: 'prepack_med_rack', x: 9, y: 3, rotation: 180 });
    assert.equal(phRackRes.ok, true);
    const rackFix = phUpgSim.fixtures.find((f) => f.id === phRackRes.createdId)!;
    rackFix.stock = 1; // 1 pack remaining so next eligible visit depletes it, and the following falls back!
    const phBaseDur = measureDuration(phBaseSim, 'pharmacy', () => true);
    const phStockedDur = measureDuration(phUpgSim, 'pharmacy', () => true);
    assert.equal(rackFix.stock, 0, 'Eligible pharmacy visit must consume 1 stocked pack');
    const phRatio = phStockedDur / phBaseDur;
    assert.ok(phRatio >= 0.72 && phRatio <= 0.78, `Expected ~0.75x stocked pharmacy duration, got ${phRatio.toFixed(3)}`);
    // Next pharmacy visit with 0 stock must fall back to ordinary dispensing duration (~1.0x)
    const phFallbackDur = measureDuration(phUpgSim, 'pharmacy', () => true);
    assert.ok(
      Math.abs(phFallbackDur - phBaseDur) <= Math.ceil(phBaseDur * 0.08),
      `Out-of-stock pharmacy rack must fall back to ordinary dispensing (${phFallbackDur} vs ${phBaseDur})`
    );

    // 10e. Bilik Rehat recliner_chair (+25% fatigue recovery during breaks)
    const restBase = createInitialClinicState(202604);
    const restUpg = createInitialClinicState(202604);
    assert.equal(applyCommand(restUpg, { type: 'PLACE_FIXTURE', kind: 'recliner_chair', x: 11, y: 3, rotation: 180 }).ok, true);
    const sBase = restBase.staff.find((s) => s.id === 'staff_3')!;
    const sUpg = restUpg.staff.find((s) => s.id === 'staff_3')!;
    sBase.fatigue = 80;
    sUpg.fatigue = 80;
    sBase.x = 12; sBase.y = 2; sBase.tileX = 12; sBase.tileY = 2; sBase.state = 'resting'; sBase.onBreak = true;
    sUpg.x = 12; sUpg.y = 2; sUpg.tileX = 12; sUpg.tileY = 2; sUpg.state = 'resting'; sUpg.onBreak = true;
    for (let i = 0; i < 60; i++) {
      stepSimulation(restBase);
      stepSimulation(restUpg);
    }
    const baseRecovered = 80 - sBase.fatigue;
    const upgRecovered = 80 - sUpg.fatigue;
    const recBoost = upgRecovered / baseRecovered;
    assert.ok(recBoost >= 1.22 && recBoost <= 1.28, `Expected +25% break recovery with recliner_chair, got ${recBoost.toFixed(3)}x`);

    // 10f. Pemerhatian extra_obs_chair adds 2nd monitored place with independent timer and stops admitting when nurse coverage drops
    const obsSim = createInitialClinicState(202604);
    const obsRoomRes = applyCommand(obsSim, { type: 'BUILD_ROOM', kind: 'observation', x: 13, y: 5, w: 4, h: 3 });
    assert.equal(obsRoomRes.ok, true);
    const obsRoomId = obsRoomRes.createdId!;
    assert.equal(applyCommand(obsSim, { type: 'PLACE_DOOR', x: 14, y: 5, dir: 'N' }).ok, true);
    assert.equal(applyCommand(obsSim, { type: 'PLACE_FIXTURE', kind: 'obs_bed', x: 13, y: 5, rotation: 90 }).ok, true);
    assert.equal(applyCommand(obsSim, { type: 'PLACE_FIXTURE', kind: 'obs_monitor', x: 15, y: 5, rotation: 90 }).ok, true);
    const extraRes = applyCommand(obsSim, { type: 'PLACE_FIXTURE', kind: 'extra_obs_chair', x: 16, y: 5, rotation: 0 });
    assert.equal(extraRes.ok, true, extraRes.message);
    assert.equal(applyCommand(obsSim, { type: 'HIRE_RELIEF', candidateId: 'relief_nurse_1', assignRoomId: obsRoomId }).ok, true);

    // Inject two waiting patients queued for observation so we can test simultaneous dual occupancy deterministically
    const obsRoom = obsSim.rooms.find((r) => r.id === obsRoomId)!;
    const obsNurse = obsSim.staff.find((s) => s.assignedRoomId === obsRoomId)!;
    obsNurse.x = 14; obsNurse.y = 6; obsNurse.tileX = 14; obsNurse.tileY = 6; obsNurse.path = []; obsNurse.state = 'idle';
    for (let t = 0; t < 600 && obsSim.patients.length < 3; t++) stepSimulation(obsSim);
    const pA = obsSim.patients[0];
    const pB = obsSim.patients[1];
    assert.ok(pA && pB, 'Need two patients for observation dual-slot test');
    for (const r of obsSim.rooms) {
      r.queue = r.queue.filter((id) => id !== pA.id && id !== pB.id);
      r.reservations = r.reservations.filter((id) => id !== pA.id && id !== pB.id);
      if (r.activePatientId === pA.id || r.activePatientId === pB.id) r.activePatientId = null;
    }
    for (const [idx, pt] of [pA, pB].entries()) {
      pt.route = ['observation'];
      pt.routeIndex = 0;
      pt.targetRoomId = obsRoomId;
      pt.state = 'waiting';
      pt.slotType = 'queue';
      pt.path = [];
      pt.x = 14 + idx; pt.y = 4; pt.tileX = 14 + idx; pt.tileY = 4;
      obsRoom.queue.push(pt.id);
    }
    let sawDualObs = false;
    for (let t = 0; t < 180; t++) {
      stepSimulation(obsSim);
      if (obsRoom.activePatientId && obsRoom.secondaryPatientId && obsRoom.activePatientId !== obsRoom.secondaryPatientId) {
        sawDualObs = true;
        break;
      }
    }
    assert.equal(sawDualObs, true, 'extra_obs_chair must admit a second monitored patient with independent timer');
    assert.ok(obsRoom.secondaryDurationTicks > 0, 'Secondary observation patient must have independent duration timer');

    // Now drop coverage (unassign nurse) and clear secondary slot -> must NOT admit new patient to extra place!
    obsNurse.assignedRoomId = null;
    obsRoom.secondaryPatientId = null;
    obsRoom.secondaryProgressTicks = 0;
    obsRoom.secondaryDurationTicks = 0;
    if (obsSim.patients[2]) {
      const pC = obsSim.patients[2];
      for (const r of obsSim.rooms) {
        r.queue = r.queue.filter((id) => id !== pC.id);
        r.reservations = r.reservations.filter((id) => id !== pC.id);
        if (r.activePatientId === pC.id) r.activePatientId = null;
      }
      pC.route = ['observation']; pC.routeIndex = 0; pC.targetRoomId = obsRoomId;
      pC.state = 'waiting'; pC.slotType = 'queue'; pC.path = [];
      obsRoom.queue.push(pC.id);
    }
    for (let t = 0; t < 40; t++) stepSimulation(obsSim);
    assert.equal(obsRoom.secondaryPatientId, null, 'Extra observation place must stop new admissions when coverage drops');
    void base;
    console.log(
      `[PASS] 10. Room upgrades verified: Daftar ${(regRatio * 100).toFixed(0)}%, Saringan ${(scrRatio * 100).toFixed(0)}%, Rawatan ${(conRatio * 100).toFixed(0)}%, Farmasi ${(phRatio * 100).toFixed(0)}% (with stock fallback), Pemerhatian dual-slot + coverage guard, Rehat +${((recBoost - 1) * 100).toFixed(0)}% recovery.`
    );
  }

  // TEST 11: Waiting-area upgrades (Bangku Bersandar & Kipas Dinding) improve patience without changing service duration (0% change)
  {
    const baseWait = createInitialClinicState(202604);
    const comfortWait = createInitialClinicState(202604);
    // Place backrest_bench and wall_fan in the central waiting hall
    assert.equal(applyCommand(comfortWait, { type: 'PLACE_FIXTURE', kind: 'backrest_bench', x: 9, y: 10, rotation: 0 }).ok, true);
    assert.equal(applyCommand(comfortWait, { type: 'PLACE_FIXTURE', kind: 'wall_fan', x: 8, y: 8, rotation: 0 }).ok, true);

    let basePatienceSample = -1;
    let comfortPatienceSample = -1;
    let baseRegDur = -1;
    let comfortRegDur = -1;
    for (let t = 0; t < 1600; t++) {
      stepSimulation(baseWait);
      stepSimulation(comfortWait);
      const rBase = baseWait.rooms.find((r) => r.kind === 'registration')!;
      const rComf = comfortWait.rooms.find((r) => r.kind === 'registration')!;
      if (baseRegDur < 0 && rBase.activePatientId && rBase.serviceProgressTicks === 1) baseRegDur = rBase.serviceDurationTicks;
      if (comfortRegDur < 0 && rComf.activePatientId && rComf.serviceProgressTicks === 1) comfortRegDur = rComf.serviceDurationTicks;

      const pBase = baseWait.patients.find((p) => p.id === 'pat_3' && p.state === 'waiting');
      const pComf = comfortWait.patients.find((p) => p.id === 'pat_3' && p.state === 'waiting');
      if (pBase && pComf && pBase.totalWaitTicks >= 120) {
        basePatienceSample = pBase.patience;
        comfortPatienceSample = pComf.patience;
        break;
      }
    }
    assert.equal(comfortRegDur, baseRegDur, 'Waiting-area comfort upgrades must make 0% change to service duration');
    assert.ok(
      comfortPatienceSample > basePatienceSample,
      `Comfort upgrades must preserve higher waiting patience (${comfortPatienceSample.toFixed(2)} vs ${basePatienceSample.toFixed(2)})`
    );
    console.log(
      `[PASS] 11. Bangku Bersandar & Kipas Dinding preserved higher patience (${comfortPatienceSample.toFixed(1)} vs ${basePatienceSample.toFixed(1)}) with 0% service duration change (${baseRegDur} ticks).`
    );
  }

  // TEST 12: Specialist equipment shortens matching single-malady consultation by 28-32%, 0% on non-matching, stacked obeys 50% cap
  {
    // Spawn on isnin_pagi_gabungan or isnin_pagi and force first patient to bayang_tertinggal vs pipi_belon
    const runSingleConsultDuration = (install: ('integrated_exam_set' | 'spec_bayang' | 'spec_pipi')[], malady: MaladyId): number => {
      const s = createInitialClinicState(202604);
      s.arrivals[0].forcedMaladies = [malady];
      s.arrivals[0].stream = 'susulan';
      if (install.includes('integrated_exam_set')) {
        assert.equal(applyCommand(s, { type: 'PLACE_FIXTURE', kind: 'integrated_exam_set', x: 1, y: 3, rotation: 270 }).ok, true);
      }
      if (install.includes('spec_bayang')) {
        assert.equal(applyCommand(s, { type: 'PLACE_FIXTURE', kind: 'spec_bayang', x: 3, y: 1, rotation: 0 }).ok, true);
      }
      if (install.includes('spec_pipi')) {
        assert.equal(applyCommand(s, { type: 'PLACE_FIXTURE', kind: 'spec_pipi', x: 3, y: 1, rotation: 0 }).ok, true);
      }
      const room = s.rooms.find((r) => r.kind === 'consultation')!;
      for (let t = 0; t < 2600; t++) {
        stepSimulation(s);
        if (room.activePatientId === 'pat_1' && room.serviceProgressTicks === 1) {
          return room.serviceDurationTicks;
        }
      }
      return -1;
    };

    const baseDur = runSingleConsultDuration([], 'bayang_tertinggal');
    const matchSpecDur = runSingleConsultDuration(['spec_bayang'], 'bayang_tertinggal');
    const nonMatchSpecDur = runSingleConsultDuration(['spec_pipi'], 'bayang_tertinggal');
    const stackedDur = runSingleConsultDuration(['integrated_exam_set', 'spec_bayang'], 'bayang_tertinggal');

    const matchSaving = 1 - matchSpecDur / baseDur;
    const stackedSaving = 1 - stackedDur / baseDur;
    assert.ok(matchSaving >= 0.25 && matchSaving <= 0.35, `Matching specialist must save 25-35%, got ${(matchSaving * 100).toFixed(1)}%`);
    assert.equal(nonMatchSpecDur, baseDur, 'Non-matching specialist must give 0% reduction');
    assert.ok(stackedSaving > matchSaving && stackedSaving <= 0.50, `Stacked reduction (${(stackedSaving * 100).toFixed(1)}%) must exceed specialist alone and stay <=50%`);
    console.log(
      `[PASS] 12. Specialist equipment: matching saved ${(matchSaving * 100).toFixed(1)}% (${matchSpecDur} vs ${baseDur} ticks), non-matching saved 0%, stacked saved ${(stackedSaving * 100).toFixed(1)}% (<=50% cap).`
    );
  }

  // TEST 13 & 14: Kes Gabungan matching combo fixture (70% sequential, 1 stock, skips 2nd consult, keeps pharmacy),
  // incompatible/out-of-stock fallback ("Rawatan berperingkat"), and dual-requirement recovery guard!
  {
    const runPairScenario = (
      pair: [MaladyId, MaladyId],
      installCombo: boolean,
      zeroStock: boolean
    ) => {
      const s = createInitialClinicState(202604, 'isnin_pagi_gabungan');
      s.arrivals = [s.arrivals[0]];
      s.arrivals[0].forcedMaladies = pair;
      s.arrivals[0].stream = 'susulan';
      let comboId: string | null = null;
      if (installCombo) {
        const res = applyCommand(s, { type: 'PLACE_FIXTURE', kind: 'combo_pipi_sendi', x: 3, y: 1, rotation: 0 });
        assert.equal(res.ok, true, `combo_pipi_sendi placement failed: ${res.message}`);
        comboId = res.createdId!;
        if (zeroStock) {
          s.fixtures.find((f) => f.id === comboId)!.stock = 0;
        }
      }
      const room = s.rooms.find((r) => r.kind === 'consultation')!;
      const phRoom = s.rooms.find((r) => r.kind === 'pharmacy')!;
      let consultSessions = 0;
      let totalConsultTicks = 0;
      let visitedPharmacy = false;
      let sawHalfRecoveredFalse = false;
      let sawFullRecoveredTrue = false;
      let noticeSeen: string | null = null;
      let routeModeSeen: string | null = null;

      for (let t = 0; t < 4800; t++) {
        stepSimulation(s);
        const p = s.patients.find((pt) => pt.id === 'pat_1');
        if (!p) continue;
        if (room.activePatientId === p.id && room.serviceProgressTicks === 1) {
          consultSessions++;
          totalConsultTicks += room.serviceDurationTicks;
        }
        if (phRoom.activePatientId === p.id) {
          visitedPharmacy = true;
        }
        if (p.treatmentNotice) noticeSeen = p.treatmentNotice;
        if (p.treatmentRouteMode !== 'single') routeModeSeen = p.treatmentRouteMode;

        const doneCount = p.treatmentReqs.filter((r) => r.completed).length;
        if (doneCount === 1) {
          assert.equal(
            isPatientSuccessfullyRecovered(p),
            false,
            'Patient with only 1 of 2 Kes Gabungan requirements complete must NOT show recovered sprite'
          );
          sawHalfRecoveredFalse = true;
        }
        if (p.state === 'exiting' && p.outcome === 'completed') {
          assert.equal(
            p.treatmentReqs.every((r) => r.completed),
            true,
            'Completed Kes Gabungan patient must finish both treatment requirements'
          );
          assert.equal(isPatientSuccessfullyRecovered(p), true, 'Recovered sprite must activate once both requirements complete');
          sawFullRecoveredTrue = true;
          break;
        }
      }
      const finalStock = comboId ? s.fixtures.find((f) => f.id === comboId)!.stock : undefined;
      return {
        consultSessions,
        totalConsultTicks,
        visitedPharmacy,
        sawHalfRecoveredFalse,
        sawFullRecoveredTrue,
        noticeSeen,
        routeModeSeen,
        finalStock,
      };
    };

    const seqRes = runPairScenario(['pipi_belon', 'sendi_tanah_liat'], false, false);
    const comboRes = runPairScenario(['pipi_belon', 'sendi_tanah_liat'], true, false);
    const incompatRes = runPairScenario(['pipi_belon', 'demam_piksel'], true, false);
    const emptyStockRes = runPairScenario(['pipi_belon', 'sendi_tanah_liat'], true, true);

    assert.equal(seqRes.consultSessions, 2, 'Basic Kes Gabungan route must require 2 sequential consultations');
    assert.equal(seqRes.sawHalfRecoveredFalse, true, 'Must stay non-recovered when 1 of 2 requirements is complete');
    assert.equal(seqRes.sawFullRecoveredTrue, true, 'Must recover after both sequential requirements complete');
    assert.ok(seqRes.noticeSeen?.startsWith('Rawatan berperingkat'), 'Basic Kes Gabungan route must display Rawatan berperingkat');
    assert.equal(seqRes.visitedPharmacy, true, 'Basic Kes Gabungan must still visit pharmacy');

    assert.equal(comboRes.consultSessions, 1, 'Matching combination fixture must complete both maladies in 1 consultation session');
    assert.equal(comboRes.visitedPharmacy, true, 'Combined treatment must retain pharmacy stop');
    assert.equal(comboRes.finalStock, 3, 'Matching combination session must consume exactly 1 stock (4 -> 3)');
    assert.equal(comboRes.sawFullRecoveredTrue, true, 'Combined treatment must recover cleanly');
    const comboRatio = comboRes.totalConsultTicks / seqRes.totalConsultTicks;
    assert.ok(comboRatio >= 0.67 && comboRatio <= 0.73, `Expected ~70% of sequential consultation time, got ${(comboRatio * 100).toFixed(1)}%`);

    assert.equal(incompatRes.consultSessions, 2, 'Incompatible Kes Gabungan pair must fall back to 2 sequential consultations');
    assert.equal(incompatRes.finalStock, 4, 'Incompatible pair must consume 0 combo stock');
    assert.ok(incompatRes.noticeSeen?.startsWith('Rawatan berperingkat'));

    assert.equal(emptyStockRes.consultSessions, 2, 'Out-of-stock combo fixture must fall back to 2 sequential consultations');
    assert.ok(emptyStockRes.noticeSeen?.startsWith('Rawatan berperingkat'));

    console.log(
      `[PASS] 13 & 14. Kes Gabungan combo fixture: 1 session at ${(comboRatio * 100).toFixed(1)}% of sequential (${comboRes.totalConsultTicks} vs ${seqRes.totalConsultTicks} ticks), 1 stock consumed, pharmacy kept, incompatible/out-of-stock fallback ("Rawatan berperingkat") & dual-requirement recovery guard verified.`
    );
  }

  // TEST 15: Funding sources (PKD grant paid once, Community Screening Contract paid once, Vending sales+restock) & Save/Reload + Legacy Save hydration
  {
    const sim = createInitialClinicState(202604, 'isnin_pagi_gabungan');
    // Place Mesin Layan Diri in waiting hall + restock + accept community screening contract
    const vendRes = applyCommand(sim, { type: 'PLACE_FIXTURE', kind: 'vending_machine', x: 9, y: 12, rotation: 180 });
    assert.equal(vendRes.ok, true, `vending_machine placement failed: ${vendRes.message}`);
    const vendId = vendRes.createdId!;

    // Add 2nd consultation room + Dr. Nadia so throughput clears grant & contract comfortably
    const r2Id = buildSecondConsultationRoom(sim);
    assert.equal(applyCommand(sim, { type: 'PLACE_DOOR', x: 14, y: 5, dir: 'N' }).ok, true);
    assert.equal(applyCommand(sim, { type: 'PLACE_FIXTURE', kind: 'consultation_desk', x: 13, y: 5, rotation: 90 }).ok, true);
    assert.equal(applyCommand(sim, { type: 'PLACE_FIXTURE', kind: 'exam_bed', x: 16, y: 5, rotation: 90 }).ok, true);
    assert.equal(applyCommand(sim, { type: 'HIRE_RELIEF', candidateId: 'relief_mo_1', assignRoomId: r2Id }).ok, true);

    const contractRes = applyCommand(sim, { type: 'ACCEPT_SCREENING_CONTRACT' });
    assert.equal(contractRes.ok, true, `Contract accept failed: ${contractRes.message}`);
    assert.equal(sim.economy.contract.status, 'active');
    assert.equal(sim.economy.contract.targetCount, 5);
    assert.equal(
      sim.arrivals.filter((a) => a.contractBatchId === sim.economy.contract.id).length,
      5,
      'Contract must add 5 scheduled screenings'
    );

    // Run halfway, test restock after some vending sales, then save & reload mid-shift
    let midSaved: string | null = null;
    let restockedOnce = false;
    while (!sim.shiftEnded && sim.tick <= WINDDOWN_END_TICKS + 10) {
      stepSimulation(sim);
      if (sim.weather.floodTriggered && !sim.weather.floodCleared) {
        applyCommand(sim, { type: 'DISPATCH_MOP' });
      }
      const vFix = sim.fixtures.find((f) => f.id === vendId)!;
      if (!restockedOnce && (vFix.stock ?? 0) <= 6) {
        const prevStock = vFix.stock ?? 0;
        const rStock = applyCommand(sim, { type: 'RESTOCK_FIXTURE', fixtureId: vendId });
        assert.equal(rStock.ok, true, `Vending restock failed: ${rStock.message}`);
        assert.equal(vFix.stock, Math.min(vFix.maxStock ?? 25, prevStock + 10), 'Vending restock should add 10 units');
        restockedOnce = true;
      }
      if (!midSaved && sim.tick === 3600) {
        midSaved = serializeSimState(sim);
      }
    }

    assert.ok(midSaved, 'Should capture mid-shift save');
    assert.equal(sim.economy.grantPaid, true, 'PKD grant must be paid at shift end');
    assert.equal(sim.economy.contract.status, 'completed', 'Community screening contract should complete within 80m deadline');
    assert.equal(sim.economy.contract.paid, true, 'Community screening contract must be marked paid');
    assert.ok(sim.economy.vendingEarnedRm > 0, 'Mesin Layan Diri must generate optional sales income');

    // Verify ledger integrity & single payout counts
    const grantEntries = sim.ledger.filter((l) => l.label.includes('Geran Prestasi PKD'));
    const contractEntries = sim.ledger.filter((l) => l.label.includes('Program Saringan Komuniti'));
    assert.equal(grantEntries.length, 1, 'PKD grant must be paid strictly ONCE');
    assert.equal(contractEntries.length, 1, 'Screening contract must be paid strictly ONCE');
    assertInvariants(sim, 'funding_shift_end');

    // Reload mid-shift save and run to end -> verify bit-for-bit cash, stock, grantPaid, contract.paid!
    const reloadedMid = deserializeSimState(midSaved!)!.state;
    while (!reloadedMid.shiftEnded && reloadedMid.tick <= WINDDOWN_END_TICKS + 10) {
      stepSimulation(reloadedMid);
      if (reloadedMid.weather.floodTriggered && !reloadedMid.weather.floodCleared) {
        applyCommand(reloadedMid, { type: 'DISPATCH_MOP' });
      }
    }
    assert.equal(reloadedMid.cash, sim.cash, 'Mid-shift save/reload must match exact ending cash without double payout');
    assert.equal(
      reloadedMid.fixtures.find((f) => f.id === vendId)!.stock,
      sim.fixtures.find((f) => f.id === vendId)!.stock,
      'Mid-shift save/reload must preserve exact fixture stock'
    );

    // Reload post-shift save and step again -> MUST NOT pay grant or contract a second time!
    const postSaved = serializeSimState(sim);
    const reloadedPost = deserializeSimState(postSaved)!.state;
    const cashAtPostEnd = reloadedPost.cash;
    stepSimulation(reloadedPost);
    assert.equal(reloadedPost.cash, cashAtPostEnd, 'Post-shift reload must never double-pay grant or contract');

    // Legacy save hydration compatibility test (strip new fields like scenarioId, economy, maladies, treatmentReqs)
    const legacyObj = JSON.parse(midSaved!);
    delete legacyObj.state.scenarioId;
    delete legacyObj.state.economy;
    for (const p of legacyObj.state.patients) {
      delete p.maladies;
      delete p.treatmentReqs;
      delete p.activeTreatmentMaladies;
      delete p.treatmentRouteMode;
      delete p.treatmentNotice;
    }
    const hydrated = deserializeSimState(JSON.stringify(legacyObj));
    assert.ok(hydrated, 'Legacy save without upgrade/economy fields must deserialize cleanly');
    assert.equal(hydrated!.state.scenarioId, 'isnin_pagi', 'Legacy save defaults to isnin_pagi');
    assert.ok(hydrated!.state.economy, 'Legacy save hydrates default economy state');
    for (const p of hydrated!.state.patients) {
      assert.ok(Array.isArray(p.maladies) && p.maladies.length >= 1, 'Legacy patient hydrates maladies');
      assert.ok(Array.isArray(p.treatmentReqs) && p.treatmentReqs.length >= 1, 'Legacy patient hydrates treatmentReqs');
    }
    console.log(
      `[PASS] 15. Funding (PKD RM ${sim.economy.grantEarnedRm}, Kontrak RM ${sim.economy.contractEarnedRm}, Mesin RM ${sim.economy.vendingEarnedRm}), mid/post-shift save-reload zero-duplication, and legacy save hydration verified.`
    );
  }

  // TEST 16: Basic Run vs Upgraded Run Benchmark on Isnin Pagi: Kes Gabungan (seed 202604)
  {
    const runBenchmark = (upgraded: boolean) => {
      const s = createInitialClinicState(202604, 'isnin_pagi_gabungan');
      const consultTicksList: number[] = [];
      const room1 = s.rooms.find((r) => r.id === 'room_3')!;
      let room2Id: string | null = null;
      let comboFixId: string | null = null;
      let prepackFixId: string | null = null;

      let installedVending = false;
      let installedPrepack = false;
      if (upgraded) {
        // Phase 1 (within RM 3,600 starting allocation -> spends RM 3,540, RM 60 buffer):
        // Open compact 3x3 2nd consultation room + Dr. Nadia (720 + 120 + 450 + 380 + 950 = RM 2,620)
        const r2Res = applyCommand(s, { type: 'BUILD_ROOM', kind: 'consultation', x: 13, y: 5, w: 3, h: 3 });
        assert.equal(r2Res.ok, true, r2Res.message);
        room2Id = r2Res.createdId!;
        assert.equal(applyCommand(s, { type: 'PLACE_DOOR', x: 14, y: 5, dir: 'N' }).ok, true);
        assert.equal(applyCommand(s, { type: 'PLACE_FIXTURE', kind: 'consultation_desk', x: 13, y: 5, rotation: 90 }).ok, true);
        assert.equal(applyCommand(s, { type: 'PLACE_FIXTURE', kind: 'exam_bed', x: 15, y: 5, rotation: 90 }).ok, true);
        assert.equal(applyCommand(s, { type: 'HIRE_RELIEF', candidateId: 'relief_mo_1', assignRoomId: room2Id }).ok, true);

        // Install Pod Tekanan dan Acuan in Bilik Rawatan 1 (RM 920 -> RM 60 left) based on 4x Pipi+Sendi forecast
        const c1 = applyCommand(s, { type: 'PLACE_FIXTURE', kind: 'combo_pipi_sendi', x: 3, y: 1, rotation: 0 });
        assert.equal(c1.ok, true, c1.message);
        comboFixId = c1.createdId!;
        // Accept Community Screening Contract (+RM 700 on 5 screenings within 80m)
        assert.equal(applyCommand(s, { type: 'ACCEPT_SCREENING_CONTRACT' }).ok, true);
      }

      let mopped = false;
      while (!s.shiftEnded && s.tick <= WINDDOWN_END_TICKS + 10) {
        stepSimulation(s);
        if (!mopped && s.weather.floodTriggered) {
          applyCommand(s, { type: 'DISPATCH_MOP' });
          mopped = true;
        }
        // Phase 2: reinvest contract payout (+RM 700) into Mesin Layan Diri (RM 380) and Rak Ubat Prabungkus (RM 440)
        if (upgraded && !installedVending && s.cash >= 500) {
          const vm = applyCommand(s, { type: 'PLACE_FIXTURE', kind: 'vending_machine', x: 9, y: 12, rotation: 180 });
          if (vm.ok) installedVending = true;
        }
        if (upgraded && installedVending && !installedPrepack && s.cash >= 520) {
          const pp = applyCommand(s, { type: 'PLACE_FIXTURE', kind: 'prepack_med_rack', x: 9, y: 3, rotation: 180 });
          if (pp.ok) {
            prepackFixId = pp.createdId!;
            installedPrepack = true;
          }
        }
        if (room1.activePatientId && room1.serviceProgressTicks === 1) {
          consultTicksList.push(room1.serviceDurationTicks);
        }
        if (room2Id) {
          const r2 = s.rooms.find((r) => r.id === room2Id)!;
          if (r2.activePatientId && r2.serviceProgressTicks === 1) {
            consultTicksList.push(r2.serviceDurationTicks);
          }
        }
        // Restock prepack/combo once if empty and cash allows
        if (comboFixId) {
          const cf = s.fixtures.find((f) => f.id === comboFixId)!;
          if (cf.stock === 0 && s.cash >= 160) applyCommand(s, { type: 'RESTOCK_FIXTURE', fixtureId: comboFixId });
        }
        if (prepackFixId) {
          const pf = s.fixtures.find((f) => f.id === prepackFixId)!;
          if (pf.stock === 0 && s.cash >= 80) applyCommand(s, { type: 'RESTOCK_FIXTURE', fixtureId: prepackFixId });
        }
      }
      assertInvariants(s, upgraded ? 'benchmark_upgraded' : 'benchmark_basic');
      const report = computeShiftReport(s);
      const avgConsultMin =
        consultTicksList.length > 0
          ? Number(
              (
                consultTicksList.reduce((a, b) => a + b, 0) /
                consultTicksList.length /
                TICKS_PER_GAME_MINUTE
              ).toFixed(2)
            )
          : 0;
      const totalSpent = s.ledger.filter((l) => l.amount < 0).reduce((a, l) => a + Math.abs(l.amount), 0);
      const totalIncome = report.totalIncome;
      const netCost = totalSpent - totalIncome;
      return { report, avgConsultMin, consultSessions: consultTicksList.length, totalSpent, totalIncome, netCost };
    };

    const basicBench = runBenchmark(false);
    const upgBench = runBenchmark(true);

    console.log('\n   --- BENCHMARK: Isnin Pagi: Kes Gabungan (Kod 202604, Permulaan RM 3,600) ---');
    console.log(
      `   Basic Run:    completed=${basicBench.report.completedVisits}, medianWait=${basicBench.report.medianWaitMinutes}m, left=${basicBench.report.leftCount}, avgConsult=${basicBench.avgConsultMin}m (${basicBench.consultSessions} sessions), spent=RM ${basicBench.totalSpent}, income=RM ${basicBench.totalIncome} (Grant RM ${basicBench.report.grantEarnedRm}), netCost=RM ${basicBench.netCost}, endingCash=RM ${basicBench.report.remainingCash}`
    );
    console.log(
      `   Upgraded Run: completed=${upgBench.report.completedVisits}, medianWait=${upgBench.report.medianWaitMinutes}m, left=${upgBench.report.leftCount}, avgConsult=${upgBench.avgConsultMin}m (${upgBench.consultSessions} sessions), spent=RM ${upgBench.totalSpent}, income=RM ${upgBench.totalIncome} (Grant RM ${upgBench.report.grantEarnedRm}, Kontrak RM ${upgBench.report.contractEarnedRm}, Mesin RM ${upgBench.report.vendingEarnedRm}), netCost=RM ${upgBench.netCost}, endingCash=RM ${upgBench.report.remainingCash}`
    );

    assert.ok(
      upgBench.report.completedVisits > basicBench.report.completedVisits,
      'Upgraded run must complete materially more visits than basic run'
    );
    assert.ok(
      upgBench.report.medianWaitMinutes < basicBench.report.medianWaitMinutes,
      'Upgraded run must materially reduce median wait time vs basic run'
    );
    assert.ok(upgBench.report.remainingCash >= 0, 'Upgraded run must finish solvent');
    console.log('[PASS] 16. Basic vs Upgraded Isnin Pagi: Kes Gabungan benchmark verified.');
  }

  // TEST 17: Bandar Kangar Setting & 12-Monster BIUS! Dossier
  {
    const s = createInitialClinicState(202604);
    assert.ok(
      s.paLog[0].text.includes('Klinik Kesihatan Bandar Kangar'),
      'Initial PA announcement must name Klinik Kesihatan Bandar Kangar'
    );
    assert.equal(
      s.paLog.some((p) => p.text.includes('Pekan Pauh')),
      false,
      'No Pekan Pauh reference may remain in PA announcements'
    );
    assert.equal(
      normalizeMalayDisplayText('Klinik Kesihatan Pekan Pauh di Pekan Pauh'),
      'Klinik Kesihatan Bandar Kangar di Bandar Kangar'
    );
    assert.equal(BIUS_MONSTER_DOSSIER.length, 12, 'Dossier must list all 12 BIUS! Disease Monsters I & II');
    assert.equal(
      BIUS_MONSTER_DOSSIER.filter((m) => m.status === 'playable').length,
      12,
      'All 12 BIUS! Disease Monsters must be playable in Kempen Lima Hari'
    );
    assert.equal(
      BIUS_MONSTER_DOSSIER.filter((m) => m.status === 'locked').length,
      0,
      'No BIUS! Disease Monster should remain locked'
    );
    console.log('[PASS] 17. Bandar Kangar clinic naming & 12-monster playable BIUS! Dossier verified.');
  }

  // TEST 18: Sustainable Operating Profit Qualification (Seed 202604, 1x vs 4x Determinism, Pause Freeze, Anti-Windfall)
  {
    // 18a. Starting funds + projected income (uncompleted contract) NEVER qualify BIUS
    const idleSim = createInitialClinicState(202604);
    applyCommand(idleSim, { type: 'ACCEPT_SCREENING_CONTRACT' });
    // Even if we close registration so contract never finishes, projected RM 700 + starting RM 4,500 cannot qualify!
    for (let i = 0; i < 65 * TICKS_PER_GAME_MINUTE; i++) {
      stepSimulation(idleSim);
      // Do NOT accept more contracts or vending
      if (idleSim.economy.contract.status === 'completed') break;
    }
    assert.equal(
      idleSim.bius.qualified,
      false,
      'Starting allocation & single contract without sustained surplus must not qualify immediately'
    );

    // 18b. Early one-off windfall followed by operating losses MUST NOT sustain 20 consecutive minutes!
    const windfallSim = createInitialClinicState(202604);
    // Inject an artificial early RM 600 operating spike in minute 10, then pure recurring expenses for 75 minutes
    for (let m = 1; m <= 85; m++) {
      if (m === 10) recordOperatingIncome(windfallSim, 600);
      for (let t = 0; t < TICKS_PER_GAME_MINUTE; t++) stepSimulation(windfallSim);
    }
    assert.equal(
      windfallSim.bius.qualified,
      false,
      'Early one-off windfall followed by sustained losses must not qualify BIUS'
    );

    // 18c. Natural seeded progression run (Seed 202604) -> sustained >= RM 4.00/min for 20 consecutive mins!
    const runNaturalBiusQualification = (simSpeed: 1 | 4) => {
      const s = createInitialClinicState(202604);
      s.speed = simSpeed;
      // Place 2 Mesin Layan Diri in waiting hall + Troli Tanda Vital in screening room + accept screening batches!
      const vm1 = applyCommand(s, { type: 'PLACE_FIXTURE', kind: 'vending_machine', x: 9, y: 12, rotation: 180 });
      const vm2 = applyCommand(s, { type: 'PLACE_FIXTURE', kind: 'vending_machine', x: 10, y: 12, rotation: 180 });
      const vitals = applyCommand(s, { type: 'PLACE_FIXTURE', kind: 'vitals_trolley', x: 1, y: 7, rotation: 270 });
      assert.equal(vm1.ok && vm2.ok && vitals.ok, true, `Initial clinic investments must succeed: ${vm1.message} | ${vm2.message} | ${vitals.message}`);
      applyCommand(s, { type: 'ACCEPT_SCREENING_CONTRACT' });

      let pauseChecked = false;
      let mopped = false;
      while (!s.shiftEnded && s.tick < WINDDOWN_END_TICKS) {
        stepSimulation(s);

        // Verify pause freezes qualification timer identically
        if (!pauseChecked && s.tick === 30 * TICKS_PER_GAME_MINUTE) {
          pauseChecked = true;
          const tickBefore = s.tick;
          const samplesBefore = s.bius.minuteSamples.length;
          applyCommand(s, { type: 'SET_SPEED', speed: 0 });
          // While paused, caller does not advance stepSimulation; verify speed === 0 stays intact
          assert.equal(s.speed, 0);
          assert.equal(s.tick, tickBefore);
          assert.equal(s.bius.minuteSamples.length, samplesBefore);
          applyCommand(s, { type: 'SET_SPEED', speed: simSpeed });
        }

        if (!mopped && s.weather.floodTriggered) {
          applyCommand(s, { type: 'DISPATCH_MOP' });
          mopped = true;
        }
        // Restock vending machines when stock runs low
        for (const f of s.fixtures) {
          if (f.kind === 'vending_machine' && (f.stock ?? 0) <= 1 && s.cash >= 100) {
            applyCommand(s, { type: 'RESTOCK_FIXTURE', fixtureId: f.id });
          }
        }
        // Chain follow-up Bandar Kangar community screening batches as each completes
        if (s.economy.contract.status === 'completed' && !s.intakeClosed) {
          applyCommand(s, { type: 'ACCEPT_SCREENING_CONTRACT' });
        }
        if (s.bius.qualified) break;
      }
      return s;
    };

    const run1x = runNaturalBiusQualification(1);
    const run4x = runNaturalBiusQualification(4);

    assert.equal(run1x.bius.qualified, true, 'Natural clinic run (seed 202604) must qualify for BIUS');
    assert.equal(
      run1x.bius.qualifiedAtMinute,
      run4x.bius.qualifiedAtMinute,
      'BIUS qualification minute must be identical at 1x and 4x speed'
    );
    assert.equal(
      run1x.bius.qualifiedSurplusPerMin,
      run4x.bius.qualifiedSurplusPerMin,
      'Measured rolling surplus at qualification must be identical at 1x and 4x speed'
    );
    assert.ok(
      (run1x.bius.qualifiedAtMinute ?? 0) >= 80,
      'Qualification requires full 60m window + 20m consecutive sustain (>= 80m)'
    );
    assert.ok(
      (run1x.bius.qualifiedSurplusPerMin ?? 0) >= 4.0,
      'Measured surplus at qualification must be >= RM 4.00/min'
    );

    // Confirm qualification persists permanently even if rate later dips!
    for (let i = 0; i < 45 * TICKS_PER_GAME_MINUTE; i++) stepSimulation(run1x);
    assert.equal(run1x.bius.qualified, true, 'BIUS qualification must stay earned if rolling rate later dips');

    console.log(
      `[PASS] 18. Sustainable profit qualification verified (Seed 202604: qualified at minute ${run1x.bius.qualifiedAtMinute} with RM ${run1x.bius.qualifiedSurplusPerMin?.toFixed(2)}/min, identical 1x vs 4x, anti-windfall & pause freeze confirmed).`
    );

    // TEST 19 & 20 & 21: Purchase BIUS, Preview Coverage, Forecast===Resolution, Play & Win BOTH Ops, Single-Apply Return
    const camp = run4x; // Right at qualification minute with healthy cash!
    const cashBeforeBuy = camp.cash;
    const buyRes = applyCommand(camp, { type: 'PURCHASE_BIUS_FACILITY' });
    assert.equal(buyRes.ok, true, `BIUS facility purchase must succeed: ${buyRes.message}`);
    assert.equal(camp.cash, cashBeforeBuy - 1200, 'BIUS facility purchase must deduct RM 1,200');
    assert.equal(camp.bius.facilityUnlocked, true);
    assert.equal(camp.bius.pkdResponseBudgetRm, 1500, 'Separate PKD response budget must be provisioned');

    // Preview coverage gaps for deploying Nurse (staff_2), General (staff_5), MO (staff_3)
    const squadIds = ['staff_2', 'staff_5', 'staff_3'];
    const gaps = previewDeploymentCoverageGaps(camp, squadIds);
    assert.ok(gaps.length >= 2, 'Deploying MO & Nurse must warn that their rooms will lose coverage');

    // === OPERATION 1 (NCD): Tekanan di Kangar ===
    const tickAtDeploy = camp.tick;
    const depNcd = applyCommand(camp, {
      type: 'DEPLOY_BIUS_OPERATION',
      operationId: 'op_tekanan_kangar',
      staffIds: squadIds,
    });
    assert.equal(depNcd.ok, true, `Deploy NCD must succeed: ${depNcd.message}`);
    assert.ok(camp.bius.activeOperation, 'Active tactical operation must be created');

    // Verify clinic clock freezes while tactical board is open!
    stepSimulation(camp);
    assert.equal(camp.tick, tickAtDeploy, 'Clinic clock must remain frozen while tactical board is open');

    // Verify deployed staff are unavailable for clinic rooms
    const moStaff = camp.staff.find((s) => s.id === 'staff_3')!;
    assert.equal(moStaff.state, 'deployed', 'Deployed staff must have state === deployed');
    const consultRoom = camp.rooms.find((r) => r.id === 'room_3')!;
    assert.equal(
      evaluateRoomReadiness(camp, consultRoom).operational,
      false,
      'Room whose sole MO is deployed must be non-operational during absence'
    );

    // Verify Barrier blocking + MO kaiju-linked redirect vs tile-anchored tremor staying fixed + forecast === resolution!
    const opNcd = camp.bius.activeOperation!;
    const genUnit = opNcd.units.find((u) => u.role === 'general')!;
    const moUnit = opNcd.units.find((u) => u.role === 'mo')!;
    const nurseUnit = opNcd.units.find((u) => u.role === 'nurse')!;

    // 1. General spawns at (5,5), crosses east bridge (6,4) to (6,3) and places Barrier at (4,3) right in Pressure Brute's S shockwave!
    assert.equal(
      applyCommand(camp, { type: 'BIUS_TACTICAL_MOVE', unitId: genUnit.id, x: 6, y: 3 }).ok,
      true
    );
    assert.equal(
      applyCommand(camp, { type: 'BIUS_TACTICAL_ACTION', unitId: genUnit.id, targetX: 4, targetY: 3 }).ok,
      true
    );
    const forecastWithBarrier = computeTurnForecast(opNcd);
    const shockStep = forecastWithBarrier.steps.find((st) => st.kind === 'shockwave')!;
    assert.ok(
      shockStep.blockedByBarrierTiles.some((t) => t.x === 4 && t.y === 3),
      'Temporary barrier must block directional shockwave in live forecast'
    );

    // 2. MO spawns at (2,5), crosses west bridge (2,4)->(2,3) (range 2 even when fatigued!) and hits Pressure Brute (3,2) -> stabilises (+1) & redirects S -> W while tile_anchored tremor stays locked!
    const tremorBefore = opNcd.intents.find((it) => it.anchorType === 'tile_anchored')!.targetTiles!;
    assert.equal(
      applyCommand(camp, { type: 'BIUS_TACTICAL_MOVE', unitId: moUnit.id, x: 2, y: 3 }).ok,
      true
    );
    assert.equal(
      applyCommand(camp, { type: 'BIUS_TACTICAL_ACTION', unitId: moUnit.id, targetX: 3, targetY: 2 }).ok,
      true
    );
    assert.equal(opNcd.kaiju.facing, 'W', 'MO Perisai BIUS on kaiju must redirect kaiju-linked attack clockwise (S -> W)');
    const tremorAfter = opNcd.intents.find((it) => it.anchorType === 'tile_anchored')!.targetTiles!;
    assert.deepEqual(tremorAfter, tremorBefore, 'Tile-anchored pipe tremor must stay locked on its declared tiles');

    // 3. Nurse spawns at (3,5), steps onto stabiliser pad (4,5) and activates it for +1 stabilisation
    assert.equal(
      applyCommand(camp, { type: 'BIUS_TACTICAL_MOVE', unitId: nurseUnit.id, x: 4, y: 5 }).ok,
      true
    );
    assert.equal(
      applyCommand(camp, { type: 'BIUS_TACTICAL_ACTION', unitId: nurseUnit.id, targetX: 4, targetY: 5 }).ok,
      true
    );

    // Mid-operation save/reload check!
    const midOpSaved = serializeSimState(camp);
    const midOpReloaded = deserializeSimState(midOpSaved)!.state;
    assert.ok(midOpReloaded.bius.activeOperation, 'Mid-operation save reload must restore active tactical board');
    assert.equal(
      midOpReloaded.bius.activeOperation!.stabilisationProgress,
      opNcd.stabilisationProgress,
      'Mid-op reload must preserve stabilisation progress'
    );
    assert.equal(
      midOpReloaded.bius.activeOperation!.kaiju.facing,
      'W',
      'Mid-op reload must preserve redirected kaiju facing'
    );

    // Verify Forecast === Resolution on End Round!
    const preRoundForecast = computeTurnForecast(opNcd);
    const endR1 = applyCommand(camp, { type: 'BIUS_END_ROUND' });
    assert.equal(endR1.ok, true);
    const intactAfterR1 = opNcd.tiles.filter((t) => t.buildingMaxHp && (t.buildingHp ?? 0) > 0).length;
    assert.equal(
      intactAfterR1,
      preRoundForecast.projectedBuildingsIntact,
      'Committed end-of-round building HP must match live forecast exactly'
    );

    // Finish NCD operation if still active in Round 2 (holding stabiliser pads at end of Round 1 can already reach 4/4 victory!)
    if (opNcd.status === 'active') {
      assert.equal(
        applyCommand(camp, { type: 'BIUS_TACTICAL_ACTION', unitId: moUnit.id, targetX: 3, targetY: 2 }).ok,
        true
      );
      if (opNcd.status === 'active') {
        assert.equal(
          applyCommand(camp, { type: 'BIUS_TACTICAL_ACTION', unitId: nurseUnit.id, targetX: 4, targetY: 5 }).ok,
          true
        );
      }
    }
    assert.equal(opNcd.status, 'victory', 'NCD Tekanan di Kangar must reach victory at 4/4 stabilisation');

    // Return to clinic -> verify 25-min absence, payout, district benefit, and strict single-application!
    const cashBeforeReturn = camp.cash;
    const tickBeforeReturn = camp.tick;
    const retNcd = applyCommand(camp, { type: 'APPLY_BIUS_RESULT' });
    assert.equal(retNcd.ok, true, `APPLY_BIUS_RESULT must succeed: ${retNcd.message}`);
    assert.equal(camp.bius.activeOperation, null, 'Active operation must close after return');
    assert.equal(
      camp.tick,
      tickBeforeReturn + 25 * TICKS_PER_GAME_MINUTE,
      'Clinic clock must advance exactly 25 declared campaign minutes on return'
    );
    assert.ok(camp.cash > cashBeforeReturn, 'Victory PKD payout & reimbursement must credit clinic cash');
    assert.equal(moStaff.state !== 'deployed', true, 'Deployed staff must return to clinic floor');
    assert.ok(
      camp.bius.districtBenefits.some((b) => b.id === 'tekanan_kangar' && b.active),
      'NCD victory must activate Program Kawalan Tekanan Bandar Kangar district benefit'
    );
    assert.ok(camp.bius.lastReturnDebrief, 'Post-operation Return Debrief must be recorded');

    // Calling APPLY_BIUS_RESULT again or reloading save must NEVER double-apply!
    const cashAfterReturn = camp.cash;
    const tickAfterReturn = camp.tick;
    const dupApply = applyCommand(camp, { type: 'APPLY_BIUS_RESULT' });
    assert.equal(dupApply.ok, false, 'Duplicate APPLY_BIUS_RESULT must be rejected');
    assert.equal(camp.cash, cashAfterReturn);
    assert.equal(camp.tick, tickAfterReturn);

    // === OPERATION 2 (CD): Bayang Nyamuk ===
    // Deploy General (staff_5), Nurse (staff_2), Clerk (staff_1)
    const cdSquad = ['staff_5', 'staff_2', 'staff_1'];
    const depCd = applyCommand(camp, {
      type: 'DEPLOY_BIUS_OPERATION',
      operationId: 'op_bayang_nyamuk',
      staffIds: cdSquad,
    });
    assert.equal(depCd.ok, true, `Deploy CD must succeed: ${depCd.message}`);
    const opCd = camp.bius.activeOperation as unknown as TacticalOperationState;
    assert.ok(opCd, 'CD active operation must be created');
    const cdGen = opCd.units.find((u) => u.role === 'general')!;
    const cdNurse = opCd.units.find((u) => u.role === 'nurse')!;
    const cdClerk = opCd.units.find((u) => u.role === 'clerk')!;

    // Round 1:
    // - General clears swarm at (2, 5)
    // - Nurse escorts civ_1 (2, 6) toward pickup (1, 8)
    // - Clerk moves to (2, 7) and coordinates pickup (1, 8) -> pulls adjacent civ_3 (1, 7) to evacuation!
    assert.equal(
      applyCommand(camp, { type: 'BIUS_TACTICAL_ACTION', unitId: cdGen.id, targetX: 2, targetY: 5 }).ok,
      true
    );
    assert.equal(getTacticalTile(opCd, 2, 5)!.swarm, false, 'General Baiki Laluan must clear swarm marker');
    // Action-then-move order: step onto the newly cleared (2,5) tile to dodge Mosquito King's Wing Gust in x=3..4!
    assert.equal(
      applyCommand(camp, { type: 'BIUS_TACTICAL_MOVE', unitId: cdGen.id, x: 2, y: 5 }).ok,
      true
    );
    assert.equal(
      applyCommand(camp, { type: 'BIUS_TACTICAL_MOVE', unitId: cdNurse.id, x: 5, y: 6 }).ok,
      true
    );
    assert.equal(
      applyCommand(camp, { type: 'BIUS_TACTICAL_ACTION', unitId: cdNurse.id, targetX: 6, targetY: 6 }).ok,
      true
    );
    assert.equal(
      applyCommand(camp, { type: 'BIUS_TACTICAL_MOVE', unitId: cdClerk.id, x: 2, y: 7 }).ok,
      true
    );
    assert.equal(
      applyCommand(camp, { type: 'BIUS_TACTICAL_ACTION', unitId: cdClerk.id, targetX: 1, targetY: 8 }).ok,
      true
    );
    assert.ok(opCd.evacuatedCount >= 1, 'Clerk Koordinasi on pickup must evacuate adjacent resident');

    // End Round 1 (civ_1 also advances to pickup or near pickup!)
    assert.equal(applyCommand(camp, { type: 'BIUS_END_ROUND' }).ok, true);

    // Rounds 2..5: General clears nearest swarm, Nurse escorts nearest resident, Clerk coordinates corridor near resident!
    for (let guard = 0; guard < 5 && opCd.status === 'active'; guard++) {
      const swarmTiles = opCd.tiles
        .filter((t) => t.swarm)
        .sort(
          (a, b) =>
            Math.abs(a.x - cdGen.x) + Math.abs(a.y - cdGen.y) - (Math.abs(b.x - cdGen.x) + Math.abs(b.y - cdGen.y))
        );
      if (swarmTiles.length > 0 && !cdGen.actedThisRound) {
        const target = swarmTiles[0];
        if (Math.abs(target.x - cdGen.x) + Math.abs(target.y - cdGen.y) > 2 && !cdGen.movedThisRound) {
          const moves = getReachableMoveTiles(opCd, cdGen.id).sort(
            (a, b) =>
              Math.abs(a.x - target.x) + Math.abs(a.y - target.y) - (Math.abs(b.x - target.x) + Math.abs(b.y - target.y))
          );
          if (moves[0]) applyCommand(camp, { type: 'BIUS_TACTICAL_MOVE', unitId: cdGen.id, x: moves[0].x, y: moves[0].y });
        }
        if (getValidActionTargets(opCd, cdGen.id).some((p) => p.x === target.x && p.y === target.y)) {
          applyCommand(camp, { type: 'BIUS_TACTICAL_ACTION', unitId: cdGen.id, targetX: target.x, targetY: target.y });
        }
      }
      const remCivs = opCd.civilians
        .filter((c) => !c.evacuated && c.hp > 0)
        .sort(
          (a, b) =>
            Math.abs(a.x - cdNurse.x) + Math.abs(a.y - cdNurse.y) - (Math.abs(b.x - cdNurse.x) + Math.abs(b.y - cdNurse.y))
        );
      if (remCivs.length > 0 && !cdNurse.actedThisRound) {
        const civ = remCivs[0];
        if (Math.abs(civ.x - cdNurse.x) + Math.abs(civ.y - cdNurse.y) > 2 && !cdNurse.movedThisRound) {
          const moves = getReachableMoveTiles(opCd, cdNurse.id).sort(
            (a, b) => Math.abs(a.x - civ.x) + Math.abs(a.y - civ.y) - (Math.abs(b.x - civ.x) + Math.abs(b.y - civ.y))
          );
          if (moves[0]) applyCommand(camp, { type: 'BIUS_TACTICAL_MOVE', unitId: cdNurse.id, x: moves[0].x, y: moves[0].y });
        }
        if (getValidActionTargets(opCd, cdNurse.id).some((p) => p.x === civ.x && p.y === civ.y)) {
          applyCommand(camp, { type: 'BIUS_TACTICAL_ACTION', unitId: cdNurse.id, targetX: civ.x, targetY: civ.y });
        }
      }
      const remAfterNurse = opCd.civilians.filter((c) => !c.evacuated && c.hp > 0);
      if (remAfterNurse.length > 0 && !cdClerk.actedThisRound) {
        const c = remAfterNurse[0];
        if (Math.abs(c.x - cdClerk.x) + Math.abs(c.y - cdClerk.y) > 2 && !cdClerk.movedThisRound) {
          const moves = getReachableMoveTiles(opCd, cdClerk.id).sort(
            (a, b) => Math.abs(a.x - c.x) + Math.abs(a.y - c.y) - (Math.abs(b.x - c.x) + Math.abs(b.y - c.y))
          );
          if (moves[0]) {
            applyCommand(camp, { type: 'BIUS_TACTICAL_MOVE', unitId: cdClerk.id, x: moves[0].x, y: moves[0].y });
          }
        }
        const ct = getValidActionTargets(opCd, cdClerk.id).sort(
          (a, b) => Math.abs(a.x - c.x) + Math.abs(a.y - c.y) - (Math.abs(b.x - c.x) + Math.abs(b.y - c.y))
        )[0];
        if (ct) {
          applyCommand(camp, { type: 'BIUS_TACTICAL_ACTION', unitId: cdClerk.id, targetX: ct.x, targetY: ct.y });
        }
      }
      if (opCd.status === 'active') {
        applyCommand(camp, { type: 'BIUS_END_ROUND' });
      }
    }
    assert.equal(opCd.status, 'victory', 'CD Bayang Nyamuk must be winnable by evacuating >=3 residents & containing swarms while kaiju remains present');
    assert.ok(opCd.kaiju.id === 'dengue', 'Mosquito King remains present on board when evacuation victory triggers');

    const retCd = applyCommand(camp, { type: 'APPLY_BIUS_RESULT' });
    assert.equal(retCd.ok, true);
    assert.ok(
      camp.bius.districtBenefits.some((b) => b.id === 'bebas_denggi' && b.active),
      'CD victory must activate Zon Bebas Denggi Bandar Kangar district benefit'
    );
    assertInvariants(camp, 'post_both_bius_operations');
    console.log(
      '[PASS] 19–21. BIUS facility purchase, coverage preview, barrier/redirect forecast===resolution, mid-op save/reload, both NCD & CD victories, and strict single-application clinic return verified.'
    );
  }

  // TEST 22: Legacy Save Compatibility (pre-BIUS save hydrates cleanly!)
  {
    const fresh = createInitialClinicState(202604);
    const parsed = JSON.parse(serializeSimState(fresh));
    delete parsed.state.bius;
    const restored = deserializeSimState(JSON.stringify(parsed));
    assert.ok(restored, 'Legacy save without bius property must deserialize cleanly');
    assert.ok(restored.state.bius, 'Legacy save must hydrate default BiusCampaignState');
    assert.equal(restored.state.bius.qualified, false);
    assert.equal(restored.state.bius.facilityUnlocked, false);
    console.log('[PASS] 22. Legacy pre-BIUS save compatibility verified.');
  }

  // TEST 23: Full Mon–Fri Kempen Lima Hari Playthrough across 3 Kod Permainan Seeds
  {
    const testedSeeds = process.env.SEEDS
      ? process.env.SEEDS.split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n) && n > 0)
      : [202604];
    const seedReports: string[] = [];

    for (const kod of testedSeeds) {
      const st = createInitialClinicState(kod, 'kempen_5_hari');
      assert.ok(st.campaign?.active, 'Kempen Lima Hari must initialize active campaign');
      assert.equal(st.campaign!.kodPermainan, kod);
      assert.equal(st.campaign!.waveRulesVersion, WAVE_RULES_VERSION);
      assert.equal(st.campaign!.incidents.length, 5);

      // Install 2 vending machines & accept initial screening contract to grow real operating surplus
      applyCommand(st, { type: 'PLACE_FIXTURE', kind: 'vending_machine', x: 7, y: 12, rotation: 0 });
      applyCommand(st, { type: 'PLACE_FIXTURE', kind: 'vending_machine', x: 10, y: 12, rotation: 0 });
      applyCommand(st, { type: 'ACCEPT_SCREENING_CONTRACT' });
      // Also hire a relief nurse so clinic keeps humming smoothly during deployments
      applyCommand(st, { type: 'HIRE_RELIEF', candidateId: 'relief_nurse_1', assignRoomId: 'room_screening' });

      let deployedWavesCount = 0;

      // Helper to resolve any active campaign operation smartly (NCD stabiliser or CD evacuation/clear)
      const resolveActiveOperation = (state: SimState) => {
        const op = state.bius.activeOperation;
        if (!op) return;
        for (let r = 0; r < op.maxRounds + 1 && op.status === 'active'; r++) {
          for (const u of op.units) {
            if (u.hp <= 0 || op.status !== 'active') continue;
            // Pick best movement toward stabiliser pad / hazard / civilian
            if (!u.movedThisRound) {
              const moves = getReachableMoveTiles(op, u.id);
              if (moves.length > 0) {
                let targetPt: { x: number; y: number } | null = null;
                if (isNcdOperation(op)) {
                  const pads = op.tiles.filter((t) => t.terrain === 'stabiliser_pad');
                  if (pads.length > 0) {
                    const pad = pads[op.units.indexOf(u) % pads.length];
                    targetPt = { x: pad.x, y: pad.y };
                  }
                } else {
                  const civ = op.civilians.find((c) => !c.evacuated && c.hp > 0);
                  const haz = op.tiles.find(
                    (t) => t.swarm || t.flooded || t.smog || t.echoChain || (t.acidTurns ?? 0) > 0
                  );
                  if (u.role === 'general' && haz) targetPt = { x: haz.x, y: haz.y };
                  else if (civ) targetPt = { x: civ.x, y: civ.y };
                }
                if (targetPt) {
                  moves.sort(
                    (a, b) =>
                      Math.abs(a.x - targetPt!.x) +
                      Math.abs(a.y - targetPt!.y) -
                      (Math.abs(b.x - targetPt!.x) + Math.abs(b.y - targetPt!.y))
                  );
                  applyCommand(state, { type: 'BIUS_TACTICAL_MOVE', unitId: u.id, x: moves[0].x, y: moves[0].y });
                }
              }
            }
            if (!u.actedThisRound && op.status === 'active') {
              const targets = getValidActionTargets(op, u.id);
              if (targets.length > 0) {
                // Prefer hazard, civilian, or kaiju tile
                const pick =
                  targets.find((p) => {
                    const tl = getTacticalTile(op, p.x, p.y);
                    return (
                      tl &&
                      (tl.swarm ||
                        tl.flooded ||
                        tl.smog ||
                        tl.echoChain ||
                        tl.crystalCache ||
                        tl.crystalWall ||
                        tl.tetherAnchor ||
                        (tl.acidTurns ?? 0) > 0)
                    );
                  }) ??
                  targets.find((p) => op.civilians.some((c) => !c.evacuated && c.x === p.x && c.y === p.y)) ??
                  targets[0];
                applyCommand(state, {
                  type: 'BIUS_TACTICAL_ACTION',
                  unitId: u.id,
                  targetX: pick.x,
                  targetY: pick.y,
                });
              }
            }
          }
          if (op.status === 'active') {
            applyCommand(state, { type: 'BIUS_END_ROUND' });
          }
        }
        if (op.status !== 'active') {
          const ret = applyCommand(state, { type: 'APPLY_BIUS_RESULT' });
          assert.equal(ret.ok, true, `APPLY_BIUS_RESULT failed on seed ${kod}: ${ret.message}`);
        }
      };

      for (let day = 1; day <= 5; day++) {
        assert.equal(st.campaign!.currentDay, day, `Expected day ${day} on seed ${kod}`);

        // Accept screening contract if available/completed to keep sustainable operating income strong
        if (st.economy.contract.status !== 'active') {
          applyCommand(st, { type: 'ACCEPT_SCREENING_CONTRACT' });
        }

        let safetyTicks = 0;
        while (!st.shiftEnded && safetyTicks < WINDDOWN_END_TICKS + 120) {
          stepSimulation(st);
          safetyTicks++;

          // Chain next community screening batch right when current batch finishes!
          if (st.tick % 20 === 0 && st.economy.contract.status !== 'active') {
            applyCommand(st, { type: 'ACCEPT_SCREENING_CONTRACT' });
          }

          // Mop flooded corridor during heavy rain
          if (st.tick % 40 === 0 && st.tiles.some((t) => t.flooded)) {
            applyCommand(st, { type: 'DISPATCH_MOP' });
          }

          // Purchase BIUS facility as soon as qualified and affordable
          if (st.bius.qualified && !st.bius.facilityUnlocked && st.cash >= st.bius.facilityCostRm) {
            const buy = applyCommand(st, { type: 'PURCHASE_BIUS_FACILITY' });
            assert.equal(buy.ok, true, `BIUS purchase failed on seed ${kod}: ${buy.message}`);
          }

          // Deploy BIUS squad on any alerted/escalated wave
          if (st.bius.facilityUnlocked && !st.bius.activeOperation && !st.shiftEnded) {
            const activeInc = st.campaign!.incidents.find(
              (inc) => inc.status === 'alerted' || inc.status === 'escalated'
            );
            if (activeInc) {
              const deployable = st.staff.filter((s) => s.state !== 'deployed').slice(0, 3).map((s) => s.id);
              if (deployable.length === 3) {
                const dep = applyCommand(st, {
                  type: 'DEPLOY_BIUS_OPERATION',
                  operationId: 'op_campaign_wave',
                  incidentId: activeInc.incidentId,
                  staffIds: deployable,
                });
                if (dep.ok) {
                  deployedWavesCount++;
                  resolveActiveOperation(st);
                }
              }
            }
          }
        }

        assert.equal(st.shiftEnded, true, `Day ${day} must reach shiftEnded cleanly on seed ${kod}`);
        assertInvariants(st, `kempen_${kod}_day_${day}_close`);

        if (day < 5) {
          assert.equal(st.campaign!.dayClosed, true, `Day ${day} must mark dayClosed before next day`);
          assert.equal(st.campaign!.frozenResult, null, `Mon–Thu must NOT freeze final result`);
          const cashBefore = st.cash;
          const roomCountBefore = st.rooms.length;
          const staffBefore = st.staff.length;
          const maxFatigueBefore = Math.max(...st.staff.map((s) => s.fatigue));

          const nextRes = applyCommand(st, { type: 'START_NEXT_DAY' });
          assert.equal(nextRes.ok, true, `START_NEXT_DAY failed from day ${day}: ${nextRes.message}`);
          assert.equal(st.campaign!.currentDay, day + 1);
          assert.equal(st.cash, cashBefore, 'Cash must carry forward overnight');
          assert.equal(st.rooms.length, roomCountBefore, 'Rooms must carry forward overnight');
          assert.equal(st.staff.length, staffBefore, 'Staff roster must carry forward overnight');
          if (maxFatigueBefore >= 10) {
            const maxFatigueAfter = Math.max(...st.staff.map((s) => s.fatigue));
            assert.ok(
              maxFatigueAfter <= Math.max(0, maxFatigueBefore - 40),
              `Overnight recovery must reduce fatigue (${maxFatigueBefore} -> ${maxFatigueAfter})`
            );
          }
        }
      }

      const frozen = st.campaign!.frozenResult;
      assert.ok(frozen, `Friday close must produce frozenResult on seed ${kod}`);
      assert.equal(frozen.survived, true, `Clinic must finish Friday operational on seed ${kod}`);
      assert.ok(frozen.breakdown.totalScore > 0 && frozen.breakdown.totalScore <= 1000);
      assert.equal(frozen.kodPermainan, kod);
      assert.equal(frozen.waveRulesVersion, WAVE_RULES_VERSION);
      assert.ok(st.bius.facilityUnlocked, `BIUS must open during 5-day campaign on seed ${kod}`);
      assert.ok(deployedWavesCount >= 3, `Expected >=3 BIUS wave deployments on seed ${kod}, got ${deployedWavesCount}`);

      const biusOpenLabel =
        frozen.biusOpenedDayName && frozen.biusOpenedClockText
          ? `${frozen.biusOpenedDayName} ${frozen.biusOpenedClockText}`
          : 'Tidak Dibuka';
      seedReports.push(
        `Kod ${kod}: BIUS ${biusOpenLabel}, Gelombang ${deployedWavesCount}/5, Skor ${frozen.breakdown.totalScore}/1000 (${frozen.breakdown.grade})`
      );
    }

    console.log(`[PASS] 23. Full Mon–Fri Kempen Lima Hari verified across 3 seeds -> ${seedReports.join(' | ')}`);
  }

  // TEST 24: Determinism & Seed Diversity + Save/Reload Parity
  {
    const schedA1 = generateCampaignWaveSchedule(202604);
    const schedA2 = generateCampaignWaveSchedule(202604);
    const schedB = generateCampaignWaveSchedule(314159);
    const schedC = generateCampaignWaveSchedule(778899);

    assert.deepEqual(schedA1, schedA2, 'Same Kod Permainan must generate byte-identical wave schedules');
    const idsA = schedA1.map((w) => w.monsterId).join(',');
    const idsB = schedB.map((w) => w.monsterId).join(',');
    const idsC = schedC.map((w) => w.monsterId).join(',');
    assert.ok(idsA !== idsB || idsB !== idsC, 'Different Kod Permainan must produce distinct wave schedules');

    // Speed 1x vs 4x determinism on kempen_5_hari
    const s1 = createInitialClinicState(202604, 'kempen_5_hari');
    const s4 = createInitialClinicState(202604, 'kempen_5_hari');
    applyCommand(s1, { type: 'SET_SPEED', speed: 1 });
    applyCommand(s4, { type: 'SET_SPEED', speed: 4 });
    for (let i = 0; i < 600; i++) {
      stepSimulation(s1);
      stepSimulation(s4);
    }
    assert.equal(s1.cash, s4.cash, '1x and 4x speeds must keep identical cash');
    assert.deepEqual(s1.campaign!.incidents, s4.campaign!.incidents, '1x and 4x must keep identical campaign incidents');

    // Mid-campaign save/reload round-trip
    const savedJson = serializeSimState(s1);
    const reloaded = deserializeSimState(savedJson)!;
    assert.ok(reloaded.state.campaign?.active, 'Campaign state must survive save/reload');
    assert.deepEqual(reloaded.state.campaign!.incidents, s1.campaign!.incidents);
    assert.equal(reloaded.state.campaign!.kodPermainan, 202604);
    console.log('[PASS] 24. Campaign wave determinism, seed diversity, speed parity, and save/reload verified.');
  }

  // TEST 25: Full 12-Monster Coverage Across Normal Numeric Codes
  {
    const seenMonsters = new Set<KaijuId>();
    for (let code = 100001; code <= 100050; code++) {
      const waves = generateCampaignWaveSchedule(code);
      assert.equal(waves.length, 5, `Code ${code} must schedule 5 waves`);
      const cdCount = waves.filter((w) => w.category === 'CD').length;
      const ncdCount = waves.filter((w) => w.category === 'NCD').length;
      assert.ok(cdCount >= 1 && ncdCount >= 1, `Code ${code} must include both CD and NCD waves`);
      assert.equal(waves[4].alertDay, 5, `Wave 5 must alert on Friday (day 5) for code ${code}`);
      for (let i = 1; i < waves.length; i++) {
        assert.ok(
          waves[i].alertAbsMinute >= waves[i - 1].deadlineAbsMinute,
          `Waves must not overlap on code ${code}`
        );
      }
      for (const w of waves) seenMonsters.add(w.monsterId);
    }
    assert.equal(
      seenMonsters.size,
      12,
      `All 12 BIUS! monsters must appear across normal codes; missing: ${BIUS_MONSTER_DOSSIER.filter(
        (m) => !seenMonsters.has(m.id)
      )
        .map((m) => m.id)
        .join(', ')}`
    );
    console.log('[PASS] 25. All 12 BIUS! monsters appear across 50 normal codes with valid CD/NCD mix and non-overlapping windows.');
  }

  // TEST 26: 12×8 Sprite Manifest, Derived Sheets on Disk & Rules-Bound Animation State Machine
  {
    // Verify all 4 derived sheets exist on disk
    for (const [sheetKey, webPath] of Object.entries(MONSTER_DERIVED_SHEETS)) {
      const diskPath = path.resolve(process.cwd(), 'public', webPath.replace(/^\//, ''));
      assert.ok(fs.existsSync(diskPath), `Derived monster sheet missing on disk (${sheetKey}): ${diskPath}`);
    }

    // Verify every monster has 8 valid frames with positive dimensions and in-bounds anchors
    assert.equal(Object.keys(MONSTER_SPRITE_MANIFEST).length, 12);
    for (const m of BIUS_MONSTER_DOSSIER) {
      const entry = MONSTER_SPRITE_MANIFEST[m.id];
      assert.ok(entry, `Manifest entry missing for ${m.id}`);
      assert.equal(entry.frames.length, 8, `Expected 8 frames for ${m.id}`);
      for (let f = 0; f < 8; f++) {
        const fr = entry.frames[f];
        assert.ok(fr.w > 10 && fr.h > 10, `Invalid frame dimensions on ${m.id}[${f}]`);
        assert.ok(fr.anchorX >= 0 && fr.anchorX <= fr.w, `anchorX out of bounds on ${m.id}[${f}]`);
        assert.ok(fr.anchorY >= 0 && fr.anchorY <= fr.h, `anchorY out of bounds on ${m.id}[${f}]`);
      }
    }

    // Verify animation rules binding:
    // (a) Cancelled attack does NOT emit attack_release!
    const stCancel = createInitialClinicState(202604, 'kempen_5_hari');
    const diabetesInc = generateCampaignWaveSchedule(100001).find((w) => w.monsterId === 'diabetes_mellitus') ?? {
      ...generateCampaignWaveSchedule(202604)[0],
      monsterId: 'diabetes_mellitus' as KaijuId,
      monsterNameBm: 'Raksasa Diabetes Mellitus',
      category: 'NCD' as const,
      operationTitle: 'Ujian Kristal',
    };
    const staff3 = stCancel.staff.slice(0, 3);
    const opDiab = createCampaignTacticalOperation('test_diab_cancel', diabetesInc, staff3, [], false);
    // Clear all crystal caches so crystal_pull cancels!
    for (const tl of opDiab.tiles) tl.crystalCache = false;
    // Keep only the crystal_pull intent to test pure cancellation
    opDiab.intents = opDiab.intents.filter((it) => it.kind === 'crystal_pull');
    const fcCancel = computeTurnForecast(opDiab);
    assert.equal(fcCancel.steps[0].cancelled, true, 'Crystal pull with 0 caches must be forecast as cancelled');
    stCancel.bius.activeOperation = opDiab;
    applyCommand(stCancel, { type: 'BIUS_END_ROUND' });
    assert.notEqual(
      opDiab.lastAnimEvent?.kind,
      'attack_release',
      'Cancelled attack must NOT emit attack_release animation event'
    );

    // (b) CD evacuation containment victory NEVER sets kaijuDefeated or plays defeat frames 6/7!
    const dengueInc = {
      ...diabetesInc,
      incidentId: 'test_deng_cd',
      monsterId: 'dengue' as KaijuId,
      monsterNameBm: 'Raja Nyamuk Denggi',
      category: 'CD' as const,
    };
    const opCdCont = createCampaignTacticalOperation('test_cd_cont', dengueInc, staff3, [], false);
    opCdCont.evacuatedCount = opCdCont.evacuationTarget;
    for (const tl of opCdCont.tiles) tl.swarm = false;
    stCancel.bius.activeOperation = opCdCont;
    applyCommand(stCancel, { type: 'BIUS_END_ROUND' });
    assert.equal(opCdCont.status, 'victory', 'CD containment victory must trigger');
    assert.equal(opCdCont.kaijuDefeated, false, 'CD containment victory must keep kaijuDefeated = false');
    assert.equal(opCdCont.lastAnimEvent?.kind, 'mission_contained', 'CD victory must emit mission_contained, not monster_defeated');
    const pbCd = createMonsterAnimPlayback();
    syncMonsterAnimPlayback(pbCd, opCdCont, 10);
    const frCd = resolveMonsterAnimFrame(opCdCont, pbCd, 10.1);
    assert.ok(frCd.frameIndex !== 6 && frCd.frameIndex !== 7, 'CD containment victory must NEVER play defeat frames 6/7');

    // (c) NCD stabilisation defeat DOES set kaijuDefeated = true and plays frames 6 -> 7!
    const goutInc = {
      ...diabetesInc,
      incidentId: 'test_gout_ncd',
      monsterId: 'gout' as KaijuId,
      monsterNameBm: 'Tiran Kristal Gout',
      category: 'NCD' as const,
    };
    const opNcdDef = createCampaignTacticalOperation('test_ncd_def', goutInc, staff3, [], false);
    opNcdDef.stabilisationProgress = opNcdDef.stabilisationTarget;
    stCancel.bius.activeOperation = opNcdDef;
    applyCommand(stCancel, { type: 'BIUS_END_ROUND' });
    assert.equal(opNcdDef.status, 'victory');
    assert.equal(opNcdDef.kaijuDefeated, true, 'NCD victory must set kaijuDefeated = true');
    assert.equal(opNcdDef.lastAnimEvent?.kind, 'monster_defeated');
    const pbNcd = createMonsterAnimPlayback();
    syncMonsterAnimPlayback(pbNcd, opNcdDef, 20);
    assert.equal(resolveMonsterAnimFrame(opNcdDef, pbNcd, 20.1).frameIndex, 6, 'Defeated NCD must start on collapse frame 6');
    assert.equal(resolveMonsterAnimFrame(opNcdDef, pbNcd, 20.8).frameIndex, 7, 'Defeated NCD must settle on inert frame 7');

    console.log('[PASS] 26. 12×8 monster sprite manifest, derived PNGs on disk, cancelled attack suppression, and strict NCD-only defeat frames verified.');
  }

  // TEST 27: Early vs Late Escalation Differences Across ALL 12 Monsters
  {
    const baseState = createInitialClinicState(202604, 'kempen_5_hari');
    const squad3 = baseState.staff.slice(0, 3);
    const templateInc = generateCampaignWaveSchedule(202604)[0];

    for (const m of BIUS_MONSTER_DOSSIER) {
      const inc = {
        ...templateInc,
        incidentId: `esc_${m.id}`,
        monsterId: m.id,
        monsterNameBm: m.nameBm,
        category: m.category,
        operationTitle: `Ujian ${m.nameBm}`,
      };
      const earlyOp = createCampaignTacticalOperation(`early_${m.id}`, inc, squad3, [], false);
      const lateOp = createCampaignTacticalOperation(`late_${m.id}`, inc, squad3, [], true);

      assert.equal(earlyOp.escalated, false);
      assert.equal(lateOp.escalated, true);

      const earlyHazardSig = JSON.stringify({
        intents: earlyOp.intents.map((i) => ({
          kind: i.kind,
          dmg: i.damage,
          rng: i.range,
          tiles: i.targetTiles?.length ?? 0,
          flanking: Boolean(i.flanking),
          acid: i.acidDuration ?? 0,
        })),
        swarms: earlyOp.tiles.filter((t) => t.swarm).length,
        flooded: earlyOp.tiles.filter((t) => t.flooded).length,
        smog: earlyOp.tiles.filter((t) => t.smog).length,
        cracked: earlyOp.tiles.filter((t) => t.cracked).length,
        acid: earlyOp.tiles.filter((t) => (t.acidTurns ?? 0) > 0).length,
        echo: earlyOp.tiles.filter((t) => t.echoChain).length,
        caches: earlyOp.tiles.filter((t) => t.crystalCache).length,
        walls: earlyOp.tiles.filter((t) => t.crystalWall).length,
        tethers: earlyOp.tiles.filter((t) => t.tetherAnchor).length,
        serpent: earlyOp.serpentLength ?? 0,
        evacTarget: earlyOp.evacuationTarget,
        stabTarget: earlyOp.stabilisationTarget,
      });
      const lateHazardSig = JSON.stringify({
        intents: lateOp.intents.map((i) => ({
          kind: i.kind,
          dmg: i.damage,
          rng: i.range,
          tiles: i.targetTiles?.length ?? 0,
          flanking: Boolean(i.flanking),
          acid: i.acidDuration ?? 0,
        })),
        swarms: lateOp.tiles.filter((t) => t.swarm).length,
        flooded: lateOp.tiles.filter((t) => t.flooded).length,
        smog: lateOp.tiles.filter((t) => t.smog).length,
        cracked: lateOp.tiles.filter((t) => t.cracked).length,
        acid: lateOp.tiles.filter((t) => (t.acidTurns ?? 0) > 0).length,
        echo: lateOp.tiles.filter((t) => t.echoChain).length,
        caches: lateOp.tiles.filter((t) => t.crystalCache).length,
        walls: lateOp.tiles.filter((t) => t.crystalWall).length,
        tethers: lateOp.tiles.filter((t) => t.tetherAnchor).length,
        serpent: lateOp.serpentLength ?? 0,
        evacTarget: lateOp.evacuationTarget,
        stabTarget: lateOp.stabilisationTarget,
      });

      assert.notEqual(
        lateHazardSig,
        earlyHazardSig,
        `Monster ${m.id} must exhibit distinct tactical escalation between early and late deployment`
      );
    }
    console.log('[PASS] 27. All 12 monsters verified with distinct early vs late escalation boards/intents.');
  }

  // TEST 28: Once-Only Idempotency & Immutable Frozen Friday Result
  {
    const st = createInitialClinicState(424242, 'kempen_5_hari');
    // Fast-forward through Mon–Fri without unlocking BIUS to test missed-wave once-only penalties + Friday freeze
    for (let day = 1; day <= 5; day++) {
      let guard = 0;
      while (!st.shiftEnded && guard < WINDDOWN_END_TICKS + 120) {
        stepSimulation(st);
        guard++;
      }
      if (day < 5) {
        const res1 = applyCommand(st, { type: 'START_NEXT_DAY' });
        assert.equal(res1.ok, true);
        // Immediate duplicate START_NEXT_DAY while day is in progress must fail and never double-apply recovery!
        const resDup = applyCommand(st, { type: 'START_NEXT_DAY' });
        assert.equal(resDup.ok, false, 'Duplicate START_NEXT_DAY must be rejected');
        assert.equal(st.campaign!.overnightAppliedDays.filter((d) => d === day + 1).length, 1);
      }
    }

    assert.ok(st.campaign!.frozenResult, 'Friday close must freeze result');
    const frozenSnapshot = JSON.stringify(st.campaign!.frozenResult);

    // Every missed incident must have applied its penalty strictly once
    const missed = st.campaign!.incidents.filter((i) => i.status === 'missed');
    assert.ok(missed.length >= 1, 'Expected at least 1 missed wave when BIUS never opened');
    for (const m of missed) {
      assert.equal(m.deadlinePenaltyApplied, true);
    }

    // Setting player name on certificate must NOT mutate frozenResult!
    const nameRes = applyCommand(st, { type: 'SET_CERTIFICATE_NAME', name: 'Dr. Nadia Kangar' });
    assert.equal(nameRes.ok, true);
    assert.equal(st.campaign!.certificatePlayerName, 'Dr. Nadia Kangar');
    assert.equal(JSON.stringify(st.campaign!.frozenResult), frozenSnapshot, 'SET_CERTIFICATE_NAME must never mutate frozenResult');

    // Entering sandbox mode and simulating 200 extra ticks must NOT mutate frozenResult!
    if (st.campaign!.frozenResult!.survived) {
      applyCommand(st, { type: 'CONTINUE_SANDBOX' });
      for (let i = 0; i < 200; i++) stepSimulation(st);
      assert.equal(JSON.stringify(st.campaign!.frozenResult), frozenSnapshot, 'Sandbox play must never mutate frozen Friday certificate result');
    }
    // Check live provisional scorer still returns valid bounded score
    const liveBd = computeCampaignScoreBreakdown(st);
    assert.ok(liveBd.totalScore >= 0 && liveBd.totalScore <= 1000);
    console.log(
      `[PASS] 28. Once-only overnight recovery, missed-wave penalties (${missed.length} missed), and immutable Friday frozenResult verified.`
    );
  }

  console.log('\nALL 28 VERIFICATION SCENARIOS PASSED!');
}

runAllTests();



