import { ClothingRecolourSpec } from './cosmetics';
import {
  DIALOGUE_HEAD_MANIFEST,
  DialogueExpression,
  DialogueHeadAtlasKind,
  DialogueHeadFrameSpec,
  DialogueHeadRowSpec,
  RecoveredHeadlessFrameSpec,
  StaffDialogueHeadId,
} from './dialogueHeadManifest';
import {
  BodyFrameRect,
  CollarFrameRect,
  EffectFrameRect,
  HeadFrameRect,
  MaladyId,
  MODULAR_ROWS,
  ModularRowId,
  PATIENT_BENCH_ROWS,
  PropFrameRect,
  RECOVERED_ROWS,
  SeatedBodyFrameRect,
  SHEET_NEEDS_WHITE_MATTE_CLEAN,
  SPRITE_SHEET_URLS,
  SpriteSheetId,
} from './spriteManifest';

// Loads the four new atlases intact and caches cleaned offscreen canvases per frame/part.
// Exterior BFS matting cleans semi-opaque off-white backdrops on patients_a and patients_b
// while preserving pale interior clothing and soft watercolour edges on both light & dark backgrounds.

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0,
    g = 0,
    b = 0;
  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  return [
    Math.round(Math.max(0, Math.min(255, (r + m) * 255))),
    Math.round(Math.max(0, Math.min(255, (g + m) * 255))),
    Math.round(Math.max(0, Math.min(255, (b + m) * 255))),
  ];
}

function shouldRecolourPixel(
  r: number,
  g: number,
  b: number,
  a: number,
  spec: ClothingRecolourSpec
): boolean {
  if (spec.mode === 'none' || a < 65) return false;
  const [h, s, l] = rgbToHsl(r, g, b);
  // Preserve outlines, hair, and white lab coats/uniforms
  if (l < 0.16 || l > 0.87 || s < 0.14) return false;
  // Preserve skin tones strictly
  const isSkinTone = h >= 10 && h <= 42 && s >= 0.18 && s <= 0.72 && l >= 0.42 && l <= 0.85;
  if (isSkinTone) return false;

  if (spec.mode === 'scrubs_shift' || spec.mode === 'blue_teal_shift') {
    return h >= 145 && h <= 255;
  }
  if (spec.mode === 'warm_garment_shift') {
    return h >= 275 || h <= 14 || (h >= 185 && h <= 255);
  }
  return false;
}

// Exterior-only BFS matte removal + white de-matting on soft borders.
// Guarantees zero white halos on dark backgrounds while keeping interior white/cream clothing 100% solid.
function cleanExteriorMatte(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  options: {
    hasWhiteBackdrop: boolean;
    pixelArt: boolean;
    softWatercolour?: boolean;
    pureDarkInk?: boolean;
  }
): void {
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const total = w * h;

  if (options.pureDarkInk) {
    // Pure black-ink brush effect (Bayang Tertinggal shadow streak): convert white-paper luminance directly to crisp dark ink alpha
    for (let i = 0; i < total; i++) {
      const o = i * 4;
      if (d[o + 3] <= 10) {
        d[o + 3] = 0;
        continue;
      }
      const lum = 0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2];
      const inkAlpha = Math.max(0, Math.min(255, Math.round(((236 - lum) / 145) * 255)));
      d[o] = 14;
      d[o + 1] = 16;
      d[o + 2] = 22;
      d[o + 3] = inkAlpha <= 10 ? 0 : inkAlpha;
    }
    ctx.putImageData(imgData, 0, 0);
    return;
  }

  if (!options.hasWhiteBackdrop) {
    // Already transparent RGBA (staff, recovered, patient_bench): strip faint residual alpha noise
    // (including 1-24 alpha dust) and enforce crisp edges on pixel-art frames for light & dark backgrounds
    const cutoff = options.pixelArt ? 96 : options.softWatercolour ? 18 : 24;
    for (let i = 0; i < total; i++) {
      const aIdx = i * 4 + 3;
      if (d[aIdx] <= cutoff) {
        d[aIdx] = 0;
      } else if (options.pixelArt) {
        d[aIdx] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return;
  }

  // BFS from frame edges across exterior near-white / low-alpha background pixels
  const visited = new Uint8Array(total);
  const cleared = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isExteriorBg = (idx: number): boolean => {
    const o = idx * 4;
    const r = d[o];
    const g = d[o + 1];
    const b = d[o + 2];
    const a = d[o + 3];
    if (a <= 28) return true;
    const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
    const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
    const sat = maxC - minC;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    // Semi-opaque off-white paper backdrop on patients_a (a~185-210) and patients_b (a~55-224)
    if (a < 234 && lum >= 218 && sat <= 18) return true;
    if (lum >= 242 && sat <= 12) return true;
    return false;
  };

  const enqueue = (x: number, y: number) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    visited[idx] = 1;
    if (isExteriorBg(idx)) {
      cleared[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    enqueue(0, y);
    enqueue(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) enqueue(x - 1, y);
    if (x + 1 < w) enqueue(x + 1, y);
    if (y > 0) enqueue(x, y - 1);
    if (y + 1 < h) enqueue(x, y + 1);
  }

  // Zero out all exterior background pixels AND enclosed semi-transparent paper pockets (e.g. between legs/hair strands).
  // Solid pale clothing inside closed outlines has higher opacity (a >= 232) and is preserved intact!
  for (let i = 0; i < total; i++) {
    const o = i * 4;
    if (cleared[i]) {
      d[o + 3] = 0;
    } else {
      const r = d[o];
      const g = d[o + 1];
      const b = d[o + 2];
      const a = d[o + 3];
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (a < 226 && lum >= 224 && sat <= 14) {
        d[o + 3] = 0;
        cleared[i] = 1;
      }
    }
  }

  // Softly de-matte boundary fringe pixels (1-2px ring next to cleared exterior) against white paper
  // so watercolour rainclouds, clay pops, ink streaks, and anime edges look spotless on dark & light backgrounds!
  const passes = options.pixelArt ? 1 : options.softWatercolour ? 3 : 2;
  let prevCleared = cleared;

  for (let pass = 0; pass < passes; pass++) {
    const nextCleared = new Uint8Array(prevCleared);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (prevCleared[idx]) continue;

        // Check if adjacent to cleared exterior
        const touchesExterior =
          (x > 0 && prevCleared[idx - 1]) ||
          (x + 1 < w && prevCleared[idx + 1]) ||
          (y > 0 && prevCleared[idx - w]) ||
          (y + 1 < h && prevCleared[idx + w]);
        if (!touchesExterior) continue;

        const o = idx * 4;
        const r = d[o];
        const g = d[o + 1];
        const b = d[o + 2];
        const a = d[o + 3];
        if (a === 0) continue;

        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const sat = maxC - minC;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        if (options.pixelArt) {
          // Crisp hard edge: remove pale halo pixels touching background, keep dark pixel outlines solid
          if (lum > 205 && sat < 24) {
            d[o + 3] = 0;
            nextCleared[idx] = 1;
          } else {
            d[o + 3] = 255;
          }
        } else {
          // Distance from off-white backdrop (248, 248, 246)
          const distWhite = Math.hypot(248 - r, 248 - g, 246 - b);
          if (distWhite < 22 && sat < 14) {
            d[o + 3] = 0;
            nextCleared[idx] = 1;
          } else if (distWhite < 110) {
            // Color decontamination: recover pure foreground color blended over white
            const t = Math.max(0.08, Math.min(1, (distWhite - 16) / 92));
            const newA = Math.round(Math.min(255, a * t));
            if (newA <= 8) {
              d[o + 3] = 0;
              nextCleared[idx] = 1;
            } else {
              const inv = Math.max(0.28, t);
              d[o] = Math.max(0, Math.min(255, Math.round((r - (1 - inv) * 248) / inv)));
              d[o + 1] = Math.max(0, Math.min(255, Math.round((g - (1 - inv) * 248) / inv)));
              d[o + 2] = Math.max(0, Math.min(255, Math.round((b - (1 - inv) * 246) / inv)));
              d[o + 3] = newA;
            }
          }
        }
      }
    }
    prevCleared = nextCleared;
  }

  ctx.putImageData(imgData, 0, 0);
}

export interface CachedPartCanvas {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  // Extra 1px transparent padding added on each side during matting
  pad: number;
}

export type ModularBodyPose = 'stand_front' | 'stand_rear' | 'stride_front' | 'stride_rear';
export type BenchBodyPose = 'seat_front' | 'seat_rear' | 'half_front' | 'half_rear';

export class SpriteAtlasCache {
  private images: Partial<Record<SpriteSheetId, HTMLImageElement>> = {};
  private loaded: Record<SpriteSheetId, boolean> = {
    staff: false,
    patients_a: false,
    patients_b: false,
    recovered: false,
    patient_bench: false,
    dialogue_staff_heads: false,
    dialogue_patient_heads: false,
    dialogue_recovered_heads: false,
    dialogue_recovered_bodies: false,
  };
  private cache = new Map<string, CachedPartCanvas>();
  private listeners = new Set<() => void>();

  public loadAll(onReady?: () => void): void {
    if (onReady) this.listeners.add(onReady);
    if (typeof window === 'undefined' || typeof Image === 'undefined') return;

    const allReady = (Object.keys(SPRITE_SHEET_URLS) as SpriteSheetId[]).every((id) => this.loaded[id]);
    if (allReady && onReady) {
      queueMicrotask(() => onReady());
      return;
    }

    (Object.keys(SPRITE_SHEET_URLS) as SpriteSheetId[]).forEach((sheetId) => {
      if (this.images[sheetId]) return;
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        this.images[sheetId] = img;
        this.loaded[sheetId] = true;
        this.listeners.forEach((cb) => cb());
      };
      img.onerror = () => {
        this.loaded[sheetId] = false;
      };
      img.src = SPRITE_SHEET_URLS[sheetId];
    });
  }

  public unsubscribe(onReady: () => void): void {
    this.listeners.delete(onReady);
  }

  public isSheetReady(sheetId: SpriteSheetId): boolean {
    return this.loaded[sheetId] && Boolean(this.images[sheetId]);
  }

  public getSourceImage(sheetId: SpriteSheetId): HTMLImageElement | null {
    return this.isSheetReady(sheetId) ? this.images[sheetId] ?? null : null;
  }

  private extractCleanRect(
    key: string,
    sheetId: SpriteSheetId,
    rect: { x: number; y: number; w: number; h: number },
    pixelArt: boolean,
    softWatercolour: boolean,
    recolour?: ClothingRecolourSpec,
    pureDarkInk = false
  ): CachedPartCanvas | null {
    const existing = this.cache.get(key);
    if (existing) return existing;

    const img = this.getSourceImage(sheetId);
    if (!img) return null;

    const pad = 1;
    const cw = rect.w + pad * 2;
    const ch = rect.h + pad * 2;
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.imageSmoothingEnabled = !pixelArt;
    ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h, pad, pad, rect.w, rect.h);

    cleanExteriorMatte(ctx, cw, ch, {
      hasWhiteBackdrop: SHEET_NEEDS_WHITE_MATTE_CLEAN[sheetId],
      pixelArt,
      softWatercolour,
      pureDarkInk,
    });

    if (recolour && recolour.mode !== 'none') {
      this.applyClothingRecolour(ctx, cw, ch, recolour);
    }

    const entry: CachedPartCanvas = { canvas, w: cw, h: ch, pad };
    this.cache.set(key, entry);
    return entry;
  }

  public getHeadPart(rowId: ModularRowId, rear: boolean): (CachedPartCanvas & { rect: HeadFrameRect }) | null {
    const row = MODULAR_ROWS[rowId];
    const rect = rear ? row.headRear : row.headFront;
    const key = `head:${rowId}:${rear ? 'rear' : 'front'}`;
    const part = this.extractCleanRect(
      key,
      row.sheet,
      rect,
      row.pixelArt,
      rowId === 'hujan_peribadi' || rowId === 'sendi_tanah_liat'
    );
    if (!part) return null;
    return { ...part, rect };
  }

  public getBodyPart(
    rowId: ModularRowId,
    pose: ModularBodyPose,
    recolour: ClothingRecolourSpec
  ): (CachedPartCanvas & { rect: BodyFrameRect }) | null {
    const row = MODULAR_ROWS[rowId];
    const rect: BodyFrameRect =
      pose === 'stand_front'
        ? row.bodyStandFront
        : pose === 'stand_rear'
        ? row.bodyStandRear
        : pose === 'stride_front'
        ? row.bodyStrideFront
        : row.bodyStrideRear;
    const key = `body:${rowId}:${pose}:${recolour.id}`;
    const part = this.extractCleanRect(
      key,
      row.sheet,
      rect,
      row.pixelArt,
      rowId === 'hujan_peribadi' || rowId === 'sendi_tanah_liat',
      recolour
    );
    if (!part) return null;
    return { ...part, rect };
  }

  public getAccessoryPart(rowId: ModularRowId): (CachedPartCanvas & { rect: PropFrameRect }) | null {
    const row = MODULAR_ROWS[rowId];
    const rect = row.accessory;
    const key = `acc:${rowId}`;
    const part = this.extractCleanRect(
      key,
      row.sheet,
      rect,
      row.pixelArt,
      rowId === 'hujan_peribadi' || rowId === 'sendi_tanah_liat'
    );
    if (!part) return null;
    return { ...part, rect };
  }

  public getEffectPart(rowId: ModularRowId): (CachedPartCanvas & { rect: EffectFrameRect }) | null {
    const row = MODULAR_ROWS[rowId];
    const rect = row.effect;
    const key = `eff:${rowId}`;
    const part = this.extractCleanRect(
      key,
      row.sheet,
      rect,
      row.pixelArt,
      rowId === 'hujan_peribadi' || rowId === 'sendi_tanah_liat',
      undefined,
      rowId === 'bayang_tertinggal'
    );
    if (!part) return null;
    return { ...part, rect };
  }

  public getRecoveredFrame(maladyId: MaladyId, frameIdx: number): CachedPartCanvas | null {
    const row = RECOVERED_ROWS[maladyId];
    const idx = Math.max(0, Math.min(row.frames.length - 1, frameIdx));
    const rect = row.frames[idx];
    const key = `rec:${maladyId}:${idx}`;
    return this.extractCleanRect(key, 'recovered', rect, row.pixelArt, false);
  }

  public getCollarPart(
    maladyId: MaladyId,
    rear: boolean,
    recolour: ClothingRecolourSpec
  ): (CachedPartCanvas & { rect: CollarFrameRect }) | null {
    const row = PATIENT_BENCH_ROWS[maladyId];
    const rect = rear ? row.collarRear : row.collarFront;
    const key = `collar:${maladyId}:${rear ? 'rear' : 'front'}:${recolour.id}`;
    const part = this.extractCleanRect(
      key,
      'patient_bench',
      rect,
      row.pixelArt,
      maladyId === 'hujan_peribadi' || maladyId === 'sendi_tanah_liat',
      recolour
    );
    if (!part) return null;
    return { ...part, rect };
  }

  public getBenchBodyPart(
    maladyId: MaladyId,
    pose: BenchBodyPose,
    recolour: ClothingRecolourSpec
  ): (CachedPartCanvas & { rect: SeatedBodyFrameRect }) | null {
    const row = PATIENT_BENCH_ROWS[maladyId];
    const rect: SeatedBodyFrameRect =
      pose === 'seat_front'
        ? row.seatFront
        : pose === 'seat_rear'
        ? row.seatRear
        : pose === 'half_front'
        ? row.halfFront
        : row.halfRear;
    const key = `benchBody:${maladyId}:${pose}:${recolour.id}`;
    const part = this.extractCleanRect(
      key,
      'patient_bench',
      rect,
      row.pixelArt,
      maladyId === 'hujan_peribadi' || maladyId === 'sendi_tanah_liat',
      recolour
    );
    if (!part) return null;
    return { ...part, rect };
  }

  public getDialogueHeadPart(
    atlasKind: DialogueHeadAtlasKind,
    rowId: StaffDialogueHeadId | MaladyId,
    expression: DialogueExpression
  ): (CachedPartCanvas & { frame: DialogueHeadFrameSpec; row: DialogueHeadRowSpec }) | null {
    const sheetId: SpriteSheetId =
      atlasKind === 'staff'
        ? 'dialogue_staff_heads'
        : atlasKind === 'patient'
          ? 'dialogue_patient_heads'
          : 'dialogue_recovered_heads';
    if (!this.isSheetReady(sheetId)) return null;

    const row: DialogueHeadRowSpec | undefined =
      atlasKind === 'staff'
        ? DIALOGUE_HEAD_MANIFEST.atlases.staff.rows[rowId as StaffDialogueHeadId]
        : atlasKind === 'patient'
          ? DIALOGUE_HEAD_MANIFEST.atlases.patient.rows[rowId as MaladyId]
          : DIALOGUE_HEAD_MANIFEST.atlases.recovered.rows[rowId as MaladyId];
    if (!row) return null;

    const frame = row.frames[expression];
    if (!frame) return null;

    const key = `dlgHead:${atlasKind}:${rowId}:${expression}`;
    // Expression heads are transparent RGBA and NEVER clothing-recoloured so face, hair, and hijab stay authentic.
    const part = this.extractCleanRect(
      key,
      sheetId,
      frame,
      row.pixelArt,
      rowId === 'hujan_peribadi' || rowId === 'sendi_tanah_liat'
    );
    if (!part) return null;
    return { ...part, frame, row };
  }

  public getRecoveredHeadlessBodyPart(
    maladyId: MaladyId,
    frameIdx: number
  ): (CachedPartCanvas & { frame: RecoveredHeadlessFrameSpec; targetHeightPx: number }) | null {
    if (!this.isSheetReady('dialogue_recovered_bodies')) return null;
    const row = DIALOGUE_HEAD_MANIFEST.recoveredBodies.rows[maladyId];
    if (!row) return null;
    const idx = Math.max(0, Math.min(row.frames.length - 1, frameIdx));
    const frame = row.frames[idx];
    const key = `recHeadlessBody:${maladyId}:${idx}`;
    const part = this.extractCleanRect(key, 'dialogue_recovered_bodies', frame, false, false);
    if (!part) return null;
    return { ...part, frame, targetHeightPx: row.targetHeightPx };
  }

  private applyClothingRecolour(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    spec: ClothingRecolourSpec
  ): void {
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    const total = w * h;
    for (let i = 0; i < total; i++) {
      const o = i * 4;
      const r = d[o];
      const g = d[o + 1];
      const b = d[o + 2];
      const a = d[o + 3];
      if (!shouldRecolourPixel(r, g, b, a, spec)) continue;
      const [hue, sat, light] = rgbToHsl(r, g, b);
      const [nr, ng, nb] = hslToRgb(
        hue + spec.hueDelta,
        Math.max(0, Math.min(1, sat * spec.satScale)),
        Math.max(0.12, Math.min(0.88, light + spec.lightDelta))
      );
      d[o] = nr;
      d[o + 1] = ng;
      d[o + 2] = nb;
    }
    ctx.putImageData(imgData, 0, 0);
  }
}

export const spriteAtlasCache = new SpriteAtlasCache();
