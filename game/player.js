// The player: movement, hunger and health, gathering hits, eating.
// The player is a hooded forager; everything they carry lives in `inv`.
import { clamp, dist } from './rng.js';
import { isWalkable, nearestCampfire, RES_DEFS, isNight } from './world.js';

export const PLAYER_SPEED = 230;
export const PLAYER_RADIUS = 16;
export const GATHER_RANGE = 92;

export function createPlayer(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    facing: 1,
    moving: false,
    walkPhase: 0,
    health: 100,
    maxHealth: 100,
    hunger: 100,
    maxHunger: 100,
    inv: { wood: 0, stone: 0, fiber: 0, berry: 0, meat: 0, cooked: 0 },
    hasSpear: false,
    hasTorch: false,
    torchLit: false,
    swing: 0,
    hurtFlash: 0,
    stats: { gathered: 0, built: 0, wolvesDriven: 0, eaten: 0 },
  };
}

export function updatePlayer(state, input, dt) {
  const p = state.player;
  const w = state.world;
  let mx = 0;
  let my = 0;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  if (input.up) my -= 1;
  if (input.down) my += 1;
  const len = Math.hypot(mx, my);
  if (len > 0) {
    mx /= len;
    my /= len;
    p.facing = mx !== 0 ? Math.sign(mx) : p.facing;
    p.moving = true;
    p.walkPhase += dt * 11;
  } else {
    p.moving = false;
  }
  const speed = PLAYER_SPEED * (p.hunger <= 0 ? 0.75 : 1);
  const nx = p.x + mx * speed * dt;
  const ny = p.y + my * speed * dt;
  if (isWalkable(w, nx, p.y)) p.x = nx;
  if (isWalkable(w, p.x, ny)) p.y = ny;
  p.x = clamp(p.x, 24, state.worldPxW - 24);
  p.y = clamp(p.y, 24, state.worldPxH - 24);
  p.swing = Math.max(0, p.swing - dt * 4);
  p.hurtFlash = Math.max(0, p.hurtFlash - dt * 3);

  // Hunger drains; at zero hunger the body eats itself.
  const drain = isNight(state.dayT) ? 0.42 : 0.3;
  p.hunger = clamp(p.hunger - drain * dt, 0, p.maxHunger);
  if (p.hunger <= 0) p.health = clamp(p.health - 2.2 * dt, 0, p.maxHealth);
  // A campfire nearby warms and slowly mends.
  const fire = nearestCampfire(w, p.x, p.y, 170);
  if (fire) p.health = clamp(p.health + 1.6 * dt, 0, p.maxHealth);
  if (p.health <= 0) state.screen = 'over';
}

export function hurtPlayer(state, amount, fromX, fromY) {
  const p = state.player;
  if (state.screen !== 'play' || p.hurtFlash > 0.4) return;
  p.health = clamp(p.health - amount, 0, p.maxHealth);
  p.hurtFlash = 1;
  const d = dist(p.x, p.y, fromX, fromY) || 1;
  p.x += ((p.x - fromX) / d) * 26;
  p.y += ((p.y - fromY) / d) * 26;
  state.sfx.hurt();
  addFloat(state, p.x, p.y - 30, `-${amount}`, '#ff6b5e');
  if (p.health <= 0) {
    state.screen = 'over';
    state.sfx.lose();
  }
}

// One click in the world: chop / mine / pick the nearest node in reach of the
// click, or strike the nearest creature. Returns what happened, for feedback.
export function interactAt(state, wx, wy) {
  const p = state.player;
  if (state.screen !== 'play') return 'none';
  p.swing = 1;
  const reach = p.hasSpear ? 130 : GATHER_RANGE;
  // Creatures first: a click on a wolf or rabbit is an attack.
  let bestCreature = null;
  let bestCD = reach;
  for (const c of [...state.wolves, ...state.rabbits]) {
    if (c.dead) continue;
    const d = dist(wx, wy, c.x, c.y);
    if (d < bestCD + c.radius) {
      bestCD = d;
      bestCreature = c;
    }
  }
  const pd = dist(wx, wy, p.x, p.y);
  if (bestCreature && pd < reach + 30) {
    state.sfx.hit();
    return hitCreature(state, bestCreature);
  }
  // Then the nearest resource node near the click, within arm's reach of the player.
  let best = null;
  let bestD = 46;
  for (const r of state.world.resources) {
    if (r.dead) continue;
    const d = dist(wx, wy, r.x, r.y);
    if (d < bestD) {
      bestD = d;
      best = r;
    }
  }
  if (best && pd < reach + 40) {
    state.sfx.chop(best.kind);
    return hitResource(state, best);
  }
  return 'none';
}

function hitResource(state, node) {
  const p = state.player;
  const def = RES_DEFS[node.kind];
  node.hp -= 1;
  node.wobble = 1;
  burst(state, node.x, node.y - 10, node.kind === 'tree' ? '#7ec850' : node.kind === 'rock' ? '#9aa3ad' : node.kind === 'bush' ? '#e25b7a' : '#d8c95a', 6);
  if (node.hp > 0) return 'hit';
  node.dead = true;
  p.inv[def.yield] += def.yieldN;
  p.stats.gathered += def.yieldN;
  addFloat(state, node.x, node.y - 34, `+${def.yieldN} ${labelFor(def.yield)}`, '#ffe9a8');
  state.sfx.pickup();
  return 'gathered';
}

function hitCreature(state, c) {
  const p = state.player;
  const dmg = p.hasSpear ? 16 : 6;
  c.hp -= dmg;
  c.flash = 1;
  const d = dist(p.x, p.y, c.x, c.y) || 1;
  c.x += ((c.x - p.x) / d) * 18;
  c.y += ((c.y - p.y) / d) * 18;
  burst(state, c.x, c.y, '#ffd23e', 7);
  addFloat(state, c.x, c.y - 26, `-${dmg}`, '#ffd23e');
  if (c.hp > 0) return 'hit';
  c.dead = true;
  if (c.kind === 'wolf') {
    p.stats.wolvesDriven += 1;
    p.inv.meat += 1;
    addFloat(state, c.x, c.y - 40, '+1 Raw Meat', '#ffb199');
    state.message = 'Wolf driven off — its meat is yours. Cook it at a campfire.';
  } else {
    p.inv.meat += 1;
    addFloat(state, c.x, c.y - 40, '+1 Raw Meat', '#ffb199');
  }
  state.sfx.pickup();
  return 'killed';
}

export function eatFood(state, kind) {
  const p = state.player;
  if (state.screen !== 'play') return false;
  if (kind === 'berry' && p.inv.berry > 0) {
    p.inv.berry -= 1;
    p.hunger = clamp(p.hunger + 18, 0, p.maxHunger);
    p.stats.eaten += 1;
    state.sfx.eat();
    addFloat(state, p.x, p.y - 30, '+18 Hunger', '#9be28a');
    return true;
  }
  if (kind === 'cooked' && p.inv.cooked > 0) {
    p.inv.cooked -= 1;
    p.hunger = clamp(p.hunger + 38, 0, p.maxHunger);
    p.health = clamp(p.health + 6, 0, p.maxHealth);
    p.stats.eaten += 1;
    state.sfx.eat();
    addFloat(state, p.x, p.y - 30, '+38 Hunger  +6 Health', '#9be28a');
    return true;
  }
  if (kind === 'meat' && p.inv.meat > 0) {
    p.inv.meat -= 1;
    p.hunger = clamp(p.hunger + 8, 0, p.maxHunger);
    p.health = clamp(p.health - 4, 0, p.maxHealth);
    state.sfx.eat();
    addFloat(state, p.x, p.y - 30, '+8 Hunger  -4 Health (raw!)', '#ff9d7a');
    state.message = 'Raw meat is a bad meal. Cook it at a campfire first.';
    return true;
  }
  return false;
}

export function labelFor(item) {
  return { wood: 'Wood', stone: 'Stone', fiber: 'Fiber', berry: 'Berries', meat: 'Raw Meat', cooked: 'Cooked Meat' }[item] || item;
}

export function addFloat(state, x, y, text, color) {
  state.floats.push({ x, y, text, color, life: 1.4 });
  if (state.floats.length > 24) state.floats.shift();
}

export function burst(state, x, y, color, n) {
  for (let i = 0; i < n; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const s = 30 + Math.random() * 70;
    state.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, life: 0.5 + Math.random() * 0.3, color, size: 2 + Math.random() * 3 });
  }
}
