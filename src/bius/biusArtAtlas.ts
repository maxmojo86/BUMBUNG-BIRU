import type { StaffRole } from '../sim/types';

export type BiusSheetKey = 'terrain' | 'buildings' | 'staff' | 'civilians' | 'props';

export interface BiusAtlasFrame {
  rect: [number, number, number, number];
  pivot: [number, number];
  content: [number, number, number, number];
}

export interface BiusAtlasSheetSpec {
  file: string;
  size: [number, number];
  frames: Record<string, BiusAtlasFrame>;
}

export interface BiusAtlasBackdropSpec {
  file: string;
  size: [number, number];
  fit: 'cover' | 'contain';
  focalPoint: [number, number];
}

export interface BiusAtlasUsage {
  terrain: {
    stabilised: string;
  };
  structures: {
    types: string[];
    damageStates: string[];
  };
  actors: {
    roles: string[];
    staffPoses: string[];
    civilianPoses: string[];
    mirrorAboutPivot: Record<string, string>;
  };
  civiliansByLabel: Record<string, string>;
  tileProps: Record<string, string>;
  flatEffects: string[];
  decor: string[];
}

export interface BiusAtlasManifest {
  version: number;
  name: string;
  projection: {
    referenceTileWidth: number;
    referenceTileHeight: number;
    gridToScreen: {
      x: [number, number];
      y: [number, number];
    };
    anchor: string;
  };
  backdrop: BiusAtlasBackdropSpec;
  sheets: Record<BiusSheetKey, BiusAtlasSheetSpec>;
  usage: BiusAtlasUsage;
}

export interface BiusScreenBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

type LoadStatus = 'idle' | 'loading' | 'loaded' | 'error';

const BIUS_ASSET_BASE = '/assets/bius/';
const BIUS_ATLAS_URL = `${BIUS_ASSET_BASE}bius_atlas.json`;
const SHEET_KEYS: BiusSheetKey[] = ['terrain', 'buildings', 'staff', 'civilians', 'props'];
const FALLBACK_CIVILIAN_DESIGNS = ['hamid', 'harun', 'salma', 'amir', 'timah'] as const;

let manifestStatus: LoadStatus = 'idle';
let manifestData: BiusAtlasManifest | null = null;

let backdropStatus: LoadStatus = 'idle';
let backdropImage: HTMLImageElement | null = null;

const sheetStatus: Record<BiusSheetKey, LoadStatus> = {
  terrain: 'idle',
  buildings: 'idle',
  staff: 'idle',
  civilians: 'idle',
  props: 'idle',
};

const sheetImages: Partial<Record<BiusSheetKey, HTMLImageElement>> = {};
const listeners = new Set<() => void>();
const renderedSpriteKeys = new Set<string>();

function notifyListeners(): void {
  for (const cb of listeners) {
    try {
      cb();
    } catch {
      // Ignore listener errors so other canvases still update
    }
  }
}

function exposeRenderedSpriteTracker(): void {
  if (typeof window === 'undefined') return;
  const win = window as unknown as {
    __BIUS_RENDERED_SPRITES__?: Set<string>;
    __BIUS_ART_STATUS__?: () => {
      manifest: LoadStatus;
      backdrop: LoadStatus;
      sheets: Record<BiusSheetKey, LoadStatus>;
      renderedKeys: string[];
    };
  };
  win.__BIUS_RENDERED_SPRITES__ = renderedSpriteKeys;
  win.__BIUS_ART_STATUS__ = () => ({
    manifest: manifestStatus,
    backdrop: backdropStatus,
    sheets: { ...sheetStatus },
    renderedKeys: Array.from(renderedSpriteKeys).sort(),
  });
}

export function recordRenderedBiusSpriteKey(category: string, key: string): void {
  const fullKey = `${category}:${key}`;
  if (!renderedSpriteKeys.has(fullKey)) {
    renderedSpriteKeys.add(fullKey);
    exposeRenderedSpriteTracker();
  }
}

export function getRenderedBiusSpriteKeys(): string[] {
  return Array.from(renderedSpriteKeys).sort();
}

export function resetRenderedBiusSpriteKeys(): void {
  renderedSpriteKeys.clear();
}

function loadImageDecoded(
  src: string,
  onReady: (img: HTMLImageElement) => void,
  onError: () => void
): void {
  if (typeof Image === 'undefined') {
    onError();
    return;
  }
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    const finish = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        onReady(img);
      } else {
        onError();
      }
    };
    if (typeof img.decode === 'function') {
      img.decode().then(finish, finish);
    } else {
      finish();
    }
  };
  img.onerror = () => {
    onError();
  };
  img.src = src;
}

function startAssetImageLoads(manifest: BiusAtlasManifest): void {
  if (backdropStatus === 'idle' && manifest.backdrop?.file) {
    backdropStatus = 'loading';
    loadImageDecoded(
      `${BIUS_ASSET_BASE}${manifest.backdrop.file}`,
      (img) => {
        backdropImage = img;
        backdropStatus = 'loaded';
        notifyListeners();
      },
      () => {
        backdropImage = null;
        backdropStatus = 'error';
        notifyListeners();
      }
    );
  }

  for (const key of SHEET_KEYS) {
    const spec = manifest.sheets?.[key];
    if (!spec?.file || sheetStatus[key] !== 'idle') continue;
    sheetStatus[key] = 'loading';
    loadImageDecoded(
      `${BIUS_ASSET_BASE}${spec.file}`,
      (img) => {
        sheetImages[key] = img;
        sheetStatus[key] = 'loaded';
        notifyListeners();
      },
      () => {
        delete sheetImages[key];
        sheetStatus[key] = 'error';
        notifyListeners();
      }
    );
  }
}

export function preloadBiusTacticalArt(): void {
  exposeRenderedSpriteTracker();
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
  if (manifestStatus === 'loaded' && manifestData) {
    startAssetImageLoads(manifestData);
    return;
  }
  if (manifestStatus === 'loading') return;

  manifestStatus = 'loading';
  fetch(BIUS_ATLAS_URL)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<BiusAtlasManifest>;
    })
    .then((json) => {
      manifestData = json;
      manifestStatus = 'loaded';
      startAssetImageLoads(json);
      notifyListeners();
    })
    .catch(() => {
      manifestData = null;
      manifestStatus = 'error';
      notifyListeners();
    });
}

export function onBiusArtLoaded(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getBiusArtManifest(): BiusAtlasManifest | null {
  return manifestData;
}

export function getBiusBackdropImage(): HTMLImageElement | null {
  return backdropStatus === 'loaded' ? backdropImage : null;
}

export function getBiusSheetImage(sheet: BiusSheetKey): HTMLImageElement | null {
  if (sheetStatus[sheet] !== 'loaded') return null;
  return sheetImages[sheet] ?? null;
}

export function getBiusFrame(sheet: BiusSheetKey, frameKey: string): BiusAtlasFrame | null {
  if (!manifestData) return null;
  const spec = manifestData.sheets?.[sheet];
  if (!spec?.frames) return null;
  return spec.frames[frameKey] ?? null;
}

export function getBiusReferenceTileSize(): { w: number; h: number } {
  const proj = manifestData?.projection;
  return {
    w: proj?.referenceTileWidth ?? 128,
    h: proj?.referenceTileHeight ?? 64,
  };
}

export function resolveCivilianDesignKey(label: string, fallbackIndex: number): string {
  const mapped = manifestData?.usage?.civiliansByLabel?.[label];
  if (mapped) return mapped;
  // Deterministic fallback for any resident name not explicitly listed in atlas usage
  let hash = 0;
  for (let i = 0; i < label.length; i++) {
    hash = (hash * 31 + label.charCodeAt(i)) | 0;
  }
  const idx = Math.abs(label ? hash : fallbackIndex) % FALLBACK_CIVILIAN_DESIGNS.length;
  return FALLBACK_CIVILIAN_DESIGNS[idx];
}

export function resolveStaffRoleKey(role: StaffRole): string {
  const roles = manifestData?.usage?.actors?.roles;
  if (roles && roles.includes(role)) return role;
  return role;
}

export function resolveTilePropKey(flagName: string): string | null {
  const mapped = manifestData?.usage?.tileProps?.[flagName];
  if (mapped) return mapped;
  return null;
}

/**
 * Pure shared geometry helper that computes the exact screen-space bounding box of a frame's
 * visible content (`frame.content`) when its `frame.pivot` is anchored at `(anchorX, anchorY)`,
 * scaled by `(scaleX, scaleY)` and optionally reflected horizontally around the pivot.
 */
export function computeBiusFrameContentBounds(
  frame: BiusAtlasFrame,
  anchorX: number,
  anchorY: number,
  scaleX: number,
  scaleY: number,
  mirrorX = false
): BiusScreenBounds {
  const [pivotX, pivotY] = frame.pivot;
  const [cx, cy, cw, ch] = frame.content;

  let left: number;
  let right: number;
  if (mirrorX) {
    left = anchorX + (pivotX - (cx + cw)) * scaleX;
    right = anchorX + (pivotX - cx) * scaleX;
  } else {
    left = anchorX + (cx - pivotX) * scaleX;
    right = left + cw * scaleX;
  }
  const top = anchorY + (cy - pivotY) * scaleY;
  const bottom = top + ch * scaleY;
  return { left, top, right, bottom };
}

/**
 * Draws a single frame from a loaded BIUS atlas sheet using nearest-neighbour sampling,
 * placing `frame.pivot` at `(anchorX, anchorY)` with `(scaleX, scaleY)` scaling and optional
 * horizontal reflection around the pivot. Returns the visible content bounds or `null` if
 * the sheet/frame is not yet ready (allowing the caller to fall back cleanly).
 */
export function drawBiusFrame(
  ctx: CanvasRenderingContext2D,
  sheet: BiusSheetKey,
  frameKey: string,
  anchorX: number,
  anchorY: number,
  scaleX: number,
  scaleY: number,
  mirrorX = false
): BiusScreenBounds | null {
  const img = getBiusSheetImage(sheet);
  const frame = getBiusFrame(sheet, frameKey);
  if (!img || !frame) return null;

  const [rx, ry, rw, rh] = frame.rect;
  const [px, py] = frame.pivot;
  const drawW = rw * scaleX;
  const drawH = rh * scaleY;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(anchorX, anchorY);
  if (mirrorX) {
    ctx.scale(-1, 1);
  }
  ctx.drawImage(img, rx, ry, rw, rh, -px * scaleX, -py * scaleY, drawW, drawH);
  ctx.restore();

  recordRenderedBiusSpriteKey(sheet, frameKey);
  return computeBiusFrameContentBounds(frame, anchorX, anchorY, scaleX, scaleY, mirrorX);
}

/**
 * Draws `bius_backdrop.png` with cover fitting inside the canvas using the atlas focal point.
 * Returns `true` if drawn, or `false` if the backdrop is not yet loaded so the procedural
 * dusk gradient can render in the meantime.
 */
export function drawBiusBackdrop(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number
): boolean {
  const img = getBiusBackdropImage();
  const spec = manifestData?.backdrop;
  if (!img || !spec || canvasW <= 0 || canvasH <= 0) return false;

  const imgW = img.naturalWidth || spec.size[0];
  const imgH = img.naturalHeight || spec.size[1];
  if (imgW <= 0 || imgH <= 0) return false;

  const [fx, fy] = spec.focalPoint ?? [0.5, 0.5];
  const coverScale = Math.max(canvasW / imgW, canvasH / imgH);
  const drawW = imgW * coverScale;
  const drawH = imgH * coverScale;
  const drawX = (canvasW - drawW) * fx;
  const drawY = (canvasH - drawH) * fy;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, drawX, drawY, drawW, drawH);
  // Subtle edge vignette so the elevated Bandar Kangar board & HUD contrast cleanly
  const vignette = ctx.createRadialGradient(
    canvasW * 0.5,
    canvasH * 0.48,
    Math.min(canvasW, canvasH) * 0.25,
    canvasW * 0.5,
    canvasH * 0.5,
    Math.max(canvasW, canvasH) * 0.72
  );
  vignette.addColorStop(0, 'rgba(10, 18, 28, 0)');
  vignette.addColorStop(1, 'rgba(8, 14, 22, 0.26)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, canvasW, canvasH);
  ctx.restore();

  recordRenderedBiusSpriteKey('backdrop', spec.file);
  return true;
}
