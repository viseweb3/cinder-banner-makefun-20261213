// Battle state: who stands where, whose turn it is, and the initiative
// order that the turn bar renders. Rules and AI mutate this object;
// the renderer only reads it.

import { BOARD, HEROES, FOES } from './config.js';
import { MAPS } from './maps.js';

let nextId = 1;

function makeUnit(kind, spec, team, x, y) {
  return {
    id: nextId++,
    kind,
    team,
    name: spec.name || spec.title,
    title: spec.title,
    glyph: spec.glyph,
    x, y,
    px: x, py: y, // pixel-space position for slide animation, in tiles
    hp: spec.hp, maxHp: spec.hp,
    move: spec.move, speed: spec.speed,
    power: spec.power, guard: spec.guard,
    range: spec.range.slice(),
    color: spec.color, dark: spec.dark, accent: spec.accent,
    ability: spec.ability || null,
    abilityText: spec.abilityText || '',
    blurb: spec.blurb || '',
    brain: spec.brain || null,
    moved: false, acted: false, cooldown: 0, chilled: 0,
    flash: 0, lungeX: 0, lungeY: 0, dead: false, deathT: 0,
  };
}

export function terrainAt(state, x, y) {
  if (x < 0 || y < 0 || x >= BOARD.cols || y >= BOARD.rows) return 'w';
  return state.rows[y][x];
}

export function unitAt(state, x, y) {
  return state.units.find((u) => !u.dead && u.x === x && u.y === y) || null;
}

export function living(state, team) {
  return state.units.filter((u) => !u.dead && (!team || u.team === team));
}

// Initiative: fastest acts first each round; heroes win ties so the player
// usually opens. The order is rebuilt every round from the living.
export function buildOrder(state) {
  return living(state)
    .slice()
    .sort((a, b) => (b.speed - a.speed)
      || ((a.team === 'hero' ? 0 : 1) - (b.team === 'hero' ? 0 : 1))
      || (a.id - b.id))
    .map((u) => u.id);
}

export function activeUnit(state) {
  const id = state.order[state.turnIndex];
  return state.units.find((u) => u.id === id) || null;
}

export function newBattle(mapIndex, carryHp) {
  const map = MAPS[mapIndex];
  nextId = 1;
  const units = [];
  HEROES.forEach((spec, i) => {
    const [x, y] = map.heroes[i];
    const unit = makeUnit(spec.id, spec, 'hero', x, y);
    if (carryHp && carryHp[spec.id] != null) {
      unit.hp = Math.max(1, Math.min(unit.maxHp, carryHp[spec.id] + 8));
    }
    units.push(unit);
  });
  for (const [kind, x, y] of map.foes) {
    units.push(makeUnit(kind, FOES[kind], 'foe', x, y));
  }
  const state = {
    mapIndex,
    mapName: map.name,
    intro: map.intro,
    rows: map.rows,
    units,
    round: 1,
    order: [],
    turnIndex: 0,
    phase: 'hero', // hero | foe | anim | over
    selected: null, // unit id shown in the panel
    hover: null, // {x, y} tile under the cursor
    cursor: { x: 1, y: 4 },
    reachable: new Map(), // "x,y" -> {cost, path}
    targets: [], // unit ids the active hero can strike right now
    forecast: null, // damage preview for the hovered target
    abilityArmed: false,
    banner: null, // {text, sub, t}
    log: [],
    particles: [],
    floaters: [],
    projectiles: [],
    shake: 0,
    result: null, // 'won-map' | 'won-game' | 'lost'
    stats: { dealt: 0, taken: 0, felled: 0, healed: 0 },
    time: 0,
  };
  state.order = buildOrder(state);
  return state;
}

export function logLine(state, text, tone = 'plain') {
  state.log.unshift({ text, tone });
  if (state.log.length > 7) state.log.pop();
}

export function heroHpCarry(state) {
  const carry = {};
  for (const u of state.units) if (u.team === 'hero') carry[u.kind] = u.dead ? 6 : u.hp;
  return carry;
}
