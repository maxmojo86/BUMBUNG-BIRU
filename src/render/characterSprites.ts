import { Direction, Patient, SimState, StaffMember } from '../sim/types';
import {
  BenchVisualBodyStage,
  PatientBenchVisualState,
  resetVisualBenchSeating,
} from './benchSeating';
import {
  ClothingRecolourSpec,
  isPatientSuccessfullyRecovered,
  resolvePatientAppearance,
  resolveStaffAppearance,
} from './cosmetics';
import { BenchBodyPose, ModularBodyPose, spriteAtlasCache } from './spriteCache';
import {
  EffectAnchor,
  getCollarPairAdjustment,
  MaladyEffectSpec,
  MaladyId,
  MODULAR_ROWS,
  ModularRowId,
  PATIENT_BENCH_ROWS,
  RECOVERED_ROWS,
} from './spriteManifest';

interface AgentMotionTracker {
  lastX: number;
  lastY: number;
  lastTick: number;
  distanceWalked: number;
  isMoving: boolean;
  stopTicks: number;
}

interface RecoveryTracker {
  // Tracks whether the one-shot discharge-slip + wave sequence has started/finished
  seenRecovered: boolean;
  dischargeAnimStartedAt: number | null;
  dischargeAnimDone: boolean;
}

const motionMap = new Map<string, AgentMotionTracker>();
const recoveryMap = new Map<string, RecoveryTracker>();

// When loading a saved game mid-exit, seed already-recovered patients as post-discharge
// so they immediately show the recovered sprite without replaying the discharge slip + wave!
export function resetAnimationTrackers(loadedState?: SimState): void {
  motionMap.clear();
  recoveryMap.clear();
  resetVisualBenchSeating();
  if (loadedState) {
    for (const p of loadedState.patients) {
      if (isPatientSuccessfullyRecovered(p)) {
        recoveryMap.set(p.id, {
          seenRecovered: true,
          dischargeAnimStartedAt: null,
          dischargeAnimDone: true,
        });
      }
    }
  }
}

function updateMotionTracker(
  id: string,
  x: number,
  y: number,
  simTick: number,
  simSpeed: number,
  stateMovingHint: boolean
): AgentMotionTracker {
  let tr = motionMap.get(id);
  if (!tr) {
    tr = {
      lastX: x,
      lastY: y,
      lastTick: simTick,
      distanceWalked: 0,
      isMoving: false,
      stopTicks: 0,
    };
    motionMap.set(id, tr);
    return tr;
  }

  const dx = x - tr.lastX;
  const dy = y - tr.lastY;
  const stepDist = Math.hypot(dx, dy);

  if (stepDist > 0.0005 && stepDist < 2.5) {
    tr.distanceWalked += stepDist;
    tr.isMoving = true;
    tr.stopTicks = 0;
    tr.lastX = x;
    tr.lastY = y;
    tr.lastTick = simTick;
  } else if (stepDist >= 2.5) {
    tr.lastX = x;
    tr.lastY = y;
    tr.lastTick = simTick;
    tr.isMoving = false;
  } else if (simTick !== tr.lastTick) {
    // Simulation advanced with zero displacement -> agent stopped or blocked
    tr.lastTick = simTick;
    tr.stopTicks++;
    if (tr.stopTicks >= 1 || !stateMovingHint) {
      tr.isMoving = false;
    }
  } else if (simSpeed === 0 && !stateMovingHint) {
    tr.isMoving = false;
  }

  return tr;
}

// Facing contract:
// E -> screen lower right, front pose (flipX = false)
// S -> screen lower left, mirrored front pose (flipX = true)
// N -> screen upper right, rear pose (flipX = false)
// W -> screen upper left, mirrored rear pose (flipX = true)
export function facingToView(facing: Direction, allowRearWhenIdle = false, isMoving = true): {
  rear: boolean;
  flipX: boolean;
} {
  if (!isMoving && !allowRearWhenIdle) {
    return {
      rear: false,
      flipX: facing === 'S' || facing === 'W',
    };
  }
  switch (facing) {
    case 'E':
      return { rear: false, flipX: false };
    case 'S':
      return { rear: false, flipX: true };
    case 'N':
      return { rear: true, flipX: false };
    case 'W':
      return { rear: true, flipX: true };
  }
}

interface ModularLayoutMetrics {
  topY: number;
  neckX: number;
  neckY: number;
  headCenterX: number;
  headCenterY: number;
  bodyScale: number;
  bodyDrawW: number;
  bodyDrawH: number;
  handAnchor: { x: number; y: number };
  elbowAnchor: { x: number; y: number };
  shoulderAnchor: { x: number; y: number };
  torsoAnchor: { x: number; y: number };
  mouthAnchor: { x: number; y: number };
  overheadAnchor: { x: number; y: number };
  groundAnchor: { x: number; y: number };
}

function getAnchorFromMetrics(anchor: EffectAnchor, m: ModularLayoutMetrics): { x: number; y: number } {
  switch (anchor) {
    case 'ground':
      return m.groundAnchor;
    case 'overhead':
      return m.overheadAnchor;
    case 'mouth':
      return m.mouthAnchor;
    case 'elbow':
      return m.elbowAnchor;
    case 'shoulder':
      return m.shoulderAnchor;
    case 'torso':
      return m.torsoAnchor;
    case 'hand':
      return m.handAnchor;
  }
}

function isMaladyRow(id: ModularRowId): id is MaladyId {
  return id in PATIENT_BENCH_ROWS;
}

// Draws exactly ONE modular body layer, optional bodyId collar/yoke aligned over the neck peg (so neck is drawn once),
// and ONE modular head layer centered on the current body frame's neck anchor.
// Supports standing, stride, half-lowered, and seated bench poses; mirrors both artwork and anchors cleanly when flipX = true.
export function drawModularCharacterAssembly(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  zoom: number,
  options: {
    headId: ModularRowId;
    bodyId: ModularRowId;
    rear: boolean;
    stride: boolean;
    flipX: boolean;
    recolour: ClothingRecolourSpec;
    bobPx: number;
    accessoryRowId?: ModularRowId | null;
    accessorySwingRad?: number;
    // Optional bench sitting/rising pose & pelvis seat anchor in screen space
    benchStage?: BenchVisualBodyStage;
    seatScreenPos?: { x: number; y: number };
    seatBlend01?: number;
    // Optional explicit collar visibility override (default uses manifest per-pair adjustment)
    hideCollar?: boolean;
  }
): ModularLayoutMetrics | null {
  const headRow = MODULAR_ROWS[options.headId];
  const bodyRow = MODULAR_ROWS[options.bodyId];

  const headPart = spriteAtlasCache.getHeadPart(options.headId, options.rear);
  if (!headPart) return null;

  const useBenchPose =
    (options.benchStage === 'seated' || options.benchStage === 'half') &&
    isMaladyRow(options.bodyId) &&
    spriteAtlasCache.isSheetReady('patient_bench');

  const dir = options.flipX ? -1 : 1;

  let originScreenX = screenX;
  let originScreenY = screenY - options.bobPx * zoom;
  let bodyCanvas: HTMLCanvasElement;
  let bodyDrawW = 0;
  let bodyDrawH = 0;
  let bodyScale = 1;
  let bodyDrawLocalX = 0;
  let bodyDrawLocalY = 0;
  let neckLocalX = 0;
  let neckLocalY = 0;
  let footLocalY = 0;
  let bodyPixelArt = bodyRow.pixelArt;

  if (useBenchPose && isMaladyRow(options.bodyId)) {
    const benchRow = PATIENT_BENCH_ROWS[options.bodyId];
    const benchPose: BenchBodyPose =
      options.benchStage === 'seated'
        ? options.rear
          ? 'seat_rear'
          : 'seat_front'
        : options.rear
        ? 'half_rear'
        : 'half_front';
    const benchPart = spriteAtlasCache.getBenchBodyPart(options.bodyId, benchPose, options.recolour);
    if (!benchPart) return null;

    const targetH =
      options.benchStage === 'seated' ? benchRow.targetSeatedHeightPx : benchRow.targetHalfHeightPx;
    bodyScale = (targetH * zoom) / benchPart.rect.h;
    bodyCanvas = benchPart.canvas;
    bodyDrawW = benchPart.w * bodyScale;
    bodyDrawH = benchPart.h * bodyScale;
    bodyPixelArt = benchRow.pixelArt;

    const bSeatX = benchPart.rect.seatX + benchPart.pad;
    const bSeatY = benchPart.rect.seatY + benchPart.pad;
    const bFootX = benchPart.rect.footX + benchPart.pad;
    const bFootY = benchPart.rect.footY + benchPart.pad;
    const bNeckX = benchPart.rect.neckX + benchPart.pad;
    const bNeckY = benchPart.rect.neckY + benchPart.pad;

    if (options.seatScreenPos) {
      // Align pelvis directly onto bench seat anchor when seated; interpolate smoothly during half-lowered transition
      const blend = options.benchStage === 'seated' ? 1 : options.seatBlend01 ?? 0.65;
      // Floor-anchored equivalent of pelvis position if standing at (screenX, screenY)
      const floorSeatScreenX = screenX + dir * (bSeatX - bFootX) * bodyScale;
      const floorSeatScreenY = screenY + (bSeatY - bFootY) * bodyScale;
      originScreenX = floorSeatScreenX + (options.seatScreenPos.x - floorSeatScreenX) * blend;
      originScreenY = floorSeatScreenY + (options.seatScreenPos.y - floorSeatScreenY) * blend;

      bodyDrawLocalX = -bSeatX * bodyScale;
      bodyDrawLocalY = -bSeatY * bodyScale;
      neckLocalX = (bNeckX - bSeatX) * bodyScale;
      neckLocalY = (bNeckY - bSeatY) * bodyScale;
      footLocalY = (bFootY - bSeatY) * bodyScale;
    } else {
      // Fallback: ground foot anchor
      bodyDrawLocalX = -bFootX * bodyScale;
      bodyDrawLocalY = -bFootY * bodyScale;
      neckLocalX = (bNeckX - bFootX) * bodyScale;
      neckLocalY = (bNeckY - bFootY) * bodyScale;
      footLocalY = 0;
    }
  } else {
    const pose: ModularBodyPose = options.stride
      ? options.rear
        ? 'stride_rear'
        : 'stride_front'
      : options.rear
      ? 'stand_rear'
      : 'stand_front';

    const bodyPart = spriteAtlasCache.getBodyPart(options.bodyId, pose, options.recolour);
    if (!bodyPart) return null;

    bodyScale = (bodyRow.targetBodyHeightPx * zoom) / bodyPart.rect.h;
    bodyCanvas = bodyPart.canvas;
    bodyDrawW = bodyPart.w * bodyScale;
    bodyDrawH = bodyPart.h * bodyScale;

    const bFootX = bodyPart.rect.footX + bodyPart.pad;
    const bFootY = bodyPart.rect.footY + bodyPart.pad;
    const bNeckX = bodyPart.rect.neckX + bodyPart.pad;
    const bNeckY = bodyPart.rect.neckY + bodyPart.pad;

    bodyDrawLocalX = -bFootX * bodyScale;
    bodyDrawLocalY = -bFootY * bodyScale;
    neckLocalX = (bNeckX - bFootX) * bodyScale;
    neckLocalY = (bNeckY - bFootY) * bodyScale;
    footLocalY = 0;
  }

  // Collar selection: belongs strictly to bodyId's outfit (for Kes Gabungan where headId !== bodyId)
  const collarAdj = getCollarPairAdjustment(options.headId, options.bodyId);
  const showCollar =
    !options.hideCollar &&
    !collarAdj.hide &&
    isMaladyRow(options.bodyId) &&
    spriteAtlasCache.isSheetReady('patient_bench');
  const collarPart =
    showCollar && isMaladyRow(options.bodyId)
      ? spriteAtlasCache.getCollarPart(options.bodyId, options.rear, options.recolour)
      : null;

  // Head scale normalised against its own manifest targetHeadHeightPx
  const headScale = (headRow.targetHeadHeightPx * zoom) / headPart.rect.h;
  const hAttachX = headPart.rect.attachX + headPart.pad;
  const hAttachY = headPart.rect.attachY + headPart.pad;
  const headDrawW = headPart.w * headScale;
  const headDrawH = headPart.h * headScale;

  // Head draw top-left in local space, centred directly on the current body frame's neck anchor
  const headSeatDelta = showCollar && collarPart ? collarAdj.headSeatDeltaY ?? 0 : 0;
  const hLocalX = neckLocalX - hAttachX * headScale;
  const hLocalY = neckLocalY - hAttachY * headScale + (headRow.headSeatOffsetY + headSeatDelta) * zoom;

  ctx.save();
  ctx.translate(originScreenX, originScreenY);
  if (options.flipX) ctx.scale(-1, 1);

  // 1. Body layer (nearest-neighbour when Demam Piksel provides the body!)
  ctx.imageSmoothingEnabled = !bodyPixelArt;
  ctx.drawImage(bodyCanvas, bodyDrawLocalX, bodyDrawLocalY, bodyDrawW, bodyDrawH);

  // 2. Collar / garment yoke layer (belongs to bodyId; sits over torso with neck opening aligned 1:1 over body neck peg
  //    so the full neck is drawn only once, and foreground hijab/scarf/hair on the head naturally drapes over its top edge!)
  if (collarPart && isMaladyRow(options.bodyId)) {
    const benchRow = PATIENT_BENCH_ROWS[options.bodyId];
    const cScale =
      (benchRow.collarTargetWidthPx * (collarAdj.scaleMult ?? 1) * zoom) / collarPart.rect.w;
    const cW = collarPart.w * cScale;
    const cH = collarPart.h * cScale;
    const cNeckX = collarPart.rect.neckX + collarPart.pad;
    const cNeckY = collarPart.rect.neckY + collarPart.pad;
    const cOffX = (collarAdj.offsetX ?? benchRow.collarOffsetX) * zoom;
    const cOffY = (collarAdj.offsetY ?? benchRow.collarOffsetY) * zoom;
    ctx.imageSmoothingEnabled = !benchRow.pixelArt;
    ctx.drawImage(
      collarPart.canvas,
      neckLocalX - cNeckX * cScale + cOffX,
      neckLocalY - cNeckY * cScale + cOffY,
      cW,
      cH
    );
  }

  // 3. Head layer (nearest-neighbour when Demam Piksel provides the head!)
  ctx.imageSmoothingEnabled = !headRow.pixelArt;
  ctx.drawImage(headPart.canvas, hLocalX, hLocalY, headDrawW, headDrawH);

  // 4. Optional held accessory (only if explicitly active and not baked into body)
  if (options.accessoryRowId) {
    const accRow = MODULAR_ROWS[options.accessoryRowId];
    if (!accRow.accessory.skipBecauseBaked) {
      const accPart = spriteAtlasCache.getAccessoryPart(options.accessoryRowId);
      if (accPart) {
        const aScale = (accRow.accessory.targetHeightPx * zoom) / accPart.rect.h;
        const aW = accPart.w * aScale;
        const aH = accPart.h * aScale;
        const ax = bodyRow.anchors.hand.rx * bodyDrawW + accRow.accessory.offsetX * zoom;
        const ay = footLocalY - bodyRow.anchors.hand.ry * bodyDrawH + accRow.accessory.offsetY * zoom;
        ctx.save();
        ctx.translate(ax, ay);
        if (options.accessorySwingRad) ctx.rotate(options.accessorySwingRad);
        ctx.imageSmoothingEnabled = !accRow.pixelArt;
        ctx.drawImage(accPart.canvas, -aW * 0.5, -aH * 0.5, aW, aH);
        ctx.restore();
      }
    }
  }

  ctx.restore();

  // Compute mirrored world-space anchors so effects align cleanly in all 4 directions (standing & seated)!
  const neckScreenX = originScreenX + dir * neckLocalX;
  const neckScreenY = originScreenY + neckLocalY;
  const headTopY = originScreenY + hLocalY;
  const headCenterX = originScreenX + dir * (hLocalX + headDrawW * 0.5);
  const headCenterY = headTopY + headDrawH * 0.5;
  const bodyTopY = originScreenY + bodyDrawLocalY;
  const groundScreenY = originScreenY + footLocalY;

  const mkBodyAnchor = (a: { rx: number; ry: number }) => ({
    x: originScreenX + dir * (a.rx * bodyDrawW),
    y: groundScreenY - a.ry * bodyDrawH,
  });

  return {
    topY: Math.min(bodyTopY, headTopY),
    neckX: neckScreenX,
    neckY: neckScreenY,
    headCenterX,
    headCenterY,
    bodyScale,
    bodyDrawW,
    bodyDrawH,
    handAnchor: mkBodyAnchor(bodyRow.anchors.hand),
    elbowAnchor: mkBodyAnchor(bodyRow.anchors.elbow),
    shoulderAnchor: mkBodyAnchor(bodyRow.anchors.shoulder),
    torsoAnchor: mkBodyAnchor(bodyRow.anchors.torso),
    mouthAnchor: {
      x: headCenterX + dir * (headDrawW * 0.28),
      y: headCenterY + headDrawH * 0.16,
    },
    overheadAnchor: {
      x: headCenterX,
      y: headTopY,
    },
    groundAnchor: {
      x: originScreenX,
      y: groundScreenY,
    },
  };
}

// Draws an actual signature effect sprite from column 8 of the modular atlas at the resolved anchor!
function drawAtlasEffectSprite(
  ctx: CanvasRenderingContext2D,
  rowId: ModularRowId,
  anchor: EffectAnchor,
  anchorPos: { x: number; y: number },
  zoom: number,
  flipX: boolean,
  phase01: number, // -1 = ambient (raincloud / ink shadow), 0..1 = active burst progress
  animTime: number
): number | null {
  const row = MODULAR_ROWS[rowId];
  const effPart = spriteAtlasCache.getEffectPart(rowId);
  if (!effPart) return null;

  const dir = flipX ? -1 : 1;
  const spec = row.effect;
  const isAmbient = phase01 < 0;

  let alpha = 1;
  let scaleMult = 1;
  let extraDx = 0;
  let extraDy = 0;

  if (rowId === 'bayang_tertinggal') {
    // Ground ink shadow streak behind feet: always softly visible, expands on active burst
    alpha = isAmbient ? 0.68 : 0.72 + Math.sin(phase01 * Math.PI) * 0.28;
    scaleMult = isAmbient ? 0.92 : 1.0 + Math.sin(phase01 * Math.PI) * 0.24;
  } else if (rowId === 'hujan_peribadi') {
    // Overhead watercolour raincloud: gently bobs above head, brightens & drifts slightly during drizzle turn
    alpha = isAmbient ? 0.92 : 1.0;
    scaleMult = isAmbient ? 0.96 : 1.04 + Math.sin(phase01 * Math.PI) * 0.08;
    extraDy = Math.sin(animTime * 2.8) * 2.2 * zoom;
  } else {
    // Active burst effects (comic burst, pink puff, clay pops, pixel sneeze/torso particles, staff work cues)
    if (isAmbient) return null;
    const env = Math.sin(phase01 * Math.PI);
    alpha = Math.min(1, env * 1.35);
    scaleMult = 0.68 + env * 0.42;
    if (rowId === 'demam_piksel' || rowId === 'pipi_belon') {
      extraDx = dir * phase01 * 5 * zoom;
      if (anchor === 'torso') {
        extraDy = phase01 * 3 * zoom;
      }
    } else if (rowId === 'otot_onomatopia' || rowId === 'sendi_tanah_liat') {
      extraDy = -env * 2.5 * zoom;
    }
  }

  const targetW = spec.targetWidthPx * zoom * scaleMult;
  const sc = targetW / effPart.rect.w;
  const drawW = effPart.w * sc;
  const drawH = effPart.h * sc;

  // Offset in world space, mirrored cleanly with facing!
  const cx = anchorPos.x + dir * (spec.offsetX * zoom) + extraDx;
  const cy = anchorPos.y + spec.offsetY * zoom + extraDy;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  if (flipX && rowId !== 'hujan_peribadi') ctx.scale(-1, 1);
  ctx.imageSmoothingEnabled = !row.pixelArt;
  ctx.drawImage(effPart.canvas, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
  ctx.restore();

  return cy - drawH * 0.5;
}

export interface SpriteRenderResult {
  drawn: boolean;
  topY: number;
}

export function tryDrawStaffSprite(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  staff: StaffMember,
  screenX: number,
  screenY: number,
  zoom: number,
  selected: boolean,
  animTime: number
): SpriteRenderResult {
  if (!spriteAtlasCache.isSheetReady('staff')) {
    return { drawn: false, topY: screenY - 34 * zoom };
  }

  const appearance = resolveStaffAppearance(state.seed, staff);
  const stateMovingHint = staff.state === 'walking' || staff.state === 'break_walking';
  const motion = updateMotionTracker(
    staff.id,
    staff.x,
    staff.y,
    state.tick,
    state.speed,
    stateMovingHint
  );

  const { rear, flipX } = facingToView(staff.facing, false, motion.isMoving);

  // Basic 2-pose step cycle (stand <-> stride) driven strictly by actual movement!
  const stride = motion.isMoving && Math.floor(motion.distanceWalked * 3.4) % 2 === 1;
  const bobPx = motion.isMoving ? Math.abs(Math.sin(motion.distanceWalked * Math.PI * 3.4)) * 1.3 : 0;

  const isWorking = !motion.isMoving && (staff.state === 'serving' || staff.state === 'mopping');
  const workCycle = ((animTime + appearance.actionPhaseOffsetSec) % 2.1) / 2.1;
  const workEffectPhase = isWorking && workCycle >= 0.24 && workCycle <= 0.78 ? (workCycle - 0.24) / 0.54 : -1;
  const accSwing = isWorking ? Math.sin(animTime * 9.5 + appearance.actionPhaseOffsetSec) * 0.24 : 0;

  drawGroundShadowAndSelection(ctx, screenX, screenY, zoom, selected);

  const metrics = drawModularCharacterAssembly(ctx, screenX, screenY, zoom, {
    headId: appearance.headId,
    bodyId: appearance.bodyId,
    rear,
    stride,
    flipX,
    recolour: appearance.clothingRecolour,
    bobPx,
    accessoryRowId: isWorking ? appearance.accessoryIds[0] : null,
    accessorySwingRad: accSwing,
  });

  if (!metrics) return { drawn: false, topY: screenY - 34 * zoom };

  // Staff work signature effect (pen swoosh, stamp check, clipboard check, med cross, mop splash)
  if (workEffectPhase >= 0 && appearance.effectIds[0]) {
    const effRowId = appearance.effectIds[0];
    const effSpec = MODULAR_ROWS[effRowId].effect;
    const pt = getAnchorFromMetrics(effSpec.anchor, metrics);
    drawAtlasEffectSprite(ctx, effRowId, effSpec.anchor, pt, zoom, flipX, workEffectPhase, animTime);
  }

  return { drawn: true, topY: metrics.topY };
}

function drawRecoveredPatientSprite(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  patient: Patient,
  recoveredId: MaladyId,
  blinkOffsetSec: number,
  blinkPeriodSec: number,
  screenX: number,
  screenY: number,
  zoom: number,
  selected: boolean,
  animTime: number
): SpriteRenderResult {
  if (!spriteAtlasCache.isSheetReady('recovered')) {
    return { drawn: false, topY: screenY - 34 * zoom };
  }

  const row = RECOVERED_ROWS[recoveredId];
  const stateMovingHint = patient.state === 'exiting';
  const motion = updateMotionTracker(
    patient.id,
    patient.x,
    patient.y,
    state.tick,
    state.speed,
    stateMovingHint
  );

  let rec = recoveryMap.get(patient.id);
  if (!rec) {
    // First frame seen in recovered state:
    // If patient is already moving (e.g. loaded from save mid-exit or already walking out),
    // skip the stationary discharge celebration so we never replay a completed discharge action!
    const alreadyWalkingOut = motion.isMoving || patient.path.length > 0 && state.tick > 0 && motion.distanceWalked > 0.05;
    rec = {
      seenRecovered: true,
      dischargeAnimStartedAt: alreadyWalkingOut ? null : animTime,
      dischargeAnimDone: alreadyWalkingOut,
    };
    recoveryMap.set(patient.id, rec);
  }

  // As soon as the patient starts moving, immediately finish celebration & switch to directional walking!
  if (motion.isMoving && !rec.dischargeAnimDone) {
    rec.dischargeAnimDone = true;
  }

  const { rear, flipX } = facingToView(patient.facing, false, motion.isMoving);

  let frameIdx: number;
  let bobPx = 0;

  if (motion.isMoving) {
    // Recovered atlas supplies 2 walking poses per view (cols 0-1 front, cols 2-3 rear)
    const walkPair = rear ? row.walkRearIndices : row.walkFrontIndices;
    frameIdx = walkPair[Math.floor(motion.distanceWalked * 3.4) % 2];
    bobPx = Math.abs(Math.sin(motion.distanceWalked * Math.PI * 3.4)) * 1.2;
  } else if (!rec.dischargeAnimDone && rec.dischargeAnimStartedAt !== null) {
    // Play discharge slip (col 6) then wave goodbye (col 7) ONCE while stationary
    const elapsed = animTime - rec.dischargeAnimStartedAt;
    if (elapsed < 0.75) {
      frameIdx = row.dischargeSlipIndex;
    } else if (elapsed < 1.45) {
      frameIdx = row.waveIndex;
    } else {
      rec.dischargeAnimDone = true;
      frameIdx = row.idleIndex;
    }
  } else {
    const cyclePos = (animTime + blinkOffsetSec) % blinkPeriodSec;
    frameIdx = cyclePos < 0.22 ? row.blinkIndex : row.idleIndex;
  }

  const part = spriteAtlasCache.getRecoveredFrame(recoveredId, frameIdx);
  if (!part) return { drawn: false, topY: screenY - 34 * zoom };

  const rect = row.frames[frameIdx];
  const scale = (row.targetHeightPx * zoom) / rect.h;
  const footScreenY = screenY - bobPx * zoom;
  const drawW = part.w * scale;
  const drawH = part.h * scale;
  const footX = rect.footX + part.pad;
  const footY = rect.footY + part.pad;

  drawGroundShadowAndSelection(ctx, screenX, screenY, zoom, selected);

  ctx.save();
  ctx.translate(screenX, footScreenY);
  if (flipX) ctx.scale(-1, 1);
  ctx.imageSmoothingEnabled = !row.pixelArt;
  ctx.drawImage(part.canvas, -footX * scale, -footY * scale, drawW, drawH);
  ctx.restore();

  return {
    drawn: true,
    topY: footScreenY - footY * scale,
  };
}

export function tryDrawPatientSprite(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  patient: Patient,
  screenX: number,
  screenY: number,
  zoom: number,
  selected: boolean,
  animTime: number,
  benchVisual?: PatientBenchVisualState | null,
  seatScreenPos?: { x: number; y: number }
): SpriteRenderResult {
  const appearance = resolvePatientAppearance(state.seed, patient.id, patient.maladies);

  // Switch to the NEW recovered atlas ONLY when existing logic confirms successful treatment/discharge!
  // Unsuccessful departures (referred, left, unresolved) retain symptomatic modular art + effects.
  if (isPatientSuccessfullyRecovered(patient)) {
    return drawRecoveredPatientSprite(
      ctx,
      state,
      patient,
      appearance.recoveredId,
      appearance.blinkOffsetSec,
      appearance.blinkPeriodSec,
      screenX,
      screenY,
      zoom,
      selected,
      animTime
    );
  }

  const headSheet = MODULAR_ROWS[appearance.headId].sheet;
  const bodySheet = MODULAR_ROWS[appearance.bodyId].sheet;
  if (!spriteAtlasCache.isSheetReady(headSheet) || !spriteAtlasCache.isSheetReady(bodySheet)) {
    return { drawn: false, topY: screenY - 34 * zoom };
  }

  const stateMovingHint = patient.state === 'walking' || patient.state === 'exiting';
  const motion = updateMotionTracker(
    patient.id,
    patient.x,
    patient.y,
    state.tick,
    state.speed,
    stateMovingHint
  );

  // If the patient is visually assigned to a bench slot and not walking, drive stand -> half -> seated choreography!
  // If movement is active, yield immediately to directional walking.
  const useBenchVisual = Boolean(benchVisual?.active && !motion.isMoving);
  const activeFacing = useBenchVisual && benchVisual ? benchVisual.facing : patient.facing;
  const { rear, flipX } = facingToView(activeFacing, useBenchVisual, useBenchVisual || motion.isMoving);

  // Basic 2-pose step cycle (stand <-> stride) driven strictly by movement; halts cleanly when stopped/blocked!
  const stride = !useBenchVisual && motion.isMoving && Math.floor(motion.distanceWalked * 3.4) % 2 === 1;
  const bobPx =
    !useBenchVisual && motion.isMoving ? Math.abs(Math.sin(motion.distanceWalked * Math.PI * 3.4)) * 1.25 : 0;

  // Staggered timing windows for signature effect(s) with a clean gap between the two Kes Gabungan effects
  let effect1Phase = -1;
  let effect2Phase = -1;
  if (appearance.isCombined) {
    // 5.8s cycle: Effect 1 in [0.08..0.38], gap [0.38..0.54], Effect 2 in [0.54..0.84]
    const cycle = ((animTime + appearance.actionOffsetSec) % 5.8) / 5.8;
    if (cycle >= 0.08 && cycle <= 0.38) effect1Phase = (cycle - 0.08) / 0.30;
    else if (cycle >= 0.54 && cycle <= 0.84) effect2Phase = (cycle - 0.54) / 0.30;
  } else {
    const cycle = ((animTime + appearance.actionOffsetSec) % 4.6) / 4.6;
    if (cycle >= 0.45 && cycle <= 0.82) effect1Phase = (cycle - 0.45) / 0.37;
  }

  // 1. Ground shadow & selection ring (when seated on bench, subtle ring around seat/floor)
  if (!useBenchVisual || benchVisual?.bodyStage === 'stand') {
    drawGroundShadowAndSelection(ctx, screenX, screenY, zoom, selected);
  } else if (selected && seatScreenPos) {
    ctx.beginPath();
    ctx.ellipse(seatScreenPos.x, seatScreenPos.y + 7 * zoom, 16 * zoom, 8 * zoom, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#1D4E9E';
    ctx.lineWidth = 2.4 * zoom;
    ctx.stroke();
  }

  // 2. Ground-anchored effects (Bayang Tertinggal ink shadow) render BEHIND the character!
  const groundEffectPos =
    useBenchVisual && seatScreenPos
      ? { x: seatScreenPos.x, y: seatScreenPos.y + 8 * zoom }
      : { x: screenX, y: screenY };
  appearance.effects.forEach((eff: MaladyEffectSpec, idx: number) => {
    if (eff.anchor !== 'ground') return;
    const p01 = idx === 0 ? effect1Phase : effect2Phase;
    drawAtlasEffectSprite(ctx, eff.malady, 'ground', groundEffectPos, zoom, flipX, p01, animTime);
  });

  // 3. Draw modular character (exactly ONE body + optional bodyId collar + ONE head centered on body's neck anchor!)
  const metrics = drawModularCharacterAssembly(ctx, screenX, screenY, zoom, {
    headId: appearance.headId,
    bodyId: appearance.bodyId,
    rear,
    stride,
    flipX,
    recolour: appearance.clothingRecolour,
    bobPx,
    accessoryRowId:
      useBenchVisual && benchVisual?.bodyStage === 'seated' ? null : appearance.accessoryIds[0] ?? null,
    benchStage: useBenchVisual && benchVisual ? benchVisual.bodyStage : 'stand',
    seatScreenPos: useBenchVisual ? seatScreenPos : undefined,
    seatBlend01: useBenchVisual && benchVisual ? benchVisual.seatBlend01 : 0,
  });

  if (!metrics) return { drawn: false, topY: screenY - 34 * zoom };

  let highestY = metrics.topY;

  // 4. Draw non-ground signature effects at their resolved body anchors!
  appearance.effects.forEach((eff: MaladyEffectSpec, idx: number) => {
    if (eff.anchor === 'ground') return;
    const p01 = idx === 0 ? effect1Phase : effect2Phase;
    const anchorPt = getAnchorFromMetrics(eff.anchor, metrics);
    const effTop = drawAtlasEffectSprite(ctx, eff.malady, eff.anchor, anchorPt, zoom, flipX, p01, animTime);
    if (effTop !== null && eff.anchor === 'overhead') {
      highestY = Math.min(highestY, effTop);
    }
  });

  return { drawn: true, topY: highestY };
}

// Reusable preview helper using the EXACT same modular assembly, collar & bench anchor math for the dev preview!
export function drawModularPreviewCharacter(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  zoom: number,
  options: {
    headId: ModularRowId;
    bodyId: ModularRowId;
    facing: Direction;
    stride: boolean;
    benchStage?: BenchVisualBodyStage;
    seatScreenPos?: { x: number; y: number };
    seatBlend01?: number;
    hideCollar?: boolean;
    effects?: MaladyEffectSpec[];
    showEffects?: boolean;
    showAccessory?: boolean;
    animTime?: number;
  }
): boolean {
  const headSheet = MODULAR_ROWS[options.headId].sheet;
  const bodySheet = MODULAR_ROWS[options.bodyId].sheet;
  if (!spriteAtlasCache.isSheetReady(headSheet) || !spriteAtlasCache.isSheetReady(bodySheet)) {
    return false;
  }

  const { rear, flipX } = facingToView(options.facing, true, true);
  const t = options.animTime ?? 0;
  const isSeatedPose = options.benchStage === 'seated' || options.benchStage === 'half';

  // Ground shadow (skip over bench cushion when seated)
  if (!isSeatedPose) {
    drawGroundShadowAndSelection(ctx, screenX, screenY, zoom, false);
  }

  // Ground effects behind character
  if (options.showEffects && options.effects) {
    const groundPt =
      isSeatedPose && options.seatScreenPos
        ? { x: options.seatScreenPos.x, y: options.seatScreenPos.y + 8 * zoom }
        : { x: screenX, y: screenY };
    options.effects.forEach((eff, idx) => {
      if (eff.anchor !== 'ground') return;
      const p01 = idx === 0 ? 0.5 : 0.5;
      drawAtlasEffectSprite(ctx, eff.malady, 'ground', groundPt, zoom, flipX, p01, t);
    });
  }

  const bodyRow = MODULAR_ROWS[options.bodyId];
  const accId =
    !isSeatedPose &&
    options.showAccessory &&
    !bodyRow.accessory.skipBecauseBaked &&
    (bodyRow.accessory.showOnPatientBody || bodyRow.accessory.onlyDuringWork)
      ? options.bodyId
      : null;

  const metrics = drawModularCharacterAssembly(ctx, screenX, screenY, zoom, {
    headId: options.headId,
    bodyId: options.bodyId,
    rear,
    stride: !isSeatedPose && options.stride,
    flipX,
    recolour: { id: 'base', mode: 'none', hueDelta: 0, satScale: 1, lightDelta: 0 },
    bobPx: 0,
    accessoryRowId: accId,
    benchStage: options.benchStage,
    seatScreenPos: options.seatScreenPos,
    seatBlend01: options.seatBlend01,
    hideCollar: options.hideCollar,
  });

  if (!metrics) return false;

  if (options.showEffects && options.effects) {
    options.effects.forEach((eff, idx) => {
      if (eff.anchor === 'ground') return;
      const pt = getAnchorFromMetrics(eff.anchor, metrics);
      const cycle = (t % 3.2) / 3.2;
      const p01 =
        eff.anchor === 'overhead'
          ? 0.5
          : idx === 0
          ? cycle < 0.45
            ? cycle / 0.45
            : 0.45
          : cycle >= 0.5
          ? (cycle - 0.5) / 0.45
          : 0.45;
      drawAtlasEffectSprite(ctx, eff.malady, eff.anchor, pt, zoom, flipX, p01, t);
    });
  }

  return true;
}

export function drawRecoveredPreviewCharacter(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  zoom: number,
  maladyId: MaladyId,
  frameIdx: number,
  flipX = false
): boolean {
  if (!spriteAtlasCache.isSheetReady('recovered')) return false;
  const row = RECOVERED_ROWS[maladyId];
  const idx = Math.max(0, Math.min(row.frames.length - 1, frameIdx));
  const part = spriteAtlasCache.getRecoveredFrame(maladyId, idx);
  if (!part) return false;
  const rect = row.frames[idx];
  const scale = (row.targetHeightPx * zoom) / rect.h;
  const drawW = part.w * scale;
  const drawH = part.h * scale;
  const footX = rect.footX + part.pad;
  const footY = rect.footY + part.pad;

  drawGroundShadowAndSelection(ctx, screenX, screenY, zoom, false);
  ctx.save();
  ctx.translate(screenX, screenY);
  if (flipX) ctx.scale(-1, 1);
  ctx.imageSmoothingEnabled = !row.pixelArt;
  ctx.drawImage(part.canvas, -footX * scale, -footY * scale, drawW, drawH);
  ctx.restore();
  return true;
}

function drawGroundShadowAndSelection(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  zoom: number,
  selected: boolean
): void {
  if (selected) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 16 * zoom, 8 * zoom, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#1D4E9E';
    ctx.lineWidth = 2.4 * zoom;
    ctx.stroke();
    ctx.fillStyle = 'rgba(29, 78, 158, 0.16)';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.ellipse(cx, cy, 11 * zoom, 5.2 * zoom, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(26, 36, 43, 0.22)';
  ctx.fill();
}
