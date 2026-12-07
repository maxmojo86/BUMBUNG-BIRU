import { Direction, StaffMember, StaffRole } from '../sim/types';
import {
  BiusOperationId,
  CoverageGapPreview,
  ForecastDisplacement,
  ForecastStep,
  KaijuIntent,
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
    shortDescBm: 'Pasang perisai pada petak terancam ATAU stabilkan & pesong arah kaiju (jarak 2).',
    range: 2,
  },
  nurse: {
    role: 'nurse',
    nameBm: 'Laluan Selamat',
    shortDescBm: 'Iringi penduduk ke zon selamat ATAU alihkan rakan keluar dari ancaman (jarak 2).',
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
    shortDescBm: 'Bersihkan runtuhan / penanda nyamuk ATAU pasang Penghalang penyekat gelombang (jarak 2).',
    range: 2,
  },
  clerk: {
    role: 'clerk',
    nameBm: 'Koordinasi',
    shortDescBm: 'Tandakan laluan pemindahan, lindungi titik pengambilan, atau selaras pad penstabilan (jarak 3).',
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

export function isTileWalkableForUnit(op: TacticalOperationState, x: number, y: number, ignoreUnitId?: string): boolean {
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
  if (t.debris || t.barrierHp > 0) return false;
  if (isKaijuTile(op, x, y)) return false;
  if (op.units.some((u) => u.hp > 0 && u.id !== ignoreUnitId && u.x === x && u.y === y)) return false;
  if (op.civilians.some((c) => !c.evacuated && c.hp > 0 && c.x === x && c.y === y)) return false;
  return true;
}

export function isTilePassableForCivilian(op: TacticalOperationState, x: number, y: number, ignoreCivId?: string): boolean {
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
  if (t.debris || t.barrierHp > 0 || t.swarm) return false;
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
      // Moving through a coordinated tile costs 1 but allows bonus range; swarm tiles cost +1
      const stepCost = nextTile.swarm ? 2 : 1;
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
        // Shield any non-longkang tile OR stabilise kaiju footprint tile
        if (isKaijuTile(op, x, y) || tile.terrain !== 'longkang') {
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
        if (tile.debris || tile.swarm) {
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
          if (!isKaijuTile(op, x, y)) {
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

export function generateIntentsForRound(op: TacticalOperationState): KaijuIntent[] {
  const r = op.round;
  if (op.operationId === 'op_tekanan_kangar') {
    // Hypertension: The Pressure Brute
    // #1 Kaiju-linked directional shockwave along its facing direction (blocked by barriers, redirected if MO stabilises!)
    // #2 Tile-anchored pipe tremor hitting declared tiles near Klinik or Dewan Komuniti
    // #3 Kaiju-linked pressure vent pushing adjacent tiles outward
    const tremorTargets: Array<{ x: number; y: number }> =
      r % 2 === 1
        ? [
            { x: 1, y: 6 }, // Klinik Kesihatan Bandar Kangar (west wing)
            { x: 6, y: 6 }, // Dewan Komuniti (west wing)
          ]
        : [
            { x: 2, y: 6 }, // Klinik Kesihatan Bandar Kangar (east wing)
            { x: 7, y: 6 }, // Dewan Komuniti (east wing)
          ];

    return [
      {
        id: `int_r${r}_1`,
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

  // Dengue Fever: The Mosquito King (op_bayang_nyamuk)
  // #1 Kaiju-linked Wing Gust sweeping along facing direction (displaces units/civilians)
  // #2 Tile-anchored Swarm Strike on currently active swarm markers & adjacent pickup danger
  // #3 Tile-anchored Swarm Seed planting a new swarm marker on an evacuation route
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
    .slice(0, 3)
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
    // Fictional Bandar Kangar civic quarter near Klinik Kesihatan Bandar Kangar & Dewan Komuniti
    // Shophouse flanks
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
    // Longkang konkrit across y = 4 with bridges at x = 2, 4, 6
    for (let x = 0; x < width; x++) {
      if (x === 2 || x === 4 || x === 6) {
        setTile(tiles, width, x, 4, { terrain: 'bridge' });
      } else {
        setTile(tiles, width, x, 4, { terrain: 'longkang' });
      }
    }
    // Covered walkway (Kaki Lima Berbumbung) along y = 5
    for (let x = 1; x <= 7; x++) {
      setTile(tiles, width, x, 5, { terrain: 'walkway' });
    }
    // Debris on central bridge (4,4) so General worker can clear it immediately or place barriers
    setTile(tiles, width, 4, 4, { terrain: 'bridge', debris: true });

    // Protected blue-roofed buildings: Klinik Kesihatan Bandar Kangar & Dewan Komuniti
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

    // 3 Pressure Stabilisation Pads (standing on pad or Clerk Koordinasi / MO on kaiju adds stabilisation!)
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
    };
    op.intents = generateIntentsForRound(op);
    return op;
  }

  // CD OPERATION: Bayang Nyamuk — Bandar Kangar Residential & Market District
  // Blue-roofed Market Stalls (Pasar Pagi) & Residential blocks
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
  // Shophouse flanks
  setTile(tiles, width, 0, 5, { terrain: 'shophouse' });
  setTile(tiles, width, 8, 5, { terrain: 'shophouse' });

  // Covered walkways along y=3 and y=6
  for (let x = 1; x <= 7; x++) {
    setTile(tiles, width, x, 3, { terrain: 'walkway' });
    setTile(tiles, width, x, 6, { terrain: 'walkway' });
  }
  // Longkang Utama along y=4 with bridges at x=2, 4, 6
  for (let x = 0; x < width; x++) {
    if (x === 2 || x === 4 || x === 6) {
      setTile(tiles, width, x, 4, { terrain: 'bridge' });
    } else {
      setTile(tiles, width, x, 4, { terrain: 'longkang' });
    }
  }
  // Evacuation Pickup Zones at south corners
  setTile(tiles, width, 1, 8, { terrain: 'pickup_zone' });
  setTile(tiles, width, 7, 8, { terrain: 'pickup_zone' });

  // Initial fictional swarm markers & debris blocking evacuation routes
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
  };
  op.intents = generateIntentsForRound(op);
  return op;
}

/**
 * Helper: compute the ray origins on the front face of a 2x2 kaiju for a directional kaiju-linked attack.
 */
function getKaijuFrontOrigins(op: TacticalOperationState, dir: Direction): Array<{ x: number; y: number }> {
  const { x, y, w, h } = op.kaiju;
  if (dir === 'S') {
    return [
      { x, y: y + h - 1 },
      { x: x + w - 1, y: y + h - 1 },
    ];
  }
  if (dir === 'N') {
    return [
      { x, y },
      { x: x + w - 1, y },
    ];
  }
  if (dir === 'E') {
    return [
      { x: x + w - 1, y },
      { x: x + w - 1, y: y + h - 1 },
    ];
  }
  return [
    { x, y },
    { x, y: y + h - 1 },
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
    spreadsSwarm = false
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

    const hitUnitIds = new Set<string>();
    const hitCivIds = new Set<string>();

    // Resolve target tile list according to anchorType!
    if (intent.anchorType === 'kaiju_linked' && (intent.kind === 'shockwave' || intent.kind === 'wing_gust')) {
      // Kaiju-linked attacks ALWAYS follow current kaiju.facing and kaiju.x/y!
      const dir = op.kaiju.facing;
      const range = intent.range ?? 5;
      const origins = getKaijuFrontOrigins(op, dir);

      for (const origin of origins) {
        let blockedBehind = false;
        const unblockedRay: Array<{ tx: number; ty: number; tile: TacticalTile }> = [];

        for (let stepDist = 1; stepDist <= range; stepDist++) {
          const tx = origin.x + DIR_DELTAS[dir].dx * stepDist;
          const ty = origin.y + DIR_DELTAS[dir].dy * stepDist;
          const tile = getTacticalTile(op, tx, ty);
          if (!tile) break;

          if (blockedBehind) {
            blockedByBarrierTiles.push({ x: tx, y: ty });
            recordThreat(tx, ty, intent.order, intent.damage, intent.anchorType, true, false, dir, false);
            continue;
          }

          if (tile.barrierHp > 0) {
            // Temporary barrier stops the directional wave here and absorbs 1 HP!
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

        // Resolve hits & pushes far-to-near so pushed entities are hit at most once per wave
        for (let i = unblockedRay.length - 1; i >= 0; i--) {
          const { tx, ty, tile } = unblockedRay[i];
          const tileShielded = tile.shielded;
          if (tileShielded) {
            tile.shielded = false;
            shieldedTiles.push({ x: tx, y: ty });
          }
          recordThreat(tx, ty, intent.order, intent.damage, intent.anchorType, false, tileShielded, dir, false);

          // Apply damage / push if not shielded
          if (!tileShielded) {
            if (tile.buildingHp && tile.buildingHp > 0) {
              tile.buildingHp = Math.max(0, tile.buildingHp - intent.damage);
              buildingHits.push({
                x: tx,
                y: ty,
                label: tile.buildingLabel ?? 'Bangunan',
                damage: intent.damage,
                blocked: false,
              });
            }
            const u = op.units.find(
              (unit) => unit.hp > 0 && unit.x === tx && unit.y === ty && !hitUnitIds.has(unit.id)
            );
            if (u) {
              hitUnitIds.add(u.id);
              if (u.defensiveCharge) {
                u.defensiveCharge = false;
                unitHits.push({ unitId: u.id, name: u.name, damage: 0, blocked: true });
              } else {
                u.hp = Math.max(0, u.hp - intent.damage);
                unitHits.push({ unitId: u.id, name: u.name, damage: intent.damage, blocked: false });
              }
              const disp = tryPushEntity(op, tx, ty, dir);
              if (disp) displacements.push(disp);
            }
            const civ = op.civilians.find(
              (c) => !c.evacuated && c.hp > 0 && c.x === tx && c.y === ty && !hitCivIds.has(c.id)
            );
            if (civ) {
              hitCivIds.add(civ.id);
              civ.hp = Math.max(0, civ.hp - intent.damage);
              civ.injured = true;
              civilianHits.push({ civilianId: civ.id, label: civ.label, damage: intent.damage, blocked: false });
              const disp = tryPushEntity(op, tx, ty, dir);
              if (disp) displacements.push(disp);
            }
          } else {
            if (tile.buildingHp && tile.buildingHp > 0) {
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
      }
    } else if (intent.anchorType === 'tile_anchored') {
      const targets = intent.targetTiles ?? [{ x: intent.originX, y: intent.originY }];

      for (const pos of targets) {
        const tile = getTacticalTile(op, pos.x, pos.y);
        if (!tile) continue;

        // For CD swarm_strike: if the player ALREADY cleared the swarm marker on this tile, it no longer strikes!
        if (intent.kind === 'swarm_strike' && !tile.swarm) {
          recordThreat(pos.x, pos.y, intent.order, 0, intent.anchorType, true, false, undefined, false);
          continue;
        }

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

        if (intent.damage > 0) {
          if (tile.buildingHp && tile.buildingHp > 0) {
            tile.buildingHp = Math.max(0, tile.buildingHp - intent.damage);
            buildingHits.push({
              x: pos.x,
              y: pos.y,
              label: tile.buildingLabel ?? 'Bangunan',
              damage: intent.damage,
              blocked: false,
            });
          }
          const u = op.units.find((unit) => unit.hp > 0 && unit.x === pos.x && unit.y === pos.y);
          if (u) {
            if (u.defensiveCharge) {
              u.defensiveCharge = false;
              unitHits.push({ unitId: u.id, name: u.name, damage: 0, blocked: true });
            } else {
              u.hp = Math.max(0, u.hp - intent.damage);
              unitHits.push({ unitId: u.id, name: u.name, damage: intent.damage, blocked: false });
            }
          }
          const civ = op.civilians.find((c) => !c.evacuated && c.hp > 0 && c.x === pos.x && c.y === pos.y);
          if (civ) {
            civ.hp = Math.max(0, civ.hp - intent.damage);
            civ.injured = true;
            civilianHits.push({ civilianId: civ.id, label: civ.label, damage: intent.damage, blocked: false });
          }
        }
      }
    }

    const totalRealHits =
      buildingHits.filter((b) => !b.blocked).length +
      unitHits.filter((u) => !u.blocked).length +
      civilianHits.filter((c) => !c.blocked).length;

    const summaryLine =
      totalRealHits > 0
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
      summaryLine,
    });
  }

  return { steps, threatMap };
}

export function computeTurnForecast(op: TacticalOperationState): TacticalForecast {
  const clone: TacticalOperationState = JSON.parse(JSON.stringify(op));
  const { steps, threatMap } = resolveEnemyIntentsInPlace(clone);

  const buildingTiles = clone.tiles.filter((t) => t.buildingMaxHp && t.buildingMaxHp > 0);
  const projectedBuildingsIntact = buildingTiles.filter((t) => (t.buildingHp ?? 0) > 0).length;
  const projectedCiviliansSafe = clone.civilians.filter((c) => c.evacuated || c.hp > 0).length;
  const projectedSwarmCount = clone.tiles.filter((t) => t.swarm).length;
  const reopenedPathCount = clone.tiles.filter(
    (t) => (t.terrain === 'bridge' || t.terrain === 'walkway') && !t.debris && !t.swarm
  ).length;

  return {
    steps,
    threatMap,
    projectedBuildingsIntact,
    projectedTotalBuildings: buildingTiles.length,
    projectedCiviliansSafe,
    projectedSwarmCount,
    reopenedPathCount,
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

function advanceCivilianTowardPickup(op: TacticalOperationState, civ: TacticalCivilian, maxSteps: number): boolean {
  if (civ.evacuated || civ.hp <= 0) return false;
  const pickups = op.tiles.filter((t) => t.terrain === 'pickup_zone');
  if (pickups.length === 0) return false;

  for (let step = 0; step < maxSteps; step++) {
    // Check if already on an unswarmed pickup zone
    const curTile = getTacticalTile(op, civ.x, civ.y);
    if (curTile && curTile.terrain === 'pickup_zone' && !curTile.swarm) {
      civ.evacuated = true;
      op.evacuatedCount++;
      return true;
    }

    // Greedy shortest Manhattan step toward closest unswarmed pickup zone (or any pickup)
    const sortedPickups = [...pickups].sort(
      (a, b) =>
        (a.swarm ? 10 : 0) +
        Math.abs(a.x - civ.x) +
        Math.abs(a.y - civ.y) -
        ((b.swarm ? 10 : 0) + Math.abs(b.x - civ.x) + Math.abs(b.y - civ.y))
    );
    const goal = sortedPickups[0];

    let bestMove: { x: number; y: number; score: number } | null = null;
    const curDist = Math.abs(goal.x - civ.x) + Math.abs(goal.y - civ.y);

    for (const d of ['S', 'W', 'E', 'N'] as Direction[]) {
      const nx = civ.x + DIR_DELTAS[d].dx;
      const ny = civ.y + DIR_DELTAS[d].dy;
      if (!isTilePassableForCivilian(op, nx, ny, civ.id)) continue;
      const dist = Math.abs(goal.x - nx) + Math.abs(goal.y - ny);
      const t = getTacticalTile(op, nx, ny)!;
      const bonus = t.coordinated ? -0.3 : 0;
      const score = dist + bonus;
      if (dist <= curDist && (!bestMove || score < bestMove.score)) {
        bestMove = { x: nx, y: ny, score };
      }
    }
    if (!bestMove) break;
    civ.x = bestMove.x;
    civ.y = bestMove.y;

    const landed = getTacticalTile(op, civ.x, civ.y);
    if (landed && landed.terrain === 'pickup_zone' && !landed.swarm) {
      civ.evacuated = true;
      op.evacuatedCount++;
      return true;
    }
  }
  return false;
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
  let message = '';

  if (unit.role === 'mo') {
    // Perisai BIUS: stabilise kaiju footprint (redirects kaiju-linked attack!) OR shield threatened tile
    if (isKaijuTile(op, targetX, targetY)) {
      op.kaiju.stabilisedHits++;
      op.kaiju.pressureGauge = Math.max(10, op.kaiju.pressureGauge - 18);
      const oldDir = op.kaiju.facing;
      op.kaiju.facing = CLOCKWISE_DIR[oldDir];
      if (op.operationId === 'op_tekanan_kangar') {
        op.stabilisationProgress = Math.min(op.stabilisationTarget, op.stabilisationProgress + 1);
      }
      // Update any kaiju-linked intent facing metadata for readability
      for (const intent of op.intents) {
        if (intent.anchorType === 'kaiju_linked') {
          intent.dir = op.kaiju.facing;
          intent.pushDir = op.kaiju.facing;
        }
      }
      message = `${unit.name} mengaktifkan Perisai BIUS pada kaiju: menstabilkan tekanan & memesong arah serangan (${oldDir} → ${op.kaiju.facing})!`;
    } else {
      targetTile.shielded = true;
      message = `${unit.name} memasang Perisai BIUS pada petak (${targetX}, ${targetY}).`;
    }
  } else if (unit.role === 'nurse') {
    // Laluan Selamat: escort civilian toward pickup OR reposition ally out of danger OR assist stabiliser pad
    const civ = op.civilians.find((c) => !c.evacuated && c.hp > 0 && c.x === targetX && c.y === targetY);
    const ally = op.units.find((u) => u.hp > 0 && u.id !== unit.id && u.x === targetX && u.y === targetY);

    if (civ) {
      civ.hp = Math.min(civ.maxHp, civ.hp + 1);
      const evacuated = advanceCivilianTowardPickup(op, civ, 2);
      message = evacuated
        ? `${unit.name} mengiringi ${civ.label} hingga selamat dipindahkan!`
        : `${unit.name} mengiringi ${civ.label} ke petak (${civ.x}, ${civ.y}).`;
    } else if (ally) {
      // Reposition ally to safest adjacent walkable tile (outside current threats)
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
      if (op.operationId === 'op_tekanan_kangar') {
        op.stabilisationProgress = Math.min(op.stabilisationTarget, op.stabilisationProgress + 1);
      }
      message = `${unit.name} mengaktifkan pad penstabilan di (${targetX}, ${targetY}) (+1 penstabilan).`;
    }
  } else if (unit.role === 'pharmacist') {
    // Bekalan Sokongan: resupply ally + grant defensive charge & shield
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
    // Baiki Laluan: clear debris/swarm OR place temporary barrier (blocks directional shockwave!)
    if (targetTile.debris || targetTile.swarm) {
      const what = targetTile.swarm ? 'penanda kawanan nyamuk' : 'runtuhan laluan';
      targetTile.debris = false;
      targetTile.swarm = false;
      message = `${unit.name} membersihkan ${what} di (${targetX}, ${targetY}) dan membuka semula laluan.`;
    } else {
      targetTile.barrierHp = 2;
      message = `${unit.name} memasang Penghalang sementara di (${targetX}, ${targetY}) untuk menyekat gelombang.`;
    }
  } else if (unit.role === 'clerk') {
    // Koordinasi: reserve protected pickup point, coordinate stabiliser pad, or mark evacuation route
    targetTile.coordinated = true;
    targetTile.shielded = true;
    if (targetTile.terrain === 'pickup_zone') {
      targetTile.swarm = false;
      // Immediately pull any adjacent civilian onto this protected pickup point
      const adjCiv = op.civilians.find(
        (c) => !c.evacuated && c.hp > 0 && Math.abs(c.x - targetX) + Math.abs(c.y - targetY) <= 1
      );
      if (adjCiv) {
        adjCiv.x = targetX;
        adjCiv.y = targetY;
        adjCiv.evacuated = true;
        op.evacuatedCount++;
        message = `${unit.name} melindungi Titik Pengambilan (${targetX}, ${targetY}) dan memindahkan ${adjCiv.label}!`;
      } else {
        message = `${unit.name} menempah & melindungi Titik Pengambilan di (${targetX}, ${targetY}).`;
      }
    } else if (targetTile.terrain === 'stabiliser_pad') {
      targetTile.stabilised = true;
      if (op.operationId === 'op_tekanan_kangar') {
        op.stabilisationProgress = Math.min(op.stabilisationTarget, op.stabilisationProgress + 1);
      }
      message = `${unit.name} menyelaraskan Pad Penstabilan di (${targetX}, ${targetY}) (+1 penstabilan).`;
    } else {
      // Advance any civilian standing on or adjacent to this coordinated walkway
      const nearbyCiv = op.civilians.find(
        (c) => !c.evacuated && c.hp > 0 && Math.abs(c.x - targetX) + Math.abs(c.y - targetY) <= 1
      );
      if (nearbyCiv) {
        const evac = advanceCivilianTowardPickup(op, nearbyCiv, 1);
        message = evac
          ? `${unit.name} menandakan laluan pemindahan — ${nearbyCiv.label} selamat dipindahkan!`
          : `${unit.name} menandakan laluan selamat (${targetX}, ${targetY}) dan menggerakkan ${nearbyCiv.label}.`;
      } else {
        message = `${unit.name} menandakan koridor pemindahan terlindung di (${targetX}, ${targetY}).`;
      }
    }
  }

  unit.actedThisRound = true;
  unit.moveStartPos = null;
  op.turnLog.push(message);

  // Check immediate mid-round victory (e.g. CD evacuation + swarm containment achieved, or NCD 4/4 stabilisation!)
  checkImmediateVictory(op);

  return { ok: true, message };
}

function finalizeOperationOutcome(
  op: TacticalOperationState,
  outcome: 'victory' | 'partial' | 'defeat'
): void {
  const buildingTiles = op.tiles.filter((t) => t.buildingMaxHp && t.buildingMaxHp > 0);
  const intactBuildings = buildingTiles.filter((t) => (t.buildingHp ?? 0) > 0).length;
  const damagedBuildings = buildingTiles.length - intactBuildings;
  const activeSwarms = op.tiles.filter((t) => t.swarm).length;
  const downedUnits = op.units.filter((u) => u.hp <= 0).length;

  let pkdPayoutRm = 0;
  let reimbursementRm = 0;
  let repairExpenseRm = 0;
  let headline = '';
  let detail = '';
  let districtBenefitId: 'tekanan_kangar' | 'bebas_denggi' | null = null;
  let districtBenefitLabel: string | null = null;

  if (outcome === 'victory') {
    pkdPayoutRm = 720;
    reimbursementRm = 230;
    repairExpenseRm = damagedBuildings * 60 + downedUnits * 40;
    districtBenefitId = op.operationId === 'op_tekanan_kangar' ? 'tekanan_kangar' : 'bebas_denggi';
    districtBenefitLabel =
      districtBenefitId === 'tekanan_kangar'
        ? 'Program Kawalan Tekanan Bandar Kangar'
        : 'Zon Bebas Denggi Bandar Kangar';
    headline =
      op.operationId === 'op_tekanan_kangar'
        ? 'Operasi Berjaya: Tekanan di Bandar Kangar Distabilkan'
        : 'Operasi Berjaya: Pemindahan & Kawalan Kawanan Selesai';
    detail =
      op.operationId === 'op_tekanan_kangar'
        ? `Skuad BIUS mencapai ${op.stabilisationProgress}/${op.stabilisationTarget} penstabilan sambil melindungi ${intactBuildings}/${buildingTiles.length} bahagian bangunan utama.`
        : `Skuad BIUS memindahkan ${op.evacuatedCount}/${op.civilians.length} penduduk dan mengawal penanda kawanan (${activeSwarms} berbaki) walaupun Raja Nyamuk masih berada di papan.`;
  } else if (outcome === 'partial') {
    pkdPayoutRm = 420;
    reimbursementRm = 130;
    repairExpenseRm = Math.min(260, 80 + damagedBuildings * 60 + downedUnits * 40);
    headline = 'Kejayaan Separa: Ancaman Terkawal Sebahagian';
    detail = 'Sebahagian objektif dicapai. Dana tindak balas separa dan bayaran balik bekalan PKD diluluskan.';
  } else {
    pkdPayoutRm = 0;
    reimbursementRm = 180; // PKD emergency supply reimbursement keeps campaign playable
    repairExpenseRm = Math.min(320, 140 + damagedBuildings * 45);
    headline = 'Operasi Sukar: Skuad Berundur ke Klinik';
    detail =
      'Objektif utama terlepas, namun kos pembaikan dihadkan dan bantuan bekalan kecemasan PKD memastikan klinik terus beroperasi.';
  }

  const objectivesSummary: TacticalOperationResult['objectivesSummary'] =
    op.operationId === 'op_tekanan_kangar'
      ? [
          {
            label: 'Penstabilan Tekanan',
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
            label: 'Kawalan Penanda Kawanan',
            met: activeSwarms <= op.swarmTargetMax,
            detail: `${activeSwarms} penanda aktif (had <= ${op.swarmTargetMax})`,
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
  };
}

function checkImmediateVictory(op: TacticalOperationState): boolean {
  if (op.status !== 'active') return false;
  const buildingTiles = op.tiles.filter((t) => t.buildingMaxHp && t.buildingMaxHp > 0);
  const intactBuildings = buildingTiles.filter((t) => (t.buildingHp ?? 0) > 0).length;

  if (op.operationId === 'op_tekanan_kangar') {
    if (op.stabilisationProgress >= op.stabilisationTarget && intactBuildings >= 3) {
      finalizeOperationOutcome(op, 'victory');
      return true;
    }
  } else {
    const activeSwarms = op.tiles.filter((t) => t.swarm).length;
    if (op.evacuatedCount >= op.evacuationTarget && activeSwarms <= op.swarmTargetMax) {
      finalizeOperationOutcome(op, 'victory');
      return true;
    }
  }
  return false;
}

/**
 * Commit "Tamat Giliran":
 * 1. Resolve declared enemy intents using the EXACT SAME deterministic logic as `computeTurnForecast`.
 * 2. Advance round objectives (stabiliser pads occupied by squad, civilians on coordinated/pickup tiles).
 * 3. Check victory / partial / defeat or advance to next round and declare next intents.
 */
export function endTacticalRound(op: TacticalOperationState): {
  ok: boolean;
  steps: ForecastStep[];
  message: string;
} {
  if (op.status !== 'active') {
    return { ok: false, steps: [], message: 'Operasi telah tamat.' };
  }

  // 1. Resolve declared enemy intents in exact displayed order
  const { steps } = resolveEnemyIntentsInPlace(op);
  for (const st of steps) {
    op.turnLog.push(st.summaryLine);
  }

  // 2. Squad holding Stabiliser Pads (NCD) & civilians on Pickup / Coordinated tiles (CD)
  if (op.operationId === 'op_tekanan_kangar') {
    for (const u of op.units) {
      if (u.hp <= 0) continue;
      const t = getTacticalTile(op, u.x, u.y);
      if (t && t.terrain === 'stabiliser_pad') {
        t.stabilised = true;
        op.stabilisationProgress = Math.min(op.stabilisationTarget, op.stabilisationProgress + 1);
        op.turnLog.push(`${u.name} mengukuhkan Pad Penstabilan (${op.stabilisationProgress}/${op.stabilisationTarget}).`);
      }
    }
  } else {
    for (const civ of op.civilians) {
      if (civ.evacuated || civ.hp <= 0) continue;
      const curTile = getTacticalTile(op, civ.x, civ.y);
      if (curTile && curTile.terrain === 'pickup_zone' && !curTile.swarm) {
        civ.evacuated = true;
        op.evacuatedCount++;
        op.turnLog.push(`${civ.label} selamat dipindahkan dari Titik Pengambilan!`);
      } else if (curTile && curTile.coordinated) {
        const evac = advanceCivilianTowardPickup(op, civ, 1);
        if (evac) {
          op.turnLog.push(`${civ.label} mengikut laluan Koordinasi dan selamat dipindahkan!`);
        }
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

  if (activeUnits === 0 || (op.operationId === 'op_tekanan_kangar' && intactBuildings === 0)) {
    finalizeOperationOutcome(op, 'defeat');
    return { ok: true, steps, message: op.resultSummary!.headline };
  }

  // 4. End of final round (Round 6) evaluation
  if (op.round >= op.maxRounds) {
    if (op.operationId === 'op_tekanan_kangar') {
      if (op.stabilisationProgress >= 3 && intactBuildings >= 3) {
        finalizeOperationOutcome(op, 'victory');
      } else if (op.stabilisationProgress >= 2 || intactBuildings >= 2) {
        finalizeOperationOutcome(op, 'partial');
      } else {
        finalizeOperationOutcome(op, 'defeat');
      }
    } else {
      const activeSwarms = op.tiles.filter((t) => t.swarm).length;
      if (op.evacuatedCount >= op.evacuationTarget && activeSwarms <= op.swarmTargetMax) {
        finalizeOperationOutcome(op, 'victory');
      } else if (op.evacuatedCount >= 2 || activeSwarms <= 3) {
        finalizeOperationOutcome(op, 'partial');
      } else {
        finalizeOperationOutcome(op, 'defeat');
      }
    }
    return { ok: true, steps, message: op.resultSummary!.headline };
  }

  // 5. Advance to next round: reset unit move/action flags, rise kaiju pressure slightly, declare next intents
  op.round++;
  op.kaiju.pressureGauge = Math.min(100, op.kaiju.pressureGauge + 12);
  // Gently restore kaiju facing toward south on even rounds if previously redirected, keeping tactical puzzle fresh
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
