import { Direction, StaffRole } from '../sim/types';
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

export interface TacticalBoardMetrics {
  originX: number;
  originY: number;
  tileW: number;
  tileH: number;
  scale: number;
}

export interface ActiveCivilianWalk {
  seq: number;
  civilianId: string;
  label: string;
  path: Array<{ x: number; y: number }>;
  evacuated: boolean;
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
  reducedMotion?: boolean;
  skipAnim?: boolean;
  monsterPlayback?: MonsterAnimPlayback;
  activeCivilianWalks?: ActiveCivilianWalk[];
  threatHighlighted?: boolean;
  forcedMonsterFrame?: MonsterFrameIndex;
}

export const CIVILIAN_STEP_DURATION_SEC = 0.28;
export const CIVILIAN_EVAC_FADE_SEC = 0.32;

// ---------------------------------------------------------------------------
// Isometric Projection (Elevated Pixel-Art Tactics Slab)
// ---------------------------------------------------------------------------

export function getTacticalBoardMetrics(
  canvasW: number,
  canvasH: number,
  gridW: number,
  gridH: number
): TacticalBoardMetrics {
  // Fit the full 9x9 diamond cleanly across both desktop and narrow phone canvases (e.g. 390x844),
  // leaving headroom for 2x2 kaiju art above and elevated slab + clinic labels below.
  const maxTileWByWidth = (canvasW * 0.92) / ((gridW + gridH) * 0.5);
  const maxTileWByHeight = (canvasH * 0.64) / ((gridW + gridH) * 0.25);
  const fitTileW = Math.floor(Math.min(maxTileWByWidth, maxTileWByHeight));
  const tileW = Math.max(24, Math.min(82, fitTileW));
  const tileH = Math.round(tileW * 0.5);
  const scale = tileW / 64;
  const boardPixelH = (gridW + gridH) * (tileH * 0.5);
  const originX = Math.round(canvasW * 0.5);
  const topHeadroom = Math.round(74 * scale);
  const bottomMargin = Math.round(36 * scale);
  const freeV = Math.max(0, canvasH - boardPixelH - topHeadroom - bottomMargin);
  const originY = Math.round(topHeadroom + freeV * 0.48);
  return { originX, originY, tileW, tileH, scale };
}

export function tacticalGridToScreen(
  gx: number,
  gy: number,
  m: TacticalBoardMetrics
): { x: number; y: number } {
  return {
    x: m.originX + (gx - gy) * (m.tileW * 0.5),
    y: m.originY + (gx + gy) * (m.tileH * 0.5),
  };
}

export function screenToTacticalTile(
  sx: number,
  sy: number,
  canvasW: number,
  canvasH: number,
  gridW: number,
  gridH: number
): { x: number; y: number } | null {
  const m = getTacticalBoardMetrics(canvasW, canvasH, gridW, gridH);
  const dx = sx - m.originX;
  const dy = sy - m.originY;
  const hw = m.tileW * 0.5;
  const hh = m.tileH * 0.5;
  const gx = Math.floor((dx / hw + dy / hh) * 0.5);
  const gy = Math.floor((dy / hh - dx / hw) * 0.5);
  if (gx < 0 || gy < 0 || gx >= gridW || gy >= gridH) return null;
  return { x: gx, y: gy };
}

export interface ScreenBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Exact screen bounding box of a visible civilian sprite (including its overhead W# badge)
 * using the exact same projection as renderTacticalBoard.
 */
export function getCivilianSpriteBounds(
  civ: TacticalCivilian,
  m: TacticalBoardMetrics
): ScreenBounds {
  const pt = tacticalGridToScreen(civ.x, civ.y, m);
  const { scale, tileH } = m;
  const hh = tileH * 0.5;
  const drawW = Math.round(16 * 1.85 * scale);
  const drawH = Math.round(20 * 1.85 * scale);
  const spriteLeft = Math.round(pt.x - drawW * 0.5);
  const spriteTop = Math.round(pt.y + hh - drawH + 5 * scale);
  const badgeHalfW = 13 * scale;
  const badgeTop = pt.y + hh - drawH - 9 * scale;
  const pad = Math.max(4, Math.round(5 * scale));
  return {
    left: Math.min(spriteLeft, pt.x - badgeHalfW) - pad,
    right: Math.max(spriteLeft + drawW, pt.x + badgeHalfW) + pad,
    top: Math.min(spriteTop, badgeTop) - pad,
    bottom: spriteTop + drawH + pad,
  };
}

/**
 * Resolve a canvas click/tap against visible civilian sprites (front-to-back depth order)
 * using the exact same tactical projection as renderTacticalBoard.
 */
export function hitTestTacticalCivilian(
  sx: number,
  sy: number,
  canvasW: number,
  canvasH: number,
  op: TacticalOperationState
): { x: number; y: number; civilianId: string } | null {
  const m = getTacticalBoardMetrics(canvasW, canvasH, op.width, op.height);
  const living = op.civilians
    .filter((c) => !c.evacuated && c.hp > 0)
    .sort((a, b) => b.x + b.y - (a.x + a.y));

  for (const civ of living) {
    const b = getCivilianSpriteBounds(civ, m);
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

function drawTileBase(
  ctx: CanvasRenderingContext2D,
  tile: TacticalTile,
  m: TacticalBoardMetrics,
  animTime: number
): void {
  const pt = tacticalGridToScreen(tile.x, tile.y, m);
  const { tileW, tileH, scale } = m;
  const hw = tileW * 0.5;
  const hh = tileH * 0.5;

  // Base terrain tile
  if (tile.terrain === 'longkang') {
    // Recessed concrete storm drain channel
    fillDiamond(ctx, pt.x, pt.y + 4 * scale, tileW, tileH, '#255D63', '#173E44', 1);
    // Concrete lip edge
    ctx.strokeStyle = '#8F9A9C';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pt.x - hw + 2, pt.y + hh);
    ctx.lineTo(pt.x, pt.y + 2);
    ctx.lineTo(pt.x + hw - 2, pt.y + hh);
    ctx.stroke();
    // Subtle water shimmer pixel dash
    const shimmer = Math.sin(animTime * 2.5 + tile.x * 1.1) * 2;
    ctx.strokeStyle = '#5CA8AE';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pt.x - 6 * scale + shimmer, pt.y + hh + 3 * scale);
    ctx.lineTo(pt.x + 5 * scale + shimmer, pt.y + hh + 3 * scale);
    ctx.stroke();
  } else if (tile.terrain === 'bridge') {
    // Water peek underneath + elevated concrete bridge slab
    fillDiamond(ctx, pt.x, pt.y + 3 * scale, tileW, tileH, '#255D63');
    fillDiamond(ctx, pt.x, pt.y, tileW * 0.96, tileH * 0.96, '#C8C4B8', '#525B60', 1.2);
    // Yellow/black kerb bollards
    ctx.fillStyle = '#D97706';
    ctx.fillRect(pt.x - hw * 0.55, pt.y + hh * 0.72, 3 * scale, 4 * scale);
    ctx.fillRect(pt.x + hw * 0.45, pt.y + hh * 0.72, 3 * scale, 4 * scale);
  } else if (tile.terrain === 'walkway') {
    // Covered kaki lima warm terracotta-cream pavement
    fillDiamond(ctx, pt.x, pt.y, tileW, tileH, '#DED3BE', '#A69A84', 1);
    // Crisp tile seam cross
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
    // Standard Bandar Kangar asphalt road
    const shade = (tile.x + tile.y) % 2 === 0 ? '#6E7880' : '#667078';
    fillDiamond(ctx, pt.x, pt.y, tileW, tileH, shade, '#4C555D', 1);
    // Subtle dashed yellow lane mark on y=3 or y=5
    if (tile.y === 3 || tile.y === 5 || tile.y === 7) {
      ctx.strokeStyle = 'rgba(245, 208, 102, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(pt.x - hw * 0.25, pt.y + hh * 0.87);
      ctx.lineTo(pt.x + hw * 0.25, pt.y + hh * 1.13);
      ctx.stroke();
    }
  }

  // Low-ground basin rim (Pneumonia)
  if (tile.lowGround && !tile.flooded) {
    ctx.save();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    fillDiamond(ctx, pt.x, pt.y + 2, tileW * 0.88, tileH * 0.88, 'rgba(14, 116, 144, 0.14)');
    ctx.restore();
  }

  // Flooded low-ground tile (Pneumonia)
  if (tile.flooded) {
    ctx.save();
    fillDiamond(ctx, pt.x, pt.y + 1, tileW * 0.94, tileH * 0.94, 'rgba(14, 165, 233, 0.52)', '#0284C7', 1.4);
    const wave = Math.sin(animTime * 4 + tile.x) * 3 * scale;
    ctx.strokeStyle = '#BAE6FD';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(pt.x - 9 * scale + wave, pt.y + hh);
    ctx.lineTo(pt.x + 9 * scale + wave, pt.y + hh);
    ctx.stroke();
    ctx.fillStyle = '#0C4A6E';
    ctx.fillRect(pt.x - 10 * scale, pt.y + hh - 10 * scale, 20 * scale, 9 * scale);
    ctx.fillStyle = '#E0F2FE';
    ctx.font = `bold ${Math.max(7, Math.round(7.5 * scale))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BJR', pt.x, pt.y + hh - 5.5 * scale);
    ctx.restore();
  }

  // Cracked / Broken road tiles (Osteoarthritis)
  if (tile.cracked) {
    ctx.save();
    ctx.strokeStyle = '#1C1917';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pt.x - 11 * scale, pt.y + hh - 2 * scale);
    ctx.lineTo(pt.x - 2 * scale, pt.y + hh + 3 * scale);
    ctx.lineTo(pt.x + 5 * scale, pt.y + hh - 3 * scale);
    ctx.lineTo(pt.x + 12 * scale, pt.y + hh + 2 * scale);
    ctx.stroke();
    ctx.fillStyle = '#78350F';
    ctx.fillRect(pt.x - 10 * scale, pt.y + hh + 4 * scale, 20 * scale, 8 * scale);
    ctx.fillStyle = '#FEF3C7';
    ctx.font = `bold ${Math.max(7, Math.round(7 * scale))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('RTK', pt.x, pt.y + hh + 8 * scale);
    ctx.restore();
  } else if (tile.broken) {
    ctx.save();
    fillDiamond(ctx, pt.x, pt.y + 3 * scale, tileW * 0.86, tileH * 0.86, '#0F172A', '#475569', 1.6);
    ctx.fillStyle = '#991B1B';
    ctx.fillRect(pt.x - 10 * scale, pt.y + hh - 4 * scale, 20 * scale, 9 * scale);
    ctx.fillStyle = '#FEE2E2';
    ctx.font = `bold ${Math.max(7, Math.round(7.5 * scale))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PCH', pt.x, pt.y + hh + 0.5 * scale);
    ctx.restore();
  }

  // Corrosive acid puddle (GERD)
  if ((tile.acidTurns ?? 0) > 0) {
    ctx.save();
    fillDiamond(ctx, pt.x, pt.y + 2, tileW * 0.84, tileH * 0.84, 'rgba(163, 230, 53, 0.45)', '#65A30D', 1.5);
    ctx.fillStyle = '#365314';
    ctx.fillRect(pt.x - 13 * scale, pt.y + hh - 4 * scale, 26 * scale, 9 * scale);
    ctx.fillStyle = '#ECFCCB';
    ctx.font = `bold ${Math.max(7, Math.round(7.2 * scale))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`ASD·${tile.acidTurns}`, pt.x, pt.y + hh + 0.5 * scale);
    ctx.restore();
  }

  // Echo corridor marker (Tuberculosis)
  if (tile.echoChain) {
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 114, 182, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(pt.x - hw * 0.6, pt.y + hh);
    ctx.lineTo(pt.x + hw * 0.6, pt.y + hh);
    ctx.stroke();
    ctx.restore();
  }

  // Coordinated corridor stripes (Clerk Koordinasi)
  if (tile.coordinated) {
    ctx.save();
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 1.8;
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

function drawTileStructure(
  ctx: CanvasRenderingContext2D,
  tile: TacticalTile,
  m: TacticalBoardMetrics,
  animTime: number
): void {
  const pt = tacticalGridToScreen(tile.x, tile.y, m);
  const { tileW, tileH, scale } = m;
  const hh = tileH * 0.5;
  const damaged = tile.buildingMaxHp !== undefined && (tile.buildingHp ?? 0) <= 0;

  if (tile.terrain === 'clinic_roof') {
    drawCorrugatedBlueRoof(
      ctx,
      pt.x,
      pt.y,
      tileW,
      tileH,
      20 * scale,
      '#A8C5BF', // Faded clinic teal left wall
      '#84A9A2', // Faded clinic teal right wall
      '#1D4E9E', // Iconic Cobalt Blue roof!
      '#4B80D6',
      damaged,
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
      damaged,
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
      damaged,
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
      '#A84A32', // Perlis terracotta residential roof
      '#CE6B51',
      damaged,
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

  // Building HP Pip Bar (high contrast, non-color-only filled vs hollow squares)
  if (tile.buildingMaxHp && tile.buildingMaxHp > 0) {
    const hp = tile.buildingHp ?? 0;
    const maxHp = tile.buildingMaxHp;
    const pipW = Math.round(7 * scale);
    const gap = Math.round(2 * scale);
    const totalW = maxHp * pipW + (maxHp - 1) * gap;
    const startX = pt.x - totalW * 0.5;
    const barY = pt.y - 25 * scale;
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
    ctx.fillStyle = '#0F172A';
    ctx.font = `bold ${Math.max(8, Math.round(8.5 * scale))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`▥${tile.barrierHp}`, pt.x, pt.y + hh - 9 * scale);
  }

  // Debris rubble
  if (tile.debris) {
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

  // Fictional Swarm Marker (CD Dengue hazard)
  if (tile.swarm) {
    ctx.save();
    const bob = Math.sin(animTime * 5 + tile.x * 2 + tile.y) * 2 * scale;
    // Bio-hazard dashed ring
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y + hh, 15 * scale, 7.5 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Pixel buzzing dots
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
    // Crisp non-color label chip
    ctx.fillStyle = '#7F1D1D';
    ctx.fillRect(pt.x - 10 * scale, pt.y + hh - 2 * scale, 20 * scale, 9 * scale);
    ctx.fillStyle = '#FEF2F2';
    ctx.font = `bold ${Math.max(7, Math.round(7.5 * scale))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SWM', pt.x, pt.y + hh + 2.5 * scale);
    ctx.restore();
  }

  // Glucose Crystal Cache (Diabetes)
  if (tile.crystalCache) {
    ctx.save();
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
    ctx.fillStyle = '#4C0519';
    ctx.fillRect(pt.x - 11 * scale, pt.y + hh - 16 * scale, 22 * scale, 9 * scale);
    ctx.fillStyle = '#FFE4E6';
    ctx.font = `bold ${Math.max(7, Math.round(7.2 * scale))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KRS', pt.x, pt.y + hh - 11.5 * scale);
    ctx.restore();
  }

  // Gout Crystal Wall (Gout)
  if (tile.crystalWall) {
    ctx.save();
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
    ctx.fillStyle = '#450A0A';
    ctx.fillRect(pt.x - 12 * scale, pt.y + hh - 18 * scale, 24 * scale, 9 * scale);
    ctx.fillStyle = '#FEE2E2';
    ctx.font = `bold ${Math.max(7, Math.round(7.2 * scale))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GOUT', pt.x, pt.y + hh - 13.5 * scale);
    ctx.restore();
  }

  // CKD Tether Anchor (Chronic Kidney Disease)
  if (tile.tetherAnchor) {
    ctx.save();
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
    ctx.fillStyle = '#451A03';
    ctx.fillRect(pt.x - 12 * scale, pt.y + hh - 16 * scale, 24 * scale, 9 * scale);
    ctx.fillStyle = '#FEF3C7';
    ctx.font = `bold ${Math.max(7, Math.round(7.2 * scale))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TMB', pt.x, pt.y + hh - 11.5 * scale);
    ctx.restore();
  }

  // Hyperlipidaemia Plaque Serpent Segment
  if (tile.serpentSegment) {
    ctx.save();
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
    ctx.fillStyle = '#451A03';
    ctx.fillRect(pt.x - 11 * scale, pt.y + hh - 12 * scale, 22 * scale, 8.5 * scale);
    ctx.fillStyle = '#FEF9C3';
    ctx.font = `bold ${Math.max(7, Math.round(7 * scale))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PLAK', pt.x, pt.y + hh - 7.8 * scale);
    ctx.restore();
  }

  // Asthma Smog Cloud Band
  if (tile.smog) {
    ctx.save();
    ctx.fillStyle = 'rgba(71, 85, 105, 0.56)';
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y + hh - 6 * scale, 18 * scale, 9 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(pt.x - 10 * scale, pt.y + hh - 11 * scale, 20 * scale, 9 * scale);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = `bold ${Math.max(7, Math.round(7.2 * scale))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('JRB', pt.x, pt.y + hh - 6.5 * scale);
    ctx.restore();
  }

  // BIUS Shield overlay (MO Perisai BIUS / Nurse / Clerk protection)
  if (tile.shielded) {
    ctx.save();
    fillDiamond(ctx, pt.x, pt.y + 1, tileW * 0.88, tileH * 0.88, 'rgba(56, 189, 248, 0.22)', '#38BDF8', 2);
    ctx.fillStyle = '#0369A1';
    ctx.fillRect(pt.x - 9 * scale, pt.y + 2 * scale, 18 * scale, 10 * scale);
    ctx.fillStyle = '#E0F2FE';
    ctx.font = `bold ${Math.max(7, Math.round(8 * scale))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SHD', pt.x, pt.y + 7 * scale);
    ctx.restore();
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

function drawThreatOverlays(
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
    // Clip to tile diamond for diagonal hazard stripes (non-color-only pattern!)
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y + 1);
    ctx.lineTo(pt.x + hw - 2, pt.y + hh);
    ctx.lineTo(pt.x, pt.y + tileH - 1);
    ctx.lineTo(pt.x - hw + 2, pt.y + hh);
    ctx.closePath();

    const isMitigated = info.blocked || info.shielded || (info.maxDamage === 0 && !info.spreadsSwarm);
    ctx.fillStyle = isMitigated
      ? 'rgba(56, 189, 248, 0.16)'
      : info.spreadsSwarm && info.maxDamage === 0
        ? 'rgba(234, 179, 8, 0.25)'
        : 'rgba(220, 38, 38, 0.26)';
    ctx.fill();
    ctx.clip();

    // Diagonal hatch lines
    ctx.strokeStyle = isMitigated
      ? 'rgba(125, 211, 252, 0.55)'
      : info.spreadsSwarm && info.maxDamage === 0
        ? 'rgba(250, 204, 21, 0.7)'
        : 'rgba(248, 113, 113, 0.75)';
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

    // Directional wave/push arrow
    if (info.pushDir) {
      drawDirectionArrowIso(
        ctx,
        pt.x,
        pt.y + hh + 3 * scale,
        info.pushDir,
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
    const by = pt.y + hh - 13 * scale;

    ctx.fillStyle = isMitigated ? '#0C4A6E' : '#7F1D1D';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = isMitigated ? '#7DD3FC' : '#FCA5A5';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold ${Math.max(8, Math.round(8.2 * scale))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, pt.x, by + bh * 0.52);
  }

  // Also explicitly mark tiles of the 2x2 Kaiju footprint with crisp corner brackets!
  const kTiles = getKaijuOccupiedTiles(op);
  for (const kt of kTiles) {
    const pt = tacticalGridToScreen(kt.x, kt.y, m);
    ctx.save();
    fillDiamond(ctx, pt.x, pt.y + 1, tileW * 0.94, tileH * 0.94, 'rgba(239, 68, 68, 0.16)');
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

function drawTacticalUnit(
  ctx: CanvasRenderingContext2D,
  unit: TacticalUnit,
  m: TacticalBoardMetrics,
  selected: boolean,
  animTime: number,
  reducedMotion: boolean
): void {
  if (unit.hp <= 0) return;
  const pt = tacticalGridToScreen(unit.x, unit.y, m);
  const { scale, tileH } = m;
  const hh = tileH * 0.5;
  const bob = reducedMotion ? 0 : Math.sin(animTime * 3.8 + unit.x + unit.y) * 1.2 * scale;

  // Selection ring under feet
  if (selected) {
    ctx.save();
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y + hh + 2 * scale, 15 * scale, 7.5 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
  ctx.beginPath();
  ctx.ellipse(pt.x, pt.y + hh + 2 * scale, 11 * scale, 5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Crisp pixel sprite
  const sprite = getCachedSprite(`unit_${unit.role}`, UNIT_PIXEL_GRID, ROLE_PALETTES[unit.role]);
  const drawW = Math.round(sprite.width * 1.95 * scale);
  const drawH = Math.round(sprite.height * 1.95 * scale);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    sprite,
    Math.round(pt.x - drawW * 0.5),
    Math.round(pt.y + hh - drawH + 5 * scale + bob),
    drawW,
    drawH
  );
  ctx.restore();

  // Defensive charge ring (Pharmacist Bekalan Sokongan)
  if (unit.defensiveCharge) {
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y + hh - 16 * scale, 13 * scale, 16 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Compact HP pips + Action Ready dots above head
  const topY = pt.y + hh - drawH - 4 * scale;
  const pipW = Math.round(5 * scale);
  const totalHpW = unit.maxHp * (pipW + 2) - 2;
  const hpStartX = pt.x - totalHpW * 0.5;
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(hpStartX - 2, topY - 2, totalHpW + 4, pipW + 4);
  for (let i = 0; i < unit.maxHp; i++) {
    ctx.fillStyle = i < unit.hp ? '#34D399' : '#475569';
    ctx.fillRect(hpStartX + i * (pipW + 2), topY, pipW, pipW);
  }

  // Move / Action pips (M = move ready, A = action ready)
  const statusStr = `${unit.movedThisRound ? '·' : 'G'}${unit.actedThisRound ? '·' : 'T'}`;
  ctx.fillStyle = unit.movedThisRound && unit.actedThisRound ? '#64748B' : '#FEF08A';
  ctx.font = `bold ${Math.max(8, Math.round(8.5 * scale))}px monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(statusStr, pt.x, topY - 4 * scale);
}

function drawTacticalCivilian(
  ctx: CanvasRenderingContext2D,
  civ: TacticalCivilian,
  idx: number,
  m: TacticalBoardMetrics,
  animTime: number,
  reducedMotion: boolean,
  overridePos?: { gx: number; gy: number; alpha: number; safeBadge?: boolean }
): void {
  if (!overridePos && (civ.evacuated || civ.hp <= 0)) return;
  const gx = overridePos ? overridePos.gx : civ.x;
  const gy = overridePos ? overridePos.gy : civ.y;
  const alpha = overridePos ? overridePos.alpha : 1;
  if (alpha <= 0.02) return;

  const pt = tacticalGridToScreen(gx, gy, m);
  const { scale, tileH } = m;
  const hh = tileH * 0.5;
  const bob = reducedMotion
    ? 0
    : overridePos
      ? Math.abs(Math.sin(animTime * 14 + idx)) * 3.2 * scale
      : Math.abs(Math.sin(animTime * 4.5 + idx)) * 2 * scale;

  ctx.save();
  ctx.globalAlpha = alpha;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.beginPath();
  ctx.ellipse(pt.x, pt.y + hh + 2 * scale, 9 * scale, 4 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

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
    Math.round(pt.y + hh - drawH + 5 * scale - bob),
    drawW,
    drawH
  );
  ctx.restore();

  // Crisp "W1·2" or "SELAMAT!" rescue marker above head
  const topY = pt.y + hh - drawH - 5 * scale;
  if (overridePos?.safeBadge) {
    const bw = 42 * scale;
    ctx.fillStyle = '#065F46';
    ctx.fillRect(pt.x - bw * 0.5, topY - 5 * scale, bw, 11 * scale);
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 1;
    ctx.strokeRect(pt.x - bw * 0.5, topY - 5 * scale, bw, 11 * scale);
    ctx.fillStyle = '#ECFDF5';
    ctx.font = `bold ${Math.max(7, Math.round(7.5 * scale))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SELAMAT!', pt.x, topY + 0.5 * scale);
  } else {
    ctx.fillStyle = '#B45309';
    ctx.fillRect(pt.x - 13 * scale, topY - 4 * scale, 26 * scale, 10 * scale);
    ctx.fillStyle = '#FEF3C7';
    ctx.font = `bold ${Math.max(7, Math.round(7.5 * scale))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`W${idx + 1}·${civ.hp}`, pt.x, topY + 1 * scale);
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

    // Mirror horizontally ONLY when facing W or N while preserving ground-anchor pivot!
    const flipX = kaiju.facing === 'W' || kaiju.facing === 'N';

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

  // Authoritative ground facing indicator (never mirrored!)
  if (!op.kaijuDefeated) {
    drawDirectionArrowIso(
      ctx,
      center.x,
      footY + 6 * scale,
      kaiju.facing,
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

export function renderTacticalBoard(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  op: TacticalOperationState,
  opts: TacticalRenderOptions
): void {
  const m = getTacticalBoardMetrics(canvasW, canvasH, op.width, op.height);
  const { tileW, tileH, scale } = m;
  const hw = tileW * 0.5;
  const hh = tileH * 0.5;

  // 1. Atmospheric Perlis dusk-slate tactical backdrop (makes the elevated Bandar Kangar block pop!)
  const bg = ctx.createLinearGradient(0, 0, 0, canvasH);
  bg.addColorStop(0, '#111E2D');
  bg.addColorStop(0.55, '#192C40');
  bg.addColorStop(1, '#101B27');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvasW, canvasH);

  // Subtle architectural grid lines in backdrop
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx < canvasW; gx += 40) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, canvasH);
    ctx.stroke();
  }

  // 2. Elevated 3D concrete/earth slab skirt along the south-west and south-east edges
  const slabDepth = Math.round(22 * scale);
  const swCorner = tacticalGridToScreen(0, op.height, m);
  const southCorner = tacticalGridToScreen(op.width, op.height, m);
  const seCorner = tacticalGridToScreen(op.width, 0, m);

  // Drop shadow beneath floating board
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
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

  // 3. Base terrain layer (back-to-front)
  for (let y = 0; y < op.height; y++) {
    for (let x = 0; x < op.width; x++) {
      const tile = getTacticalTile(op, x, y);
      if (tile) drawTileBase(ctx, tile, m, opts.animTime);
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
        fillDiamond(ctx, pt.x, pt.y + 1, tileW * 0.9, tileH * 0.9, 'rgba(250, 204, 21, 0.3)', '#FACC15', 2);
        // Crosshair tick marks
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

  // 5. Threat overlays + 2x2 Kaiju ground footprint outline (always visible beneath tall art!)
  drawThreatOverlays(ctx, op, opts.forecast, m, opts.animTime);

  // 5b. Live Planned Evacuation Routes (shortest-path preview & blocker markers beneath sprites)
  const selectedUnitObj = op.units.find((u) => u.id === opts.selectedUnitId) ?? null;
  const isNurseEscortMode =
    selectedUnitObj?.role === 'nurse' &&
    opts.actionMode === 'action' &&
    !selectedUnitObj.actedThisRound;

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
        // Draw full planned shortest route
        ctx.strokeStyle = isFocused ? '#34D399' : 'rgba(52, 211, 153, 0.72)';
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

        // Step waypoint dots (highlight first 2 steps when nurse escort is active, else 1 auto-step)
        const previewSteps = isNurseEscortMode ? 2 : 1;
        for (let i = 1; i < plan.path.length; i++) {
          const sp = tacticalGridToScreen(plan.path[i].x, plan.path[i].y, m);
          const isImmediate = i <= previewSteps;
          ctx.fillStyle = isImmediate ? '#6EE7B7' : 'rgba(52, 211, 153, 0.65)';
          ctx.beginPath();
          ctx.arc(sp.x, sp.y + hh, (isImmediate ? 3.8 : 2.6) * scale, 0, Math.PI * 2);
          ctx.fill();
        }

        // Direction arrow into the final safe pickup tile
        const prevGrid = plan.path[plan.path.length - 2];
        const endGrid = plan.path[plan.path.length - 1];
        const endSp = tacticalGridToScreen(endGrid.x, endGrid.y, m);
        const dx = endGrid.x - prevGrid.x;
        const dy = endGrid.y - prevGrid.y;
        const endDir: Direction = dx > 0 ? 'E' : dx < 0 ? 'W' : dy > 0 ? 'S' : 'N';
        drawDirectionArrowIso(ctx, endSp.x, endSp.y + hh - 2 * scale, endDir, scale, '#34D399');
      } else if (!plan.reachable && plan.blockedAt) {
        // Draw dashed amber-red indicator toward the blocking obstacle
        const startSp = tacticalGridToScreen(civ.x, civ.y, m);
        const blkSp = tacticalGridToScreen(plan.blockedAt.x, plan.blockedAt.y, m);
        ctx.strokeStyle = isFocused ? '#F87171' : 'rgba(248, 113, 113, 0.7)';
        ctx.lineWidth = Math.max(1.8, 2.2 * scale);
        ctx.setLineDash([4 * scale, 4 * scale]);
        ctx.beginPath();
        ctx.moveTo(startSp.x, startSp.y + hh);
        ctx.lineTo(blkSp.x, blkSp.y + hh);
        ctx.stroke();
        ctx.setLineDash([]);

        // Crisp blocker "×" mark on the blocking tile
        const r = 5.5 * scale;
        ctx.strokeStyle = '#FCA5A5';
        ctx.lineWidth = Math.max(2, 2.2 * scale);
        ctx.beginPath();
        ctx.moveTo(blkSp.x - r, blkSp.y + hh - r * 0.6);
        ctx.lineTo(blkSp.x + r, blkSp.y + hh + r * 0.6);
        ctx.moveTo(blkSp.x + r, blkSp.y + hh - r * 0.6);
        ctx.lineTo(blkSp.x - r, blkSp.y + hh + r * 0.6);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 6. Hovered tile crisp highlight
  if (opts.hoveredTile) {
    const pt = tacticalGridToScreen(opts.hoveredTile.x, opts.hoveredTile.y, m);
    fillDiamond(ctx, pt.x, pt.y, tileW, tileH, 'rgba(255, 255, 255, 0.14)', '#F8FAFC', 2.2);
  }

  // 7. Depth-sorted structures, civilians, squad units, and 2x2 kaiju
  const drawables: Array<{ depth: number; draw: () => void }> = [];

  for (let y = 0; y < op.height; y++) {
    for (let x = 0; x < op.width; x++) {
      const tile = getTacticalTile(op, x, y);
      if (!tile) continue;
      if (
        tile.terrain === 'clinic_roof' ||
        tile.terrain === 'hall_roof' ||
        tile.terrain === 'market_roof' ||
        tile.terrain === 'residential' ||
        tile.terrain === 'shophouse' ||
        tile.barrierHp > 0 ||
        tile.debris ||
        tile.swarm ||
        tile.shielded ||
        tile.crystalCache ||
        tile.crystalWall ||
        tile.tetherAnchor ||
        tile.serpentSegment ||
        tile.smog
      ) {
        drawables.push({
          depth: x + y + 0.15,
          draw: () => drawTileStructure(ctx, tile, m, opts.animTime),
        });
      }
    }
  }

  // Build active walk override map so civilians visibly step tile-by-tile before disappearing
  const walkByCivId = new Map<string, ActiveCivilianWalk>();
  if (!opts.reducedMotion && !opts.skipAnim && opts.activeCivilianWalks) {
    for (const w of opts.activeCivilianWalks) {
      walkByCivId.set(w.civilianId, w);
    }
  }

  op.civilians.forEach((civ, idx) => {
    const walk = walkByCivId.get(civ.id);
    if (walk && walk.path.length >= 1) {
      const steps = Math.max(0, walk.path.length - 1);
      const walkDur = steps * CIVILIAN_STEP_DURATION_SEC;
      const elapsed = Math.max(0, opts.animTime - walk.startTime);
      const totalDur = walkDur + (walk.evacuated ? CIVILIAN_EVAC_FADE_SEC : 0);
      if (elapsed < totalDur) {
        let gx = walk.path[walk.path.length - 1].x;
        let gy = walk.path[walk.path.length - 1].y;
        let alpha = 1;
        let safeBadge = false;
        if (steps > 0 && elapsed < walkDur) {
          const segFloat = elapsed / CIVILIAN_STEP_DURATION_SEC;
          const segIdx = Math.min(steps - 1, Math.floor(segFloat));
          const frac = segFloat - segIdx;
          const a = walk.path[segIdx];
          const b = walk.path[segIdx + 1];
          gx = a.x + (b.x - a.x) * frac;
          gy = a.y + (b.y - a.y) * frac;
        } else if (walk.evacuated) {
          const fadeFrac = (elapsed - walkDur) / Math.max(0.05, CIVILIAN_EVAC_FADE_SEC);
          alpha = Math.max(0, 1 - fadeFrac * 0.9);
          safeBadge = true;
        }
        drawables.push({
          depth: gx + gy + 0.45,
          draw: () =>
            drawTacticalCivilian(ctx, civ, idx, m, opts.animTime, Boolean(opts.reducedMotion), {
              gx,
              gy,
              alpha,
              safeBadge,
            }),
        });
        return;
      }
    }

    if (!civ.evacuated && civ.hp > 0) {
      drawables.push({
        depth: civ.x + civ.y + 0.45,
        draw: () => drawTacticalCivilian(ctx, civ, idx, m, opts.animTime, Boolean(opts.reducedMotion)),
      });
    }
  });

  for (const unit of op.units) {
    if (unit.hp > 0) {
      drawables.push({
        depth: unit.x + unit.y + 0.5,
        draw: () =>
          drawTacticalUnit(
            ctx,
            unit,
            m,
            opts.selectedUnitId === unit.id,
            opts.animTime,
            Boolean(opts.reducedMotion)
          ),
      });
    }
  }

  // Kaiju depth centered on the front-most tile of its 2x2 footprint
  drawables.push({
    depth: op.kaiju.x + op.kaiju.w - 1 + (op.kaiju.y + op.kaiju.h - 1) + 0.55,
    draw: () => drawTacticalKaiju(ctx, op, m, opts),
  });

  drawables.sort((a, b) => a.depth - b.depth);
  for (const d of drawables) {
    d.draw();
  }

  // 8. Landmark Labels (clamped softly inside canvas width so narrow phone viewports never clip labels)
  ctx.save();
  ctx.font = `bold ${Math.max(8, Math.round(9.2 * scale))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  const clinicLabel = scale < 0.72 ? 'KLINIK KANGAR' : 'KLINIK KESIHATAN BANDAR KANGAR';
  if (op.operationId === 'op_tutorial_bius') {
    const kPos = tacticalGridToScreen(2.6, 6, m);
    const zPos = tacticalGridToScreen(8, 6, m);
    drawMapLabel(ctx, kPos.x, kPos.y + tileH + 14 * scale, clinicLabel, canvasW);
    drawMapLabel(ctx, zPos.x, zPos.y - 12 * scale, 'ZON SELAMAT', canvasW);
  } else if (isNcdOperation(op)) {
    const kPos = tacticalGridToScreen(1.5, 6, m);
    const dPos = tacticalGridToScreen(6.5, 6, m);
    drawMapLabel(ctx, kPos.x, kPos.y + tileH + 14 * scale, clinicLabel, canvasW);
    drawMapLabel(ctx, dPos.x, dPos.y + tileH + 14 * scale, 'DEWAN KOMUNITI', canvasW);
  } else {
    const pPos = tacticalGridToScreen(1.5, 2, m);
    const tPos = tacticalGridToScreen(6.5, 2, m);
    drawMapLabel(ctx, pPos.x, pPos.y - 26 * scale, 'PASAR PAGI KANGAR', canvasW);
    drawMapLabel(ctx, tPos.x, tPos.y - 26 * scale, 'TAMAN PERUMAHAN', canvasW);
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
