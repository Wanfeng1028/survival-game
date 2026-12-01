// Emberwild — main loop, screens and deterministic screenshot staging.
// The game is a top-down survival game: gather by day, build a fire, cook,
// and outlast five nights of wolves. No network, no assets: every pixel and
// sound is drawn or synthesized by the code in this folder.
import { createWorld, WORLD_PX_W, WORLD_PX_H, DAY_LENGTH, DAYLIGHT_END, WIN_DAY, isNight, nearestCampfire } from './world.js';
import { createPlayer, updatePlayer, interactAt, eatFood } from './player.js';
import { makeWolf, makeRabbit, updateSpawns, updateWolves, updateRabbits, restockRabbits } from './creatures.js';
import { craft, toggleTorch } from './crafting.js';
import { Sfx } from './audio.js';
import { Input } from './input.js';
import { render, createCamera, updateCamera, VIEW_W, VIEW_H } from './render.js';
import { drawHUD } from './hud.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = new Input(canvas);
const sfx = new Sfx();
const camera = createCamera();

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') || '20261201', 10);
const SEED = Number.isFinite(seedParam) ? seedParam : 20261201;

function newState() {
  const world = createWorld(SEED);
  const state = {
    screen: 'title',
    world,
    worldPxW: WORLD_PX_W,
    worldPxH: WORLD_PX_H,
    player: createPlayer(world.spawn.x, world.spawn.y),
    wolves: [],
    rabbits: [],
    particles: [],
    floats: [],
    time: 0,
    day: 1,
    dayT: 6,
    spawnT: 5,
    rabbitT: 0,
    weather: 'clear',
    weatherT: 30,
    message: '',
    messageT: 0,
    nearFire: false,
    frozen: false,
    sfx,
    won: false,
  };
  for (let i = 0; i < 4; i += 1) {
    const a = Math.random() * Math.PI * 2;
    state.rabbits.push(makeRabbit(world.spawn.x + Math.cos(a) * 260, world.spawn.y + Math.sin(a) * 260));
  }
  return state;
}

let state = newState();

// ---- Deterministic screenshot staging ------------------------------------
// ?shot=day|night|build|threat freezes a composed moment of real play: the
// world is generated from the fixed seed, then the scene is set by hand and
// the clock is frozen, so the same URL always renders the same frame.
function stageShot(name) {
  state = newState();
  state.screen = 'play';
  state.frozen = true;
  const p = state.player;
  const place = (dx, dy) => {
    p.x = state.world.spawn.x + dx;
    p.y = state.world.spawn.y + dy;
  };
  const fireAt = (dx, dy) => state.world.campfires.push({ x: state.world.spawn.x + dx, y: state.world.spawn.y + dy, born: 0 });
  const wolfAt = (dx, dy, alpha) => state.wolves.push(makeWolf(state.world.spawn.x + dx, state.world.spawn.y + dy, alpha));
  const rabbitAt = (dx, dy) => state.rabbits.push(makeRabbit(state.world.spawn.x + dx, state.world.spawn.y + dy));
  const give = (inv) => Object.assign(p.inv, inv);
  if (name === 'night') {
    state.day = 2;
    state.dayT = 102;
    state.weather = 'clear';
    place(0, 0);
    give({ wood: 9, stone: 6, fiber: 4, berry: 5, meat: 2, cooked: 1 });
    p.hasTorch = true;
    p.torchLit = true;
    p.hasSpear = true;
    p.health = 82;
    p.hunger = 64;
    fireAt(90, 60);
    wolfAt(260, 220, false);
    wolfAt(-330, 120, false);
    rabbitAt(-180, -200);
    state.message = 'Night falls — stay near your fire.';
    state.messageT = 99;
  } else if (name === 'build') {
    state.day = 1;
    state.dayT = 68;
    place(0, 0);
    give({ wood: 4, stone: 2, fiber: 3, berry: 6, meat: 0, cooked: 0 });
    p.hasSpear = true;
    fireAt(80, 50);
    rabbitAt(220, -120);
    wolfAt(-380, 200, false);
    state.message = 'Campfire built! Wolves will not cross its glow.';
    state.messageT = 99;
  } else if (name === 'threat') {
    state.day = 3;
    state.dayT = 100;
    place(0, 0);
    give({ wood: 6, stone: 4, fiber: 2, berry: 2, meat: 1, cooked: 0 });
    p.hasSpear = true;
    p.hasTorch = true;
    p.torchLit = true;
    p.health = 46;
    p.hunger = 41;
    p.swing = 0.7;
    fireAt(-260, 140);
    wolfAt(120, -40, false);
    wolfAt(-180, -200, true);
    state.message = 'A wolf lunges — strike back!';
    state.messageT = 99;
  } else {
    // day: the cover. Morning light, a fire already built, stores gathered,
    // a rabbit grazing, and a wolf watching from the treeline.
    state.day = 1;
    state.dayT = 24;
    place(0, 0);
    give({ wood: 14, stone: 9, fiber: 6, berry: 7, meat: 1, cooked: 2 });
    p.hasSpear = true;
    fireAt(90, 60);
    rabbitAt(200, -140);
    wolfAt(380, 180, false);
    state.message = 'Morning in Emberwild — gather wood and stone before dark.';
    state.messageT = 99;
  }
  state.nearFire = !!nearestCampfire(state.world, p.x, p.y, 170);
  updateCamera(camera, state, input);
  // Snap the camera fully onto the staged scene (no easing drift in a still).
  camera.x = Math.max(0, Math.min(state.worldPxW - VIEW_W, p.x - VIEW_W / 2));
  camera.y = Math.max(0, Math.min(state.worldPxH - VIEW_H, p.y - VIEW_H / 2));
}

const shotName = params.get('shot');
if (shotName) stageShot(shotName);

// ---- Update ----------------------------------------------------------------
function update(dt) {
  if (state.frozen) return;
  state.time += dt;
  if (state.screen === 'title' || state.screen === 'pause') return;
  if (state.screen === 'over' || state.screen === 'win') return;
  state.dayT += dt;
  if (state.dayT >= DAY_LENGTH) {
    state.dayT -= DAY_LENGTH;
    state.day += 1;
    if (state.day >= WIN_DAY) {
      state.screen = 'win';
      state.sfx.win();
      return;
    }
    state.sfx.dawn();
    state.message = `Day ${state.day} — the sun is up. Gather while you can.`;
    state.messageT = 5;
  }
  if (Math.abs(state.dayT - DAYLIGHT_END) < dt / 2) {
    state.sfx.dusk();
    state.message = 'Night falls — wolves are coming. Get to your fire.';
    state.messageT = 5;
  }
  // Weather rolls over every so often; rain only ever changes the mood.
  state.weatherT -= dt;
  if (state.weatherT <= 0) {
    state.weatherT = 25 + Math.random() * 30;
    state.weather = state.weather === 'rain' ? 'clear' : Math.random() < 0.35 ? 'rain' : 'clear';
  }
  updatePlayer(state, input, dt);
  updateSpawns(state, dt);
  updateWolves(state, dt);
  updateRabbits(state, dt);
  state.rabbitT -= dt;
  if (state.rabbitT <= 0) {
    state.rabbitT = 4;
    restockRabbits(state);
  }
  state.nearFire = !!nearestCampfire(state.world, state.player.x, state.player.y, 170);
  state.messageT = Math.max(0, state.messageT - dt);
  for (const pt of state.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 60 * dt;
    pt.life -= dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  for (const f of state.floats) f.life -= dt;
  state.floats = state.floats.filter((f) => f.life > 0);
  for (const r of state.world.resources) r.wobble = Math.max(0, r.wobble - dt * 3);
}

// ---- Input handling --------------------------------------------------------
function handleKeys(pressed) {
  for (const k of pressed) {
    if (state.screen === 'title' && (k === 'enter' || k === ' ')) {
      startGame();
    } else if (state.screen === 'play' || state.screen === 'pause') {
      if (k === 'p' || k === 'escape') {
        state.screen = state.screen === 'play' ? 'pause' : 'play';
        sfx.click();
      } else if (state.screen === 'play') {
        if (k === '1') craft(state, 'campfire');
        else if (k === '2') craft(state, 'torch');
        else if (k === '3') craft(state, 'spear');
        else if (k === '4') craft(state, 'cook');
        else if (k === 'e') eatFood(state, 'berry');
        else if (k === 'q') eatFood(state, 'cooked');
        else if (k === 't') toggleTorch(state);
      }
    }
    if ((state.screen === 'over' || state.screen === 'win') && k === 'r') {
      state = newState();
      state.screen = 'play';
    }
    if (state.screen === 'play' && k === 'r') {
      state = newState();
      state.screen = 'play';
    }
  }
}

function startGame() {
  state.screen = 'play';
  sfx.ensure();
  sfx.dawn();
  state.message = 'Gather wood, stone and berries — night comes fast.';
  state.messageT = 6;
}

function handleClicks(clicks) {
  for (const c of clicks) {
    sfx.ensure();
    if (state.screen === 'title') {
      startGame();
      continue;
    }
    if (state.screen !== 'play') continue;
    const wx = c.x + camera.x;
    const wy = c.y + camera.y;
    interactAt(state, wx, wy);
  }
}

// ---- Frame loop --------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  handleKeys(input.consumePressed());
  handleClicks(input.consumeClicks());
  update(dt);
  if (!state.frozen) updateCamera(camera, state, input);
  render(state, ctx, camera, now);
  drawHUD(state, ctx);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Debug hook for automated play-testing: read-only state plus the same
// controls a player has. Not part of the game itself.
window.__ember = {
  get state() { return state; },
  get screen() { return state.screen; },
  get camera() { return { x: camera.x, y: camera.y }; },
  start: () => startGame(),
  setDayT: (v) => { state.dayT = v; },
  give: (inv) => Object.assign(state.player.inv, inv),
  hurt: (n) => { state.player.health = n; },
  spawnWolf: (dx, dy) => state.wolves.push(makeWolf(state.player.x + dx, state.player.y + dy, false)),
};
