import assert from 'node:assert/strict';
import { FIXTURE_DEFS } from '../src/sim/data';
import { applyCommand } from '../src/sim/engine';
import { createInitialClinicState } from '../src/sim/mapBuilder';
import { rotateOffset } from '../src/sim/pathfinding';
import type { Fixture, FixtureKind, Patient, Rotation } from '../src/sim/types';
import {
  getBenchSlotGeometry,
  getPatientBenchVisualState,
  resetVisualBenchSeating,
  syncVisualBenchSeating,
} from '../src/render/benchSeating';
import {
  BACK_WALL_H,
  CUTAWAY_WALL_H,
  collectClinicWallLayout,
  gridToScreen,
  isStationaryPatient,
  type Camera,
} from '../src/render/isoRenderer';
import {
  PROP_TILE_FOOTPRINT_LIMIT,
  computeClinicPropPlacement,
} from '../src/render/propSpriteCache';
import {
  CLINIC_PROP_MANIFEST,
  FIXTURE_SPRITE_BINDINGS,
} from '../src/render/propSpriteManifest';

const ROTATIONS: readonly Rotation[] = [0, 90, 180, 270];

function verifyCornerInsideDiamond(
  corner: readonly [number, number],
  anchorX: number,
  anchorY: number,
  scale: number,
  flipX: boolean,
  anchorScreenX: number,
  anchorScreenY: number,
  tileCenterX: number,
  tileCenterY: number,
  zoom: number
): { sx: number; sy: number; extent: number } {
  const localDx = (corner[0] - anchorX) * scale * (flipX ? -1 : 1);
  const localDy = (corner[1] - anchorY) * scale;
  const sx = anchorScreenX + localDx;
  const sy = anchorScreenY + localDy;
  const extent = Math.abs(sx - tileCenterX) / (34 * zoom) + Math.abs(sy - tileCenterY) / (17 * zoom);
  return { sx, sy, extent };
}

console.log('=== 1. Furniture Alignment & Floor-Plate Calibration ===');
{
  const state = createInitialClinicState(202604, 'isnin_pagi', { tutorialMode: true });
  const zooms = [0.63, 1.0];

  // wall_fan must NOT have a sprite binding (uses existing procedural standing fan)
  assert.equal(
    FIXTURE_SPRITE_BINDINGS.wall_fan,
    undefined,
    'wall_fan must use the procedural standing fan, not a wall-mounted prop sprite'
  );

  // Verify queue sign faces its useTile (+Y at 0 deg) across all 4 rotations
  const signBinding = FIXTURE_SPRITE_BINDINGS.sign;
  assert.ok(signBinding, 'sign must be bound to queue_sign');
  assert.deepEqual(FIXTURE_DEFS.sign.useOffset, { dx: 0, dy: 1 });
  assert.deepEqual(signBinding.rotations[0], { view: 'front', flipX: true }, 'sign rot 0 (+Y SW)');
  assert.deepEqual(signBinding.rotations[90], { view: 'rear', flipX: false }, 'sign rot 90 (-X NW)');
  assert.deepEqual(signBinding.rotations[180], { view: 'rear', flipX: true }, 'sign rot 180 (-Y NE)');
  assert.deepEqual(signBinding.rotations[270], { view: 'front', flipX: false }, 'sign rot 270 (+X SE)');

  // Verify every starter fixture in Classic Tutorial Isnin at 63% and 100% zoom
  for (const zoom of zooms) {
    const cam: Camera = { panX: 520, panY: 140, zoom };
    for (const f of state.fixtures) {
      if (!FIXTURE_SPRITE_BINDINGS[f.kind]) continue;
      const center = gridToScreen(f.x + 0.5, f.y + 0.5, cam);
      const p = computeClinicPropPlacement(f, center.x, center.y, zoom);
      assert.ok(p, `Expected placement for starter fixture ${f.kind}`);
      assert.equal(p.anchorScreenX, center.x, `${f.kind} anchorX must match tile center`);
      assert.equal(p.anchorScreenY, center.y, `${f.kind} anchorY must match tile center`);

      const binding = FIXTURE_SPRITE_BINDINGS[f.kind]!;
      const crop = CLINIC_PROP_MANIFEST[binding.propId][p.view];
      assert.ok(crop.floorPlate, `Expected calibrated floorPlate on ${binding.propId}.${p.view}`);

      const leftRes = verifyCornerInsideDiamond(
        crop.floorPlate.left, p.anchorX, p.anchorY, p.scale, p.flipX,
        p.anchorScreenX, p.anchorScreenY, center.x, center.y, zoom
      );
      const rightRes = verifyCornerInsideDiamond(
        crop.floorPlate.right, p.anchorX, p.anchorY, p.scale, p.flipX,
        p.anchorScreenX, p.anchorScreenY, center.x, center.y, zoom
      );
      const nearRes = verifyCornerInsideDiamond(
        crop.floorPlate.near, p.anchorX, p.anchorY, p.scale, p.flipX,
        p.anchorScreenX, p.anchorScreenY, center.x, center.y, zoom
      );

      // Midpoint of left and right plate corners must land directly on tile center
      assert.ok(
        Math.abs((leftRes.sx + rightRes.sx) * 0.5 - center.x) < 1e-6,
        `${f.kind} plate center X must equal tile center X`
      );
      assert.ok(
        Math.abs((leftRes.sy + rightRes.sy) * 0.5 - center.y) < 1e-6,
        `${f.kind} plate center Y must equal tile center Y`
      );

      // All 3 floor-plate corners must fit inside 92% of the tile diamond
      for (const [label, res] of [
        ['left', leftRes],
        ['right', rightRes],
        ['near', nearRes],
      ] as const) {
        assert.ok(
          res.extent <= PROP_TILE_FOOTPRINT_LIMIT + 1e-4,
          `${f.kind} (${p.view}, rot=${f.rotation}, zoom=${zoom}) ${label} corner extent ${res.extent.toFixed(4)} exceeds ${PROP_TILE_FOOTPRINT_LIMIT}`
        );
      }
    }
  }

  // Verify ALL bound FixtureKinds across all 4 rotations and both zooms
  const boundKinds = Object.keys(FIXTURE_SPRITE_BINDINGS) as FixtureKind[];
  for (const kind of boundKinds) {
    for (const rot of ROTATIONS) {
      for (const zoom of zooms) {
        const cam: Camera = { panX: 400, panY: 100, zoom };
        const center = gridToScreen(5.5, 5.5, cam);
        const p = computeClinicPropPlacement({ kind, rotation: rot }, center.x, center.y, zoom);
        assert.ok(p, `Expected placement for ${kind} rot=${rot}`);
        const binding = FIXTURE_SPRITE_BINDINGS[kind]!;
        const crop = CLINIC_PROP_MANIFEST[binding.propId][p.view];
        assert.ok(crop.floorPlate, `Missing floorPlate for ${binding.propId}.${p.view}`);
        for (const corner of [crop.floorPlate.left, crop.floorPlate.right, crop.floorPlate.near]) {
          const res = verifyCornerInsideDiamond(
            corner, p.anchorX, p.anchorY, p.scale, p.flipX,
            p.anchorScreenX, p.anchorScreenY, center.x, center.y, zoom
          );
          assert.ok(
            res.extent <= PROP_TILE_FOOTPRINT_LIMIT + 1e-4,
            `${kind} rot=${rot} zoom=${zoom} extent ${res.extent.toFixed(4)} > ${PROP_TILE_FOOTPRINT_LIMIT}`
          );
        }
      }
    }
  }
  console.log(`   [OK] Verified ${boundKinds.length} bound fixture kinds x 4 rotations x 2 zooms within 92% tile diamond.`);
}

console.log('=== 2. Preview, Deferred, and Installed Placement Parity ===');
{
  const kindsToTest: FixtureKind[] = [
    'consultation_desk',
    'screening_desk',
    'registration_desk',
    'exam_bed',
    'obs_bed',
  ];
  const cam: Camera = { panX: 600, panY: 160, zoom: 0.85 };
  for (const kind of kindsToTest) {
    for (const rot of ROTATIONS) {
      const x = 14;
      const y = 7;
      const def = FIXTURE_DEFS[kind];
      const off = rotateOffset(def.useOffset.dx, def.useOffset.dy, rot);
      const center = gridToScreen(x + 0.5, y + 0.5, cam);

      const previewFixture: Fixture = {
        id: 'preview', kind, x, y, rotation: rot, roomId: null,
        useTile: { x: x + off.dx, y: y + off.dy },
      };
      const deferredFixture: Fixture = {
        id: 'def_1', kind, x, y, rotation: rot, roomId: 'room_3',
        useTile: { x: x + off.dx, y: y + off.dy },
      };
      const installedFixture: Fixture = {
        id: 'fix_99', kind, x, y, rotation: rot, roomId: 'room_3',
        useTile: { x: x + off.dx, y: y + off.dy },
      };

      const pPreview = computeClinicPropPlacement(previewFixture, center.x, center.y, cam.zoom);
      const pDeferred = computeClinicPropPlacement(deferredFixture, center.x, center.y, cam.zoom);
      const pInstalled = computeClinicPropPlacement(installedFixture, center.x, center.y, cam.zoom);

      assert.deepEqual(pPreview, pInstalled, `Preview and installed mismatch for ${kind} rot=${rot}`);
      assert.deepEqual(pDeferred, pInstalled, `Deferred and installed mismatch for ${kind} rot=${rot}`);
    }
  }
  console.log('   [OK] Preview, deferred, and installed desks & beds match identically across all 4 rotations.');
}

console.log('=== 3. Shared Wall Uniqueness, Split Doors, Floor Thresholds & Crossing Occlusion ===');
{
  const state = createInitialClinicState(202604, 'isnin_pagi', { tutorialMode: true });
  // Also build two adjacent rooms in vacant_wing to verify shared room-to-room wall uniqueness
  state.cash = 10000;
  const r1 = applyCommand(state, { type: 'BUILD_ROOM', kind: 'consultation', x: 12, y: 6, w: 4, h: 3 });
  const r2 = applyCommand(state, { type: 'BUILD_ROOM', kind: 'observation', x: 16, y: 6, w: 4, h: 3 });
  assert.ok(r1.ok, `Expected first test room build to succeed: ${r1.message}`);
  assert.ok(r2.ok, `Expected second test room build to succeed: ${r2.message}`);

  const layout = collectClinicWallLayout(state);

  // Zero duplicate edges
  const seenWallKeys = new Set<string>();
  const baseEdgesWithSolidWall = new Set<string>();
  const baseEdgesWithJambs = new Map<string, number>();

  for (const w of layout.walls) {
    assert.ok(!seenWallKeys.has(w.edgeKey), `Duplicate wall segment emitted: ${w.edgeKey}`);
    seenWallKeys.add(w.edgeKey);

    // Every wall/jamb depth must equal exact ground midpoint (midX + midY)
    const expectedDepth = (w.x1 + w.x2) * 0.5 + (w.y1 + w.y2) * 0.5;
    assert.ok(
      Math.abs(w.depth - expectedDepth) < 1e-9,
      `Wall ${w.edgeKey} depth ${w.depth} !== midpoint ${expectedDepth}`
    );

    if (w.isDoorJamb) {
      const base = w.edgeKey.replace(/:jamb[01]$/, '');
      baseEdgesWithJambs.set(base, (baseEdgesWithJambs.get(base) ?? 0) + 1);
    } else {
      baseEdgesWithSolidWall.add(w.edgeKey);
    }
  }

  // Every doorway splits into exactly 2 jambs + 1 floor threshold and has NO solid wall segment
  assert.equal(layout.thresholds.length, state.doors.length, 'Every door must emit a floor-pass threshold');
  for (const th of layout.thresholds) {
    assert.equal(baseEdgesWithJambs.get(th.edgeKey), 2, `Door ${th.edgeKey} must split into 2 jambs`);
    assert.ok(!baseEdgesWithSolidWall.has(th.edgeKey), `Door ${th.edgeKey} must not have a solid span`);
  }

  // Verify tall rear walls, low foreground cutaways, low courtyard borders, and exterior blue trim
  const northOuter = layout.walls.find((w) => w.edgeKey === 'H:2,1-3,1');
  assert.ok(northOuter && northOuter.heightPx === BACK_WALL_H && northOuter.isExteriorRoofEdge);

  const southOuter = layout.walls.find((w) => w.edgeKey === 'H:2,14-3,14');
  assert.ok(southOuter && southOuter.heightPx === CUTAWAY_WALL_H && southOuter.isExteriorRoofEdge);

  const courtyardN = layout.walls.find((w) => w.edgeKey === 'H:7,5-8,5');
  const courtyardS = layout.walls.find((w) => w.edgeKey === 'H:7,8-8,8');
  const courtyardW = layout.walls.find((w) => w.edgeKey === 'V:6,6-6,7');
  const courtyardE = layout.walls.find((w) => w.edgeKey === 'V:9,6-9,7');
  for (const cw of [courtyardN, courtyardS, courtyardW, courtyardE]) {
    assert.ok(cw && cw.heightPx === CUTAWAY_WALL_H && !cw.isExteriorRoofEdge, 'Courtyard border must be low without exterior blue trim');
  }

  // Verify shared room-to-room boundary (x=16, y=6..8) is visited once
  const sharedRoomWall = layout.walls.filter((w) => w.edgeKey === 'V:16,7-16,8');
  assert.equal(sharedRoomWall.length, 1, 'Shared room-to-room wall must be emitted strictly once');

  // Horizontal crossing check: Bilik Rawatan 1 door at H:3,4-4,4 (room (3,3) <-> corridor (3,4))
  const hJamb0 = layout.walls.find((w) => w.edgeKey === 'H:3,4-4,4:jamb0')!;
  const hJamb1 = layout.walls.find((w) => w.edgeKey === 'H:3,4-4,4:jamb1')!;
  const hSolidNeighbor = layout.walls.find((w) => w.edgeKey === 'H:2,4-3,4')!;
  // Inside room (2,3) behind cutaway south wall (2,4)-(3,4): depth 6.0 < 6.5
  assert.ok(2 + 0.5 + (3 + 0.5) < hSolidNeighbor.depth, 'Inside room must sort behind S cutaway wall');
  // In corridor (2,4) in front of cutaway south wall (2,4)-(3,4): depth 7.0 > 6.5
  assert.ok(2 + 0.5 + (4 + 0.5) > hSolidNeighbor.depth, 'Corridor south of cutaway wall must sort in front');
  // Character crossing doorway center (3, 3.5) -> feet (3.5, 4.0) depth 7.5 between jamb0 (7.08) and jamb1 (7.92)
  const hCrossDepth = 3 + 0.5 + (3.5 + 0.5);
  assert.ok(hJamb0.depth < hCrossDepth && hCrossDepth < hJamb1.depth, 'Horizontal door crossing sorts between jambs');

  // Vertical crossing check: Kaunter Daftar door at V:4,11-4,12 (Daftar (3,11) <-> Hall (4,11))
  const vJamb0 = layout.walls.find((w) => w.edgeKey === 'V:4,11-4,12:jamb0')!;
  const vJamb1 = layout.walls.find((w) => w.edgeKey === 'V:4,11-4,12:jamb1')!;
  const vSolidNeighbor = layout.walls.find((w) => w.edgeKey === 'V:4,10-4,11')!;
  assert.ok(3 + 0.5 + (10 + 0.5) < vSolidNeighbor.depth, 'Inside Daftar sorts behind E wall');
  assert.ok(4 + 0.5 + (10 + 0.5) > vSolidNeighbor.depth, 'Hall east of Daftar sorts in front of E wall');
  const vCrossDepth = 3.5 + 0.5 + (11 + 0.5);
  assert.ok(vJamb0.depth < vCrossDepth && vCrossDepth < vJamb1.depth, 'Vertical door crossing sorts between jambs');

  // Tall interior rear wall check: Bilik Saringan north wall H:2,5-3,5 (depth 7.5)
  const saringanNorth = layout.walls.find((w) => w.edgeKey === 'H:2,5-3,5')!;
  assert.equal(saringanNorth.heightPx, BACK_WALL_H);
  assert.ok(2 + 0.5 + (4 + 0.5) < saringanNorth.depth, 'Character in corridor north of Saringan must pass behind tall wall');
  assert.ok(2 + 0.5 + (5 + 0.5) > saringanNorth.depth, 'Character inside Saringan must render in front of tall wall');

  // Crowd offset rule: only stationary patients get offsets
  assert.equal(isStationaryPatient({ state: 'walking', path: [{ x: 3, y: 4 }] }), false);
  assert.equal(isStationaryPatient({ state: 'exiting', path: [] }), false);
  assert.equal(isStationaryPatient({ state: 'arriving', path: [] }), false);
  assert.equal(isStationaryPatient({ state: 'waiting', path: [{ x: 5, y: 8 }] }), false);
  assert.equal(isStationaryPatient({ state: 'waiting', path: [] }), true);
  assert.equal(isStationaryPatient({ state: 'being_served', path: [] }), true);

  console.log(
    `   [OK] Verified ${layout.walls.length} unique wall/jamb segments, ${layout.thresholds.length} floor thresholds, H & V crossing occlusion, and stationary-only crowd offsets.`
  );
}

console.log('=== 4. Bench Layering & Blended Sit/Stand Ground Depth ===');
{
  const state = createInitialClinicState(202604, 'isnin_pagi', { tutorialMode: true });

  // Verify geometry across all 4 rotations
  for (const rot of ROTATIONS) {
    const bench: Fixture = {
      id: `b_${rot}`,
      kind: 'bench',
      x: 7,
      y: 10,
      rotation: rot,
      roomId: null,
      useTile: { x: 7, y: 11 },
    };
    const g = getBenchSlotGeometry(bench);
    const nwWallDepth = bench.x + bench.y + 0.5;
    const seWallDepth = bench.x + bench.y + 1.5;

    assert.ok(g.baseDepth > nwWallDepth, `Bench rot=${rot} base must be in front of N/W wall`);
    assert.ok(g.baseDepth < g.seatDepth, `Bench rot=${rot} base must be behind seated occupant`);
    assert.ok(g.baseDepth < g.standDepth, `Bench rot=${rot} base must be behind standing occupant`);

    if (rot === 90 || rot === 180) {
      assert.equal(g.backrestInFront, true, `Bench rot=${rot} backrest must be in front`);
      assert.ok(g.seatDepth < g.backrestDepth, `Bench rot=${rot} backrest must be in front of seated occupant`);
      assert.ok(g.standDepth < g.backrestDepth, `Bench rot=${rot} backrest must be in front of standing occupant`);
      assert.ok(g.backrestDepth < seWallDepth, `Bench rot=${rot} backrest must stay behind S/E wall`);
    } else {
      assert.equal(g.backrestInFront, false, `Bench rot=${rot} backrest must be behind occupant`);
    }
  }

  // Verify smooth depth blending during sit-down and stand-up on both rot=0 and rot=180 benches
  resetVisualBenchSeating();
  const makePatient = (id: string, x: number, y: number): Patient => ({
    id,
    queueNumber: '1001',
    name: 'Uji',
    stream: 'walkin',
    priority: 0,
    route: ['registration'],
    routeIndex: 0,
    state: 'waiting',
    x,
    y,
    tileX: x,
    tileY: y,
    facing: 'S',
    path: [],
    targetRoomId: null,
    slotType: 'queue',
    spawnTick: 0,
    finishTick: null,
    totalWaitTicks: 0,
    currentWaitTicks: 0,
    unavailableWaitTicks: 0,
    patience: 90,
    maxPatience: 100,
    delayReason: null,
    outcome: null,
    outcomeRecorded: false,
    avatarVariant: 0,
    seatedBenchId: null,
    maladies: ['pipi_belon'],
    treatmentReqs: [{ malady: 'pipi_belon', completed: false }],
    activeTreatmentMaladies: [],
    treatmentRouteMode: 'single',
    treatmentNotice: null,
  });

  // p_front sits on (7, 10) rot=0 (facing camera); p_rear sits on (7, 12) rot=180 (backrest in front)
  const pFront = makePatient('p_front', 7, 10);
  const pRear = makePatient('p_rear', 7, 12);
  state.patients.push(pFront, pRear);

  syncVisualBenchSeating(state, 10.0);
  const bvF0 = getPatientBenchVisualState('p_front', 10.0)!;
  const bvFmid = getPatientBenchVisualState('p_front', 10.22)!;
  const bvF1 = getPatientBenchVisualState('p_front', 10.5)!;
  assert.ok(bvF0 && bvFmid && bvF1);
  assert.ok(bvF0.depth > bvFmid.depth && bvFmid.depth > bvF1.depth, 'rot=0 sit-down depth must blend smoothly from standDepth to seatDepth');

  const bvR0 = getPatientBenchVisualState('p_rear', 10.0)!;
  const bvRmid = getPatientBenchVisualState('p_rear', 10.22)!;
  const bvR1 = getPatientBenchVisualState('p_rear', 10.5)!;
  assert.ok(bvR0 && bvRmid && bvR1);
  assert.ok(bvR0.depth < bvRmid.depth && bvRmid.depth < bvR1.depth, 'rot=180 sit-down depth must blend smoothly from standDepth to seatDepth');

  // Advance to seated, then trigger stand-up (being_served on same tile) and check reverse blend
  syncVisualBenchSeating(state, 11.0);
  pRear.state = 'being_served';
  syncVisualBenchSeating(state, 12.0);
  const bvUp0 = getPatientBenchVisualState('p_rear', 12.0)!;
  const bvUpMid = getPatientBenchVisualState('p_rear', 12.18)!;
  const bvUp1 = getPatientBenchVisualState('p_rear', 12.30)!;
  assert.ok(bvUp0 && bvUpMid && bvUp1);
  assert.ok(bvUp0.depth > bvUpMid.depth && bvUpMid.depth > bvUp1.depth, 'rot=180 stand-up depth must blend smoothly back to standDepth');

  resetVisualBenchSeating();
  console.log('   [OK] Verified bench base/backrest layering and monotonic sit/stand depth blending.');
}

console.log('\nALL RENDERER VERIFICATION CHECKS PASSED!');
