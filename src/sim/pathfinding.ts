import { Direction, GridPos, Rotation, SimState, Tile } from './types';

export const DIRECTIONS: readonly Direction[] = ['N', 'E', 'S', 'W'];

export const DIR_DELTAS: Record<Direction, { dx: number; dy: number }> = {
  N: { dx: 0, dy: -1 },
  E: { dx: 1, dy: 0 },
  S: { dx: 0, dy: 1 },
  W: { dx: -1, dy: 0 },
};

export function oppositeDir(dir: Direction): Direction {
  switch (dir) {
    case 'N':
      return 'S';
    case 'S':
      return 'N';
    case 'E':
      return 'W';
    case 'W':
      return 'E';
  }
}

export function rotateOffset(dx: number, dy: number, rotation: Rotation): { dx: number; dy: number } {
  switch (rotation) {
    case 0:
      return { dx, dy };
    case 90:
      return { dx: -dy, dy: dx };
    case 180:
      return { dx: -dx, dy: -dy };
    case 270:
      return { dx: dy, dy: -dx };
  }
}

export function inBounds(x: number, y: number, width: number, height: number): boolean {
  return x >= 0 && y >= 0 && x < width && y < height;
}

export function getTile(state: Pick<SimState, 'width' | 'height' | 'tiles'>, x: number, y: number): Tile | null {
  if (!inBounds(x, y, state.width, state.height)) return null;
  return state.tiles[y * state.width + x];
}

export function getNeighborPos(x: number, y: number, dir: Direction): GridPos {
  const d = DIR_DELTAS[dir];
  return { x: x + d.dx, y: y + d.dy };
}

export function dirBetween(x1: number, y1: number, x2: number, y2: number): Direction | null {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (dx === 0 && dy === -1) return 'N';
  if (dx === 1 && dy === 0) return 'E';
  if (dx === 0 && dy === 1) return 'S';
  if (dx === -1 && dy === 0) return 'W';
  return null;
}

export function hasDoorBetween(
  state: Pick<SimState, 'doors'>,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): boolean {
  const dir = dirBetween(x1, y1, x2, y2);
  if (!dir) return false;
  const opp = oppositeDir(dir);
  for (const d of state.doors) {
    if (d.x === x1 && d.y === y1 && d.dir === dir) return true;
    if (d.x === x2 && d.y === y2 && d.dir === opp) return true;
  }
  return false;
}

export interface WalkOptions {
  ignoreFlood?: boolean;
  blockedTile?: GridPos | null;
  allowGoalBlocked?: boolean;
}

export function isTileWalkable(
  state: Pick<SimState, 'width' | 'height' | 'tiles'>,
  x: number,
  y: number,
  opts?: WalkOptions
): boolean {
  const tile = getTile(state, x, y);
  if (!tile) return false;
  if (tile.zone === 'exterior' || tile.zone === 'courtyard') return false;
  if (tile.fixtureId !== null) return false;
  if (tile.flooded && !opts?.ignoreFlood) return false;
  if (opts?.blockedTile && opts.blockedTile.x === x && opts.blockedTile.y === y) return false;
  return true;
}

export function hasWallBetween(
  state: Pick<SimState, 'width' | 'height' | 'tiles' | 'doors'>,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): boolean {
  const t1 = getTile(state, x1, y1);
  const t2 = getTile(state, x2, y2);
  if (!t1 || !t2) return true;
  if (t1.zone === 'exterior' || t2.zone === 'exterior') return true;
  if (t1.zone === 'courtyard' || t2.zone === 'courtyard') return true;

  const isPorchBoundary = (t1.zone === 'porch') !== (t2.zone === 'porch');
  const isRoomBoundary = t1.roomId !== t2.roomId;

  if (isPorchBoundary || isRoomBoundary) {
    return !hasDoorBetween(state, x1, y1, x2, y2);
  }
  return false;
}

export function canStepBetween(
  state: Pick<SimState, 'width' | 'height' | 'tiles' | 'doors'>,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  opts?: WalkOptions
): boolean {
  if (!dirBetween(x1, y1, x2, y2)) return false;
  if (!isTileWalkable(state, x2, y2, opts)) return false;
  if (hasWallBetween(state, x1, y1, x2, y2)) return false;
  return true;
}

export function findPath(
  state: Pick<SimState, 'width' | 'height' | 'tiles' | 'doors'>,
  start: GridPos,
  goal: GridPos,
  opts?: WalkOptions
): GridPos[] | null {
  if (start.x === goal.x && start.y === goal.y) return [];
  if (!opts?.allowGoalBlocked && !isTileWalkable(state, goal.x, goal.y, opts)) {
    return null;
  }

  const W = state.width;
  const total = W * state.height;
  const startIdx = start.y * W + start.x;
  const goalIdx = goal.y * W + goal.x;

  const gScore = new Float64Array(total).fill(Infinity);
  const fScore = new Float64Array(total).fill(Infinity);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const inOpen = new Uint8Array(total);

  gScore[startIdx] = 0;
  fScore[startIdx] = Math.abs(goal.x - start.x) + Math.abs(goal.y - start.y);

  const openList: number[] = [startIdx];
  inOpen[startIdx] = 1;

  while (openList.length > 0) {
    // Deterministic lowest-f selection (tie-break by h, then node index)
    let bestPos = 0;
    let bestIdx = openList[0];
    let bestF = fScore[bestIdx];
    let bestH = bestF - gScore[bestIdx];

    for (let i = 1; i < openList.length; i++) {
      const idx = openList[i];
      const f = fScore[idx];
      const h = f - gScore[idx];
      if (f < bestF || (f === bestF && (h < bestH || (h === bestH && idx < bestIdx)))) {
        bestPos = i;
        bestIdx = idx;
        bestF = f;
        bestH = h;
      }
    }

    openList.splice(bestPos, 1);
    inOpen[bestIdx] = 0;

    if (bestIdx === goalIdx) {
      const path: GridPos[] = [];
      let cur = goalIdx;
      while (cur !== startIdx && cur !== -1) {
        path.push({ x: cur % W, y: Math.floor(cur / W) });
        cur = cameFrom[cur];
      }
      path.reverse();
      return path;
    }

    closed[bestIdx] = 1;
    const cx = bestIdx % W;
    const cy = Math.floor(bestIdx / W);

    for (const dir of DIRECTIONS) {
      const nx = cx + DIR_DELTAS[dir].dx;
      const ny = cy + DIR_DELTAS[dir].dy;
      if (!inBounds(nx, ny, W, state.height)) continue;
      const nIdx = ny * W + nx;
      if (closed[nIdx]) continue;

      const isGoal = nIdx === goalIdx;
      if (isGoal && opts?.allowGoalBlocked) {
        if (hasWallBetween(state, cx, cy, nx, ny)) continue;
      } else {
        if (!canStepBetween(state, cx, cy, nx, ny, opts)) continue;
      }

      const tentativeG = gScore[bestIdx] + 1;
      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = bestIdx;
        gScore[nIdx] = tentativeG;
        const h = Math.abs(goal.x - nx) + Math.abs(goal.y - ny);
        fScore[nIdx] = tentativeG + h;
        if (!inOpen[nIdx]) {
          openList.push(nIdx);
          inOpen[nIdx] = 1;
        }
      }
    }
  }

  return null;
}

export function getReachableTileSet(
  state: Pick<SimState, 'width' | 'height' | 'tiles' | 'doors'>,
  start: GridPos,
  opts?: WalkOptions
): Set<number> {
  const visited = new Set<number>();
  if (!isTileWalkable(state, start.x, start.y, opts)) return visited;

  const W = state.width;
  const startIdx = start.y * W + start.x;
  const queue: number[] = [startIdx];
  visited.add(startIdx);

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const cx = cur % W;
    const cy = Math.floor(cur / W);
    for (const dir of DIRECTIONS) {
      const nx = cx + DIR_DELTAS[dir].dx;
      const ny = cy + DIR_DELTAS[dir].dy;
      if (!inBounds(nx, ny, W, state.height)) continue;
      const nIdx = ny * W + nx;
      if (visited.has(nIdx)) continue;
      if (!canStepBetween(state, cx, cy, nx, ny, opts)) continue;
      visited.add(nIdx);
      queue.push(nIdx);
    }
  }
  return visited;
}

export function posKey(x: number, y: number, width: number): number {
  return y * width + x;
}

export function findNearestWalkableAdjacent(
  state: Pick<SimState, 'width' | 'height' | 'tiles' | 'doors'>,
  target: GridPos,
  from: GridPos,
  opts?: WalkOptions
): { tile: GridPos; path: GridPos[] } | null {
  let best: { tile: GridPos; path: GridPos[] } | null = null;
  for (const dir of DIRECTIONS) {
    const adj = getNeighborPos(target.x, target.y, dir);
    if (!isTileWalkable(state, adj.x, adj.y, opts)) continue;
    if (hasWallBetween(state, target.x, target.y, adj.x, adj.y)) continue;
    const p = findPath(state, from, adj, opts);
    if (p && (!best || p.length < best.path.length)) {
      best = { tile: adj, path: p };
    }
  }
  return best;
}
