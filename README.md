# Emberwild

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Wanfeng1028/survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Wanfeng1028/survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A small original survival game, built for the make.fun best-survival-game bounty.

You are a hooded forager in **Emberwild**, a wild valley of pines, ponds and
wolves. Gather wood, stone, flax and berries by day. Build a campfire, light
a torch, craft a spear, cook the meat you hunt. When night falls the wolves
come out — and they will not cross a campfire's glow. Eat before hunger eats
your health. **Survive 5 nights to win.**

## How to play

- **WASD / arrow keys** — move
- **Click** — chop a tree, mine a rock, pick berries, strike a wolf or rabbit
- **1** Campfire (5 wood + 3 stone) · **2** Torch (2 wood + 1 fiber) ·
  **3** Spear (3 wood + 2 stone) · **4** Cook meat (needs a campfire nearby)
- **E** eat berries · **Q** eat a cooked meal · **T** light / douse your torch
- **P** pause · **R** restart

## Run it

No build step, no network. Serve the `game/` folder with any static server:

```sh
npx serve game
```

then open the address it prints in desktop Chrome. Or open `game/index.html`
through any static file server of your choice.

## What is in here

- `game/` — the whole game: `main.js` (loop and screens), `world.js`
  (terrain, ponds, day/night), `player.js` (movement, hunger, gathering),
  `creatures.js` (wolves and rabbits), `crafting.js` (recipes),
  `render.js` (canvas world, camera, night lighting), `hud.js` (health,
  hunger, inventory, crafting panel), `audio.js` (synthesized sound),
  `input.js` (keyboard and mouse), `rng.js` (seeded random).
- `screenshots/` — real renders of the game's own code (`?shot=day`,
  `?shot=night`, `?shot=build`, `?shot=threat`).
- `main.ts` — the make.fun hand-in program (Node 22, stdlib only).
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

All art and sound are drawn and synthesized by the code itself; the game
loads nothing from the network. Original work, MIT licensed.
