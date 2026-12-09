import { FIXTURE_DEFS } from '../sim/data';
import { rotateOffset } from '../sim/pathfinding';
import type { Fixture, FixtureKind, Rotation } from '../sim/types';
import {
  BENCH_SPRITE_MOUNT,
  CLINIC_PROP_MANIFEST,
  CLINIC_PROP_SHEETS,
  CONSTRUCTION_ART_QUADS,
  FIXTURE_SPRITE_BINDINGS,
  type AffineSourceTri,
  type PropCropRect,
} from './propSpriteManifest';

export type PropSheetView = 'front' | 'rear';

const sheetImages: Partial<Record<PropSheetView, HTMLImageElement>> = {};
const sheetReady: Record<PropSheetView, boolean> = { front: false, rear: false };
const listeners = new Set<() => void>();
let preloadStarted = false;

function notifyLoaded(): void {
  for (const cb of listeners) {
    try {
      cb();
    } catch {
      // ignore listener errors
    }
  }
}

export function preloadPropSpriteSheets(): void {
  if (preloadStarted || typeof Image === 'undefined') return;
  preloadStarted = true;
  (['front', 'rear'] as const).forEach((view) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      sheetImages[view] = img;
      sheetReady[view] = true;
      notifyLoaded();
    };
    img.onerror = () => {
      sheetReady[view] = false;
    };
    img.src = CLINIC_PROP_SHEETS[view];
  });
}

export function onPropSpritesLoaded(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function getPropSpriteSheetImage(view: PropSheetView): HTMLImageElement | null {
  if (!preloadStarted) preloadPropSpriteSheets();
  return sheetReady[view] ? sheetImages[view] ?? null : null;
}

export const PROP_TILE_FOOTPRINT_LIMIT = 0.92;
export const BENCH_DISPLAY_WIDTH_PX = 52;

export interface FixtureSpriteFacing {
  view: PropSheetView;
  flipX: boolean;
  useOffset: { dx: number; dy: number };
}

/**
 * Universal furniture facing rule driven strictly by the fixture's rotated useOffset (GUNA tile):
 *   (+1, 0) -> front, flipX: false
 *   (0, +1) -> front, flipX: true
 *   (-1, 0) -> rear,  flipX: false
 *   (0, -1) -> rear,  flipX: true
 */
export function resolveFixtureSpriteFacing(
  kind: FixtureKind,
  rotation: Rotation
): FixtureSpriteFacing {
  const base = FIXTURE_DEFS[kind].useOffset;
  const raw = rotateOffset(base.dx, base.dy, rotation);
  const off = { dx: raw.dx || 0, dy: raw.dy || 0 };
  if (off.dx > 0) return { view: 'front', flipX: false, useOffset: off };
  if (off.dy > 0) return { view: 'front', flipX: true, useOffset: off };
  if (off.dx < 0) return { view: 'rear', flipX: false, useOffset: off };
  return { view: 'rear', flipX: true, useOffset: off };
}

export interface ClinicPropPlacement {
  view: PropSheetView;
  flipX: boolean;
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
  anchorX: number;
  anchorY: number;
  baseScale: number;
  scale: number;
  drawW: number;
  drawH: number;
  /** Top-left X in screen space (after mirroring if flipX is true) */
  screenLeft: number;
  /** Top-left Y in screen space */
  screenTop: number;
  anchorScreenX: number;
  anchorScreenY: number;
}

/**
 * Computes deterministic screen-space placement for a clinic prop sprite anchored
 * to its tile centre (x + 0.5, y + 0.5). Shared by installed furniture, deferred
 * placements, and build previews.
 */
export function computeClinicPropPlacement(
  fixture: Pick<Fixture, 'kind' | 'rotation'>,
  tileCenterX: number,
  tileCenterY: number,
  zoom: number
): ClinicPropPlacement | null {
  const binding = FIXTURE_SPRITE_BINDINGS[fixture.kind];
  if (!binding) return null;

  const facing = resolveFixtureSpriteFacing(fixture.kind, fixture.rotation);
  const entry = CLINIC_PROP_MANIFEST[binding.propId];
  const crop = entry?.[facing.view];
  if (!crop || crop.w <= 0 || crop.h <= 0) return null;

  const widthScale = binding.displayWidthPx / crop.w;
  const maxExtent = crop.maxExtent;
  const baseScale =
    maxExtent && maxExtent > 0
      ? Math.min(widthScale, PROP_TILE_FOOTPRINT_LIMIT / maxExtent)
      : widthScale;
  const scale = baseScale * zoom;
  const drawW = crop.w * scale;
  const drawH = crop.h * scale;
  const anchorScreenX = tileCenterX;
  const anchorScreenY = tileCenterY + binding.offsetYPx * zoom;

  const screenLeft = facing.flipX
    ? anchorScreenX - (crop.w - crop.anchorX) * scale
    : anchorScreenX - crop.anchorX * scale;
  const screenTop = anchorScreenY - crop.anchorY * scale;

  return {
    view: facing.view,
    flipX: facing.flipX,
    cropX: crop.x,
    cropY: crop.y,
    cropW: crop.w,
    cropH: crop.h,
    anchorX: crop.anchorX,
    anchorY: crop.anchorY,
    baseScale,
    scale,
    drawW,
    drawH,
    screenLeft,
    screenTop,
    anchorScreenX,
    anchorScreenY,
  };
}

export function tryDrawClinicPropSprite(
  ctx: CanvasRenderingContext2D,
  fixture: Fixture,
  tileCenterX: number,
  tileCenterY: number,
  zoom: number,
  alpha: number,
  hasStock: boolean
): boolean {
  const placement = computeClinicPropPlacement(fixture, tileCenterX, tileCenterY, zoom);
  if (!placement) return false;

  const img = getPropSpriteSheetImage(placement.view);
  if (!img) return false;

  ctx.save();
  ctx.globalAlpha = hasStock ? alpha : alpha * 0.72;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.translate(placement.anchorScreenX, placement.anchorScreenY);
  if (placement.flipX) {
    ctx.scale(-1, 1);
  }
  ctx.drawImage(
    img,
    placement.cropX,
    placement.cropY,
    placement.cropW,
    placement.cropH,
    -placement.anchorX * placement.scale,
    -placement.anchorY * placement.scale,
    placement.drawW,
    placement.drawH
  );

  ctx.restore();
  return true;
}

export interface BenchSpritePlacement {
  view: PropSheetView;
  flipX: boolean;
  backrestInFront: boolean;
  baseCrop: PropCropRect;
  backCrop: PropCropRect;
  baseScale: number;
  backScaleX: number;
  backScaleY: number;
  /** Local coordinates inside the translated & mirrored tile-centre frame */
  baseLocalX: number;
  baseLocalY: number;
  backLocalX: number;
  backLocalY: number;
  /** Screen-space cushion surface elevation above tile centre at zoom=1 */
  cushionElevationAtZoom1: number;
}

/**
 * Computes exact split bench base + backrest sprite placement aligned by their
 * measured mounting points from Waiting Room Row 4.
 *   0°   -> front mirrored (backrest behind)
 *   90°  -> rear unmirrored (backrest in front)
 *   180° -> rear mirrored (backrest in front)
 *   270° -> front unmirrored (backrest behind)
 */
export function computeBenchSpritePlacement(
  rotation: Rotation,
  zoom: number,
  upgraded = false
): BenchSpritePlacement {
  const facing = resolveFixtureSpriteFacing('bench', rotation);
  const view = facing.view;
  const baseCrop = CLINIC_PROP_MANIFEST.bench_base[view];
  const backCrop = CLINIC_PROP_MANIFEST.bench_backrest[view];
  const mount = BENCH_SPRITE_MOUNT[view];

  const widthScale = BENCH_DISPLAY_WIDTH_PX / baseCrop.w;
  const rawBaseScale =
    baseCrop.maxExtent && baseCrop.maxExtent > 0
      ? Math.min(widthScale, PROP_TILE_FOOTPRINT_LIMIT / baseCrop.maxExtent)
      : widthScale;
  const baseScale = rawBaseScale * zoom;
  const backScaleX = baseScale * mount.backrestScaleRatio;
  const backScaleY = backScaleX * (upgraded ? 1.12 : 1.0);

  const baseLocalX = -baseCrop.anchorX * baseScale;
  const baseLocalY = -baseCrop.anchorY * baseScale;

  // Align backrest bottom mounting posts straight onto base mounting sockets
  const socketLocalX = (mount.baseMountX - baseCrop.anchorX) * baseScale;
  const socketLocalY = (mount.baseMountY - baseCrop.anchorY) * baseScale;
  const backLocalX = socketLocalX - mount.backrestMountX * backScaleX;
  const backLocalY = socketLocalY - mount.backrestMountY * backScaleY;

  const cushionElevationAtZoom1 = (baseCrop.anchorY - mount.cushionTopY) * rawBaseScale;

  return {
    view,
    flipX: facing.flipX,
    backrestInFront: view === 'rear',
    baseCrop,
    backCrop,
    baseScale,
    backScaleX,
    backScaleY,
    baseLocalX,
    baseLocalY,
    backLocalX,
    backLocalY,
    cushionElevationAtZoom1,
  };
}

export function tryDrawBenchPartSprite(
  ctx: CanvasRenderingContext2D,
  tileCenterX: number,
  tileCenterY: number,
  rotation: Rotation,
  zoom: number,
  layer: 'base_and_back' | 'foreground_backrest',
  upgraded = false
): boolean {
  const p = computeBenchSpritePlacement(rotation, zoom, upgraded);
  const img = getPropSpriteSheetImage(p.view);
  if (!img) return false;

  const drawBackrest = () => {
    ctx.drawImage(
      img,
      p.backCrop.x,
      p.backCrop.y,
      p.backCrop.w,
      p.backCrop.h,
      p.backLocalX,
      p.backLocalY,
      p.backCrop.w * p.backScaleX,
      p.backCrop.h * p.backScaleY
    );
  };

  const drawBase = () => {
    ctx.drawImage(
      img,
      p.baseCrop.x,
      p.baseCrop.y,
      p.baseCrop.w,
      p.baseCrop.h,
      p.baseLocalX,
      p.baseLocalY,
      p.baseCrop.w * p.baseScale,
      p.baseCrop.h * p.baseScale
    );
  };

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(tileCenterX, tileCenterY);
  if (p.flipX) {
    ctx.scale(-1, 1);
  }

  if (layer === 'base_and_back') {
    if (!p.backrestInFront) {
      // Front-facing bench (0° / 270°): backrest sits behind the seat base & seated patient
      drawBackrest();
      drawBase();
    } else {
      // Rear-facing bench (90° / 180°): base sits behind patient, backrest renders in foreground pass
      drawBase();
    }
  } else if (p.backrestInFront) {
    drawBackrest();
  }

  ctx.restore();
  return true;
}

// ---------------------------------------------------------------------------
// Utility Sheet R3/R4 Construction Art (Floor Tiles, Walls, Door Jambs, Sills)
// ---------------------------------------------------------------------------

function drawAffineTexturedQuad(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  crop: PropCropRect,
  srcTri: AffineSourceTri,
  p1Bot: { x: number; y: number },
  p2Bot: { x: number; y: number },
  p1Top: { x: number; y: number },
  p2Top: { x: number; y: number }
): void {
  const s1x = crop.x + srcTri.p1Bot[0];
  const s1y = crop.y + srcTri.p1Bot[1];
  const s2x = crop.x + srcTri.p2Bot[0];
  const s2y = crop.y + srcTri.p2Bot[1];
  const s3x = crop.x + srcTri.p1Top[0];
  const s3y = crop.y + srcTri.p1Top[1];

  const du1 = s2x - s1x;
  const dv1 = s2y - s1y;
  const du2 = s3x - s1x;
  const dv2 = s3y - s1y;
  const det = du1 * dv2 - du2 * dv1;
  if (Math.abs(det) < 1e-4) return;

  const dx1 = p2Bot.x - p1Bot.x;
  const dy1 = p2Bot.y - p1Bot.y;
  const dx2 = p1Top.x - p1Bot.x;
  const dy2 = p1Top.y - p1Bot.y;

  const a = (dx1 * dv2 - dx2 * dv1) / det;
  const b = (dy1 * dv2 - dy2 * dv1) / det;
  const c = (dx2 * du1 - dx1 * du2) / det;
  const d = (dy2 * du1 - dy1 * du2) / det;
  const e = p1Bot.x - a * s1x - c * s1y;
  const f = p1Bot.y - b * s1x - d * s1y;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(p1Bot.x, p1Bot.y);
  ctx.lineTo(p2Bot.x, p2Bot.y);
  ctx.lineTo(p2Top.x, p2Top.y);
  ctx.lineTo(p1Top.x, p1Top.y);
  ctx.closePath();
  ctx.clip();

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.transform(a, b, c, d, e, f);
  ctx.drawImage(
    img,
    crop.x,
    crop.y,
    crop.w,
    crop.h,
    crop.x,
    crop.y,
    crop.w,
    crop.h
  );
  ctx.restore();
}

export function tryDrawFloorTileSprite(
  ctx: CanvasRenderingContext2D,
  top: { x: number; y: number },
  right: { x: number; y: number },
  bottom: { x: number; y: number },
  left: { x: number; y: number },
  variant: PropSheetView
): boolean {
  const img = getPropSpriteSheetImage(variant);
  if (!img) return false;
  const crop = CLINIC_PROP_MANIFEST.floor_tile[variant];
  if (!crop) return false;

  const inset = CONSTRUCTION_ART_QUADS.floorTileInsetPx;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(top.x, top.y);
  ctx.lineTo(right.x, right.y);
  ctx.lineTo(bottom.x, bottom.y);
  ctx.lineTo(left.x, left.y);
  ctx.closePath();
  ctx.clip();

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    img,
    crop.x + inset,
    crop.y + inset,
    crop.w - inset * 2,
    crop.h - inset * 2,
    left.x - 0.5,
    top.y - 0.5,
    right.x - left.x + 1,
    bottom.y - top.y + 1
  );
  ctx.restore();
  return true;
}

export function tryDrawWallArtSegment(
  ctx: CanvasRenderingContext2D,
  orientation: 'H' | 'V',
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  heightPx: number,
  isExteriorRoofEdge: boolean,
  isDoorJamb: boolean,
  jambEdge: 'start' | 'end' | null
): boolean {
  // V (+Y edge) is stored in 'front' sheet; H (+X edge) is stored in 'rear' sheet
  const view: PropSheetView = orientation === 'V' ? 'front' : 'rear';
  const img = getPropSpriteSheetImage(view);
  if (!img) return false;

  const p1Top = { x: p1.x, y: p1.y - heightPx };
  const p2Top = { x: p2.x, y: p2.y - heightPx };

  if (isDoorJamb && jambEdge) {
    const crop = CLINIC_PROP_MANIFEST.clinic_door[view];
    const doorQuads = orientation === 'V' ? CONSTRUCTION_ART_QUADS.doorPlusY : CONSTRUCTION_ART_QUADS.doorPlusX;
    const tri = jambEdge === 'end' ? doorQuads.jamb0 : doorQuads.jamb1;
    drawAffineTexturedQuad(ctx, img, crop, tri, p1, p2, p1Top, p2Top);
    return true;
  }

  const crop = CLINIC_PROP_MANIFEST.half_wall[view];
  const wallQuads = orientation === 'V' ? CONSTRUCTION_ART_QUADS.wallPlusY : CONSTRUCTION_ART_QUADS.wallPlusX;
  const tri = isExteriorRoofEdge ? wallQuads.exterior : wallQuads.interior;
  drawAffineTexturedQuad(ctx, img, crop, tri, p1, p2, p1Top, p2Top);
  return true;
}

export function tryDrawDoorThresholdArt(
  ctx: CanvasRenderingContext2D,
  orientation: 'H' | 'V',
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  zoom: number
): boolean {
  const view: PropSheetView = orientation === 'V' ? 'front' : 'rear';
  const img = getPropSpriteSheetImage(view);
  if (!img) return false;

  const crop = CLINIC_PROP_MANIFEST.clinic_door[view];
  const doorQuads = orientation === 'V' ? CONSTRUCTION_ART_QUADS.doorPlusY : CONSTRUCTION_ART_QUADS.doorPlusX;
  const sillH = Math.max(2.6, 4.6 * zoom);
  const p1Bot = { x: p1.x, y: p1.y + sillH * 0.45 };
  const p2Bot = { x: p2.x, y: p2.y + sillH * 0.45 };
  const p1Top = { x: p1.x, y: p1.y - sillH * 0.55 };
  const p2Top = { x: p2.x, y: p2.y - sillH * 0.55 };
  drawAffineTexturedQuad(ctx, img, crop, doorQuads.threshold, p1Bot, p2Bot, p1Top, p2Top);
  return true;
}
