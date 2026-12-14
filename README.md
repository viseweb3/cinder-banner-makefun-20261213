# Cinder Banner

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/viseweb3/cinder-banner-makefun-20261213/rank.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/viseweb3/cinder-banner-makefun-20261213/reward.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics campaign in the browser: four sworn companions
carry the last free valley's banner through ash and ruin across three maps,
ending with the Ash Warlord himself.

## How it plays

- **Initiative turns** — every unit acts in speed order, shown on the
  turn-order bar at the top. On a hero's turn: move, then strike (or strike,
  then move).
- **Four classes** — Sera the Banner Blade (Whirlwind), Tovin the Ash Archer
  (Piercing Shot), Ilsa the Ember Mage (splashing fire, Frost Nova), Maro the
  Dawn Cleric (Mend). Specials run on a 3-turn cooldown.
- **Terrain is the plan** — Cinderwood and Broken Ruins give cover
  (+defense, +evasion), Ember Hills extend ranged reach and power, Siltwater
  is impassable so bridges become chokepoints.
- **Honest forecasts** — hovering a foe shows exact damage, hit chance,
  cover, hill bonus, splash and lethality before you commit. Misses say why.
- **Enemy brains** — brutes charge, spitters keep their distance, hexers take
  cover and focus the wounded and the healer.
- **Three maps** — The Burnt Ford, Ruins of Saint Vael, and The Warlord's Ash
  Court, with HP carrying over (wounded tended, +8) between maps.
- Synthesized WebAudio sound, particles, projectiles, floating combat text,
  title / help / victory / defeat screens. No assets, no network.

Controls: click blue tiles to move, click red-ringed foes to attack,
**Q** ability, **Space** end turn, arrows/WASD + Enter, **Tab** inspect,
**H** help, **M** mute, **R** restart map.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

Or serve `game/` with any static file server. `game/index.html` is fully
self-contained: plain canvas JavaScript split by job (`config`, `maps`,
`state`, `rules`, `ai`, `render`, `input`, `audio`, `shots`, `main`).

Screenshot scenes: `?shot=battle`, `?shot=range`, `?shot=title`,
`?shot=victory`.

Entered in the make.fun bounty
[best-turn-based-tactics-game-20261213-1600](https://make.fun/c/best-turn-based-tactics-game-20261213-1600).
MIT licensed — see `LICENSE`.
