// Cinder Banner — game flow. Owns the screen state (title, battle, help,
// ending), the initiative turn loop, animation queue, and every player
// command. Rules live in rules.js, enemy brains in ai.js, drawing in
// render.js; this file only conducts.

import { BOARD } from './config.js';
import { newBattle, activeUnit, buildOrder, logLine, heroHpCarry, unitAt, living } from './state.js';
import {
  computeReachable, targetsFrom, forecast, resolveStrike, applyDamage,
  healUnit, battleOutcome, burst, floater, key, dist,
} from './rules.js';
import { planFoeTurn } from './ai.js';
import { drawBattle, drawTitle, drawHelp, drawEnding, BUTTONS } from './render.js';
import { attachInput } from './input.js';
import { sfx, startAmbience, toggleMute, isMuted } from './audio.js';
import { arrangeBattle, arrangeRange, arrangeVictory } from './shots.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

let screen = 'title'; // title | battle | help | ending
let helpFrom = 'title';
let state = newBattle(0);
let carryHp = null;
const ui = { muted: false };

// ----- animation queue: tasks run one at a time, then their callback -----
const queue = [];
let currentTask = null;
function enqueue(task, then) { queue.push({ task, then }); }
function busy() { return currentTask !== null || queue.length > 0; }

function waitTask(seconds) {
  let left = seconds;
  return (dt) => { left -= dt; return left <= 0; };
}

function moveTask(unit, path) {
  const steps = path.slice();
  let from = { x: unit.px, y: unit.py };
  let t = 0;
  return (dt) => {
    if (!steps.length) { unit.px = unit.x; unit.py = unit.y; return true; }
    t += dt * 4.6; // tiles per second
    const target = steps[0];
    unit.px = from.x + (target.x - from.x) * Math.min(1, t);
    unit.py = from.y + (target.y - from.y) * Math.min(1, t);
    if (t >= 1) {
      steps.shift();
      from = { x: target.x, y: target.y };
      t = 0;
      sfx.step();
      if (!steps.length) { unit.px = unit.x; unit.py = unit.y; return true; }
    }
    return false;
  };
}

function projectileTask(from, to, color, size) {
  const p = {
    x: from.x, y: from.y, color, size,
    vx: (to.x - from.x), vy: (to.y - from.y),
  };
  state.projectiles.push(p);
  let t = 0;
  return (dt) => {
    t += dt * 2.6;
    p.x = from.x + (to.x - from.x) * Math.min(1, t);
    p.y = from.y + (to.y - from.y) * Math.min(1, t)
      - Math.sin(Math.min(1, t) * Math.PI) * 0.45;
    if (t >= 1) {
      state.projectiles = state.projectiles.filter((q) => q !== p);
      return true;
    }
    return false;
  };
}

// ----- battle setup and turn loop -----

function banner(text, sub) {
  state.banner = { text, sub, t: 0 };
  sfx.banner();
}

function startMap(mapIndex, carry) {
  state = newBattle(mapIndex, carry);
  screen = 'battle';
  banner(state.mapName, state.intro);
  logLine(state, state.intro, 'plain');
  beginTurn();
}

function refreshOptions(unit) {
  state.reachable = unit.moved ? new Map() : computeReachable(state, unit);
  state.targets = unit.acted ? [] : targetsFrom(state, unit).map((u) => u.id);
  state.forecast = null;
  state.abilityArmed = false;
}

function beginTurn() {
  if (checkOutcome()) return;
  // Skip the fallen in the order.
  let guard = 0;
  while (guard++ < 40) {
    const unit = activeUnit(state);
    if (unit && !unit.dead) break;
    advanceIndex();
  }
  const unit = activeUnit(state);
  if (!unit) return;
  unit.moved = false;
  unit.acted = false;
  if (unit.cooldown > 0) unit.cooldown -= 1;
  state.selected = unit.id;
  state.cursor = { x: unit.x, y: unit.y };
  if (unit.team === 'hero') {
    state.phase = 'hero';
    refreshOptions(unit);
  } else {
    state.phase = 'foe';
    state.reachable = new Map();
    state.targets = [];
    state.forecast = null;
    enqueue(waitTask(0.55), () => foeActs(unit));
  }
}

function advanceIndex() {
  state.turnIndex += 1;
  if (state.turnIndex >= state.order.length) {
    state.turnIndex = 0;
    state.round += 1;
    state.order = buildOrder(state);
    logLine(state, `— Round ${state.round} —`, 'plain');
  }
}

function endTurn() {
  const unit = activeUnit(state);
  if (unit && unit.chilled > 0) unit.chilled -= 1;
  state.forecast = null;
  state.abilityArmed = false;
  advanceIndex();
  beginTurn();
}

function checkOutcome() {
  const outcome = battleOutcome(state);
  if (!outcome || state.result) return !!state.result;
  state.phase = 'over';
  if (outcome === 'lost') {
    state.result = 'lost';
    sfx.defeat();
  } else if (state.mapIndex >= 2) {
    state.result = 'won-game';
    sfx.victory();
  } else {
    state.result = 'won-map';
    sfx.victory();
  }
  enqueue(waitTask(1.15), () => { screen = 'ending'; });
  return true;
}

// ----- actions -----

function afterAction(unit) {
  if (checkOutcome()) return;
  if (unit.team === 'hero') {
    refreshOptions(unit);
    if (unit.moved && unit.acted) enqueue(waitTask(0.35), endTurn);
  }
}

function strikeSequence(attacker, target, opts = {}) {
  attacker.acted = true;
  state.phase = 'anim';
  state.forecast = null;
  const ranged = attacker.range[1] > 1;
  const color = attacker.kind === 'mage' ? '#ff9a4d'
    : attacker.kind === 'hexer' ? '#8fd0ff'
      : attacker.kind === 'spitter' ? '#a8e063' : '#ffe9b0';
  const resolve = () => {
    const report = resolveStrike(state, attacker, target, opts);
    if (report.hit) { sfx.hit(); if (target.dead) sfx.felled(); }
    else sfx.miss();
    enqueue(waitTask(0.5), () => {
      state.phase = attacker.team === 'hero' ? 'hero' : 'foe';
      afterAction(attacker);
      if (attacker.team === 'foe' && !state.result) endTurn();
    });
  };
  if (ranged) {
    if (attacker.kind === 'mage' || attacker.kind === 'hexer') sfx.fire();
    else sfx.shoot();
    enqueue(projectileTask(attacker, target, color, attacker.kind === 'mage' ? 8 : 5), resolve);
  } else {
    sfx.swing();
    enqueue(waitTask(0.22), resolve);
  }
}

function moveSequence(unit, cell) {
  unit.moved = true;
  const dest = cell.path[cell.path.length - 1];
  if (!dest) { afterAction(unit); return; }
  unit.x = dest.x;
  unit.y = dest.y;
  const wasPhase = state.phase;
  state.phase = 'anim';
  state.reachable = new Map();
  enqueue(moveTask(unit, cell.path), () => {
    state.phase = wasPhase;
    afterAction(unit);
  });
}

function foeActs(unit) {
  if (unit.dead || state.result) { endTurn(); return; }
  const plan = planFoeTurn(state, unit);
  const strike = () => {
    const target = plan.target && !plan.target.dead ? plan.target : null;
    if (target && targetsFrom(state, unit).some((u) => u.id === target.id)) {
      strikeSequence(unit, target);
    } else {
      enqueue(waitTask(0.3), endTurn);
    }
  };
  if (plan.path && plan.path.length) {
    const dest = plan.path[plan.path.length - 1];
    unit.x = dest.x;
    unit.y = dest.y;
    state.phase = 'anim';
    enqueue(moveTask(unit, plan.path), () => {
      state.phase = 'foe';
      strike();
    });
  } else {
    strike();
  }
}

// ----- hero abilities -----

function useAbility(unit) {
  if (unit.cooldown > 0 || unit.acted) { sfx.denied(); return; }
  if (unit.kind === 'blade') {
    const foes = living(state, 'foe').filter((f) => dist(f, unit) === 1);
    if (!foes.length) { sfx.denied(); logLine(state, 'Whirlwind needs an adjacent foe.', 'plain'); return; }
    unit.acted = true;
    unit.cooldown = 3;
    sfx.swing();
    burst(state, unit.x, unit.y, '#ffd27a', 30, 3.6);
    for (const foe of foes) applyDamage(state, foe, 8, 'Whirlwind');
    logLine(state, 'Sera whirlwinds through the press!', 'good');
    state.phase = 'anim';
    enqueue(waitTask(0.55), () => { state.phase = 'hero'; afterAction(unit); });
  } else if (unit.kind === 'mage') {
    const foes = living(state, 'foe').filter((f) => dist(f, unit) <= 3);
    if (!foes.length) { sfx.denied(); logLine(state, 'Frost Nova needs a foe within 3.', 'plain'); return; }
    unit.acted = true;
    unit.cooldown = 3;
    sfx.frost();
    burst(state, unit.x, unit.y, '#bfe9ff', 36, 4);
    for (const foe of foes) {
      foe.chilled = 2;
      applyDamage(state, foe, 5, 'Frost Nova');
      floater(state, foe.x, foe.y - 0.5, 'CHILLED', '#bfe9ff');
    }
    logLine(state, 'Ilsa calls the frost down. Foes slow.', 'good');
    state.phase = 'anim';
    enqueue(waitTask(0.55), () => { state.phase = 'hero'; afterAction(unit); });
  } else {
    // Archer Piercing Shot and Cleric Mend arm, then take a click target.
    state.abilityArmed = !state.abilityArmed;
    sfx.select();
    if (state.abilityArmed && unit.kind === 'cleric') {
      state.targets = living(state, 'hero')
        .filter((a) => dist(a, unit) <= 3 && a.hp < a.maxHp).map((a) => a.id);
      logLine(state, 'Mend armed — click a wounded ally.', 'plain');
    } else if (state.abilityArmed) {
      logLine(state, 'Piercing Shot armed — click a foe in range.', 'plain');
    } else {
      refreshOptions(unit);
    }
  }
}

// ----- player commands -----

function tileFromPixel(px, py) {
  const x = Math.floor((px - BOARD.x) / BOARD.tile);
  const y = Math.floor((py - BOARD.y) / BOARD.tile);
  if (x < 0 || y < 0 || x >= BOARD.cols || y >= BOARD.rows) return null;
  return { x, y };
}

function inButton(btn, px, py) {
  return px >= btn.x && px <= btn.x + btn.w && py >= btn.y && py <= btn.y + btn.h;
}

function clickTile(tile) {
  const unit = activeUnit(state);
  if (!unit || unit.team !== 'hero' || state.phase !== 'hero' || busy()) return;
  const clicked = unitAt(state, tile.x, tile.y);

  if (state.abilityArmed && clicked && state.targets.includes(clicked.id)) {
    unit.cooldown = 3;
    state.abilityArmed = false;
    if (unit.kind === 'cleric') {
      unit.acted = true;
      sfx.heal();
      healUnit(state, unit, clicked, 14);
      state.phase = 'anim';
      enqueue(waitTask(0.5), () => { state.phase = 'hero'; afterAction(unit); });
    } else {
      strikeSequence(unit, clicked, { ignoreCover: true, bonus: 5 });
    }
    return;
  }

  if (clicked && clicked.team === 'foe' && state.targets.includes(clicked.id) && !unit.acted) {
    strikeSequence(unit, clicked);
    return;
  }
  if (!unit.moved && state.reachable.has(key(tile.x, tile.y))
      && !(tile.x === unit.x && tile.y === unit.y)) {
    sfx.select();
    moveSequence(unit, state.reachable.get(key(tile.x, tile.y)));
    return;
  }
  if (clicked) {
    state.selected = clicked.id;
    sfx.select();
  }
}

function updateForecast(tile) {
  state.forecast = null;
  const unit = activeUnit(state);
  if (!tile || !unit || unit.team !== 'hero' || state.phase !== 'hero' || unit.acted) return;
  const hovered = unitAt(state, tile.x, tile.y);
  if (hovered && hovered.team === 'foe' && state.targets.includes(hovered.id)) {
    const opts = state.abilityArmed && unit.kind === 'archer'
      ? { ignoreCover: true, bonus: 5 } : {};
    state.forecast = forecast(state, unit, hovered, opts);
    state.selected = unit.id;
  } else if (hovered) {
    state.selected = hovered.id;
  }
}

function onHover(px, py) {
  if (screen !== 'battle') return;
  const tile = px < 0 ? null : tileFromPixel(px, py);
  state.hover = tile;
  if (tile) state.cursor = tile;
  updateForecast(tile);
}

function onClick(px, py) {
  startAmbience();
  if (screen === 'help') { screen = helpFrom; return; }
  if (screen === 'title') {
    if (inButton(BUTTONS.start, px, py)) { carryHp = null; startMap(0, null); }
    return;
  }
  if (screen === 'ending') {
    if (!inButton(BUTTONS.again, px, py)) return;
    if (state.result === 'won-map') {
      carryHp = heroHpCarry(state);
      startMap(state.mapIndex + 1, carryHp);
    } else if (state.result === 'lost') {
      startMap(state.mapIndex, carryHp);
    } else {
      carryHp = null;
      startMap(0, null);
    }
    return;
  }
  // battle
  const unit = activeUnit(state);
  if (inButton(BUTTONS.endTurn, px, py)) {
    if (state.phase === 'hero' && unit && unit.team === 'hero' && !busy()) {
      sfx.select();
      endTurn();
    }
    return;
  }
  if (inButton(BUTTONS.ability, px, py)) {
    if (state.phase === 'hero' && unit && unit.team === 'hero' && !busy()) useAbility(unit);
    return;
  }
  const tile = tileFromPixel(px, py);
  if (tile) clickTile(tile);
}

function onKey(k) {
  startAmbience();
  const keyName = k.length === 1 ? k.toLowerCase() : k;
  if (keyName === 'm') { ui.muted = toggleMute(); return; }
  if (keyName === 'h') {
    if (screen === 'help') screen = helpFrom;
    else { helpFrom = screen; screen = 'help'; }
    return;
  }
  if (screen === 'title') {
    if (k === 'Enter' || k === ' ') { carryHp = null; startMap(0, null); }
    return;
  }
  if (screen === 'ending') {
    if (k === 'Enter' || k === ' ') onClick(BUTTONS.again.x + 4, BUTTONS.again.y + 4);
    return;
  }
  if (screen !== 'battle') return;
  const unit = activeUnit(state);
  const cursor = state.cursor;
  if (k === 'ArrowLeft' || keyName === 'a') cursor.x = Math.max(0, cursor.x - 1);
  else if (k === 'ArrowRight' || keyName === 'd') cursor.x = Math.min(BOARD.cols - 1, cursor.x + 1);
  else if (k === 'ArrowUp' || keyName === 'w') cursor.y = Math.max(0, cursor.y - 1);
  else if (k === 'ArrowDown' || keyName === 's') cursor.y = Math.min(BOARD.rows - 1, cursor.y + 1);
  else if (k === 'Enter') { state.hover = { ...cursor }; clickTile({ ...cursor }); return; }
  else if (k === ' ') {
    if (state.phase === 'hero' && unit && unit.team === 'hero' && !busy()) endTurn();
    return;
  } else if (keyName === 'q') {
    if (state.phase === 'hero' && unit && unit.team === 'hero' && !busy()) useAbility(unit);
    return;
  } else if (k === 'Tab') {
    const ids = state.order.filter((id) => {
      const u = state.units.find((v) => v.id === id);
      return u && !u.dead;
    });
    const at = ids.indexOf(state.selected);
    state.selected = ids[(at + 1) % ids.length];
    return;
  } else if (keyName === 'r') { startMap(state.mapIndex, carryHp); return; }
  else if (k === 'Escape') {
    if (state.abilityArmed && unit) refreshOptions(unit);
    return;
  } else return;
  state.hover = { ...cursor };
  updateForecast(state.hover);
}

// ----- frame loop -----

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) {
    state.time += dt;
    if (state.banner) state.banner.t += dt;
    state.shake = Math.max(0, state.shake - dt * 14);
    for (const unit of state.units) {
      unit.flash = Math.max(0, unit.flash - dt * 3.2);
      unit.lungeX *= Math.pow(0.001, dt);
      unit.lungeY *= Math.pow(0.001, dt);
      if (unit.dead) unit.deathT += dt;
    }
    state.particles = state.particles.filter((p) => {
      p.age += dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 3.2 * dt;
      return p.age < p.life;
    });
    state.floaters = state.floaters.filter((f) => { f.age += dt; return f.age < 1.25; });

    if (!currentTask && queue.length) currentTask = queue.shift();
    if (currentTask && currentTask.task(dt)) {
      const done = currentTask;
      currentTask = null;
      if (done.then) done.then();
    }
  }

  if (screen === 'title') drawTitle(ctx, state, ui);
  else if (screen === 'help') { drawBattle(ctx, state, ui); drawHelp(ctx, state); }
  else if (screen === 'ending') drawEnding(ctx, state, ui);
  else drawBattle(ctx, state, ui);
  requestAnimationFrame(frame);
}

// ----- boot, including deterministic screenshot scenes -----

if (shot === 'battle') {
  state = arrangeBattle(newBattle(0));
  screen = 'battle';
} else if (shot === 'range') {
  state = arrangeRange(newBattle(2));
  screen = 'battle';
} else if (shot === 'victory') {
  state = arrangeVictory(newBattle(2));
  screen = 'ending';
} else if (shot === 'title') {
  state = arrangeBattle(newBattle(0));
  state.banner = null;
  screen = 'title';
} else {
  state = newBattle(0);
  screen = 'title';
}
ui.muted = isMuted();
attachInput(canvas, { onHover, onClick, onKey });
requestAnimationFrame(frame);
