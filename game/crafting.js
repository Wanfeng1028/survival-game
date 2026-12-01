// Crafting in Emberwild: gathering only matters because it answers a danger.
// Every recipe spends one resource to save another — wood for warmth, stone
// for a spear, a night by the fire for a real meal.
import { nearestCampfire } from './world.js';
import { addFloat, burst, labelFor } from './player.js';

export const RECIPES = [
  { id: 'campfire', key: '1', name: 'Campfire', costs: { wood: 5, stone: 3 }, desc: 'Light, warmth, healing. Wolves keep their distance.' },
  { id: 'torch', key: '2', name: 'Torch', costs: { wood: 2, fiber: 1 }, desc: 'Carry light into the dark. Press T to light it.' },
  { id: 'spear', key: '3', name: 'Spear', costs: { wood: 3, stone: 2 }, desc: 'Long reach, hard hits. Click a wolf to strike.' },
  { id: 'cook', key: '4', name: 'Cook Meat', costs: { meat: 1 }, desc: 'Needs a campfire nearby. Raw meat hurts; cooked meat heals.' },
];

export function canAfford(state, recipe) {
  const inv = state.player.inv;
  for (const [item, n] of Object.entries(recipe.costs)) {
    if ((inv[item] || 0) < n) return false;
  }
  if (recipe.id === 'spear' && state.player.hasSpear) return false;
  if (recipe.id === 'cook' && !nearestCampfire(state.world, state.player.x, state.player.y, 170)) return false;
  return true;
}

export function craft(state, id) {
  const recipe = RECIPES.find((r) => r.id === id);
  if (!recipe || !canAfford(state, recipe)) return false;
  const p = state.player;
  for (const [item, n] of Object.entries(recipe.costs)) p.inv[item] -= n;
  if (id === 'campfire') {
    const fx = p.x + p.facing * 70;
    const fy = p.y + 46;
    state.world.campfires.push({ x: fx, y: fy, born: state.time });
    p.stats.built += 1;
    burst(state, fx, fy, '#ff9d3c', 16);
    addFloat(state, fx, fy - 40, 'Campfire built!', '#ffb347');
    state.message = 'The fire catches. Wolves will not cross its glow.';
  } else if (id === 'torch') {
    p.hasTorch = true;
    p.torchLit = true;
    addFloat(state, p.x, p.y - 34, 'Torch lit', '#ffe9a8');
  } else if (id === 'spear') {
    p.hasSpear = true;
    addFloat(state, p.x, p.y - 34, 'Spear crafted', '#ffe9a8');
    state.message = 'Spear ready — click a wolf to strike from farther away.';
  } else if (id === 'cook') {
    p.inv.cooked += 1;
    addFloat(state, p.x, p.y - 34, '+1 Cooked Meat', '#9be28a');
  }
  state.sfx.craft();
  return true;
}

export function costText(recipe) {
  return Object.entries(recipe.costs)
    .map(([item, n]) => `${n} ${labelFor(item)}`)
    .join(' + ');
}

export function toggleTorch(state) {
  const p = state.player;
  if (!p.hasTorch) return;
  p.torchLit = !p.torchLit;
  state.sfx.click();
}
