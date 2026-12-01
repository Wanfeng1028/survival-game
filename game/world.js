// Emberwild world: terrain, ponds, gatherable resources, campfires, day/night.
// One world is a fixed grid of tiles plus a list of resource nodes; everything the
// player can gather, chop or build on lives here, and nothing else mutates it.
import { mulberry32, hash2, clamp, dist } from './rng.js';

export const TILE = 48;
export const WORLD_W = 96;
export const WORLD_H = 96;
export const WORLD_PX_W = WORLD_W * TILE;
export const WORLD_PX_H = WORLD_H * TILE;

// A full day in seconds: 78 s of daylight, 42 s of night.
export const DAY_LENGTH = 120;
export const DAYLIGHT_END = 78;
export const WIN_DAY = 6;

export const T_GRASS = 0;
export const T_GRASS_DARK = 1;
export const T_SAND = 2;
export const T_WATER = 3;

export const RES_DEFS = {
  tree: { name: 'Pine', hp: 3, yield: 'wood', yieldN: 2, radius: 20 },
  rock: { name: 'Stone', hp: 3, yield: 'stone', yieldN: 2, radius: 18 },
  bush: { name: 'Berry Bush', hp: 2, yield: 'berry', yieldN: 3, radius: 18 },
  fiber: { name: 'Flax Tuft', hp: 1, yield: 'fiber', yieldN: 2, radius: 14 },
};

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const tiles = new Uint8Array(WORLD_W * WORLD_H);
  for (let y = 0; y < WORLD_H; y += 1) {
    for (let x = 0; x < WORLD_W; x += 1) {
      tiles[y * WORLD_W + x] = hash2(x, y, seed) < 0.3 ? T_GRASS_DARK : T_GRASS;
    }
  }
  // Ponds: pick centres, carve water, ring the shore with sand.
  const ponds = 6;
  for (let i = 0; i < ponds; i += 1) {
    const cx = 8 + Math.floor(rng() * (WORLD_W - 16));
    const cy = 8 + Math.floor(rng() * (WORLD_H - 16));
    const r = 4 + rng() * 4;
    for (let y = Math.floor(cy - r - 2); y <= cy + r + 2; y += 1) {
      for (let x = Math.floor(cx - r - 2); x <= cx + r + 2; x += 1) {
        if (x < 1 || y < 1 || x >= WORLD_W - 1 || y >= WORLD_H - 1) continue;
        const d = dist(x, y, cx, cy);
        if (d < r) tiles[y * WORLD_W + x] = T_WATER;
        else if (d < r + 1.6 && tiles[y * WORLD_W + x] !== T_WATER) tiles[y * WORLD_W + x] = T_SAND;
      }
    }
  }
  const resources = [];
  const scatter = (kind, count, clustered) => {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 40) {
      guard += 1;
      let x;
      let y;
      if (clustered && placed > 0 && rng() < 0.7) {
        const near = resources[Math.floor(rng() * resources.length)];
        x = near.x + (rng() - 0.5) * 320;
        y = near.y + (rng() - 0.5) * 320;
      } else {
        x = (4 + rng() * (WORLD_W - 8)) * TILE;
        y = (4 + rng() * (WORLD_H - 8)) * TILE;
      }
      if (x < 100 || y < 100 || x > WORLD_PX_W - 100 || y > WORLD_PX_H - 100) continue;
      if (tileAt(tiles, x, y) === T_WATER) continue;
      resources.push(makeResource(kind, x, y));
      placed += 1;
    }
  };
  scatter('tree', 200, true);
  scatter('rock', 90, false);
  scatter('bush', 55, true);
  scatter('fiber', 80, true);
  return {
    seed,
    tiles,
    resources,
    campfires: [],
    spawn: { x: WORLD_PX_W / 2, y: WORLD_PX_H / 2 },
  };
}

export function makeResource(kind, x, y) {
  const def = RES_DEFS[kind];
  return { kind, x, y, hp: def.hp, maxHp: def.hp, wobble: 0, dead: false };
}

export function tileAt(tiles, px, py) {
  const tx = Math.floor(px / TILE);
  const ty = Math.floor(py / TILE);
  if (tx < 0 || ty < 0 || tx >= WORLD_W || ty >= WORLD_H) return T_WATER;
  return tiles[ty * WORLD_W + tx];
}

export function isWalkable(world, px, py) {
  return tileAt(world.tiles, px, py) !== T_WATER;
}

// Nearest campfire within range of a point, or null.
export function nearestCampfire(world, x, y, range) {
  let best = null;
  let bestD = range;
  for (const fire of world.campfires) {
    const d = dist(x, y, fire.x, fire.y);
    if (d < bestD) {
      bestD = d;
      best = fire;
    }
  }
  return best;
}

// 0 = pitch dark, 1 = full daylight. Dawn/dusk ramp over ~8 s each.
export function daylight(dayT) {
  const dawn = clamp(dayT / 8, 0, 1);
  const dusk = clamp((DAYLIGHT_END - dayT) / 8, 0, 1);
  const base = dayT < DAYLIGHT_END ? Math.min(dawn, dusk) : 0;
  return 0.1 + 0.9 * base;
}

export function isNight(dayT) {
  return dayT >= DAYLIGHT_END;
}

export function clockLabel(dayT) {
  const h = Math.floor((dayT / DAY_LENGTH) * 24);
  const m = Math.floor((((dayT / DAY_LENGTH) * 24) % 1) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
