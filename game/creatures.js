// Creatures of Emberwild: grey wolves that hunt after dark, and shy rabbits
// that flee by day and feed the player. Wolves will not cross a campfire's glow.
import { clamp, dist } from './rng.js';
import { isWalkable, isNight } from './world.js';
import { hurtPlayer, addFloat } from './player.js';

export function makeWolf(x, y, alpha) {
  return {
    kind: 'wolf',
    x,
    y,
    hp: alpha ? 60 : 30,
    maxHp: alpha ? 60 : 30,
    radius: alpha ? 24 : 18,
    alpha: !!alpha,
    speed: alpha ? 165 : 148,
    attackCd: 0,
    flash: 0,
    phase: Math.random() * Math.PI * 2,
    dead: false,
    state: 'stalk',
  };
}

export function makeRabbit(x, y) {
  return {
    kind: 'rabbit',
    x,
    y,
    hp: 5,
    maxHp: 5,
    radius: 12,
    speed: 120,
    hopPhase: Math.random() * Math.PI * 2,
    hopT: 0,
    vx: 0,
    vy: 0,
    flash: 0,
    dead: false,
  };
}

// Night spawns: wolves slip in from the dark, more of them each night.
export function updateSpawns(state, dt) {
  const p = state.player;
  if (!isNight(state.dayT)) return;
  const want = Math.min(2 + state.day, 6);
  const alive = state.wolves.filter((w) => !w.dead).length;
  state.spawnT -= dt;
  if (alive < want && state.spawnT <= 0) {
    state.spawnT = 7;
    const a = Math.random() * Math.PI * 2;
    const r = 620 + Math.random() * 260;
    const x = clamp(p.x + Math.cos(a) * r, 60, state.worldPxW - 60);
    const y = clamp(p.y + Math.sin(a) * r, 60, state.worldPxH - 60);
    const alpha = state.day >= 3 && alive === 0 && Math.random() < 0.3;
    state.wolves.push(makeWolf(x, y, alpha));
    state.sfx.growl();
    if (alive === 0) state.message = 'Something is moving in the dark. Stay near your fire.';
  }
}

export function updateWolves(state, dt) {
  const p = state.player;
  for (const w of state.wolves) {
    if (w.dead) continue;
    w.attackCd = Math.max(0, w.attackCd - dt);
    w.flash = Math.max(0, w.flash - dt * 4);
    w.phase += dt * 9;
    const d = dist(w.x, w.y, p.x, p.y);
    w.facing = p.x >= w.x ? 1 : -1;
    const fire = nearestFire(state, w.x, w.y, 190);
    let mx = 0;
    let my = 0;
    if (fire) {
      // Circle the fire's edge; hunger wins only if the player is far from it.
      const fd = dist(w.x, w.y, fire.x, fire.y);
      const away = fd < 190 ? 1 : -0.4;
      mx = ((w.x - fire.x) / (fd || 1)) * away;
      my = ((w.y - fire.y) / (fd || 1)) * away;
      if (d < 260 && fd > 190) {
        mx = (p.x - w.x) / d;
        my = (p.y - w.y) / d;
      }
    } else if (d < 760) {
      mx = (p.x - w.x) / d;
      my = (p.y - w.y) / d;
    } else {
      // Stalk: drift in slow circles until the player comes close.
      mx = Math.cos(w.phase * 0.3) * 0.4;
      my = Math.sin(w.phase * 0.3) * 0.4;
    }
    const sp = w.speed * (isNight(state.dayT) ? 1 : 0.8);
    const nx = w.x + mx * sp * dt;
    const ny = w.y + my * sp * dt;
    if (isWalkable(state.world, nx, w.y)) w.x = nx;
    if (isWalkable(state.world, w.x, ny)) w.y = ny;
    if (d < w.radius + 20 && w.attackCd <= 0) {
      w.attackCd = 1.1;
      hurtPlayer(state, w.alpha ? 14 : 9, w.x, w.y);
    }
  }
  state.wolves = state.wolves.filter((w) => !w.dead);
}

function nearestFire(state, x, y, range) {
  let best = null;
  let bestD = range;
  for (const f of state.world.campfires) {
    const d = dist(x, y, f.x, f.y);
    if (d < bestD) {
      bestD = d;
      best = f;
    }
  }
  return best;
}

export function updateRabbits(state, dt) {
  const p = state.player;
  for (const r of state.rabbits) {
    if (r.dead) continue;
    r.flash = Math.max(0, r.flash - dt * 4);
    r.hopT -= dt;
    const d = dist(r.x, r.y, p.x, p.y);
    if (d < 130 && r.hopT <= 0) {
      r.hopT = 0.9;
      const a = Math.atan2(r.y - p.y, r.x - p.x) + (Math.random() - 0.5) * 0.8;
      r.vx = Math.cos(a) * 260;
      r.vy = Math.sin(a) * 260;
    } else if (r.hopT <= 0) {
      r.hopT = 1.4 + Math.random() * 2;
      const a = Math.random() * Math.PI * 2;
      r.vx = Math.cos(a) * 60;
      r.vy = Math.sin(a) * 60;
    }
    const nx = r.x + r.vx * dt;
    const ny = r.y + r.vy * dt;
    if (isWalkable(state.world, nx, r.y)) r.x = nx;
    if (isWalkable(state.world, r.x, ny)) r.y = ny;
    r.vx *= 0.9;
    r.vy *= 0.9;
  }
  state.rabbits = state.rabbits.filter((r) => !r.dead);
}

// Keep a few rabbits on the field by day; they scatter when wolves arrive.
export function restockRabbits(state) {
  if (isNight(state.dayT)) return;
  const alive = state.rabbits.filter((r) => !r.dead).length;
  if (alive < 5) {
    const p = state.player;
    const a = Math.random() * Math.PI * 2;
    const r = 200 + Math.random() * 300;
    const x = clamp(p.x + Math.cos(a) * r, 60, state.worldPxW - 60);
    const y = clamp(p.y + Math.sin(a) * r, 60, state.worldPxH - 60);
    if (isWalkable(state.world, x, y)) state.rabbits.push(makeRabbit(x, y));
  }
}

export function wolfDanger(state) {
  // The closest live wolf, for the camera's edge warning.
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const w of state.wolves) {
    if (w.dead) continue;
    const d = dist(w.x, w.y, p.x, p.y);
    if (d < bestD) {
      bestD = d;
      best = w;
    }
  }
  return best ? { wolf: best, dist: bestD } : null;
}
