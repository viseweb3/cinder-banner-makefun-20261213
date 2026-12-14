// The tactics rules: movement reach (Dijkstra over terrain costs),
// attack ranges, the damage forecast the player sees before committing,
// and resolving strikes, abilities and deaths.

import { BOARD, TERRAIN } from './config.js';
import { terrainAt, unitAt, living, logLine } from './state.js';

export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function moveBudget(unit) {
  return Math.max(1, unit.move - (unit.chilled > 0 ? 2 : 0));
}

// Every tile the unit can end its move on, with the cheapest path to it.
// Allies can be passed through, foes block, nobody may share a tile.
export function computeReachable(state, unit) {
  const budget = moveBudget(unit);
  const best = new Map();
  const queue = [{ x: unit.x, y: unit.y, cost: 0, path: [] }];
  best.set(key(unit.x, unit.y), { cost: 0, path: [] });
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= BOARD.cols || ny >= BOARD.rows) continue;
      const step = TERRAIN[terrainAt(state, nx, ny)].cost;
      if (!isFinite(step)) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.team !== unit.team) continue;
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const k = key(nx, ny);
      if (best.has(k) && best.get(k).cost <= cost) continue;
      const path = cur.path.concat([{ x: nx, y: ny }]);
      best.set(k, { cost, path });
      queue.push({ x: nx, y: ny, cost, path });
    }
  }
  // Standing tiles of other units are pass-through only, never destinations.
  for (const [k] of [...best]) {
    const [x, y] = k.split(',').map(Number);
    const occupant = unitAt(state, x, y);
    if (occupant && occupant.id !== unit.id) best.delete(k);
  }
  return best;
}

export function effectiveRange(state, unit) {
  const [lo, hi] = unit.range;
  const onHill = terrainAt(state, unit.x, unit.y) === 'h';
  return [lo, hi + (onHill && hi > 1 ? 1 : 0)];
}

export function inRange(state, attacker, target) {
  const [lo, hi] = effectiveRange(state, attacker);
  const d = dist(attacker, target);
  return d >= lo && d <= hi;
}

export function targetsFrom(state, unit, atX = unit.x, atY = unit.y) {
  const ghost = { ...unit, x: atX, y: atY };
  return living(state, unit.team === 'hero' ? 'foe' : 'hero')
    .filter((t) => inRange(state, ghost, t));
}

// The honest preview: exactly the numbers resolution will roll against.
export function forecast(state, attacker, target, opts = {}) {
  const ground = TERRAIN[terrainAt(state, target.x, target.y)];
  const hillBonus = terrainAt(state, attacker.x, attacker.y) === 'h'
    && attacker.range[1] > 1 ? 2 : 0;
  const cover = opts.ignoreCover ? 0 : ground.defense;
  const evade = opts.ignoreCover ? 0 : ground.evade;
  const power = attacker.power + hillBonus + (opts.bonus || 0);
  const damage = Math.max(1, power - target.guard - cover);
  const hitChance = Math.max(55, Math.min(100, 92 - evade
    + (attacker.range[1] === 1 ? 8 : 0)));
  const splash = attacker.kind === 'mage'
    ? living(state, target.team).filter((u) => u.id !== target.id && dist(u, target) === 1)
    : [];
  return {
    attacker, target, damage, hitChance, cover, hillBonus,
    groundName: ground.name, lethal: damage >= target.hp,
    splash, splashDamage: Math.ceil(damage / 2),
  };
}

export function burst(state, x, y, color, count = 14, speed = 2.4) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = (0.4 + Math.random()) * speed;
    state.particles.push({
      x: x + 0.5, y: y + 0.5,
      vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 1.2,
      life: 0.55 + Math.random() * 0.4, age: 0, color,
      size: 2 + Math.random() * 3,
    });
  }
}

export function floater(state, x, y, text, color) {
  state.floaters.push({ x: x + 0.5, y: y + 0.15, text, color, age: 0 });
}

export function applyDamage(state, target, amount, sourceName) {
  target.hp -= amount;
  target.flash = 1;
  burst(state, target.x, target.y, target.team === 'hero' ? '#ffd27a' : '#ff8a5c', 12);
  floater(state, target.x, target.y, '-' + amount, '#ffe9b0');
  if (target.team === 'foe') state.stats.dealt += amount;
  else state.stats.taken += amount;
  if (target.hp <= 0 && !target.dead) {
    target.hp = 0;
    target.dead = true;
    target.deathT = 0;
    burst(state, target.x, target.y, '#ffffff', 26, 3.4);
    floater(state, target.x, target.y - 0.4, 'FELLED', '#ffffff');
    if (target.team === 'foe') state.stats.felled += 1;
    logLine(state, `${target.name} is felled${sourceName ? ' by ' + sourceName : ''}.`,
      target.team === 'foe' ? 'good' : 'bad');
  }
}

// Resolve one strike. Returns a short report for the log and banner.
export function resolveStrike(state, attacker, target, opts = {}) {
  const f = forecast(state, attacker, target, opts);
  const roll = Math.random() * 100;
  attacker.lungeX = Math.sign(target.x - attacker.x) * 0.22;
  attacker.lungeY = Math.sign(target.y - attacker.y) * 0.22;
  if (roll > f.hitChance) {
    floater(state, target.x, target.y, 'MISS', '#cfd8e3');
    logLine(state, `${attacker.name} misses ${target.name} — ${f.groundName.toLowerCase()} cover.`,
      'plain');
    return { hit: false, forecast: f };
  }
  applyDamage(state, target, f.damage, attacker.name);
  logLine(state, `${attacker.name} hits ${target.name} for ${f.damage}.`,
    attacker.team === 'hero' ? 'good' : 'bad');
  for (const near of f.splash) {
    if (!near.dead) applyDamage(state, near, f.splashDamage, 'splashing fire');
  }
  if (f.splash.length) logLine(state, 'Ember fire splashes the neighbours.', 'plain');
  state.shake = Math.max(state.shake, f.lethal ? 5 : 2.5);
  return { hit: true, forecast: f };
}

export function healUnit(state, healer, target, amount) {
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  state.stats.healed += healed;
  burst(state, target.x, target.y, '#9fe8a8', 16, 1.6);
  floater(state, target.x, target.y, '+' + healed, '#b6ffc2');
  logLine(state, `${healer.name} mends ${target.name} for ${healed}.`, 'good');
  return healed;
}

export function battleOutcome(state) {
  if (living(state, 'foe').length === 0) return 'won';
  if (living(state, 'hero').length === 0) return 'lost';
  return null;
}
