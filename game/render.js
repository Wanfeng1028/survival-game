// Rendering for Emberwild: one canvas, a camera that follows the player and
// leans toward the mouse, and a night-lighting pass that carves pools of light
// out of the dark around fires, torches and the player. All art is drawn code:
// no images, no fonts from the network.
import { TILE, WORLD_W, WORLD_H, T_GRASS, T_GRASS_DARK, T_SAND, T_WATER, daylight, isNight, clockLabel } from './world.js';
import { hash2, clamp, dist } from './rng.js';
import { wolfDanger } from './creatures.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

const TILE_COLORS = {
  [T_GRASS]: '#5f8f4b',
  [T_GRASS_DARK]: '#527e40',
  [T_SAND]: '#c9b078',
  [T_WATER]: '#3d7ea6',
};

export function createCamera() {
  return { x: 0, y: 0 };
}

export function updateCamera(cam, state, input) {
  const p = state.player;
  // Lean a little toward the mouse so the camera shows danger before it arrives.
  let leadX = 0;
  let leadY = 0;
  if (input.mouse.inside) {
    leadX = clamp((input.mouse.x - VIEW_W / 2) * 0.18, -70, 70);
    leadY = clamp((input.mouse.y - VIEW_H / 2) * 0.18, -50, 50);
  }
  const tx = clamp(p.x + leadX - VIEW_W / 2, 0, state.worldPxW - VIEW_W);
  const ty = clamp(p.y + leadY - VIEW_H / 2, 0, state.worldPxH - VIEW_H);
  cam.x += (tx - cam.x) * 0.12;
  cam.y += (ty - cam.y) * 0.12;
}

export function render(state, ctx, cam, nowMs) {
  const t = nowMs / 1000;
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.translate(-Math.round(cam.x), -Math.round(cam.y));
  drawTerrain(state, ctx, cam, t);
  drawEntities(state, ctx, t);
  drawParticles(state, ctx);
  drawFloats(state, ctx);
  ctx.restore();
  drawLighting(state, ctx, cam);
  drawWeather(state, ctx, t);
  drawDangerArrow(state, ctx, cam);
}

function drawTerrain(state, ctx, cam, t) {
  const x0 = Math.max(0, Math.floor(cam.x / TILE));
  const y0 = Math.max(0, Math.floor(cam.y / TILE));
  const x1 = Math.min(WORLD_W - 1, Math.ceil((cam.x + VIEW_W) / TILE));
  const y1 = Math.min(WORLD_H - 1, Math.ceil((cam.y + VIEW_H) / TILE));
  for (let ty = y0; ty <= y1; ty += 1) {
    for (let tx = x0; tx <= x1; tx += 1) {
      const kind = state.world.tiles[ty * WORLD_W + tx];
      const px = tx * TILE;
      const py = ty * TILE;
      ctx.fillStyle = TILE_COLORS[kind];
      ctx.fillRect(px, py, TILE, TILE);
      const h = hash2(tx, ty, state.world.seed);
      if (kind === T_GRASS || kind === T_GRASS_DARK) {
        if (h < 0.24) {
          // Grass tuft.
          ctx.strokeStyle = 'rgba(30,60,25,0.55)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          const gx = px + 8 + h * 30;
          const gy = py + 12 + (hash2(tx, ty, 7) * 22);
          ctx.moveTo(gx, gy);
          ctx.lineTo(gx - 3, gy - 9);
          ctx.moveTo(gx + 4, gy);
          ctx.lineTo(gx + 6, gy - 8);
          ctx.stroke();
        } else if (h > 0.94) {
          // Wildflower.
          ctx.fillStyle = h > 0.97 ? '#e8a0c0' : '#f2e6a0';
          ctx.beginPath();
          ctx.arc(px + 14 + h * 20, py + 14 + hash2(tx, ty, 11) * 20, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (kind === T_WATER) {
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 2;
        const wob = Math.sin(t * 1.4 + tx * 0.7 + ty) * 6;
        ctx.beginPath();
        ctx.moveTo(px + 8, py + 20 + wob * 0.3);
        ctx.lineTo(px + 30, py + 20 + wob * 0.3);
        ctx.moveTo(px + 16, py + 34 - wob * 0.3);
        ctx.lineTo(px + 40, py + 34 - wob * 0.3);
        ctx.stroke();
      } else if (kind === T_SAND) {
        ctx.fillStyle = 'rgba(120,90,40,0.25)';
        ctx.beginPath();
        ctx.arc(px + 10 + h * 28, py + 10 + hash2(tx, ty, 3) * 28, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawEntities(state, ctx, t) {
  // Y-sorted so nearer things overlap farther ones, like walking behind a tree.
  const items = [];
  for (const r of state.world.resources) if (!r.dead) items.push({ y: r.y, draw: () => drawResource(ctx, r, t) });
  for (const f of state.world.campfires) items.push({ y: f.y, draw: () => drawCampfire(ctx, f, t) });
  for (const r of state.rabbits) if (!r.dead) items.push({ y: r.y, draw: () => drawRabbit(ctx, r, t) });
  for (const w of state.wolves) if (!w.dead) items.push({ y: w.y, draw: () => drawWolf(ctx, w, t) });
  items.push({ y: state.player.y, draw: () => drawPlayer(ctx, state, t) });
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();
}

function drawResource(ctx, r, t) {
  const wob = r.wobble > 0 ? Math.sin(t * 30) * 3 * r.wobble : 0;
  if (r.kind === 'tree') {
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(r.x - 5 + wob, r.y - 6, 10, 26);
    ctx.fillStyle = '#2f6b34';
    ctx.beginPath();
    ctx.arc(r.x + wob, r.y - 22, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a7d3f';
    ctx.beginPath();
    ctx.arc(r.x - 12 + wob, r.y - 12, 16, 0, Math.PI * 2);
    ctx.arc(r.x + 13 + wob, r.y - 14, 15, 0, Math.PI * 2);
    ctx.fill();
  } else if (r.kind === 'rock') {
    ctx.fillStyle = '#8d979e';
    ctx.beginPath();
    ctx.moveTo(r.x - 18, r.y + 8);
    ctx.lineTo(r.x - 12, r.y - 14);
    ctx.lineTo(r.x + 8, r.y - 18);
    ctx.lineTo(r.x + 18, r.y + 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#aab4bb';
    ctx.beginPath();
    ctx.moveTo(r.x - 10, r.y - 12);
    ctx.lineTo(r.x + 2, r.y - 16);
    ctx.lineTo(r.x + 10, r.y - 4);
    ctx.lineTo(r.x - 4, r.y - 2);
    ctx.closePath();
    ctx.fill();
  } else if (r.kind === 'bush') {
    ctx.fillStyle = '#2e6b2f';
    ctx.beginPath();
    ctx.arc(r.x - 10, r.y, 13, 0, Math.PI * 2);
    ctx.arc(r.x + 10, r.y - 2, 13, 0, Math.PI * 2);
    ctx.arc(r.x, r.y - 10, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e25b7a';
    for (let i = 0; i < 5; i += 1) {
      ctx.beginPath();
      ctx.arc(r.x - 12 + i * 6, r.y - 6 + (i % 2) * 8, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Flax tuft.
    ctx.strokeStyle = '#d8c95a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = -2; i <= 2; i += 1) {
      ctx.moveTo(r.x + i * 5, r.y + 6);
      ctx.lineTo(r.x + i * 7, r.y - 14 - Math.abs(i));
    }
    ctx.stroke();
  }
  if (r.hp < r.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(r.x - 18, r.y - 46, 36, 6);
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(r.x - 17, r.y - 45, 34 * (r.hp / r.maxHp), 4);
  }
}

function drawCampfire(ctx, f, t) {
  ctx.fillStyle = '#7d838a';
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(f.x + Math.cos(a) * 20, f.y + Math.sin(a) * 12, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#5a3a22';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(f.x - 12, f.y - 4);
  ctx.lineTo(f.x + 12, f.y + 4);
  ctx.moveTo(f.x + 12, f.y - 4);
  ctx.lineTo(f.x - 12, f.y + 4);
  ctx.stroke();
  // Flame: two flickering teardrops.
  const fl = 1 + Math.sin(t * 9 + f.x) * 0.15 + Math.sin(t * 23) * 0.08;
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath();
  ctx.moveTo(f.x, f.y - 30 * fl);
  ctx.quadraticCurveTo(f.x + 12, f.y - 6, f.x, f.y + 2);
  ctx.quadraticCurveTo(f.x - 12, f.y - 6, f.x, f.y - 30 * fl);
  ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.moveTo(f.x, f.y - 18 * fl);
  ctx.quadraticCurveTo(f.x + 7, f.y - 2, f.x, f.y + 2);
  ctx.quadraticCurveTo(f.x - 7, f.y - 2, f.x, f.y - 18 * fl);
  ctx.fill();
}

function drawPlayer(ctx, state, t) {
  const p = state.player;
  const bob = p.moving ? Math.sin(p.walkPhase) * 2 : Math.sin(t * 2) * 1;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 14, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Spear in hand, when owned; swing animates it forward.
  if (p.hasSpear) {
    const sw = p.swing * 0.9;
    ctx.strokeStyle = '#8a6b45';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(p.x + p.facing * 10, p.y - 6);
    ctx.lineTo(p.x + p.facing * (34 + sw * 22), p.y - 30 - sw * 8);
    ctx.stroke();
    ctx.fillStyle = '#cfd6da';
    ctx.beginPath();
    ctx.moveTo(p.x + p.facing * (34 + sw * 22), p.y - 30 - sw * 8);
    ctx.lineTo(p.x + p.facing * (44 + sw * 22), p.y - 36 - sw * 8);
    ctx.lineTo(p.x + p.facing * (36 + sw * 22), p.y - 22 - sw * 8);
    ctx.closePath();
    ctx.fill();
  }
  // Hooded cloak.
  ctx.fillStyle = p.hurtFlash > 0.3 ? '#c96a5e' : '#2e7f7a';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - 26 + bob);
  ctx.quadraticCurveTo(p.x + 15, p.y - 12, p.x + 13, p.y + 12);
  ctx.lineTo(p.x - 13, p.y + 12);
  ctx.quadraticCurveTo(p.x - 15, p.y - 12, p.x, p.y - 26 + bob);
  ctx.fill();
  // Hood + face.
  ctx.fillStyle = '#256b67';
  ctx.beginPath();
  ctx.arc(p.x, p.y - 22 + bob, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath();
  ctx.arc(p.x + p.facing * 3, p.y - 21 + bob, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(p.x + p.facing * 5, p.y - 22 + bob, 1.6, 0, Math.PI * 2);
  ctx.fill();
  // Torch flame in the off hand.
  if (p.hasTorch && p.torchLit) {
    const fx = p.x - p.facing * 16;
    const fy = p.y - 8 + bob;
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(fx, fy + 8);
    ctx.lineTo(fx, fy - 8);
    ctx.stroke();
    ctx.fillStyle = '#ff9d3c';
    ctx.beginPath();
    ctx.arc(fx, fy - 12, 5 + Math.sin(t * 12) * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWolf(ctx, w, t) {
  const run = Math.sin(w.phase) * 3;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(w.x, w.y + 12, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  const dir = w.facing || 1;
  ctx.fillStyle = w.flash > 0.3 ? '#c9ccd2' : w.alpha ? '#3f434c' : '#6b6f78';
  // Body, head, ears, tail, legs.
  ctx.beginPath();
  ctx.ellipse(w.x, w.y, 22, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(w.x + dir * 22, w.y - 6, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w.x + dir * 16, w.y - 14);
  ctx.lineTo(w.x + dir * 20, w.y - 24);
  ctx.lineTo(w.x + dir * 24, w.y - 13);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w.x - dir * 20, w.y - 2);
  ctx.lineTo(w.x - dir * 32, w.y - 12 + run);
  ctx.lineTo(w.x - dir * 30, w.y + 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#565a63';
  ctx.fillRect(w.x - 14, w.y + 6, 5, 8 + run * 0.4);
  ctx.fillRect(w.x + 9, w.y + 6, 5, 8 - run * 0.4);
  // Eyes glow red after dark.
  ctx.fillStyle = 'rgba(255,59,48,0.25)';
  ctx.beginPath();
  ctx.arc(w.x + dir * 25, w.y - 8, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.arc(w.x + dir * 25, w.y - 8, 3, 0, Math.PI * 2);
  ctx.fill();
  if (w.hp < w.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(w.x - 20, w.y - 34, 40, 5);
    ctx.fillStyle = '#ff6b5e';
    ctx.fillRect(w.x - 19, w.y - 33, 38 * (w.hp / w.maxHp), 3);
  }
}

function drawRabbit(ctx, r, t) {
  const hop = Math.abs(Math.sin(r.hopPhase + t * 3)) * 4;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(r.x, r.y + 8, 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = r.flash > 0.3 ? '#ffffff' : '#cbb59a';
  ctx.beginPath();
  ctx.ellipse(r.x, r.y - hop, 13, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(r.x + 10, r.y - 6 - hop, 6, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#cbb59a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(r.x + 8, r.y - 10 - hop);
  ctx.lineTo(r.x + 10, r.y - 22 - hop);
  ctx.moveTo(r.x + 12, r.y - 10 - hop);
  ctx.lineTo(r.x + 15, r.y - 21 - hop);
  ctx.stroke();
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(r.x + 13, r.y - 8 - hop, 1.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawParticles(state, ctx) {
  for (const pt of state.particles) {
    ctx.globalAlpha = clamp(pt.life * 2, 0, 1);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
}

function drawFloats(state, ctx) {
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const f of state.floats) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - (1.4 - f.life) * 30);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

// Night lighting: a dark veil with holes of warm light. Drawn in screen space.
const lightCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
if (lightCanvas) {
  lightCanvas.width = VIEW_W;
  lightCanvas.height = VIEW_H;
}

function drawLighting(state, ctx, cam) {
  const dl = daylight(state.dayT);
  const dark = (1 - dl) * 0.82;
  if (dark < 0.03) return;
  const lc = lightCanvas.getContext('2d');
  lc.clearRect(0, 0, VIEW_W, VIEW_H);
  lc.fillStyle = `rgba(8,10,32,${dark})`;
  lc.fillRect(0, 0, VIEW_W, VIEW_H);
  lc.globalCompositeOperation = 'destination-out';
  const hole = (sx, sy, r, strength) => {
    const g = lc.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, `rgba(0,0,0,${strength})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lc.fillStyle = g;
    lc.beginPath();
    lc.arc(sx, sy, r, 0, Math.PI * 2);
    lc.fill();
  };
  const p = state.player;
  const px = p.x - cam.x;
  const py = p.y - cam.y;
  hole(px, py, p.hasTorch && p.torchLit ? 260 : 130, 0.95);
  for (const f of state.world.campfires) {
    const flicker = 250 + Math.sin(state.time * 7 + f.x) * 18;
    hole(f.x - cam.x, f.y - cam.y, flicker, 0.98);
  }
  // Moonlight keeps the world barely readable even at full dark.
  lc.globalCompositeOperation = 'source-over';
  ctx.drawImage(lightCanvas, 0, 0);
}

function drawWeather(state, ctx, t) {
  if (state.weather !== 'rain') return;
  ctx.strokeStyle = 'rgba(180,200,230,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 60; i += 1) {
    const x = ((i * 173 + t * 420) % (VIEW_W + 40)) - 20;
    const y = ((i * 97 + t * 640) % (VIEW_H + 40)) - 20;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 6, y + 16);
  }
  ctx.stroke();
}

function drawDangerArrow(state, ctx, cam) {
  if (state.screen !== 'play') return;
  const danger = wolfDanger(state);
  if (!danger || danger.dist < 420) return;
  const w = danger.wolf;
  const sx = w.x - cam.x;
  const sy = w.y - cam.y;
  if (sx > 0 && sx < VIEW_W && sy > 0 && sy < VIEW_H) return;
  const cx = clamp(sx, 40, VIEW_W - 40);
  const cy = clamp(sy, 40, VIEW_H - 40);
  const a = Math.atan2(sy - cy, sx - cx);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(a);
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-10, -11);
  ctx.lineTo(-10, 11);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ff6b5e';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WOLF', cx, cy + 28);
  ctx.textAlign = 'left';
}
