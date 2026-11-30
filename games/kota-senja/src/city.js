// Kota Senja itself: a tile grid of six-tile blocks split by two-tile roads, parks in some
// blocks, and a bay along the south edge with a sand strip and a wooden pier promenade.
// Everything is generated from the run's seed, so the city is stable within a game and in
// the screenshot scenes, and different between games.
import { CITY, TILE } from './config.js?v=18';

export const T_GROUND = 0;
export const T_ROAD = 1;
export const T_PARK = 2;
export const T_WATER = 3;
export const T_PIER = 4;
export const T_SAND = 5;

const ROOF_COLORS = ['#5b4a68', '#4a5a6b', '#6b4a4a', '#54604a', '#63553f', '#47586e', '#6e5a7a', '#3f5a5e'];
const TALL_COLORS = ['#3d4b66', '#54466b', '#39505e', '#5e463e'];

export function isRoadCol(c) {
  return c % CITY.pitch >= CITY.block;
}
export function isRoadRow(r) {
  return r % CITY.pitch >= CITY.block;
}

/** Lane centre (world px) for a car travelling in direction (dx, dy) on the road nearest (x, y). */
export function laneCenter(x, y, dx, dy) {
  if (dy < 0) return (Math.floor(x / TILE / CITY.pitch) * CITY.pitch + CITY.block + 1.5) * TILE; // northbound: east lane
  if (dy > 0) return (Math.floor(x / TILE / CITY.pitch) * CITY.pitch + CITY.block + 0.5) * TILE; // southbound: west lane
  if (dx > 0) return (Math.floor(y / TILE / CITY.pitch) * CITY.pitch + CITY.block + 1.5) * TILE; // eastbound: south lane
  return (Math.floor(y / TILE / CITY.pitch) * CITY.pitch + CITY.block + 0.5) * TILE; // westbound: north lane
}

export function generateCity(rng) {
  const { cols, rows } = CITY;
  const tiles = new Uint8Array(cols * rows);
  const blockCols = Math.ceil(cols / CITY.pitch);
  const blockRows = Math.ceil(rows / CITY.pitch);
  const parkBlocks = new Set();
  const blockKey = (bc, br) => br * blockCols + bc;

  // Special blocks first (never parks): spawn/market, the dock warehouse, the garage row.
  const special = new Set([blockKey(1, 1), blockKey(5, 4), blockKey(5, 2), blockKey(2, 3), blockKey(0, 0)]);
  for (let br = 0; br < blockRows; br += 1) {
    for (let bc = 0; bc < blockCols; bc += 1) {
      if (!special.has(blockKey(bc, br)) && rng.chance(0.16)) parkBlocks.add(blockKey(bc, br));
    }
  }

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      let type;
      if (r >= 38) type = T_WATER;
      else if (r === 37) type = T_PIER;
      else if (r === 36) type = T_SAND;
      else if (isRoadCol(c) || isRoadRow(r)) type = T_ROAD;
      else if (parkBlocks.has(blockKey(Math.floor(c / CITY.pitch), Math.floor(r / CITY.pitch)))) type = T_PARK;
      else type = T_GROUND;
      tiles[r * cols + c] = type;
    }
  }

  const tileAt = (c, r) => {
    if (c < 0 || r < 0 || c >= cols || r >= rows) return T_WATER;
    return tiles[r * cols + c];
  };
  const typeAtPx = (x, y) => tileAt(Math.floor(x / TILE), Math.floor(y / TILE));

  // Buildings: each ground block gets one big block, a pair, or a quad of towers, kept off
  // the sidewalk margin. The dock block (5, 4) gets one long warehouse instead.
  const buildings = [];
  const addBuilding = (x, y, w, h, tall) => {
    buildings.push({
      x, y, w, h,
      color: tall ? rng.pick(TALL_COLORS) : rng.pick(ROOF_COLORS),
      floors: tall ? rng.int(7, 14) : rng.int(2, 6),
      seed: rng.int(1, 100000),
    });
  };
  for (let br = 0; br < blockRows; br += 1) {
    for (let bc = 0; bc < blockCols; bc += 1) {
      if (parkBlocks.has(blockKey(bc, br))) continue;
      if (bc === 1 && br === 1) continue; // spawn/market block stays an open plaza — no tower on the player's doorstep
      const bx = bc * CITY.pitch * TILE;
      const by = br * CITY.pitch * TILE;
      const bw = CITY.block * TILE;
      const bh = (br === 4 ? 4 : CITY.block) * TILE; // the dock row is cut by sand and pier
      if (bc === 5 && br === 4) {
        addBuilding(bx + 30, by + 26, bw - 60, bh - 90, false);
        continue;
      }
      const layout = rng.next();
      if (layout < 0.34) {
        addBuilding(bx + 52, by + 52, bw - 104, bh - 104, rng.chance(0.4));
      } else if (layout < 0.67) {
        const w = (bw - 130) / 2;
        addBuilding(bx + 44, by + 48, w, bh - 96, rng.chance(0.3));
        addBuilding(bx + 86 + w, by + 48, w, bh - 96, rng.chance(0.3));
      } else {
        const w = (bw - 140) / 2;
        const h = (bh - 140) / 2;
        addBuilding(bx + 44, by + 44, w, h, false);
        addBuilding(bx + 96 + w, by + 44, w, h, rng.chance(0.35));
        addBuilding(bx + 44, by + 96 + h, w, h, rng.chance(0.35));
        addBuilding(bx + 96 + w, by + 96 + h, w, h, false);
      }
    }
  }

  // Trees in parks and on random sidewalks; streetlights at intersection corners.
  const trees = [];
  for (let br = 0; br < blockRows; br += 1) {
    for (let bc = 0; bc < blockCols; bc += 1) {
      if (!parkBlocks.has(blockKey(bc, br))) continue;
      const bx = bc * CITY.pitch * TILE;
      const by = br * CITY.pitch * TILE;
      const count = rng.int(7, 12);
      for (let i = 0; i < count; i += 1) {
        trees.push({ x: bx + rng.range(40, CITY.block * TILE - 40), y: by + rng.range(40, CITY.block * TILE - 40), r: rng.range(13, 22) });
      }
    }
  }
  for (let i = 0; i < 46; i += 1) {
    const c = rng.int(0, cols - 1);
    const r = rng.int(0, 34);
    if (tileAt(c, r) === T_GROUND) trees.push({ x: c * TILE + rng.range(8, 56), y: r * TILE + rng.range(8, 56), r: rng.range(10, 16) });
  }
  const lights = [];
  for (let r = 0; r < rows - 2; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (isRoadCol(c) && isRoadRow(r)) {
        lights.push({ x: c * TILE - 6, y: r * TILE - 6 });
        lights.push({ x: (c + 2) * TILE + 6, y: (r + 2) * TILE + 6 });
      }
    }
  }

  // Crates stacked around the dock warehouse and along the pier.
  const crates = [];
  const warehouse = buildings[buildings.length - 1];
  for (let i = 0; i < 14; i += 1) {
    crates.push({ x: rng.range(5 * CITY.pitch * TILE + 10, 6 * CITY.pitch * TILE - 40), y: rng.range(35.2 * TILE, 36.8 * TILE), w: 30, h: 30 });
  }
  for (let i = 0; i < 6; i += 1) {
    crates.push({ x: rng.range(20, cols * TILE - 60), y: 37 * TILE + rng.range(6, 26), w: 30, h: 30 });
  }
  void warehouse;

  // Curbside parking: a chance per road tile of a parallel-parked car on the west/north curb.
  const parkedSpots = [];
  const kinds = ['hatch', 'sedan', 'sedan', 'pickup', 'taxi'];
  for (let r = 1; r < 35; r += 1) {
    for (let c = 1; c < cols; c += 1) {
      if (tileAt(c, r) !== T_ROAD) continue;
      if (isRoadCol(c) && !isRoadCol(c - 1) && !isRoadRow(r) && rng.chance(0.16)) {
        // In a curb bay on the block side of the road's west edge, clear of the lanes —
        // and never at a crossing, where the bay would sit in the other road's lane.
        parkedSpots.push({ x: c * TILE - 24, y: r * TILE + 32, angle: -Math.PI / 2, kind: rng.pick(kinds) });
      } else if (isRoadRow(r) && !isRoadRow(r - 1) && !isRoadCol(c) && rng.chance(0.12)) {
        parkedSpots.push({ x: c * TILE + 32, y: r * TILE - 24, angle: 0, kind: rng.pick(kinds) });
      }
    }
  }

  const px = (c, f = 0.5) => (c + f) * TILE;
  const spots = {
    playerStart: { x: px(11, 0.5), y: px(11, 0.5) },
    sariStall: { x: px(9, 0.15), y: px(8, 0.2) },
    docks: { x: px(43, 0.5), y: px(37, 0.5) },
    garage: { x: px(41, 0.5), y: px(17, 0.9) },
    garageB: { x: px(8, 0.5), y: px(26, 0.9) },
    garageC: { x: px(28, 0.5), y: px(5, 0.9) },
    hideout: { x: px(2, 0.5), y: px(2, 0.85) },
    hideoutB: { x: px(50, 0.5), y: px(8, 0.85) },
    warehouseDoor: { x: px(43, 0.5), y: px(35, 0.55) },
    gunCache: { x: px(18, 0.5), y: px(26, 0.4) },
    ferryPier: { x: px(52, 0.5), y: px(37, 0.5) },
    raceStart: { x: px(6, 0.5), y: px(30, 0.5) },
  };

  return { tiles, tileAt, typeAtPx, buildings, trees, lights, crates, parkedSpots, spots, parkBlocks };
}
