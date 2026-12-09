import { Direction, StaffMember, StaffRole } from '../sim/types';
import { MONSTER_DOSSIER_BY_ID } from './dossier';
import {
  BiusOperationId,
  CampaignIncident,
  CivilianEvacuationPlan,
  CivilianWalkEvent,
  CoverageGapPreview,
  ForecastDisplacement,
  ForecastStep,
  KaijuId,
  KaijuIntent,
  ProjectedCivilianMove,
  TacticalAnimEvent,
  TacticalCivilian,
  TacticalForecast,
  TacticalOperationResult,
  TacticalOperationState,
  TacticalTile,
  TacticalUnit,
  TileThreatInfo,
} from './types';

export interface RoleActionMeta {
  role: StaffRole;
  nameBm: string;
  shortDescBm: string;
  range: number;
}

export const ROLE_TACTICAL_ACTIONS: Record<StaffRole, RoleActionMeta> = {
  mo: {
    role: 'mo',
    nameBm: 'Perisai BIUS',
    shortDescBm: 'Pasang perisai, stabilkan/pesong kaiju, atau leraikan kristal/tambatan (jarak 2).',
    range: 2,
  },
  nurse: {
    role: 'nurse',
    nameBm: 'Laluan Selamat',
    shortDescBm: 'Iringi penduduk ke zon selamat, alihkan rakan, atau aktifkan pad penstabilan (jarak 2).',
    range: 2,
  },
  pharmacist: {
    role: 'pharmacist',
    nameBm: 'Bekalan Sokongan',
    shortDescBm: 'Beri Caj Pertahanan + pulih HP & segarkan semula tindakan rakan (jarak 2).',
    range: 2,
  },
  general: {
    role: 'general',
    nameBm: 'Baiki Laluan',
    shortDescBm: 'Bersihkan halangan/banjir/asid/kristal/retakan ATAU pasang Penghalang gelombang (jarak 2).',
    range: 2,
  },
  clerk: {
    role: 'clerk',
    nameBm: 'Koordinasi',
    shortDescBm: 'Lindungi titik pengambilan, selaras pad penstabilan, atau tandakan koridor selamat (jarak 3).',
    range: 3,
  },
};

export const DIR_DELTAS: Record<Direction, { dx: number; dy: number }> = {
  N: { dx: 0, dy: -1 },
  E: { dx: 1, dy: 0 },
  S: { dx: 0, dy: 1 },
  W: { dx: -1, dy: 0 },
};

const CLOCKWISE_DIR: Record<Direction, Direction> = {
  N: 'E',
  E: 'S',
  S: 'W',
  W: 'N',
};

export function tileKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function getTacticalTile(
  op: Pick<TacticalOperationState, 'width' | 'height' | 'tiles'>,
  x: number,
  y: number
): TacticalTile | null {
  if (x < 0 || y < 0 || x >= op.width || y >= op.height) return null;
  return op.tiles[y * op.width + x] ?? null;
}

export function isNcdOperation(op: Pick<TacticalOperationState, 'operationId' | 'kaiju' | 'evacuationTarget'>): boolean {
  if (op.operationId === 'op_tekanan_kangar' || op.operationId === 'op_tutorial_bius') return true;
  if (op.operationId === 'op_bayang_nyamuk') return false;
  return op.kaiju.category === 'NCD' && op.evacuationTarget === 0;
}

export function emitAnimEvent(
  op: TacticalOperationState,
  kind: TacticalAnimEvent['kind'],
  intentId?: string
): TacticalAnimEvent {
  const nextSeq = (op.animEventSeq ?? 0) + 1;
  op.animEventSeq = nextSeq;
  const ev: TacticalAnimEvent = {
    id: `anim_${op.instanceId}_${nextSeq}`,
    seq: nextSeq,
    round: op.round,
    kind,
    intentId,
  };
  op.lastAnimEvent = ev;
  return ev;
}

export function getKaijuOccupiedTiles(op: Pick<TacticalOperationState, 'kaiju'>): Array<{ x: number; y: number }> {
  const res: Array<{ x: number; y: number }> = [];
  for (let dy = 0; dy < op.kaiju.h; dy++) {
    for (let dx = 0; dx < op.kaiju.w; dx++) {
      res.push({ x: op.kaiju.x + dx, y: op.kaiju.y + dy });
    }
  }
  return res;
}

export function isKaijuTile(op: Pick<TacticalOperationState, 'kaiju'>, x: number, y: number): boolean {
  return (
    x >= op.kaiju.x &&
    x < op.kaiju.x + op.kaiju.w &&
    y >= op.kaiju.y &&
    y < op.kaiju.y + op.kaiju.h
  );
}

export function isTileWalkableForUnit(
  op: TacticalOperationState,
  x: number,
  y: number,
  ignoreUnitId?: string
): boolean {
  const t = getTacticalTile(op, x, y);
  if (!t) return false;
  if (
    t.terrain === 'longkang' ||
    t.terrain === 'shophouse' ||
    t.terrain === 'clinic_roof' ||
    t.terrain === 'hall_roof' ||
    t.terrain === 'market_roof' ||
    t.terrain === 'residential'
  ) {
    return false;
  }
  if (
    t.debris ||
    t.barrierHp > 0 ||
    t.crystalWall ||
    t.crystalCache ||
    t.tetherAnchor ||
    t.broken ||
    t.serpentSegment
  ) {
    return false;
  }
  if (isKaijuTile(op, x, y)) return false;
  if (op.units.some((u) => u.hp > 0 && u.id !== ignoreUnitId && u.x === x && u.y === y)) return false;
  if (op.civilians.some((c) => !c.evacuated && c.hp > 0 && c.x === x && c.y === y)) return false;
  return true;
}

export function isTilePassableForCivilian(
  op: TacticalOperationState,
  x: number,
  y: number,
  ignoreCivId?: string
): boolean {
  const t = getTacticalTile(op, x, y);
  if (!t) return false;
  if (
    t.terrain === 'longkang' ||
    t.terrain === 'shophouse' ||
    t.terrain === 'clinic_roof' ||
    t.terrain === 'hall_roof' ||
    t.terrain === 'market_roof' ||
    t.terrain === 'residential'
  ) {
    return false;
  }
  if (
    t.debris ||
    t.barrierHp > 0 ||
    t.swarm ||
    t.flooded ||
    t.crystalWall ||
    t.crystalCache ||
    t.tetherAnchor ||
    t.broken ||
    t.serpentSegment ||
    (t.acidTurns ?? 0) > 0
  ) {
    return false;
  }
  if (isKaijuTile(op, x, y)) return false;
  if (op.units.some((u) => u.hp > 0 && u.x === x && u.y === y)) return false;
  if (op.civilians.some((c) => !c.evacuated && c.hp > 0 && c.id !== ignoreCivId && c.x === x && c.y === y)) {
    return false;
  }
  return true;
}

export function getReachableMoveTiles(op: TacticalOperationState, unitId: string): Array<{ x: number; y: number }> {
  const unit = op.units.find((u) => u.id === unitId);
  if (!unit || unit.hp <= 0 || unit.movedThisRound || op.status !== 'active') return [];

  const startTile = getTacticalTile(op, unit.x, unit.y);
  const maxRange =
    unit.moveRange +
    (unit.defensiveCharge ? 1 : 0) +
    (startTile?.coordinated ? 1 : 0);

  const visited = new Map<string, number>();
  const queue: Array<{ x: number; y: number; dist: number }> = [{ x: unit.x, y: unit.y, dist: 0 }];
  visited.set(tileKey(unit.x, unit.y), 0);
  const reachable: Array<{ x: number; y: number }> = [];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.dist > 0) reachable.push({ x: cur.x, y: cur.y });
    if (cur.dist >= maxRange) continue;

    for (const d of ['N', 'E', 'S', 'W'] as Direction[]) {
      const nx = cur.x + DIR_DELTAS[d].dx;
      const ny = cur.y + DIR_DELTAS[d].dy;
      const key = tileKey(nx, ny);
      const nextTile = getTacticalTile(op, nx, ny);
      if (!nextTile) continue;
      // Hazard tiles slow units down
      const slowTile =
        nextTile.swarm || nextTile.flooded || nextTile.smog || (nextTile.acidTurns ?? 0) > 0;
      const stepCost = slowTile ? 2 : 1;
      const nextDist = cur.dist + stepCost;
      if (nextDist > maxRange) continue;
      if (!isTileWalkableForUnit(op, nx, ny, unit.id)) continue;
      const prevBest = visited.get(key);
      if (prevBest === undefined || nextDist < prevBest) {
        visited.set(key, nextDist);
        queue.push({ x: nx, y: ny, dist: nextDist });
      }
    }
  }
  return reachable;
}

function hasClearableHazard(tile: TacticalTile): boolean {
  return Boolean(
    tile.debris ||
      tile.swarm ||
      tile.flooded ||
      tile.cracked ||
      tile.crystalWall ||
      tile.crystalCache ||
      tile.tetherAnchor ||
      tile.smog ||
      (tile.acidTurns ?? 0) > 0
  );
}

export function getValidActionTargets(op: TacticalOperationState, unitId: string): Array<{ x: number; y: number }> {
  const unit = op.units.find((u) => u.id === unitId);
  if (!unit || unit.hp <= 0 || unit.actedThisRound || op.status !== 'active') return [];

  const meta = ROLE_TACTICAL_ACTIONS[unit.role];
  const targets: Array<{ x: number; y: number }> = [];

  for (let y = 0; y < op.height; y++) {
    for (let x = 0; x < op.width; x++) {
      const dist = Math.abs(x - unit.x) + Math.abs(y - unit.y);
      if (dist > meta.range) continue;
      const tile = getTacticalTile(op, x, y)!;

      if (unit.role === 'mo') {
        if (
          isKaijuTile(op, x, y) ||
          tile.crystalCache ||
          tile.tetherAnchor ||
          tile.crystalWall ||
          tile.serpentSegment ||
          tile.terrain !== 'longkang'
        ) {
          targets.push({ x, y });
        }
      } else if (unit.role === 'nurse') {
        const hasCiv = op.civilians.some((c) => !c.evacuated && c.hp > 0 && c.x === x && c.y === y);
        const hasAlly = op.units.some((u) => u.hp > 0 && u.id !== unit.id && u.x === x && u.y === y);
        const isPad = tile.terrain === 'stabiliser_pad';
        if (hasCiv || hasAlly || isPad) {
          targets.push({ x, y });
        }
      } else if (unit.role === 'pharmacist') {
        const hasAllyOrSelf = op.units.some((u) => u.hp > 0 && u.x === x && u.y === y);
        if (hasAllyOrSelf) {
          targets.push({ x, y });
        }
      } else if (unit.role === 'general') {
        if (dist === 0) continue;
        if (hasClearableHazard(tile) || tile.broken) {
          targets.push({ x, y });
        } else if (
          isTileWalkableForUnit(op, x, y) &&
          tile.terrain !== 'pickup_zone' &&
          tile.terrain !== 'stabiliser_pad'
        ) {
          targets.push({ x, y });
        }
      } else if (unit.role === 'clerk') {
        if (
          tile.terrain === 'pickup_zone' ||
          tile.terrain === 'stabiliser_pad' ||
          tile.terrain === 'road' ||
          tile.terrain === 'walkway' ||
          tile.terrain === 'bridge'
        ) {
          if (!isKaijuTile(op, x, y) && !tile.broken && !tile.crystalWall) {
            targets.push({ x, y });
          }
        }
      }
    }
  }
  return targets;
}

function createEmptyGrid(width: number, height: number): TacticalTile[] {
  const tiles: TacticalTile[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      tiles.push({
        x,
        y,
        terrain: 'road',
        shielded: false,
        barrierHp: 0,
        debris: false,
        swarm: false,
        coordinated: false,
        stabilised: false,
      });
    }
  }
  return tiles;
}

function setTile(
  tiles: TacticalTile[],
  width: number,
  x: number,
  y: number,
  patch: Partial<TacticalTile>
): void {
  const idx = y * width + x;
  if (tiles[idx]) {
    Object.assign(tiles[idx], patch);
  }
}

function clampCoord(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function getBuildingPositions(op: TacticalOperationState): Array<{ x: number; y: number }> {
  return op.tiles
    .filter((t) => (t.buildingMaxHp ?? 0) > 0 && (t.buildingHp ?? 0) > 0)
    .map((t) => ({ x: t.x, y: t.y }));
}

export function generateIntentsForRound(op: TacticalOperationState): KaijuIntent[] {
  const r = op.round;
  const esc = Boolean(op.escalated);
  const kId = op.kaiju.id;

  // Standalone 3-round BIUS! Tactical Tutorial against Hypertension, The Pressure Brute
  if (op.operationId === 'op_tutorial_bius') {
    const shockwaveIntent: KaijuIntent = {
      id: `tut_r${r}_1`,
      order: 1,
      label: 'Gelombang Tekanan',
      anchorType: 'kaiju_linked',
      kind: 'shockwave',
      originX: op.kaiju.x,
      originY: op.kaiju.y,
      dir: op.kaiju.facing,
      damage: 1,
      pushDir: op.kaiju.facing,
      range: 6,
      flanking: false,
    };
    if (r === 1) {
      // Round 1 focuses cleanly on reading the declared shockwave & shielding/blocking for the clinic
      return [shockwaveIntent];
    }
    const tremorTargets =
      r === 2
        ? [
            { x: 2, y: 6 },
            { x: 3, y: 6 },
          ]
        : [
            { x: 3, y: 6 },
            { x: 4, y: 6 },
          ];
    return [
      shockwaveIntent,
      {
        id: `tut_r${r}_2`,
        order: 2,
        label: 'Gegaran Paip Tekanan',
        anchorType: 'tile_anchored',
        kind: 'tile_tremor',
        originX: tremorTargets[0].x,
        originY: tremorTargets[0].y,
        targetTiles: tremorTargets,
        damage: 1,
      },
    ];
  }

  // Classic Tekanan di Kangar (or Campaign Hypertension)
  if (kId === 'hypertension') {
    const bld = getBuildingPositions(op);
    const tremorTargets: Array<{ x: number; y: number }> =
      bld.length >= 4
        ? r % 2 === 1
          ? [bld[0], bld[2]]
          : [bld[1], bld[3]]
        : r % 2 === 1
          ? [
              { x: 1, y: 6 },
              { x: 6, y: 6 },
            ]
          : [
              { x: 2, y: 6 },
              { x: 7, y: 6 },
            ];

    return [
      {
        id: `int_r${r}_1`,
        order: 1,
        label: esc ? 'Gelombang Tekanan Lebar' : 'Gelombang Tekanan',
        anchorType: 'kaiju_linked',
        kind: 'shockwave',
        originX: op.kaiju.x,
        originY: op.kaiju.y,
        dir: op.kaiju.facing,
        damage: 1,
        pushDir: op.kaiju.facing,
        range: 6,
        flanking: esc,
      },
      {
        id: `int_r${r}_2`,
        order: 2,
        label: 'Gegaran Paip Tekanan',
        anchorType: 'tile_anchored',
        kind: 'tile_tremor',
        originX: tremorTargets[0].x,
        originY: tremorTargets[0].y,
        targetTiles: tremorTargets,
        damage: 1,
      },
    ];
  }

  // Dengue Fever: The Mosquito King (Classic & Campaign)
  if (kId === 'dengue') {
    const seedCandidates = [
      { x: 2, y: 6 },
      { x: 6, y: 6 },
      { x: 1, y: 7 },
      { x: 7, y: 7 },
      { x: 4, y: 5 },
      { x: 3, y: 6 },
    ];
    const seedTile = seedCandidates[(r - 1) % seedCandidates.length];
    const activeSwarms = op.tiles
      .filter((t) => t.swarm)
      .slice(0, esc ? 4 : 3)
      .map((t) => ({ x: t.x, y: t.y }));

    return [
      {
        id: `int_r${r}_1`,
        order: 1,
        label: 'Tiupan Sayap',
        anchorType: 'kaiju_linked',
        kind: 'wing_gust',
        originX: op.kaiju.x,
        originY: op.kaiju.y,
        dir: op.kaiju.facing,
        damage: 1,
        pushDir: op.kaiju.facing,
        range: 5,
      },
      {
        id: `int_r${r}_2`,
        order: 2,
        label: 'Serangan Kawanan',
        anchorType: 'tile_anchored',
        kind: 'swarm_strike',
        originX: activeSwarms[0]?.x ?? 4,
        originY: activeSwarms[0]?.y ?? 4,
        targetTiles: activeSwarms.length > 0 ? activeSwarms : [{ x: 4, y: 4 }],
        damage: 1,
      },
      {
        id: `int_r${r}_3`,
        order: 3,
        label: 'Sebaran Penanda Nyamuk',
        anchorType: 'tile_anchored',
        kind: 'swarm_seed',
        originX: seedTile.x,
        originY: seedTile.y,
        targetTiles: [seedTile],
        damage: 0,
        spreadsSwarm: true,
      },
    ];
  }

  // 2. Diabetes Mellitus: The Glucose Giant — pulls linked crystal caches toward itself
  if (kId === 'diabetes_mellitus') {
    const caches = op.tiles.filter((t) => t.crystalCache).map((t) => ({ x: t.x, y: t.y }));
    const bld = getBuildingPositions(op);
    const tremor = bld.length >= 2 ? [bld[(r - 1) % bld.length], bld[r % bld.length]] : [{ x: 2, y: 6 }];
    return [
      {
        id: `int_r${r}_1`,
        order: 1,
        label: esc ? 'Tarikan Kristal Rapat' : 'Tarikan Kristal Glukosa',
        anchorType: 'tile_anchored',
        kind: 'crystal_pull',
        originX: caches[0]?.x ?? op.kaiju.x,
        originY: caches[0]?.y ?? op.kaiju.y + 2,
        targetTiles: caches,
        damage: 1,
      },
      {
        id: `int_r${r}_2`,
        order: 2,
        label: 'Gegaran Hiperglisemia',
        anchorType: 'tile_anchored',
        kind: 'tile_tremor',
        originX: tremor[0].x,
        originY: tremor[0].y,
        targetTiles: tremor,
        damage: 1,
      },
    ];
  }

  // 4. Asthma: The Smog Wraith — sweeps moving smog band across board (covered walkways shelter!)
  if (kId === 'asthma') {
    const rowA = [3, 5, 6, 4, 5, 3][(r - 1) % 6];
    const rowB = [6, 3, 4, 6, 3, 5][(r - 1) % 6];
    const bandA: Array<{ x: number; y: number }> = [];
    for (let x = 1; x <= 7; x++) bandA.push({ x, y: rowA });

    const intents: KaijuIntent[] = [
      {
        id: `int_r${r}_1`,
        order: 1,
        label: `Sapuan Jerebu (Baris ${rowA})`,
        anchorType: 'tile_anchored',
        kind: 'smog_sweep',
        originX: 1,
        originY: rowA,
        dir: 'E',
        targetTiles: bandA,
        damage: 1,
      },
    ];

    if (esc) {
      const bandB: Array<{ x: number; y: number }> = [];
      for (let x = 1; x <= 7; x++) bandB.push({ x, y: rowB });
      intents.push({
        id: `int_r${r}_2`,
        order: 2,
        label: `Sapuan Jerebu Kedua (Baris ${rowB})`,
        anchorType: 'tile_anchored',
        kind: 'smog_sweep',
        originX: 7,
        originY: rowB,
        dir: 'W',
        targetTiles: bandB,
        damage: 1,
      });
    } else {
      const bld = getBuildingPositions(op);
      const t = bld[(r - 1) % Math.max(1, bld.length)] ?? { x: 2, y: 6 };
      intents.push({
        id: `int_r${r}_2`,
        order: 2,
        label: 'Hembusan Jerebu',
        anchorType: 'tile_anchored',
        kind: 'tile_tremor',
        originX: t.x,
        originY: t.y,
        targetTiles: [t],
        damage: 1,
      });
    }
    return intents;
  }

  // 5. Chronic Kidney Disease: The Tethered Giant — active tether lines snapping across routes
  if (kId === 'chronic_kidney_disease') {
    const anchors = op.tiles.filter((t) => t.tetherAnchor).map((t) => ({ x: t.x, y: t.y }));
    const bld = getBuildingPositions(op);
    const hitBld = bld.length >= 2 ? [bld[(r - 1) % bld.length]] : [{ x: 1, y: 6 }];
    return [
      {
        id: `int_r${r}_1`,
        order: 1,
        label: esc ? 'Sentapan 3 Tambatan' : 'Sentapan Garis Tambatan',
        anchorType: 'tile_anchored',
        kind: 'tether_snap',
        originX: anchors[0]?.x ?? 4,
        originY: anchors[0]?.y ?? 4,
        targetTiles: anchors,
        damage: 1,
      },
      {
        id: `int_r${r}_2`,
        order: 2,
        label: 'Hentakan Toksin',
        anchorType: 'tile_anchored',
        kind: 'tile_tremor',
        originX: hitBld[0].x,
        originY: hitBld[0].y,
        targetTiles: hitBld,
        damage: 1,
      },
    ];
  }

  // 6. Hyperlipidaemia: The Plaque Serpent — visible multi-tile body advances along declared path
  if (kId === 'hyperlipidaemia') {
    const path = op.serpentPath ?? [
      { x: 1, y: 3 },
      { x: 2, y: 3 },
      { x: 3, y: 3 },
      { x: 4, y: 3 },
      { x: 5, y: 3 },
      { x: 6, y: 3 },
      { x: 7, y: 3 },
      { x: 7, y: 5 },
      { x: 6, y: 5 },
      { x: 5, y: 5 },
      { x: 4, y: 5 },
      { x: 3, y: 5 },
      { x: 2, y: 5 },
      { x: 1, y: 5 },
    ];
    const headIdx = op.serpentHeadIndex ?? 2;
    const nextHead = path[(headIdx + 1) % path.length];
    const nextHead2 = path[(headIdx + 2) % path.length];
    const targets = esc ? [nextHead, nextHead2] : [nextHead];
    const bld = getBuildingPositions(op);
    const bTarget = bld[(r - 1) % Math.max(1, bld.length)] ?? { x: 6, y: 6 };

    return [
      {
        id: `int_r${r}_1`,
        order: 1,
        label: esc ? 'Luncuran Ular Plak Panjang' : 'Luncuran Ular Plak',
        anchorType: 'tile_anchored',
        kind: 'serpent_slither',
        originX: nextHead.x,
        originY: nextHead.y,
        targetTiles: targets,
        damage: 1,
        pushDir: 'S',
      },
      {
        id: `int_r${r}_2`,
        order: 2,
        label: 'Sumbatan Arteri',
        anchorType: 'tile_anchored',
        kind: 'tile_tremor',
        originX: bTarget.x,
        originY: bTarget.y,
        targetTiles: [bTarget],
        damage: 1,
      },
    ];
  }

  // 7. Pneumonia: The Lung Flood (CD) — floods marked low-ground tiles while raised walkways stay dry
  if (kId === 'pneumonia') {
    const lowTiles = op.tiles.filter((t) => t.lowGround).map((t) => ({ x: t.x, y: t.y }));
    const pickStart = ((r - 1) * 2) % Math.max(1, lowTiles.length);
    const floodTargets: Array<{ x: number; y: number }> = [];
    const floodCount = esc ? 3 : 2;
    for (let i = 0; i < Math.min(floodCount, lowTiles.length); i++) {
      floodTargets.push(lowTiles[(pickStart + i) % lowTiles.length]);
    }
    return [
      {
        id: `int_r${r}_1`,
        order: 1,
        label: 'Tiupan Lembap',
        anchorType: 'kaiju_linked',
        kind: 'wing_gust',
        originX: op.kaiju.x,
        originY: op.kaiju.y,
        dir: op.kaiju.facing,
        damage: 1,
        pushDir: op.kaiju.facing,
        range: 4,
      },
      {
        id: `int_r${r}_2`,
        order: 2,
        label: 'Banjir Kawasan Rendah',
        anchorType: 'tile_anchored',
        kind: 'lung_flood',
        originX: floodTargets[0]?.x ?? 4,
        originY: floodTargets[0]?.y ?? 5,
        targetTiles: floodTargets.length > 0 ? floodTargets : [{ x: 3, y: 5 }, { x: 5, y: 5 }],
        damage: 1,
      },
    ];
  }

  // 8. Heart Failure: The Drowned Pump — alternating inward pull / outward push pulses
  if (kId === 'heart_failure') {
    const mode: 'inward' | 'outward' = op.pumpPhase ?? (r % 2 === 1 ? 'inward' : 'outward');
    const pulseRange = esc ? 4 : 3;
    const cx = op.kaiju.x + 0.5;
    const cy = op.kaiju.y + 0.5;
    const pulseTiles: Array<{ x: number; y: number }> = [];
    for (let y = 0; y < op.height; y++) {
      for (let x = 0; x < op.width; x++) {
        if (isKaijuTile(op, x, y)) continue;
        const dist = Math.abs(x - cx) + Math.abs(y - cy);
        if (dist <= pulseRange + 0.5) {
          pulseTiles.push({ x, y });
        }
      }
    }
    const bld = getBuildingPositions(op);
    const bTarget = bld[(r - 1) % Math.max(1, bld.length)] ?? { x: 2, y: 6 };
    return [
      {
        id: `int_r${r}_1`,
        order: 1,
        label: mode === 'inward' ? 'Denyut Tarikan Pam (Ke Dalam)' : 'Denyut Tolakan Pam (Ke Luar)',
        anchorType: 'kaiju_linked',
        kind: 'pump_pulse',
        originX: op.kaiju.x,
        originY: op.kaiju.y,
        targetTiles: pulseTiles,
        damage: 1,
        range: pulseRange,
        pulseMode: mode,
      },
      {
        id: `int_r${r}_2`,
        order: 2,
        label: 'Limpa Cecair Pam',
        anchorType: 'tile_anchored',
        kind: 'tile_tremor',
        originX: bTarget.x,
        originY: bTarget.y,
        targetTiles: [bTarget],
        damage: 1,
      },
    ];
  }

  // 9. Gout: The Crystal Tyrant — raises solid crystal walls at marked junctions
  if (kId === 'gout') {
    const junctions = [
      { x: 2, y: 4 },
      { x: 6, y: 4 },
      { x: 4, y: 5 },
      { x: 3, y: 5 },
      { x: 5, y: 5 },
      { x: 4, y: 4 },
    ];
    const jA = junctions[(r - 1) % junctions.length];
    const jB = junctions[r % junctions.length];
    const targets = esc ? [jA, jB] : [jA];
    const bld = getBuildingPositions(op);
    const bTarget = bld[(r - 1) % Math.max(1, bld.length)] ?? { x: 1, y: 6 };
    return [
      {
        id: `int_r${r}_1`,
        order: 1,
        label: 'Binaan Dinding Kristal Gout',
        anchorType: 'tile_anchored',
        kind: 'gout_crystal',
        originX: jA.x,
        originY: jA.y,
        targetTiles: targets,
        damage: 1,
      },
      {
        id: `int_r${r}_2`,
        order: 2,
        label: 'Hentakan Sendi Kristal',
        anchorType: 'tile_anchored',
        kind: 'tile_tremor',
        originX: bTarget.x,
        originY: bTarget.y,
        targetTiles: [bTarget],
        damage: 1,
      },
    ];
  }

  // 10. Osteoarthritis: The Grinding Elder — cracks road tiles, then breaks cracked tiles
  if (kId === 'osteoarthritis') {
    const existingCracked = op.tiles.filter((t) => t.cracked && !t.broken).map((t) => ({ x: t.x, y: t.y }));
    const roadSteps = [
      { x: 4, y: 4 },
      { x: 2, y: 4 },
      { x: 6, y: 4 },
      { x: 4, y: 5 },
      { x: 3, y: 5 },
      { x: 5, y: 5 },
    ];
    const nextFresh = roadSteps[(r - 1) % roadSteps.length];
    const targets: Array<{ x: number; y: number }> = [];
    if (existingCracked.length > 0) targets.push(existingCracked[0]);
    if (!targets.some((p) => p.x === nextFresh.x && p.y === nextFresh.y)) {
      targets.push(nextFresh);
    }
    const bld = getBuildingPositions(op);
    const bTarget = bld[(r - 1) % Math.max(1, bld.length)] ?? { x: 6, y: 6 };
    return [
      {
        id: `int_r${r}_1`,
        order: 1,
        label: 'Langkah Berat Meretak Jalan',
        anchorType: 'tile_anchored',
        kind: 'crack_step',
        originX: targets[0].x,
        originY: targets[0].y,
        targetTiles: targets,
        damage: 1,
      },
      {
        id: `int_r${r}_2`,
        order: 2,
        label: 'Gegaran Pengisar',
        anchorType: 'tile_anchored',
        kind: 'tile_tremor',
        originX: bTarget.x,
        originY: bTarget.y,
        targetTiles: [bTarget],
        damage: 1,
      },
    ];
  }

  // 11. GERD: The Acid Maw — arcs splash onto marked landing tiles leaving acid puddles
  if (kId === 'gerd') {
    const landingSets: Array<Array<{ x: number; y: number }>> = [
      [
        { x: 2, y: 5 },
        { x: 6, y: 5 },
      ],
      [
        { x: 4, y: 4 },
        { x: 3, y: 6 },
      ],
      [
        { x: 5, y: 5 },
        { x: 1, y: 6 },
      ],
      [
        { x: 3, y: 4 },
        { x: 7, y: 6 },
      ],
    ];
    const targets = landingSets[(r - 1) % landingSets.length];
    return [
      {
        id: `int_r${r}_1`,
        order: 1,
        label: esc ? 'Lengkung Asid Berpanjangan (2 Pusingan)' : 'Lengkung Percikan Asid',
        anchorType: 'tile_anchored',
        kind: 'acid_arc',
        originX: targets[0].x,
        originY: targets[0].y,
        targetTiles: targets,
        damage: 1,
        acidDuration: esc ? 2 : 1,
      },
      {
        id: `int_r${r}_2`,
        order: 2,
        label: 'Wap Refluks',
        anchorType: 'kaiju_linked',
        kind: 'shockwave',
        originX: op.kaiju.x,
        originY: op.kaiju.y,
        dir: op.kaiju.facing,
        damage: 1,
        pushDir: op.kaiju.facing,
        range: 4,
      },
    ];
  }

  // 12. Tuberculosis: The Cavern Wraith (CD) — fictional echo through marked covered corridors
  const corridorA: Array<{ x: number; y: number }> = [];
  for (let x = 1; x <= 7; x++) corridorA.push({ x, y: r % 2 === 1 ? 3 : 6 });
  const corridorB: Array<{ x: number; y: number }> = [];
  for (let x = 7; x >= 1; x--) corridorB.push({ x, y: r % 2 === 1 ? 6 : 3 });

  const tbIntents: KaijuIntent[] = [
    {
      id: `int_r${r}_1`,
      order: 1,
      label: `Gema Koridor #1 (Baris ${corridorA[0].y})`,
      anchorType: 'tile_anchored',
      kind: 'cavern_echo',
      originX: corridorA[0].x,
      originY: corridorA[0].y,
      dir: 'E',
      targetTiles: corridorA,
      damage: 1,
    },
  ];
  if (esc) {
    tbIntents.push({
      id: `int_r${r}_2`,
      order: 2,
      label: `Gema Koridor Kedua #2 (Baris ${corridorB[0].y})`,
      anchorType: 'tile_anchored',
      kind: 'cavern_echo',
      originX: corridorB[0].x,
      originY: corridorB[0].y,
      dir: 'W',
      targetTiles: corridorB,
      damage: 1,
    });
  } else {
    tbIntents.push({
      id: `int_r${r}_2`,
      order: 2,
      label: 'Tiupan Rongga',
      anchorType: 'kaiju_linked',
      kind: 'wing_gust',
      originX: op.kaiju.x,
      originY: op.kaiju.y,
      dir: op.kaiju.facing,
      damage: 1,
      pushDir: op.kaiju.facing,
      range: 4,
    });
  }
  return tbIntents;
}

export function createBiusTutorialOperation(instanceId = 'tut_bius_1'): TacticalOperationState {
  const width = 9;
  const height = 9;
  const tiles = createEmptyGrid(width, height);

  // Framing shophouses in Bandar Kangar neighbourhood (enclosing Zon Selamat (8,6) so debris at (7,6) blocks the sole entrance)
  for (const [sx, sy] of [
    [0, 1],
    [0, 2],
    [8, 1],
    [8, 2],
    [0, 7],
    [8, 5],
    [8, 7],
  ]) {
    setTile(tiles, width, sx, sy, { terrain: 'shophouse' });
  }

  // Longkang & bridges at y=4
  for (let x = 0; x < width; x++) {
    if (x === 2 || x === 4 || x === 6) {
      setTile(tiles, width, x, 4, { terrain: 'bridge' });
    } else {
      setTile(tiles, width, x, 4, { terrain: 'longkang' });
    }
  }

  // Covered walkway at y=5 (including (7,5) so Encik Razak can step adjacent to debris at (7,6))
  for (let x = 1; x <= 7; x++) {
    setTile(tiles, width, x, 5, { terrain: 'walkway' });
  }
  setTile(tiles, width, 6, 6, { terrain: 'walkway' });

  // Threatened Klinik Kesihatan Bandar Kangar right in Hypertension's South shockwave path (x=3..4, y=6)
  setTile(tiles, width, 2, 6, {
    terrain: 'clinic_roof',
    buildingId: 'tut_klinik_w',
    buildingLabel: 'Klinik Kesihatan Bandar Kangar (Sayap Barat)',
    buildingHp: 2,
    buildingMaxHp: 2,
  });
  setTile(tiles, width, 3, 6, {
    terrain: 'clinic_roof',
    buildingId: 'tut_klinik_c',
    buildingLabel: 'Klinik Kesihatan Bandar Kangar (Bumbung Utama)',
    buildingHp: 2,
    buildingMaxHp: 2,
  });
  setTile(tiles, width, 4, 6, {
    terrain: 'clinic_roof',
    buildingId: 'tut_klinik_e',
    buildingLabel: 'Klinik Kesihatan Bandar Kangar (Sayap Timur)',
    buildingHp: 2,
    buildingMaxHp: 2,
  });

  // Stabiliser pads for Round 3 practice
  setTile(tiles, width, 2, 3, { terrain: 'stabiliser_pad' });
  setTile(tiles, width, 4, 5, { terrain: 'stabiliser_pad' });

  // Blocked evacuation route (7,6) -> Zon Selamat / Titik Pengambilan (8,6)
  setTile(tiles, width, 7, 6, { terrain: 'road', debris: true });
  setTile(tiles, width, 8, 6, { terrain: 'pickup_zone' });

  // Prepared squad drawn from existing Klinik Kesihatan Bandar Kangar staff roles
  const units: TacticalUnit[] = [
    {
      id: 'tut_mo',
      name: 'Dr. Nadia',
      role: 'mo',
      avatarVariant: 4,
      x: 2,
      y: 5,
      hp: 3,
      maxHp: 3,
      fatigueStart: 10,
      moveRange: 3,
      movedThisRound: false,
      actedThisRound: false,
      defensiveCharge: false,
      moveStartPos: null,
    },
    {
      id: 'tut_general',
      name: 'Encik Razak',
      role: 'general',
      avatarVariant: 9,
      x: 5,
      y: 5,
      hp: 3,
      maxHp: 3,
      fatigueStart: 10,
      moveRange: 3,
      movedThisRound: false,
      actedThisRound: false,
      defensiveCharge: false,
      moveStartPos: null,
    },
    {
      id: 'tut_nurse',
      name: 'Jururawat Aina',
      role: 'nurse',
      avatarVariant: 1,
      x: 5,
      y: 6,
      hp: 3,
      maxHp: 3,
      fatigueStart: 10,
      moveRange: 3,
      movedThisRound: false,
      actedThisRound: false,
      defensiveCharge: false,
      moveStartPos: null,
    },
  ];

  const civilians: TacticalCivilian[] = [
    {
      id: 'tut_civ_1',
      label: 'Pak Cik Hamid',
      x: 6,
      y: 6,
      hp: 2,
      maxHp: 2,
      evacuated: false,
      injured: false,
    },
  ];

  const op: TacticalOperationState = {
    instanceId,
    operationId: 'op_tutorial_bius',
    title: 'BIUS! — Tutorial Taktikal',
    subtitle: 'Latihan 3 Pusingan · Hipertensi (Gergasi Tekanan)',
    districtArea: 'Bandar Kangar · Sekitar Klinik Kesihatan',
    round: 1,
    maxRounds: 3,
    campaignTimeMinutes: 0,
    width,
    height,
    tiles,
    units,
    civilians,
    kaiju: {
      id: 'hypertension',
      name: 'Hipertensi · Gergasi Tekanan',
      subtitle: 'Hypertension, The Pressure Brute',
      category: 'NCD',
      x: 3,
      y: 1,
      w: 2,
      h: 2,
      facing: 'S',
      pressureGauge: 50,
      stabilisedHits: 0,
    },
    intents: [],
    stabilisationProgress: 0,
    stabilisationTarget: 2,
    evacuatedCount: 0,
    evacuationTarget: 1,
    swarmTargetMax: 0,
    initialBuildingCount: 3,
    turnLog: [
      'Pusingan 1/3: Semak ramalan Gelombang Tekanan ke arah Klinik Kesihatan. Pasang Perisai BIUS atau Penghalang sebelum menekan Tamat Giliran.',
    ],
    status: 'active',
    resultSummary: null,
    resultApplied: false,
    deployedStaffIds: units.map((u) => u.id),
    coverageLostRooms: [],
    animEventSeq: 0,
    lastAnimEvent: null,
    kaijuDefeated: false,
    musicSet: 'main',
    deploymentOrder: 1,
  };
  op.intents = generateIntentsForRound(op);
  return op;
}

export function createTacticalOperation(
  instanceId: string,
  operationId: BiusOperationId,
  deployedStaff: StaffMember[],
  coverageLostRooms: CoverageGapPreview[]
): TacticalOperationState {
  const width = 9;
  const height = 9;
  const tiles = createEmptyGrid(width, height);

  if (operationId === 'op_tekanan_kangar') {
    for (const [sx, sy] of [
      [0, 1],
      [0, 2],
      [8, 1],
      [8, 2],
      [0, 7],
      [8, 7],
    ]) {
      setTile(tiles, width, sx, sy, { terrain: 'shophouse' });
    }
    for (let x = 0; x < width; x++) {
      if (x === 2 || x === 4 || x === 6) {
        setTile(tiles, width, x, 4, { terrain: 'bridge' });
      } else {
        setTile(tiles, width, x, 4, { terrain: 'longkang' });
      }
    }
    for (let x = 1; x <= 7; x++) {
      setTile(tiles, width, x, 5, { terrain: 'walkway' });
    }
    setTile(tiles, width, 4, 4, { terrain: 'bridge', debris: true });

    setTile(tiles, width, 1, 6, {
      terrain: 'clinic_roof',
      buildingId: 'klinik_w',
      buildingLabel: 'Klinik Kesihatan Bandar Kangar (Sayap Barat)',
      buildingHp: 2,
      buildingMaxHp: 2,
    });
    setTile(tiles, width, 2, 6, {
      terrain: 'clinic_roof',
      buildingId: 'klinik_e',
      buildingLabel: 'Klinik Kesihatan Bandar Kangar (Bumbung Utama)',
      buildingHp: 2,
      buildingMaxHp: 2,
    });
    setTile(tiles, width, 6, 6, {
      terrain: 'hall_roof',
      buildingId: 'dewan_w',
      buildingLabel: 'Dewan Komuniti Bandar Kangar (Barat)',
      buildingHp: 2,
      buildingMaxHp: 2,
    });
    setTile(tiles, width, 7, 6, {
      terrain: 'hall_roof',
      buildingId: 'dewan_e',
      buildingLabel: 'Dewan Komuniti Bandar Kangar (Timur)',
      buildingHp: 2,
      buildingMaxHp: 2,
    });

    for (const [px, py] of [
      [2, 3],
      [6, 3],
      [4, 5],
    ]) {
      setTile(tiles, width, px, py, { terrain: 'stabiliser_pad' });
    }

    const spawns = [
      { x: 3, y: 5 },
      { x: 5, y: 5 },
      { x: 2, y: 5 },
    ];
    const units: TacticalUnit[] = deployedStaff.slice(0, 3).map((st, idx) => ({
      id: st.id,
      name: st.name,
      role: st.role,
      avatarVariant: st.avatarVariant,
      x: spawns[idx].x,
      y: spawns[idx].y,
      hp: 3,
      maxHp: 3,
      fatigueStart: Math.round(st.fatigue),
      moveRange: st.fatigue >= 75 ? 2 : 3,
      movedThisRound: false,
      actedThisRound: false,
      defensiveCharge: false,
      moveStartPos: null,
    }));

    const op: TacticalOperationState = {
      instanceId,
      operationId,
      title: 'Tekanan di Kangar',
      subtitle: 'Operasi NCD · Hipertensi (Gergasi Tekanan)',
      districtArea: 'Klinik Kesihatan Bandar Kangar & Dewan Komuniti',
      round: 1,
      maxRounds: 6,
      campaignTimeMinutes: 25,
      width,
      height,
      tiles,
      units,
      civilians: [],
      kaiju: {
        id: 'hypertension',
        name: 'Hipertensi · Gergasi Tekanan',
        subtitle: 'Hypertension, The Pressure Brute',
        category: 'NCD',
        x: 3,
        y: 1,
        w: 2,
        h: 2,
        facing: 'S',
        pressureGauge: 55,
        stabilisedHits: 0,
      },
      intents: [],
      stabilisationProgress: 0,
      stabilisationTarget: 4,
      evacuatedCount: 0,
      evacuationTarget: 0,
      swarmTargetMax: 0,
      initialBuildingCount: 4,
      turnLog: [
        'Pusingan 1: Gergasi Tekanan dikesan di utara Klinik Kesihatan Bandar Kangar. Semak ramalan serangan sebelum menggerakkan skuad.',
      ],
      status: 'active',
      resultSummary: null,
      resultApplied: false,
      deployedStaffIds: deployedStaff.map((s) => s.id),
      coverageLostRooms,
      animEventSeq: 0,
      lastAnimEvent: null,
      kaijuDefeated: false,
    };
    op.intents = generateIntentsForRound(op);
    return op;
  }

  // CD OPERATION: Bayang Nyamuk — Bandar Kangar Residential & Market District
  setTile(tiles, width, 1, 2, {
    terrain: 'market_roof',
    buildingId: 'pasar_1',
    buildingLabel: 'Pasar Pagi Bandar Kangar (Barat)',
    buildingHp: 2,
    buildingMaxHp: 2,
  });
  setTile(tiles, width, 2, 2, {
    terrain: 'market_roof',
    buildingId: 'pasar_2',
    buildingLabel: 'Pasar Pagi Bandar Kangar (Timur)',
    buildingHp: 2,
    buildingMaxHp: 2,
  });
  setTile(tiles, width, 6, 2, {
    terrain: 'residential',
    buildingId: 'taman_1',
    buildingLabel: 'Taman Perumahan Kangar (Blok A)',
    buildingHp: 2,
    buildingMaxHp: 2,
  });
  setTile(tiles, width, 7, 2, {
    terrain: 'residential',
    buildingId: 'taman_2',
    buildingLabel: 'Taman Perumahan Kangar (Blok B)',
    buildingHp: 2,
    buildingMaxHp: 2,
  });
  setTile(tiles, width, 0, 5, { terrain: 'shophouse' });
  setTile(tiles, width, 8, 5, { terrain: 'shophouse' });

  for (let x = 1; x <= 7; x++) {
    setTile(tiles, width, x, 3, { terrain: 'walkway' });
    setTile(tiles, width, x, 6, { terrain: 'walkway' });
  }
  for (let x = 0; x < width; x++) {
    if (x === 2 || x === 4 || x === 6) {
      setTile(tiles, width, x, 4, { terrain: 'bridge' });
    } else {
      setTile(tiles, width, x, 4, { terrain: 'longkang' });
    }
  }
  setTile(tiles, width, 1, 8, { terrain: 'pickup_zone' });
  setTile(tiles, width, 7, 8, { terrain: 'pickup_zone' });

  setTile(tiles, width, 4, 4, { terrain: 'bridge', swarm: true });
  setTile(tiles, width, 2, 5, { terrain: 'road', swarm: true });
  setTile(tiles, width, 6, 5, { terrain: 'road', swarm: true });
  setTile(tiles, width, 4, 6, { terrain: 'walkway', debris: true });

  const civilians: TacticalCivilian[] = [
    { id: 'civ_1', label: 'Pak Cik Harun', x: 2, y: 6, hp: 2, maxHp: 2, evacuated: false, injured: false },
    { id: 'civ_2', label: 'Puan Salma', x: 6, y: 6, hp: 2, maxHp: 2, evacuated: false, injured: false },
    { id: 'civ_3', label: 'Adik Amir', x: 1, y: 7, hp: 2, maxHp: 2, evacuated: false, injured: false },
    { id: 'civ_4', label: 'Mak Cik Timah', x: 7, y: 7, hp: 2, maxHp: 2, evacuated: false, injured: false },
  ];

  const spawns = [
    { x: 3, y: 5 },
    { x: 5, y: 5 },
    { x: 3, y: 7 },
  ];
  const units: TacticalUnit[] = deployedStaff.slice(0, 3).map((st, idx) => ({
    id: st.id,
    name: st.name,
    role: st.role,
    avatarVariant: st.avatarVariant,
    x: spawns[idx].x,
    y: spawns[idx].y,
    hp: 3,
    maxHp: 3,
    fatigueStart: Math.round(st.fatigue),
    moveRange: st.fatigue >= 75 ? 2 : 3,
    movedThisRound: false,
    actedThisRound: false,
    defensiveCharge: false,
    moveStartPos: null,
  }));

  const op: TacticalOperationState = {
    instanceId,
    operationId,
    title: 'Bayang Nyamuk',
    subtitle: 'Operasi CD · Demam Denggi (Raja Nyamuk)',
    districtArea: 'Pasar Pagi & Taman Perumahan Bandar Kangar',
    round: 1,
    maxRounds: 6,
    campaignTimeMinutes: 25,
    width,
    height,
    tiles,
    units,
    civilians,
    kaiju: {
      id: 'dengue',
      name: 'Demam Denggi · Raja Nyamuk',
      subtitle: 'Dengue Fever, The Mosquito King',
      category: 'CD',
      x: 3,
      y: 0,
      w: 2,
      h: 2,
      facing: 'S',
      pressureGauge: 60,
      stabilisedHits: 0,
    },
    intents: [],
    stabilisationProgress: 0,
    stabilisationTarget: 0,
    evacuatedCount: 0,
    evacuationTarget: 3,
    swarmTargetMax: 2,
    initialBuildingCount: 4,
    turnLog: [
      'Pusingan 1: Raja Nyamuk menebar penanda kawanan di Pasar Pagi & perumahan Bandar Kangar. Pindahkan sekurang-kurangnya 3 penduduk dan kawal penanda kawanan (<= 2).',
    ],
    status: 'active',
    resultSummary: null,
    resultApplied: false,
    deployedStaffIds: deployedStaff.map((s) => s.id),
    coverageLostRooms,
    animEventSeq: 0,
    lastAnimEvent: null,
    kaijuDefeated: false,
  };
  op.intents = generateIntentsForRound(op);
  return op;
}

/**
 * Create a five-day Kempen Lima Hari tactical operation for ANY of the 12 BIUS! monsters,
 * strictly reflecting its base vs late-escalation tactical mechanics & deterministic board variation!
 */
export function createCampaignTacticalOperation(
  instanceId: string,
  incident: CampaignIncident,
  deployedStaff: StaffMember[],
  coverageLostRooms: CoverageGapPreview[],
  escalated: boolean
): TacticalOperationState {
  const dossier = MONSTER_DOSSIER_BY_ID[incident.monsterId];
  const isCd = dossier.category === 'CD';
  const width = 9;
  const height = 9;
  const tiles = createEmptyGrid(width, height);
  const shift = incident.targetShiftOffset; // -1, 0, +1
  const kaijuX = clampCoord(3 + shift, 2, 5);
  const kaijuY = isCd ? 0 : 1;

  // Base district layout varied cleanly by mapVariant (0, 1, 2)
  const bridgeXs =
    incident.mapVariant === 1 ? [1, 4, 7] : incident.mapVariant === 2 ? [2, 5, 7] : [2, 4, 6];
  for (let x = 0; x < width; x++) {
    if (bridgeXs.includes(x)) {
      setTile(tiles, width, x, 4, { terrain: 'bridge' });
    } else {
      setTile(tiles, width, x, 4, { terrain: 'longkang' });
    }
  }

  // Shophouse flanks
  for (const [sx, sy] of [
    [0, 1],
    [8, 1],
    [0, 7],
    [8, 7],
  ]) {
    setTile(tiles, width, sx, sy, { terrain: 'shophouse' });
  }

  let civilians: TacticalCivilian[] = [];
  let spawns: Array<{ x: number; y: number }> = [
    { x: 3, y: 5 },
    { x: 5, y: 5 },
    { x: 2, y: 5 },
  ];

  if (isCd) {
    // CD missions: Pasar Pagi / Taman Perumahan / Covered Walkways / Pickup Zones
    setTile(tiles, width, 1, 2, {
      terrain: 'market_roof',
      buildingId: 'pasar_1',
      buildingLabel: 'Pasar Pagi Bandar Kangar (Barat)',
      buildingHp: 2,
      buildingMaxHp: 2,
    });
    setTile(tiles, width, 2, 2, {
      terrain: 'market_roof',
      buildingId: 'pasar_2',
      buildingLabel: 'Pasar Pagi Bandar Kangar (Timur)',
      buildingHp: 2,
      buildingMaxHp: 2,
    });
    setTile(tiles, width, 6, 2, {
      terrain: 'residential',
      buildingId: 'taman_1',
      buildingLabel: 'Taman Perumahan Kangar (Blok A)',
      buildingHp: 2,
      buildingMaxHp: 2,
    });
    setTile(tiles, width, 7, 2, {
      terrain: 'residential',
      buildingId: 'taman_2',
      buildingLabel: 'Taman Perumahan Kangar (Blok B)',
      buildingHp: 2,
      buildingMaxHp: 2,
    });
    for (let x = 1; x <= 7; x++) {
      setTile(tiles, width, x, 3, { terrain: 'walkway' });
      setTile(tiles, width, x, 6, { terrain: 'walkway' });
    }
    setTile(tiles, width, 1, 8, { terrain: 'pickup_zone' });
    setTile(tiles, width, 7, 8, { terrain: 'pickup_zone' });

    civilians = [
      { id: 'civ_1', label: 'Pak Cik Harun', x: 2, y: 6, hp: 2, maxHp: 2, evacuated: false, injured: false },
      { id: 'civ_2', label: 'Puan Salma', x: 6, y: 6, hp: 2, maxHp: 2, evacuated: false, injured: false },
      { id: 'civ_3', label: 'Adik Amir', x: 1, y: 7, hp: 2, maxHp: 2, evacuated: false, injured: false },
      { id: 'civ_4', label: 'Mak Cik Timah', x: 7, y: 7, hp: 2, maxHp: 2, evacuated: false, injured: false },
    ];
    spawns = [
      { x: 3, y: 5 },
      { x: 5, y: 5 },
      { x: 3, y: 7 },
    ];
  } else {
    // NCD missions: Klinik Kesihatan Bandar Kangar & Dewan Komuniti + 3 Stabiliser Pads
    for (let x = 1; x <= 7; x++) {
      setTile(tiles, width, x, 5, { terrain: 'walkway' });
    }
    setTile(tiles, width, 1, 6, {
      terrain: 'clinic_roof',
      buildingId: 'klinik_w',
      buildingLabel: 'Klinik Kesihatan Bandar Kangar (Sayap Barat)',
      buildingHp: 2,
      buildingMaxHp: 2,
    });
    setTile(tiles, width, 2, 6, {
      terrain: 'clinic_roof',
      buildingId: 'klinik_e',
      buildingLabel: 'Klinik Kesihatan Bandar Kangar (Bumbung Utama)',
      buildingHp: 2,
      buildingMaxHp: 2,
    });
    setTile(tiles, width, 6, 6, {
      terrain: 'hall_roof',
      buildingId: 'dewan_w',
      buildingLabel: 'Dewan Komuniti Bandar Kangar (Barat)',
      buildingHp: 2,
      buildingMaxHp: 2,
    });
    setTile(tiles, width, 7, 6, {
      terrain: 'hall_roof',
      buildingId: 'dewan_e',
      buildingLabel: 'Dewan Komuniti Bandar Kangar (Timur)',
      buildingHp: 2,
      buildingMaxHp: 2,
    });

    for (const [px, py] of [
      [2, 3],
      [6, 3],
      [4, 5],
    ]) {
      setTile(tiles, width, px, py, { terrain: 'stabiliser_pad' });
    }
  }

  // Monster-specific initial board setup + late-escalation mechanics!
  let serpentPath: Array<{ x: number; y: number }> | undefined;
  let serpentHeadIndex: number | undefined;
  let serpentLength: number | undefined;
  let pumpPhase: 'inward' | 'outward' | undefined;

  switch (incident.monsterId) {
    case 'dengue': {
      setTile(tiles, width, bridgeXs[1], 4, { swarm: true });
      setTile(tiles, width, 2, 5, { swarm: true });
      setTile(tiles, width, 6, 5, { swarm: true });
      if (escalated) {
        // Late escalation: extra pickup point starts marked!
        setTile(tiles, width, 1, 8, { swarm: true });
      }
      break;
    }
    case 'diabetes_mellitus': {
      // Base: linked crystal caches at row 5; Escalated: closer to kaiju at row 3!
      const cacheRow = escalated ? 3 : 5;
      setTile(tiles, width, 1, cacheRow, { crystalCache: true });
      setTile(tiles, width, 7, cacheRow, { crystalCache: true });
      if (escalated) {
        setTile(tiles, width, 4, 3, { crystalCache: true });
      }
      break;
    }
    case 'hypertension': {
      setTile(tiles, width, bridgeXs[1], 4, { debris: true });
      break;
    }
    case 'asthma': {
      // Covered walkway at y=5 shelters units! Pre-mark light smog on row 3
      for (let x = 1; x <= 7; x++) setTile(tiles, width, x, 3, { smog: true });
      break;
    }
    case 'chronic_kidney_disease': {
      // Base: 2 active tether anchors; Late escalation: 3rd tether starts active separating squad!
      setTile(tiles, width, bridgeXs[0], 4, { tetherAnchor: true });
      setTile(tiles, width, bridgeXs[2], 4, { tetherAnchor: true });
      if (escalated) {
        setTile(tiles, width, 4, 5, { terrain: 'road', tetherAnchor: true });
        setTile(tiles, width, 4, 6, { terrain: 'stabiliser_pad' });
      }
      break;
    }
    case 'hyperlipidaemia': {
      serpentPath = [
        { x: 1, y: 3 },
        { x: 2, y: 3 },
        { x: 3, y: 3 },
        { x: 4, y: 3 },
        { x: 5, y: 3 },
        { x: 6, y: 3 },
        { x: 7, y: 3 },
        { x: 7, y: 5 },
        { x: 6, y: 5 },
        { x: 5, y: 5 },
        { x: 4, y: 5 },
        { x: 3, y: 5 },
        { x: 2, y: 5 },
        { x: 1, y: 5 },
      ];
      serpentLength = escalated ? 5 : 3;
      serpentHeadIndex = serpentLength - 1;
      for (let i = 0; i < serpentLength; i++) {
        const pt = serpentPath[i];
        setTile(tiles, width, pt.x, pt.y, { serpentSegment: true });
      }
      spawns = [
        { x: 3, y: 6 },
        { x: 4, y: 6 },
        { x: 5, y: 6 },
      ];
      break;
    }
    case 'pneumonia': {
      // Mark low-ground road tiles on row 5 & 7; walkways at y=3 & y=6 stay dry!
      for (const [lx, ly] of [
        [2, 5],
        [4, 5],
        [6, 5],
        [3, 7],
        [5, 7],
      ]) {
        setTile(tiles, width, lx, ly, { lowGround: true });
      }
      if (escalated) {
        // Late escalation: 1 low route starts already flooded!
        setTile(tiles, width, 4, 5, { lowGround: true, flooded: true });
        setTile(tiles, width, 2, 5, { lowGround: true, flooded: true });
      }
      break;
    }
    case 'heart_failure': {
      pumpPhase = 'inward';
      setTile(tiles, width, bridgeXs[1], 4, { debris: true });
      break;
    }
    case 'gout': {
      if (escalated) {
        // Late escalation: crystal cluster starts in place at central key junction!
        setTile(tiles, width, bridgeXs[1], 4, { crystalWall: true });
        setTile(tiles, width, bridgeXs[0], 4, { crystalWall: true });
      } else {
        setTile(tiles, width, bridgeXs[1], 4, { debris: true });
      }
      break;
    }
    case 'osteoarthritis': {
      if (escalated) {
        // Late escalation: critical crossing starts already cracked!
        setTile(tiles, width, bridgeXs[1], 4, { cracked: true });
      }
      break;
    }
    case 'gerd': {
      if (escalated) {
        setTile(tiles, width, 4, 4, { acidTurns: 2 });
      }
      break;
    }
    case 'tuberculosis': {
      for (let x = 1; x <= 7; x++) {
        setTile(tiles, width, x, 3, { echoChain: true });
        setTile(tiles, width, x, 6, { echoChain: true });
      }
      setTile(tiles, width, bridgeXs[1], 4, { debris: true });
      break;
    }
  }

  // Ensure spawn tiles are clear of hazards
  const safeSpawns = spawns.map((sp) => {
    const t = tiles[sp.y * width + sp.x];
    if (
      t &&
      (t.crystalCache || t.crystalWall || t.tetherAnchor || t.serpentSegment || t.debris || t.broken)
    ) {
      return { x: sp.x, y: Math.min(7, sp.y + 1) };
    }
    return sp;
  });

  const units: TacticalUnit[] = deployedStaff.slice(0, 3).map((st, idx) => ({
    id: st.id,
    name: st.name,
    role: st.role,
    avatarVariant: st.avatarVariant,
    x: safeSpawns[idx].x,
    y: safeSpawns[idx].y,
    hp: 3,
    maxHp: 3,
    fatigueStart: Math.round(st.fatigue),
    moveRange: st.fatigue >= 75 ? 2 : 3,
    movedThisRound: false,
    actedThisRound: false,
    defensiveCharge: false,
    moveStartPos: null,
  }));

  const stabilisationTarget = isCd ? 0 : incident.isFridayFinale ? 5 : 4;
  const evacuationTarget = isCd ? 3 : 0;
  const swarmTargetMax = incident.monsterId === 'dengue' ? 2 : isCd ? 1 : 0;

  const op: TacticalOperationState = {
    instanceId,
    operationId: 'op_campaign_wave',
    incidentId: incident.incidentId,
    escalated,
    isFridayFinale: incident.isFridayFinale,
    mapVariant: incident.mapVariant,
    title: incident.operationTitle,
    subtitle: `Gelombang ${incident.waveNumber}/5 · ${dossier.category} · ${dossier.nameBm}${escalated ? ' (Meningkat)' : ' (Awal)'}`,
    districtArea: incident.districtArea,
    round: 1,
    maxRounds: incident.isFridayFinale ? 7 : 6,
    campaignTimeMinutes: 25,
    width,
    height,
    tiles,
    units,
    civilians,
    kaiju: {
      id: incident.monsterId,
      name: `${dossier.nameBm} · ${dossier.titleEn}`,
      subtitle: `${dossier.nameEn} — ${dossier.titleEn}`,
      category: dossier.category,
      x: kaijuX,
      y: kaijuY,
      w: 2,
      h: 2,
      facing: 'S',
      pressureGauge: escalated ? 70 : 50,
      stabilisedHits: 0,
    },
    intents: [],
    stabilisationProgress: 0,
    stabilisationTarget,
    evacuatedCount: 0,
    evacuationTarget,
    swarmTargetMax,
    initialBuildingCount: 4,
    turnLog: [
      `Pusingan 1: ${dossier.nameBm} dikesan di ${incident.districtArea}. ${escalated ? `Amaran Lewat: ${incident.escalationWarningBm}` : `Tindak Balas Awal: ${incident.baseWarningBm}`}`,
    ],
    status: 'active',
    resultSummary: null,
    resultApplied: false,
    deployedStaffIds: deployedStaff.map((s) => s.id),
    coverageLostRooms,
    serpentPath,
    serpentHeadIndex,
    serpentLength,
    pumpPhase,
    animEventSeq: 0,
    lastAnimEvent: null,
    kaijuDefeated: false,
  };

  op.intents = generateIntentsForRound(op);
  return op;
}

function getKaijuFrontOrigins(
  op: TacticalOperationState,
  dir: Direction,
  flanking = false
): Array<{ x: number; y: number }> {
  const { x, y, w, h } = op.kaiju;
  const base: Array<{ x: number; y: number }> =
    dir === 'S'
      ? [
          { x, y: y + h - 1 },
          { x: x + w - 1, y: y + h - 1 },
        ]
      : dir === 'N'
        ? [
            { x, y },
            { x: x + w - 1, y },
          ]
        : dir === 'E'
          ? [
              { x: x + w - 1, y },
              { x: x + w - 1, y: y + h - 1 },
            ]
          : [
              { x, y },
              { x, y: y + h - 1 },
            ];

  if (!flanking) return base;
  if (dir === 'S' || dir === 'N') {
    const rowY = base[0].y;
    return [
      { x: Math.max(0, x - 1), y: rowY },
      ...base,
      { x: Math.min(op.width - 1, x + w), y: rowY },
    ];
  }
  const colX = base[0].x;
  return [
    { x: colX, y: Math.max(0, y - 1) },
    ...base,
    { x: colX, y: Math.min(op.height - 1, y + h) },
  ];
}

function tryPushEntity(
  op: TacticalOperationState,
  x: number,
  y: number,
  dir: Direction
): ForecastDisplacement | null {
  const nx = x + DIR_DELTAS[dir].dx;
  const ny = y + DIR_DELTAS[dir].dy;
  const destTile = getTacticalTile(op, nx, ny);
  if (!destTile) return null;

  const unit = op.units.find((u) => u.hp > 0 && u.x === x && u.y === y);
  if (unit && isTileWalkableForUnit(op, nx, ny, unit.id)) {
    const from = { x: unit.x, y: unit.y };
    unit.x = nx;
    unit.y = ny;
    return { entityKind: 'unit', entityId: unit.id, label: unit.name, from, to: { x: nx, y: ny } };
  }

  const civ = op.civilians.find((c) => !c.evacuated && c.hp > 0 && c.x === x && c.y === y);
  if (civ && isTilePassableForCivilian(op, nx, ny, civ.id)) {
    const from = { x: civ.x, y: civ.y };
    civ.x = nx;
    civ.y = ny;
    return { entityKind: 'civilian', entityId: civ.id, label: civ.label, from, to: { x: nx, y: ny } };
  }

  return null;
}

function getPulseDir(
  op: TacticalOperationState,
  tx: number,
  ty: number,
  mode: 'inward' | 'outward'
): Direction {
  const cx = op.kaiju.x + 0.5;
  const cy = op.kaiju.y + 0.5;
  const dx = tx - cx;
  const dy = ty - cy;
  if (Math.abs(dx) >= Math.abs(dy)) {
    if (mode === 'outward') return dx >= 0 ? 'E' : 'W';
    return dx >= 0 ? 'W' : 'E';
  }
  if (mode === 'outward') return dy >= 0 ? 'S' : 'N';
  return dy >= 0 ? 'N' : 'S';
}

function applyTileDamage(
  op: TacticalOperationState,
  tile: TacticalTile,
  damage: number,
  hitUnitIds: Set<string>,
  hitCivIds: Set<string>,
  buildingHits: ForecastStep['buildingHits'],
  unitHits: ForecastStep['unitHits'],
  civilianHits: ForecastStep['civilianHits'],
  displacements: ForecastDisplacement[],
  pushDir?: Direction
): void {
  if (damage <= 0) return;
  const tx = tile.x;
  const ty = tile.y;

  if (tile.buildingHp && tile.buildingHp > 0) {
    tile.buildingHp = Math.max(0, tile.buildingHp - damage);
    buildingHits.push({
      x: tx,
      y: ty,
      label: tile.buildingLabel ?? 'Bangunan',
      damage,
      blocked: false,
    });
  }
  const u = op.units.find((unit) => unit.hp > 0 && unit.x === tx && unit.y === ty && !hitUnitIds.has(unit.id));
  if (u) {
    hitUnitIds.add(u.id);
    if (u.defensiveCharge) {
      u.defensiveCharge = false;
      unitHits.push({ unitId: u.id, name: u.name, damage: 0, blocked: true });
    } else {
      u.hp = Math.max(0, u.hp - damage);
      unitHits.push({ unitId: u.id, name: u.name, damage, blocked: false });
    }
    if (pushDir) {
      const disp = tryPushEntity(op, tx, ty, pushDir);
      if (disp) displacements.push(disp);
    }
  }
  const civ = op.civilians.find(
    (c) => !c.evacuated && c.hp > 0 && c.x === tx && c.y === ty && !hitCivIds.has(c.id)
  );
  if (civ) {
    hitCivIds.add(civ.id);
    civ.hp = Math.max(0, civ.hp - damage);
    civ.injured = true;
    civilianHits.push({ civilianId: civ.id, label: civ.label, damage, blocked: false });
    if (pushDir) {
      const disp = tryPushEntity(op, tx, ty, pushDir);
      if (disp) displacements.push(disp);
    }
  }
}

/**
 * SINGLE DETERMINISTIC RESOLUTION ENGINE
 * Used identically for BOTH live forecast preview (`computeTurnForecast`) and committed `"Tamat Giliran"` (`endTacticalRound`).
 */
function resolveEnemyIntentsInPlace(op: TacticalOperationState): {
  steps: ForecastStep[];
  threatMap: Record<string, TileThreatInfo>;
} {
  const steps: ForecastStep[] = [];
  const threatMap: Record<string, TileThreatInfo> = {};

  const recordThreat = (
    x: number,
    y: number,
    order: number,
    damage: number,
    anchorType: 'kaiju_linked' | 'tile_anchored',
    blocked: boolean,
    shielded: boolean,
    pushDir?: Direction,
    spreadsSwarm = false,
    hazardTag?: string
  ) => {
    const k = tileKey(x, y);
    const existing = threatMap[k];
    if (!existing) {
      threatMap[k] = {
        orders: [order],
        maxDamage: blocked || shielded ? 0 : damage,
        blocked,
        shielded,
        anchorTypes: [anchorType],
        pushDir,
        spreadsSwarm: !blocked && !shielded && spreadsSwarm,
        hazardTag,
      };
    } else {
      if (!existing.orders.includes(order)) existing.orders.push(order);
      if (!existing.anchorTypes.includes(anchorType)) existing.anchorTypes.push(anchorType);
      if (!blocked && !shielded) {
        existing.maxDamage = Math.max(existing.maxDamage, damage);
        if (spreadsSwarm) existing.spreadsSwarm = true;
      }
      if (blocked) existing.blocked = true;
      if (shielded) existing.shielded = true;
      if (pushDir && !existing.pushDir) existing.pushDir = pushDir;
      if (hazardTag && !existing.hazardTag) existing.hazardTag = hazardTag;
    }
  };

  const orderedIntents = [...op.intents].sort((a, b) => a.order - b.order);

  for (const intent of orderedIntents) {
    const affectedTiles: Array<{ x: number; y: number }> = [];
    const blockedByBarrierTiles: Array<{ x: number; y: number }> = [];
    const shieldedTiles: Array<{ x: number; y: number }> = [];
    const buildingHits: ForecastStep['buildingHits'] = [];
    const unitHits: ForecastStep['unitHits'] = [];
    const civilianHits: ForecastStep['civilianHits'] = [];
    const displacements: ForecastDisplacement[] = [];
    const spawnedSwarmTiles: Array<{ x: number; y: number }> = [];
    let cancelled = false;

    const hitUnitIds = new Set<string>();
    const hitCivIds = new Set<string>();

    if (intent.anchorType === 'kaiju_linked' && (intent.kind === 'shockwave' || intent.kind === 'wing_gust')) {
      const dir = op.kaiju.facing;
      const range = intent.range ?? 5;
      const origins = getKaijuFrontOrigins(op, dir, Boolean(intent.flanking));
      const seenCoords = new Set<string>();

      for (const origin of origins) {
        let blockedBehind = false;
        const unblockedRay: Array<{ tx: number; ty: number; tile: TacticalTile }> = [];

        for (let stepDist = 1; stepDist <= range; stepDist++) {
          const tx = origin.x + DIR_DELTAS[dir].dx * stepDist;
          const ty = origin.y + DIR_DELTAS[dir].dy * stepDist;
          const key = tileKey(tx, ty);
          if (seenCoords.has(key)) continue;
          const tile = getTacticalTile(op, tx, ty);
          if (!tile) break;
          seenCoords.add(key);

          if (blockedBehind) {
            blockedByBarrierTiles.push({ x: tx, y: ty });
            recordThreat(tx, ty, intent.order, intent.damage, intent.anchorType, true, false, dir, false);
            continue;
          }

          if (tile.barrierHp > 0) {
            tile.barrierHp = Math.max(0, tile.barrierHp - 1);
            blockedBehind = true;
            affectedTiles.push({ x: tx, y: ty });
            blockedByBarrierTiles.push({ x: tx, y: ty });
            recordThreat(tx, ty, intent.order, intent.damage, intent.anchorType, true, false, dir, false);
            continue;
          }

          affectedTiles.push({ x: tx, y: ty });
          unblockedRay.push({ tx, ty, tile });
        }

        for (let i = unblockedRay.length - 1; i >= 0; i--) {
          const { tx, ty, tile } = unblockedRay[i];
          const tileShielded = tile.shielded;
          if (tileShielded) {
            tile.shielded = false;
            shieldedTiles.push({ x: tx, y: ty });
          }
          recordThreat(tx, ty, intent.order, intent.damage, intent.anchorType, false, tileShielded, dir, false);

          if (!tileShielded) {
            applyTileDamage(
              op,
              tile,
              intent.damage,
              hitUnitIds,
              hitCivIds,
              buildingHits,
              unitHits,
              civilianHits,
              displacements,
              dir
            );
          } else if (tile.buildingHp && tile.buildingHp > 0) {
            buildingHits.push({
              x: tx,
              y: ty,
              label: tile.buildingLabel ?? 'Bangunan',
              damage: 0,
              blocked: true,
            });
          }
        }
      }
    } else if (intent.kind === 'pump_pulse') {
      // Heart Failure: alternating inward/outward displacement pulse
      const mode = intent.pulseMode ?? 'inward';
      const targets = intent.targetTiles ?? [];
      for (const pos of targets) {
        const tile = getTacticalTile(op, pos.x, pos.y);
        if (!tile) continue;
        const pDir = getPulseDir(op, pos.x, pos.y, mode);
        affectedTiles.push({ x: pos.x, y: pos.y });
        const tileShielded = tile.shielded || tile.barrierHp > 0;
        if (tile.shielded) {
          tile.shielded = false;
          shieldedTiles.push({ x: pos.x, y: pos.y });
        }
        recordThreat(
          pos.x,
          pos.y,
          intent.order,
          intent.damage,
          intent.anchorType,
          false,
          tileShielded,
          pDir,
          false,
          mode === 'inward' ? 'TARIK' : 'TOLAK'
        );
        if (!tileShielded) {
          applyTileDamage(
            op,
            tile,
            intent.damage,
            hitUnitIds,
            hitCivIds,
            buildingHits,
            unitHits,
            civilianHits,
            displacements,
            pDir
          );
        }
      }
    } else if (intent.kind === 'crystal_pull') {
      // Diabetes Mellitus: pull active crystal caches 1 tile toward kaiju
      const activeCaches = op.tiles.filter((t) => t.crystalCache);
      if (activeCaches.length === 0) {
        cancelled = true;
      } else {
        for (const cacheTile of activeCaches) {
          const dx = Math.sign(op.kaiju.x - cacheTile.x);
          const dy = Math.sign(op.kaiju.y + 1 - cacheTile.y);
          const nx = cacheTile.x + (Math.abs(op.kaiju.y + 1 - cacheTile.y) >= Math.abs(op.kaiju.x - cacheTile.x) ? 0 : dx);
          const ny = cacheTile.y + (Math.abs(op.kaiju.y + 1 - cacheTile.y) >= Math.abs(op.kaiju.x - cacheTile.x) ? dy : 0);
          const dest = getTacticalTile(op, nx, ny);
          affectedTiles.push({ x: cacheTile.x, y: cacheTile.y });
          if (dest) {
            affectedTiles.push({ x: dest.x, y: dest.y });
            const blocked = dest.shielded || dest.barrierHp > 0;
            if (dest.shielded) {
              dest.shielded = false;
              shieldedTiles.push({ x: dest.x, y: dest.y });
            }
            recordThreat(dest.x, dest.y, intent.order, intent.damage, intent.anchorType, blocked, blocked, undefined, false, 'KRISTAL');
            if (!blocked) {
              if (!isKaijuTile(op, dest.x, dest.y) && !dest.crystalCache) {
                cacheTile.crystalCache = false;
                dest.crystalCache = true;
              }
              applyTileDamage(op, dest, intent.damage, hitUnitIds, hitCivIds, buildingHits, unitHits, civilianHits, displacements);
            }
          }
        }
      }
    } else if (intent.kind === 'smog_sweep') {
      // Asthma: moving smog band; covered walkways shelter units/buildings!
      const targets = intent.targetTiles ?? [];
      let blockedWave = false;
      for (const pos of targets) {
        const tile = getTacticalTile(op, pos.x, pos.y);
        if (!tile) continue;
        if (blockedWave) {
          blockedByBarrierTiles.push({ x: pos.x, y: pos.y });
          recordThreat(pos.x, pos.y, intent.order, intent.damage, intent.anchorType, true, false, intent.dir, false, 'JEREBU');
          continue;
        }
        if (tile.barrierHp > 0) {
          tile.barrierHp = Math.max(0, tile.barrierHp - 1);
          blockedWave = true;
          blockedByBarrierTiles.push({ x: pos.x, y: pos.y });
          recordThreat(pos.x, pos.y, intent.order, intent.damage, intent.anchorType, true, false, intent.dir, false, 'JEREBU');
          continue;
        }
        affectedTiles.push({ x: pos.x, y: pos.y });
        const sheltered = tile.terrain === 'walkway' || tile.shielded;
        if (tile.shielded) {
          tile.shielded = false;
          shieldedTiles.push({ x: pos.x, y: pos.y });
        }
        recordThreat(pos.x, pos.y, intent.order, intent.damage, intent.anchorType, false, sheltered, intent.dir, false, 'JEREBU');
        if (!sheltered) {
          tile.smog = true;
          applyTileDamage(op, tile, intent.damage, hitUnitIds, hitCivIds, buildingHits, unitHits, civilianHits, displacements);
        }
      }
    } else if (intent.kind === 'tether_snap') {
      // CKD: snaps along active tether anchors
      const activeAnchors = op.tiles.filter((t) => t.tetherAnchor);
      if (activeAnchors.length === 0) {
        cancelled = true;
      } else {
        for (const anchor of activeAnchors) {
          for (const d of ['N', 'S', 'E', 'W'] as Direction[]) {
            const nx = anchor.x + DIR_DELTAS[d].dx;
            const ny = anchor.y + DIR_DELTAS[d].dy;
            const t = getTacticalTile(op, nx, ny);
            if (!t || isKaijuTile(op, nx, ny)) continue;
            affectedTiles.push({ x: nx, y: ny });
            const sh = t.shielded || t.barrierHp > 0;
            if (t.shielded) {
              t.shielded = false;
              shieldedTiles.push({ x: nx, y: ny });
            }
            recordThreat(nx, ny, intent.order, intent.damage, intent.anchorType, false, sh, undefined, false, 'TAMBAT');
            if (!sh) {
              applyTileDamage(op, t, intent.damage, hitUnitIds, hitCivIds, buildingHits, unitHits, civilianHits, displacements);
            }
          }
        }
      }
    } else if (intent.kind === 'serpent_slither') {
      // Hyperlipidaemia: advance multi-tile serpent along serpentPath
      const path = op.serpentPath ?? [];
      const len = op.serpentLength ?? 3;
      const targets = intent.targetTiles ?? [];
      if (path.length > 0 && targets.length > 0) {
        const stepsToAdvance = targets.length;
        for (const t of op.tiles) t.serpentSegment = false;
        const newHead = ((op.serpentHeadIndex ?? len - 1) + stepsToAdvance) % path.length;
        op.serpentHeadIndex = newHead;
        for (let i = 0; i < len; i++) {
          const idx = (newHead - i + path.length) % path.length;
          const seg = path[idx];
          const tile = getTacticalTile(op, seg.x, seg.y);
          if (tile) tile.serpentSegment = true;
        }
        for (const pos of targets) {
          const tile = getTacticalTile(op, pos.x, pos.y);
          if (!tile) continue;
          affectedTiles.push({ x: pos.x, y: pos.y });
          const sh = tile.shielded;
          if (tile.shielded) {
            tile.shielded = false;
            shieldedTiles.push({ x: pos.x, y: pos.y });
          }
          recordThreat(pos.x, pos.y, intent.order, intent.damage, intent.anchorType, false, sh, 'S', false, 'PLAK');
          if (!sh) {
            applyTileDamage(op, tile, intent.damage, hitUnitIds, hitCivIds, buildingHits, unitHits, civilianHits, displacements, 'S');
          }
        }
      }
    } else if (intent.kind === 'lung_flood') {
      // Pneumonia: floods marked low-ground tiles (raised walkways/bridges stay dry!)
      const targets = intent.targetTiles ?? [];
      for (const pos of targets) {
        const tile = getTacticalTile(op, pos.x, pos.y);
        if (!tile) continue;
        const dryRaised = tile.terrain === 'walkway' || tile.terrain === 'bridge';
        affectedTiles.push({ x: pos.x, y: pos.y });
        const sh = tile.shielded || dryRaised;
        if (tile.shielded) {
          tile.shielded = false;
          shieldedTiles.push({ x: pos.x, y: pos.y });
        }
        recordThreat(pos.x, pos.y, intent.order, intent.damage, intent.anchorType, dryRaised, sh, undefined, false, 'BANJIR');
        if (!sh) {
          tile.flooded = true;
          applyTileDamage(op, tile, intent.damage, hitUnitIds, hitCivIds, buildingHits, unitHits, civilianHits, displacements);
        }
      }
    } else if (intent.kind === 'gout_crystal') {
      // Gout: raises solid crystal walls at marked junctions
      const targets = intent.targetTiles ?? [];
      for (const pos of targets) {
        const tile = getTacticalTile(op, pos.x, pos.y);
        if (!tile) continue;
        affectedTiles.push({ x: pos.x, y: pos.y });
        const sh = tile.shielded || tile.barrierHp > 0;
        if (tile.shielded) {
          tile.shielded = false;
          shieldedTiles.push({ x: pos.x, y: pos.y });
        }
        recordThreat(pos.x, pos.y, intent.order, intent.damage, intent.anchorType, false, sh, undefined, false, 'KRISTAL');
        if (!sh) {
          const occupied =
            op.units.some((u) => u.hp > 0 && u.x === pos.x && u.y === pos.y) ||
            op.civilians.some((c) => !c.evacuated && c.hp > 0 && c.x === pos.x && c.y === pos.y);
          if (!occupied && tile.terrain !== 'stabiliser_pad') {
            tile.crystalWall = true;
          }
          applyTileDamage(op, tile, intent.damage, hitUnitIds, hitCivIds, buildingHits, unitHits, civilianHits, displacements);
        }
      }
    } else if (intent.kind === 'crack_step') {
      // Osteoarthritis: cracks intact road/bridge, breaks already-cracked tile!
      const targets = intent.targetTiles ?? [];
      for (const pos of targets) {
        const tile = getTacticalTile(op, pos.x, pos.y);
        if (!tile) continue;
        affectedTiles.push({ x: pos.x, y: pos.y });
        const sh = tile.shielded;
        if (tile.shielded) {
          tile.shielded = false;
          shieldedTiles.push({ x: pos.x, y: pos.y });
        }
        recordThreat(
          pos.x,
          pos.y,
          intent.order,
          intent.damage,
          intent.anchorType,
          false,
          sh,
          undefined,
          false,
          tile.cracked ? 'PECAH' : 'RETAK'
        );
        if (!sh) {
          if (tile.cracked) {
            tile.cracked = false;
            tile.broken = true;
          } else {
            tile.cracked = true;
          }
          applyTileDamage(op, tile, intent.damage, hitUnitIds, hitCivIds, buildingHits, unitHits, civilianHits, displacements);
        }
      }
    } else if (intent.kind === 'acid_arc') {
      // GERD: arcs splash leaving acid puddles (1 round base, 2 rounds escalated)
      const targets = intent.targetTiles ?? [];
      const dur = intent.acidDuration ?? 1;
      for (const pos of targets) {
        const tile = getTacticalTile(op, pos.x, pos.y);
        if (!tile) continue;
        affectedTiles.push({ x: pos.x, y: pos.y });
        const sh = tile.shielded;
        if (tile.shielded) {
          tile.shielded = false;
          shieldedTiles.push({ x: pos.x, y: pos.y });
        }
        recordThreat(pos.x, pos.y, intent.order, intent.damage, intent.anchorType, false, sh, undefined, false, 'ASID');
        if (!sh) {
          tile.acidTurns = Math.max(tile.acidTurns ?? 0, dur);
          applyTileDamage(op, tile, intent.damage, hitUnitIds, hitCivIds, buildingHits, unitHits, civilianHits, displacements);
        }
      }
    } else if (intent.kind === 'cavern_echo') {
      // Tuberculosis: fictional echo wave racing along covered corridor chain
      const targets = intent.targetTiles ?? [];
      let blockedEcho = false;
      for (const pos of targets) {
        const tile = getTacticalTile(op, pos.x, pos.y);
        if (!tile) continue;
        if (blockedEcho) {
          blockedByBarrierTiles.push({ x: pos.x, y: pos.y });
          recordThreat(pos.x, pos.y, intent.order, intent.damage, intent.anchorType, true, false, intent.dir, false, 'GEMA');
          continue;
        }
        if (tile.barrierHp > 0) {
          tile.barrierHp = Math.max(0, tile.barrierHp - 1);
          blockedEcho = true;
          blockedByBarrierTiles.push({ x: pos.x, y: pos.y });
          recordThreat(pos.x, pos.y, intent.order, intent.damage, intent.anchorType, true, false, intent.dir, false, 'GEMA');
          continue;
        }
        affectedTiles.push({ x: pos.x, y: pos.y });
        const sh = tile.shielded || tile.coordinated;
        if (tile.shielded) {
          tile.shielded = false;
          shieldedTiles.push({ x: pos.x, y: pos.y });
        }
        recordThreat(pos.x, pos.y, intent.order, intent.damage, intent.anchorType, false, sh, intent.dir, false, 'GEMA');
        if (!sh) {
          applyTileDamage(op, tile, intent.damage, hitUnitIds, hitCivIds, buildingHits, unitHits, civilianHits, displacements);
        }
      }
    } else if (intent.anchorType === 'tile_anchored') {
      // tile_tremor, swarm_strike, swarm_seed
      const targets = intent.targetTiles ?? [{ x: intent.originX, y: intent.originY }];
      let anyActiveTarget = false;

      for (const pos of targets) {
        const tile = getTacticalTile(op, pos.x, pos.y);
        if (!tile) continue;

        if (intent.kind === 'swarm_strike' && !tile.swarm) {
          recordThreat(pos.x, pos.y, intent.order, 0, intent.anchorType, true, false, undefined, false);
          continue;
        }
        anyActiveTarget = true;
        affectedTiles.push({ x: pos.x, y: pos.y });
        const tileShielded = tile.shielded || tile.barrierHp > 0;
        if (tile.shielded) {
          tile.shielded = false;
          shieldedTiles.push({ x: pos.x, y: pos.y });
        }
        recordThreat(
          pos.x,
          pos.y,
          intent.order,
          intent.damage,
          intent.anchorType,
          false,
          tileShielded,
          intent.pushDir,
          Boolean(intent.spreadsSwarm)
        );

        if (tileShielded) {
          if (tile.buildingHp && tile.buildingHp > 0) {
            buildingHits.push({
              x: pos.x,
              y: pos.y,
              label: tile.buildingLabel ?? 'Bangunan',
              damage: 0,
              blocked: true,
            });
          }
          continue;
        }

        if (intent.spreadsSwarm && !tile.swarm && !tile.coordinated) {
          tile.swarm = true;
          spawnedSwarmTiles.push({ x: pos.x, y: pos.y });
        }

        applyTileDamage(
          op,
          tile,
          intent.damage,
          hitUnitIds,
          hitCivIds,
          buildingHits,
          unitHits,
          civilianHits,
          displacements
        );
      }
      if (!anyActiveTarget) {
        cancelled = true;
      }
    }

    const totalRealHits =
      buildingHits.filter((b) => !b.blocked).length +
      unitHits.filter((u) => !u.blocked).length +
      civilianHits.filter((c) => !c.blocked).length;

    const summaryLine = cancelled
      ? `#${intent.order} ${intent.label}: Dibatalkan sebelum dilepaskan`
      : totalRealHits > 0
        ? `#${intent.order} ${intent.label}: ${totalRealHits} sasaran terjejas`
        : blockedByBarrierTiles.length > 0 || shieldedTiles.length > 0
          ? `#${intent.order} ${intent.label}: Ditahan perisai / penghalang`
          : spawnedSwarmTiles.length > 0
            ? `#${intent.order} ${intent.label}: +${spawnedSwarmTiles.length} penanda kawanan`
            : `#${intent.order} ${intent.label}: Tiada kerosakan`;

    steps.push({
      intentId: intent.id,
      order: intent.order,
      label: intent.label,
      anchorType: intent.anchorType,
      kind: intent.kind,
      affectedTiles,
      blockedByBarrierTiles,
      shieldedTiles,
      buildingHits,
      unitHits,
      civilianHits,
      displacements,
      spawnedSwarmTiles,
      cancelled,
      summaryLine,
    });
  }

  return { steps, threatMap };
}

export function computeTurnForecast(op: TacticalOperationState): TacticalForecast {
  const clone: TacticalOperationState = JSON.parse(JSON.stringify(op));

  // Match endTacticalRound's pre-intent hazard expiry so forecast agrees with committed resolution
  for (const t of clone.tiles) {
    if ((t.acidTurns ?? 0) > 0) {
      t.acidTurns = Math.max(0, (t.acidTurns ?? 0) - 1);
    }
    if (clone.kaiju.id === 'asthma') {
      t.smog = false;
    }
  }

  const { steps, threatMap } = resolveEnemyIntentsInPlace(clone);

  // Live current-board routes for visual preview & escort planning
  const civilianRoutes: Record<string, CivilianEvacuationPlan> = {};
  for (const civ of op.civilians) {
    if (!civ.evacuated && civ.hp > 0) {
      civilianRoutes[civ.id] = findCivilianEvacuationRoute(op, civ);
    }
  }

  // Simulate post-enemy-intent automatic civilian step identically to endTacticalRound
  const projectedCivilianMoves: ProjectedCivilianMove[] = [];
  const isTutorial = clone.operationId === 'op_tutorial_bius';
  const ncdMode = isNcdOperation(clone);
  if (!ncdMode || isTutorial) {
    for (const civ of clone.civilians) {
      if (civ.evacuated || civ.hp <= 0) continue;
      const from = { x: civ.x, y: civ.y };
      const moveRes = stepCivilianAlongEvacuationRoute(clone, civ, 1, false);
      projectedCivilianMoves.push({
        civilianId: civ.id,
        label: civ.label,
        from,
        to: { x: civ.x, y: civ.y },
        movedSteps: moveRes.movedSteps,
        evacuated: moveRes.evacuated,
        blockedReasonBm: moveRes.blockedReasonBm,
      });
    }
  }

  const buildingTiles = clone.tiles.filter((t) => t.buildingMaxHp && t.buildingMaxHp > 0);
  const projectedBuildingsIntact = buildingTiles.filter((t) => (t.buildingHp ?? 0) > 0).length;
  const projectedCiviliansSafe = clone.civilians.filter((c) => c.evacuated || c.hp > 0).length;
  const projectedEvacuatedCount = clone.evacuatedCount;
  const projectedSwarmCount = clone.tiles.filter((t) => t.swarm || t.flooded).length;
  const reopenedPathCount = clone.tiles.filter(
    (t) =>
      (t.terrain === 'bridge' || t.terrain === 'walkway') &&
      !t.debris &&
      !t.swarm &&
      !t.crystalWall &&
      !t.broken
  ).length;

  return {
    steps,
    threatMap,
    projectedBuildingsIntact,
    projectedTotalBuildings: buildingTiles.length,
    projectedCiviliansSafe,
    projectedEvacuatedCount,
    projectedSwarmCount,
    reopenedPathCount,
    civilianRoutes,
    projectedCivilianMoves,
  };
}

export function moveTacticalUnit(
  op: TacticalOperationState,
  unitId: string,
  x: number,
  y: number
): { ok: boolean; message: string } {
  if (op.status !== 'active') return { ok: false, message: 'Operasi telah tamat.' };
  const unit = op.units.find((u) => u.id === unitId);
  if (!unit || unit.hp <= 0) return { ok: false, message: 'Anggota skuad tidak tersedia.' };
  if (unit.movedThisRound) return { ok: false, message: `${unit.name} sudah bergerak pusingan ini.` };

  const reachable = getReachableMoveTiles(op, unitId);
  if (!reachable.some((p) => p.x === x && p.y === y)) {
    return { ok: false, message: 'Petak di luar jarak pergerakan atau terhalang.' };
  }

  unit.moveStartPos = { x: unit.x, y: unit.y };
  unit.x = x;
  unit.y = y;
  unit.movedThisRound = true;
  op.turnLog.push(`${unit.name} bergerak ke (${x}, ${y}).`);
  return { ok: true, message: `${unit.name} bergerak ke (${x}, ${y}).` };
}

export function undoTacticalUnitMove(
  op: TacticalOperationState,
  unitId: string
): { ok: boolean; message: string } {
  const unit = op.units.find((u) => u.id === unitId);
  if (!unit || !unit.movedThisRound || unit.actedThisRound || !unit.moveStartPos) {
    return { ok: false, message: 'Pergerakan tidak boleh dibatalkan.' };
  }
  unit.x = unit.moveStartPos.x;
  unit.y = unit.moveStartPos.y;
  unit.moveStartPos = null;
  unit.movedThisRound = false;
  return { ok: true, message: `Pergerakan ${unit.name} dibatalkan.` };
}

const EVAC_DIR_ORDER: readonly Direction[] = ['E', 'S', 'W', 'N'];

export function isSafePickupTile(
  op: TacticalOperationState,
  x: number,
  y: number,
  ignoreCivId?: string
): boolean {
  const tile = getTacticalTile(op, x, y);
  if (!tile || tile.terrain !== 'pickup_zone') return false;
  return isTilePassableForCivilian(op, x, y, ignoreCivId);
}

function isPermanentWallForCivilian(tile: TacticalTile): boolean {
  return (
    tile.terrain === 'longkang' ||
    tile.terrain === 'shophouse' ||
    tile.terrain === 'clinic_roof' ||
    tile.terrain === 'hall_roof' ||
    tile.terrain === 'market_roof' ||
    tile.terrain === 'residential'
  );
}

function describeCivilianTileBlockerBm(
  op: TacticalOperationState,
  x: number,
  y: number,
  ignoreCivId?: string
): string | null {
  const tile = getTacticalTile(op, x, y);
  if (!tile) return null;
  if (tile.debris) return 'runtuhan';
  if (tile.swarm) return 'kawanan nyamuk';
  if (tile.flooded) return 'air banjir';
  if ((tile.acidTurns ?? 0) > 0) return 'lopak asid';
  if (tile.crystalWall) return 'dinding kristal';
  if (tile.crystalCache) return 'himpunan kristal';
  if (tile.tetherAnchor) return 'tambatan toksin';
  if (tile.broken) return 'jalan retak';
  if (tile.barrierHp > 0) return 'penghalang sementara';
  if (tile.serpentSegment) return 'segmen ular plak';
  if (isKaijuTile(op, x, y)) return 'raksasa';
  const blockingUnit = op.units.find((u) => u.hp > 0 && u.x === x && u.y === y);
  if (blockingUnit) return blockingUnit.name;
  const blockingCiv = op.civilians.find(
    (c) => !c.evacuated && c.hp > 0 && c.id !== ignoreCivId && c.x === x && c.y === y
  );
  if (blockingCiv) return blockingCiv.label;
  return null;
}

function diagnoseCivilianRouteBlocker(
  op: TacticalOperationState,
  civ: TacticalCivilian
): { blockedAt: { x: number; y: number } | null; blockedReasonBm: string } {
  const pickups = op.tiles.filter((t) => t.terrain === 'pickup_zone');
  if (pickups.length === 0) {
    return { blockedAt: null, blockedReasonBm: 'Tiada Zon Selamat yang boleh dicapai.' };
  }

  // Dijkstra over non-permanent-wall tiles: passable costs 1, temporary obstacles cost 100.
  // This finds the most direct blocked route and pinpoints the exact first obstacle & coordinate.
  const startKey = tileKey(civ.x, civ.y);
  const costMap = new Map<string, number>([[startKey, 0]]);
  const parentMap = new Map<string, string>();
  const posMap = new Map<string, { x: number; y: number }>([[startKey, { x: civ.x, y: civ.y }]]);
  const open: Array<{ x: number; y: number; key: string; cost: number }> = [
    { x: civ.x, y: civ.y, key: startKey, cost: 0 },
  ];

  while (open.length > 0) {
    open.sort((a, b) => a.cost - b.cost || a.y - b.y || a.x - b.x);
    const cur = open.shift()!;
    if (cur.cost > (costMap.get(cur.key) ?? Infinity)) continue;

    for (const d of EVAC_DIR_ORDER) {
      const nx = cur.x + DIR_DELTAS[d].dx;
      const ny = cur.y + DIR_DELTAS[d].dy;
      const tile = getTacticalTile(op, nx, ny);
      if (!tile || isPermanentWallForCivilian(tile)) continue;
      const stepCost = isTilePassableForCivilian(op, nx, ny, civ.id) ? 1 : 100;
      const nextCost = cur.cost + stepCost;
      const nk = tileKey(nx, ny);
      if (nextCost < (costMap.get(nk) ?? Infinity)) {
        costMap.set(nk, nextCost);
        parentMap.set(nk, cur.key);
        posMap.set(nk, { x: nx, y: ny });
        open.push({ x: nx, y: ny, key: nk, cost: nextCost });
      }
    }
  }

  let bestGoalKey: string | null = null;
  let bestGoalCost = Infinity;
  let bestGoalY = Infinity;
  let bestGoalX = Infinity;
  for (const p of pickups) {
    const k = tileKey(p.x, p.y);
    const c = costMap.get(k);
    if (c === undefined) continue;
    if (
      c < bestGoalCost ||
      (c === bestGoalCost && (p.y < bestGoalY || (p.y === bestGoalY && p.x < bestGoalX)))
    ) {
      bestGoalCost = c;
      bestGoalKey = k;
      bestGoalY = p.y;
      bestGoalX = p.x;
    }
  }

  if (!bestGoalKey) {
    return { blockedAt: null, blockedReasonBm: 'Tiada Zon Selamat yang boleh dicapai.' };
  }

  const fullPath: Array<{ x: number; y: number }> = [];
  let cursor: string | undefined = bestGoalKey;
  while (cursor) {
    const pos = posMap.get(cursor);
    if (pos) fullPath.push(pos);
    if (cursor === startKey) break;
    cursor = parentMap.get(cursor);
  }
  fullPath.reverse();

  // Locate the first obstructed tile along the blocked route (skip start unless pickup itself is blocked)
  for (let i = 1; i < fullPath.length; i++) {
    const pt = fullPath[i];
    if (!isTilePassableForCivilian(op, pt.x, pt.y, civ.id)) {
      const reason = describeCivilianTileBlockerBm(op, pt.x, pt.y, civ.id) ?? 'halangan';
      return {
        blockedAt: pt,
        blockedReasonBm: `Laluan ke Zon Selamat tersekat oleh ${reason} di (${pt.x},${pt.y}).`,
      };
    }
  }

  return {
    blockedAt: { x: civ.x, y: civ.y },
    blockedReasonBm: `Laluan ke Zon Selamat tersekat di (${civ.x},${civ.y}).`,
  };
}

export function findCivilianEvacuationRoute(
  op: TacticalOperationState,
  civ: TacticalCivilian
): CivilianEvacuationPlan {
  if (civ.evacuated || civ.hp <= 0) {
    return {
      civilianId: civ.id,
      reachable: false,
      path: [],
      nextStep: null,
      blockedAt: null,
      blockedReasonBm: null,
    };
  }

  if (isSafePickupTile(op, civ.x, civ.y, civ.id)) {
    return {
      civilianId: civ.id,
      reachable: true,
      path: [{ x: civ.x, y: civ.y }],
      nextStep: null,
      blockedAt: null,
      blockedReasonBm: null,
    };
  }

  // Deterministic shortest-path BFS using exact civilian passability rules.
  // Allows detours that temporarily step farther from the exit to route around obstacles or units.
  const startKey = tileKey(civ.x, civ.y);
  const distMap = new Map<string, number>([[startKey, 0]]);
  const coordScoreMap = new Map<string, number>([[startKey, 0]]);
  const parentMap = new Map<string, string>();
  const posMap = new Map<string, { x: number; y: number }>([[startKey, { x: civ.x, y: civ.y }]]);
  const queue: Array<{ x: number; y: number; key: string; dist: number }> = [
    { x: civ.x, y: civ.y, key: startKey, dist: 0 },
  ];

  const reachableGoals: Array<{ x: number; y: number; key: string; dist: number; coordScore: number }> = [];
  let minGoalDist = Infinity;

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.dist > minGoalDist) break;
    const curCoordScore = coordScoreMap.get(cur.key) ?? 0;

    if (cur.dist > 0 && isSafePickupTile(op, cur.x, cur.y, civ.id)) {
      minGoalDist = cur.dist;
      reachableGoals.push({
        x: cur.x,
        y: cur.y,
        key: cur.key,
        dist: cur.dist,
        coordScore: curCoordScore,
      });
      continue;
    }

    for (const d of EVAC_DIR_ORDER) {
      const nx = cur.x + DIR_DELTAS[d].dx;
      const ny = cur.y + DIR_DELTAS[d].dy;
      if (!isTilePassableForCivilian(op, nx, ny, civ.id)) continue;
      const nk = tileKey(nx, ny);
      const nextDist = cur.dist + 1;
      const tile = getTacticalTile(op, nx, ny)!;
      const nextCoordScore = curCoordScore + (tile.coordinated ? 1 : 0);
      const prevDist = distMap.get(nk);

      if (prevDist === undefined) {
        distMap.set(nk, nextDist);
        coordScoreMap.set(nk, nextCoordScore);
        parentMap.set(nk, cur.key);
        posMap.set(nk, { x: nx, y: ny });
        queue.push({ x: nx, y: ny, key: nk, dist: nextDist });
      } else if (prevDist === nextDist && nextCoordScore > (coordScoreMap.get(nk) ?? -1)) {
        coordScoreMap.set(nk, nextCoordScore);
        parentMap.set(nk, cur.key);
      }
    }
  }

  if (reachableGoals.length === 0) {
    const diag = diagnoseCivilianRouteBlocker(op, civ);
    return {
      civilianId: civ.id,
      reachable: false,
      path: [{ x: civ.x, y: civ.y }],
      nextStep: null,
      blockedAt: diag.blockedAt,
      blockedReasonBm: diag.blockedReasonBm,
    };
  }

  // Deterministic tie-breaking among shortest safe pickups: highest coordinated score, then smallest y, then smallest x
  reachableGoals.sort(
    (a, b) => a.dist - b.dist || b.coordScore - a.coordScore || a.y - b.y || a.x - b.x
  );
  const chosenGoal = reachableGoals[0];
  const path: Array<{ x: number; y: number }> = [];
  let cursor: string | undefined = chosenGoal.key;
  while (cursor) {
    const pos = posMap.get(cursor);
    if (pos) path.push(pos);
    if (cursor === startKey) break;
    cursor = parentMap.get(cursor);
  }
  path.reverse();

  return {
    civilianId: civ.id,
    reachable: true,
    path,
    nextStep: path.length >= 2 ? path[1] : null,
    blockedAt: null,
    blockedReasonBm: null,
  };
}

function recordCivilianWalkEvent(
  op: TacticalOperationState,
  civ: TacticalCivilian,
  path: Array<{ x: number; y: number }>,
  evacuated: boolean
): void {
  if (path.length < 2 && !evacuated) return;
  op.civilianWalkSeq = (op.civilianWalkSeq ?? 0) + 1;
  if (!Array.isArray(op.recentCivilianWalks)) {
    op.recentCivilianWalks = [];
  }
  const ev: CivilianWalkEvent = {
    seq: op.civilianWalkSeq,
    civilianId: civ.id,
    label: civ.label,
    path: path.map((p) => ({ x: p.x, y: p.y })),
    evacuated,
  };
  op.recentCivilianWalks.push(ev);
  if (op.recentCivilianWalks.length > 10) {
    op.recentCivilianWalks = op.recentCivilianWalks.slice(-10);
  }
}

export interface CivilianEvacStepResult {
  movedSteps: number;
  path: Array<{ x: number; y: number }>;
  evacuated: boolean;
  blockedReasonBm: string | null;
}

export function stepCivilianAlongEvacuationRoute(
  op: TacticalOperationState,
  civ: TacticalCivilian,
  maxSteps: number,
  recordWalk = true
): CivilianEvacStepResult {
  if (civ.evacuated || civ.hp <= 0) {
    return { movedSteps: 0, path: [], evacuated: false, blockedReasonBm: null };
  }

  // Already standing on a safe pickup zone -> evacuate strictly once
  if (isSafePickupTile(op, civ.x, civ.y, civ.id)) {
    const pos = { x: civ.x, y: civ.y };
    if (!civ.evacuated) {
      civ.evacuated = true;
      op.evacuatedCount++;
    }
    if (recordWalk) recordCivilianWalkEvent(op, civ, [pos], true);
    return { movedSteps: 0, path: [pos], evacuated: true, blockedReasonBm: null };
  }

  const plan = findCivilianEvacuationRoute(op, civ);
  if (!plan.reachable || plan.path.length < 2) {
    return {
      movedSteps: 0,
      path: [{ x: civ.x, y: civ.y }],
      evacuated: false,
      blockedReasonBm: plan.blockedReasonBm,
    };
  }

  const stepsToMove = Math.min(maxSteps, plan.path.length - 1);
  const walkPath = plan.path.slice(0, stepsToMove + 1);
  const dest = walkPath[walkPath.length - 1];
  civ.x = dest.x;
  civ.y = dest.y;

  let evacuated = false;
  if (isSafePickupTile(op, civ.x, civ.y, civ.id) && !civ.evacuated) {
    civ.evacuated = true;
    op.evacuatedCount++;
    evacuated = true;
  }

  if (recordWalk) {
    recordCivilianWalkEvent(op, civ, walkPath, evacuated);
  }

  return {
    movedSteps: stepsToMove,
    path: walkPath,
    evacuated,
    blockedReasonBm: null,
  };
}

export function performTacticalAction(
  op: TacticalOperationState,
  unitId: string,
  targetX: number,
  targetY: number
): { ok: boolean; message: string } {
  if (op.status !== 'active') return { ok: false, message: 'Operasi telah tamat.' };
  const unit = op.units.find((u) => u.id === unitId);
  if (!unit || unit.hp <= 0) return { ok: false, message: 'Anggota skuad tidak tersedia.' };
  if (unit.actedThisRound) return { ok: false, message: `${unit.name} telah mengambil tindakan pusingan ini.` };

  const valid = getValidActionTargets(op, unitId);
  if (!valid.some((p) => p.x === targetX && p.y === targetY)) {
    return { ok: false, message: 'Sasaran tindakan tidak sah.' };
  }

  const targetTile = getTacticalTile(op, targetX, targetY)!;
  const ncdMode = isNcdOperation(op);
  let message = '';

  if (unit.role === 'mo') {
    if (isKaijuTile(op, targetX, targetY)) {
      op.kaiju.stabilisedHits++;
      op.kaiju.pressureGauge = Math.max(10, op.kaiju.pressureGauge - 18);
      const oldDir = op.kaiju.facing;
      op.kaiju.facing = CLOCKWISE_DIR[oldDir];
      if (ncdMode) {
        op.stabilisationProgress = Math.min(op.stabilisationTarget, op.stabilisationProgress + 1);
      }
      for (const intent of op.intents) {
        if (intent.anchorType === 'kaiju_linked' && intent.dir) {
          intent.dir = op.kaiju.facing;
          intent.pushDir = op.kaiju.facing;
        }
      }
      emitAnimEvent(op, 'monster_hit');
      message = `${unit.name} mengaktifkan Perisai BIUS pada kaiju: menstabilkan tekanan & memesong arah serangan (${oldDir} → ${op.kaiju.facing})!`;
    } else if (
      targetTile.crystalCache ||
      targetTile.tetherAnchor ||
      targetTile.crystalWall ||
      targetTile.serpentSegment
    ) {
      const label = targetTile.crystalCache
        ? 'himpunan kristal glukosa'
        : targetTile.tetherAnchor
          ? 'tambatan toksin'
          : targetTile.crystalWall
            ? 'dinding kristal gout'
            : 'segmen ular plak';
      targetTile.crystalCache = false;
      targetTile.tetherAnchor = false;
      targetTile.crystalWall = false;
      targetTile.serpentSegment = false;
      if (ncdMode) {
        op.stabilisationProgress = Math.min(op.stabilisationTarget, op.stabilisationProgress + 1);
      }
      emitAnimEvent(op, 'monster_hit');
      message = `${unit.name} meleraikan ${label} di (${targetX}, ${targetY}) (+1 penstabilan)!`;
    } else {
      targetTile.shielded = true;
      message = `${unit.name} memasang Perisai BIUS pada petak (${targetX}, ${targetY}).`;
    }
  } else if (unit.role === 'nurse') {
    const civ = op.civilians.find((c) => !c.evacuated && c.hp > 0 && c.x === targetX && c.y === targetY);
    const ally = op.units.find((u) => u.hp > 0 && u.id !== unit.id && u.x === targetX && u.y === targetY);

    if (civ) {
      // Check route BEFORE consuming Aina's action so a blocked escort leaves her able to act!
      const plan = findCivilianEvacuationRoute(op, civ);
      if (!plan.reachable) {
        return {
          ok: false,
          message:
            plan.blockedReasonBm ??
            `Laluan pemindahan ${civ.label} ke Zon Selamat tersekat.`,
        };
      }
      civ.hp = Math.min(civ.maxHp, civ.hp + 1);
      const stepRes = stepCivilianAlongEvacuationRoute(op, civ, 2, true);
      const routeArrow = stepRes.path.map((p) => `(${p.x},${p.y})`).join(' → ');
      message = stepRes.evacuated
        ? `${unit.name} mengiringi ${civ.label} ${stepRes.movedSteps} langkah (${routeArrow}) hingga selamat di Zon Selamat!`
        : `${unit.name} mengiringi ${civ.label} ${stepRes.movedSteps} langkah (${routeArrow}) ke (${civ.x},${civ.y}).`;
    } else if (ally) {
      const forecast = computeTurnForecast(op);
      let bestSpot: { x: number; y: number } | null = null;
      for (const d of ['W', 'E', 'S', 'N'] as Direction[]) {
        const nx = ally.x + DIR_DELTAS[d].dx;
        const ny = ally.y + DIR_DELTAS[d].dy;
        if (!isTileWalkableForUnit(op, nx, ny, ally.id)) continue;
        const tInfo = forecast.threatMap[tileKey(nx, ny)];
        if (!tInfo || tInfo.maxDamage === 0) {
          bestSpot = { x: nx, y: ny };
          break;
        }
        if (!bestSpot) bestSpot = { x: nx, y: ny };
      }
      ally.hp = Math.min(ally.maxHp, ally.hp + 1);
      if (bestSpot) {
        ally.x = bestSpot.x;
        ally.y = bestSpot.y;
        const landedTile = getTacticalTile(op, bestSpot.x, bestSpot.y);
        if (landedTile) landedTile.shielded = true;
        message = `${unit.name} mengalihkan ${ally.name} ke petak selamat (${bestSpot.x}, ${bestSpot.y}) dengan lindungan.`;
      } else {
        targetTile.shielded = true;
        message = `${unit.name} melindungi ${ally.name} di petak (${ally.x}, ${ally.y}).`;
      }
    } else if (targetTile.terrain === 'stabiliser_pad') {
      targetTile.shielded = true;
      targetTile.stabilised = true;
      if (ncdMode) {
        op.stabilisationProgress = Math.min(op.stabilisationTarget, op.stabilisationProgress + 1);
      }
      message = `${unit.name} mengaktifkan pad penstabilan di (${targetX}, ${targetY}) (+1 penstabilan).`;
    }
  } else if (unit.role === 'pharmacist') {
    const ally = op.units.find((u) => u.hp > 0 && u.x === targetX && u.y === targetY);
    if (ally) {
      ally.defensiveCharge = true;
      ally.hp = Math.min(ally.maxHp, ally.hp + 1);
      targetTile.shielded = true;
      let refreshedText = '';
      if (ally.id !== unit.id && ally.actedThisRound) {
        ally.actedThisRound = false;
        refreshedText = ' & tindakan disegarkan semula';
      }
      message = `${unit.name} menyalurkan Bekalan Sokongan kepada ${ally.name} (Caj Pertahanan aktif${refreshedText}).`;
    }
  } else if (unit.role === 'general') {
    if (hasClearableHazard(targetTile) || targetTile.broken) {
      const wasKaijuLinkedHazard = Boolean(
        targetTile.crystalCache || targetTile.tetherAnchor || targetTile.crystalWall
      );
      const what = targetTile.crystalCache
        ? 'himpunan kristal glukosa'
        : targetTile.tetherAnchor
          ? 'tambatan toksin'
          : targetTile.crystalWall
            ? 'dinding kristal gout'
            : targetTile.flooded
              ? 'air banjir'
              : targetTile.broken || targetTile.cracked
                ? 'retakan jalan'
                : (targetTile.acidTurns ?? 0) > 0
                  ? 'lopak asid'
                  : targetTile.smog
                    ? 'jerebu'
                    : targetTile.swarm
                      ? 'penanda kawanan nyamuk'
                      : 'runtuhan laluan';
      targetTile.debris = false;
      targetTile.swarm = false;
      targetTile.flooded = false;
      targetTile.cracked = false;
      targetTile.broken = false;
      targetTile.crystalWall = false;
      targetTile.crystalCache = false;
      targetTile.tetherAnchor = false;
      targetTile.smog = false;
      targetTile.acidTurns = 0;
      if (wasKaijuLinkedHazard && ncdMode) {
        op.stabilisationProgress = Math.min(op.stabilisationTarget, op.stabilisationProgress + 1);
        emitAnimEvent(op, 'monster_hit');
      }
      message = `${unit.name} membersihkan ${what} di (${targetX}, ${targetY}) dan membuka semula laluan.`;
    } else {
      targetTile.barrierHp = 2;
      message = `${unit.name} memasang Penghalang sementara di (${targetX}, ${targetY}) untuk menyekat gelombang.`;
    }
  } else if (unit.role === 'clerk') {
    targetTile.coordinated = true;
    targetTile.shielded = true;
    if (targetTile.terrain === 'pickup_zone') {
      targetTile.swarm = false;
      targetTile.flooded = false;
      const adjCiv = op.civilians.find(
        (c) => !c.evacuated && c.hp > 0 && Math.abs(c.x - targetX) + Math.abs(c.y - targetY) <= 1
      );
      if (adjCiv) {
        const stepRes = stepCivilianAlongEvacuationRoute(op, adjCiv, 1, true);
        if (stepRes.evacuated) {
          message = `${unit.name} melindungi Zon Selamat (${targetX},${targetY}) dan memindahkan ${adjCiv.label} (${stepRes.movedSteps} langkah)!`;
        } else if (stepRes.movedSteps > 0) {
          message = `${unit.name} melindungi Zon Selamat (${targetX},${targetY}) dan menggerakkan ${adjCiv.label} ${stepRes.movedSteps} langkah ke (${adjCiv.x},${adjCiv.y}).`;
        } else {
          message = `${unit.name} menempah & melindungi Zon Selamat di (${targetX},${targetY}).`;
        }
      } else {
        message = `${unit.name} menempah & melindungi Titik Pengambilan di (${targetX}, ${targetY}).`;
      }
    } else if (targetTile.terrain === 'stabiliser_pad') {
      targetTile.stabilised = true;
      if (ncdMode) {
        op.stabilisationProgress = Math.min(op.stabilisationTarget, op.stabilisationProgress + 1);
      }
      message = `${unit.name} menyelaraskan Pad Penstabilan di (${targetX}, ${targetY}) (+1 penstabilan).`;
    } else {
      const nearbyCiv = op.civilians.find(
        (c) => !c.evacuated && c.hp > 0 && Math.abs(c.x - targetX) + Math.abs(c.y - targetY) <= 1
      );
      if (nearbyCiv) {
        const stepRes = stepCivilianAlongEvacuationRoute(op, nearbyCiv, 1, true);
        if (stepRes.evacuated) {
          message = `${unit.name} menandakan laluan pemindahan — ${nearbyCiv.label} bergerak ${stepRes.movedSteps} langkah dan selamat dipindahkan!`;
        } else if (stepRes.movedSteps > 0) {
          message = `${unit.name} menandakan laluan selamat (${targetX},${targetY}) dan menggerakkan ${nearbyCiv.label} ${stepRes.movedSteps} langkah ke (${nearbyCiv.x},${nearbyCiv.y}).`;
        } else {
          message = `${unit.name} menandakan koridor terlindung di (${targetX},${targetY}). ${stepRes.blockedReasonBm ?? ''}`.trim();
        }
      } else {
        message = `${unit.name} menandakan koridor pemindahan terlindung di (${targetX}, ${targetY}).`;
      }
    }
  }

  unit.actedThisRound = true;
  unit.moveStartPos = null;
  op.turnLog.push(message);

  checkImmediateVictory(op);

  return { ok: true, message };
}

function finalizeOperationOutcome(
  op: TacticalOperationState,
  outcome: 'victory' | 'partial' | 'defeat'
): void {
  const isTutorial = op.operationId === 'op_tutorial_bius';
  const ncdMode = isNcdOperation(op);
  const buildingTiles = op.tiles.filter((t) => t.buildingMaxHp && t.buildingMaxHp > 0);
  const intactBuildings = buildingTiles.filter((t) => (t.buildingHp ?? 0) > 0).length;
  const damagedBuildings = buildingTiles.length - intactBuildings;
  const activeHazards = op.tiles.filter((t) => t.swarm || t.flooded).length;
  const downedUnits = op.units.filter((u) => u.hp <= 0).length;

  // Monster is ONLY defeated when NCD stabilisation collapses/subdues it cleanly on victory.
  // In tutorial, play defeat frames 7-8 when the player reached stabilisation target on victory.
  const kaijuDefeated = isTutorial
    ? outcome === 'victory' && op.stabilisationProgress >= op.stabilisationTarget
    : outcome === 'victory' && ncdMode;
  op.kaijuDefeated = kaijuDefeated;
  if (kaijuDefeated) {
    emitAnimEvent(op, 'monster_defeated');
  } else if (outcome === 'victory') {
    emitAnimEvent(op, 'mission_contained');
  }

  if (isTutorial) {
    const clinicProtected = intactBuildings >= 2;
    const civilianSafe = op.evacuatedCount >= op.evacuationTarget;
    const stabilised = op.stabilisationProgress >= op.stabilisationTarget;
    op.status = outcome;
    op.resultSummary = {
      outcome,
      headline:
        outcome === 'victory'
          ? 'Tutorial BIUS! Berjaya Diselesaikan'
          : 'Tutorial BIUS! Belum Lengkap — Cuba Semula',
      detail:
        outcome === 'victory'
          ? kaijuDefeated
            ? 'Klinik Kesihatan Bandar Kangar berjaya dilindungi, penduduk selamat dipindahkan, dan Hipertensi berjaya distabilkan!'
            : 'Klinik Kesihatan Bandar Kangar kekal dilindungi dan Pak Cik Hamid selamat tiba di zon pemindahan. Anda kini bersedia untuk Kempen Survive The Week!'
          : 'Pastikan Klinik Kesihatan Bandar Kangar kekal utuh dan Pak Cik Hamid dipindahkan ke Zon Selamat sebelum tamat Pusingan 3.',
      pkdPayoutRm: 0,
      reimbursementRm: 0,
      repairExpenseRm: 0,
      netBiusRm: 0,
      fatigueAddedPerStaff: 0,
      objectivesSummary: [
        {
          label: 'Klinik Kesihatan Bandar Kangar Dilindungi',
          met: clinicProtected,
          detail: `${intactBuildings}/${buildingTiles.length} bahagian utuh`,
        },
        {
          label: 'Penduduk Selamat ke Zon Pemindahan',
          met: civilianSafe,
          detail: `${op.evacuatedCount}/${op.evacuationTarget} selamat`,
        },
        {
          label: 'Penstabilan Hipertensi (Bonus Taktikal)',
          met: stabilised,
          detail: `${op.stabilisationProgress}/${op.stabilisationTarget} mata`,
        },
      ],
      districtBenefitId: null,
      districtBenefitLabel: null,
      kaijuDefeated,
      earlyDeployment: true,
    };
    return;
  }

  let pkdPayoutRm = 0;
  let reimbursementRm = 0;
  let repairExpenseRm = 0;
  let headline = '';
  let detail = '';
  let districtBenefitId: 'tekanan_kangar' | 'bebas_denggi' | null = null;
  let districtBenefitLabel: string | null = null;

  if (outcome === 'victory') {
    pkdPayoutRm = op.escalated ? 640 : 720;
    reimbursementRm = 230;
    repairExpenseRm = damagedBuildings * 60 + downedUnits * 40;
    districtBenefitId = ncdMode ? 'tekanan_kangar' : 'bebas_denggi';
    districtBenefitLabel = ncdMode
      ? 'Program Kawalan Tekanan Bandar Kangar'
      : 'Zon Bebas Denggi Bandar Kangar';
    headline = ncdMode
      ? `Operasi Berjaya: ${op.kaiju.name} Distabilkan`
      : `Operasi Berjaya: Pemindahan & Kawalan ${op.title} Selesai`;
    detail = ncdMode
      ? `Skuad BIUS mencapai ${op.stabilisationProgress}/${op.stabilisationTarget} penstabilan sambil melindungi ${intactBuildings}/${buildingTiles.length} bahagian bangunan utama.`
      : `Skuad BIUS memindahkan ${op.evacuatedCount}/${op.civilians.length} penduduk dan mengawal bahaya daerah (${activeHazards} berbaki) dengan pemindahan terkawal.`;
  } else if (outcome === 'partial') {
    pkdPayoutRm = 420;
    reimbursementRm = 130;
    repairExpenseRm = Math.min(260, 80 + damagedBuildings * 60 + downedUnits * 40);
    headline = 'Kejayaan Separa: Ancaman Terkawal Sebahagian';
    detail = 'Sebahagian objektif dicapai. Dana tindak balas separa dan bayaran balik bekalan PKD diluluskan.';
  } else {
    pkdPayoutRm = 0;
    reimbursementRm = 180;
    repairExpenseRm = Math.min(320, 140 + damagedBuildings * 45);
    headline = 'Operasi Sukar: Skuad Berundur ke Klinik';
    detail =
      'Objektif utama terlepas, namun kos pembaikan dihadkan dan bantuan bekalan kecemasan PKD memastikan klinik terus beroperasi.';
  }

  const objectivesSummary: TacticalOperationResult['objectivesSummary'] = ncdMode
    ? [
        {
          label: 'Penstabilan Ancaman NCD',
          met: op.stabilisationProgress >= op.stabilisationTarget,
          detail: `${op.stabilisationProgress}/${op.stabilisationTarget} mata`,
        },
        {
          label: 'Klinik & Dewan Komuniti Selamat',
          met: intactBuildings >= 3,
          detail: `${intactBuildings}/${buildingTiles.length} bahagian utuh`,
        },
      ]
    : [
        {
          label: 'Pemindahan Penduduk Bandar Kangar',
          met: op.evacuatedCount >= op.evacuationTarget,
          detail: `${op.evacuatedCount}/${op.civilians.length} dipindahkan (sasaran ${op.evacuationTarget})`,
        },
        {
          label: 'Kawalan Bahaya Daerah (CD)',
          met: activeHazards <= op.swarmTargetMax,
          detail: `${activeHazards} petak aktif (had <= ${op.swarmTargetMax})`,
        },
      ];

  const fatigueAddedPerStaff = outcome === 'victory' ? 18 : outcome === 'partial' ? 22 : 26;

  op.status = outcome;
  op.resultSummary = {
    outcome,
    headline,
    detail,
    pkdPayoutRm,
    reimbursementRm,
    repairExpenseRm,
    netBiusRm: pkdPayoutRm + reimbursementRm - repairExpenseRm,
    fatigueAddedPerStaff,
    objectivesSummary,
    districtBenefitId,
    districtBenefitLabel,
    kaijuDefeated,
    earlyDeployment: !op.escalated,
  };
}

function checkImmediateVictory(op: TacticalOperationState): boolean {
  if (op.status !== 'active') return false;
  const buildingTiles = op.tiles.filter((t) => t.buildingMaxHp && t.buildingMaxHp > 0);
  const intactBuildings = buildingTiles.filter((t) => (t.buildingHp ?? 0) > 0).length;

  if (op.operationId === 'op_tutorial_bius') {
    // Immediate victory in tutorial if clinic is protected, civilian reached safety, AND kaiju stabilised!
    if (
      intactBuildings >= 2 &&
      op.evacuatedCount >= op.evacuationTarget &&
      op.stabilisationProgress >= op.stabilisationTarget
    ) {
      finalizeOperationOutcome(op, 'victory');
      return true;
    }
    return false;
  }

  const ncdMode = isNcdOperation(op);

  if (ncdMode) {
    if (op.stabilisationProgress >= op.stabilisationTarget && intactBuildings >= 3) {
      finalizeOperationOutcome(op, 'victory');
      return true;
    }
  } else {
    const activeHazards = op.tiles.filter((t) => t.swarm || t.flooded).length;
    if (op.evacuatedCount >= op.evacuationTarget && activeHazards <= op.swarmTargetMax) {
      finalizeOperationOutcome(op, 'victory');
      return true;
    }
  }
  return false;
}

export function endTacticalRound(op: TacticalOperationState): {
  ok: boolean;
  steps: ForecastStep[];
  message: string;
} {
  if (op.status !== 'active') {
    return { ok: false, steps: [], message: 'Operasi telah tamat.' };
  }

  // Decrement existing GERD acid puddles & clear transient smog before new intents
  for (const t of op.tiles) {
    if ((t.acidTurns ?? 0) > 0) {
      t.acidTurns = Math.max(0, (t.acidTurns ?? 0) - 1);
    }
    if (op.kaiju.id === 'asthma') {
      t.smog = false;
    }
  }

  // 1. Resolve declared enemy intents in exact displayed order
  const { steps } = resolveEnemyIntentsInPlace(op);
  for (const st of steps) {
    op.turnLog.push(st.summaryLine);
  }

  // Emit attack_release ONLY if at least one non-cancelled intent actually released!
  const releasedStep = steps.find((st) => !st.cancelled);
  if (releasedStep) {
    emitAnimEvent(op, 'attack_release', releasedStep.intentId);
  }

  const isTutorial = op.operationId === 'op_tutorial_bius';
  const ncdMode = isNcdOperation(op);

  // 2. Squad holding Stabiliser Pads (NCD / Tutorial) & civilians on Pickup / Coordinated tiles (CD / Tutorial)
  if (ncdMode) {
    for (const u of op.units) {
      if (u.hp <= 0) continue;
      const t = getTacticalTile(op, u.x, u.y);
      if (t && t.terrain === 'stabiliser_pad') {
        t.stabilised = true;
        op.stabilisationProgress = Math.min(op.stabilisationTarget, op.stabilisationProgress + 1);
        op.turnLog.push(
          `${u.name} mengukuhkan Pad Penstabilan (${op.stabilisationProgress}/${op.stabilisationTarget}).`
        );
      }
    }
  }
  if (!ncdMode || isTutorial) {
    for (const civ of op.civilians) {
      if (civ.evacuated || civ.hp <= 0) continue;
      const stepRes = stepCivilianAlongEvacuationRoute(op, civ, 1, true);
      if (stepRes.evacuated) {
        op.turnLog.push(
          stepRes.movedSteps > 0
            ? `${civ.label} bergerak ${stepRes.movedSteps} langkah ke (${civ.x},${civ.y}) dan selamat dipindahkan!`
            : `${civ.label} selamat dipindahkan dari Zon Selamat!`
        );
      } else if (stepRes.movedSteps > 0) {
        op.turnLog.push(
          `${civ.label} mara ${stepRes.movedSteps} langkah menuju Zon Selamat ke (${civ.x},${civ.y}).`
        );
      }
    }
  }

  // 3. Check immediate victory or defeat
  if (checkImmediateVictory(op)) {
    return { ok: true, steps, message: op.resultSummary!.headline };
  }

  const buildingTiles = op.tiles.filter((t) => t.buildingMaxHp && t.buildingMaxHp > 0);
  const intactBuildings = buildingTiles.filter((t) => (t.buildingHp ?? 0) > 0).length;
  const activeUnits = op.units.filter((u) => u.hp > 0).length;
  const anyCivilianLost = isTutorial && op.civilians.some((c) => !c.evacuated && c.hp <= 0);

  if (activeUnits === 0 || (ncdMode && intactBuildings === 0) || anyCivilianLost) {
    finalizeOperationOutcome(op, 'defeat');
    return { ok: true, steps, message: op.resultSummary!.headline };
  }

  // 4. End of final round evaluation
  if (op.round >= op.maxRounds) {
    if (isTutorial) {
      if (intactBuildings >= 2 && op.evacuatedCount >= op.evacuationTarget) {
        finalizeOperationOutcome(op, 'victory');
      } else {
        finalizeOperationOutcome(op, 'defeat');
      }
    } else if (ncdMode) {
      if (op.stabilisationProgress >= op.stabilisationTarget - 1 && intactBuildings >= 3) {
        finalizeOperationOutcome(op, 'victory');
      } else if (op.stabilisationProgress >= 2 || intactBuildings >= 2) {
        finalizeOperationOutcome(op, 'partial');
      } else {
        finalizeOperationOutcome(op, 'defeat');
      }
    } else {
      const activeHazards = op.tiles.filter((t) => t.swarm || t.flooded).length;
      if (op.evacuatedCount >= op.evacuationTarget && activeHazards <= op.swarmTargetMax) {
        finalizeOperationOutcome(op, 'victory');
      } else if (op.evacuatedCount >= 2 || activeHazards <= 3) {
        finalizeOperationOutcome(op, 'partial');
      } else {
        finalizeOperationOutcome(op, 'defeat');
      }
    }
    return { ok: true, steps, message: op.resultSummary!.headline };
  }

  // 5. Advance to next round
  op.round++;
  op.kaiju.pressureGauge = Math.min(100, op.kaiju.pressureGauge + 12);
  if (op.kaiju.id === 'heart_failure') {
    op.pumpPhase = op.pumpPhase === 'inward' ? 'outward' : 'inward';
  }
  if (op.round % 2 === 0) {
    op.kaiju.facing = 'S';
  }
  for (const u of op.units) {
    u.movedThisRound = false;
    u.actedThisRound = false;
    u.moveStartPos = null;
  }
  op.intents = generateIntentsForRound(op);
  op.turnLog.push(`Pusingan ${op.round}/${op.maxRounds}: Niat serangan baharu dikesan.`);
  return { ok: true, steps, message: `Pusingan ${op.round} bermula.` };
}
