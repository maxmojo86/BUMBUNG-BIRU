import { FIXTURE_DEFS, ROOM_DEFS } from '../sim/data';
import {
  evaluateRoomReadiness,
  validateDoorPlacement,
  validateFixturePlacement,
  validateRoomPlacement,
} from '../sim/mapBuilder';
import { getTile, hasDoorBetween, rotateOffset } from '../sim/pathfinding';
import {
  Direction,
  Fixture,
  FixtureKind,
  GridPos,
  Patient,
  Room,
  RoomKind,
  Rotation,
  SimState,
  StaffMember,
} from '../sim/types';
import {
  getBenchSlotGeometry,
  getPatientBenchVisualState,
  PatientBenchVisualState,
  syncVisualBenchSeating,
} from './benchSeating';
import { getUpgradeEntry } from '../sim/upgrades';
import type { DialogueCanvasVisuals, SpeechBubbleVisual } from '../dialogue/types';
import {
  ActorHitBounds,
  ActorSpriteOverride,
  tryDrawPatientSprite,
  tryDrawStaffSprite,
} from './characterSprites';
import { isPatientSuccessfullyRecovered, resolvePatientAppearance } from './cosmetics';
import {
  tryDrawBenchPartSprite,
  tryDrawClinicPropSprite,
  tryDrawDoorThresholdArt,
  tryDrawFloorTileSprite,
  tryDrawWallArtSegment,
} from './propSpriteCache';

export const TILE_W = 68;
export const TILE_H = 34;

export interface Camera {
  panX: number;
  panY: number;
  zoom: number;
}

export type ToolMode =
  | { type: 'select' }
  | { type: 'build_room'; kind: RoomKind }
  | { type: 'place_door' }
  | { type: 'place_fixture'; kind: FixtureKind; rotation: Rotation };

export interface HoverState {
  tile: GridPos | null;
  edgeDir: Direction;
  dragStart: GridPos | null;
}

export interface SelectionState {
  kind: 'none' | 'room' | 'patient' | 'staff' | 'tile';
  id?: string;
  tile?: GridPos;
}

export function gridToScreen(gx: number, gy: number, cam: Camera): { x: number; y: number } {
  return {
    x: (gx - gy) * (TILE_W * 0.5) * cam.zoom + cam.panX,
    y: (gx + gy) * (TILE_H * 0.5) * cam.zoom + cam.panY,
  };
}

export function screenToGridFloat(sx: number, sy: number, cam: Camera): { gx: number; gy: number } {
  const dx = (sx - cam.panX) / cam.zoom;
  const dy = (sy - cam.panY) / cam.zoom;
  const gx = (dx / (TILE_W * 0.5) + dy / (TILE_H * 0.5)) * 0.5;
  const gy = (dy / (TILE_H * 0.5) - dx / (TILE_W * 0.5)) * 0.5;
  return { gx, gy };
}

export function screenToTileAndEdge(
  sx: number,
  sy: number,
  cam: Camera,
  width: number,
  height: number
): { tile: GridPos | null; edgeDir: Direction } {
  const { gx, gy } = screenToGridFloat(sx, sy, cam);
  const tx = Math.floor(gx);
  const ty = Math.floor(gy);
  if (tx < 0 || ty < 0 || tx >= width || ty >= height) {
    return { tile: null, edgeDir: 'S' };
  }
  const fx = gx - tx;
  const fy = gy - ty;
  // Determine nearest edge inside tile [0..1, 0..1]
  const dists: Array<{ dir: Direction; d: number }> = [
    { dir: 'N', d: fy },
    { dir: 'S', d: 1 - fy },
    { dir: 'W', d: fx },
    { dir: 'E', d: 1 - fx },
  ];
  dists.sort((a, b) => a.d - b.d);
  return { tile: { x: tx, y: ty }, edgeDir: dists[0].dir };
}

// Latest rendered actor hit bounds (incorporating manifest visibleBounds) for accurate tap selection
const lastRenderedActorBounds = new Map<string, ActorHitBounds>();

function pointInBounds(sx: number, sy: number, b: ActorHitBounds, pad: number): boolean {
  return sx >= b.x - pad && sx <= b.x + b.w + pad && sy >= b.y - pad && sy <= b.y + b.h + pad;
}

export function hitTestEntity(
  state: SimState,
  sx: number,
  sy: number,
  cam: Camera,
  dialogueVisuals?: DialogueCanvasVisuals | null
): SelectionState {
  const pad = Math.max(4, 4.5 * cam.zoom);

  // 1. Check patients (front-to-back, honouring any staged presentation position & visibleBounds)
  const sortedPatients = [...state.patients]
    .filter((p) => p.state !== 'finished')
    .sort((a, b) => {
      const ovA = dialogueVisuals?.actorOverrides[a.id];
      const ovB = dialogueVisuals?.actorOverrides[b.id];
      const da = (ovA?.stagedX ?? a.x) + (ovA?.stagedY ?? a.y);
      const db = (ovB?.stagedX ?? b.x) + (ovB?.stagedY ?? b.y);
      return db - da;
    });

  for (const p of sortedPatients) {
    const b = lastRenderedActorBounds.get(p.id);
    if (b && pointInBounds(sx, sy, b, pad)) {
      return { kind: 'patient', id: p.id };
    }
    const ov = dialogueVisuals?.actorOverrides[p.id];
    const bv =
      ov?.stagedX !== undefined
        ? null
        : getPatientBenchVisualState(p.id, performance.now() / 1000);
    const gx = bv
      ? bv.standGx + (bv.seatGx - bv.standGx) * bv.seatBlend01
      : (ov?.stagedX ?? p.x) + 0.5;
    const gy = bv
      ? bv.standGy + (bv.seatGy - bv.standGy) * bv.seatBlend01
      : (ov?.stagedY ?? p.y) + 0.5;
    const pos = gridToScreen(gx, gy, cam);
    const dx = sx - pos.x;
    const dy = sy - (pos.y - (bv ? 20 : 16) * cam.zoom);
    if (Math.hypot(dx, dy) <= 18 * cam.zoom) {
      return { kind: 'patient', id: p.id };
    }
  }

  // 2. Check staff (exclude staff currently deployed on BIUS tactical operations)
  const sortedStaff = [...state.staff]
    .filter((s) => s.state !== 'deployed')
    .sort((a, b) => {
      const ovA = dialogueVisuals?.actorOverrides[a.id];
      const ovB = dialogueVisuals?.actorOverrides[b.id];
      const da = (ovA?.stagedX ?? a.x) + (ovA?.stagedY ?? a.y);
      const db = (ovB?.stagedX ?? b.x) + (ovB?.stagedY ?? b.y);
      return db - da;
    });
  for (const s of sortedStaff) {
    const b = lastRenderedActorBounds.get(s.id);
    if (b && pointInBounds(sx, sy, b, pad)) {
      return { kind: 'staff', id: s.id };
    }
    const ov = dialogueVisuals?.actorOverrides[s.id];
    const pos = gridToScreen((ov?.stagedX ?? s.x) + 0.5, (ov?.stagedY ?? s.y) + 0.5, cam);
    const dx = sx - pos.x;
    const dy = sy - (pos.y - 18 * cam.zoom);
    if (Math.hypot(dx, dy) <= 18 * cam.zoom) {
      return { kind: 'staff', id: s.id };
    }
  }

  // 3. Check room / tile
  const { tile } = screenToTileAndEdge(sx, sy, cam, state.width, state.height);
  if (tile) {
    const t = getTile(state, tile.x, tile.y);
    if (t?.roomId) {
      return { kind: 'room', id: t.roomId, tile };
    }
    return { kind: 'tile', tile };
  }
  return { kind: 'none' };
}

function drawIsoDiamond(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  cam: Camera,
  fill: string,
  stroke?: string,
  lineWidth = 1
): void {
  const top = gridToScreen(gx, gy, cam);
  const right = gridToScreen(gx + 1, gy, cam);
  const bottom = gridToScreen(gx + 1, gy + 1, cam);
  const left = gridToScreen(gx, gy + 1, cam);

  ctx.beginPath();
  ctx.moveTo(top.x, top.y);
  ctx.lineTo(right.x, right.y);
  ctx.lineTo(bottom.x, bottom.y);
  ctx.lineTo(left.x, left.y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

export const BACK_WALL_H = 30;
export const CUTAWAY_WALL_H = 9;
export const DOOR_JAMB_FRAC = 0.16;

export interface WallSegmentSpec {
  edgeKey: string;
  orientation: 'H' | 'V';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  depth: number;
  heightPx: number;
  faceColor: string;
  topColor: string;
  isExteriorRoofEdge: boolean;
  isDoorJamb: boolean;
  jambEdge: 'start' | 'end' | null;
}

export interface DoorThresholdSpec {
  edgeKey: string;
  orientation: 'H' | 'V';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function isIndoorZone(zone: string | undefined): boolean {
  return zone !== undefined && zone !== 'exterior' && zone !== 'porch' && zone !== 'courtyard';
}

/**
 * Visits every shared tile boundary strictly once and classifies walls, door jambs,
 * and floor-pass door thresholds.
 * - Preserves tall rear walls (BACK_WALL_H), low foreground cutaways (CUTAWAY_WALL_H),
 *   low courtyard borders (CUTAWAY_WALL_H), and exterior cobalt-blue trim.
 * - Splits doorway edges into two jamb segments with a clear open passage and emits
 *   a floor-pass threshold drawn underneath all characters.
 */
export function collectClinicWallLayout(
  state: Pick<SimState, 'width' | 'height' | 'tiles' | 'doors'>
): { walls: WallSegmentSpec[]; thresholds: DoorThresholdSpec[] } {
  const walls: WallSegmentSpec[] = [];
  const thresholds: DoorThresholdSpec[] = [];

  const processEdge = (
    orientation: 'H' | 'V',
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    farX: number,
    farY: number,
    nearX: number,
    nearY: number
  ) => {
    const far = getTile(state, farX, farY);
    const near = getTile(state, nearX, nearY);
    const farIndoor = isIndoorZone(far?.zone);
    const nearIndoor = isIndoorZone(near?.zone);

    if (!farIndoor && !nearIndoor) return;
    if (farIndoor && nearIndoor && far!.roomId === near!.roomId) return;

    const isHorizontal = orientation === 'H';
    let heightPx = CUTAWAY_WALL_H;
    let faceColor = isHorizontal ? '#7FA8A3' : '#719A95';
    let topColor = isHorizontal ? '#D4E2DF' : '#C6D7D4';
    let isExteriorRoofEdge = false;

    if (!farIndoor && nearIndoor) {
      // Near side is indoor; far side is exterior / porch / courtyard / outside map
      if (far?.zone === 'courtyard') {
        heightPx = CUTAWAY_WALL_H;
        faceColor = isHorizontal ? '#85AEA9' : '#749C97';
        topColor = isHorizontal ? '#CFE0DD' : '#C2D5D2';
        isExteriorRoofEdge = false;
      } else {
        heightPx = BACK_WALL_H;
        faceColor = isHorizontal ? '#6C9A95' : '#5B8782';
        topColor = isHorizontal ? '#CFE0DD' : '#C2D5D2';
        isExteriorRoofEdge = true;
      }
    } else if (farIndoor && !nearIndoor) {
      // Far side is indoor; near side is exterior / porch / courtyard / outside map
      if (near?.zone === 'courtyard') {
        heightPx = CUTAWAY_WALL_H;
        faceColor = isHorizontal ? '#7FA8A3' : '#719A95';
        topColor = isHorizontal ? '#D4E2DF' : '#C6D7D4';
        isExteriorRoofEdge = false;
      } else {
        heightPx = CUTAWAY_WALL_H;
        faceColor = isHorizontal ? '#5B8782' : '#4F7772';
        topColor = isHorizontal ? '#D4E2DF' : '#C6D7D4';
        isExteriorRoofEdge = true;
      }
    } else if (farIndoor && nearIndoor) {
      // Interior wall between two distinct indoor areas (room vs corridor/hall or room vs room)
      if (near!.roomId !== null) {
        // Rear N/W wall of the near room
        heightPx = BACK_WALL_H;
        faceColor = isHorizontal ? '#85AEA9' : '#749C97';
        topColor = isHorizontal ? '#CFE0DD' : '#C2D5D2';
      } else {
        // Foreground S/E cutaway wall of the far room
        heightPx = CUTAWAY_WALL_H;
        faceColor = isHorizontal ? '#7FA8A3' : '#719A95';
        topColor = isHorizontal ? '#D4E2DF' : '#C6D7D4';
      }
    }

    const edgeKey = `${orientation}:${x1},${y1}-${x2},${y2}`;
    const hasDoor = Boolean(far && near && hasDoorBetween(state, farX, farY, nearX, nearY));

    if (hasDoor) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const j1x2 = x1 + dx * DOOR_JAMB_FRAC;
      const j1y2 = y1 + dy * DOOR_JAMB_FRAC;
      const j2x1 = x1 + dx * (1 - DOOR_JAMB_FRAC);
      const j2y1 = y1 + dy * (1 - DOOR_JAMB_FRAC);

      thresholds.push({
        edgeKey,
        orientation,
        x1: j1x2,
        y1: j1y2,
        x2: j2x1,
        y2: j2y1,
      });

      walls.push({
        edgeKey: `${edgeKey}:jamb0`,
        orientation,
        x1,
        y1,
        x2: j1x2,
        y2: j1y2,
        depth: (x1 + j1x2) * 0.5 + (y1 + j1y2) * 0.5,
        heightPx,
        faceColor,
        topColor,
        isExteriorRoofEdge,
        isDoorJamb: true,
        jambEdge: 'end',
      });

      walls.push({
        edgeKey: `${edgeKey}:jamb1`,
        orientation,
        x1: j2x1,
        y1: j2y1,
        x2,
        y2,
        depth: (j2x1 + x2) * 0.5 + (j2y1 + y2) * 0.5,
        heightPx,
        faceColor,
        topColor,
        isExteriorRoofEdge,
        isDoorJamb: true,
        jambEdge: 'start',
      });
      return;
    }

    walls.push({
      edgeKey,
      orientation,
      x1,
      y1,
      x2,
      y2,
      depth: (x1 + x2) * 0.5 + (y1 + y2) * 0.5,
      heightPx,
      faceColor,
      topColor,
      isExteriorRoofEdge,
      isDoorJamb: false,
      jambEdge: null,
    });
  };

  // Visit every horizontal shared boundary once
  for (let y = 0; y <= state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      processEdge('H', x, y, x + 1, y, x, y - 1, x, y);
    }
  }

  // Visit every vertical shared boundary once
  for (let x = 0; x <= state.width; x++) {
    for (let y = 0; y < state.height; y++) {
      processEdge('V', x, y, x, y + 1, x - 1, y, x, y);
    }
  }

  return { walls, thresholds };
}

function drawDoorThreshold(
  ctx: CanvasRenderingContext2D,
  threshold: DoorThresholdSpec,
  cam: Camera
): void {
  const p1 = gridToScreen(threshold.x1, threshold.y1, cam);
  const p2 = gridToScreen(threshold.x2, threshold.y2, cam);

  ctx.save();
  ctx.lineCap = 'butt';
  const drewArt = tryDrawDoorThresholdArt(ctx, threshold.orientation, p1, p2, cam.zoom);

  if (!drewArt) {
    ctx.strokeStyle = 'rgba(126, 90, 60, 0.85)';
    ctx.lineWidth = Math.max(2.2, 3.6 * cam.zoom);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  }

  // Single crisp projected threshold seam aligning cleanly with adjoining jambs
  ctx.strokeStyle = drewArt ? 'rgba(68, 76, 84, 0.42)' : 'rgba(235, 222, 200, 0.72)';
  ctx.lineWidth = Math.max(1, 1.2 * cam.zoom);
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.stroke();
  ctx.restore();
}

function drawWallSegment(
  ctx: CanvasRenderingContext2D,
  wall: WallSegmentSpec,
  cam: Camera
): void {
  const p1 = gridToScreen(wall.x1, wall.y1, cam);
  const p2 = gridToScreen(wall.x2, wall.y2, cam);
  const h = wall.heightPx * cam.zoom;

  const drewArt = tryDrawWallArtSegment(
    ctx,
    wall.orientation,
    p1,
    p2,
    h,
    wall.isDoorJamb,
    wall.jambEdge
  );

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.lineTo(p2.x, p2.y - h);
  ctx.lineTo(p1.x, p1.y - h);
  ctx.closePath();

  if (!drewArt) {
    ctx.fillStyle = wall.faceColor;
    ctx.fill();
  } else if (wall.orientation === 'V') {
    // Subtle directional shade on +Y faces so adjoining H/V corners read crisply without seam lines
    ctx.fillStyle = 'rgba(22, 42, 62, 0.06)';
    ctx.fill();
  }

  // Single baseboard / skirting line drawn once from the exact projected floor endpoints
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.strokeStyle = 'rgba(40, 56, 68, 0.42)';
  ctx.lineWidth = Math.max(1.2, 1.7 * cam.zoom);
  ctx.stroke();

  // Single top cap trim drawn once from the exact projected top endpoints so adjoining walls meet cleanly
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y - h);
  ctx.lineTo(p2.x, p2.y - h);
  ctx.strokeStyle = wall.isExteriorRoofEdge ? '#1D4E9E' : wall.topColor;
  ctx.lineWidth = wall.isExteriorRoofEdge
    ? Math.max(2.6, 4.2 * cam.zoom)
    : Math.max(1.6, 2.5 * cam.zoom);
  ctx.stroke();

  // Single subtle top edge highlight on exterior blue roof trim
  if (wall.isExteriorRoofEdge) {
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y - h - 0.8 * cam.zoom);
    ctx.lineTo(p2.x, p2.y - h - 0.8 * cam.zoom);
    ctx.strokeStyle = 'rgba(130, 182, 245, 0.48)';
    ctx.lineWidth = Math.max(0.8, 1.0 * cam.zoom);
    ctx.stroke();
  }

  // Subtle vertical frame accent on the doorway-facing side of each jamb
  if (wall.isDoorJamb && wall.jambEdge) {
    const jp = wall.jambEdge === 'end' ? p2 : p1;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(jp.x, jp.y);
    ctx.lineTo(jp.x, jp.y - h);
    ctx.strokeStyle = drewArt ? 'rgba(29, 78, 158, 0.62)' : '#7E5A3C';
    ctx.lineWidth = Math.max(1.2, 1.8 * cam.zoom);
    ctx.stroke();
  }
  ctx.restore();
}

export function isStationaryPatient(p: Pick<Patient, 'state' | 'path'>): boolean {
  return (p.state === 'waiting' || p.state === 'being_served') && p.path.length === 0;
}

function drawIsoBox(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  w: number,
  d: number,
  h: number,
  cam: Camera,
  topCol: string,
  leftCol: string,
  rightCol: string,
  offsetX = 0,
  offsetY = 0
): void {
  const x0 = gx + offsetX;
  const y0 = gy + offsetY;
  const z = h * cam.zoom;

  const pTop = gridToScreen(x0, y0, cam);
  const pRight = gridToScreen(x0 + w, y0, cam);
  const pBot = gridToScreen(x0 + w, y0 + d, cam);
  const pLeft = gridToScreen(x0, y0 + d, cam);

  // Left-facing side (South-West)
  ctx.beginPath();
  ctx.moveTo(pLeft.x, pLeft.y);
  ctx.lineTo(pBot.x, pBot.y);
  ctx.lineTo(pBot.x, pBot.y - z);
  ctx.lineTo(pLeft.x, pLeft.y - z);
  ctx.closePath();
  ctx.fillStyle = leftCol;
  ctx.fill();
  ctx.strokeStyle = 'rgba(26,36,43,0.22)';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // Right-facing side (South-East)
  ctx.beginPath();
  ctx.moveTo(pBot.x, pBot.y);
  ctx.lineTo(pRight.x, pRight.y);
  ctx.lineTo(pRight.x, pRight.y - z);
  ctx.lineTo(pBot.x, pBot.y - z);
  ctx.closePath();
  ctx.fillStyle = rightCol;
  ctx.fill();
  ctx.stroke();

  // Top face
  ctx.beginPath();
  ctx.moveTo(pTop.x, pTop.y - z);
  ctx.lineTo(pRight.x, pRight.y - z);
  ctx.lineTo(pBot.x, pBot.y - z);
  ctx.lineTo(pLeft.x, pLeft.y - z);
  ctx.closePath();
  ctx.fillStyle = topCol;
  ctx.fill();
  ctx.stroke();
}

function drawFixture(
  ctx: CanvasRenderingContext2D,
  fixture: Fixture,
  cam: Camera,
  alpha = 1,
  animTime = 0,
  isActiveTreatment = false
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  const { x, y, kind } = fixture;
  const z = cam.zoom;
  const hasStock = fixture.maxStock === undefined || (fixture.stock ?? 0) > 0;

  // Prefer calibrated front/rear clinic prop sprite projected to the tile centre (x + 0.5, y + 0.5)
  // (benches stay on split-layer drawBenchParts for seated-patient depth interleaving;
  //  floor-placed wall_fan uses the procedural standing fan;
  //  specialist & combination units stay on color-coded procedural forms for instant visual distinction)
  const tileCenter = gridToScreen(x + 0.5, y + 0.5, cam);
  const drewSprite = tryDrawClinicPropSprite(
    ctx,
    fixture,
    tileCenter.x,
    tileCenter.y,
    z,
    alpha,
    hasStock
  );

  if (!drewSprite) switch (kind) {
    case 'registration_desk': {
      drawIsoBox(ctx, x, y, 0.84, 0.84, 15, cam, '#D8C39E', '#B39870', '#967D58', 0.08, 0.08);
      drawIsoBox(ctx, x, y, 0.14, 0.72, 24, cam, '#9CC6E8', '#7FAFD8', '#5E92C0', 0.72, 0.14);
      drawIsoBox(ctx, x, y, 0.25, 0.35, 22, cam, '#2C3A45', '#1F2A33', '#172028', 0.24, 0.3);
      break;
    }
    case 'fast_reg_terminal': {
      // Slim cobalt-and-white self-scan / fast follow-up terminal
      drawIsoBox(ctx, x, y, 0.46, 0.46, 5, cam, '#3B5670', '#2A3F54', '#1F3042', 0.27, 0.27);
      drawIsoBox(ctx, x, y, 0.24, 0.24, 24, cam, '#E6EEF5', '#C2D1E0', '#A3B6CA', 0.38, 0.38);
      drawIsoBox(ctx, x, y, 0.42, 0.22, 28, cam, '#1D4E9E', '#173E7E', '#112E5E', 0.29, 0.39);
      drawIsoBox(ctx, x, y, 0.34, 0.16, 26, cam, '#6FE3F2', '#3CB8CC', '#2A93A6', 0.33, 0.43);
      break;
    }
    case 'screening_desk': {
      drawIsoBox(ctx, x, y, 0.82, 0.82, 13, cam, '#E6E2D6', '#C8C2B4', '#ACA596', 0.09, 0.09);
      drawIsoBox(ctx, x, y, 0.42, 0.48, 15, cam, '#4C9A8E', '#3A7C72', '#2E665E', 0.28, 0.22);
      break;
    }
    case 'vitals_monitor': {
      drawIsoBox(ctx, x, y, 0.44, 0.44, 5, cam, '#6C7A82', '#525F66', '#3E484E', 0.28, 0.28);
      drawIsoBox(ctx, x, y, 0.14, 0.14, 24, cam, '#BAC5CC', '#9AA7B0', '#818F98', 0.43, 0.43);
      drawIsoBox(ctx, x, y, 0.36, 0.26, 26, cam, '#26474A', '#1E8B7E', '#196C62', 0.32, 0.37);
      break;
    }
    case 'vitals_trolley': {
      // Wheeled stainless vitals cart with teal trim + dual cuff/pulse-ox screen
      drawIsoBox(ctx, x, y, 0.64, 0.54, 14, cam, '#E8EFF2', '#C5D3D9', '#A8BAC2', 0.18, 0.23);
      drawIsoBox(ctx, x, y, 0.56, 0.46, 17, cam, '#2A8577', '#206B60', '#18544B', 0.22, 0.27);
      drawIsoBox(ctx, x, y, 0.34, 0.22, 26, cam, '#1F3A44', '#2EB39C', '#228776', 0.32, 0.34);
      break;
    }
    case 'consultation_desk': {
      drawIsoBox(ctx, x, y, 0.86, 0.82, 14, cam, '#D6B78D', '#B6956B', '#9A7B55', 0.07, 0.09);
      drawIsoBox(ctx, x, y, 0.24, 0.34, 22, cam, '#2A3844', '#1D2933', '#365878', 0.2, 0.24);
      drawIsoBox(ctx, x, y, 0.22, 0.28, 15, cam, '#5089C6', '#3A6FA8', '#2E5C8F', 0.55, 0.42);
      break;
    }
    case 'exam_bed': {
      drawIsoBox(ctx, x, y, 0.86, 0.86, 10, cam, '#D9ECE7', '#B2D1C9', '#94B8AF', 0.07, 0.07);
      drawIsoBox(ctx, x, y, 0.32, 0.56, 13, cam, '#F8F9FA', '#DCE3E6', '#C6D0D4', 0.14, 0.22);
      break;
    }
    case 'integrated_exam_set': {
      // Compact diagnostic column with warm exam light & instrument cradle
      drawIsoBox(ctx, x, y, 0.52, 0.52, 12, cam, '#DCE6EB', '#BAC8D0', '#9BAEB8', 0.24, 0.24);
      drawIsoBox(ctx, x, y, 0.26, 0.26, 26, cam, '#2B6CB0', '#20538A', '#183F6B', 0.37, 0.37);
      drawIsoBox(ctx, x, y, 0.34, 0.22, 29, cam, '#F7E7A6', '#DFC874', '#C4AC56', 0.33, 0.39);
      break;
    }
    case 'pharmacy_counter': {
      drawIsoBox(ctx, x, y, 0.86, 0.86, 16, cam, '#E8EEF5', '#BCC9D8', '#99ABC0', 0.07, 0.07);
      drawIsoBox(ctx, x, y, 0.86, 0.16, 21, cam, '#1D4E9E', '#163D7D', '#102D5E', 0.07, 0.74);
      break;
    }
    case 'med_shelf': {
      drawIsoBox(ctx, x, y, 0.78, 0.78, 28, cam, '#D8E0E8', '#B8C4D0', '#96A5B4', 0.11, 0.11);
      drawIsoBox(ctx, x, y, 0.64, 0.2, 22, cam, '#4C9A8E', '#3A7D72', '#2E665D', 0.18, 0.55);
      break;
    }
    case 'prepack_med_rack': {
      // Tiered rapid-dispense rack with color-coded pre-packed pouches (dimmed when empty)
      drawIsoBox(ctx, x, y, 0.74, 0.68, 27, cam, '#E3ECF5', '#BDCBD9', '#9BAEC2', 0.13, 0.16);
      if (hasStock) {
        drawIsoBox(ctx, x, y, 0.58, 0.24, 22, cam, '#2A9D8F', '#217E73', '#196259', 0.21, 0.52);
        drawIsoBox(ctx, x, y, 0.58, 0.24, 14, cam, '#E9C46A', '#CFA84E', '#B08D3B', 0.21, 0.52);
      } else {
        drawIsoBox(ctx, x, y, 0.58, 0.22, 16, cam, '#A3B0BC', '#8B98A5', '#74818E', 0.21, 0.52);
      }
      break;
    }
    case 'obs_bed': {
      drawIsoBox(ctx, x, y, 0.88, 0.86, 11, cam, '#D6E3F2', '#AAC1DC', '#8DA7C6', 0.06, 0.07);
      drawIsoBox(ctx, x, y, 0.3, 0.6, 14, cam, '#FFFFFF', '#E3E8EE', '#CBD4DE', 0.12, 0.2);
      drawIsoBox(ctx, x, y, 0.38, 0.78, 12.5, cam, '#D69A52', '#BA7F3B', '#9C682B', 0.48, 0.11);
      break;
    }
    case 'obs_monitor': {
      drawIsoBox(ctx, x, y, 0.42, 0.42, 4, cam, '#78868E', '#5D6A72', '#48545B', 0.29, 0.29);
      drawIsoBox(ctx, x, y, 0.1, 0.1, 30, cam, '#CDD6DC', '#AEB9C0', '#95A2AA', 0.45, 0.45);
      drawIsoBox(ctx, x, y, 0.22, 0.18, 27, cam, '#DCEFF8', '#B2D9EC', '#8FC4DF', 0.54, 0.41);
      break;
    }
    case 'extra_obs_chair': {
      // Monitored reclining observation chair + mini IV telemetry pole
      drawIsoBox(ctx, x, y, 0.72, 0.72, 9, cam, '#5C8FC9', '#4573A8', '#355D8C', 0.14, 0.14);
      drawIsoBox(ctx, x, y, 0.72, 0.22, 20, cam, '#4879B5', '#366094', '#284C78', 0.14, 0.14);
      drawIsoBox(ctx, x, y, 0.12, 0.12, 28, cam, '#C6D4DE', '#A0B2BF', '#8295A3', 0.76, 0.14);
      drawIsoBox(ctx, x, y, 0.24, 0.18, 25, cam, '#2EB39C', '#228F7C', '#186E5F', 0.7, 0.12);
      break;
    }
    case 'rest_table': {
      drawIsoBox(ctx, x, y, 0.78, 0.78, 12, cam, '#D4B68A', '#B59466', '#977950', 0.11, 0.11);
      drawIsoBox(ctx, x, y, 0.24, 0.24, 19, cam, '#F2F0EA', '#D4D0C6', '#B8B3A7', 0.36, 0.36);
      break;
    }
    case 'rest_chair': {
      drawIsoBox(ctx, x, y, 0.64, 0.64, 8, cam, '#6B8B74', '#52705B', '#405A47', 0.18, 0.18);
      drawIsoBox(ctx, x, y, 0.64, 0.18, 17, cam, '#5B7A64', '#46614E', '#354C3C', 0.18, 0.18);
      break;
    }
    case 'recliner_chair': {
      // Plush ergonomic recliner chair with extended footrest & headrest
      drawIsoBox(ctx, x, y, 0.78, 0.76, 9, cam, '#4A8C6F', '#397058', '#2B5945', 0.11, 0.12);
      drawIsoBox(ctx, x, y, 0.78, 0.22, 21, cam, '#3F7D62', '#30634D', '#244C3B', 0.11, 0.12);
      drawIsoBox(ctx, x, y, 0.54, 0.18, 24, cam, '#7BB59B', '#5F9980', '#4A7D67', 0.23, 0.13);
      break;
    }
    case 'bench': {
      drawBenchParts(ctx, x, y, fixture.rotation, cam, 'base_and_back', false);
      if (alpha < 0.99 || fixture.id === 'preview') {
        drawBenchParts(ctx, x, y, fixture.rotation, cam, 'foreground_backrest', false);
      }
      break;
    }
    case 'backrest_bench': {
      drawBenchParts(ctx, x, y, fixture.rotation, cam, 'base_and_back', true);
      if (alpha < 0.99 || fixture.id === 'preview') {
        drawBenchParts(ctx, x, y, fixture.rotation, cam, 'foreground_backrest', true);
      }
      break;
    }
    case 'wall_fan': {
      // Clinic oscillating air circulator stand with animated spinning blades
      drawIsoBox(ctx, x, y, 0.38, 0.38, 4, cam, '#5D707D', '#475762', '#37444D', 0.31, 0.31);
      drawIsoBox(ctx, x, y, 0.12, 0.12, 24, cam, '#C6D2DA', '#A4B4BE', '#8A9AA6', 0.44, 0.44);
      const fanPos = gridToScreen(x + 0.5, y + 0.5, cam);
      const fy = fanPos.y - 25 * z;
      ctx.beginPath();
      ctx.arc(fanPos.x, fy, 9.5 * z, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(232, 243, 248, 0.9)';
      ctx.fill();
      ctx.strokeStyle = '#2B5B8C';
      ctx.lineWidth = Math.max(1.2, 1.8 * z);
      ctx.stroke();
      const spin = animTime * 9;
      ctx.strokeStyle = '#3876A8';
      ctx.lineWidth = Math.max(1.4, 2.2 * z);
      for (let i = 0; i < 3; i++) {
        const a = spin + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.moveTo(fanPos.x, fy);
        ctx.lineTo(fanPos.x + Math.cos(a) * 7.2 * z, fy + Math.sin(a) * 5.2 * z);
        ctx.stroke();
      }
      break;
    }
    case 'sign': {
      drawIsoBox(ctx, x, y, 0.36, 0.36, 3, cam, '#7A868E', '#5D6870', '#4A545B', 0.32, 0.32);
      drawIsoBox(ctx, x, y, 0.12, 0.12, 24, cam, '#BDC7CE', '#9AA6AE', '#808D96', 0.44, 0.44);
      drawIsoBox(ctx, x, y, 0.56, 0.14, 27, cam, '#1D4E9E', '#173F80', '#113063', 0.22, 0.43);
      break;
    }
    case 'spec_bayang': {
      // Lampu Penjajar Bayang: brass-and-cobalt parabolic alignment lamp
      drawIsoBox(ctx, x, y, 0.48, 0.48, 6, cam, '#3C4E63', '#2B3A4D', '#1E2A38', 0.26, 0.26);
      drawIsoBox(ctx, x, y, 0.16, 0.16, 25, cam, '#D1A447', '#B38832', '#946F24', 0.42, 0.42);
      drawIsoBox(ctx, x, y, 0.44, 0.32, 30, cam, '#F7D26A', '#D9A73B', '#B88725', 0.28, 0.34);
      break;
    }
    case 'spec_otot': {
      // Pelaras Sendi Senyap: acoustic dampening gantry with terracotta rings
      drawIsoBox(ctx, x, y, 0.68, 0.62, 10, cam, '#43515C', '#313D47', '#242E36', 0.16, 0.19);
      drawIsoBox(ctx, x, y, 0.54, 0.44, 22, cam, '#DF6F52', '#C2583D', '#A3452E', 0.23, 0.28);
      drawIsoBox(ctx, x, y, 0.3, 0.3, 25, cam, '#F5ECE6', '#D9CBC2', '#C2B2A7', 0.35, 0.35);
      break;
    }
    case 'spec_pipi': {
      // Topeng Imbang Tekanan: mauve-accented pressure equilibrium console
      drawIsoBox(ctx, x, y, 0.62, 0.62, 14, cam, '#EDE7EF', '#CFC5D4', '#B5A8BC', 0.19, 0.19);
      drawIsoBox(ctx, x, y, 0.46, 0.42, 23, cam, '#C06FA1', '#A15685', '#85426C', 0.27, 0.29);
      drawIsoBox(ctx, x, y, 0.24, 0.24, 28, cam, '#D8F1F8', '#A8D8E6', '#85BED1', 0.38, 0.38);
      break;
    }
    case 'spec_sendi': {
      // Acuan Sendi Suam: warm terracotta therapeutic mold cradle
      drawIsoBox(ctx, x, y, 0.72, 0.66, 13, cam, '#D9A773', '#BD8B59', '#9E7144', 0.14, 0.17);
      drawIsoBox(ctx, x, y, 0.54, 0.46, 19, cam, '#E6B98A', '#C99B6D', '#AD8055', 0.23, 0.27);
      drawIsoBox(ctx, x, y, 0.36, 0.24, 23, cam, '#F5D59B', '#DCBA7E', '#C09F65', 0.32, 0.38);
      break;
    }
    case 'spec_piksel': {
      // Penapis Piksel: indigo/cyan optical de-pixelation screen frame
      drawIsoBox(ctx, x, y, 0.56, 0.52, 8, cam, '#36415E', '#262F47', '#1B2236', 0.22, 0.24);
      drawIsoBox(ctx, x, y, 0.54, 0.18, 28, cam, '#3593D6', '#2575B0', '#1B5A8A', 0.23, 0.41);
      drawIsoBox(ctx, x, y, 0.44, 0.14, 26, cam, '#7AF0FF', '#4BCFE3', '#33ACC2', 0.28, 0.45);
      break;
    }
    case 'spec_hujan': {
      // Penangkap Awan: copper-and-slate collector funnel & condenser tank
      drawIsoBox(ctx, x, y, 0.56, 0.56, 15, cam, '#6B89A6', '#526F8C', '#3F5973', 0.22, 0.22);
      drawIsoBox(ctx, x, y, 0.22, 0.22, 26, cam, '#C98A55', '#AD7140', '#915C30', 0.39, 0.39);
      drawIsoBox(ctx, x, y, 0.48, 0.48, 30, cam, '#96BFE3', '#75A3CC', '#5A87B0', 0.26, 0.26);
      break;
    }
    case 'combo_pipi_sendi': {
      // Pod Tekanan dan Acuan: twin mauve + clay pod
      drawIsoBox(ctx, x, y, 0.84, 0.8, 12, cam, '#EAE2D7', '#CCC1B2', '#B2A594', 0.08, 0.1);
      drawIsoBox(ctx, x, y, 0.38, 0.62, 27, cam, hasStock ? '#C26EA0' : '#968B92', '#A15482', '#823E66', 0.1, 0.19);
      drawIsoBox(ctx, x, y, 0.38, 0.62, 27, cam, hasStock ? '#D6995C' : '#9C948B', '#B87E46', '#996534', 0.5, 0.19);
      drawIsoBox(ctx, x, y, 0.56, 0.24, 31, cam, '#F7F2E8', '#DDD6C8', '#C4BCAE', 0.22, 0.38);
      break;
    }
    case 'combo_bayang_hujan': {
      // Kabin Bayang dan Awan: cobalt + amber skylight condenser cabin
      drawIsoBox(ctx, x, y, 0.84, 0.8, 12, cam, '#DCE6F0', '#BAC9D9', '#9EB0C4', 0.08, 0.1);
      drawIsoBox(ctx, x, y, 0.38, 0.62, 28, cam, hasStock ? '#E0AF42' : '#9E9785', '#C29430', '#A17922', 0.1, 0.19);
      drawIsoBox(ctx, x, y, 0.38, 0.62, 28, cam, hasStock ? '#4E8FC7' : '#8593A1', '#3B75A8', '#2C5E8A', 0.5, 0.19);
      drawIsoBox(ctx, x, y, 0.62, 0.36, 32, cam, '#244A75', '#1B3859', '#132840', 0.19, 0.32);
      break;
    }
    case 'combo_piksel_otot': {
      // Stesen Piksel dan Sendi: cyan + coral dual optical-acoustic station
      drawIsoBox(ctx, x, y, 0.84, 0.8, 12, cam, '#DDE3EB', '#BDC6D4', '#A2AEBF', 0.08, 0.1);
      drawIsoBox(ctx, x, y, 0.38, 0.62, 28, cam, hasStock ? '#3B9ED9' : '#8897A3', '#2A7EB3', '#1E638F', 0.1, 0.19);
      drawIsoBox(ctx, x, y, 0.38, 0.62, 28, cam, hasStock ? '#DC6B50' : '#A18A84', '#BF553C', '#9E422C', 0.5, 0.19);
      drawIsoBox(ctx, x, y, 0.54, 0.24, 31, cam, '#73EFF7', '#4ACCD6', '#33AAB5', 0.23, 0.38);
      break;
    }
    case 'vending_machine': {
      // Mesin Layan Diri: cobalt-and-cream chilled drink & snack dispenser
      drawIsoBox(ctx, x, y, 0.72, 0.66, 31, cam, '#1D4E9E', '#163E7F', '#102E61', 0.14, 0.17);
      // Illuminated showcase glass
      drawIsoBox(
        ctx,
        x,
        y,
        0.48,
        0.16,
        24,
        cam,
        hasStock ? '#D8F3FF' : '#9AAAB5',
        hasStock ? '#B2E2F5' : '#83939E',
        hasStock ? '#8ECBE6' : '#6F7E8A',
        0.2,
        0.69
      );
      if (hasStock) {
        drawIsoBox(ctx, x, y, 0.38, 0.1, 20, cam, '#E9B949', '#D1A032', '#B38622', 0.25, 0.74);
        drawIsoBox(ctx, x, y, 0.38, 0.1, 14, cam, '#42A883', '#318A6A', '#246E53', 0.25, 0.74);
      }
      break;
    }
  }

  // Short visual treatment cue when specialist/combination/upgrade fixture is actively operating!
  if (isActiveTreatment && alpha >= 0.99) {
    const upg = getUpgradeEntry(kind);
    const cueColor = upg?.cueColor ?? '#2A8577';
    const center = gridToScreen(x + 0.5, y + 0.5, cam);
    const pulse = (animTime * 2.2) % 1;
    const radiusX = (10 + pulse * 14) * z;
    const radiusY = (5 + pulse * 7) * z;
    ctx.beginPath();
    ctx.ellipse(center.x, center.y - 18 * z, radiusX, radiusY, 0, 0, Math.PI * 2);
    ctx.strokeStyle = cueColor;
    ctx.globalAlpha = (1 - pulse) * 0.85;
    ctx.lineWidth = Math.max(1.4, 2.2 * z);
    ctx.stroke();

    // Subtle floating glow dot above active device
    const bob = Math.sin(animTime * 6) * 2.5 * z;
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.arc(center.x, center.y - 33 * z + bob, 3.6 * z, 0, Math.PI * 2);
    ctx.fillStyle = cueColor;
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1 * z;
    ctx.stroke();
  }

  // Subtle out-of-stock badge directly over empty stock-bearing fixtures
  if (!hasStock && alpha >= 0.99 && fixture.id !== 'preview') {
    const center = gridToScreen(x + 0.5, y + 0.5, cam);
    const by = center.y - 34 * z;
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = '#B86512';
    ctx.beginPath();
    ctx.roundRect(center.x - 16 * z, by - 6.5 * z, 32 * z, 13 * z, 3 * z);
    ctx.fill();
    ctx.font = `700 ${Math.max(8, Math.round(8.5 * z))}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('STOK 0', center.x, by + 0.5);
  }

  ctx.restore();
}

// Exported so DevSpritePreview can render the exact same rotation-aware KKM blue waiting bench with proper depth occlusion!
export function drawBenchParts(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rotation: Rotation,
  cam: Camera,
  layer: 'base_and_back' | 'foreground_backrest',
  upgraded = false
): void {
  const center = gridToScreen(x + 0.5, y + 0.5, cam);
  if (tryDrawBenchPartSprite(ctx, center.x, center.y, rotation, cam.zoom, layer, upgraded)) {
    return;
  }

  // Procedural fallback only while prop sprite sheets finish loading
  const backH = upgraded ? 19.5 : 15.5;
  const backTop = upgraded ? '#2F8F84' : '#3A79CC';
  const backLeft = upgraded ? '#23736A' : '#285CA1';
  const backRight = upgraded ? '#1B5952' : '#1D4882';
  const seatTop = upgraded ? '#377AC7' : '#2E6AB8';
  const seatLeft = upgraded ? '#285EA1' : '#225394';
  const seatRight = upgraded ? '#1E4A80' : '#1A4176';

  if (rotation === 0) {
    if (layer === 'base_and_back') {
      drawIsoBox(ctx, x, y, 0.86, 0.14, backH, cam, backTop, backLeft, backRight, 0.07, 0.18);
      drawIsoBox(ctx, x, y, 0.86, 0.52, 7.4, cam, seatTop, seatLeft, seatRight, 0.07, 0.24);
    }
  } else if (rotation === 180) {
    if (layer === 'base_and_back') {
      drawIsoBox(ctx, x, y, 0.86, 0.52, 7.4, cam, seatTop, seatLeft, seatRight, 0.07, 0.24);
    } else {
      drawIsoBox(ctx, x, y, 0.86, 0.14, backH, cam, backTop, backLeft, backRight, 0.07, 0.66);
    }
  } else if (rotation === 90) {
    if (layer === 'base_and_back') {
      drawIsoBox(ctx, x, y, 0.52, 0.86, 7.4, cam, seatTop, seatLeft, seatRight, 0.24, 0.07);
    } else {
      drawIsoBox(ctx, x, y, 0.14, 0.86, backH, cam, backTop, backLeft, backRight, 0.66, 0.07);
    }
  } else {
    if (layer === 'base_and_back') {
      drawIsoBox(ctx, x, y, 0.14, 0.86, backH, cam, backTop, backLeft, backRight, 0.18, 0.07);
      drawIsoBox(ctx, x, y, 0.52, 0.86, 7.4, cam, seatTop, seatLeft, seatRight, 0.24, 0.07);
    }
  }
}

const PATIENT_SHIRT_COLORS = [
  '#C96F4B',
  '#4E7F6B',
  '#B68B3C',
  '#6E6396',
  '#3E7A9C',
  '#A6526A',
  '#7D8A4E',
  '#8B664C',
  '#4C7388',
  '#B06652',
  '#5A7E5A',
  '#8F5D78',
];

const SKIN_TONES = ['#D8A882', '#C58E65', '#E0B794', '#AD7752'];

function drawCharacter(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  cam: Camera,
  options: {
    shirtColor: string;
    pantsColor: string;
    skinColor: string;
    accentColor?: string;
    isCoat?: boolean;
    hasHeadwear?: 'tudung' | 'kopiah' | 'none';
    headwearColor?: string;
    bobOffset: number;
    selected: boolean;
    label?: string;
    labelBg?: string;
    labelText?: string;
    patiencePct?: number;
    isMopping?: boolean;
    animTime: number;
  }
): void {
  const base = gridToScreen(gx + 0.5, gy + 0.5, cam);
  const z = cam.zoom;
  const cx = base.x;
  const cy = base.y;

  // Selection ring under feet
  if (options.selected) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 15 * z, 7.5 * z, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#1D4E9E';
    ctx.lineWidth = 2.5 * z;
    ctx.stroke();
    ctx.fillStyle = 'rgba(29, 78, 158, 0.16)';
    ctx.fill();
  }

  // Soft ground shadow
  ctx.beginPath();
  ctx.ellipse(cx, cy, 9.5 * z, 4.8 * z, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(26, 36, 43, 0.22)';
  ctx.fill();

  const by = cy - options.bobOffset * z;

  // Legs
  ctx.fillStyle = options.pantsColor;
  ctx.fillRect(cx - 4.2 * z, by - 9 * z, 3.3 * z, 9 * z);
  ctx.fillRect(cx + 0.9 * z, by - 9 * z, 3.3 * z, 9 * z);

  // Torso / Coat
  ctx.beginPath();
  ctx.roundRect(cx - 6.8 * z, by - 21 * z, 13.6 * z, 13.5 * z, 4 * z);
  ctx.fillStyle = options.shirtColor;
  ctx.fill();
  ctx.strokeStyle = 'rgba(26, 36, 43, 0.35)';
  ctx.lineWidth = Math.max(0.8, 1 * z);
  ctx.stroke();

  if (options.isCoat && options.accentColor) {
    // Lapel / stethoscope / lanyard detail
    ctx.fillStyle = options.accentColor;
    ctx.fillRect(cx - 1.6 * z, by - 20 * z, 3.2 * z, 8 * z);
  }

  // Head
  ctx.beginPath();
  ctx.arc(cx, by - 26.5 * z, 5.2 * z, 0, Math.PI * 2);
  ctx.fillStyle = options.skinColor;
  ctx.fill();
  ctx.strokeStyle = 'rgba(26, 36, 43, 0.3)';
  ctx.stroke();

  // Hair / Tudung / Kopiah
  if (options.hasHeadwear === 'tudung') {
    ctx.beginPath();
    ctx.arc(cx, by - 27 * z, 5.8 * z, Math.PI * 0.85, Math.PI * 2.15);
    ctx.lineTo(cx + 6.2 * z, by - 20.5 * z);
    ctx.lineTo(cx - 6.2 * z, by - 20.5 * z);
    ctx.closePath();
    ctx.fillStyle = options.headwearColor ?? '#355E8C';
    ctx.fill();
  } else if (options.hasHeadwear === 'kopiah') {
    ctx.beginPath();
    ctx.roundRect(cx - 4.5 * z, by - 33 * z, 9 * z, 3.8 * z, 1.5 * z);
    ctx.fillStyle = '#F6F4EE';
    ctx.fill();
    ctx.strokeStyle = 'rgba(26,36,43,0.28)';
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(cx, by - 28 * z, 5.1 * z, Math.PI, Math.PI * 2);
    ctx.fillStyle = '#2B241E';
    ctx.fill();
  }

  // Animated mop when general worker is mopping!
  if (options.isMopping) {
    const swing = Math.sin(options.animTime * 8) * 5 * z;
    ctx.strokeStyle = '#8C6239';
    ctx.lineWidth = Math.max(1.5, 2.2 * z);
    ctx.beginPath();
    ctx.moveTo(cx + 5 * z, by - 16 * z);
    ctx.lineTo(cx + 12 * z + swing, by - 1 * z);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx + 12 * z + swing, by - 1 * z, 5 * z, 2.5 * z, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#D8E3E8';
    ctx.fill();
  }

  // Optional overhead patience arc/bar
  if (options.patiencePct !== undefined && options.patiencePct < 0.72) {
    const bw = 22 * z;
    const bh = 3.5 * z;
    const bx = cx - bw * 0.5;
    const barY = by - 37 * z;
    ctx.fillStyle = 'rgba(26,36,43,0.65)';
    ctx.fillRect(bx, barY, bw, bh);
    ctx.fillStyle = options.patiencePct < 0.3 ? '#C0392B' : '#D98218';
    ctx.fillRect(bx, barY, bw * Math.max(0, options.patiencePct), bh);
  }

  // Optional overhead crisp label (e.g., SEGERA, Rehat, Letih, !)
  if (options.label) {
    ctx.font = `700 ${Math.max(9, Math.round(9.5 * z))}px "Plus Jakarta Sans", sans-serif`;
    const tw = ctx.measureText(options.label).width;
    const pw = tw + 8 * z;
    const ph = 14 * z;
    const lx = cx - pw * 0.5;
    const ly = by - 51 * z;
    ctx.fillStyle = options.labelBg ?? '#1A242B';
    ctx.beginPath();
    ctx.roundRect(lx, ly, pw, ph, 3 * z);
    ctx.fill();
    ctx.fillStyle = options.labelText ?? '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(options.label, cx, ly + ph * 0.5 + 0.5);
  }
}

export interface ClinicTutorialOverlay {
  highlightRoomId: string | null;
  highlightFloodedTiles: boolean;
}

export function renderClinicCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: SimState,
  cam: Camera,
  tool: ToolMode,
  hover: HoverState,
  selection: SelectionState,
  animTime: number,
  tutorialOverlay?: ClinicTutorialOverlay | null,
  dialogueVisuals?: DialogueCanvasVisuals | null
): void {
  ctx.clearRect(0, 0, width, height);
  lastRenderedActorBounds.clear();

  // Soft sunlit Perlis ground backdrop
  ctx.fillStyle = state.weather.rainIntensity > 0.2 ? '#C5CECA' : '#DCE2D2';
  ctx.fillRect(0, 0, width, height);

  // 1. Draw floor tiles
  const roomMap = new Map<string, Room>();
  for (const r of state.rooms) roomMap.set(r.id, r);

  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const tile = state.tiles[y * state.width + x];
      let fill = '#98AE77';
      let stroke: string | undefined = 'rgba(26, 36, 43, 0.05)';

      if (tile.zone === 'exterior') {
        fill = (x + y) % 2 === 0 ? '#9CB27C' : '#96AC76';
        stroke = undefined;
      } else if (tile.zone === 'porch') {
        fill = '#CBC5B7';
        stroke = 'rgba(26, 36, 43, 0.08)';
      } else if (tile.zone === 'courtyard') {
        fill = '#7D9963';
        stroke = 'rgba(26, 36, 43, 0.09)';
      } else if (tile.zone === 'hall') {
        fill = (x + y) % 2 === 0 ? '#F2EEE4' : '#ECE8DD';
      } else if (tile.zone === 'corridor') {
        fill = (x + y) % 2 === 0 ? '#E9E5D9' : '#E4E0D4';
      } else if (tile.zone === 'breezeway') {
        fill = '#DCD7CA';
        stroke = 'rgba(29, 78, 158, 0.14)';
      } else if (tile.zone === 'vacant_wing') {
        fill = (x + y) % 2 === 0 ? '#E4DED1' : '#DFD9CB';
        stroke = 'rgba(29, 78, 158, 0.10)';
      } else if (tile.zone === 'room' && tile.roomId) {
        const room = roomMap.get(tile.roomId);
        fill = room ? ROOM_DEFS[room.kind].floorColor : '#E8ECEB';
      }

      if (isIndoorZone(tile.zone)) {
        const top = gridToScreen(x, y, cam);
        const right = gridToScreen(x + 1, y, cam);
        const bottom = gridToScreen(x + 1, y + 1, cam);
        const left = gridToScreen(x, y + 1, cam);
        const drewTile = tryDrawFloorTileSprite(
          ctx,
          top,
          right,
          bottom,
          left,
          (x + y) % 2 === 0 ? 'front' : 'rear'
        );
        if (drewTile) {
          ctx.save();
          ctx.globalAlpha = tile.zone === 'room' ? 0.36 : 0.22;
          drawIsoDiamond(ctx, x, y, cam, fill, stroke, 1);
          ctx.restore();
        } else {
          drawIsoDiamond(ctx, x, y, cam, fill, stroke, 1);
        }
      } else {
        drawIsoDiamond(ctx, x, y, cam, fill, stroke, 1);
      }

      // Selected room highlight tint
      if (selection.kind === 'room' && tile.roomId === selection.id) {
        drawIsoDiamond(ctx, x, y, cam, 'rgba(29, 78, 158, 0.11)');
      }

      // Guided Classic tutorial room highlight
      if (tutorialOverlay?.highlightRoomId && tile.roomId === tutorialOverlay.highlightRoomId) {
        const pulse = 0.22 + 0.14 * Math.sin(animTime * 4.5);
        drawIsoDiamond(ctx, x, y, cam, `rgba(245, 158, 11, ${pulse})`, 'rgba(217, 119, 6, 0.85)', 1.8);
      }

      // Flooded rainwater puddle rendering!
      if (tile.flooded) {
        drawIsoDiamond(ctx, x, y, cam, 'rgba(38, 104, 174, 0.48)', 'rgba(24, 72, 128, 0.65)', 1.5);
        if (tutorialOverlay?.highlightFloodedTiles) {
          const pulse = 0.24 + 0.18 * Math.sin(animTime * 5.2);
          drawIsoDiamond(ctx, x, y, cam, `rgba(251, 191, 36, ${pulse})`, '#F59E0B', 2.2);
        }
        const c = gridToScreen(x + 0.5, y + 0.5, cam);
        // Animated ripple ring
        const phase = (animTime * 1.4 + x * 0.7 + y * 0.5) % 1;
        ctx.beginPath();
        ctx.ellipse(c.x, c.y, (4 + phase * 14) * cam.zoom, (2 + phase * 7) * cam.zoom, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(220, 240, 255, ${(1 - phase) * 0.8})`;
        ctx.lineWidth = 1.2 * cam.zoom;
        ctx.stroke();

        // Mop progress bar when being cleared
        if (tile.mopProgress > 0) {
          const bw = 28 * cam.zoom;
          ctx.fillStyle = 'rgba(26,36,43,0.72)';
          ctx.fillRect(c.x - bw * 0.5, c.y - 8 * cam.zoom, bw, 4 * cam.zoom);
          ctx.fillStyle = '#38A169';
          ctx.fillRect(c.x - bw * 0.5, c.y - 8 * cam.zoom, bw * (tile.mopProgress / 100), 4 * cam.zoom);
        }
      }
    }
  }

  // Subtle floor stencil in Vacant Side Wing if open tiles remain
  const vacantSample = getTile(state, 16, 9);
  if (vacantSample && vacantSample.zone === 'vacant_wing') {
    const vp = gridToScreen(16.5, 9.5, cam);
    ctx.save();
    ctx.font = `600 ${Math.max(10, Math.round(11.5 * cam.zoom))}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = 'rgba(29, 78, 158, 0.45)';
    ctx.textAlign = 'center';
    ctx.fillText('SAYAP KOSONG', vp.x, vp.y - 4 * cam.zoom);
    ctx.font = `500 ${Math.max(9, Math.round(9.5 * cam.zoom))}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('Ruang binaan bilik baharu', vp.x, vp.y + 10 * cam.zoom);
    ctx.restore();
  }

  // Porch entrance arrow & welcome mat
  const porchCenter = gridToScreen(5.0, 14.3, cam);
  ctx.save();
  ctx.font = `700 ${Math.max(9, Math.round(10 * cam.zoom))}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = 'rgba(26, 36, 43, 0.55)';
  ctx.textAlign = 'center';
  ctx.fillText('PINTU MASUK', porchCenter.x, porchCenter.y + 16 * cam.zoom);
  ctx.restore();

  // Decorative courtyard foliage (6..8, 5..7)
  for (const plant of [
    { x: 6.5, y: 5.5, r: 10 },
    { x: 7.7, y: 5.6, r: 8 },
    { x: 7.1, y: 6.7, r: 11 },
    { x: 8.3, y: 6.8, r: 8 },
  ]) {
    const p = gridToScreen(plant.x, plant.y, cam);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, plant.r * cam.zoom, plant.r * 0.58 * cam.zoom, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#4B7B49';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(p.x - 2 * cam.zoom, p.y - 3 * cam.zoom, plant.r * 0.65 * cam.zoom, plant.r * 0.38 * cam.zoom, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#6B9F5F';
    ctx.fill();
    // Frangipani white blossom dots
    ctx.beginPath();
    ctx.arc(p.x + 2 * cam.zoom, p.y - 3 * cam.zoom, 2 * cam.zoom, 0, Math.PI * 2);
    ctx.fillStyle = '#FFF9E6';
    ctx.fill();
  }

  // 2. Collect shared wall segments (visited once) & draw floor-pass door thresholds underneath characters
  const wallLayout = collectClinicWallLayout(state);
  for (const threshold of wallLayout.thresholds) {
    drawDoorThreshold(ctx, threshold, cam);
  }

  // Sync presentation-only visual bench assignments & sit/stand transitions before building depth-sorted drawables
  syncVisualBenchSeating(state, animTime);

  // 3. Unified back-to-front ground-depth pass: Walls, Door Jambs, Fixtures, Benches, Staff, Patients
  // All depths use ground coordinates (gx + gy), where tile (x, y) spans [x, x+1] x [y, y+1]
  // and its centre is (x + 0.5, y + 0.5) at depth x + y + 1.0.
  type DrawItem = { depth: number; order: number; draw: () => void };
  const drawables: DrawItem[] = [];

  for (const wall of wallLayout.walls) {
    drawables.push({
      depth: wall.depth,
      order: 2,
      draw: () => drawWallSegment(ctx, wall, cam),
    });
  }

  const activeFixtureIds = new Set<string>();
  for (const r of state.rooms) {
    if (r.activePatientId && r.activeFixtureId) {
      activeFixtureIds.add(r.activeFixtureId);
    }
    if (r.kind === 'observation' && r.secondaryPatientId) {
      const extraChair = state.fixtures.find(
        (fx) => fx.roomId === r.id && fx.kind === 'extra_obs_chair'
      );
      if (extraChair) activeFixtureIds.add(extraChair.id);
    }
  }

  for (const f of state.fixtures) {
    const isActiveTreatment = activeFixtureIds.has(f.id);
    if (f.kind === 'bench' || f.kind === 'backrest_bench') {
      const geom = getBenchSlotGeometry(f);
      drawables.push({
        depth: geom.baseDepth,
        order: 1,
        draw: () =>
          drawBenchParts(
            ctx,
            f.x,
            f.y,
            f.rotation,
            cam,
            'base_and_back',
            f.kind === 'backrest_bench'
          ),
      });
      if (geom.backrestInFront) {
        drawables.push({
          depth: geom.backrestDepth,
          order: 4,
          draw: () =>
            drawBenchParts(
              ctx,
              f.x,
              f.y,
              f.rotation,
              cam,
              'foreground_backrest',
              f.kind === 'backrest_bench'
            ),
        });
      }
      continue;
    }

    drawables.push({
      depth: f.x + 0.5 + (f.y + 0.5),
      order: 1,
      draw: () => drawFixture(ctx, f, cam, 1, animTime, isActiveTreatment),
    });
  }

  // Deferred edits preview (translucent fixtures waiting for active room to empty)
  for (const room of state.rooms) {
    for (const defEdit of room.deferredEdits) {
      const def = FIXTURE_DEFS[defEdit.kind];
      const off = rotateOffset(def.useOffset.dx, def.useOffset.dy, defEdit.rotation);
      const ghost: Fixture = {
        id: defEdit.id,
        kind: defEdit.kind,
        x: defEdit.x,
        y: defEdit.y,
        rotation: defEdit.rotation,
        roomId: room.id,
        useTile: { x: defEdit.x + off.dx, y: defEdit.y + off.dy },
      };
      drawables.push({
        depth: defEdit.x + 0.5 + (defEdit.y + 0.5),
        order: 0,
        draw: () => drawFixture(ctx, ghost, cam, 0.45, animTime, false),
      });
    }
  }

  const bubbleAnchors = new Map<string, { x: number; y: number }>();

  for (const s of state.staff) {
    if (s.state === 'deployed') continue;
    const override = dialogueVisuals?.actorOverrides[s.id];
    const drawX = override?.stagedX ?? s.x;
    const drawY = override?.stagedY ?? s.y;
    drawables.push({
      depth: drawX + 0.5 + (drawY + 0.5),
      order: 3,
      draw: () => {
        const anchor = drawStaffAgent(
          ctx,
          state,
          s,
          drawX,
          drawY,
          cam,
          selection.kind === 'staff' && selection.id === s.id,
          animTime,
          override
        );
        if (anchor) bubbleAnchors.set(s.id, anchor);
      },
    });
  }

  // Apply deterministic visual crowd offsets ONLY to stationary patients sharing a tile
  const tileOccupancy = new Map<string, number>();
  for (const p of state.patients) {
    if (p.state === 'finished') continue;

    const override = dialogueVisuals?.actorOverrides[p.id];
    const isStaged = override?.stagedX !== undefined || override?.stagedY !== undefined;

    const benchVisual = isStaged ? null : getPatientBenchVisualState(p.id, animTime);
    if (benchVisual?.active) {
      drawables.push({
        depth: benchVisual.depth,
        order: 3,
        draw: () => {
          const anchor = drawPatientAgent(
            ctx,
            state,
            p,
            benchVisual.standGx - 0.5,
            benchVisual.standGy - 0.5,
            cam,
            selection.kind === 'patient' && selection.id === p.id,
            animTime,
            benchVisual,
            override
          );
          if (anchor) bubbleAnchors.set(p.id, anchor);
        },
      });
      continue;
    }

    let jx = override?.stagedX ?? p.x;
    let jy = override?.stagedY ?? p.y;
    if (!isStaged && isStationaryPatient(p)) {
      const key = `${p.tileX},${p.tileY}`;
      const idx = tileOccupancy.get(key) ?? 0;
      tileOccupancy.set(key, idx + 1);
      if (idx > 0) {
        const offsetAngle = idx * 2.1;
        const jitter = 0.16;
        jx = Math.max(p.tileX - 0.32, Math.min(p.tileX + 0.32, p.x + Math.cos(offsetAngle) * jitter));
        jy = Math.max(p.tileY - 0.32, Math.min(p.tileY + 0.32, p.y + Math.sin(offsetAngle) * jitter));
      }
    }

    drawables.push({
      depth: jx + 0.5 + (jy + 0.5),
      order: 3,
      draw: () => {
        const anchor = drawPatientAgent(
          ctx,
          state,
          p,
          jx,
          jy,
          cam,
          selection.kind === 'patient' && selection.id === p.id,
          animTime,
          null,
          override
        );
        if (anchor) bubbleAnchors.set(p.id, anchor);
      },
    });
  }

  drawables.sort((a, b) =>
    Math.abs(a.depth - b.depth) > 1e-6 ? a.depth - b.depth : a.order - b.order
  );
  for (const item of drawables) item.draw();

  // 5. Overhead Ceiling Fans in Central Waiting Hall (subtle translucent blades)
  drawCeilingFan(ctx, 6.4, 10.2, cam, animTime);
  drawCeilingFan(ctx, 9.6, 10.6, cam, animTime + 1.7);

  // 6. Room World-Space Labels & Active Service Progress Rings
  for (const room of state.rooms) {
    drawRoomOverlay(ctx, state, room, cam, selection.kind === 'room' && selection.id === room.id);
  }

  // 6.5. Single Viewport-Clamped Pointer-Transparent Speech Bubble
  if (dialogueVisuals?.activeBubble) {
    const anchor = bubbleAnchors.get(dialogueVisuals.activeBubble.actorId);
    if (anchor) {
      drawSpeechBubble(ctx, width, height, anchor.x, anchor.y, dialogueVisuals.activeBubble);
    }
  }

  // 7. Build Preview Overlay
  if (tool.type !== 'select' && hover.tile) {
    drawBuildPreview(ctx, state, tool, hover, cam);
  }

  // 8. Hujan Lebat Rain Overlay
  if (state.weather.rainIntensity > 0.05) {
    drawRainEffect(ctx, width, height, state.weather.rainIntensity, animTime);
  }
}

function drawFunctionalIndicators(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  zoom: number,
  options: {
    patiencePct?: number;
    label?: string;
    labelBg?: string;
    labelText?: string;
    combinedTag?: boolean;
  }
): void {
  let cursorY = topY - 4 * zoom;

  // Patience bar drawn separately above character art
  if (options.patiencePct !== undefined && options.patiencePct < 0.72) {
    const bw = 24 * zoom;
    const bh = 3.8 * zoom;
    const bx = cx - bw * 0.5;
    cursorY -= bh;
    ctx.fillStyle = 'rgba(26,36,43,0.72)';
    ctx.fillRect(bx, cursorY, bw, bh);
    ctx.fillStyle = options.patiencePct < 0.3 ? '#C0392B' : '#D98218';
    ctx.fillRect(bx, cursorY, bw * Math.max(0, options.patiencePct), bh);
    cursorY -= 3 * zoom;
  }

  // Subtle visual tag for Kes Gabungan when no urgent badge occupies the slot
  if (options.combinedTag && !options.label) {
    ctx.save();
    ctx.font = `700 ${Math.max(8, Math.round(8.5 * zoom))}px "Plus Jakarta Sans", sans-serif`;
    const tag = 'GABUNGAN';
    const tw = ctx.measureText(tag).width;
    const pw = tw + 7 * zoom;
    const ph = 12.5 * zoom;
    const ly = cursorY - ph;
    ctx.fillStyle = 'rgba(29, 78, 158, 0.9)';
    ctx.beginPath();
    ctx.roundRect(cx - pw * 0.5, ly, pw, ph, 3 * zoom);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, cx, ly + ph * 0.5 + 0.5);
    ctx.restore();
    cursorY = ly - 3 * zoom;
  }

  // Primary urgency / status label kept visually distinct from character art
  if (options.label) {
    ctx.save();
    ctx.font = `700 ${Math.max(9, Math.round(9.5 * zoom))}px "Plus Jakarta Sans", sans-serif`;
    const tw = ctx.measureText(options.label).width;
    const pw = tw + 8 * zoom;
    const ph = 14 * zoom;
    const lx = cx - pw * 0.5;
    const ly = cursorY - ph;
    ctx.fillStyle = options.labelBg ?? '#1A242B';
    ctx.beginPath();
    ctx.roundRect(lx, ly, pw, ph, 3 * zoom);
    ctx.fill();
    ctx.fillStyle = options.labelText ?? '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(options.label, cx, ly + ph * 0.5 + 0.5);
    ctx.restore();
  }
}

function drawStaffAgent(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  s: StaffMember,
  drawX: number,
  drawY: number,
  cam: Camera,
  selected: boolean,
  animTime: number,
  override?: ActorSpriteOverride
): { x: number; y: number } {
  let label: string | undefined;
  let labelBg = '#1A242B';
  if (s.onBreak) {
    label = 'Rehat';
    labelBg = '#4E7A56';
  } else if (s.state === 'mopping') {
    label = 'Mengemop';
    labelBg = '#1D4E9E';
  } else if (s.fatigue >= 80) {
    label = 'Letih';
    labelBg = '#C27803';
  } else if (s.pendingAssignedRoomId !== null) {
    label = 'Tukar Stesen';
    labelBg = '#1D4E9E';
  }

  const base = gridToScreen(drawX + 0.5, drawY + 0.5, cam);
  const spriteRes = tryDrawStaffSprite(
    ctx,
    state,
    s,
    base.x,
    base.y,
    cam.zoom,
    selected,
    animTime,
    override
  );

  if (spriteRes.drawn) {
    if (spriteRes.hitBounds) {
      lastRenderedActorBounds.set(s.id, spriteRes.hitBounds);
    }
    if (!override?.engagedInDialogue) {
      drawFunctionalIndicators(ctx, base.x, spriteRes.topY, cam.zoom, { label, labelBg });
    }
    return spriteRes.bubbleAnchor ?? { x: base.x, y: spriteRes.topY };
  }

  // Procedural fallback while sprite sheet loads or if unavailable
  const isWalking = s.state === 'walking' || s.state === 'break_walking';
  const bob = isWalking ? Math.abs(Math.sin(animTime * 11 + s.avatarVariant)) * 3.2 : 0;

  let shirtColor = '#FFFFFF';
  let pantsColor = '#283642';
  let accentColor: string | undefined;
  let isCoat = false;
  let hasHeadwear: 'tudung' | 'kopiah' | 'none' = 'none';
  let headwearColor = '#2E5B94';

  switch (s.role) {
    case 'mo':
      shirtColor = '#F8FAFC';
      accentColor = '#1D4E9E';
      isCoat = true;
      hasHeadwear = s.avatarVariant === 4 ? 'tudung' : 'none';
      headwearColor = '#2A4E7C';
      break;
    case 'nurse':
      shirtColor = '#FFFFFF';
      pantsColor = '#2B5B8C';
      accentColor = '#2B6CB0';
      isCoat = true;
      hasHeadwear = 'tudung';
      headwearColor = '#FFFFFF';
      break;
    case 'clerk':
      shirtColor = '#6B96C4';
      pantsColor = '#2A3B4C';
      hasHeadwear = s.avatarVariant === 0 ? 'tudung' : 'none';
      headwearColor = '#406B98';
      break;
    case 'pharmacist':
      shirtColor = '#F3F7F6';
      accentColor = '#2A8577';
      isCoat = true;
      hasHeadwear = s.avatarVariant === 7 ? 'tudung' : 'none';
      headwearColor = '#3A7C72';
      break;
    case 'general':
      shirtColor = '#324B64';
      pantsColor = '#5E5648';
      break;
  }

  drawCharacter(ctx, drawX, drawY, cam, {
    shirtColor,
    pantsColor,
    skinColor: SKIN_TONES[s.avatarVariant % SKIN_TONES.length],
    accentColor,
    isCoat,
    hasHeadwear,
    headwearColor,
    bobOffset: bob,
    selected,
    label: override?.engagedInDialogue ? undefined : label,
    labelBg,
    isMopping: s.state === 'mopping',
    animTime,
  });
  return { x: base.x, y: base.y - 36 * cam.zoom };
}

function drawPatientAgent(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  p: Patient,
  jx: number,
  jy: number,
  cam: Camera,
  selected: boolean,
  animTime: number,
  benchVisual: PatientBenchVisualState | null = null,
  override?: ActorSpriteOverride
): { x: number; y: number } {
  let label: string | undefined;
  let labelBg = '#1A242B';
  if (p.stream === 'urgent' && p.state !== 'exiting') {
    label = 'SEGERA';
    labelBg = '#C0392B';
  } else if (p.state === 'waiting' && p.slotType === 'none' && p.delayReason) {
    label = p.delayReason.includes('hujan') ? 'Tersekat' : 'Tiada Stesen';
    labelBg = '#B86512';
  }

  const appearance = resolvePatientAppearance(state.seed, p.id, p.maladies);
  const recovered = isPatientSuccessfullyRecovered(p);
  const patiencePct = p.state === 'waiting' ? p.patience / p.maxPatience : undefined;
  const base = gridToScreen(jx + 0.5, jy + 0.5, cam);

  let seatScreenPos: { x: number; y: number } | undefined;
  if (benchVisual?.active) {
    const sp = gridToScreen(benchVisual.seatGx, benchVisual.seatGy, cam);
    seatScreenPos = { x: sp.x, y: sp.y - benchVisual.seatHeightPx * cam.zoom };
  }

  const spriteRes = tryDrawPatientSprite(
    ctx,
    state,
    p,
    base.x,
    base.y,
    cam.zoom,
    selected,
    animTime,
    benchVisual,
    seatScreenPos,
    override
  );

  if (spriteRes.drawn) {
    if (spriteRes.hitBounds) {
      lastRenderedActorBounds.set(p.id, spriteRes.hitBounds);
    }
    const indicatorX = seatScreenPos
      ? base.x + (seatScreenPos.x - base.x) * (benchVisual?.seatBlend01 ?? 0)
      : base.x;
    if (!override?.engagedInDialogue) {
      drawFunctionalIndicators(ctx, indicatorX, spriteRes.topY, cam.zoom, {
        patiencePct,
        label,
        labelBg,
        combinedTag: appearance.isCombined && !recovered && p.state !== 'exiting',
      });
    }
    return spriteRes.bubbleAnchor ?? { x: indicatorX, y: spriteRes.topY };
  }

  // Procedural fallback while sprite sheet loads or if unavailable
  const isWalking = p.state === 'walking' || p.state === 'exiting';
  const bob = isWalking ? Math.abs(Math.sin(animTime * 9.5 + p.avatarVariant)) * 2.8 : 0;
  const shirtColor = PATIENT_SHIRT_COLORS[p.avatarVariant % PATIENT_SHIRT_COLORS.length];
  const headwear: 'tudung' | 'kopiah' | 'none' =
    p.avatarVariant % 3 === 0 ? 'tudung' : p.avatarVariant % 4 === 1 ? 'kopiah' : 'none';

  drawCharacter(ctx, jx, jy, cam, {
    shirtColor,
    pantsColor: '#363E47',
    skinColor: SKIN_TONES[p.avatarVariant % SKIN_TONES.length],
    hasHeadwear: headwear,
    headwearColor: '#5B4C69',
    bobOffset: bob,
    selected,
    label: override?.engagedInDialogue ? undefined : label,
    labelBg,
    patiencePct: override?.engagedInDialogue ? undefined : patiencePct,
    animTime,
  });
  return { x: base.x, y: base.y - 36 * cam.zoom };
}

function wrapBubbleLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3);
}

function drawSpeechBubble(
  ctx: CanvasRenderingContext2D,
  viewportW: number,
  viewportH: number,
  anchorX: number,
  anchorY: number,
  bubble: SpeechBubbleVisual
): void {
  ctx.save();
  const isCompact = viewportW < 480;
  const maxContentW = Math.min(isCompact ? 205 : 235, Math.max(140, viewportW - 44));
  const bodyFont = `600 ${isCompact ? 11.5 : 12}px "Plus Jakarta Sans", sans-serif`;
  const nameFont = `700 ${isCompact ? 9.5 : 10}px "Plus Jakarta Sans", sans-serif`;

  ctx.font = bodyFont;
  const lines = wrapBubbleLines(ctx, bubble.text, maxContentW);
  let maxLineW = 0;
  for (const ln of lines) {
    maxLineW = Math.max(maxLineW, ctx.measureText(ln).width);
  }
  ctx.font = nameFont;
  const nameW = ctx.measureText(bubble.speakerName).width;

  const padX = 10;
  const padY = 7;
  const lineH = isCompact ? 15 : 16;
  const headerH = 13;
  const boxW = Math.min(maxContentW + padX * 2, Math.max(maxLineW, nameW) + padX * 2);
  const boxH = padY * 2 + headerH + lines.length * lineH;

  const tailH = 7;
  const idealX = anchorX - boxW * 0.5;
  const idealY = anchorY - tailH - boxH - 6;

  const minX = 10;
  const maxX = Math.max(minX, viewportW - boxW - 10);
  const minY = 66;
  const maxY = Math.max(minY, viewportH - boxH - 120);

  const bx = Math.max(minX, Math.min(maxX, idealX));
  const by = Math.max(minY, Math.min(maxY, idealY));

  const isPlayerInvite = bubble.accent === 'player_invite';
  const isPlayerReact = bubble.accent === 'player_react';
  const bg = isPlayerInvite ? '#F0F7FF' : '#FFFDF8';
  const border = isPlayerInvite ? '#1D4E9E' : isPlayerReact ? '#1F7A6B' : '#C8C0AE';
  const nameColor = isPlayerInvite ? '#1D4E9E' : isPlayerReact ? '#1F6E61' : '#586772';

  // Soft drop shadow for legibility over clinic floor & sprites
  ctx.shadowColor = 'rgba(20, 32, 44, 0.18)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;

  ctx.fillStyle = bg;
  ctx.strokeStyle = border;
  ctx.lineWidth = isPlayerInvite ? 1.8 : 1.25;
  ctx.beginPath();
  ctx.roundRect(bx, by, boxW, boxH, 9);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.stroke();

  // Tail pointing toward speaker's head (clamped safely within bubble width)
  const tailTipX = Math.max(bx + 14, Math.min(bx + boxW - 14, anchorX));
  const tailBaseY = by + boxH - 0.5;
  ctx.beginPath();
  ctx.moveTo(tailTipX - 6, tailBaseY);
  ctx.lineTo(tailTipX, tailBaseY + tailH);
  ctx.lineTo(tailTipX + 6, tailBaseY);
  ctx.closePath();
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(tailTipX - 6, tailBaseY);
  ctx.lineTo(tailTipX, tailBaseY + tailH);
  ctx.lineTo(tailTipX + 6, tailBaseY);
  ctx.strokeStyle = border;
  ctx.lineWidth = isPlayerInvite ? 1.8 : 1.25;
  ctx.stroke();

  // Speaker name header
  ctx.font = nameFont;
  ctx.fillStyle = nameColor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(bubble.speakerName, bx + padX, by + padY - 1);

  // Dialogue lines
  ctx.font = bodyFont;
  ctx.fillStyle = '#18232C';
  lines.forEach((ln, idx) => {
    ctx.fillText(ln, bx + padX, by + padY + headerH + idx * lineH);
  });

  ctx.restore();
}

function drawCeilingFan(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  cam: Camera,
  animTime: number
): void {
  const pos = gridToScreen(gx, gy, cam);
  const cy = pos.y - 46 * cam.zoom;
  const angle = animTime * 4.5;
  ctx.save();
  ctx.globalAlpha = 0.24;
  ctx.strokeStyle = '#2B3A42';
  ctx.lineWidth = Math.max(1.5, 2.8 * cam.zoom);
  for (let i = 0; i < 3; i++) {
    const a = angle + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.moveTo(pos.x, cy);
    ctx.lineTo(pos.x + Math.cos(a) * 20 * cam.zoom, cy + Math.sin(a) * 10 * cam.zoom);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(pos.x, cy, 3 * cam.zoom, 0, Math.PI * 2);
  ctx.fillStyle = '#2B3A42';
  ctx.fill();
  ctx.restore();
}

export interface RoomBadgeLayout {
  placement: 'north_exterior' | 'west_exterior' | 'east_exterior' | 'south_edge';
  bx: number;
  by: number;
  boxW: number;
  boxH: number;
  centerX: number;
  centerY: number;
  leaderFrom: { x: number; y: number } | null;
  leaderTo: { x: number; y: number } | null;
  progressY: number;
}

/**
 * Computes clear, non-overlapping screen-space placement for a room badge so
 * character faces inside starter and built rooms remain visible even at 64% zoom.
 */
export function computeRoomBadgeLayout(
  state: Pick<SimState, 'width' | 'height'>,
  room: Pick<Room, 'x' | 'y' | 'w' | 'h'>,
  cam: Camera,
  boxW: number,
  boxH: number
): RoomBadgeLayout {
  const z = cam.zoom;

  // 1. Rooms along the outer North clinic roofline (Bilik Rawatan 1, Farmasi, Bilik Rehat):
  // place cleanly in the open green lawn above the outer North roofline.
  if (room.y <= 1) {
    const roofMid = gridToScreen(room.x + room.w * 0.5, room.y, cam);
    const lawnAnchor = gridToScreen(room.x + room.w * 0.5, room.y - 0.55, cam);
    const centerX = lawnAnchor.x;
    const centerY = lawnAnchor.y - 46 * z - Math.max(10, boxH * 0.5);
    const bx = centerX - boxW * 0.5;
    const by = centerY - boxH * 0.5;
    return {
      placement: 'north_exterior',
      bx,
      by,
      boxW,
      boxH,
      centerX,
      centerY,
      leaderFrom: { x: centerX, y: by + boxH },
      leaderTo: { x: roofMid.x, y: roofMid.y - BACK_WALL_H * z },
      progressY: by + boxH + 3 * z,
    };
  }

  // 2. Rooms along the outer West wall (Bilik Saringan, Kaunter Daftar):
  // place cleanly in the open green exterior lawn west/left of the outer West wall.
  if (room.x <= 1) {
    const wallMid = gridToScreen(room.x, room.y + room.h * 0.5, cam);
    const rightEdgeX = wallMid.x - 20 * z - 10;
    const centerX = rightEdgeX - boxW * 0.5;
    const centerY = wallMid.y - 24 * z;
    const bx = centerX - boxW * 0.5;
    const by = centerY - boxH * 0.5;
    return {
      placement: 'west_exterior',
      bx,
      by,
      boxW,
      boxH,
      centerX,
      centerY,
      leaderFrom: { x: bx + boxW, y: centerY },
      leaderTo: { x: wallMid.x, y: wallMid.y - BACK_WALL_H * 0.65 * z },
      progressY: by + boxH + 3 * z,
    };
  }

  // 3. Rooms along the outer East perimeter: place cleanly in the East exterior lawn.
  if (room.x + room.w >= state.width - 2) {
    const wallMid = gridToScreen(room.x + room.w, room.y + room.h * 0.5, cam);
    const leftEdgeX = wallMid.x + 18 * z + 10;
    const centerX = leftEdgeX + boxW * 0.5;
    const centerY = wallMid.y - 14 * z;
    const bx = centerX - boxW * 0.5;
    const by = centerY - boxH * 0.5;
    return {
      placement: 'east_exterior',
      bx,
      by,
      boxW,
      boxH,
      centerX,
      centerY,
      leaderFrom: { x: bx, y: centerY },
      leaderTo: { x: wallMid.x, y: wallMid.y - CUTAWAY_WALL_H * 0.5 * z },
      progressY: by + boxH + 3 * z,
    };
  }

  // 4. Interior / Vacant-Wing rooms: dock neatly along the low front cutaway edge so
  // character heads rising upward inside the room stay unobstructed.
  const frontMid = gridToScreen(room.x + room.w * 0.5, room.y + room.h + 0.12, cam);
  const centerX = frontMid.x;
  const centerY = frontMid.y + 6 * z + boxH * 0.35;
  const bx = centerX - boxW * 0.5;
  const by = centerY - boxH * 0.5;
  return {
    placement: 'south_edge',
    bx,
    by,
    boxW,
    boxH,
    centerX,
    centerY,
    leaderFrom: { x: centerX, y: by },
    leaderTo: { x: frontMid.x, y: frontMid.y - CUTAWAY_WALL_H * 0.5 * z },
    progressY: by + boxH + 3 * z,
  };
}

function drawRoomOverlay(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  room: Room,
  cam: Camera,
  selected: boolean
): void {
  const z = cam.zoom;
  const rd = evaluateRoomReadiness(state, room);

  // Crisp room title plaque
  const title = room.name;
  let sub = '';
  let subColor = '#4A5A64';
  if (!rd.operational) {
    sub = rd.reason ?? 'Tidak beroperasi';
    subColor = '#B84A24';
  } else if (room.kind !== 'staff_rest' && room.queue.length > 0) {
    sub = `${room.queue.length} menunggu`;
    subColor = room.queue.length >= 3 ? '#B86512' : '#1D4E9E';
  }

  ctx.save();
  const titleFontSize = Math.max(10, Math.round(11 * z));
  const subFontSize = Math.max(8.5, Math.round(9.2 * z));
  ctx.font = `700 ${titleFontSize}px "Plus Jakarta Sans", sans-serif`;
  const titleW = ctx.measureText(title).width;
  ctx.font = `600 ${subFontSize}px "Plus Jakarta Sans", sans-serif`;
  const subW = sub ? ctx.measureText(sub).width : 0;

  const padX = Math.max(11, 14 * z);
  const boxW = Math.max(titleW, subW) + padX;
  const boxH = sub ? Math.max(25, 27 * z) : Math.max(16, 17 * z);
  const layout = computeRoomBadgeLayout(state, room, cam, boxW, boxH);

  // Subtle leader pointer tying exterior/edge badge cleanly to its room
  if (layout.leaderFrom && layout.leaderTo) {
    ctx.beginPath();
    ctx.moveTo(layout.leaderFrom.x, layout.leaderFrom.y);
    ctx.lineTo(layout.leaderTo.x, layout.leaderTo.y);
    ctx.strokeStyle = selected ? 'rgba(29, 78, 158, 0.82)' : 'rgba(26, 36, 43, 0.28)';
    ctx.lineWidth = Math.max(1, 1.3 * z);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(layout.leaderTo.x, layout.leaderTo.y, Math.max(1.8, 2.2 * z), 0, Math.PI * 2);
    ctx.fillStyle = selected ? '#1D4E9E' : 'rgba(29, 78, 158, 0.65)';
    ctx.fill();
  }

  ctx.fillStyle = selected ? '#1D4E9E' : 'rgba(247, 245, 239, 0.94)';
  ctx.strokeStyle = selected ? '#143672' : !rd.operational ? '#C0392B' : 'rgba(26, 36, 43, 0.22)';
  ctx.lineWidth = selected ? 1.8 : 1;
  ctx.beginPath();
  ctx.roundRect(layout.bx, layout.by, layout.boxW, layout.boxH, 4 * z);
  ctx.fill();
  ctx.stroke();

  ctx.font = `700 ${titleFontSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = selected ? '#FFFFFF' : '#1A242B';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    title,
    layout.centerX,
    layout.by + (sub ? layout.boxH * 0.34 : layout.boxH * 0.52)
  );

  if (sub) {
    ctx.font = `600 ${subFontSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = selected ? '#D8E6FA' : subColor;
    ctx.fillText(sub, layout.centerX, layout.by + layout.boxH * 0.74);
  }

  // Service progress bar(s) tucked cleanly under the badge plaque
  if (room.activePatientId && room.serviceDurationTicks > 0) {
    const pct = Math.min(1, room.serviceProgressTicks / room.serviceDurationTicks);
    const bw = Math.max(32, 38 * z);
    const bh = Math.max(3.5, 4.5 * z);
    ctx.fillStyle = 'rgba(26, 36, 43, 0.72)';
    ctx.beginPath();
    ctx.roundRect(layout.centerX - bw * 0.5, layout.progressY, bw, bh, 2 * z);
    ctx.fill();
    ctx.fillStyle = room.activeUsedCombined ? '#7B4FA3' : '#2A8577';
    ctx.beginPath();
    ctx.roundRect(layout.centerX - bw * 0.5, layout.progressY, bw * pct, bh, 2 * z);
    ctx.fill();
  }
  if (room.secondaryPatientId && room.secondaryDurationTicks > 0) {
    const pct2 = Math.min(1, room.secondaryProgressTicks / room.secondaryDurationTicks);
    const bw = Math.max(32, 38 * z);
    const bh = Math.max(3, 4 * z);
    const y2 = layout.progressY + Math.max(5.5, 6 * z);
    ctx.fillStyle = 'rgba(26, 36, 43, 0.65)';
    ctx.beginPath();
    ctx.roundRect(layout.centerX - bw * 0.5, y2, bw, bh, 2 * z);
    ctx.fill();
    ctx.fillStyle = '#3B82C4';
    ctx.beginPath();
    ctx.roundRect(layout.centerX - bw * 0.5, y2, bw * pct2, bh, 2 * z);
    ctx.fill();
  }
  ctx.restore();
}

function drawBuildPreview(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  tool: ToolMode,
  hover: HoverState,
  cam: Camera
): void {
  if (!hover.tile) return;

  if (tool.type === 'build_room') {
    const start = hover.dragStart ?? hover.tile;
    const x1 = Math.min(start.x, hover.tile.x);
    const y1 = Math.min(start.y, hover.tile.y);
    const x2 = Math.max(start.x, hover.tile.x);
    const y2 = Math.max(start.y, hover.tile.y);
    const w = x2 - x1 + 1;
    const h = y2 - y1 + 1;

    const check = validateRoomPlacement(state, tool.kind, x1, y1, w, h);
    const fill = check.valid ? 'rgba(42, 133, 119, 0.34)' : 'rgba(192, 57, 43, 0.34)';
    const stroke = check.valid ? '#1F6E61' : '#A93226';

    for (let ty = y1; ty <= y2; ty++) {
      for (let tx = x1; tx <= x2; tx++) {
        drawIsoDiamond(ctx, tx, ty, cam, fill, stroke, 1.5);
      }
    }

    const center = gridToScreen(x1 + w * 0.5, y1 + h * 0.5, cam);
    const caption = check.valid
      ? `${ROOM_DEFS[tool.kind].shortLabel} (${w}×${h}) · RM ${check.cost}`
      : check.reason ?? 'Tidak sah';
    drawPreviewTooltip(ctx, center.x, center.y - 26 * cam.zoom, caption, check.valid);
    return;
  }

  if (tool.type === 'place_door') {
    const check = validateDoorPlacement(state, hover.tile.x, hover.tile.y, hover.edgeDir);
    const { x, y } = hover.tile;
    let p1 = gridToScreen(x, y, cam);
    let p2 = gridToScreen(x + 1, y, cam);
    if (hover.edgeDir === 'S') {
      p1 = gridToScreen(x, y + 1, cam);
      p2 = gridToScreen(x + 1, y + 1, cam);
    } else if (hover.edgeDir === 'W') {
      p1 = gridToScreen(x, y, cam);
      p2 = gridToScreen(x, y + 1, cam);
    } else if (hover.edgeDir === 'E') {
      p1 = gridToScreen(x + 1, y, cam);
      p2 = gridToScreen(x + 1, y + 1, cam);
    }

    ctx.save();
    ctx.strokeStyle = check.valid ? '#1F7A6B' : '#C0392B';
    ctx.lineWidth = Math.max(4, 6 * cam.zoom);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.restore();

    const midX = (p1.x + p2.x) * 0.5;
    const midY = (p1.y + p2.y) * 0.5;
    drawPreviewTooltip(
      ctx,
      midX,
      midY - 22 * cam.zoom,
      check.valid ? `Pasang Pintu · RM ${check.cost}` : check.reason ?? 'Pintu tidak sah',
      check.valid
    );
    return;
  }

  if (tool.type === 'place_fixture') {
    const check = validateFixturePlacement(state, tool.kind, hover.tile.x, hover.tile.y, tool.rotation);
    const fill = check.valid ? 'rgba(42, 133, 119, 0.34)' : 'rgba(192, 57, 43, 0.36)';
    const stroke = check.valid ? '#1F6E61' : '#A93226';
    drawIsoDiamond(ctx, hover.tile.x, hover.tile.y, cam, fill, stroke, 2);

    // Highlight required useTile clearly in cobalt blue!
    if (check.useTile) {
      drawIsoDiamond(
        ctx,
        check.useTile.x,
        check.useTile.y,
        cam,
        check.valid ? 'rgba(29, 78, 158, 0.28)' : 'rgba(192, 57, 43, 0.25)',
        check.valid ? '#1D4E9E' : '#C0392B',
        1.8
      );
      const ut = gridToScreen(check.useTile.x + 0.5, check.useTile.y + 0.5, cam);
      ctx.save();
      ctx.font = `700 ${Math.max(8, Math.round(8.5 * cam.zoom))}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = check.valid ? '#143672' : '#8C2318';
      ctx.textAlign = 'center';
      ctx.fillText('GUNA', ut.x, ut.y + 3 * cam.zoom);
      ctx.restore();
    }

    // Ghost fixture preview
    if (check.useTile) {
      drawFixture(
        ctx,
        {
          id: 'preview',
          kind: tool.kind,
          x: hover.tile.x,
          y: hover.tile.y,
          rotation: tool.rotation,
          roomId: null,
          useTile: check.useTile,
        },
        cam,
        check.valid ? 0.8 : 0.45
      );
    }

    const pos = gridToScreen(hover.tile.x + 0.5, hover.tile.y + 0.5, cam);
    const afterCash = state.cash - check.cost;
    const label = check.valid
      ? check.deferredRoomId
        ? `Tangguh Pasang · RM ${check.cost} (Baki RM ${afterCash})`
        : `${FIXTURE_DEFS[tool.kind].shortLabel} · RM ${check.cost} (Baki RM ${afterCash})`
      : check.reason ?? 'Tidak sah';
    drawPreviewTooltip(ctx, pos.x, pos.y - 34 * cam.zoom, label, check.valid);
  }
}

function drawPreviewTooltip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  valid: boolean
): void {
  ctx.save();
  ctx.font = '600 11.5px "Plus Jakarta Sans", sans-serif';
  const w = ctx.measureText(text).width + 18;
  const h = 24;
  ctx.fillStyle = valid ? '#163D36' : '#8E251B';
  ctx.beginPath();
  ctx.roundRect(x - w * 0.5, y - h * 0.5, w, h, 5);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
  ctx.restore();
}

function drawRainEffect(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  intensity: number,
  animTime: number
): void {
  ctx.save();
  // Overcast cool tropical rain tint
  ctx.fillStyle = `rgba(26, 48, 72, ${0.14 * intensity})`;
  ctx.fillRect(0, 0, width, height);

  // Diagonal rain streaks
  const drops = Math.floor(85 * intensity);
  ctx.strokeStyle = `rgba(215, 232, 248, ${0.42 * intensity})`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i < drops; i++) {
    const seedX = (i * 197.3) % width;
    const speed = 520 + (i % 5) * 65;
    const y = ((animTime * speed + i * 83) % (height + 40)) - 20;
    const x = (seedX - y * 0.25 + width * 2) % width;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 6, y + 22);
  }
  ctx.stroke();
  ctx.restore();
}
