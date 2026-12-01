// HUD for Emberwild: health and hunger bars, the day clock, the inventory,
// the crafting list and the title / pause / game-over screens. Drawn on the
// same canvas as the world, in the same flat art, so a screenshot shows it all.
import { VIEW_W, VIEW_H } from './render.js';
import { DAY_LENGTH, DAYLIGHT_END, daylight, isNight, clockLabel } from './world.js';
import { RECIPES, canAfford, costText } from './crafting.js';
import { labelFor } from './player.js';

const PANEL = 'rgba(12,18,16,0.72)';
const PANEL_LINE = 'rgba(255,233,168,0.25)';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = PANEL_LINE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, color, bg) {
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) {
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(h, w * frac), h, h / 2);
    ctx.fill();
  }
}

export function drawHUD(state, ctx) {
  if (state.screen === 'title') {
    drawTitle(state, ctx);
    return;
  }
  if (state.screen === 'over') {
    drawEnd(state, ctx, false);
    return;
  }
  if (state.screen === 'win') {
    drawEnd(state, ctx, true);
    return;
  }
  drawStatus(state, ctx);
  drawInventory(state, ctx);
  drawCrafting(state, ctx);
  drawControls(state, ctx);
  drawMessage(state, ctx);
  if (state.screen === 'pause') drawPause(ctx);
}

function drawStatus(state, ctx) {
  const p = state.player;
  panel(ctx, 16, 14, 300, 96);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 17px system-ui, sans-serif';
  const dayWord = isNight(state.dayT) ? 'Night' : 'Day';
  ctx.fillText(`${dayWord} ${state.day}  ·  ${clockLabel(state.dayT)}`, 30, 38);
  // Day progress arc: sun by day, moon by night.
  const cx = 292;
  const cy = 34;
  ctx.strokeStyle = 'rgba(255,233,168,0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 12, Math.PI, 0);
  ctx.stroke();
  const ang = Math.PI + (state.dayT / DAY_LENGTH) * Math.PI;
  const dx = cx + Math.cos(ang) * 12;
  const dy = cy + Math.sin(ang) * 12;
  ctx.fillStyle = isNight(state.dayT) ? '#cfd6e4' : '#ffd23e';
  ctx.beginPath();
  ctx.arc(dx, dy, 6, 0, Math.PI * 2);
  ctx.fill();
  // Health.
  ctx.fillStyle = '#ff6b5e';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('♥', 30, 66);
  bar(ctx, 52, 54, 200, 14, p.health / p.maxHealth, p.health < 30 ? '#ff3b30' : '#e5484d', 'rgba(255,255,255,0.15)');
  ctx.fillStyle = '#fff';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`${Math.ceil(p.health)}`, 258, 66);
  // Hunger.
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('◆', 30, 92);
  bar(ctx, 52, 80, 200, 14, p.hunger / p.maxHunger, p.hunger < 25 ? '#ff8c1a' : '#f5a623', 'rgba(255,255,255,0.15)');
  ctx.fillStyle = '#fff';
  ctx.fillText(`${Math.ceil(p.hunger)}`, 258, 92);
  if (state.nearFire) {
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('▲ Warm by the fire', 30, 104);
  }
}

const INV_ITEMS = ['wood', 'stone', 'fiber', 'berry', 'meat', 'cooked'];

function drawInventory(state, ctx) {
  const inv = state.player.inv;
  const slot = 62;
  const w = INV_ITEMS.length * slot + 14;
  const x0 = (VIEW_W - w) / 2;
  const y0 = VIEW_H - 66;
  panel(ctx, x0, y0, w, 54);
  INV_ITEMS.forEach((item, i) => {
    const x = x0 + 7 + i * slot;
    drawItemIcon(ctx, item, x + 14, y0 + 26);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(`×${inv[item]}`, x + 30, y0 + 31);
  });
  // Gear: spear / torch on the right of the slots.
  const gx = x0 + w + 10;
  if (state.player.hasSpear || state.player.hasTorch) {
    panel(ctx, gx, y0, 92, 54);
    if (state.player.hasSpear) {
      ctx.strokeStyle = '#ffe9a8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(gx + 16, y0 + 38);
      ctx.lineTo(gx + 34, y0 + 14);
      ctx.stroke();
    }
    if (state.player.hasTorch) {
      ctx.fillStyle = state.player.torchLit ? '#ff9d3c' : '#8a7a5a';
      ctx.beginPath();
      ctx.arc(gx + 58, y0 + 24, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('GEAR', gx + 8, y0 + 50);
  }
}

function drawItemIcon(ctx, item, x, y) {
  if (item === 'wood') {
    ctx.fillStyle = '#8a6b45';
    ctx.fillRect(x - 9, y - 4, 18, 8);
    ctx.fillStyle = '#a8845a';
    ctx.fillRect(x - 9, y - 4, 4, 8);
  } else if (item === 'stone') {
    ctx.fillStyle = '#9aa3ad';
    ctx.beginPath();
    ctx.moveTo(x - 9, y + 5);
    ctx.lineTo(x - 5, y - 7);
    ctx.lineTo(x + 6, y - 6);
    ctx.lineTo(x + 9, y + 5);
    ctx.closePath();
    ctx.fill();
  } else if (item === 'fiber') {
    ctx.strokeStyle = '#d8c95a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = -2; i <= 2; i += 1) {
      ctx.moveTo(x + i * 4, y + 6);
      ctx.lineTo(x + i * 5, y - 8);
    }
    ctx.stroke();
  } else if (item === 'berry') {
    ctx.fillStyle = '#e25b7a';
    for (const [dx, dy] of [[-5, 2], [4, -3], [5, 4], [-2, -5]]) {
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (item === 'meat') {
    ctx.fillStyle = '#c96a5e';
    ctx.beginPath();
    ctx.ellipse(x, y, 10, 6, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2e6d0';
    ctx.beginPath();
    ctx.arc(x + 9, y - 4, 3.4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#a8643c';
    ctx.beginPath();
    ctx.ellipse(x, y, 10, 6, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.arc(x, y - 2, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCrafting(state, ctx) {
  const x = VIEW_W - 268;
  const y = 14;
  panel(ctx, x, y, 252, 30 + RECIPES.length * 44 + 22);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('Craft  (keys 1–4)', x + 14, y + 22);
  RECIPES.forEach((r, i) => {
    const ry = y + 32 + i * 44;
    const ok = canAfford(state, r);
    ctx.fillStyle = ok ? '#fff' : 'rgba(255,255,255,0.45)';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(`[${r.key}] ${r.name}`, x + 14, ry + 12);
    ctx.fillStyle = ok ? '#9be28a' : 'rgba(255,255,255,0.4)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(costText(r), x + 14, ry + 28);
    if (r.id === 'cook' && !state.nearFire) {
      ctx.fillStyle = '#ff9d7a';
      ctx.fillText('needs campfire', x + 150, ry + 28);
    }
  });
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('E eat berry · Q eat cooked meal · T torch', x + 14, y + 30 + RECIPES.length * 44 + 8);
}

function drawControls(state, ctx) {
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('WASD / arrows move · Click to gather, chop or strike · P pause · R restart', 16, VIEW_H - 14);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const goal = state.day >= 5 ? 'Survive the last night!' : `Survive 5 nights — night ${Math.min(state.day, 5)} of 5`;
  ctx.fillText(goal, VIEW_W / 2, 26);
  ctx.textAlign = 'left';
}

function drawMessage(state, ctx) {
  if (!state.message || state.messageT <= 0) return;
  ctx.globalAlpha = Math.min(1, state.messageT);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(state.message, VIEW_W / 2, VIEW_H - 84);
  ctx.textAlign = 'left';
  ctx.globalAlpha = 1;
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(8,10,20,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Paused', VIEW_W / 2, VIEW_H / 2 - 10);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText('Press P to keep going', VIEW_W / 2, VIEW_H / 2 + 28);
  ctx.textAlign = 'left';
}

function drawTitle(state, ctx) {
  ctx.fillStyle = '#1d2b1a';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Painted dusk sky + hills behind the title.
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#2c3e57');
  g.addColorStop(0.55, '#7a5a44');
  g.addColorStop(1, '#1d2b1a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.arc(VIEW_W - 260, 150, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#16241a';
  ctx.beginPath();
  ctx.moveTo(0, 520);
  ctx.quadraticCurveTo(320, 420, 640, 500);
  ctx.quadraticCurveTo(960, 580, VIEW_W, 480);
  ctx.lineTo(VIEW_W, VIEW_H);
  ctx.lineTo(0, VIEW_H);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#0f1c12';
  ctx.beginPath();
  ctx.moveTo(0, 600);
  ctx.quadraticCurveTo(400, 520, 800, 590);
  ctx.quadraticCurveTo(1100, 640, VIEW_W, 580);
  ctx.lineTo(VIEW_W, VIEW_H);
  ctx.lineTo(0, VIEW_H);
  ctx.closePath();
  ctx.fill();
  // Campfire glow on the hill.
  const fg = ctx.createRadialGradient(300, 560, 0, 300, 560, 130);
  fg.addColorStop(0, 'rgba(255,157,60,0.75)');
  fg.addColorStop(1, 'rgba(255,157,60,0)');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.arc(300, 560, 130, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 76px system-ui, sans-serif';
  ctx.fillText('EMBERWILD', VIEW_W / 2, 200);
  ctx.fillStyle = '#fff';
  ctx.font = '21px system-ui, sans-serif';
  ctx.fillText('Gather by day. Build a fire. Outlast the night.', VIEW_W / 2, 246);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  const lines = [
    'WASD / arrows — move    ·    Click — gather, chop, strike',
    '1 Campfire   2 Torch   3 Spear   4 Cook meat    ·    E eat berry   Q eat meal',
    'Wolves hunt after dark and will not cross a campfire’s glow.',
    'Eat before hunger empties your health. Survive 5 nights to win.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 330 + i * 30));
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 22px system-ui, sans-serif';
  const pulse = 0.65 + Math.sin(state.time * 3) * 0.35;
  ctx.globalAlpha = pulse;
  ctx.fillText('Press ENTER or click to begin', VIEW_W / 2, 500);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

function drawEnd(state, ctx, won) {
  ctx.fillStyle = won ? 'rgba(20,40,22,0.82)' : 'rgba(24,10,10,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#ffe9a8' : '#ff9d7a';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText(won ? 'You survived Emberwild!' : 'The wild claims another…', VIEW_W / 2, 250);
  ctx.fillStyle = '#fff';
  ctx.font = '20px system-ui, sans-serif';
  const p = state.player.stats;
  ctx.fillText(
    won ? `Dawn of day 6 — five nights outlasted.` : `You fell on day ${state.day}, ${isNight(state.dayT) ? 'at night' : 'in daylight'}.`,
    VIEW_W / 2, 300,
  );
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(`Gathered ${p.gathered} resources · Built ${p.built} campfires · Drove off ${p.wolvesDriven} wolves`, VIEW_W / 2, 350);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Press R to try again', VIEW_W / 2, 420);
  ctx.textAlign = 'left';
}
