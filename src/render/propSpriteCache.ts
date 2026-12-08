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

export function tryDrawClinicPropSprite(
  ctx: CanvasRenderingContext2D,
  fixture: Fixture,
  footScreenX: number,
  footScreenY: number,
  zoom: number,
  alpha: number,
  hasStock: boolean
): boolean {
  const binding = FIXTURE_SPRITE_BINDINGS[fixture.kind];
  if (!binding) return false;

  const rotSpec = binding.rotations[fixture.rotation];
  if (!rotSpec) return false;

  const img = getPropSpriteSheetImage(rotSpec.view);
  if (!img) return false;

  const entry = CLINIC_PROP_MANIFEST[binding.propId];
  const crop = entry?.[rotSpec.view];
  if (!crop || crop.w <= 0 || crop.h <= 0) return false;

  const scale = (binding.displayWidthPx * zoom) / crop.w;
  const dw = crop.w * scale;
  const dh = crop.h * scale;
  const dy = footScreenY + binding.offsetYPx * zoom - crop.anchorY * scale;

  ctx.save();
  ctx.globalAlpha = hasStock ? alpha : alpha * 0.72;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (rotSpec.flipX) {
    ctx.translate(footScreenX, 0);
    ctx.scale(-1, 1);
    const dx = -crop.anchorX * scale;
    ctx.drawImage(img, crop.x, crop.y, crop.w, crop.h, dx, dy, dw, dh);
  } else {
    const dx = footScreenX - crop.anchorX * scale;
    ctx.drawImage(img, crop.x, crop.y, crop.w, crop.h, dx, dy, dw, dh);
  }

  ctx.restore();
  return true;
}
