import {
  MONSTER_DERIVED_SHEETS,
  MONSTER_SPRITE_MANIFEST,
  type MonsterFrameIndex,
} from './monsterSpriteManifest';
import type { KaijuId, TacticalAnimEvent, TacticalOperationState } from './types';

export type MonsterSheetKey = keyof typeof MONSTER_DERIVED_SHEETS;

const loadedImages: Partial<Record<MonsterSheetKey, HTMLImageElement>> = {};
let preloadStarted = false;
const listeners = new Set<() => void>();

export function onMonsterSpritesLoaded(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function preloadMonsterSpriteSheets(): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;
  if (preloadStarted) return;
  preloadStarted = true;

  for (const [key, src] of Object.entries(MONSTER_DERIVED_SHEETS) as Array<
    [MonsterSheetKey, string]
  >) {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      loadedImages[key] = img;
      for (const cb of listeners) cb();
    };
    img.src = src;
  }
}

export function getMonsterSpriteSheetImage(monsterId: KaijuId): HTMLImageElement | null {
  const entry = MONSTER_SPRITE_MANIFEST[monsterId];
  if (!entry) return null;
  if (!preloadStarted) preloadMonsterSpriteSheets();
  const img = loadedImages[entry.sheetKey];
  if (!img || !img.complete || img.naturalWidth === 0) return null;
  return img;
}

export function areAllMonsterSpritesReady(): boolean {
  return (Object.keys(MONSTER_DERIVED_SHEETS) as MonsterSheetKey[]).every((k) => {
    const img = loadedImages[k];
    return Boolean(img && img.complete && img.naturalWidth > 0);
  });
}

// ---------------------------------------------------------------------------
// Deterministic Monster Animation State Machine
// Strictly bound to tactical rules events — NEVER alters simulation outcomes!
// ---------------------------------------------------------------------------

export interface MonsterAnimPlayback {
  lastHandledSeq: number;
  activeEventKind: TacticalAnimEvent['kind'] | null;
  eventStartTime: number;
}

export function createMonsterAnimPlayback(): MonsterAnimPlayback {
  return {
    lastHandledSeq: 0,
    activeEventKind: null,
    eventStartTime: 0,
  };
}

export function syncMonsterAnimPlayback(
  playback: MonsterAnimPlayback,
  op: TacticalOperationState,
  nowSec: number
): void {
  const ev = op.lastAnimEvent;
  if (ev && ev.seq > playback.lastHandledSeq) {
    playback.lastHandledSeq = ev.seq;
    playback.activeEventKind = ev.kind;
    playback.eventStartTime = nowSec;
  }
}

export interface ResolvedMonsterFrame {
  frameIndex: MonsterFrameIndex;
  phase: 'idle' | 'windup' | 'release' | 'hit' | 'stagger' | 'defeat_collapse' | 'defeat_inert';
  recoilOffsetPx: number;
  releaseFlash: number;
}

/**
 * Resolve exact 0..7 monster animation frame from tactical state & event playback.
 * Rules compliance:
 * - Defeat frames (6 -> 7) play ONLY when `op.kaijuDefeated === true` (never on CD containment!).
 * - Attack release frame (3) plays ONLY on an uncancelled `attack_release` event.
 * - Hit/stagger frames (4 -> 5) play on `monster_hit` event.
 * - Wind-up frame (2) plays when an attack threat is highlighted / hovered or queued on active board.
 * - Idle frames (0 <-> 1) loop cleanly at rest.
 */
export function resolveMonsterAnimFrame(
  op: TacticalOperationState,
  playback: MonsterAnimPlayback,
  nowSec: number,
  opts?: {
    threatHighlighted?: boolean;
    reducedMotion?: boolean;
    skipAnim?: boolean;
    forcedFrameIndex?: MonsterFrameIndex;
  }
): ResolvedMonsterFrame {
  if (opts?.forcedFrameIndex !== undefined) {
    const f = opts.forcedFrameIndex;
    const phaseMap: Record<MonsterFrameIndex, ResolvedMonsterFrame['phase']> = {
      0: 'idle',
      1: 'idle',
      2: 'windup',
      3: 'release',
      4: 'hit',
      5: 'stagger',
      6: 'defeat_collapse',
      7: 'defeat_inert',
    };
    return { frameIndex: f, phase: phaseMap[f], recoilOffsetPx: 0, releaseFlash: f === 3 ? 0.8 : 0 };
  }

  // 1. Defeated monster (NCD stabilisation collapse only — NEVER CD evacuation containment!)
  if (op.kaijuDefeated) {
    const elapsed = Math.max(0, nowSec - playback.eventStartTime);
    if (opts?.skipAnim || opts?.reducedMotion || elapsed >= 0.45) {
      return { frameIndex: 7, phase: 'defeat_inert', recoilOffsetPx: 0, releaseFlash: 0 };
    }
    return { frameIndex: 6, phase: 'defeat_collapse', recoilOffsetPx: 0, releaseFlash: 0 };
  }

  // 2. Active transient event playback (hit/stagger or attack release)
  if (!opts?.skipAnim && playback.activeEventKind) {
    const elapsed = Math.max(0, nowSec - playback.eventStartTime);
    if (playback.activeEventKind === 'monster_hit') {
      if (elapsed < 0.24) {
        return {
          frameIndex: 4,
          phase: 'hit',
          recoilOffsetPx: opts?.reducedMotion ? 0 : -5,
          releaseFlash: 0,
        };
      }
      if (elapsed < 0.56) {
        return {
          frameIndex: 5,
          phase: 'stagger',
          recoilOffsetPx: opts?.reducedMotion ? 0 : -2,
          releaseFlash: 0,
        };
      }
    } else if (playback.activeEventKind === 'attack_release') {
      if (elapsed < 0.14 && !opts?.reducedMotion) {
        return { frameIndex: 2, phase: 'windup', recoilOffsetPx: 0, releaseFlash: 0.35 };
      }
      if (elapsed < 0.62) {
        return {
          frameIndex: 3,
          phase: 'release',
          recoilOffsetPx: 0,
          releaseFlash: Math.max(0, 1 - (elapsed - 0.14) / 0.48),
        };
      }
    }
  }

  // 3. Declared threat wind-up (when hovering a threatened tile / inspecting attack intent)
  if (opts?.threatHighlighted && op.status === 'active' && op.intents.length > 0) {
    return { frameIndex: 2, phase: 'windup', recoilOffsetPx: 0, releaseFlash: 0 };
  }

  // 4. Calm 2-frame idle loop (0 <-> 1)
  if (opts?.reducedMotion) {
    return { frameIndex: 0, phase: 'idle', recoilOffsetPx: 0, releaseFlash: 0 };
  }
  const idleIdx: MonsterFrameIndex = Math.floor(nowSec * 1.65) % 2 === 0 ? 0 : 1;
  return { frameIndex: idleIdx, phase: 'idle', recoilOffsetPx: 0, releaseFlash: 0 };
}
