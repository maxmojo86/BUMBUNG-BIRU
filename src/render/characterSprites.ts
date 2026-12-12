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
import {
  DIALOGUE_HEAD_MANIFEST,
  DialogueExpression,
  DialogueHeadAtlasKind,
  DialogueHeadFrameSpec,
  DialogueHeadRowSpec,
  StaffDialogueHeadId,
} from './dialogueHeadManifest';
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

export interface ActorSpriteOverride {
  expression?: DialogueExpression;
  forceFacing?: Direction;
  forceMoving?: boolean;
  stagedX?: number;
  stagedY?: number;
  engagedInDialogue?: boolean;
}

export interface ActorHitBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DialogueHeadPlacementMetrics {
  headScale: number;
  headFlipX: boolean;
  drawX: number;
  drawY: number;
  drawW: number;
  drawH: number;
  visibleBounds: ActorHitBounds;
  headCenterX: number;
  headCenterY: number;
  mouthAnchor: { x: number; y: number };
  overheadAnchor: { x: number; y: number };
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
  stateMovingHint: boolean,
  forceMoving?: boolean
): AgentMotionTracker {
  let tr = motionMap.get(id);
  if (!tr) {
    tr = {
      lastX: x,
      lastY: y,
      lastTick: simTick,
      distanceWalked: 0,
      isMoving: Boolean(forceMoving),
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
    tr.isMoving = Boolean(forceMoving);
  } else if (forceMoving !== undefined) {
    tr.isMoving = forceMoving;
    tr.lastTick = simTick;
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

/**
 * Resolves which expression column to draw for a modular actor while honouring:
 * - look_at_player is used only for direct player conversations (always unmirrored)
 * - rear stays rear until the actor visibly turns
 */
export function resolveModularHeadExpression(
  requested: DialogueExpression | undefined,
  rear: boolean
): DialogueExpression {
  if (requested === 'look_at_player') return 'look_at_player';
  if (rear || requested === 'rear') return 'rear';
  return requested ?? 'neutral';
}

/**
 * Pure geometry computation for placing an expression head cell from dialogue_head_manifest.json
 * onto a body frame's screen-space neck anchor. Exported for both Canvas 2D rendering and tests.
 */
export function computeDialogueHeadPlacement(
  neckScreenX: number,
  neckScreenY: number,
  zoom: number,
  row: DialogueHeadRowSpec,
  expression: DialogueExpression,
  bodyFlipX: boolean,
  extraSeatOffsetY = 0,
  pad = 0
): DialogueHeadPlacementMetrics {
  const frame: DialogueHeadFrameSpec = row.frames[expression] ?? row.frames.neutral;
  const headScale = zoom / DIALOGUE_HEAD_MANIFEST.pixelsPerCanvasPixel;
  // Direct eye-contact frame faces straight toward the viewer and is NEVER mirrored.
  const headFlipX = expression === 'look_at_player' ? false : bodyFlipX;
  const headDir = headFlipX ? -1 : 1;
  const bodyDir = bodyFlipX ? -1 : 1;
  const seatY = neckScreenY + (row.headSeatOffsetY + extraSeatOffsetY) * zoom;

  const drawX = -(frame.attachX + pad) * headScale;
  const drawY = -(frame.attachY + pad) * headScale;
  const drawW = (frame.w + pad * 2) * headScale;
  const drawH = (frame.h + pad * 2) * headScale;

  const vb = frame.visibleBounds;
  const x1 = neckScreenX + headDir * (vb.x - frame.attachX) * headScale;
  const x2 = neckScreenX + headDir * (vb.x + vb.w - frame.attachX) * headScale;
  const visLeft = Math.min(x1, x2);
  const visRight = Math.max(x1, x2);
  const visTop = seatY + (vb.y - frame.attachY) * headScale;
  const visBottom = seatY + (vb.y + vb.h - frame.attachY) * headScale;
  const visW = visRight - visLeft;
  const visH = visBottom - visTop;

  const headCenterX = (visLeft + visRight) * 0.5;
  const headCenterY = (visTop + visBottom) * 0.5;

  const mouthAnchor = frame.mouthAnchor
    ? {
        x: neckScreenX + headDir * (frame.mouthAnchor.x - frame.attachX) * headScale,
        y: seatY + (frame.mouthAnchor.y - frame.attachY) * headScale,
      }
    : {
        // Fallback when mouthAnchor is null (rear view)
        x: headCenterX + bodyDir * (visW * 0.28),
        y: headCenterY + visH * 0.16,
      };

  const overheadAnchor = {
    x: neckScreenX + headDir * (frame.overheadAnchor.x - frame.attachX) * headScale,
    y: seatY + (frame.overheadAnchor.y - frame.attachY) * headScale,
  };

  return {
    headScale,
    headFlipX,
    drawX,
    drawY,
    drawW,
    drawH,
    visibleBounds: { x: visLeft, y: visTop, w: visW, h: visH },
    headCenterX,
    headCenterY,
    mouthAnchor,
    overheadAnchor,
  };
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
  hitBounds: ActorHitBounds;
  bubbleAnchor: { x: number; y: number };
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
// and ONE modular head layer (expression atlas when loaded, otherwise legacy modular head) centered on the neck anchor.
// Supports standing, stride, half-lowered, and seated bench poses; mirrors artwork and anchors cleanly when flipX = true.
export function drawModularCharacterAssembly(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  zoom: number,
  options: {
    headId: ModularRowId;
    dialogueHeadAtlas?: DialogueHeadAtlasKind;
    dialogueHeadRowId?: StaffDialogueHeadId | MaladyId;
    expression?: DialogueExpression;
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

  const effectiveExpr = resolveModularHeadExpression(options.expression, options.rear);
  const atlasKind: DialogueHeadAtlasKind =
    options.dialogueHeadAtlas ?? (isMaladyRow(options.headId) ? 'patient' : 'staff');
  const dialogueRowId: StaffDialogueHeadId | MaladyId =
    options.dialogueHeadRowId ?? options.headId;

  // Prefer the new expression head atlas; fall back cleanly to the original modular head while loading/on error.
  const dialogueHeadPart = spriteAtlasCache.getDialogueHeadPart(atlasKind, dialogueRowId, effectiveExpr);
  const legacyHeadPart = dialogueHeadPart
    ? null
    : spriteAtlasCache.getHeadPart(options.headId, effectiveExpr === 'rear');
  if (!dialogueHeadPart && !legacyHeadPart) return null;

  // When looking straight at the player, keep body facing front too (never rear body + eye-contact face)
  const bodyRear = effectiveExpr === 'look_at_player' ? false : options.rear;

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
        ? bodyRear
          ? 'seat_rear'
          : 'seat_front'
        : bodyRear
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
      const blend = options.benchStage === 'seated' ? 1 : options.seatBlend01 ?? 0.65;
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
      bodyDrawLocalX = -bFootX * bodyScale;
      bodyDrawLocalY = -bFootY * bodyScale;
      neckLocalX = (bNeckX - bFootX) * bodyScale;
      neckLocalY = (bNeckY - bFootY) * bodyScale;
      footLocalY = 0;
    }
  } else {
    const pose: ModularBodyPose = options.stride
      ? bodyRear
        ? 'stride_rear'
        : 'stride_front'
      : bodyRear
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
      ? spriteAtlasCache.getCollarPart(options.bodyId, bodyRear, options.recolour)
      : null;

  // Apply existing collar pair headSeatDeltaY ONCE for Kes Gabungan
  const headSeatDelta = showCollar && collarPart ? collarAdj.headSeatDeltaY ?? 0 : 0;

  const neckScreenX = originScreenX + dir * neckLocalX;
  const neckScreenY = originScreenY + neckLocalY;
  const bodyTopY = originScreenY + bodyDrawLocalY;
  const groundScreenY = originScreenY + footLocalY;

  const bodyLeftX = Math.min(
    originScreenX + dir * bodyDrawLocalX,
    originScreenX + dir * (bodyDrawLocalX + bodyDrawW)
  );
  const bodyRightX = Math.max(
    originScreenX + dir * bodyDrawLocalX,
    originScreenX + dir * (bodyDrawLocalX + bodyDrawW)
  );

  // 1 & 2. Body layer + optional collar layer
  ctx.save();
  ctx.translate(originScreenX, originScreenY);
  if (options.flipX) ctx.scale(-1, 1);

  ctx.imageSmoothingEnabled = !bodyPixelArt;
  ctx.drawImage(bodyCanvas, bodyDrawLocalX, bodyDrawLocalY, bodyDrawW, bodyDrawH);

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
  ctx.restore();

  // 3. Head layer (drawn in screen space around neck anchor so look_at_player stays strictly unmirrored)
  let headTopY: number;
  let headCenterX: number;
  let headCenterY: number;
  let mouthAnchor: { x: number; y: number };
  let overheadAnchor: { x: number; y: number };
  let headVisBounds: ActorHitBounds;

  if (dialogueHeadPart) {
    const placement = computeDialogueHeadPlacement(
      neckScreenX,
      neckScreenY,
      zoom,
      dialogueHeadPart.row,
      effectiveExpr,
      options.flipX,
      headSeatDelta,
      dialogueHeadPart.pad
    );

    ctx.save();
    ctx.translate(neckScreenX, neckScreenY + (dialogueHeadPart.row.headSeatOffsetY + headSeatDelta) * zoom);
    if (placement.headFlipX) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = !dialogueHeadPart.row.pixelArt;
    ctx.drawImage(
      dialogueHeadPart.canvas,
      placement.drawX,
      placement.drawY,
      placement.drawW,
      placement.drawH
    );
    ctx.restore();

    headVisBounds = placement.visibleBounds;
    headTopY = placement.visibleBounds.y;
    headCenterX = placement.headCenterX;
    headCenterY = placement.headCenterY;
    mouthAnchor = placement.mouthAnchor;
    overheadAnchor = placement.overheadAnchor;
  } else if (legacyHeadPart) {
    const headScale = (headRow.targetHeadHeightPx * zoom) / legacyHeadPart.rect.h;
    const hAttachX = legacyHeadPart.rect.attachX + legacyHeadPart.pad;
    const hAttachY = legacyHeadPart.rect.attachY + legacyHeadPart.pad;
    const headDrawW = legacyHeadPart.w * headScale;
    const headDrawH = legacyHeadPart.h * headScale;
    const seatY = neckScreenY + (headRow.headSeatOffsetY + headSeatDelta) * zoom;

    ctx.save();
    ctx.translate(neckScreenX, seatY);
    if (options.flipX) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = !headRow.pixelArt;
    ctx.drawImage(legacyHeadPart.canvas, -hAttachX * headScale, -hAttachY * headScale, headDrawW, headDrawH);
    ctx.restore();

    const hLeft = Math.min(
      neckScreenX - dir * hAttachX * headScale,
      neckScreenX + dir * (headDrawW - hAttachX * headScale)
    );
    const hRight = Math.max(
      neckScreenX - dir * hAttachX * headScale,
      neckScreenX + dir * (headDrawW - hAttachX * headScale)
    );
    headTopY = seatY - hAttachY * headScale;
    headCenterX = (hLeft + hRight) * 0.5;
    headCenterY = headTopY + headDrawH * 0.5;
    headVisBounds = { x: hLeft, y: headTopY, w: hRight - hLeft, h: headDrawH };
    mouthAnchor = {
      x: headCenterX + dir * (headDrawW * 0.28),
      y: headCenterY + headDrawH * 0.16,
    };
    overheadAnchor = {
      x: headCenterX,
      y: headTopY,
    };
  } else {
    return null;
  }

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
        ctx.translate(originScreenX, originScreenY);
        if (options.flipX) ctx.scale(-1, 1);
        ctx.translate(ax, ay);
        if (options.accessorySwingRad) ctx.rotate(options.accessorySwingRad);
        ctx.imageSmoothingEnabled = !accRow.pixelArt;
        ctx.drawImage(accPart.canvas, -aW * 0.5, -aH * 0.5, aW, aH);
        ctx.restore();
      }
    }
  }

  const mkBodyAnchor = (a: { rx: number; ry: number }) => ({
    x: originScreenX + dir * (a.rx * bodyDrawW),
    y: groundScreenY - a.ry * bodyDrawH,
  });

  const boundsLeft = Math.min(bodyLeftX, headVisBounds.x);
  const boundsRight = Math.max(bodyRightX, headVisBounds.x + headVisBounds.w);
  const boundsTop = Math.min(bodyTopY, headVisBounds.y);
  const boundsBottom = Math.max(groundScreenY, headVisBounds.y + headVisBounds.h);

  return {
    topY: boundsTop,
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
    mouthAnchor,
    overheadAnchor,
    groundAnchor: {
      x: originScreenX,
      y: groundScreenY,
    },
    hitBounds: {
      x: boundsLeft,
      y: boundsTop,
      w: boundsRight - boundsLeft,
      h: boundsBottom - boundsTop,
    },
    bubbleAnchor: {
      x: overheadAnchor.x,
      y: Math.min(headTopY, overheadAnchor.y),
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
    alpha = isAmbient ? 0.68 : 0.72 + Math.sin(phase01 * Math.PI) * 0.28;
    scaleMult = isAmbient ? 0.92 : 1.0 + Math.sin(phase01 * Math.PI) * 0.24;
  } else if (rowId === 'hujan_peribadi') {
    alpha = isAmbient ? 0.92 : 1.0;
    scaleMult = isAmbient ? 0.96 : 1.04 + Math.sin(phase01 * Math.PI) * 0.08;
    extraDy = Math.sin(animTime * 2.8) * 2.2 * zoom;
  } else {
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
  bubbleAnchor?: { x: number; y: number };
  hitBounds?: ActorHitBounds;
}

export function tryDrawStaffSprite(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  staff: StaffMember,
  screenX: number,
  screenY: number,
  zoom: number,
  selected: boolean,
  animTime: number,
  override?: ActorSpriteOverride
): SpriteRenderResult {
  if (!spriteAtlasCache.isSheetReady('staff')) {
    return { drawn: false, topY: screenY - 34 * zoom };
  }

  const appearance = resolveStaffAppearance(state.seed, staff);
  const trackX = override?.stagedX ?? staff.x;
  const trackY = override?.stagedY ?? staff.y;
  const stateMovingHint =
    override?.forceMoving ?? (staff.state === 'walking' || staff.state === 'break_walking');
  const motion = updateMotionTracker(
    staff.id,
    trackX,
    trackY,
    state.tick,
    state.speed,
    stateMovingHint,
    override?.forceMoving
  );

  const activeFacing = override?.forceFacing ?? staff.facing;
  const allowRearWhenIdle = override?.forceFacing !== undefined;
  const { rear, flipX } = facingToView(activeFacing, allowRearWhenIdle, motion.isMoving);

  const stride = motion.isMoving && Math.floor(motion.distanceWalked * 3.4) % 2 === 1;
  const bobPx = motion.isMoving ? Math.abs(Math.sin(motion.distanceWalked * Math.PI * 3.4)) * 1.3 : 0;

  const isStaged = override?.stagedX !== undefined || override?.stagedY !== undefined;
  const isWorking =
    !isStaged && !motion.isMoving && (staff.state === 'serving' || staff.state === 'mopping');
  const workCycle = ((animTime + appearance.actionPhaseOffsetSec) % 2.1) / 2.1;
  const workEffectPhase =
    isWorking && workCycle >= 0.24 && workCycle <= 0.78 ? (workCycle - 0.24) / 0.54 : -1;
  const accSwing = isWorking ? Math.sin(animTime * 9.5 + appearance.actionPhaseOffsetSec) * 0.24 : 0;

  drawGroundShadowAndSelection(ctx, screenX, screenY, zoom, selected);

  const metrics = drawModularCharacterAssembly(ctx, screenX, screenY, zoom, {
    headId: appearance.headId,
    dialogueHeadAtlas: 'staff',
    dialogueHeadRowId: appearance.dialogueHeadId,
    expression: override?.expression,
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

  if (workEffectPhase >= 0 && appearance.effectIds[0]) {
    const effRowId = appearance.effectIds[0];
    const effSpec = MODULAR_ROWS[effRowId].effect;
    const pt = getAnchorFromMetrics(effSpec.anchor, metrics);
    drawAtlasEffectSprite(ctx, effRowId, effSpec.anchor, pt, zoom, flipX, workEffectPhase, animTime);
  }

  return {
    drawn: true,
    topY: metrics.topY,
    bubbleAnchor: metrics.bubbleAnchor,
    hitBounds: metrics.hitBounds,
  };
}

/**
 * Resolves the head expression & intact-blink decision for a recovered patient frame.
 * Exported as a pure function so automated tests can verify blink/mood/rear/fallback rules.
 */
export function resolveRecoveredFramePresentation(options: {
  maladyId: MaladyId;
  frameIdx: number;
  requestedExpression?: DialogueExpression;
  engagedInDialogue?: boolean;
  headlessBodyReady: boolean;
  recoveredHeadReady: boolean;
  intactRecoveredReady: boolean;
}): {
  mode: 'headless_composed' | 'intact_fallback' | 'none';
  expression: DialogueExpression;
  bodyFrameIdx: number;
} {
  const row = RECOVERED_ROWS[options.maladyId];
  const requested = options.requestedExpression ?? 'neutral';
  const isRearWalk = row.walkRearIndices.includes(options.frameIdx);
  const isCelebration =
    options.frameIdx === row.dischargeSlipIndex || options.frameIdx === row.waveIndex;
  const isBlinkFrame = options.frameIdx === row.blinkIndex;

  // Determine active expression for this frame
  let expr: DialogueExpression;
  if (requested === 'look_at_player') {
    expr = 'look_at_player';
  } else if (isRearWalk) {
    expr = 'rear';
  } else if (requested !== 'neutral') {
    expr = requested;
  } else if (isCelebration) {
    // Discharge slip (6) and wave (7) default to amused unless overridden
    expr = 'amused';
  } else {
    expr = 'neutral';
  }

  // Reuse original intact blink frame (5) ONLY for neutral, unengaged idle blink
  if (isBlinkFrame && expr === 'neutral' && !options.engagedInDialogue && options.intactRecoveredReady) {
    return {
      mode: 'intact_fallback',
      expression: 'neutral',
      bodyFrameIdx: row.blinkIndex,
    };
  }

  // If both headless body and recovered head atlases are loaded, compose them cleanly!
  if (options.headlessBodyReady && options.recoveredHeadReady) {
    // On eye-contact, ensure we use a front-facing body pose (never rear walk body)
    const bodyFrameIdx =
      expr === 'look_at_player' && isRearWalk ? row.idleIndex : options.frameIdx;
    return {
      mode: 'headless_composed',
      expression: expr,
      bodyFrameIdx,
    };
  }

  // Never draw a replacement head over an intact baked head: fall back to intact frame once.
  if (options.intactRecoveredReady) {
    return {
      mode: 'intact_fallback',
      expression: expr,
      bodyFrameIdx: options.frameIdx,
    };
  }

  return { mode: 'none', expression: expr, bodyFrameIdx: options.frameIdx };
}

function drawRecoveredFrameCore(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  footScreenY: number,
  zoom: number,
  maladyId: MaladyId,
  frameIdx: number,
  flipX: boolean,
  requestedExpression?: DialogueExpression,
  engagedInDialogue?: boolean
): SpriteRenderResult {
  const row = RECOVERED_ROWS[maladyId];
  const idx = Math.max(0, Math.min(row.frames.length - 1, frameIdx));

  const decision = resolveRecoveredFramePresentation({
    maladyId,
    frameIdx: idx,
    requestedExpression,
    engagedInDialogue,
    headlessBodyReady: spriteAtlasCache.isSheetReady('dialogue_recovered_bodies'),
    recoveredHeadReady: spriteAtlasCache.isSheetReady('dialogue_recovered_heads'),
    intactRecoveredReady: spriteAtlasCache.isSheetReady('recovered'),
  });

  if (decision.mode === 'headless_composed') {
    const bodyPart = spriteAtlasCache.getRecoveredHeadlessBodyPart(maladyId, decision.bodyFrameIdx);
    const headPart = spriteAtlasCache.getDialogueHeadPart('recovered', maladyId, decision.expression);
    if (bodyPart && headPart) {
      const bodyScale = (bodyPart.targetHeightPx * zoom) / bodyPart.frame.h;
      const drawW = bodyPart.w * bodyScale;
      const drawH = bodyPart.h * bodyScale;
      const footX = bodyPart.frame.footX + bodyPart.pad;
      const footY = bodyPart.frame.footY + bodyPart.pad;
      const neckLocalX = (bodyPart.frame.neckX - bodyPart.frame.footX) * bodyScale;
      const neckLocalY = (bodyPart.frame.neckY - bodyPart.frame.footY) * bodyScale;
      const dir = flipX ? -1 : 1;

      // 1. Headless recovered body (always smooth — recovered demam_piksel is non-pixel-art)
      ctx.save();
      ctx.translate(screenX, footScreenY);
      if (flipX) ctx.scale(-1, 1);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(bodyPart.canvas, -footX * bodyScale, -footY * bodyScale, drawW, drawH);
      ctx.restore();

      // 2. Separate recovered head placed on (neckX, neckY) + headSeatOffsetY * zoom
      const neckScreenX = screenX + dir * neckLocalX;
      const neckScreenY = footScreenY + neckLocalY;
      const placement = computeDialogueHeadPlacement(
        neckScreenX,
        neckScreenY,
        zoom,
        headPart.row,
        decision.expression,
        flipX,
        0,
        headPart.pad
      );

      ctx.save();
      ctx.translate(neckScreenX, neckScreenY + headPart.row.headSeatOffsetY * zoom);
      if (placement.headFlipX) ctx.scale(-1, 1);
      ctx.imageSmoothingEnabled = !headPart.row.pixelArt;
      ctx.drawImage(headPart.canvas, placement.drawX, placement.drawY, placement.drawW, placement.drawH);
      ctx.restore();

      const bodyLeft = Math.min(screenX - dir * footX * bodyScale, screenX + dir * (drawW - footX * bodyScale));
      const bodyRight = Math.max(screenX - dir * footX * bodyScale, screenX + dir * (drawW - footX * bodyScale));
      const bodyTop = footScreenY - footY * bodyScale;
      const topY = Math.min(bodyTop, placement.visibleBounds.y);
      const hitLeft = Math.min(bodyLeft, placement.visibleBounds.x);
      const hitRight = Math.max(bodyRight, placement.visibleBounds.x + placement.visibleBounds.w);

      return {
        drawn: true,
        topY,
        bubbleAnchor: {
          x: placement.overheadAnchor.x,
          y: Math.min(placement.visibleBounds.y, placement.overheadAnchor.y),
        },
        hitBounds: {
          x: hitLeft,
          y: topY,
          w: hitRight - hitLeft,
          h: Math.max(footScreenY, placement.visibleBounds.y + placement.visibleBounds.h) - topY,
        },
      };
    }
  }

  // Fallback: draw intact recovered frame ONCE (also used for neutral unengaged idle blink frame 5)
  if (!spriteAtlasCache.isSheetReady('recovered')) {
    return { drawn: false, topY: footScreenY - 34 * zoom };
  }
  const part = spriteAtlasCache.getRecoveredFrame(maladyId, decision.bodyFrameIdx);
  if (!part) return { drawn: false, topY: footScreenY - 34 * zoom };

  const rect = row.frames[decision.bodyFrameIdx];
  const scale = (row.targetHeightPx * zoom) / rect.h;
  const drawW = part.w * scale;
  const drawH = part.h * scale;
  const footX = rect.footX + part.pad;
  const footY = rect.footY + part.pad;

  ctx.save();
  ctx.translate(screenX, footScreenY);
  if (flipX) ctx.scale(-1, 1);
  ctx.imageSmoothingEnabled = !row.pixelArt;
  ctx.drawImage(part.canvas, -footX * scale, -footY * scale, drawW, drawH);
  ctx.restore();

  const topY = footScreenY - footY * scale;
  return {
    drawn: true,
    topY,
    bubbleAnchor: { x: screenX, y: topY },
    hitBounds: {
      x: screenX - drawW * 0.5,
      y: topY,
      w: drawW,
      h: drawH,
    },
  };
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
  animTime: number,
  override?: ActorSpriteOverride
): SpriteRenderResult {
  const hasAnyRecoveredAsset =
    spriteAtlasCache.isSheetReady('recovered') ||
    (spriteAtlasCache.isSheetReady('dialogue_recovered_bodies') &&
      spriteAtlasCache.isSheetReady('dialogue_recovered_heads'));
  if (!hasAnyRecoveredAsset) {
    return { drawn: false, topY: screenY - 34 * zoom };
  }

  const row = RECOVERED_ROWS[recoveredId];
  const trackX = override?.stagedX ?? patient.x;
  const trackY = override?.stagedY ?? patient.y;
  const stateMovingHint = override?.forceMoving ?? patient.state === 'exiting';
  const motion = updateMotionTracker(
    patient.id,
    trackX,
    trackY,
    state.tick,
    state.speed,
    stateMovingHint,
    override?.forceMoving
  );

  let rec = recoveryMap.get(patient.id);
  if (!rec) {
    const alreadyWalkingOut =
      motion.isMoving || (patient.path.length > 0 && state.tick > 0 && motion.distanceWalked > 0.05);
    rec = {
      seenRecovered: true,
      dischargeAnimStartedAt: alreadyWalkingOut ? null : animTime,
      dischargeAnimDone: alreadyWalkingOut,
    };
    recoveryMap.set(patient.id, rec);
  }

  if (motion.isMoving && !rec.dischargeAnimDone) {
    rec.dischargeAnimDone = true;
  }

  const activeFacing = override?.forceFacing ?? patient.facing;
  const allowRearWhenIdle = override?.forceFacing !== undefined;
  const { rear, flipX } = facingToView(activeFacing, allowRearWhenIdle, motion.isMoving);

  let frameIdx: number;
  let bobPx = 0;

  if (motion.isMoving) {
    const walkPair = rear ? row.walkRearIndices : row.walkFrontIndices;
    frameIdx = walkPair[Math.floor(motion.distanceWalked * 3.4) % 2];
    bobPx = Math.abs(Math.sin(motion.distanceWalked * Math.PI * 3.4)) * 1.2;
  } else if (!rec.dischargeAnimDone && rec.dischargeAnimStartedAt !== null && !override?.engagedInDialogue) {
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

  const footScreenY = screenY - bobPx * zoom;
  drawGroundShadowAndSelection(ctx, screenX, screenY, zoom, selected);

  return drawRecoveredFrameCore(
    ctx,
    screenX,
    footScreenY,
    zoom,
    recoveredId,
    frameIdx,
    flipX,
    override?.expression,
    override?.engagedInDialogue
  );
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
  seatScreenPos?: { x: number; y: number },
  override?: ActorSpriteOverride
): SpriteRenderResult {
  const appearance = resolvePatientAppearance(state.seed, patient.id, patient.maladies);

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
      animTime,
      override
    );
  }

  const headSheet = MODULAR_ROWS[appearance.headId].sheet;
  const bodySheet = MODULAR_ROWS[appearance.bodyId].sheet;
  if (!spriteAtlasCache.isSheetReady(headSheet) || !spriteAtlasCache.isSheetReady(bodySheet)) {
    return { drawn: false, topY: screenY - 34 * zoom };
  }

  const trackX = override?.stagedX ?? patient.x;
  const trackY = override?.stagedY ?? patient.y;
  const stateMovingHint =
    override?.forceMoving ?? (patient.state === 'walking' || patient.state === 'exiting');
  const motion = updateMotionTracker(
    patient.id,
    trackX,
    trackY,
    state.tick,
    state.speed,
    stateMovingHint,
    override?.forceMoving
  );

  const isStaged = override?.stagedX !== undefined || override?.stagedY !== undefined;
  const useBenchVisual = Boolean(!isStaged && benchVisual?.active && !motion.isMoving);
  const activeFacing =
    override?.forceFacing ?? (useBenchVisual && benchVisual ? benchVisual.facing : patient.facing);
  const { rear, flipX } = facingToView(
    activeFacing,
    useBenchVisual || override?.forceFacing !== undefined,
    useBenchVisual || motion.isMoving
  );

  const stride = !useBenchVisual && motion.isMoving && Math.floor(motion.distanceWalked * 3.4) % 2 === 1;
  const bobPx =
    !useBenchVisual && motion.isMoving ? Math.abs(Math.sin(motion.distanceWalked * Math.PI * 3.4)) * 1.25 : 0;

  let effect1Phase = -1;
  let effect2Phase = -1;
  if (appearance.isCombined) {
    const cycle = ((animTime + appearance.actionOffsetSec) % 5.8) / 5.8;
    if (cycle >= 0.08 && cycle <= 0.38) effect1Phase = (cycle - 0.08) / 0.30;
    else if (cycle >= 0.54 && cycle <= 0.84) effect2Phase = (cycle - 0.54) / 0.30;
  } else {
    const cycle = ((animTime + appearance.actionOffsetSec) % 4.6) / 4.6;
    if (cycle >= 0.45 && cycle <= 0.82) effect1Phase = (cycle - 0.45) / 0.37;
  }

  if (!useBenchVisual || benchVisual?.bodyStage === 'stand') {
    drawGroundShadowAndSelection(ctx, screenX, screenY, zoom, selected);
  } else if (selected && seatScreenPos) {
    ctx.beginPath();
    ctx.ellipse(seatScreenPos.x, seatScreenPos.y + 7 * zoom, 16 * zoom, 8 * zoom, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#1D4E9E';
    ctx.lineWidth = 2.4 * zoom;
    ctx.stroke();
  }

  const groundEffectPos =
    useBenchVisual && seatScreenPos
      ? { x: seatScreenPos.x, y: seatScreenPos.y + 8 * zoom }
      : { x: screenX, y: screenY };
  appearance.effects.forEach((eff: MaladyEffectSpec, idx: number) => {
    if (eff.anchor !== 'ground') return;
    const p01 = idx === 0 ? effect1Phase : effect2Phase;
    drawAtlasEffectSprite(ctx, eff.malady, 'ground', groundEffectPos, zoom, flipX, p01, animTime);
  });

  const metrics = drawModularCharacterAssembly(ctx, screenX, screenY, zoom, {
    headId: appearance.headId,
    dialogueHeadAtlas: 'patient',
    dialogueHeadRowId: appearance.headId,
    expression: override?.expression,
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

  appearance.effects.forEach((eff: MaladyEffectSpec, idx: number) => {
    if (eff.anchor === 'ground') return;
    const p01 = idx === 0 ? effect1Phase : effect2Phase;
    const anchorPt = getAnchorFromMetrics(eff.anchor, metrics);
    const effTop = drawAtlasEffectSprite(ctx, eff.malady, eff.anchor, anchorPt, zoom, flipX, p01, animTime);
    if (effTop !== null && eff.anchor === 'overhead') {
      highestY = Math.min(highestY, effTop);
    }
  });

  return {
    drawn: true,
    topY: highestY,
    bubbleAnchor: {
      x: metrics.bubbleAnchor.x,
      y: Math.min(metrics.bubbleAnchor.y, highestY),
    },
    hitBounds: metrics.hitBounds,
  };
}

// Reusable preview helper using the EXACT same modular assembly, expression heads, collar & bench anchor math!
export function drawModularPreviewCharacter(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  zoom: number,
  options: {
    headId: ModularRowId;
    dialogueHeadAtlas?: DialogueHeadAtlasKind;
    dialogueHeadRowId?: StaffDialogueHeadId | MaladyId;
    expression?: DialogueExpression;
    bodyId: ModularRowId;
    facing: Direction;
    stride: boolean;
    recolour?: ClothingRecolourSpec;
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

  if (!isSeatedPose) {
    drawGroundShadowAndSelection(ctx, screenX, screenY, zoom, false);
  }

  if (options.showEffects && options.effects) {
    const groundPt =
      isSeatedPose && options.seatScreenPos
        ? { x: options.seatScreenPos.x, y: options.seatScreenPos.y + 8 * zoom }
        : { x: screenX, y: screenY };
    options.effects.forEach((eff) => {
      if (eff.anchor !== 'ground') return;
      drawAtlasEffectSprite(ctx, eff.malady, 'ground', groundPt, zoom, flipX, 0.5, t);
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
    dialogueHeadAtlas: options.dialogueHeadAtlas,
    dialogueHeadRowId: options.dialogueHeadRowId,
    expression: options.expression,
    bodyId: options.bodyId,
    rear,
    stride: !isSeatedPose && options.stride,
    flipX,
    recolour: options.recolour ?? { id: 'base', mode: 'none', hueDelta: 0, satScale: 1, lightDelta: 0 },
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
  flipX = false,
  expression?: DialogueExpression,
  engagedInDialogue = false
): boolean {
  drawGroundShadowAndSelection(ctx, screenX, screenY, zoom, false);
  const res = drawRecoveredFrameCore(
    ctx,
    screenX,
    screenY,
    zoom,
    maladyId,
    frameIdx,
    flipX,
    expression,
    engagedInDialogue
  );
  return res.drawn;
}

/**
 * Draws a crisp head expression portrait for InspectorPanel and ClinicDialogueOverlay
 * using the exact same expression head atlas (with graceful fallback to legacy modular head).
 */
export function drawDialogueHeadPortrait(
  ctx: CanvasRenderingContext2D,
  size: number,
  atlasKind: DialogueHeadAtlasKind,
  rowId: StaffDialogueHeadId | MaladyId,
  expression: DialogueExpression,
  fallbackModularRowId?: ModularRowId
): boolean {
  ctx.clearRect(0, 0, size, size);
  const part = spriteAtlasCache.getDialogueHeadPart(atlasKind, rowId, expression);
  if (part) {
    const vb = part.frame.visibleBounds;
    const pad = 6;
    const avail = size - pad * 2;
    const scale = Math.min(avail / Math.max(1, vb.w), avail / Math.max(1, vb.h));
    const dw = vb.w * scale;
    const dh = vb.h * scale;
    const dx = (size - dw) * 0.5;
    const dy = (size - dh) * 0.5;
    ctx.save();
    ctx.imageSmoothingEnabled = !part.row.pixelArt;
    ctx.drawImage(
      part.canvas,
      vb.x + part.pad,
      vb.y + part.pad,
      vb.w,
      vb.h,
      dx,
      dy,
      dw,
      dh
    );
    ctx.restore();
    return true;
  }

  if (fallbackModularRowId) {
    const legacy = spriteAtlasCache.getHeadPart(fallbackModularRowId, expression === 'rear');
    if (legacy) {
      const row = MODULAR_ROWS[fallbackModularRowId];
      const pad = 6;
      const avail = size - pad * 2;
      const scale = Math.min(avail / Math.max(1, legacy.w), avail / Math.max(1, legacy.h));
      const dw = legacy.w * scale;
      const dh = legacy.h * scale;
      ctx.save();
      ctx.imageSmoothingEnabled = !row.pixelArt;
      ctx.drawImage(legacy.canvas, (size - dw) * 0.5, (size - dh) * 0.5, dw, dh);
      ctx.restore();
      return true;
    }
  }
  return false;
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
