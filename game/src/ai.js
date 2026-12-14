// Enemy brains. Each foe scores every tile it can reach by the best strike
// it could make from there, how exposed that tile leaves it, and how close
// it ends to the heroes — then takes the best. Brutes charge, spitters keep
// their distance, hexers prefer cover and wounded targets.

import { TERRAIN } from './config.js';
import { terrainAt, living } from './state.js';
import { computeReachable, forecast, targetsFrom, dist } from './rules.js';

function tileSafety(state, unit, x, y) {
  const ground = TERRAIN[terrainAt(state, x, y)];
  let safety = ground.defense * 2.2 + ground.evade * 0.06;
  if (terrainAt(state, x, y) === 'h' && unit.range[1] > 1) safety += 3;
  // Standing where three heroes can hit you next round is a bad plan.
  for (const hero of living(state, 'hero')) {
    const d = Math.abs(hero.x - x) + Math.abs(hero.y - y);
    if (d <= hero.move + hero.range[1]) safety -= 1.6;
    if (d === 1 && unit.range[1] > 1) safety -= 4; // ranged unit cornered
  }
  return safety;
}

function strikeValue(state, unit, x, y, target) {
  const ghost = { ...unit, x, y };
  const f = forecast(state, ghost, target);
  let value = f.damage * (f.hitChance / 100) * 2.4;
  if (f.lethal) value += 15; // finishing a hero is worth a lot
  if (target.hp <= target.maxHp * 0.4) value += 4; // focus the wounded
  if (target.kind === 'cleric') value += 1.5; // the healer is a prize
  if (target.kind === 'mage') value += 2;
  value += f.splash.length * 4;
  return value;
}

// Returns { path, target } — where to walk (possibly nowhere) and who to hit.
export function planFoeTurn(state, unit) {
  const heroes = living(state, 'hero');
  if (!heroes.length) return { path: [], target: null };
  const reachable = computeReachable(state, unit);
  let best = null;

  for (const [k, cell] of reachable) {
    const [x, y] = k.split(',').map(Number);
    const nearest = Math.min(...heroes.map((h) => Math.abs(h.x - x) + Math.abs(h.y - y)));
    let score = tileSafety(state, unit, x, y) - cell.cost * 0.15;
    // Brains differ in how hungrily they close the distance.
    if (unit.brain === 'charge') score -= nearest * 2.6;
    else if (unit.brain === 'skirmish') score -= Math.abs(nearest - 3) * 2.2;
    else score -= Math.abs(nearest - 3) * 1.6; // hexer

    let target = null;
    let targetValue = 0;
    for (const hero of targetsFrom(state, unit, x, y)) {
      const v = strikeValue(state, unit, x, y, hero);
      if (v > targetValue) { targetValue = v; target = hero; }
    }
    score += targetValue;
    if (!best || score > best.score) best = { score, path: cell.path, target, x, y };
  }
  return best || { path: [], target: null };
}
