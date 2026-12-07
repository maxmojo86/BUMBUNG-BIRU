import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeCampaignScoreBreakdown,
  generateCampaignWaveSchedule,
  WAVE_RULES_VERSION,
} from '../src/bius/campaign';
import { BIUS_MONSTER_DOSSIER } from '../src/bius/dossier';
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
import type { KaijuId } from '../src/bius/types';
import { WINDDOWN_END_TICKS } from '../src/sim/data';
import { applyCommand, checkSimulationInvariants, stepSimulation } from '../src/sim/engine';
import { createInitialClinicState } from '../src/sim/mapBuilder';
import { deserializeSimState, serializeSimState } from '../src/sim/saveLoad';
import type { SimState } from '../src/sim/types';

function assertInvariants(state: SimState, context: string): void {
  const errs = checkSimulationInvariants(state);
  assert.equal(errs.length, 0, `Invariant violation (${context}): ${errs.join('; ')}`);
}

function runCampaignVerification() {
  console.log('=== BUMBUNG BIRU Kempen Lima Hari Verification Suite (Tests 23–28) ===');
  const t0 = Date.now();

  // TEST 23: Full Mon–Fri Kempen Lima Hari Playthrough across Kod Permainan Seeds
  {
    const testedSeeds = process.env.SEEDS
      ? process.env.SEEDS.split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n) && n > 0)
      : [202604, 314159, 778899];
    const seedReports: string[] = [];

    for (const kod of testedSeeds) {
      const seedStart = Date.now();
      const st = createInitialClinicState(kod, 'kempen_5_hari');
      assert.ok(st.campaign?.active, 'Kempen Lima Hari must initialize active campaign');
      assert.equal(st.campaign!.kodPermainan, kod);
      assert.equal(st.campaign!.waveRulesVersion, WAVE_RULES_VERSION);
      assert.equal(st.campaign!.incidents.length, 5);

      // Install 2 vending machines & accept initial screening contract to grow real operating surplus
      applyCommand(st, { type: 'PLACE_FIXTURE', kind: 'vending_machine', x: 7, y: 12, rotation: 0 });
      applyCommand(st, { type: 'PLACE_FIXTURE', kind: 'vending_machine', x: 10, y: 12, rotation: 0 });
      applyCommand(st, { type: 'ACCEPT_SCREENING_CONTRACT' });
      applyCommand(st, { type: 'HIRE_RELIEF', candidateId: 'relief_nurse_1', assignRoomId: 'room_screening' });

      let deployedWavesCount = 0;

      const resolveActiveOperation = (state: SimState) => {
        const op = state.bius.activeOperation;
        if (!op) return;
        for (let r = 0; r < op.maxRounds + 1 && op.status === 'active'; r++) {
          for (const u of op.units) {
            if (u.hp <= 0 || op.status !== 'active') continue;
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
        if (st.economy.contract.status !== 'active') {
          applyCommand(st, { type: 'ACCEPT_SCREENING_CONTRACT' });
        }

        let safetyTicks = 0;
        while (!st.shiftEnded && safetyTicks < WINDDOWN_END_TICKS + 120) {
          stepSimulation(st);
          safetyTicks++;

          if (st.tick % 20 === 0 && st.economy.contract.status !== 'active') {
            applyCommand(st, { type: 'ACCEPT_SCREENING_CONTRACT' });
          }
          if (st.tick % 40 === 0 && st.tiles.some((t) => t.flooded)) {
            applyCommand(st, { type: 'DISPATCH_MOP' });
          }
          if (st.bius.qualified && !st.bius.facilityUnlocked && st.cash >= st.bius.facilityCostRm) {
            const buy = applyCommand(st, { type: 'PURCHASE_BIUS_FACILITY' });
            assert.equal(buy.ok, true, `BIUS purchase failed on seed ${kod}: ${buy.message}`);
          }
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
      const waveMonsters = st.campaign!.incidents.map((i) => `${i.monsterId}(${i.status})`).join(', ');
      seedReports.push(
        `Kod ${kod} [${Date.now() - seedStart}ms]: BIUS ${biusOpenLabel}, Gelombang ${deployedWavesCount}/5 [${waveMonsters}], Skor ${frozen.breakdown.totalScore}/1000 (${frozen.breakdown.grade})`
      );
    }

    for (const r of seedReports) console.log(`   ${r}`);
    console.log('[PASS] 23. Full Mon–Fri Kempen Lima Hari verified across 3 seeds.');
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

    const s1 = createInitialClinicState(202604, 'kempen_5_hari');
    const s4 = createInitialClinicState(202604, 'kempen_5_hari');
    applyCommand(s1, { type: 'SET_SPEED', speed: 1 });
    applyCommand(s4, { type: 'SET_SPEED', speed: 4 });
    for (let i = 0; i < 600; i++) {
      stepSimulation(s1);
      stepSimulation(s4);
    }
    assert.equal(s1.cash, s4.cash, '1x and 4x speeds must keep identical cash');
    assert.deepEqual(s1.campaign!.incidents, s4.campaign!.incidents);

    const savedJson = serializeSimState(s1);
    const reloaded = deserializeSimState(savedJson)!;
    assert.ok(reloaded.state.campaign?.active);
    assert.deepEqual(reloaded.state.campaign!.incidents, s1.campaign!.incidents);
    assert.equal(reloaded.state.campaign!.kodPermainan, 202604);
    console.log('[PASS] 24. Campaign wave determinism, seed diversity, speed parity, and save/reload verified.');
  }

  // TEST 25: Full 12-Monster Coverage Across Normal Numeric Codes
  {
    const seenMonsters = new Set<KaijuId>();
    for (let code = 100001; code <= 100050; code++) {
      const waves = generateCampaignWaveSchedule(code);
      assert.equal(waves.length, 5);
      const cdCount = waves.filter((w) => w.category === 'CD').length;
      const ncdCount = waves.filter((w) => w.category === 'NCD').length;
      assert.ok(cdCount >= 1 && ncdCount >= 1);
      assert.equal(waves[4].alertDay, 5);
      for (let i = 1; i < waves.length; i++) {
        assert.ok(waves[i].alertAbsMinute >= waves[i - 1].deadlineAbsMinute);
      }
      for (const w of waves) seenMonsters.add(w.monsterId);
    }
    assert.equal(seenMonsters.size, 12);
    console.log('[PASS] 25. All 12 BIUS! monsters appear across 50 normal codes with valid CD/NCD mix and non-overlapping windows.');
  }

  // TEST 26: 12×8 Sprite Manifest, Derived Sheets on Disk & Rules-Bound Animation State Machine
  {
    for (const [sheetKey, webPath] of Object.entries(MONSTER_DERIVED_SHEETS)) {
      const diskPath = path.resolve(process.cwd(), 'public', webPath.replace(/^\//, ''));
      assert.ok(fs.existsSync(diskPath), `Derived monster sheet missing on disk (${sheetKey}): ${diskPath}`);
    }
    assert.equal(Object.keys(MONSTER_SPRITE_MANIFEST).length, 12);
    for (const m of BIUS_MONSTER_DOSSIER) {
      const entry = MONSTER_SPRITE_MANIFEST[m.id];
      assert.ok(entry && entry.frames.length === 8);
      for (let f = 0; f < 8; f++) {
        const fr = entry.frames[f];
        assert.ok(fr.w > 10 && fr.h > 10);
        assert.ok(fr.anchorX >= 0 && fr.anchorX <= fr.w);
        assert.ok(fr.anchorY >= 0 && fr.anchorY <= fr.h);
      }
    }

    const stCancel = createInitialClinicState(202604, 'kempen_5_hari');
    const template = generateCampaignWaveSchedule(202604)[0];
    const staff3 = stCancel.staff.slice(0, 3);
    const opDiab = createCampaignTacticalOperation(
      'test_diab_cancel',
      {
        ...template,
        incidentId: 'test_diab',
        monsterId: 'diabetes_mellitus',
        monsterNameBm: 'Raksasa Diabetes Mellitus',
        category: 'NCD',
      },
      staff3,
      [],
      false
    );
    for (const tl of opDiab.tiles) tl.crystalCache = false;
    opDiab.intents = opDiab.intents.filter((it) => it.kind === 'crystal_pull');
    const fcCancel = computeTurnForecast(opDiab);
    assert.equal(fcCancel.steps[0].cancelled, true);
    stCancel.bius.activeOperation = opDiab;
    applyCommand(stCancel, { type: 'BIUS_END_ROUND' });
    assert.notEqual(opDiab.lastAnimEvent?.kind, 'attack_release');

    const opCdCont = createCampaignTacticalOperation(
      'test_cd_cont',
      {
        ...template,
        incidentId: 'test_deng',
        monsterId: 'dengue',
        monsterNameBm: 'Raja Nyamuk Denggi',
        category: 'CD',
      },
      staff3,
      [],
      false
    );
    opCdCont.evacuatedCount = opCdCont.evacuationTarget;
    for (const tl of opCdCont.tiles) tl.swarm = false;
    stCancel.bius.activeOperation = opCdCont;
    applyCommand(stCancel, { type: 'BIUS_END_ROUND' });
    assert.equal(opCdCont.status, 'victory');
    assert.equal(opCdCont.kaijuDefeated, false);
    assert.equal(opCdCont.lastAnimEvent?.kind, 'mission_contained');
    const pbCd = createMonsterAnimPlayback();
    syncMonsterAnimPlayback(pbCd, opCdCont, 10);
    const frCd = resolveMonsterAnimFrame(opCdCont, pbCd, 10.1);
    assert.ok(frCd.frameIndex !== 6 && frCd.frameIndex !== 7);

    const opNcdDef = createCampaignTacticalOperation(
      'test_ncd_def',
      {
        ...template,
        incidentId: 'test_gout',
        monsterId: 'gout',
        monsterNameBm: 'Tiran Kristal Gout',
        category: 'NCD',
      },
      staff3,
      [],
      false
    );
    opNcdDef.stabilisationProgress = opNcdDef.stabilisationTarget;
    stCancel.bius.activeOperation = opNcdDef;
    applyCommand(stCancel, { type: 'BIUS_END_ROUND' });
    assert.equal(opNcdDef.status, 'victory');
    assert.equal(opNcdDef.kaijuDefeated, true);
    assert.equal(opNcdDef.lastAnimEvent?.kind, 'monster_defeated');
    const pbNcd = createMonsterAnimPlayback();
    syncMonsterAnimPlayback(pbNcd, opNcdDef, 20);
    assert.equal(resolveMonsterAnimFrame(opNcdDef, pbNcd, 20.1).frameIndex, 6);
    assert.equal(resolveMonsterAnimFrame(opNcdDef, pbNcd, 20.8).frameIndex, 7);
    console.log('[PASS] 26. 12×8 sprite manifest, derived PNGs, cancelled attack suppression, and NCD-only defeat frames verified.');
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

      const sig = (op: typeof earlyOp) =>
        JSON.stringify({
          intents: op.intents.map((i) => ({
            kind: i.kind,
            dmg: i.damage,
            rng: i.range,
            tiles: i.targetTiles?.length ?? 0,
            flanking: Boolean(i.flanking),
            acid: i.acidDuration ?? 0,
          })),
          swarms: op.tiles.filter((t) => t.swarm).length,
          flooded: op.tiles.filter((t) => t.flooded).length,
          smog: op.tiles.filter((t) => t.smog).length,
          cracked: op.tiles.filter((t) => t.cracked).length,
          acid: op.tiles.filter((t) => (t.acidTurns ?? 0) > 0).length,
          echo: op.tiles.filter((t) => t.echoChain).length,
          caches: op.tiles.filter((t) => t.crystalCache).length,
          walls: op.tiles.filter((t) => t.crystalWall).length,
          tethers: op.tiles.filter((t) => t.tetherAnchor).length,
          serpent: op.serpentLength ?? 0,
          evacTarget: op.evacuationTarget,
          stabTarget: op.stabilisationTarget,
        });

      assert.notEqual(
        sig(lateOp),
        sig(earlyOp),
        `Monster ${m.id} must exhibit distinct tactical escalation between early and late deployment`
      );
    }
    console.log('[PASS] 27. All 12 monsters verified with distinct early vs late escalation boards/intents.');
  }

  // TEST 28: Once-Only Idempotency & Immutable Frozen Friday Result
  {
    const st = createInitialClinicState(424242, 'kempen_5_hari');
    for (let day = 1; day <= 5; day++) {
      let guard = 0;
      while (!st.shiftEnded && guard < WINDDOWN_END_TICKS + 120) {
        stepSimulation(st);
        guard++;
      }
      if (day < 5) {
        assert.equal(applyCommand(st, { type: 'START_NEXT_DAY' }).ok, true);
        assert.equal(applyCommand(st, { type: 'START_NEXT_DAY' }).ok, false);
        assert.equal(st.campaign!.overnightAppliedDays.filter((d) => d === day + 1).length, 1);
      }
    }
    assert.ok(st.campaign!.frozenResult);
    const frozenSnapshot = JSON.stringify(st.campaign!.frozenResult);
    const missed = st.campaign!.incidents.filter((i) => i.status === 'missed');
    assert.ok(missed.length >= 1);
    for (const m of missed) assert.equal(m.deadlinePenaltyApplied, true);

    assert.equal(applyCommand(st, { type: 'SET_CERTIFICATE_NAME', name: 'Dr. Nadia Kangar' }).ok, true);
    assert.equal(JSON.stringify(st.campaign!.frozenResult), frozenSnapshot);

    if (st.campaign!.frozenResult!.survived) {
      applyCommand(st, { type: 'CONTINUE_SANDBOX' });
      for (let i = 0; i < 200; i++) stepSimulation(st);
      assert.equal(JSON.stringify(st.campaign!.frozenResult), frozenSnapshot);
    }
    const liveBd = computeCampaignScoreBreakdown(st);
    assert.ok(liveBd.totalScore >= 0 && liveBd.totalScore <= 1000);
    console.log(
      `[PASS] 28. Once-only overnight recovery, missed-wave penalties (${missed.length} missed), and immutable Friday frozenResult verified.`
    );
  }

  console.log(`\nALL CAMPAIGN TESTS (23–28) PASSED in ${Date.now() - t0}ms!`);
}

runCampaignVerification();
