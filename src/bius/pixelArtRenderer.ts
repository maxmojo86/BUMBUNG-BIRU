import { Direction, StaffRole } from '../sim/types';
import {
  computeBiusFrameContentBounds,
  drawBiusBackdrop,
  drawBiusFrame,
  getBiusArtManifest,
  getBiusFrame,
  getBiusReferenceTileSize,
  getBiusSheetImage,
  resolveCivilianDesignKey,
  resolveStaffRoleKey,
  resolveTilePropKey,
} from './biusArtAtlas';
import {
  getMonsterSpriteSheetImage,
  MonsterAnimPlayback,
  resolveMonsterAnimFrame,
} from './monsterSpriteCache';
import { MONSTER_SPRITE_MANIFEST, type MonsterFrameIndex } from './monsterSpriteManifest';
import {
  getKaijuOccupiedTiles,
  getTacticalTile,
  isNcdOperation,
  tileKey,
} from './tacticsEngine';
import {
  TacticalCivilian,
  TacticalForecast,
  TacticalOperationState,
  TacticalTile,
  TacticalUnit,
} from './types';

export type TacticalBoardRotation = 0 | 1 | 2 | 3;

export interface TacticalCameraState {
  rotation: TacticalBoardRotation;
  zoom: number;
  panX: number;
  panY: number;
}

export const TACTICAL_CAMERA_MIN_ZOOM = 1;
export const TACTICAL_CAMERA_MAX_ZOOM = 2.6;

export const DEFAULT_TACTICAL_CAMERA: TacticalCameraState = {
  rotation: 0,
  zoom: 1,
  panX: 0,
  panY: 0,
};

export interface TacticalBoardMetrics {
  originX: number;
  originY: number;
  tileW: number;
  tileH: number;
  scale: number;
  rotation: TacticalBoardRotation;
  gridW: number;
  gridH: number;
  rotW: number;
  rotH: number;
  zoom: number;
  fitCenterX: number;
  fitCenterY: number;
  baseTileW: number;
  baseTileH: number;
}

export type IsoFacing = 'se' | 'sw' | 'nw' | 'ne';

export interface ActiveCivilianWalk {
  seq: number;
  civilianId: string;
  label: string;
  path: Array<{ x: number; y: number }>;
  evacuated: boolean;
  startTime: number;
}

export interface ActiveStaffAnim {
  unitId: string;
  kind: 'move' | 'action';
  path: Array<{ x: number; y: number }>;
  facing: IsoFacing;
  startTime: number;
}

export interface TacticalRenderOptions {
  selectedUnitId: string | null;
  actionMode: 'move' | 'action';
  hoveredTile: { x: number; y: number } | null;
  reachableMoveTiles: Array<{ x: number; y: number }>;
  validActionTargets: Array<{ x: number; y: number }>;
  forecast: TacticalForecast;
  animTime: number;
  camera?: TacticalCameraState;
  reducedMotion?: boolean;
  skipAnim?: boolean;
  monsterPlayback?: MonsterAnimPlayback;
  activeCivilianWalks?: ActiveCivilianWalk[];
  activeStaffAnims?: ActiveStaffAnim[];
  staffFacings?: Record<string, IsoFacing>;
  threatHighlighted?: boolean;
  forcedMonsterFrame?: MonsterFrameIndex;
}

export const CIVILIAN_STEP_DURATION_SEC = 0.28;
export const CIVILIAN_EVAC_FADE_SEC = 0.32;
export const STAFF_STEP_DURATION_SEC = 0.16;
export const STAFF_ACTION_DURATION_SEC = 0.55;

export function deltaToIsoFacing(
  dx: number,
  dy: number,
  fallback: IsoFacing = 'se'
): IsoFacing {
  if (dx === 0 && dy === 0) return fallback;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx > 0 ? 'se' : 'nw';
  }
  return dy > 0 ? 'sw' : 'ne';
}

function resolveStaffPose(
  facing: IsoFacing,
  mode: 'idle' | 'walk' | 'action',
  stepPhase: number
): { frameSuffix: string; mirrorX: boolean } {
  if (mode === 'action') {
    // action_se points toward screen-right (+X / -Y); mirror about pivot for screen-left (+Y / -X)
    return {
      frameSuffix: 'action_se',
      mirrorX: facing === 'sw' || facing === 'nw',
    };
  }
  if (mode === 'walk') {
    if (facing === 'se' || facing === 'sw') {
      return {
        frameSuffix: stepPhase % 2 === 0 ? 'walk_se_a' : 'walk_se_b',
        mirrorX: facing === 'sw',
      };
    }
    return {
      frameSuffix: 'idle_nw',
      mirrorX: facing === 'ne',
    };
  }
  if (facing === 'nw' || facing === 'ne') {
    return {
      frameSuffix: 'idle_nw',
      mirrorX: facing === 'ne',
    };
  }
  return {
    frameSuffix: 'idle_se',
    mirrorX: facing === 'sw',
  };
}

function resolveCivilianPose(
  facing: IsoFacing,
  isWalking: boolean,
  stepPhase: number
): { frameSuffix: string; mirrorX: boolean } {
  if (isWalking) {
    if (facing === 'se' || facing === 'sw') {
      return {
        frameSuffix: stepPhase % 2 === 0 ? 'walk_se_a' : 'walk_se_b',
        mirrorX: facing === 'sw',
      };
    }
    return {
      frameSuffix: 'idle_nw',
      mirrorX: facing === 'ne',
    };
  }
  if (facing === 'nw' || facing === 'ne') {
    return {
      frameSuffix: 'idle_nw',
      mirrorX: facing === 'ne',
    };
  }
  return {
    frameSuffix: 'idle_se',
    mirrorX: facing === 'sw',
  };
}

// ---------------------------------------------------------------------------
// Isometric Projection (Shared Rotated & Zoomable Tactics Slab)
// ---------------------------------------------------------------------------

const CW_DIRECTIONS: Direction[] = ['N', 'E', 'S', 'W'];
const CW_ISO_FACINGS: IsoFacing[] = ['ne', 'se', 'sw', 'nw'];

export function rotateDirectionClockwise(
  dir: Direction,
  rotation: TacticalBoardRotation
): Direction {
  const idx = CW_DIRECTIONS.indexOf(dir);
  if (idx < 0) return dir;
  return CW_DIRECTIONS[(idx + rotation) % 4];
}

export function rotateIsoFacing(
  facing: IsoFacing,
  rotation: TacticalBoardRotation
): IsoFacing {
  const idx = CW_ISO_FACINGS.indexOf(facing);
  if (idx < 0) return facing;
  return CW_ISO_FACINGS[(idx + rotation) % 4];
}

export function logicalToRotatedGrid(
  gx: number,
  gy: number,
  gridW: number,
  gridH: number,
  rotation: TacticalBoardRotation
): { rx: number; ry: number } {
  switch (rotation) {
    case 1:
      return { rx: gridH - 1 - gy, ry: gx };
    case 2:
      return { rx: gridW - 1 - gx, ry: gridH - 1 - gy };
    case 3:
      return { rx: gy, ry: gridW - 1 - gx };
    default:
      return { rx: gx, ry: gy };
  }
}

export function rotatedToLogicalGrid(
  rx: number,
  ry: number,
  gridW: number,
  gridH: number,
  rotation: TacticalBoardRotation
): { x: number; y: number } {
  switch (rotation) {
    case 1:
      return { x: ry, y: gridH - 1 - rx };
    case 2:
      return { x: gridW - 1 - rx, y: gridH - 1 - ry };
    case 3:
      return { x: gridW - 1 - ry, y: rx };
    default:
      return { x: rx, y: ry };
  }
}

export function getRotatedDepth(
  gx: number,
  gy: number,
  m: TacticalBoardMetrics
): number {
  const { rx, ry } = logicalToRotatedGrid(gx, gy, m.gridW, m.gridH, m.rotation);
  return rx + ry;
}

export function rotatedGridToScreen(
  rx: number,
  ry: number,
  m: TacticalBoardMetrics
): { x: number; y: number } {
  return {
    x: m.originX + (rx - ry) * (m.tileW * 0.5),
    y: m.originY + (rx + ry) * (m.tileH * 0.5),
  };
}

export function getTacticalBoardMetrics(
  canvasW: number,
  canvasH: number,
  gridW: number,
  gridH: number,
  camera?: TacticalCameraState
): TacticalBoardMetrics {
  const rotation: TacticalBoardRotation = camera?.rotation ?? 0;
  const rotW = rotation % 2 === 1 ? gridH : gridW;
  const rotH = rotation % 2 === 1 ? gridW : gridH;
  const zoom = Math.max(
    TACTICAL_CAMERA_MIN_ZOOM,
    Math.min(TACTICAL_CAMERA_MAX_ZOOM, camera?.zoom ?? 1)
  );
  const panX = zoom <= 1.001 ? 0 : (camera?.panX ?? 0);
  const panY = zoom <= 1.001 ? 0 : (camera?.panY ?? 0);

  // Fit the full 9x9 diamond cleanly across both desktop and narrow phone canvases (e.g. 390x844),
  // leaving headroom for 2x2 kaiju art above and elevated slab + clinic labels below.
  const maxTileWByWidth = (canvasW * 0.92) / ((rotW + rotH) * 0.5);
  const maxTileWByHeight = (canvasH * 0.64) / ((rotW + rotH) * 0.25);
  const fitTileW = Math.floor(Math.min(maxTileWByWidth, maxTileWByHeight));
  const baseTileW = Math.max(24, Math.min(82, fitTileW));
  const baseTileH = Math.round(baseTileW * 0.5);
  const baseScale = baseTileW / 64;
  const baseBoardPixelH = (rotW + rotH) * (baseTileH * 0.5);
  const baseOriginX = Math.round(canvasW * 0.5);
  const topHeadroom = Math.round(74 * baseScale);
  const bottomMargin = Math.round(36 * baseScale);
  const freeV = Math.max(0, canvasH - baseBoardPixelH - topHeadroom - bottomMargin);
  const baseOriginY = Math.round(topHeadroom + freeV * 0.48);

  const fitCenterX = baseOriginX;
  const fitCenterY = baseOriginY + baseBoardPixelH * 0.5;

  const tileW = baseTileW * zoom;
  const tileH = baseTileH * zoom;
  const scale = tileW / 64;
  const zoomedBoardH = baseBoardPixelH * zoom;
  const originX = fitCenterX + panX;
  const originY = fitCenterY - zoomedBoardH * 0.5 + panY;

  return {
    originX,
    originY,
    tileW,
    tileH,
    scale,
    rotation,
    gridW,
    gridH,
    rotW,
    rotH,
    zoom,
    fitCenterX,
    fitCenterY,
    baseTileW,
    baseTileH,
  };
}

export function clampTacticalCamera(
  camera: TacticalCameraState,
  canvasW: number,
  canvasH: number,
  gridW: number,
  gridH: number
): TacticalCameraState {
  const zoom = Math.max(
    TACTICAL_CAMERA_MIN_ZOOM,
    Math.min(TACTICAL_CAMERA_MAX_ZOOM, camera.zoom)
  );
  if (zoom <= 1.001) {
    return {
      rotation: camera.rotation,
      zoom: 1,
      panX: 0,
      panY: 0,
    };
  }
  const m = getTacticalBoardMetrics(canvasW, canvasH, gridW, gridH, {
    rotation: camera.rotation,
    zoom,
    panX: 0,
    panY: 0,
  });
  const zoomedBoardW = (m.rotW + m.rotH) * (m.tileW * 0.5);
  const zoomedBoardH = (m.rotW + m.rotH) * (m.tileH * 0.5);
  const maxPanX = Math.max(canvasW * 0.16, zoomedBoardW * 0.52 - canvasW * 0.08);
  const maxPanY = Math.max(canvasH * 0.16, zoomedBoardH * 0.55 - canvasH * 0.06);
  return {
    rotation: camera.rotation,
    zoom,
    panX: Math.max(-maxPanX, Math.min(maxPanX, camera.panX)),
    panY: Math.max(-maxPanY, Math.min(maxPanY, camera.panY)),
  };
}

export function zoomTacticalCameraAtPoint(
  camera: TacticalCameraState,
  nextZoomRaw: number,
  cursorX: number,
  cursorY: number,
  canvasW: number,
  canvasH: number,
  gridW: number,
  gridH: number
): TacticalCameraState {
  const nextZoom = Math.max(
    TACTICAL_CAMERA_MIN_ZOOM,
    Math.min(TACTICAL_CAMERA_MAX_ZOOM, nextZoomRaw)
  );
  if (nextZoom <= 1.001) {
    return {
      rotation: camera.rotation,
      zoom: 1,
      panX: 0,
      panY: 0,
    };
  }
  const oldM = getTacticalBoardMetrics(canvasW, canvasH, gridW, gridH, camera);
  const k = nextZoom / oldM.zoom;
  const relX = cursorX - oldM.fitCenterX;
  const relY = cursorY - oldM.fitCenterY;
  const nextPanX = relX - (relX - (oldM.zoom <= 1.001 ? 0 : camera.panX)) * k;
  const nextPanY = relY - (relY - (oldM.zoom <= 1.001 ? 0 : camera.panY)) * k;
  return clampTacticalCamera(
    {
      rotation: camera.rotation,
      zoom: nextZoom,
      panX: nextPanX,
      panY: nextPanY,
    },
    canvasW,
    canvasH,
    gridW,
    gridH
  );
}

export function rotateTacticalCameraClockwise(
  camera: TacticalCameraState,
  canvasW: number,
  canvasH: number,
  gridW: number,
  gridH: number
): TacticalCameraState {
  const nextRot = ((camera.rotation + 1) % 4) as TacticalBoardRotation;
  if (camera.zoom <= 1.001) {
    return {
      rotation: nextRot,
      zoom: 1,
      panX: 0,
      panY: 0,
    };
  }
  // Keep the same logical point centered under the viewport when rotating while zoomed
  const oldM = getTacticalBoardMetrics(canvasW, canvasH, gridW, gridH, camera);
  const cx = canvasW * 0.5;
  const cy = canvasH * 0.5;
  const dx = cx - oldM.originX;
  const dy = cy - oldM.originY;
  const ru = (dx / (oldM.tileW * 0.5) + dy / (oldM.tileH * 0.5)) * 0.5 - 0.5;
  const rv = (dy / (oldM.tileH * 0.5) - dx / (oldM.tileW * 0.5)) * 0.5 - 0.5;
  const logicalCenter = rotatedToLogicalGrid(ru, rv, gridW, gridH, oldM.rotation);

  const probeM = getTacticalBoardMetrics(canvasW, canvasH, gridW, gridH, {
    rotation: nextRot,
    zoom: camera.zoom,
    panX: 0,
    panY: 0,
  });
  const projected = tacticalGridToScreen(logicalCenter.x, logicalCenter.y, probeM);
  const panX = cx - projected.x;
  const panY = cy - (projected.y + probeM.tileH * 0.5);
  return clampTacticalCamera(
    {
      rotation: nextRot,
      zoom: camera.zoom,
      panX,
      panY,
    },
    canvasW,
    canvasH,
    gridW,
    gridH
  );
}

export function focusTacticalCameraOnTiles(
  camera: TacticalCameraState,
  tiles: Array<{ x: number; y: number }>,
  canvasW: number,
  canvasH: number,
  gridW: number,
  gridH: number,
  minZoom = 1.4,
  maxZoom = 1.95
): TacticalCameraState {
  if (tiles.length === 0 || canvasW <= 0 || canvasH <= 0) {
    return camera;
  }
  const baseM = getTacticalBoardMetrics(canvasW, canvasH, gridW, gridH, {
    rotation: camera.rotation,
    zoom: 1,
    panX: 0,
    panY: 0,
  });

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const t of tiles) {
    const pt = tacticalGridToScreen(t.x, t.y, baseM);
    minX = Math.min(minX, pt.x - baseM.tileW * 0.65);
    maxX = Math.max(maxX, pt.x + baseM.tileW * 0.65);
    minY = Math.min(minY, pt.y - baseM.tileH * 1.15);
    maxY = Math.max(maxY, pt.y + baseM.tileH * 1.25);
  }

  const spanW = Math.max(baseM.tileW, maxX - minX);
  const spanH = Math.max(baseM.tileH, maxY - minY);
  const availW = canvasW * 0.78;
  const availH = canvasH * 0.64;
  const fitZoom = Math.min(availW / spanW, availH / spanH);
  const targetZoom = Math.max(
    TACTICAL_CAMERA_MIN_ZOOM,
    Math.min(maxZoom, Math.max(minZoom, fitZoom))
  );
  // Ensure the cluster never overflows on narrow mobile screens
  const safeZoom = Math.min(targetZoom, fitZoom);
  const zoom = Math.max(TACTICAL_CAMERA_MIN_ZOOM, Math.min(TACTICAL_CAMERA_MAX_ZOOM, safeZoom));

  const clusterCenterX = (minX + maxX) * 0.5;
  const clusterCenterY = (minY + maxY) * 0.5;
  const desiredScreenX = canvasW * 0.5;
  const desiredScreenY = canvasH * 0.52;

  const panX = desiredScreenX - baseM.fitCenterX - (clusterCenterX - baseM.fitCenterX) * zoom;
  const panY = desiredScreenY - baseM.fitCenterY - (clusterCenterY - baseM.fitCenterY) * zoom;

  return clampTacticalCamera(
    {
      rotation: camera.rotation,
      zoom,
      panX,
      panY,
    },
    canvasW,
    canvasH,
    gridW,
    gridH
  );
}

export function tacticalGridToScreen(
  gx: number,
  gy: number,
  m: TacticalBoardMetrics
): { x: number; y: number } {
  const { rx, ry } = logicalToRotatedGrid(gx, gy, m.gridW, m.gridH, m.rotation);
  return rotatedGridToScreen(rx, ry, m);
}

export function screenToTacticalTile(
  sx: number,
  sy: number,
  canvasW: number,
  canvasH: number,
  gridW: number,
  gridH: number,
  camera?: TacticalCameraState
): { x: number; y: number } | null {
  const m = getTacticalBoardMetrics(canvasW, canvasH, gridW, gridH, camera);
  const dx = sx - m.originX;
  const dy = sy - m.originY;
  const hw = m.tileW * 0.5;
  const hh = m.tileH * 0.5;
  const rx = Math.floor((dx / hw + dy / hh) * 0.5);
  const ry = Math.floor((dy / hh - dx / hw) * 0.5);
  if (rx < 0 || ry < 0 || rx >= m.rotW || ry >= m.rotH) return null;
  const logical = rotatedToLogicalGrid(rx, ry, gridW, gridH, m.rotation);
  if (logical.x < 0 || logical.y < 0 || logical.x >= gridW || logical.y >= gridH) return null;
  return logical;
}

export interface ScreenBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface CivilianRenderSpec {
  gx: number;
  gy: number;
  alpha: number;
  safeBadge: boolean;
  isWalking: boolean;
  frameKey: string;
  mirrorX: boolean;
  charScale: number;
  anchorX: number;
  anchorY: number;
  bob: number;
  usesAtlas: boolean;
  contentBounds: ScreenBounds;
  badgeTop: number;
}

export interface CivilianBoundsOptions {
  idx?: number;
  activeWalk?: ActiveCivilianWalk;
  animTime?: number;
  reducedMotion?: boolean;
  skipAnim?: boolean;
  idleFacing?: IsoFacing;
}

/**
 * Single shared projection & visible-bounds calculation used by BOTH `drawTacticalCivilian`
 * and `getCivilianSpriteBounds` / `hitTestTacticalCivilian`.
 */
function resolveCivilianRenderSpec(
  civ: TacticalCivilian,
  m: TacticalBoardMetrics,
  opts?: CivilianBoundsOptions
): CivilianRenderSpec {
  const idx = opts?.idx ?? 0;
  const animTime = opts?.animTime ?? 0;
  const reducedMotion = Boolean(opts?.reducedMotion);
  const skipAnim = Boolean(opts?.skipAnim);
  const walk = !reducedMotion && !skipAnim ? opts?.activeWalk : undefined;

  let gx = civ.x;
  let gy = civ.y;
  let alpha = 1;
  let safeBadge = false;
  let isWalking = false;
  let facing: IsoFacing = opts?.idleFacing ?? (civ.x >= 5 ? 'sw' : 'se');
  let stepPhase = 0;

  if (walk && walk.path.length >= 1) {
    const steps = Math.max(0, walk.path.length - 1);
    const walkDur = steps * CIVILIAN_STEP_DURATION_SEC;
    const elapsed = Math.max(0, animTime - walk.startTime);
    const totalDur = walkDur + (walk.evacuated ? CIVILIAN_EVAC_FADE_SEC : 0);
    if (elapsed < totalDur) {
      gx = walk.path[walk.path.length - 1].x;
      gy = walk.path[walk.path.length - 1].y;
      if (steps > 0 && elapsed < walkDur) {
        const segFloat = elapsed / CIVILIAN_STEP_DURATION_SEC;
        const segIdx = Math.min(steps - 1, Math.floor(segFloat));
        const frac = segFloat - segIdx;
        const a = walk.path[segIdx];
        const b = walk.path[segIdx + 1];
        gx = a.x + (b.x - a.x) * frac;
        gy = a.y + (b.y - a.y) * frac;
        facing = deltaToIsoFacing(b.x - a.x, b.y - a.y, facing);
        isWalking = true;
        stepPhase = Math.floor(segFloat * 2) % 2;
      } else {
        if (steps > 0) {
          const a = walk.path[steps - 1];
          const b = walk.path[steps];
          facing = deltaToIsoFacing(b.x - a.x, b.y - a.y, facing);
        }
        if (walk.evacuated) {
          const fadeFrac = (elapsed - walkDur) / Math.max(0.05, CIVILIAN_EVAC_FADE_SEC);
          alpha = Math.max(0, 1 - fadeFrac * 0.9);
          safeBadge = true;
        }
      }
    }
  }

  const pt = tacticalGridToScreen(gx, gy, m);
  const { scale, tileW, tileH } = m;
  const hh = tileH * 0.5;
  const refSize = getBiusReferenceTileSize();
  const charScale = tileW / refSize.w;

  const designKey = resolveCivilianDesignKey(civ.label, idx);
  const displayFacing = rotateIsoFacing(facing, m.rotation);
  const pose = resolveCivilianPose(displayFacing, isWalking, stepPhase);
  const frameKey = `${designKey}.${pose.frameSuffix}`;
  const atlasFrame = getBiusFrame('civilians', frameKey);
  const usesAtlas = Boolean(atlasFrame && getBiusSheetImage('civilians'));

  const bob = reducedMotion
    ? 0
    : isWalking
      ? Math.abs(Math.sin(animTime * 12 + idx)) * (usesAtlas ? 1.5 : 3.0) * scale
      : usesAtlas
        ? 0
        : Math.abs(Math.sin(animTime * 4.5 + idx)) * 2 * scale;

  const anchorX = pt.x;
  const anchorY = pt.y + hh - bob;

  let contentBounds: ScreenBounds;
  if (usesAtlas && atlasFrame) {
    contentBounds = computeBiusFrameContentBounds(
      atlasFrame,
      anchorX,
      anchorY,
      charScale,
      charScale,
      pose.mirrorX
    );
  } else {
    const drawW = Math.round(16 * 1.85 * scale);
    const drawH = Math.round(14 * 1.85 * scale);
    const spriteLeft = Math.round(pt.x - drawW * 0.5);
    const spriteTop = Math.round(pt.y + hh - drawH + 5 * scale - bob);
    contentBounds = {
      left: spriteLeft,
      top: spriteTop,
      right: spriteLeft + drawW,
      bottom: spriteTop + drawH,
    };
  }

  const badgeTop = contentBounds.top - 12 * scale;

  return {
    gx,
    gy,
    alpha,
    safeBadge,
    isWalking,
    frameKey,
    mirrorX: pose.mirrorX,
    charScale,
    anchorX,
    anchorY,
    bob,
    usesAtlas,
    contentBounds,
    badgeTop,
  };
}

/**
 * Exact screen bounding box of a visible civilian sprite (including its overhead W# badge)
 * using the exact same projection and atlas visible content bounds as renderTacticalBoard.
 */
export function getCivilianSpriteBounds(
  civ: TacticalCivilian,
  m: TacticalBoardMetrics,
  opts?: CivilianBoundsOptions
): ScreenBounds {
  const spec = resolveCivilianRenderSpec(civ, m, opts);
  const { scale } = m;
  const badgeHalfW = 13 * scale;
  const pad = Math.max(4, Math.round(5 * scale));
  return {
    left: Math.min(spec.contentBounds.left, spec.anchorX - badgeHalfW) - pad,
    right: Math.max(spec.contentBounds.right, spec.anchorX + badgeHalfW) + pad,
    top: Math.min(spec.contentBounds.top, spec.badgeTop) - pad,
    bottom: spec.contentBounds.bottom + pad,
  };
}

export interface HitTestCivilianOptions {
  camera?: TacticalCameraState;
  activeCivilianWalks?: ActiveCivilianWalk[];
  animTime?: number;
  reducedMotion?: boolean;
  skipAnim?: boolean;
}

/**
 * Resolve a canvas click/tap against visible civilian sprites (front-to-back depth order)
 * using the exact same tactical projection and sprite bounds as renderTacticalBoard.
 */
export function hitTestTacticalCivilian(
  sx: number,
  sy: number,
  canvasW: number,
  canvasH: number,
  op: TacticalOperationState,
  opts?: HitTestCivilianOptions
): { x: number; y: number; civilianId: string } | null {
  const m = getTacticalBoardMetrics(canvasW, canvasH, op.width, op.height, opts?.camera);
  const walkByCivId = new Map<string, ActiveCivilianWalk>();
  if (!opts?.reducedMotion && !opts?.skipAnim && opts?.activeCivilianWalks) {
    for (const w of opts.activeCivilianWalks) {
      walkByCivId.set(w.civilianId, w);
    }
  }

  const candidates = op.civilians
    .map((civ, idx) => {
      const walk = walkByCivId.get(civ.id);
      const spec = resolveCivilianRenderSpec(civ, m, {
        idx,
        activeWalk: walk,
        animTime: opts?.animTime,
        reducedMotion: opts?.reducedMotion,
        skipAnim: opts?.skipAnim,
      });
      return { civ, idx, walk, spec };
    })
    .filter(({ civ }) => !civ.evacuated && civ.hp > 0)
    .sort(
      (a, b) =>
        getRotatedDepth(b.spec.gx, b.spec.gy, m) - getRotatedDepth(a.spec.gx, a.spec.gy, m)
    );

  for (const { civ, idx, walk } of candidates) {
    const b = getCivilianSpriteBounds(civ, m, {
      idx,
      activeWalk: walk,
      animTime: opts?.animTime,
      reducedMotion: opts?.reducedMotion,
      skipAnim: opts?.skipAnim,
    });
    if (sx >= b.left && sx <= b.right && sy >= b.top && sy <= b.bottom) {
      return { x: civ.x, y: civ.y, civilianId: civ.id };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Crisp Pixel-Art Offscreen Sprite Builder (imageSmoothingEnabled = false)
// ---------------------------------------------------------------------------

type PixelGrid = string[];

function buildPixelCanvas(grid: PixelGrid, palette: Record<string, string>): HTMLCanvasElement {
  const h = grid.length;
  const w = grid[0].length;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  for (let y = 0; y < h; y++) {
    const row = grid[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}

const spriteCache = new Map<string, HTMLCanvasElement>();

function getCachedSprite(
  key: string,
  grid: PixelGrid,
  palette: Record<string, string>
): HTMLCanvasElement {
  const existing = spriteCache.get(key);
  if (existing) return existing;
  const built = buildPixelCanvas(grid, palette);
  spriteCache.set(key, built);
  return built;
}

// ---------------------------------------------------------------------------
// BIUS Squad Pixel Sprites (16x20 crisp pixel-art units)
// ---------------------------------------------------------------------------

const UNIT_PIXEL_GRID: PixelGrid = [
  '......OOOO......',
  '.....OAAAAO.....',
  '....OAAVVAAO....',
  '....OAVVVVAO....',
  '.....OSSSSO.....',
  '.....OSSSSO.....',
  '....OOBBBBOO....',
  '...OBBWWWWBBO...',
  '..OOBBWRRWBBOO..',
  '..OABBBWWBBBAO..',
  '..OABBBBBBBBAO..',
  '...OOBBBBBBOO...',
  '....OODDDDOO....',
  '....ODDDDDDO....',
  '....OOD..DOO....',
  '....OOD..DOO....',
  '....OOK..KOO....',
  '...OOKK..KKOO...',
  '...OOO....OOO...',
  '................',
];

const ROLE_PALETTES: Record<StaffRole, Record<string, string>> = {
  mo: {
    O: '#141D26',
    A: '#1E6F68', // Dr. Nadia / MO teal-cobalt BIUS helm
    V: '#7AE7FF', // Glowing cyan visor
    S: '#F2C7A5',
    B: '#EBF2F7', // White coat armor
    W: '#2563EB', // Cobalt BIUS chest plate
    R: '#38BDF8', // Cyan shield emitter
    D: '#1E3A5F',
    K: '#1B2838',
  },
  nurse: {
    O: '#141D26',
    A: '#F5F8FA', // Crisp medical cap
    V: '#34D399', // Emerald visor
    S: '#F2C7A5',
    B: '#1F8A7B', // Teal scrubs armor
    W: '#F8FAFC',
    R: '#EF4444', // Red cross emblem
    D: '#155E54',
    K: '#1E293B',
  },
  pharmacist: {
    O: '#141D26',
    A: '#283848',
    V: '#60A5FA',
    S: '#F2C7A5',
    B: '#F4F7FA', // Lab coat
    W: '#0EA5E9', // Supply canister accent
    R: '#38BDF8',
    D: '#334155',
    K: '#1E293B',
  },
  general: {
    O: '#141D26',
    A: '#1D4ED8', // Blue cap
    V: '#FBBF24', // Safety goggles
    S: '#E8B892',
    B: '#2563EB', // Royal blue utility suit
    W: '#F59E0B', // Safety vest stripes
    R: '#FDE047',
    D: '#1E3A8A',
    K: '#EAB308', // Iconic yellow rubber boots!
  },
  clerk: {
    O: '#141D26',
    A: '#3B2F2F',
    V: '#FCD34D', // Amber comms visor
    S: '#F2C7A5',
    B: '#3B5998', // Navy vest
    W: '#DBEAFE',
    R: '#F59E0B',
    D: '#1F2937',
    K: '#111827',
  },
};

const CIVILIAN_PIXEL_GRID: PixelGrid = [
  '.....OOOO.......',
  '....OAAAAO......',
  '....OASSSO......',
  '....OSSESO......',
  '.....OSSO.......',
  '...OOBBBBOO.....',
  '..OOBBBBBBOO....',
  '..OOBBWWBBOO....',
  '...OOBBBBOO.....',
  '....OODDOO......',
  '....OODDOO......',
  '....OODDOO......',
  '....OOKKOO......',
  '....OO..OO......',
];

const CIVILIAN_PALETTES: Record<number, Record<string, string>> = {
  0: { O: '#1B242C', A: '#F5F5F4', S: '#EBBFA0', E: '#1B242C', B: '#D97706', W: '#FEF3C7', D: '#57534E', K: '#292524' },
  1: { O: '#1B242C', A: '#9D4EDD', S: '#F1C7A8', E: '#1B242C', B: '#C084FC', W: '#FAE8FF', D: '#6B21A8', K: '#3B0764' },
  2: { O: '#1B242C', A: '#27272A', S: '#F2C7A5', E: '#1B242C', B: '#2563EB', W: '#EFF6FF', D: '#1E3A5F', K: '#18181B' },
  3: { O: '#1B242C', A: '#0D9488', S: '#E8B894', E: '#1B242C', B: '#14B8A6', W: '#CCFBF1', D: '#115E59', K: '#134E4A' },
};

// ---------------------------------------------------------------------------
// KAIJU 1: HYPERTENSION — THE PRESSURE BRUTE (32x34 crisp pixel sprite)
// Translated from BIUS! Disease Monsters I #3:
// Heavy armored silhouette, constricted glowing crimson visor, crimson tubing,
// brass belt, and head-mounted analog pressure gauge (needle drawn live!)
// ---------------------------------------------------------------------------

const PRESSURE_BRUTE_GRID: PixelGrid = [
  '............OOOOOOOO............',
  '...........OWWWWWWWWO...........',
  '..........OWWWWGWWWWWO..........',
  '..........OWWWGGWWWWWO..........',
  '...........OWWWWWWWWO...........',
  '.......OOO..OOOOOOOO..OOO.......',
  '......ORRO.OODDDDDDOO.ORRO......',
  '.....OR..OODDDGGGGDDDOO..RO.....',
  '....OR..OODDGGEEEEGGDDOO..RO....',
  '....OR.OODDDGEEOOEEGDDDOO.RO....',
  '...OORROODDDDDGGGGDDDDDOORROO...',
  '..OODDDRRDDDDDDDDDDDDDDRRDDDOO..',
  '.OODDDDDRDDDDGGGGGGDDDDRDDDDDOO.',
  '.ODDRRDDDDDDGGMMMMGGDDDDDDRRDDO.',
  'OODDRDDDDDDGGMMMMMMGGDDDDDDRDDOO',
  'ODDRDDDDDDDDGGGGGGGGDDDDDDDDRDDO',
  'ODDDDDDRRDDDDDDDDDDDDDDRRDDDDDDO',
  'ODDRDDDDDRRDDDDDDDDDDRRDDDDDRDDO',
  'ODDRRDDDDDDYYYYYYYYYYDDDDDDRRDDO',
  'OODDDDDDDDDYYBBYYBBYYDDDDDDDDDOO',
  '.ODDRDDDDDDYYYYYYYYYYDDDDDDRDDO.',
  '.OODDDDDRROODDDDDDDDOORRDDDDDOO.',
  '..OODDDDOO.ODDDGGDDDO.OODDDDOO..',
  '..OODDDOO..ODDDGGDDDO..OODDDOO..',
  '...OOOOO...ODDDDDDDDO...OOOOO...',
  '...........ODDD..DDDO...........',
  '..........OODDD..DDDOO..........',
  '..........ODDRD..DRDDO..........',
  '..........ODDDD..DDDDO..........',
  '.........OODDDD..DDDDOO.........',
  '.........ODDRRD..DRRDDO.........',
  '........OODDDDD..DDDDDOO........',
  '........OOOOOOO..OOOOOOO........',
];

const PRESSURE_BRUTE_PALETTE: Record<string, string> = {
  O: '#11161C', // Deep ink outline
  D: '#3A4047', // Dark iron armor
  G: '#58616B', // Steel highlight
  M: '#262B31', // Recessed chest plating
  R: '#DC2626', // Pulsing arterial tubing
  E: '#FF3B30', // Glowing constricted visor eyes
  W: '#F3EFE6', // Analog pressure gauge face
  Y: '#C89B3C', // Brass utility belt
  B: '#785A28', // Belt buckle shadow
};

// ---------------------------------------------------------------------------
// KAIJU 2: DENGUE FEVER — THE MOSQUITO KING (34x36 crisp pixel sprite)
// Translated from BIUS! Disease Monsters I #1:
// Crowned spiky crest, glowing red compound eyes & needle proboscis,
// tattered translucent crimson-veined wings, striped abdomen, spear-legs
// ---------------------------------------------------------------------------

const MOSQUITO_KING_GRID: PixelGrid = [
  '.............O...O...O............',
  '............OO..OO..OO............',
  '.............OOOOOOOO.............',
  '.............ODDDGGDO.............',
  '............ODERREREDO............',
  '............ODDRRRRDOO............',
  '.............OODDDDOO.............',
  '......OOOO....OODDO....OOOO.......',
  '....OOTTTTOO...ORDO..OOTTTTOO.....',
  '...OTTRTTTTTOO.ODDO.OOTTTTRTTO....',
  '..OTTTTTTTRTTTOODDDOOTTRTTTTTTO...',
  '.OTTRTTTTTTTTTOODDDOTTTTTTTTRTTO..',
  '.OTTTTTTTTRTTTOORRDOTTRTTTTTTTTO..',
  '..OOTTTTTTTTTTOODDDOTTTTTTTTTTOO..',
  '...OOTTRTTTTTOOODDDOTTTTTTRTTOO...',
  '....OOOTTTTTTOODDDDOOTTTTTTOOO....',
  '......OOOOOO.OORRRROO.OOOOOO......',
  '............OODWWWWDOO............',
  '...........OODDDDDDDDOO...........',
  '..........O.OODWWWWDOO.O..........',
  '.........O..OODDDDDDOO..O.........',
  '........O...OORWWWWROO...O........',
  '.......O....OODDDDDDOO....O.......',
  '......O.....O.OOWWOO.O.....O......',
  '.....O.....O..OODDOO..O.....O.....',
  '....O.....O...OORROO...O.....O....',
  '....O....O.....OOOO.....O....O....',
  '...O.....O....O....O....O.....O...',
  '...O....O.....O....O.....O....O...',
  '..O.....O....O......O....O.....O..',
  '..O....O.....O......O.....O....O..',
  '.O.....O....O........O....O.....O.',
  '.O....O.....O........O.....O....O.',
  'O..........O..........O..........O',
];

const MOSQUITO_KING_PALETTE: Record<string, string> = {
  O: '#141118', // Sharp obsidian outline
  D: '#2B2630', // Chitin armor
  G: '#524959', // Crest highlight
  R: '#DC2626', // Crimson splatter & tattered veins
  E: '#FF2D20', // Glowing compound eyes
  W: '#EAE4D8', // Iconic Aedes white abdominal stripes
  T: '#D8CFC2', // Translucent tattered wing membrane
};

// ---------------------------------------------------------------------------
// Drawing Helpers
// ---------------------------------------------------------------------------

function fillDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  tileW: number,
  tileH: number,
  fill: string,
  stroke?: string,
  lineWidth = 1
): void {
  const hw = tileW * 0.5;
  const hh = tileH * 0.5;
  ctx.beginPath();
  ctx.moveTo(cx, topY);
  ctx.lineTo(cx + hw, topY + hh);
  ctx.lineTo(cx, topY + tileH);
  ctx.lineTo(cx - hw, topY + hh);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function drawElevatedBox(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  tileW: number,
  tileH: number,
  heightPx: number,
  topColor: string,
  leftColor: string,
  rightColor: string,
  outline = '#1F2A33'
): void {
  const hw = tileW * 0.5;
  const hh = tileH * 0.5;
  const roofY = topY - heightPx;

  // Left wall
  ctx.beginPath();
  ctx.moveTo(cx - hw, roofY + hh);
  ctx.lineTo(cx, roofY + tileH);
  ctx.lineTo(cx, topY + tileH);
  ctx.lineTo(cx - hw, topY + hh);
  ctx.closePath();
  ctx.fillStyle = leftColor;
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Right wall
  ctx.beginPath();
  ctx.moveTo(cx + hw, roofY + hh);
  ctx.lineTo(cx, roofY + tileH);
  ctx.lineTo(cx, topY + tileH);
  ctx.lineTo(cx + hw, topY + hh);
  ctx.closePath();
  ctx.fillStyle = rightColor;
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Top roof diamond
  fillDiamond(ctx, cx, roofY, tileW, tileH, topColor, outline, 1.1);
}

function drawCorrugatedBlueRoof(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  tileW: number,
  tileH: number,
  heightPx: number,
  wallLeft: string,
  wallRight: string,
  roofMain: string,
  roofRidge: string,
  damaged: boolean,
  isClinic: boolean
): void {
  const hw = tileW * 0.5;
  const hh = tileH * 0.5;
  const roofY = topY - heightPx;

  drawElevatedBox(
    ctx,
    cx,
    topY,
    tileW * 0.94,
    tileH * 0.94,
    heightPx,
    damaged ? '#5A636C' : roofMain,
    damaged ? '#767E85' : wallLeft,
    damaged ? '#5F676E' : wallRight,
    '#162436'
  );

  // Corrugated eaves stripes across the cobalt-blue roof
  if (!damaged) {
    ctx.save();
    ctx.strokeStyle = roofRidge;
    ctx.lineWidth = 1.4;
    for (let i = -2; i <= 2; i++) {
      const t = (i + 3) / 6;
      const sx = cx - hw * 0.85 + hw * 0.85 * t;
      const sy = roofY + hh * 0.94 - hh * 0.85 * t;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + hw * 0.85, sy + hh * 0.85);
      ctx.stroke();
    }

    // Clinic cross emblem on Klinik Kesihatan Bandar Kangar roof
    if (isClinic) {
      const cy = roofY + hh * 0.95;
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(cx - 5, cy - 1.5, 10, 3);
      ctx.fillRect(cx - 1.5, cy - 5, 3, 10);
    }
    ctx.restore();
  } else {
    // Cracked rubble lines on damaged roof
    ctx.strokeStyle = '#1E242B';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 6, roofY + hh);
    ctx.lineTo(cx, roofY + hh + 3);
    ctx.lineTo(cx + 7, roofY + hh - 2);
    ctx.stroke();
  }
}

function isBuildingTerrain(terrain: TacticalTile['terrain']): boolean {
  return (
    terrain === 'clinic_roof' ||
    terrain === 'hall_roof' ||
    terrain === 'market_roof' ||
    terrain === 'residential' ||
    terrain === 'shophouse'
  );
}

function getBuildingDamageState(tile: TacticalTile): 'intact' | 'damaged' | 'collapsed' {
  if (tile.buildingMaxHp === undefined) return 'intact';
  const hp = tile.buildingHp ?? 0;
  if (hp <= 0) return 'collapsed';
  if (hp < tile.buildingMaxHp) return 'damaged';
  return 'intact';
}

function selectTerrainFrameKey(op: TacticalOperationState, tile: TacticalTile): string {
  const manifest = getBiusArtManifest();
  if (tile.terrain === 'longkang') return 'longkang';
  // A cracked or broken bridge must still read as a bridge
  if (tile.terrain === 'bridge') return 'bridge';
  if (tile.terrain === 'stabiliser_pad') {
    return tile.stabilised
      ? (manifest?.usage?.terrain?.stabilised ?? 'stabiliser_active')
      : 'stabiliser_pad';
  }
  if (tile.terrain === 'pickup_zone') return 'pickup_zone';
  if (isBuildingTerrain(tile.terrain)) return 'walkway';
  if (tile.terrain === 'walkway') {
    if (tile.broken) return 'broken';
    if (tile.cracked) return 'cracked';
    return 'walkway';
  }

  // Asphalt road tiles (default terrain)
  if (tile.broken) return 'broken';
  if (tile.cracked) return 'cracked';
  if (tile.lowGround) return 'low_ground';

  const nTile = getTacticalTile(op, tile.x, tile.y - 1);
  const sTile = getTacticalTile(op, tile.x, tile.y + 1);
  const wTile = getTacticalTile(op, tile.x - 1, tile.y);
  const eTile = getTacticalTile(op, tile.x + 1, tile.y);
  const isRoadLike = (t: TacticalTile | null) =>
    Boolean(t && (t.terrain === 'road' || t.terrain === 'bridge'));

  const isCornerVerge =
    (tile.x === 0 || tile.x === op.width - 1) && (tile.y === 0 || tile.y === op.height - 1);
  if (isCornerVerge) return 'verge';

  const isPerimeterAlley =
    (tile.x === 0 || tile.x === op.width - 1) &&
    (nTile?.terrain === 'shophouse' || sTile?.terrain === 'shophouse');
  if (isPerimeterAlley) return 'service_lane';

  // Lanes running along +Y into bridges across the longkang
  const connectsBridgeY = nTile?.terrain === 'bridge' || sTile?.terrain === 'bridge';
  if (connectsBridgeY) return 'road_lane_y';

  const isBridgeCol = getTacticalTile(op, tile.x, 4)?.terrain === 'bridge';
  const hasRoadLR = isRoadLike(wTile) && isRoadLike(eTile);
  const hasRoadUD = isRoadLike(nTile) && isRoadLike(sTile);

  // Main +X arterial lanes (north/south boulevards parallel to the longkang)
  if ((tile.y === 3 || tile.y === 7) && hasRoadLR && !isBridgeCol) {
    return 'road_lane_x';
  }

  // Secondary +Y avenues aligned with bridges
  if (isBridgeCol && hasRoadUD && tile.y !== 0 && tile.y !== 3 && tile.y !== 7) {
    return 'road_lane_y';
  }

  // Pedestrian zebra crossing stepping off the kaki lima walkway
  if (
    nTile?.terrain === 'walkway' &&
    sTile?.terrain === 'road' &&
    !isBridgeCol &&
    (tile.x === 3 || tile.x === 5)
  ) {
    return 'crossing';
  }

  // Deterministic weathered road patches for urban variety
  if ((tile.x * 7 + tile.y * 13) % 4 === 0) {
    return 'road_patch';
  }

  return 'road';
}

function getTerrainBaseFillColor(tile: TacticalTile): string {
  if (tile.terrain === 'longkang') return '#254F56';
  if (tile.terrain === 'bridge') return '#7A8185';
  if (tile.terrain === 'walkway' || isBuildingTerrain(tile.terrain)) return '#B8A994';
  if (tile.terrain === 'stabiliser_pad') return tile.stabilised ? '#1D5E58' : '#3C4856';
  if (tile.terrain === 'pickup_zone') return '#235A3B';
  return '#596472';
}

function drawCompactTileChip(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  text: string,
  bg: string,
  fg: string,
  scale: number,
  border?: string
): void {
  ctx.save();
  ctx.font = `bold ${Math.max(7, Math.round(7.4 * scale))}px monospace`;
  const bw = Math.max(18 * scale, ctx.measureText(text).width + 6 * scale);
  const bh = Math.max(8, 8.8 * scale);
  ctx.fillStyle = bg;
  ctx.fillRect(cx - bw * 0.5, cy - bh * 0.5, bw, bh);
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 0.9;
    ctx.strokeRect(cx - bw * 0.5, cy - bh * 0.5, bw, bh);
  }
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 0.4);
  ctx.restore();
}

function drawTileBase(
  ctx: CanvasRenderingContext2D,
  op: TacticalOperationState,
  tile: TacticalTile,
  m: TacticalBoardMetrics,
  animTime: number
): void {
  const pt = tacticalGridToScreen(tile.x, tile.y, m);
  const { tileW, tileH, scale } = m;
  const hw = tileW * 0.5;
  const hh = tileH * 0.5;
  const refSize = getBiusReferenceTileSize();
  const boardScaleX = tileW / refSize.w;
  const boardScaleY = tileH / refSize.h;
  const rawTerrainFrameKey = selectTerrainFrameKey(op, tile);
  const oddRotation = m.rotation % 2 === 1;
  const terrainFrameKey =
    oddRotation && rawTerrainFrameKey === 'road_lane_x'
      ? 'road_lane_y'
      : oddRotation && rawTerrainFrameKey === 'road_lane_y'
        ? 'road_lane_x'
        : rawTerrainFrameKey;
  const flipTerrainX =
    oddRotation &&
    (terrainFrameKey === 'longkang' ||
      terrainFrameKey === 'bridge' ||
      terrainFrameKey === 'crossing');
  const hasTerrainAtlas = Boolean(
    getBiusSheetImage('terrain') && getBiusFrame('terrain', terrainFrameKey)
  );

  if (hasTerrainAtlas) {
    // Seamless base fill slightly wider than the tile diamond prevents hairline gaps
    fillDiamond(ctx, pt.x, pt.y - 0.3, tileW + 0.8, tileH + 0.6, getTerrainBaseFillColor(tile));

    // Clip terrain sprite to the exact projected isometric tile diamond
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(pt.x + hw, pt.y + hh);
    ctx.lineTo(pt.x, pt.y + tileH);
    ctx.lineTo(pt.x - hw, pt.y + hh);
    ctx.closePath();
    ctx.clip();
    drawBiusFrame(
      ctx,
      'terrain',
      terrainFrameKey,
      pt.x,
      pt.y + hh,
      boardScaleX,
      boardScaleY,
      flipTerrainX
    );
    ctx.restore();

    // Subtle crisp tile border so tactical grid coordinates remain easy to scan
    ctx.save();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.18)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(pt.x + hw, pt.y + hh);
    ctx.lineTo(pt.x, pt.y + tileH);
    ctx.lineTo(pt.x - hw, pt.y + hh);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Compact pad / pickup badges tucked cleanly near the south rim of the diamond
    if (tile.terrain === 'stabiliser_pad') {
      drawCompactTileChip(
        ctx,
        pt.x,
        pt.y + hh + 10 * scale,
        tile.stabilised ? 'OK' : 'STAB',
        tile.stabilised ? 'rgba(6, 78, 59, 0.92)' : 'rgba(15, 23, 42, 0.88)',
        tile.stabilised ? '#6EE7B7' : '#7DD3FC',
        scale,
        tile.stabilised ? '#34D399' : '#38BDF8'
      );
    }
  } else {
    // Existing procedural terrain fallback while terrain atlas loads or on asset error
    if (tile.terrain === 'longkang') {
      fillDiamond(ctx, pt.x, pt.y + 4 * scale, tileW, tileH, '#255D63', '#173E44', 1);
      ctx.strokeStyle = '#8F9A9C';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pt.x - hw + 2, pt.y + hh);
      ctx.lineTo(pt.x, pt.y + 2);
      ctx.lineTo(pt.x + hw - 2, pt.y + hh);
      ctx.stroke();
      const shimmer = Math.sin(animTime * 2.5 + tile.x * 1.1) * 2;
      ctx.strokeStyle = '#5CA8AE';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(pt.x - 6 * scale + shimmer, pt.y + hh + 3 * scale);
      ctx.lineTo(pt.x + 5 * scale + shimmer, pt.y + hh + 3 * scale);
      ctx.stroke();
    } else if (tile.terrain === 'bridge') {
      fillDiamond(ctx, pt.x, pt.y + 3 * scale, tileW, tileH, '#255D63');
      fillDiamond(ctx, pt.x, pt.y, tileW * 0.96, tileH * 0.96, '#C8C4B8', '#525B60', 1.2);
      ctx.fillStyle = '#D97706';
      ctx.fillRect(pt.x - hw * 0.55, pt.y + hh * 0.72, 3 * scale, 4 * scale);
      ctx.fillRect(pt.x + hw * 0.45, pt.y + hh * 0.72, 3 * scale, 4 * scale);
    } else if (tile.terrain === 'walkway') {
      fillDiamond(ctx, pt.x, pt.y, tileW, tileH, '#DED3BE', '#A69A84', 1);
      ctx.strokeStyle = 'rgba(130, 114, 92, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pt.x - hw * 0.5, pt.y + hh * 0.5);
      ctx.lineTo(pt.x + hw * 0.5, pt.y + hh * 1.5);
      ctx.stroke();
    } else if (tile.terrain === 'stabiliser_pad') {
      fillDiamond(ctx, pt.x, pt.y, tileW, tileH, tile.stabilised ? '#1D5E58' : '#26446E', '#112540', 1.4);
      fillDiamond(
        ctx,
        pt.x,
        pt.y + 4 * scale,
        tileW * 0.7,
        tileH * 0.7,
        tile.stabilised ? '#34D399' : '#38BDF8',
        '#0F2942',
        1.1
      );
      ctx.fillStyle = '#0F172A';
      ctx.font = `bold ${Math.max(8, Math.round(9 * scale))}px monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tile.stabilised ? 'OK' : 'STAB', pt.x, pt.y + hh);
    } else if (tile.terrain === 'pickup_zone') {
      fillDiamond(ctx, pt.x, pt.y, tileW, tileH, '#1E5B4C', '#0F382E', 1.4);
      fillDiamond(ctx, pt.x, pt.y + 4 * scale, tileW * 0.74, tileH * 0.74, '#F59E0B', '#78350F', 1.2);
      ctx.fillStyle = '#141B22';
      ctx.font = `bold ${Math.max(8, Math.round(9 * scale))}px monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('EVAC', pt.x, pt.y + hh);
    } else {
      const shade = (tile.x + tile.y) % 2 === 0 ? '#6E7880' : '#667078';
      fillDiamond(ctx, pt.x, pt.y, tileW, tileH, shade, '#4C555D', 1);
      if (tile.y === 3 || tile.y === 5 || tile.y === 7) {
        ctx.strokeStyle = 'rgba(245, 208, 102, 0.45)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(pt.x - hw * 0.25, pt.y + hh * 0.87);
        ctx.lineTo(pt.x + hw * 0.25, pt.y + hh * 1.13);
        ctx.stroke();
      }
    }
  }

  // Low-ground basin subtle cue when not flooded
  if (tile.lowGround && !tile.flooded && (!hasTerrainAtlas || tile.terrain !== 'road')) {
    ctx.save();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    fillDiamond(ctx, pt.x, pt.y + 2, tileW * 0.88, tileH * 0.88, 'rgba(14, 116, 144, 0.14)');
    ctx.restore();
  }

  // Flat ground effect: Flooded low-ground tile (Pneumonia)
  if (tile.flooded) {
    const floodKey = resolveTilePropKey('flooded') ?? 'flooded';
    const drewFlood = drawBiusFrame(
      ctx,
      'props',
      floodKey,
      pt.x,
      pt.y + hh,
      boardScaleX,
      boardScaleY
    );
    if (!drewFlood) {
      ctx.save();
      fillDiamond(ctx, pt.x, pt.y + 1, tileW * 0.94, tileH * 0.94, 'rgba(14, 165, 233, 0.52)', '#0284C7', 1.4);
      const wave = Math.sin(animTime * 4 + tile.x) * 3 * scale;
      ctx.strokeStyle = '#BAE6FD';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(pt.x - 9 * scale + wave, pt.y + hh);
      ctx.lineTo(pt.x + 9 * scale + wave, pt.y + hh);
      ctx.stroke();
      ctx.restore();
    }
    drawCompactTileChip(
      ctx,
      pt.x,
      pt.y + hh + 9 * scale,
      'BJR',
      'rgba(12, 74, 110, 0.92)',
      '#E0F2FE',
      scale,
      '#38BDF8'
    );
  }

  // Cracked / Broken road & bridge state overlays
  if (tile.cracked) {
    // Keep bridge clearly readable as a bridge by overlaying fracture lines on top of the bridge deck
    if (!hasTerrainAtlas || tile.terrain === 'bridge') {
      ctx.save();
      ctx.strokeStyle = '#1C1917';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pt.x - 11 * scale, pt.y + hh - 2 * scale);
      ctx.lineTo(pt.x - 2 * scale, pt.y + hh + 3 * scale);
      ctx.lineTo(pt.x + 5 * scale, pt.y + hh - 3 * scale);
      ctx.lineTo(pt.x + 12 * scale, pt.y + hh + 2 * scale);
      ctx.stroke();
      ctx.restore();
    }
    drawCompactTileChip(
      ctx,
      pt.x,
      pt.y + hh + 9 * scale,
      'RTK',
      'rgba(120, 53, 15, 0.92)',
      '#FEF3C7',
      scale,
      '#F59E0B'
    );
  } else if (tile.broken) {
    if (!hasTerrainAtlas || tile.terrain === 'bridge') {
      ctx.save();
      fillDiamond(ctx, pt.x, pt.y + 4 * scale, tileW * 0.62, tileH * 0.62, '#0F172A', '#475569', 1.5);
      ctx.restore();
    }
    drawCompactTileChip(
      ctx,
      pt.x,
      pt.y + hh + 9 * scale,
      'PCH',
      'rgba(153, 27, 27, 0.94)',
      '#FEE2E2',
      scale,
      '#F87171'
    );
  }

  // Flat ground effect: Corrosive acid puddle (GERD)
  if ((tile.acidTurns ?? 0) > 0) {
    const acidKey = resolveTilePropKey('acidTurns') ?? 'acid';
    const drewAcid = drawBiusFrame(
      ctx,
      'props',
      acidKey,
      pt.x,
      pt.y + hh,
      boardScaleX,
      boardScaleY
    );
    if (!drewAcid) {
      ctx.save();
      fillDiamond(ctx, pt.x, pt.y + 2, tileW * 0.84, tileH * 0.84, 'rgba(163, 230, 53, 0.45)', '#65A30D', 1.5);
      ctx.restore();
    }
    drawCompactTileChip(
      ctx,
      pt.x,
      pt.y + hh + 9 * scale,
      `ASD·${tile.acidTurns}`,
      'rgba(54, 83, 20, 0.92)',
      '#ECFCCB',
      scale,
      '#A3E635'
    );
  }

  // Echo corridor marker (Tuberculosis) — retained game-drawn overlay
  if (tile.echoChain) {
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 114, 182, 0.68)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(pt.x - hw * 0.6, pt.y + hh);
    ctx.lineTo(pt.x + hw * 0.6, pt.y + hh);
    ctx.stroke();
    ctx.restore();
  }

  // Coordinated corridor stripes (Clerk Koordinasi) — retained game-drawn overlay
  if (tile.coordinated) {
    ctx.save();
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 1.9;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y + 3);
    ctx.lineTo(pt.x + hw - 5, pt.y + hh);
    ctx.lineTo(pt.x, pt.y + tileH - 3);
    ctx.lineTo(pt.x - hw + 5, pt.y + hh);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
}

function computeTileBuildingProjectedBounds(
  tile: TacticalTile,
  m: TacticalBoardMetrics
): ScreenBounds | null {
  if (!isBuildingTerrain(tile.terrain)) return null;
  const pt = tacticalGridToScreen(tile.x, tile.y, m);
  const { tileW, tileH, scale } = m;
  const hh = tileH * 0.5;
  const refSize = getBiusReferenceTileSize();
  const boardScaleX = tileW / refSize.w;
  const boardScaleY = tileH / refSize.h;
  const damageState = getBuildingDamageState(tile);
  const frameKey = `${tile.terrain}.${damageState}`;
  const frame = getBiusFrame('buildings', frameKey);
  if (frame && getBiusSheetImage('buildings')) {
    return computeBiusFrameContentBounds(frame, pt.x, pt.y + hh, boardScaleX, boardScaleY, false);
  }
  return {
    left: pt.x - tileW * 0.47,
    right: pt.x + tileW * 0.47,
    top: pt.y - 20 * scale,
    bottom: pt.y + tileH,
  };
}

function boundsOverlap(a: ScreenBounds, b: ScreenBounds, pad = 0): boolean {
  return (
    a.left <= b.right + pad &&
    a.right >= b.left - pad &&
    a.top <= b.bottom + pad &&
    a.bottom >= b.top - pad
  );
}

function drawTileStructure(
  ctx: CanvasRenderingContext2D,
  tile: TacticalTile,
  m: TacticalBoardMetrics,
  animTime: number,
  reducedMotion: boolean,
  buildingBoundsMap?: Map<string, ScreenBounds>,
  buildingAlpha = 1
): void {
  const pt = tacticalGridToScreen(tile.x, tile.y, m);
  const { tileW, tileH, scale } = m;
  const hh = tileH * 0.5;
  const refSize = getBiusReferenceTileSize();
  const boardScaleX = tileW / refSize.w;
  const boardScaleY = tileH / refSize.h;
  const collapsed = tile.buildingMaxHp !== undefined && (tile.buildingHp ?? 0) <= 0;

  let buildingBounds: ScreenBounds | null = null;

  if (isBuildingTerrain(tile.terrain)) {
    const damageState = getBuildingDamageState(tile);
    const frameKey = `${tile.terrain}.${damageState}`;
    ctx.save();
    if (buildingAlpha < 0.999) {
      ctx.globalAlpha *= buildingAlpha;
    }
    buildingBounds = drawBiusFrame(
      ctx,
      'buildings',
      frameKey,
      pt.x,
      pt.y + hh,
      boardScaleX,
      boardScaleY
    );

    if (!buildingBounds) {
      // Procedural building fallback while buildings atlas loads or on asset error
      if (tile.terrain === 'clinic_roof') {
        drawCorrugatedBlueRoof(
          ctx,
          pt.x,
          pt.y,
          tileW,
          tileH,
          20 * scale,
          '#A8C5BF',
          '#84A9A2',
          '#1D4E9E',
          '#4B80D6',
          collapsed,
          true
        );
      } else if (tile.terrain === 'hall_roof') {
        drawCorrugatedBlueRoof(
          ctx,
          pt.x,
          pt.y,
          tileW,
          tileH,
          18 * scale,
          '#DDD6C6',
          '#C2B9A5',
          '#2358A8',
          '#588DE0',
          collapsed,
          false
        );
      } else if (tile.terrain === 'market_roof') {
        drawCorrugatedBlueRoof(
          ctx,
          pt.x,
          pt.y,
          tileW,
          tileH,
          16 * scale,
          '#E6CCA8',
          '#C9AC84',
          '#1A6B78',
          '#3997A6',
          collapsed,
          false
        );
      } else if (tile.terrain === 'residential') {
        drawCorrugatedBlueRoof(
          ctx,
          pt.x,
          pt.y,
          tileW,
          tileH,
          15 * scale,
          '#E8DFD0',
          '#CEC2AF',
          '#A84A32',
          '#CE6B51',
          collapsed,
          false
        );
      } else if (tile.terrain === 'shophouse') {
        drawElevatedBox(
          ctx,
          pt.x,
          pt.y,
          tileW * 0.9,
          tileH * 0.9,
          22 * scale,
          '#B85D43',
          '#E8DCC5',
          '#CFC0A6',
          '#2B2622'
        );
      }
      buildingBounds = {
        left: pt.x - tileW * 0.47,
        right: pt.x + tileW * 0.47,
        top: pt.y - 20 * scale,
        bottom: pt.y + tileH,
      };
    }
    ctx.restore();

    if (buildingBoundsMap && buildingBounds) {
      buildingBoundsMap.set(tileKey(tile.x, tile.y), buildingBounds);
    }
  }

  // Pickup zone beacon prop (rendered behind standing actors in depth order)
  if (tile.terrain === 'pickup_zone') {
    drawBiusFrame(
      ctx,
      'props',
      'pickup_beacon',
      pt.x,
      pt.y + hh - 3 * scale,
      boardScaleX * 0.84,
      boardScaleY * 0.84
    );
  }

  // Building HP Pip Bar positioned from the building sprite's visible content bounds
  if (tile.buildingMaxHp && tile.buildingMaxHp > 0) {
    const hp = tile.buildingHp ?? 0;
    const maxHp = tile.buildingMaxHp;
    const pipW = Math.round(7 * scale);
    const gap = Math.round(2 * scale);
    const totalW = maxHp * pipW + (maxHp - 1) * gap;
    const startX = pt.x - totalW * 0.5;
    const barY = buildingBounds
      ? Math.round(buildingBounds.top - pipW - 4 * scale)
      : pt.y - 25 * scale;
    ctx.fillStyle = '#111827';
    ctx.fillRect(startX - 2, barY - 2, totalW + 4, pipW + 4);
    for (let i = 0; i < maxHp; i++) {
      ctx.fillStyle = i < hp ? '#34D399' : '#374151';
      ctx.fillRect(startX + i * (pipW + gap), barY, pipW, pipW);
      if (i >= hp) {
        ctx.strokeStyle = '#9CA3AF';
        ctx.lineWidth = 1;
        ctx.strokeRect(startX + i * (pipW + gap) + 0.5, barY + 0.5, pipW - 1, pipW - 1);
      }
    }
  }

  // Temporary Barrier (General Worker Baiki Laluan)
  if (tile.barrierHp > 0) {
    const propKey = resolveTilePropKey('barrierHp') ?? 'barrier';
    const b = drawBiusFrame(ctx, 'props', propKey, pt.x, pt.y + hh, boardScaleX, boardScaleY);
    if (!b) {
      drawElevatedBox(
        ctx,
        pt.x,
        pt.y + 1 * scale,
        tileW * 0.72,
        tileH * 0.72,
        10 * scale,
        '#EAB308',
        '#475569',
        '#334155',
        '#0F172A'
      );
    }
    const chipY = b ? b.top - 5 * scale : pt.y + hh - 9 * scale;
    drawCompactTileChip(ctx, pt.x, chipY, `▥${tile.barrierHp}`, '#0F172A', '#FDE047', scale, '#EAB308');
  }

  // Debris rubble
  if (tile.debris) {
    const propKey = resolveTilePropKey('debris') ?? 'debris';
    const b = drawBiusFrame(ctx, 'props', propKey, pt.x, pt.y + hh, boardScaleX, boardScaleY);
    if (!b) {
      ctx.save();
      ctx.fillStyle = '#57534E';
      ctx.strokeStyle = '#1C1917';
      ctx.lineWidth = 1.2;
      ctx.fillRect(pt.x - 10 * scale, pt.y + hh - 5 * scale, 9 * scale, 6 * scale);
      ctx.strokeRect(pt.x - 10 * scale, pt.y + hh - 5 * scale, 9 * scale, 6 * scale);
      ctx.fillStyle = '#78716C';
      ctx.fillRect(pt.x - 2 * scale, pt.y + hh - 8 * scale, 10 * scale, 7 * scale);
      ctx.strokeRect(pt.x - 2 * scale, pt.y + hh - 8 * scale, 10 * scale, 7 * scale);
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(pt.x - 6 * scale, pt.y + hh + 1 * scale, 12 * scale, 2.5 * scale);
      ctx.restore();
    }
  }

  // Fictional Swarm Marker (CD Dengue hazard)
  if (tile.swarm) {
    const bob = reducedMotion ? 0 : Math.sin(animTime * 5 + tile.x * 2 + tile.y) * 1.8 * scale;
    const propKey = resolveTilePropKey('swarm') ?? 'swarm';
    const b = drawBiusFrame(ctx, 'props', propKey, pt.x, pt.y + hh + bob, boardScaleX, boardScaleY);
    if (!b) {
      ctx.save();
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y + hh, 15 * scale, 7.5 * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      const offsets = [
        [-8, -7],
        [6, -9],
        [-2, -13],
        [9, -3],
        [-9, -1],
      ];
      for (let i = 0; i < offsets.length; i++) {
        const ox = offsets[i][0] * scale + Math.cos(animTime * 6 + i * 1.7) * 2.5 * scale;
        const oy = offsets[i][1] * scale + bob;
        ctx.fillStyle = '#111827';
        ctx.fillRect(Math.round(pt.x + ox), Math.round(pt.y + hh + oy), 3, 2);
        ctx.fillStyle = '#EF4444';
        ctx.fillRect(Math.round(pt.x + ox + 1), Math.round(pt.y + hh + oy - 1), 2, 1);
      }
      ctx.restore();
    }
    const chipY = b ? b.bottom + 2 * scale : pt.y + hh + 2.5 * scale;
    drawCompactTileChip(ctx, pt.x, chipY, 'SWM', 'rgba(127, 29, 29, 0.92)', '#FEF2F2', scale, '#F87171');
  }

  // Glucose Crystal Cache (Diabetes)
  if (tile.crystalCache) {
    const propKey = resolveTilePropKey('crystalCache') ?? 'crystal_cache';
    const b = drawBiusFrame(ctx, 'props', propKey, pt.x, pt.y + hh, boardScaleX, boardScaleY);
    if (!b) {
      drawElevatedBox(
        ctx,
        pt.x,
        pt.y + 1 * scale,
        tileW * 0.52,
        tileH * 0.52,
        14 * scale,
        '#FB7185',
        '#BE123C',
        '#881337',
        '#1F1016'
      );
    }
    const chipY = b ? b.top - 5 * scale : pt.y + hh - 11.5 * scale;
    drawCompactTileChip(ctx, pt.x, chipY, 'KRS', 'rgba(76, 5, 25, 0.92)', '#FFE4E6', scale, '#FB7185');
  }

  // Gout Crystal Wall (Gout)
  if (tile.crystalWall) {
    const propKey = resolveTilePropKey('crystalWall') ?? 'crystal_wall';
    const b = drawBiusFrame(ctx, 'props', propKey, pt.x, pt.y + hh, boardScaleX, boardScaleY);
    if (!b) {
      drawElevatedBox(
        ctx,
        pt.x,
        pt.y + 1 * scale,
        tileW * 0.72,
        tileH * 0.72,
        16 * scale,
        '#F87171',
        '#B91C1C',
        '#7F1D1D',
        '#1A0E12'
      );
    }
    const chipY = b ? b.top - 5 * scale : pt.y + hh - 13.5 * scale;
    drawCompactTileChip(ctx, pt.x, chipY, 'GOUT', 'rgba(69, 10, 10, 0.92)', '#FEE2E2', scale, '#F87171');
  }

  // CKD Tether Anchor (Chronic Kidney Disease)
  if (tile.tetherAnchor) {
    const propKey = resolveTilePropKey('tetherAnchor') ?? 'tether_anchor';
    const b = drawBiusFrame(ctx, 'props', propKey, pt.x, pt.y + hh, boardScaleX, boardScaleY);
    if (!b) {
      drawElevatedBox(
        ctx,
        pt.x,
        pt.y + 1 * scale,
        tileW * 0.48,
        tileH * 0.48,
        13 * scale,
        '#FBBF24',
        '#7C2D12',
        '#451A03',
        '#0F172A'
      );
    }
    const chipY = b ? b.top - 5 * scale : pt.y + hh - 11.5 * scale;
    drawCompactTileChip(ctx, pt.x, chipY, 'TMB', 'rgba(69, 26, 3, 0.92)', '#FEF3C7', scale, '#FBBF24');
  }

  // Hyperlipidaemia Plaque Serpent Segment
  if (tile.serpentSegment) {
    const propKey = resolveTilePropKey('serpentSegment') ?? 'serpent_segment';
    const b = drawBiusFrame(ctx, 'props', propKey, pt.x, pt.y + hh, boardScaleX, boardScaleY);
    if (!b) {
      drawElevatedBox(
        ctx,
        pt.x,
        pt.y + 2 * scale,
        tileW * 0.72,
        tileH * 0.72,
        11 * scale,
        '#FACC15',
        '#B45309',
        '#78350F',
        '#1C1917'
      );
    }
    const chipY = b ? b.top - 5 * scale : pt.y + hh - 7.8 * scale;
    drawCompactTileChip(ctx, pt.x, chipY, 'PLAK', 'rgba(69, 26, 3, 0.92)', '#FEF9C3', scale, '#FACC15');
  }

  // Asthma Smog Cloud Band
  if (tile.smog) {
    const drift = reducedMotion ? 0 : Math.sin(animTime * 2.2 + tile.x) * 1.5 * scale;
    const propKey = resolveTilePropKey('smog') ?? 'smog';
    const b = drawBiusFrame(ctx, 'props', propKey, pt.x + drift, pt.y + hh, boardScaleX, boardScaleY);
    if (!b) {
      ctx.save();
      ctx.fillStyle = 'rgba(71, 85, 105, 0.56)';
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y + hh - 6 * scale, 18 * scale, 9 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    const chipY = b ? b.top - 3 * scale : pt.y + hh - 6.5 * scale;
    drawCompactTileChip(ctx, pt.x, chipY, 'JRB', 'rgba(30, 41, 59, 0.92)', '#E2E8F0', scale, '#94A3B8');
  }

  // BIUS Shield overlay aligned to protected roof or ground
  if (tile.shielded) {
    const propKey = resolveTilePropKey('shielded') ?? 'shield';
    const shieldAnchorY = buildingBounds
      ? buildingBounds.top + (buildingBounds.bottom - buildingBounds.top) * 0.56
      : pt.y + hh;
    const b = drawBiusFrame(
      ctx,
      'props',
      propKey,
      pt.x,
      shieldAnchorY,
      boardScaleX,
      boardScaleY
    );
    if (!b) {
      ctx.save();
      fillDiamond(ctx, pt.x, pt.y + 1, tileW * 0.88, tileH * 0.88, 'rgba(56, 189, 248, 0.22)', '#38BDF8', 2);
      ctx.restore();
    }
    const shdY = b ? shieldAnchorY + 2 * scale : pt.y + 7 * scale;
    drawCompactTileChip(ctx, pt.x, shdY, 'SHD', 'rgba(3, 105, 161, 0.94)', '#E0F2FE', scale, '#7DD3FC');
  }
}

function drawDirectionArrowIso(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  dir: Direction,
  scale: number,
  color: string
): void {
  // Isometric screen-space unit vector for N, E, S, W
  const vec: Record<Direction, { vx: number; vy: number }> = {
    N: { vx: 0.89, vy: -0.45 },
    S: { vx: -0.89, vy: 0.45 },
    E: { vx: 0.89, vy: 0.45 },
    W: { vx: -0.89, vy: -0.45 },
  };
  const { vx, vy } = vec[dir];
  const len = 10 * scale;
  const tx = cx + vx * len;
  const ty = cy + vy * len;
  const fx = cx - vx * len * 0.6;
  const fy = cy - vy * len * 0.6;

  ctx.save();
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(fx, fy);
  ctx.lineTo(tx, ty);
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(fx, fy);
  ctx.lineTo(tx, ty);
  ctx.stroke();

  // Arrowhead
  const angle = Math.atan2(ty - fy, tx - fx);
  const head = 5 * scale;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.lineTo(tx - head * Math.cos(angle - 0.55), ty - head * Math.sin(angle - 0.55));
  ctx.lineTo(tx - head * Math.cos(angle + 0.55), ty - head * Math.sin(angle + 0.55));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawThreatGroundLayer(
  ctx: CanvasRenderingContext2D,
  op: TacticalOperationState,
  forecast: TacticalForecast,
  m: TacticalBoardMetrics,
  animTime: number
): void {
  const { tileW, tileH, scale } = m;
  const hw = tileW * 0.5;
  const hh = tileH * 0.5;

  for (const [key, info] of Object.entries(forecast.threatMap)) {
    const [xs, ys] = key.split(',');
    const x = Number(xs);
    const y = Number(ys);
    const pt = tacticalGridToScreen(x, y, m);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y + 1);
    ctx.lineTo(pt.x + hw - 2, pt.y + hh);
    ctx.lineTo(pt.x, pt.y + tileH - 1);
    ctx.lineTo(pt.x - hw + 2, pt.y + hh);
    ctx.closePath();

    const isMitigated = info.blocked || info.shielded || (info.maxDamage === 0 && !info.spreadsSwarm);
    ctx.fillStyle = isMitigated
      ? 'rgba(56, 189, 248, 0.18)'
      : info.spreadsSwarm && info.maxDamage === 0
        ? 'rgba(234, 179, 8, 0.28)'
        : 'rgba(220, 38, 38, 0.28)';
    ctx.fill();
    ctx.clip();

    // Diagonal hatch lines (non-color-only threat signal)
    ctx.strokeStyle = isMitigated
      ? 'rgba(125, 211, 252, 0.58)'
      : info.spreadsSwarm && info.maxDamage === 0
        ? 'rgba(250, 204, 21, 0.72)'
        : 'rgba(248, 113, 113, 0.78)';
    ctx.lineWidth = 1.6;
    const step = Math.max(6, Math.round(7 * scale));
    const phase = (animTime * 10) % step;
    for (let lx = pt.x - hw - tileH; lx <= pt.x + hw + tileH; lx += step) {
      ctx.beginPath();
      ctx.moveTo(lx + phase, pt.y);
      ctx.lineTo(lx + phase + tileH, pt.y + tileH);
      ctx.stroke();
    }
    ctx.restore();

    // Crisp outer diamond outline
    ctx.save();
    ctx.strokeStyle = isMitigated ? '#38BDF8' : '#EF4444';
    ctx.lineWidth = isMitigated ? 1.5 : 2;
    if (isMitigated) ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y + 1);
    ctx.lineTo(pt.x + hw - 2, pt.y + hh);
    ctx.lineTo(pt.x, pt.y + tileH - 1);
    ctx.lineTo(pt.x - hw + 2, pt.y + hh);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  // Explicitly mark tiles of the 2x2 Kaiju footprint with crisp dashed outlines
  const kTiles = getKaijuOccupiedTiles(op);
  for (const kt of kTiles) {
    const pt = tacticalGridToScreen(kt.x, kt.y, m);
    ctx.save();
    fillDiamond(ctx, pt.x, pt.y + 1, tileW * 0.94, tileH * 0.94, 'rgba(239, 68, 68, 0.18)');
    ctx.strokeStyle = '#F97316';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y + 1);
    ctx.lineTo(pt.x + hw - 2, pt.y + hh);
    ctx.lineTo(pt.x, pt.y + tileH - 1);
    ctx.lineTo(pt.x - hw + 2, pt.y + hh);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Foreground pass for attack order/damage badges and directional push arrows so tall roofs
 * or tile props never obscure critical tactical telegraphs.
 */
function drawThreatForegroundBadges(
  ctx: CanvasRenderingContext2D,
  op: TacticalOperationState,
  forecast: TacticalForecast,
  m: TacticalBoardMetrics,
  buildingBoundsMap: Map<string, ScreenBounds>
): void {
  const { tileH, scale } = m;
  const hh = tileH * 0.5;

  for (const [key, info] of Object.entries(forecast.threatMap)) {
    const [xs, ys] = key.split(',');
    const x = Number(xs);
    const y = Number(ys);
    const pt = tacticalGridToScreen(x, y, m);
    const tile = getTacticalTile(op, x, y);
    const isMitigated = info.blocked || info.shielded || (info.maxDamage === 0 && !info.spreadsSwarm);
    const bBounds = buildingBoundsMap.get(key);

    // Directional wave/push arrow (rotated into current board view)
    if (info.pushDir) {
      const arrowY = bBounds ? bBounds.bottom - 5 * scale : pt.y + hh + 3 * scale;
      drawDirectionArrowIso(
        ctx,
        pt.x,
        arrowY,
        rotateDirectionClockwise(info.pushDir, m.rotation),
        scale,
        isMitigated ? '#7DD3FC' : '#FDE047'
      );
    }

    // Order number badge + anchor glyph (⚓ tile-anchored vs ⇄ kaiju-linked) + damage readout
    const orderLabel = info.orders.join(',');
    const anchorGlyph = info.anchorTypes.includes('tile_anchored') ? '⚓' : '⇄';
    const badgeText = isMitigated
      ? `${orderLabel}·BLOK`
      : info.spreadsSwarm && info.maxDamage === 0
        ? `${orderLabel}${anchorGlyph}+SWM`
        : `${orderLabel}${anchorGlyph}-${info.maxDamage}`;

    const bw = Math.max(30, badgeText.length * 5.6) * scale;
    const bh = 12 * scale;
    const bx = pt.x - bw * 0.5;
    // On building tiles, place cleanly over the lower front facade so HP pips above the roof stay clear
    const by = bBounds
      ? tile?.shielded
        ? bBounds.bottom - bh - 12 * scale
        : bBounds.bottom - bh - 5 * scale
      : pt.y + hh - 13 * scale;

    ctx.save();
    ctx.fillStyle = isMitigated ? 'rgba(12, 74, 110, 0.94)' : 'rgba(127, 29, 29, 0.94)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = isMitigated ? '#7DD3FC' : '#FCA5A5';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold ${Math.max(8, Math.round(8.2 * scale))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, pt.x, by + bh * 0.52);
    ctx.restore();
  }
}

function resolveStaffRenderState(
  unit: TacticalUnit,
  anim: ActiveStaffAnim | undefined,
  defaultFacing: IsoFacing,
  animTime: number,
  reducedMotion: boolean,
  skipAnim: boolean
): { gx: number; gy: number; facing: IsoFacing; mode: 'idle' | 'walk' | 'action'; stepPhase: number } {
  if (!reducedMotion && !skipAnim && anim) {
    if (anim.kind === 'move' && anim.path.length >= 2) {
      const steps = anim.path.length - 1;
      const totalDur = steps * STAFF_STEP_DURATION_SEC;
      const elapsed = Math.max(0, animTime - anim.startTime);
      if (elapsed < totalDur) {
        const segFloat = elapsed / STAFF_STEP_DURATION_SEC;
        const segIdx = Math.min(steps - 1, Math.floor(segFloat));
        const frac = segFloat - segIdx;
        const a = anim.path[segIdx];
        const b = anim.path[segIdx + 1];
        return {
          gx: a.x + (b.x - a.x) * frac,
          gy: a.y + (b.y - a.y) * frac,
          facing: deltaToIsoFacing(b.x - a.x, b.y - a.y, anim.facing),
          mode: 'walk',
          stepPhase: Math.floor(segFloat * 2) % 2,
        };
      }
    } else if (anim.kind === 'action') {
      const elapsed = Math.max(0, animTime - anim.startTime);
      if (elapsed < STAFF_ACTION_DURATION_SEC) {
        return {
          gx: unit.x,
          gy: unit.y,
          facing: anim.facing,
          mode: 'action',
          stepPhase: 0,
        };
      }
    }
  }
  return {
    gx: unit.x,
    gy: unit.y,
    facing: defaultFacing,
    mode: 'idle',
    stepPhase: 0,
  };
}

function drawTacticalUnit(
  ctx: CanvasRenderingContext2D,
  unit: TacticalUnit,
  m: TacticalBoardMetrics,
  selected: boolean,
  animTime: number,
  reducedMotion: boolean,
  renderState: { gx: number; gy: number; facing: IsoFacing; mode: 'idle' | 'walk' | 'action'; stepPhase: number }
): void {
  if (unit.hp <= 0) return;
  const pt = tacticalGridToScreen(renderState.gx, renderState.gy, m);
  const { scale, tileW, tileH } = m;
  const hh = tileH * 0.5;
  const refSize = getBiusReferenceTileSize();
  // Staff body proportions use the horizontal tile scale on both axes
  const charScale = tileW / refSize.w;

  const roleKey = resolveStaffRoleKey(unit.role);
  const displayFacing = rotateIsoFacing(renderState.facing, m.rotation);
  const pose = resolveStaffPose(displayFacing, renderState.mode, renderState.stepPhase);
  const frameKey = `${roleKey}.${pose.frameSuffix}`;
  const hasAtlas = Boolean(getBiusSheetImage('staff') && getBiusFrame('staff', frameKey));

  const bob =
    reducedMotion || renderState.mode === 'action'
      ? 0
      : renderState.mode === 'walk'
        ? Math.abs(Math.sin(animTime * 14 + unit.x)) * (hasAtlas ? 1.4 : 2.2) * scale
        : hasAtlas
          ? 0
          : Math.sin(animTime * 3.8 + unit.x + unit.y) * 1.2 * scale;

  // Selection ring under feet
  if (selected) {
    ctx.save();
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y + hh + 2 * scale, 16 * scale, 8 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
  ctx.beginPath();
  ctx.ellipse(pt.x, pt.y + hh + 2 * scale, 11 * scale, 5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  const bounds = drawBiusFrame(
    ctx,
    'staff',
    frameKey,
    pt.x,
    pt.y + hh - bob,
    charScale,
    charScale,
    pose.mirrorX
  );

  let spriteTopY: number;
  let spriteMidY: number;
  if (bounds) {
    spriteTopY = bounds.top;
    spriteMidY = (bounds.top + bounds.bottom) * 0.5;
  } else {
    // Procedural unit fallback while staff atlas loads or on asset error
    const sprite = getCachedSprite(`unit_${unit.role}`, UNIT_PIXEL_GRID, ROLE_PALETTES[unit.role]);
    const drawW = Math.round(sprite.width * 1.95 * scale);
    const drawH = Math.round(sprite.height * 1.95 * scale);
    const sy = Math.round(pt.y + hh - drawH + 5 * scale + bob);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sprite, Math.round(pt.x - drawW * 0.5), sy, drawW, drawH);
    ctx.restore();
    spriteTopY = sy;
    spriteMidY = sy + drawH * 0.5;
  }

  // Defensive charge ring (Pharmacist Bekalan Sokongan)
  if (unit.defensiveCharge) {
    ctx.save();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(pt.x, spriteMidY, 14 * scale, 17 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Compact HP pips + Action Ready dots positioned from visible sprite top
  const pipW = Math.round(5 * scale);
  const topY = Math.round(spriteTopY - pipW - 4 * scale);
  const totalHpW = unit.maxHp * (pipW + 2) - 2;
  const hpStartX = pt.x - totalHpW * 0.5;
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(hpStartX - 2, topY - 2, totalHpW + 4, pipW + 4);
  for (let i = 0; i < unit.maxHp; i++) {
    ctx.fillStyle = i < unit.hp ? '#34D399' : '#475569';
    ctx.fillRect(hpStartX + i * (pipW + 2), topY, pipW, pipW);
  }

  // Move / Action pips (G = Gerak ready, T = Tindakan ready)
  const statusStr = `${unit.movedThisRound ? '·' : 'G'}${unit.actedThisRound ? '·' : 'T'}`;
  ctx.save();
  ctx.fillStyle = unit.movedThisRound && unit.actedThisRound ? '#94A3B8' : '#FEF08A';
  ctx.font = `bold ${Math.max(8, Math.round(8.5 * scale))}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(statusStr, pt.x, topY - 4 * scale);
  ctx.restore();
}

function drawTacticalCivilian(
  ctx: CanvasRenderingContext2D,
  civ: TacticalCivilian,
  idx: number,
  m: TacticalBoardMetrics,
  animTime: number,
  reducedMotion: boolean,
  skipAnim: boolean,
  activeWalk?: ActiveCivilianWalk,
  idleFacing?: IsoFacing
): void {
  const spec = resolveCivilianRenderSpec(civ, m, {
    idx,
    activeWalk,
    animTime,
    reducedMotion,
    skipAnim,
    idleFacing,
  });
  if (!activeWalk && (civ.evacuated || civ.hp <= 0)) return;
  if (spec.alpha <= 0.02) return;

  const pt = tacticalGridToScreen(spec.gx, spec.gy, m);
  const { scale, tileH } = m;
  const hh = tileH * 0.5;

  ctx.save();
  ctx.globalAlpha = spec.alpha;

  // Ground shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
  ctx.beginPath();
  ctx.ellipse(pt.x, pt.y + hh + 2 * scale, 9 * scale, 4 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  const drawnBounds = drawBiusFrame(
    ctx,
    'civilians',
    spec.frameKey,
    spec.anchorX,
    spec.anchorY,
    spec.charScale,
    spec.charScale,
    spec.mirrorX
  );

  if (!drawnBounds) {
    // Procedural civilian fallback while civilians atlas loads or on asset error
    const sprite = getCachedSprite(
      `civ_${idx % 4}`,
      CIVILIAN_PIXEL_GRID,
      CIVILIAN_PALETTES[idx % 4]
    );
    const drawW = Math.round(sprite.width * 1.85 * scale);
    const drawH = Math.round(sprite.height * 1.85 * scale);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      sprite,
      Math.round(pt.x - drawW * 0.5),
      Math.round(pt.y + hh - drawH + 5 * scale - spec.bob),
      drawW,
      drawH
    );
    ctx.restore();
  }

  // Crisp "W1·2" or "SELAMAT!" rescue marker above visible sprite top
  const badgeCenterY = spec.badgeTop + 5 * scale;
  if (spec.safeBadge) {
    const bw = 44 * scale;
    const bh = 11 * scale;
    ctx.fillStyle = '#065F46';
    ctx.fillRect(pt.x - bw * 0.5, badgeCenterY - bh * 0.5, bw, bh);
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 1;
    ctx.strokeRect(pt.x - bw * 0.5, badgeCenterY - bh * 0.5, bw, bh);
    ctx.fillStyle = '#ECFDF5';
    ctx.font = `bold ${Math.max(7, Math.round(7.5 * scale))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SELAMAT!', pt.x, badgeCenterY + 0.3);
  } else {
    const bw = 26 * scale;
    const bh = 10 * scale;
    ctx.fillStyle = '#B45309';
    ctx.fillRect(pt.x - bw * 0.5, badgeCenterY - bh * 0.5, bw, bh);
    ctx.strokeStyle = '#FCD34D';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(pt.x - bw * 0.5, badgeCenterY - bh * 0.5, bw, bh);
    ctx.fillStyle = '#FEF3C7';
    ctx.font = `bold ${Math.max(7, Math.round(7.5 * scale))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`W${idx + 1}·${civ.hp}`, pt.x, badgeCenterY + 0.3);
  }
  ctx.restore();
}

function drawTacticalKaiju(
  ctx: CanvasRenderingContext2D,
  op: TacticalOperationState,
  m: TacticalBoardMetrics,
  opts: TacticalRenderOptions
): void {
  const { kaiju } = op;
  const { scale, tileH } = m;
  const reducedMotion = Boolean(opts.reducedMotion);
  // Anchor center of logical 2x2 footprint — frame changes NEVER shift logical tile footprint!
  const center = tacticalGridToScreen(kaiju.x + 0.5, kaiju.y + 0.5, m);
  const footY = center.y + tileH - 2 * scale;

  // Draw visible pull / tether lines linking Diabetes caches or CKD anchors directly to the monster!
  for (const tile of op.tiles) {
    if (!tile.crystalCache && !tile.tetherAnchor) continue;
    const tPt = tacticalGridToScreen(tile.x, tile.y, m);
    ctx.save();
    ctx.strokeStyle = tile.crystalCache ? 'rgba(251, 113, 133, 0.85)' : 'rgba(251, 191, 36, 0.85)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(tPt.x, tPt.y + tileH * 0.5 - 6 * scale);
    ctx.lineTo(center.x, footY - 24 * scale);
    ctx.stroke();
    ctx.restore();
  }

  // Heavy ground shadow spanning the 2x2 footprint
  ctx.fillStyle = op.kaijuDefeated ? 'rgba(10, 14, 22, 0.28)' : 'rgba(10, 14, 22, 0.5)';
  ctx.beginPath();
  ctx.ellipse(center.x, footY, 38 * scale, 18 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  const playback = opts.monsterPlayback ?? {
    lastHandledSeq: 0,
    activeEventKind: null,
    eventStartTime: 0,
  };
  const resolved = resolveMonsterAnimFrame(op, playback, opts.animTime, {
    threatHighlighted: opts.threatHighlighted,
    reducedMotion,
    skipAnim: opts.skipAnim,
    forcedFrameIndex: opts.forcedMonsterFrame,
  });

  const manifestEntry = MONSTER_SPRITE_MANIFEST[kaiju.id];
  const sheetImg = getMonsterSpriteSheetImage(kaiju.id);
  let labelTopY = footY - 108 * scale;

  if (manifestEntry && sheetImg) {
    const frame = manifestEntry.frames[resolved.frameIndex];
    // Normalise draw scale from nominalHeight so all 12 monsters have commanding, balanced 2x2 stature!
    const targetNominalPx = 114 * scale;
    const spriteScale = targetNominalPx / Math.max(120, manifestEntry.nominalHeight);
    const drawW = Math.round(frame.w * spriteScale);
    const drawH = Math.round(frame.h * spriteScale);
    const anchorScaledX = Math.round(frame.anchorX * spriteScale);
    const anchorScaledY = Math.round(frame.anchorY * spriteScale);

    // Subtle hover only for flying idle insects (zero shift during attack/hit/defeat!)
    const isHovering =
      (kaiju.id === 'dengue' || kaiju.id === 'asthma' || kaiju.id === 'tuberculosis') &&
      resolved.phase === 'idle' &&
      !reducedMotion;
    const hoverOffset = isHovering ? Math.sin(opts.animTime * 3.6) * 2.5 * scale : 0;
    const recoilX = resolved.recoilOffsetPx * scale;

    // Mirror horizontally ONLY when screen-facing W or N while preserving ground-anchor pivot!
    const displayFacing = rotateDirectionClockwise(kaiju.facing, m.rotation);
    const flipX = displayFacing === 'W' || displayFacing === 'N';

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(center.x + recoilX), Math.round(footY + hoverOffset));
    if (flipX) {
      ctx.scale(-1, 1);
    }
    ctx.drawImage(
      sheetImg,
      frame.x,
      frame.y,
      frame.w,
      frame.h,
      -anchorScaledX,
      -anchorScaledY,
      drawW,
      drawH
    );
    ctx.restore();

    // Subtle crisp attack-release shock ring on ground when releasing an uncancelled attack!
    if (resolved.phase === 'release' && resolved.releaseFlash > 0.05 && !reducedMotion) {
      ctx.save();
      ctx.strokeStyle = `rgba(249, 115, 22, ${resolved.releaseFlash * 0.85})`;
      ctx.lineWidth = 2.5;
      const rad = (24 + (1 - resolved.releaseFlash) * 28) * scale;
      ctx.beginPath();
      ctx.ellipse(center.x, footY, rad, rad * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    labelTopY = footY - anchorScaledY - 12 * scale;
  } else {
    // Immediate pixel-art fallback while PNG sheet loads
    const sprite =
      kaiju.category === 'NCD'
        ? getCachedSprite('kaiju_pressure_brute', PRESSURE_BRUTE_GRID, PRESSURE_BRUTE_PALETTE)
        : getCachedSprite('kaiju_mosquito_king', MOSQUITO_KING_GRID, MOSQUITO_KING_PALETTE);
    const drawW = Math.round(sprite.width * 3.1 * scale);
    const drawH = Math.round(sprite.height * 3.1 * scale);
    const sx = Math.round(center.x - drawW * 0.5);
    const sy = Math.round(footY - drawH + 8 * scale);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sprite, sx, sy, drawW, drawH);
    ctx.restore();
    labelTopY = sy - 14 * scale;
  }

  // Authoritative ground facing indicator (rotated into current view, never mirrored!)
  if (!op.kaijuDefeated) {
    drawDirectionArrowIso(
      ctx,
      center.x,
      footY + 6 * scale,
      rotateDirectionClockwise(kaiju.facing, m.rotation),
      scale * 1.15,
      kaiju.category === 'CD' ? '#EF4444' : '#F97316'
    );
  }

  // Crisp top nameplate readout
  const shortTitle = kaiju.name.split('·')[0].trim().toUpperCase();
  const badgeText = op.kaijuDefeated
    ? `${shortTitle} · TEWAS`
    : kaiju.category === 'NCD'
      ? `${shortTitle} · ${kaiju.pressureGauge}%`
      : shortTitle;
  ctx.save();
  ctx.font = `bold ${Math.max(8, Math.round(8.2 * scale))}px monospace`;
  const boxW = Math.max(88 * scale, ctx.measureText(badgeText).width + 14 * scale);
  const boxH = 13 * scale;
  const by = Math.max(12, labelTopY);
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(center.x - boxW * 0.5, by, boxW, boxH);
  ctx.strokeStyle = op.kaijuDefeated ? '#34D399' : kaiju.category === 'CD' ? '#EF4444' : '#F97316';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(center.x - boxW * 0.5, by, boxW, boxH);
  ctx.fillStyle = op.kaijuDefeated ? '#A7F3D0' : '#FEF3C7';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, center.x, by + boxH * 0.52);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Main Elevated Pixel-Art Tactical Board Renderer
// ---------------------------------------------------------------------------

function getDecorativeEdgePropKey(
  op: TacticalOperationState,
  tile: TacticalTile,
  occupiedKeys: Set<string>,
  routeKeys: Set<string>,
  targetKeys: Set<string>,
  threatKeys: Set<string>
): string | null {
  if (tile.terrain !== 'road' && tile.terrain !== 'walkway') return null;
  if (
    tile.debris ||
    tile.barrierHp > 0 ||
    tile.swarm ||
    tile.flooded ||
    tile.smog ||
    tile.cracked ||
    tile.broken ||
    tile.lowGround ||
    tile.crystalWall ||
    tile.crystalCache ||
    tile.tetherAnchor ||
    tile.serpentSegment ||
    (tile.acidTurns ?? 0) > 0 ||
    tile.shielded ||
    tile.coordinated ||
    tile.echoChain
  ) {
    return null;
  }

  const k = tileKey(tile.x, tile.y);
  if (occupiedKeys.has(k) || routeKeys.has(k) || targetKeys.has(k) || threatKeys.has(k)) {
    return null;
  }

  // Sparing, deterministic Bandar Kangar perimeter props well clear of gameplay lanes
  if (tile.x === 0 && tile.y === 0) return 'street_lamp';
  if (tile.x === op.width - 1 && tile.y === 0) return 'utility_cabinet';
  if (tile.x === 0 && tile.y === op.height - 1) return 'planter';
  if (tile.x === op.width - 1 && tile.y === op.height - 1) return 'street_lamp';
  if (
    tile.x === 0 &&
    tile.y === 2 &&
    getTacticalTile(op, 1, 2)?.terrain === 'market_roof'
  ) {
    return 'market_crates';
  }
  return null;
}

function getLandmarkGroupBounds(
  op: TacticalOperationState,
  terrain: TacticalTile['terrain'],
  buildingBoundsMap: Map<string, ScreenBounds>
): ScreenBounds | null {
  let merged: ScreenBounds | null = null;
  for (const tile of op.tiles) {
    if (tile.terrain !== terrain) continue;
    const b = buildingBoundsMap.get(tileKey(tile.x, tile.y));
    if (!b) continue;
    if (!merged) {
      merged = { ...b };
    } else {
      merged.left = Math.min(merged.left, b.left);
      merged.right = Math.max(merged.right, b.right);
      merged.top = Math.min(merged.top, b.top);
      merged.bottom = Math.max(merged.bottom, b.bottom);
    }
  }
  return merged;
}

export function renderTacticalBoard(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  op: TacticalOperationState,
  opts: TacticalRenderOptions
): void {
  const m = getTacticalBoardMetrics(canvasW, canvasH, op.width, op.height, opts.camera);
  const { tileW, tileH, scale } = m;
  const hh = tileH * 0.5;
  const refSize = getBiusReferenceTileSize();
  const boardScaleX = tileW / refSize.w;
  const boardScaleY = tileH / refSize.h;
  const reducedMotion = Boolean(opts.reducedMotion);
  const skipAnim = Boolean(opts.skipAnim);

  // 1. Quiet Bandar Kangar dusk backdrop (cover fit), with procedural dusk fallback while loading
  if (!drawBiusBackdrop(ctx, canvasW, canvasH)) {
    const bg = ctx.createLinearGradient(0, 0, 0, canvasH);
    bg.addColorStop(0, '#111E2D');
    bg.addColorStop(0.55, '#192C40');
    bg.addColorStop(1, '#101B27');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvasW, canvasH);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx < canvasW; gx += 40) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, canvasH);
      ctx.stroke();
    }
  }

  // 2. Elevated 3D concrete/earth slab skirt along the screen-space south-west and south-east edges
  const slabDepth = Math.round(22 * scale);
  const swCorner = rotatedGridToScreen(0, m.rotH, m);
  const southCorner = rotatedGridToScreen(m.rotW, m.rotH, m);
  const seCorner = rotatedGridToScreen(m.rotW, 0, m);

  // Drop shadow beneath floating board
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.moveTo(swCorner.x, swCorner.y + slabDepth + 8);
  ctx.lineTo(southCorner.x, southCorner.y + slabDepth + 12);
  ctx.lineTo(seCorner.x, seCorner.y + slabDepth + 8);
  ctx.lineTo(southCorner.x, southCorner.y - 4);
  ctx.closePath();
  ctx.fill();

  // Left concrete strata skirt
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(swCorner.x, swCorner.y);
  ctx.lineTo(southCorner.x, southCorner.y);
  ctx.lineTo(southCorner.x, southCorner.y + slabDepth);
  ctx.lineTo(swCorner.x, swCorner.y + slabDepth);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Right concrete strata skirt
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.moveTo(southCorner.x, southCorner.y);
  ctx.lineTo(seCorner.x, seCorner.y);
  ctx.lineTo(seCorner.x, seCorner.y + slabDepth);
  ctx.lineTo(southCorner.x, southCorner.y + slabDepth);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 3. Base terrain & flat ground-effect layer (strictly back-to-front in rotated view)
  for (let ry = 0; ry < m.rotH; ry++) {
    for (let rx = 0; rx < m.rotW; rx++) {
      const { x, y } = rotatedToLogicalGrid(rx, ry, op.width, op.height, m.rotation);
      const tile = getTacticalTile(op, x, y);
      if (tile) drawTileBase(ctx, op, tile, m, opts.animTime);
    }
  }

  // 4. Reachable Move / Valid Action Target Highlights
  const moveSet = new Set(opts.reachableMoveTiles.map((p) => tileKey(p.x, p.y)));
  const actSet = new Set(opts.validActionTargets.map((p) => tileKey(p.x, p.y)));

  for (let y = 0; y < op.height; y++) {
    for (let x = 0; x < op.width; x++) {
      const k = tileKey(x, y);
      const isMove = opts.actionMode === 'move' && moveSet.has(k);
      const isAct = opts.actionMode === 'action' && actSet.has(k);
      if (!isMove && !isAct) continue;

      const pt = tacticalGridToScreen(x, y, m);
      if (isMove) {
        fillDiamond(ctx, pt.x, pt.y + 1, tileW * 0.9, tileH * 0.9, 'rgba(56, 189, 248, 0.28)', '#38BDF8', 1.8);
        ctx.fillStyle = '#E0F2FE';
        ctx.fillRect(pt.x - 2, pt.y + hh - 2, 4, 4);
      } else if (isAct) {
        fillDiamond(ctx, pt.x, pt.y + 1, tileW * 0.9, tileH * 0.9, 'rgba(250, 204, 21, 0.32)', '#FACC15', 2);
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(pt.x - 5 * scale, pt.y + hh);
        ctx.lineTo(pt.x + 5 * scale, pt.y + hh);
        ctx.moveTo(pt.x, pt.y + hh - 3 * scale);
        ctx.lineTo(pt.x, pt.y + hh + 3 * scale);
        ctx.stroke();
      }
    }
  }

  // 5. Threat ground hatching + 2x2 Kaiju ground footprint outline (beneath tall art)
  drawThreatGroundLayer(ctx, op, opts.forecast, m, opts.animTime);

  // 5b. Live Planned Evacuation Routes (shortest-path preview beneath sprites)
  const selectedUnitObj = op.units.find((u) => u.id === opts.selectedUnitId) ?? null;
  const isNurseEscortMode =
    selectedUnitObj?.role === 'nurse' &&
    opts.actionMode === 'action' &&
    !selectedUnitObj.actedThisRound;

  const routeKeys = new Set<string>();
  const blockedRouteMarkers: Array<{ x: number; y: number; focused: boolean }> = [];

  if (!isNcdOperation(op) || op.operationId === 'op_tutorial_bius') {
    ctx.save();
    for (const civ of op.civilians) {
      if (civ.evacuated || civ.hp <= 0) continue;
      const plan = opts.forecast.civilianRoutes?.[civ.id];
      if (!plan) continue;
      const isFocused =
        (opts.hoveredTile && opts.hoveredTile.x === civ.x && opts.hoveredTile.y === civ.y) ||
        isNurseEscortMode;

      if (plan.reachable && plan.path.length >= 2) {
        for (const p of plan.path) routeKeys.add(tileKey(p.x, p.y));

        ctx.strokeStyle = isFocused ? '#34D399' : 'rgba(52, 211, 153, 0.78)';
        ctx.lineWidth = Math.max(2, (isFocused ? 3.2 : 2.3) * scale);
        ctx.setLineDash([6 * scale, 4 * scale]);
        ctx.beginPath();
        plan.path.forEach((ptGrid, i) => {
          const sp = tacticalGridToScreen(ptGrid.x, ptGrid.y, m);
          if (i === 0) ctx.moveTo(sp.x, sp.y + hh);
          else ctx.lineTo(sp.x, sp.y + hh);
        });
        ctx.stroke();
        ctx.setLineDash([]);

        const previewSteps = isNurseEscortMode ? 2 : 1;
        for (let i = 1; i < plan.path.length; i++) {
          const sp = tacticalGridToScreen(plan.path[i].x, plan.path[i].y, m);
          const isImmediate = i <= previewSteps;
          ctx.fillStyle = isImmediate ? '#6EE7B7' : 'rgba(52, 211, 153, 0.72)';
          ctx.beginPath();
          ctx.arc(sp.x, sp.y + hh, (isImmediate ? 3.8 : 2.6) * scale, 0, Math.PI * 2);
          ctx.fill();
        }

        const prevGrid = plan.path[plan.path.length - 2];
        const endGrid = plan.path[plan.path.length - 1];
        const endSp = tacticalGridToScreen(endGrid.x, endGrid.y, m);
        const dx = endGrid.x - prevGrid.x;
        const dy = endGrid.y - prevGrid.y;
        const endDir: Direction = dx > 0 ? 'E' : dx < 0 ? 'W' : dy > 0 ? 'S' : 'N';
        drawDirectionArrowIso(
          ctx,
          endSp.x,
          endSp.y + hh - 2 * scale,
          rotateDirectionClockwise(endDir, m.rotation),
          scale,
          '#34D399'
        );
      } else if (!plan.reachable && plan.blockedAt) {
        routeKeys.add(tileKey(plan.blockedAt.x, plan.blockedAt.y));
        const startSp = tacticalGridToScreen(civ.x, civ.y, m);
        const blkSp = tacticalGridToScreen(plan.blockedAt.x, plan.blockedAt.y, m);
        ctx.strokeStyle = isFocused ? '#F87171' : 'rgba(248, 113, 113, 0.78)';
        ctx.lineWidth = Math.max(1.8, 2.2 * scale);
        ctx.setLineDash([4 * scale, 4 * scale]);
        ctx.beginPath();
        ctx.moveTo(startSp.x, startSp.y + hh);
        ctx.lineTo(blkSp.x, blkSp.y + hh);
        ctx.stroke();
        ctx.setLineDash([]);
        blockedRouteMarkers.push({
          x: plan.blockedAt.x,
          y: plan.blockedAt.y,
          focused: Boolean(isFocused),
        });
      }
    }
    ctx.restore();
  }

  // 6. Hovered tile crisp highlight
  if (opts.hoveredTile) {
    const pt = tacticalGridToScreen(opts.hoveredTile.x, opts.hoveredTile.y, m);
    fillDiamond(ctx, pt.x, pt.y, tileW, tileH, 'rgba(255, 255, 255, 0.14)', '#F8FAFC', 2.2);
  }

  // Collect occupied & targeted tile sets so sparing decorative edge props never collide with gameplay
  const occupiedKeys = new Set<string>();
  for (const u of op.units) {
    if (u.hp > 0) occupiedKeys.add(tileKey(u.x, u.y));
  }
  for (const c of op.civilians) {
    if (!c.evacuated && c.hp > 0) occupiedKeys.add(tileKey(c.x, c.y));
  }
  for (const kt of getKaijuOccupiedTiles(op)) {
    occupiedKeys.add(tileKey(kt.x, kt.y));
  }
  const targetKeys = new Set<string>([...moveSet, ...actSet]);
  const threatKeys = new Set<string>(Object.keys(opts.forecast.threatMap));

  // Tutorial Round 2 hidden rubble detection: fade foreground shophouses covering (7,6)
  const tutorialR2DebrisTile =
    op.operationId === 'op_tutorial_bius' && op.round === 2
      ? getTacticalTile(op, 7, 6)
      : null;
  const showTutorialR2RubbleFocus = Boolean(tutorialR2DebrisTile?.debris);
  const rubbleFocusPt = showTutorialR2RubbleFocus ? tacticalGridToScreen(7, 6, m) : null;
  const rubbleFocusDepth = showTutorialR2RubbleFocus ? getRotatedDepth(7, 6, m) : -Infinity;
  const rubbleFocusBox: ScreenBounds | null = rubbleFocusPt
    ? {
        left: rubbleFocusPt.x - tileW * 0.48,
        right: rubbleFocusPt.x + tileW * 0.48,
        top: rubbleFocusPt.y - 10 * scale,
        bottom: rubbleFocusPt.y + tileH,
      }
    : null;
  const fadedShophouseKeys = new Set<string>();
  const overlappingRubbleBuildingTops: number[] = [];

  if (showTutorialR2RubbleFocus && rubbleFocusBox) {
    for (const tile of op.tiles) {
      if (tile.terrain !== 'shophouse') continue;
      if (getRotatedDepth(tile.x, tile.y, m) <= rubbleFocusDepth) continue;
      const projBounds = computeTileBuildingProjectedBounds(tile, m);
      if (projBounds && boundsOverlap(projBounds, rubbleFocusBox, 2 * scale)) {
        fadedShophouseKeys.add(tileKey(tile.x, tile.y));
        overlappingRubbleBuildingTops.push(projBounds.top);
      }
    }
  }

  // 7. Depth-sorted structures, props, sparing edge decor, civilians, squad units, and 2x2 kaiju
  const buildingBoundsMap = new Map<string, ScreenBounds>();
  const drawables: Array<{ depth: number; draw: () => void }> = [];

  for (let y = 0; y < op.height; y++) {
    for (let x = 0; x < op.width; x++) {
      const tile = getTacticalTile(op, x, y);
      if (!tile) continue;

      const hasStructureOrProp =
        isBuildingTerrain(tile.terrain) ||
        tile.terrain === 'pickup_zone' ||
        tile.barrierHp > 0 ||
        tile.debris ||
        tile.swarm ||
        tile.shielded ||
        tile.crystalCache ||
        tile.crystalWall ||
        tile.tetherAnchor ||
        tile.serpentSegment ||
        tile.smog;

      const rotDepth = getRotatedDepth(x, y, m);

      if (hasStructureOrProp) {
        const depthOffset =
          tile.terrain === 'pickup_zone' && !tile.shielded && !tile.swarm ? 0.12 : 0.15;
        const bAlpha = fadedShophouseKeys.has(tileKey(x, y)) ? 0.28 : 1;
        drawables.push({
          depth: rotDepth + depthOffset,
          draw: () =>
            drawTileStructure(
              ctx,
              tile,
              m,
              opts.animTime,
              reducedMotion,
              buildingBoundsMap,
              bAlpha
            ),
        });
      } else {
        const decorKey = getDecorativeEdgePropKey(
          op,
          tile,
          occupiedKeys,
          routeKeys,
          targetKeys,
          threatKeys
        );
        if (decorKey) {
          const pt = tacticalGridToScreen(x, y, m);
          drawables.push({
            depth: rotDepth + 0.1,
            draw: () => {
              drawBiusFrame(
                ctx,
                'props',
                decorKey,
                pt.x,
                pt.y + hh,
                boardScaleX * 0.9,
                boardScaleY * 0.9
              );
            },
          });
        }
      }
    }
  }

  // Active civilian walks (route interpolation + arrival fade-out)
  const walkByCivId = new Map<string, ActiveCivilianWalk>();
  if (!reducedMotion && !skipAnim && opts.activeCivilianWalks) {
    for (const w of opts.activeCivilianWalks) {
      walkByCivId.set(w.civilianId, w);
    }
  }

  op.civilians.forEach((civ, idx) => {
    const walk = walkByCivId.get(civ.id);
    const plan = opts.forecast.civilianRoutes?.[civ.id];
    let idleFacing: IsoFacing = civ.x >= 5 ? 'sw' : 'se';
    if (plan?.reachable && plan.path.length >= 2) {
      const nextStep = plan.path[1];
      const nextFacing = deltaToIsoFacing(nextStep.x - civ.x, nextStep.y - civ.y, idleFacing);
      // Prefer recognizable front-facing SE/SW while waiting, aligned with route side
      idleFacing = nextFacing === 'sw' || nextFacing === 'nw' ? 'sw' : 'se';
    }

    if (walk && walk.path.length >= 1) {
      const steps = Math.max(0, walk.path.length - 1);
      const totalDur =
        steps * CIVILIAN_STEP_DURATION_SEC + (walk.evacuated ? CIVILIAN_EVAC_FADE_SEC : 0);
      const elapsed = Math.max(0, opts.animTime - walk.startTime);
      if (elapsed < totalDur) {
        const spec = resolveCivilianRenderSpec(civ, m, {
          idx,
          activeWalk: walk,
          animTime: opts.animTime,
          reducedMotion,
          skipAnim,
          idleFacing,
        });
        drawables.push({
          depth: getRotatedDepth(spec.gx, spec.gy, m) + 0.45,
          draw: () =>
            drawTacticalCivilian(
              ctx,
              civ,
              idx,
              m,
              opts.animTime,
              reducedMotion,
              skipAnim,
              walk,
              idleFacing
            ),
        });
        return;
      }
    }

    if (!civ.evacuated && civ.hp > 0) {
      drawables.push({
        depth: getRotatedDepth(civ.x, civ.y, m) + 0.45,
        draw: () =>
          drawTacticalCivilian(
            ctx,
            civ,
            idx,
            m,
            opts.animTime,
            reducedMotion,
            skipAnim,
            undefined,
            idleFacing
          ),
      });
    }
  });

  // Active staff move/action animations
  const staffAnimByUnitId = new Map<string, ActiveStaffAnim>();
  if (!reducedMotion && !skipAnim && opts.activeStaffAnims) {
    for (const a of opts.activeStaffAnims) {
      staffAnimByUnitId.set(a.unitId, a);
    }
  }

  for (const unit of op.units) {
    if (unit.hp > 0) {
      const defaultFacing: IsoFacing =
        opts.staffFacings?.[unit.id] ?? (unit.x >= 5 ? 'sw' : 'se');
      const renderState = resolveStaffRenderState(
        unit,
        staffAnimByUnitId.get(unit.id),
        defaultFacing,
        opts.animTime,
        reducedMotion,
        skipAnim
      );
      drawables.push({
        depth: getRotatedDepth(renderState.gx, renderState.gy, m) + 0.5,
        draw: () =>
          drawTacticalUnit(
            ctx,
            unit,
            m,
            opts.selectedUnitId === unit.id,
            opts.animTime,
            reducedMotion,
            renderState
          ),
      });
    }
  }

  // Kaiju depth anchored to the front-most rotated tile of its 2x2 footprint
  const kaijuFrontDepth = Math.max(
    ...getKaijuOccupiedTiles(op).map((kt) => getRotatedDepth(kt.x, kt.y, m))
  );
  drawables.push({
    depth: kaijuFrontDepth + 0.55,
    draw: () => drawTacticalKaiju(ctx, op, m, opts),
  });

  drawables.sort((a, b) => a.depth - b.depth);
  for (const d of drawables) {
    d.draw();
  }

  // 7b. Foreground Readability Pass (above building roofs & tile props)
  // Keep EVAC pickup zone chips crisp above adjacent tall shophouses
  if (getBiusSheetImage('terrain')) {
    for (const tile of op.tiles) {
      if (tile.terrain !== 'pickup_zone') continue;
      const pt = tacticalGridToScreen(tile.x, tile.y, m);
      drawCompactTileChip(
        ctx,
        pt.x,
        pt.y + hh + 10 * scale,
        'EVAC',
        'rgba(6, 78, 59, 0.94)',
        '#FEF3C7',
        scale,
        '#34D399'
      );
    }
  }

  // Threat order/damage badges & push arrows
  drawThreatForegroundBadges(ctx, op, opts.forecast, m, buildingBoundsMap);

  // Blocked evacuation route "×" markers cleanly above debris/hazards
  if (blockedRouteMarkers.length > 0) {
    ctx.save();
    for (const bm of blockedRouteMarkers) {
      const blkSp = tacticalGridToScreen(bm.x, bm.y, m);
      const r = 6 * scale;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = Math.max(3.6, 4 * scale);
      ctx.beginPath();
      ctx.moveTo(blkSp.x - r, blkSp.y + hh - r * 0.6);
      ctx.lineTo(blkSp.x + r, blkSp.y + hh + r * 0.6);
      ctx.moveTo(blkSp.x + r, blkSp.y + hh - r * 0.6);
      ctx.lineTo(blkSp.x - r, blkSp.y + hh + r * 0.6);
      ctx.stroke();

      ctx.strokeStyle = bm.focused ? '#FCA5A5' : '#F87171';
      ctx.lineWidth = Math.max(2, 2.2 * scale);
      ctx.beginPath();
      ctx.moveTo(blkSp.x - r, blkSp.y + hh - r * 0.6);
      ctx.lineTo(blkSp.x + r, blkSp.y + hh + r * 0.6);
      ctx.moveTo(blkSp.x + r, blkSp.y + hh - r * 0.6);
      ctx.lineTo(blkSp.x - r, blkSp.y + hh + r * 0.6);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Tutorial Round 2 Rubble Tile Outline + High-Contrast RUNTUHAN Leader Callout (above buildings)
  if (showTutorialR2RubbleFocus && rubbleFocusPt) {
    const pulse = reducedMotion ? 1 : 0.72 + 0.28 * Math.sin(opts.animTime * 4.5);
    const rx = rubbleFocusPt.x;
    const ry = rubbleFocusPt.y;
    const centerY = ry + hh;

    ctx.save();
    // Exact tile (7,6) diamond outline with dark halo + glowing amber/gold stroke
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + tileW * 0.5, centerY);
    ctx.lineTo(rx, ry + tileH);
    ctx.lineTo(rx - tileW * 0.5, centerY);
    ctx.closePath();
    ctx.fillStyle = `rgba(245, 158, 11, ${0.18 + 0.08 * pulse})`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.lineWidth = Math.max(4, 4.4 * scale);
    ctx.stroke();
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = Math.max(2.2, 2.5 * scale);
    ctx.stroke();

    // Place RUNTUHAN label clearly above nearby building artwork with leader line to tile center
    const highestObstacleTop =
      overlappingRubbleBuildingTops.length > 0
        ? Math.min(ry, ...overlappingRubbleBuildingTops)
        : ry - 18 * scale;
    const fontPx = Math.max(10, Math.min(13, Math.round(10.5 * scale)));
    ctx.font = `800 ${fontPx}px system-ui, -apple-system, sans-serif`;
    const labelText = 'RUNTUHAN';
    const textW = ctx.measureText(labelText).width;
    const pillW = textW + 14;
    const pillH = Math.max(18, fontPx + 8);
    const pillCenterX = Math.max(
      pillW * 0.5 + 8,
      Math.min(canvasW - pillW * 0.5 - 8, rx)
    );
    const pillBottomY = Math.max(pillH + 10, highestObstacleTop - Math.max(10, 12 * scale));
    const pillTopY = pillBottomY - pillH;

    // Two-tone leader line from callout pill down to exact tile (7,6) center
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.94)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(pillCenterX, pillBottomY);
    ctx.lineTo(rx, centerY);
    ctx.stroke();

    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pillCenterX, pillBottomY);
    ctx.lineTo(rx, centerY);
    ctx.stroke();

    // Anchor dot at tile (7,6) center
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(rx, centerY, Math.max(4, 4.2 * scale), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(rx, centerY, Math.max(2.6, 2.7 * scale), 0, Math.PI * 2);
    ctx.fill();

    // High-contrast RUNTUHAN label pill
    ctx.fillStyle = '#991B1B';
    ctx.fillRect(pillCenterX - pillW * 0.5, pillTopY, pillW, pillH);
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(pillCenterX - pillW * 0.5, pillTopY, pillW, pillH);

    ctx.fillStyle = '#FEF9C3';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, pillCenterX, pillTopY + pillH * 0.52);
    ctx.restore();
  }

  // Action crosshair cues above targetable building roofs (e.g. Dr. Nadia's Perisai BIUS on clinic)
  if (opts.actionMode === 'action' && actSet.size > 0) {
    ctx.save();
    for (const k of actSet) {
      const bBounds = buildingBoundsMap.get(k);
      if (!bBounds) continue;
      const cx = (bBounds.left + bBounds.right) * 0.5;
      const cy = bBounds.top + (bBounds.bottom - bBounds.top) * 0.48;
      const r = 7 * scale;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.moveTo(cx - r * 1.35, cy);
      ctx.lineTo(cx + r * 1.35, cy);
      ctx.moveTo(cx, cy - r * 1.35);
      ctx.lineTo(cx, cy + r * 1.35);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 8. Landmark Labels positioned from rendered building sprite visible bounds
  ctx.save();
  ctx.font = `bold ${Math.max(8, Math.round(9.2 * scale))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  const clinicLabel = scale < 0.72 ? 'KLINIK KANGAR' : 'KLINIK KESIHATAN BANDAR KANGAR';

  if (op.operationId === 'op_tutorial_bius') {
    const clinicBounds = getLandmarkGroupBounds(op, 'clinic_roof', buildingBoundsMap);
    const kPos = tacticalGridToScreen(3, 6, m);
    const clinicX = clinicBounds ? (clinicBounds.left + clinicBounds.right) * 0.5 : kPos.x;
    const clinicY = clinicBounds ? clinicBounds.bottom + 12 * scale : kPos.y + tileH + 14 * scale;
    drawMapLabel(ctx, clinicX, clinicY, clinicLabel, canvasW);

    const zPos = tacticalGridToScreen(8, 6, m);
    drawMapLabel(ctx, zPos.x, zPos.y - 16 * scale, 'ZON SELAMAT', canvasW);
  } else if (isNcdOperation(op)) {
    const clinicBounds = getLandmarkGroupBounds(op, 'clinic_roof', buildingBoundsMap);
    const hallBounds = getLandmarkGroupBounds(op, 'hall_roof', buildingBoundsMap);
    const kPos = tacticalGridToScreen(1.5, 6, m);
    const dPos = tacticalGridToScreen(6.5, 6, m);
    drawMapLabel(
      ctx,
      clinicBounds ? (clinicBounds.left + clinicBounds.right) * 0.5 : kPos.x,
      clinicBounds ? clinicBounds.bottom + 12 * scale : kPos.y + tileH + 14 * scale,
      clinicLabel,
      canvasW
    );
    drawMapLabel(
      ctx,
      hallBounds ? (hallBounds.left + hallBounds.right) * 0.5 : dPos.x,
      hallBounds ? hallBounds.bottom + 12 * scale : dPos.y + tileH + 14 * scale,
      'DEWAN KOMUNITI',
      canvasW
    );
  } else {
    const marketBounds = getLandmarkGroupBounds(op, 'market_roof', buildingBoundsMap);
    const resBounds = getLandmarkGroupBounds(op, 'residential', buildingBoundsMap);
    const pPos = tacticalGridToScreen(1.5, 2, m);
    const tPos = tacticalGridToScreen(6.5, 2, m);
    drawMapLabel(
      ctx,
      marketBounds ? (marketBounds.left + marketBounds.right) * 0.5 : pPos.x,
      marketBounds ? marketBounds.top - 18 * scale : pPos.y - 26 * scale,
      'PASAR PAGI KANGAR',
      canvasW
    );
    drawMapLabel(
      ctx,
      resBounds ? (resBounds.left + resBounds.right) * 0.5 : tPos.x,
      resBounds ? resBounds.top - 18 * scale : tPos.y - 26 * scale,
      'TAMAN PERUMAHAN',
      canvasW
    );
  }
  ctx.restore();
}

function drawMapLabel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  canvasW?: number
): void {
  const padX = 6;
  const w = ctx.measureText(text).width + padX * 2;
  const clampedX =
    typeof canvasW === 'number'
      ? Math.max(w * 0.5 + 4, Math.min(canvasW - w * 0.5 - 4, x))
      : x;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(clampedX - w * 0.5, y - 8, w, 15);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(clampedX - w * 0.5, y - 8, w, 15);
  ctx.fillStyle = '#F8FAFC';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, clampedX, y);
}
