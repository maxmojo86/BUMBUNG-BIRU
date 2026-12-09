import assert from 'node:assert/strict';
import { FIXTURE_DEFS, TICKS_PER_GAME_MINUTE } from '../src/sim/data';
import { applyCommand, stepSimulation } from '../src/sim/engine';
import { createInitialClinicState } from '../src/sim/mapBuilder';
import { rotateOffset } from '../src/sim/pathfinding';
import type { Fixture, FixtureKind, Patient, Rotation } from '../src/sim/types';
import {
  getBenchSlotGeometry,
  getPatientBenchVisualState,
  resetVisualBenchSeating,
  syncVisualBenchSeating,
} from '../src/render/benchSeating';
import { facingToView } from '../src/render/characterSprites';
import {
  BACK_WALL_H,
  CUTAWAY_WALL_H,
  collectClinicWallLayout,
  computeRoomBadgeLayout,
  gridToScreen,
  isStationaryPatient,
  type Camera,
} from '../src/render/isoRenderer';
import {
  PROP_TILE_FOOTPRINT_LIMIT,
  computeBenchSpritePlacement,
  computeClinicPropPlacement,
  projectBenchBackrestCropPoint,
  projectBenchBaseCropPoint,
  projectPropCropPoint,
  resolveFixtureSpriteFacing,
  type ClinicPropPlacement,
} from '../src/render/propSpriteCache';
import {
  BENCH_SPRITE_MOUNT,
  CLINIC_PROP_MANIFEST,
  CONSTRUCTION_ART_QUADS,
  FIXTURE_SPRITE_BINDINGS,
} from '../src/render/propSpriteManifest';

const ROTATIONS: readonly Rotation[] = [0, 90, 180, 270];

function verifyCornerInsideDiamond(
  corner: readonly [number, number],
  placement: ClinicPropPlacement,
  tileCenterX: number,
  tileCenterY: number,
  zoom: number
): { sx: number; sy: number; extent: number } {
  const pt = projectPropCropPoint(corner, placement);
  const extent =
    Math.abs(pt.x - tileCenterX) / (34 * zoom) + Math.abs(pt.y - tileCenterY) / (17 * zoom);
  return { sx: pt.x, sy: pt.y, extent };
}

console.log('=== 1. Furniture Alignment, New 3-Sheet Manifest & Universal GUNA Facing ===');
{
  const state = createInitialClinicState(202604, 'isnin_pagi', { tutorialMode: true });
  const zooms = [0.64, 1.0];

  // Confirm all 24 prop pairs exist in manifest (Service 8 + Waiting Room 8 + Utility 8)
  const manifestIds = Object.keys(CLINIC_PROP_MANIFEST);
  assert.equal(manifestIds.length, 24, `Expected 24 prop pairs in manifest, got ${manifestIds.length}`);
  assert.ok(CLINIC_PROP_MANIFEST.bench_base && CLINIC_PROP_MANIFEST.bench_backrest);
  assert.ok(BENCH_SPRITE_MOUNT.front && BENCH_SPRITE_MOUNT.rear);
  assert.ok(CONSTRUCTION_ART_QUADS.wallPlusY && CONSTRUCTION_ART_QUADS.doorPlusX);

  // Confirm standing fan, rest_table, and obs_monitor are bound to the new sprites
  assert.equal(FIXTURE_SPRITE_BINDINGS.wall_fan?.propId, 'wall_fan');
  assert.equal(FIXTURE_SPRITE_BINDINGS.rest_table?.propId, 'rest_table');
  assert.equal(FIXTURE_SPRITE_BINDINGS.obs_monitor?.propId, 'obs_monitor');

  // Verify Classic starting layout explicit facing contract
  const byKind = (k: FixtureKind) => state.fixtures.find((f) => f.kind === k)!;
  assert.deepEqual(
    resolveFixtureSpriteFacing('consultation_desk', byKind('consultation_desk').rotation),
    { view: 'front', flipX: false, useOffset: { dx: 1, dy: 0 } },
    'consultation_desk at 0 deg must use unmirrored front'
  );
  assert.deepEqual(
    resolveFixtureSpriteFacing('screening_desk', byKind('screening_desk').rotation),
    { view: 'front', flipX: false, useOffset: { dx: 1, dy: 0 } },
    'screening_desk at 0 deg must use unmirrored front'
  );
  assert.deepEqual(
    resolveFixtureSpriteFacing('exam_bed', byKind('exam_bed').rotation),
    { view: 'front', flipX: true, useOffset: { dx: 0, dy: 1 } },
    'exam_bed at 90 deg must use mirrored front'
  );
  assert.deepEqual(
    resolveFixtureSpriteFacing('pharmacy_counter', byKind('pharmacy_counter').rotation),
    { view: 'front', flipX: true, useOffset: { dx: 0, dy: 1 } },
    'pharmacy_counter at 90 deg must use mirrored front'
  );
  assert.deepEqual(
    resolveFixtureSpriteFacing('med_shelf', byKind('med_shelf').rotation),
    { view: 'rear', flipX: false, useOffset: { dx: -1, dy: 0 } },
    'med_shelf at 180 deg must use unmirrored rear (doors facing use tile)'
  );

  // Verify universal GUNA-tile facing rule across ALL bound FixtureKinds & all 4 rotations
  const boundKinds = Object.keys(FIXTURE_SPRITE_BINDINGS) as FixtureKind[];
  for (const kind of boundKinds) {
    for (const rot of ROTATIONS) {
      const def = FIXTURE_DEFS[kind];
      const off = rotateOffset(def.useOffset.dx, def.useOffset.dy, rot);
      const facing = resolveFixtureSpriteFacing(kind, rot);
      if (off.dx === 1 && off.dy === 0) {
        assert.equal(facing.view, 'front');
        assert.equal(facing.flipX, false);
      } else if (off.dx === 0 && off.dy === 1) {
        assert.equal(facing.view, 'front');
        assert.equal(facing.flipX, true);
      } else if (off.dx === -1 && off.dy === 0) {
        assert.equal(facing.view, 'rear');
        assert.equal(facing.flipX, false);
      } else if (off.dx === 0 && off.dy === -1) {
        assert.equal(facing.view, 'rear');
        assert.equal(facing.flipX, true);
      } else {
        assert.fail(`Unexpected rotated useOffset (${off.dx},${off.dy}) for ${kind} rot=${rot}`);
      }

      for (const zoom of zooms) {
        const cam: Camera = { panX: 400, panY: 100, zoom };
        const center = gridToScreen(5.5, 5.5, cam);
        const p = computeClinicPropPlacement({ kind, rotation: rot }, center.x, center.y, zoom);
        assert.ok(p, `Expected placement for ${kind} rot=${rot}`);
        assert.equal(p.view, facing.view);
        assert.equal(p.flipX, facing.flipX);
        assert.equal(p.anchorScreenX, center.x);
        assert.equal(p.anchorScreenY, center.y);

        const binding = FIXTURE_SPRITE_BINDINGS[kind]!;
        const crop = CLINIC_PROP_MANIFEST[binding.propId][p.view];
        assert.ok(crop.floorPlate, `Missing floorPlate for ${binding.propId}.${p.view}`);

        const leftRes = verifyCornerInsideDiamond(
          crop.floorPlate.left, p, center.x, center.y, zoom
        );
        const rightRes = verifyCornerInsideDiamond(
          crop.floorPlate.right, p, center.x, center.y, zoom
        );
        const nearRes = verifyCornerInsideDiamond(
          crop.floorPlate.near, p, center.x, center.y, zoom
        );
        const farCorner: readonly [number, number] = [
          crop.floorPlate.left[0] + crop.floorPlate.right[0] - crop.floorPlate.near[0],
          crop.floorPlate.left[1] + crop.floorPlate.right[1] - crop.floorPlate.near[1],
        ];
        const farRes = verifyCornerInsideDiamond(farCorner, p, center.x, center.y, zoom);

        assert.ok(
          Math.abs((leftRes.sx + rightRes.sx) * 0.5 - center.x) < 1e-6,
          `${kind} plate center X must equal tile center X`
        );
        assert.ok(
          Math.abs((leftRes.sy + rightRes.sy) * 0.5 - center.y) < 1e-6,
          `${kind} plate center Y must equal tile center Y`
        );
        for (const res of [leftRes, rightRes, nearRes, farRes]) {
          assert.ok(
            res.extent <= PROP_TILE_FOOTPRINT_LIMIT + 1e-3,
            `${kind} rot=${rot} zoom=${zoom} extent ${res.extent.toFixed(4)} > ${PROP_TILE_FOOTPRINT_LIMIT}`
          );
        }

        // Verify upright posts stay strictly vertical under the transform
        const postBase = projectPropCropPoint([p.anchorX, p.anchorY], p);
        const postTop = projectPropCropPoint([p.anchorX, p.anchorY - 100], p);
        assert.ok(
          Math.abs(postTop.x - postBase.x) < 1e-9 && postTop.y < postBase.y,
          `${kind} rot=${rot} upright post must stay strictly vertical`
        );

        if (p.rounded) {
          assert.equal(p.shearY, 0, `Rounded stand ${kind} must have shearY=0`);
          assert.equal(p.stretchY, 1, `Rounded stand ${kind} must have stretchY=1`);
        } else {
          // Verify transformed floor-parallel edges match +/-0.5 grid slopes
          const expectedDown = p.flipX ? -0.5 : 0.5;
          const expectedUp = p.flipX ? 0.5 : -0.5;
          const slopeDown = (nearRes.sy - leftRes.sy) / (nearRes.sx - leftRes.sx);
          const slopeUp = (rightRes.sy - nearRes.sy) / (rightRes.sx - nearRes.sx);
          assert.ok(
            Math.abs(slopeDown - expectedDown) < 1e-3,
            `${kind} rot=${rot} transformed left->near slope ${slopeDown.toFixed(4)} !== ${expectedDown}`
          );
          assert.ok(
            Math.abs(slopeUp - expectedUp) < 1e-3,
            `${kind} rot=${rot} transformed near->right slope ${slopeUp.toFixed(4)} !== ${expectedUp}`
          );
        }
      }
    }
  }
  console.log(
    `   [OK] Verified ${boundKinds.length} bound fixture kinds x 4 rotations x 2 zooms (+/-0.5 slopes, vertical uprights, rounded stands & <= 92% tile diamond).`
  );
}

console.log('=== 2. Preview, Deferred, and Installed Placement Parity ===');
{
  const kindsToTest: FixtureKind[] = [
    'consultation_desk',
    'screening_desk',
    'registration_desk',
    'exam_bed',
    'obs_bed',
    'wall_fan',
    'med_shelf',
    'pharmacy_counter',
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
  console.log('   [OK] Preview, deferred, and installed fixtures match identically across all 4 rotations.');
}

console.log('=== 3. Shared Wall Uniqueness, Split Doors, Floor Thresholds & Crossing Occlusion ===');
{
  const state = createInitialClinicState(202604, 'isnin_pagi', { tutorialMode: true });
  state.cash = 10000;
  const r1 = applyCommand(state, { type: 'BUILD_ROOM', kind: 'consultation', x: 12, y: 6, w: 4, h: 3 });
  const r2 = applyCommand(state, { type: 'BUILD_ROOM', kind: 'observation', x: 16, y: 6, w: 4, h: 3 });
  assert.ok(r1.ok, `Expected first test room build to succeed: ${r1.message}`);
  assert.ok(r2.ok, `Expected second test room build to succeed: ${r2.message}`);

  const layout = collectClinicWallLayout(state);

  const seenWallKeys = new Set<string>();
  const baseEdgesWithSolidWall = new Set<string>();
  const baseEdgesWithJambs = new Map<string, number>();

  for (const w of layout.walls) {
    assert.ok(!seenWallKeys.has(w.edgeKey), `Duplicate wall segment emitted: ${w.edgeKey}`);
    seenWallKeys.add(w.edgeKey);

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

  assert.equal(layout.thresholds.length, state.doors.length, 'Every door must emit a floor-pass threshold');
  for (const th of layout.thresholds) {
    assert.equal(baseEdgesWithJambs.get(th.edgeKey), 2, `Door ${th.edgeKey} must split into 2 jambs`);
    assert.ok(!baseEdgesWithSolidWall.has(th.edgeKey), `Door ${th.edgeKey} must not have a solid span`);
  }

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

  const sharedRoomWall = layout.walls.filter((w) => w.edgeKey === 'V:16,7-16,8');
  assert.equal(sharedRoomWall.length, 1, 'Shared room-to-room wall must be emitted strictly once');

  const hJamb0 = layout.walls.find((w) => w.edgeKey === 'H:3,4-4,4:jamb0')!;
  const hJamb1 = layout.walls.find((w) => w.edgeKey === 'H:3,4-4,4:jamb1')!;
  const hSolidNeighbor = layout.walls.find((w) => w.edgeKey === 'H:2,4-3,4')!;
  assert.ok(2 + 0.5 + (3 + 0.5) < hSolidNeighbor.depth, 'Inside room must sort behind S cutaway wall');
  assert.ok(2 + 0.5 + (4 + 0.5) > hSolidNeighbor.depth, 'Corridor south of cutaway wall must sort in front');
  const hCrossDepth = 3 + 0.5 + (3.5 + 0.5);
  assert.ok(hJamb0.depth < hCrossDepth && hCrossDepth < hJamb1.depth, 'Horizontal door crossing sorts between jambs');

  const vJamb0 = layout.walls.find((w) => w.edgeKey === 'V:4,11-4,12:jamb0')!;
  const vJamb1 = layout.walls.find((w) => w.edgeKey === 'V:4,11-4,12:jamb1')!;
  const vSolidNeighbor = layout.walls.find((w) => w.edgeKey === 'V:4,10-4,11')!;
  assert.ok(3 + 0.5 + (10 + 0.5) < vSolidNeighbor.depth, 'Inside Daftar sorts behind E wall');
  assert.ok(4 + 0.5 + (10 + 0.5) > vSolidNeighbor.depth, 'Hall east of Daftar sorts in front of E wall');
  const vCrossDepth = 3.5 + 0.5 + (11 + 0.5);
  assert.ok(vJamb0.depth < vCrossDepth && vCrossDepth < vJamb1.depth, 'Vertical door crossing sorts between jambs');

  const saringanNorth = layout.walls.find((w) => w.edgeKey === 'H:2,5-3,5')!;
  assert.equal(saringanNorth.heightPx, BACK_WALL_H);
  assert.ok(2 + 0.5 + (4 + 0.5) < saringanNorth.depth, 'Character in corridor north of Saringan must pass behind tall wall');
  assert.ok(2 + 0.5 + (5 + 0.5) > saringanNorth.depth, 'Character inside Saringan must render in front of tall wall');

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

console.log('=== 4. Split Bench Sprites, Seated Poses & Blended Ground Depth ===');
{
  const state = createInitialClinicState(202604, 'isnin_pagi', { tutorialMode: true });

  // Verify exact 4-rotation bench sprite + seated patient pose contract
  const expectedBenchContract: Record<
    Rotation,
    {
      benchView: 'front' | 'rear';
      benchFlipX: boolean;
      backrestInFront: boolean;
      patientRear: boolean;
      patientFlipX: boolean;
    }
  > = {
    0: { benchView: 'front', benchFlipX: true, backrestInFront: false, patientRear: false, patientFlipX: true },
    90: { benchView: 'rear', benchFlipX: false, backrestInFront: true, patientRear: true, patientFlipX: true },
    180: { benchView: 'rear', benchFlipX: true, backrestInFront: true, patientRear: true, patientFlipX: false },
    270: { benchView: 'front', benchFlipX: false, backrestInFront: false, patientRear: false, patientFlipX: false },
  };

  for (const rot of ROTATIONS) {
    for (const upgraded of [false, true]) {
      const bench: Fixture = {
        id: `b_${rot}_${upgraded ? 'upg' : 'std'}`,
        kind: upgraded ? 'backrest_bench' : 'bench',
        x: 7,
        y: 10,
        rotation: rot,
        roomId: null,
        useTile: { x: 7, y: 11 },
      };
      const g = getBenchSlotGeometry(bench);
      const sp = computeBenchSpritePlacement(rot, 1.0, upgraded);
      const patView = facingToView(g.facing, true, false);
      const exp = expectedBenchContract[rot];

      assert.equal(sp.view, exp.benchView, `Bench rot=${rot} view`);
      assert.equal(sp.flipX, exp.benchFlipX, `Bench rot=${rot} flipX`);
      assert.equal(sp.backrestInFront, exp.backrestInFront, `Bench rot=${rot} sprite backrestInFront`);
      assert.equal(g.backrestInFront, exp.backrestInFront, `Bench rot=${rot} geom backrestInFront`);
      assert.equal(patView.rear, exp.patientRear, `Bench rot=${rot} seated patient rear`);
      assert.equal(patView.flipX, exp.patientFlipX, `Bench rot=${rot} seated patient flipX`);
      assert.ok(g.seatHeightPx >= 10 && g.seatHeightPx <= 22, `Bench rot=${rot} seatHeightPx calibrated (${g.seatHeightPx})`);

      // Verify bench base transformed floor edges follow +/-0.5 grid slopes & fit inside tile
      const camTest: Camera = { panX: 500, panY: 140, zoom: 0.83 };
      const tc = gridToScreen(bench.x + 0.5, bench.y + 0.5, camTest);
      const spZoom = computeBenchSpritePlacement(rot, camTest.zoom, upgraded);
      const fp = spZoom.baseCrop.floorPlate!;
      const bL = projectBenchBaseCropPoint(fp.left, spZoom, tc.x, tc.y);
      const bN = projectBenchBaseCropPoint(fp.near, spZoom, tc.x, tc.y);
      const bR = projectBenchBaseCropPoint(fp.right, spZoom, tc.x, tc.y);
      const expectedDown = spZoom.flipX ? -0.5 : 0.5;
      const expectedUp = spZoom.flipX ? 0.5 : -0.5;
      assert.ok(
        Math.abs((bN.y - bL.y) / (bN.x - bL.x) - expectedDown) < 1e-3,
        `Bench base rot=${rot} left->near slope must match ${expectedDown}`
      );
      assert.ok(
        Math.abs((bR.y - bN.y) / (bR.x - bN.x) - expectedUp) < 1e-3,
        `Bench base rot=${rot} near->right slope must match ${expectedUp}`
      );
      for (const pt of [bL, bN, bR]) {
        const ext =
          Math.abs(pt.x - tc.x) / (34 * camTest.zoom) + Math.abs(pt.y - tc.y) / (17 * camTest.zoom);
        assert.ok(ext <= PROP_TILE_FOOTPRINT_LIMIT + 1e-3, `Bench base rot=${rot} extent ${ext} > limit`);
      }

      // Verify BOTH backrest posts align onto BOTH base sockets AND stay upright (c = 0)
      const mount = BENCH_SPRITE_MOUNT[spZoom.view];
      for (let i = 0; i < 2; i++) {
        const sk = projectBenchBaseCropPoint(mount.baseSockets[i], spZoom, tc.x, tc.y);
        const po = projectBenchBackrestCropPoint(mount.backrestPosts[i], spZoom, tc.x, tc.y);
        assert.ok(
          Math.hypot(po.x - sk.x, po.y - sk.y) < 1e-6,
          `Bench rot=${rot} upg=${upgraded} post[${i}] missed socket by ${Math.hypot(po.x - sk.x, po.y - sk.y)}`
        );
        const poTop = projectBenchBackrestCropPoint(
          [mount.backrestPosts[i][0], mount.backrestPosts[i][1] - 60],
          spZoom,
          tc.x,
          tc.y
        );
        assert.ok(
          Math.abs(poTop.x - po.x) < 1e-9 && poTop.y < po.y,
          `Bench rot=${rot} upg=${upgraded} backrest post[${i}] must stay strictly vertical`
        );
      }

      // Verify projected cushion sitting point matches BenchSlotGeometry pelvis screen anchor
      const cushionPt = projectBenchBaseCropPoint(mount.cushionAnchor, spZoom, tc.x, tc.y);
      const geomScreen = gridToScreen(g.seatGx, g.seatGy, camTest);
      const geomPelvis = { x: geomScreen.x, y: geomScreen.y - g.seatHeightPx * camTest.zoom };
      assert.ok(
        Math.hypot(geomPelvis.x - cushionPt.x, geomPelvis.y - cushionPt.y) < 1e-4,
        `Bench rot=${rot} upg=${upgraded} pelvis anchor mismatch: (${geomPelvis.x.toFixed(2)},${geomPelvis.y.toFixed(2)}) vs (${cushionPt.x.toFixed(2)},${cushionPt.y.toFixed(2)})`
      );

      const nwWallDepth = bench.x + bench.y + 0.5;
      const seWallDepth = bench.x + bench.y + 1.5;

      assert.ok(g.baseDepth > nwWallDepth, `Bench rot=${rot} base must be in front of N/W wall`);
      assert.ok(g.baseDepth < g.seatDepth, `Bench rot=${rot} base must be behind seated occupant`);
      assert.ok(g.baseDepth < g.standDepth, `Bench rot=${rot} base must be behind standing occupant`);

      if (rot === 90 || rot === 180) {
        assert.ok(g.seatDepth < g.backrestDepth, `Bench rot=${rot} backrest must be in front of seated occupant`);
        assert.ok(g.standDepth < g.backrestDepth, `Bench rot=${rot} backrest must be in front of standing occupant`);
        assert.ok(g.backrestDepth < seWallDepth, `Bench rot=${rot} backrest must stay behind S/E wall`);
      }
    }
  }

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

  const pFront = makePatient('p_front', 7, 10);
  const pRear = makePatient('p_rear', 7, 12);
  state.patients.push(pFront, pRear);

  syncVisualBenchSeating(state, 10.0);
  const bvF0 = getPatientBenchVisualState('p_front', 10.0)!;
  const bvFmid = getPatientBenchVisualState('p_front', 10.22)!;
  const bvF1 = getPatientBenchVisualState('p_front', 10.5)!;
  assert.ok(bvF0 && bvFmid && bvF1);
  assert.ok(bvF0.depth > bvFmid.depth && bvFmid.depth > bvF1.depth, 'rot=0 sit-down depth must blend smoothly');

  const bvR0 = getPatientBenchVisualState('p_rear', 10.0)!;
  const bvRmid = getPatientBenchVisualState('p_rear', 10.22)!;
  const bvR1 = getPatientBenchVisualState('p_rear', 10.5)!;
  assert.ok(bvR0 && bvRmid && bvR1);
  assert.ok(bvR0.depth < bvRmid.depth && bvRmid.depth < bvR1.depth, 'rot=180 sit-down depth must blend smoothly');

  syncVisualBenchSeating(state, 11.0);
  pRear.state = 'being_served';
  syncVisualBenchSeating(state, 12.0);
  const bvUp0 = getPatientBenchVisualState('p_rear', 12.0)!;
  const bvUpMid = getPatientBenchVisualState('p_rear', 12.18)!;
  const bvUp1 = getPatientBenchVisualState('p_rear', 12.30)!;
  assert.ok(bvUp0 && bvUpMid && bvUp1);
  assert.ok(bvUp0.depth > bvUpMid.depth && bvUpMid.depth > bvUp1.depth, 'rot=180 stand-up depth must blend smoothly');

  resetVisualBenchSeating();
  console.log('   [OK] Verified split bench art contract (all 4 rotations), seated pose parity, and sit/stand depth blending.');
}

console.log('=== 5. Room Badge Non-Overlap Check at 64% Zoom (Classic 08:20) ===');
{
  const state = createInitialClinicState(202604, 'isnin_pagi', { tutorialMode: true });
  // Step simulation forward 20 in-game minutes to 08:20
  const ticksTo0820 = 20 * TICKS_PER_GAME_MINUTE;
  for (let i = 0; i < ticksTo0820; i++) {
    stepSimulation(state);
  }

  for (const zoom of [0.64, 1.0]) {
    const cam: Camera = { panX: 640, panY: 110, zoom };
    // Collect head/face bounding boxes of every active staff member and patient
    const characterFaces: Array<{ id: string; x0: number; y0: number; x1: number; y1: number }> = [];
    for (const s of state.staff) {
      if (s.state === 'deployed') continue;
      const foot = gridToScreen(s.x + 0.5, s.y + 0.5, cam);
      characterFaces.push({
        id: `staff:${s.name}`,
        x0: foot.x - 9 * zoom,
        x1: foot.x + 9 * zoom,
        y0: foot.y - 54 * zoom,
        y1: foot.y - 30 * zoom,
      });
    }
    for (const p of state.patients) {
      if (p.state === 'finished') continue;
      const foot = gridToScreen(p.x + 0.5, p.y + 0.5, cam);
      characterFaces.push({
        id: `patient:${p.id}`,
        x0: foot.x - 9 * zoom,
        x1: foot.x + 9 * zoom,
        y0: foot.y - 54 * zoom,
        y1: foot.y - 30 * zoom,
      });
    }

    for (const room of state.rooms) {
      const approxBoxW = Math.max(76, room.name.length * 6.4) + Math.max(11, 14 * zoom);
      const approxBoxH = Math.max(25, 27 * zoom);
      const layout = computeRoomBadgeLayout(state, room, cam, approxBoxW, approxBoxH);

      for (const face of characterFaces) {
        const overlapsX = layout.bx < face.x1 && layout.bx + layout.boxW > face.x0;
        const overlapsY = layout.by < face.y1 && layout.by + layout.boxH > face.y0;
        assert.ok(
          !(overlapsX && overlapsY),
          `Room badge "${room.name}" at zoom=${zoom} overlaps face of ${face.id}!`
        );
      }
    }
  }
  console.log(
    `   [OK] Verified all ${state.rooms.length} room badges leave character faces clear at 64% & 100% zoom at 08:20 (${state.patients.filter((p) => p.state !== 'finished').length} active patients, ${state.staff.length} staff).`
  );
}

console.log('\nALL RENDERER VERIFICATION CHECKS PASSED!');
