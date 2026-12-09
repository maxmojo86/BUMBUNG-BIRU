import type { Fixture } from '../sim/types';
import {
  CLINIC_PROP_MANIFEST,
  CLINIC_PROP_SHEETS,
  FIXTURE_SPRITE_BINDINGS,
} from './propSpriteManifest';

type PropSheetView = 'front' | 'rear';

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

  const rotSpec = binding.rotations[fixture.rotation];
  if (!rotSpec) return null;

  const entry = CLINIC_PROP_MANIFEST[binding.propId];
  const crop = entry?.[rotSpec.view];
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

  const screenLeft = rotSpec.flipX
    ? anchorScreenX - (crop.w - crop.anchorX) * scale
    : anchorScreenX - crop.anchorX * scale;
  const screenTop = anchorScreenY - crop.anchorY * scale;

  return {
    view: rotSpec.view,
    flipX: rotSpec.flipX,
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
