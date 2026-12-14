// Deterministic screenshot scenes (?shot=battle|range|title|victory).
// Each arranges a real mid-game position — units placed, damage taken,
// log written, forecast open — so the cover shows the actual game at
// its most complete: grid, move and range overlays, turn order, foes.

import { logLine } from './state.js';
import { computeReachable, forecast, burst } from './rules.js';

function place(state, name, x, y, hp) {
  const unit = state.units.find((u) => u.name === name)
    || state.units.find((u) => u.title === name);
  if (!unit) return null;
  unit.x = x; unit.y = y; unit.px = x; unit.py = y;
  if (hp != null) unit.hp = hp;
  return unit;
}

function foeAt(state, index, x, y, hp) {
  const foes = state.units.filter((u) => u.team === 'foe');
  const unit = foes[index];
  if (!unit) return null;
  unit.x = x; unit.y = y; unit.px = x; unit.py = y;
  if (hp != null) unit.hp = hp;
  return unit;
}

function setActive(state, unit) {
  state.order = [unit.id, ...state.order.filter((id) => id !== unit.id)];
  state.turnIndex = 0;
  state.phase = 'hero';
  state.selected = unit.id;
  state.reachable = computeReachable(state, unit);
}

export function arrangeBattle(state) {
  // Map 1 mid-fight at the bridge: Sera holds the crossing, Tovin is
  // active with move tiles lit and a forecast open on the brute.
  place(state, 'Sera', 6, 4, 29);
  const tovin = place(state, 'Tovin', 5, 3, 26);
  place(state, 'Ilsa', 3, 5, 19);
  place(state, 'Maro', 4, 5, 28);
  const brute = foeAt(state, 2, 8, 4, 21);
  foeAt(state, 0, 8, 3, 14);
  foeAt(state, 1, 9, 5, 22);
  foeAt(state, 3, 10, 2, 20);
  foeAt(state, 4, 8, 6, 9);
  state.round = 3;
  setActive(state, tovin);
  state.targets = [brute.id];
  state.hover = { x: brute.x, y: brute.y };
  state.cursor = { x: brute.x, y: brute.y };
  state.forecast = forecast(state, tovin, brute);
  state.selected = tovin.id;
  logLine(state, 'Sera hits Cinder Brute for 9.', 'good');
  logLine(state, 'Soot Prowler hits Sera for 5.', 'bad');
  logLine(state, 'Ilsa hits Soot Prowler for 11. Splash!', 'good');
  logLine(state, 'Maro mends Ilsa for 8.', 'good');
  burst(state, 8, 3, '#ff9a4d', 10, 1.8);
  state.time = 2.35;
  return state;
}

export function arrangeRange(state) {
  // Map 3: Ilsa at the bridgehead with her full move + splash range showing,
  // forecast open on a hexer packed against its allies.
  place(state, 'Sera', 5, 4, 31);
  place(state, 'Tovin', 4, 2, 22);
  const ilsa = place(state, 'Ilsa', 6, 4, 23);
  place(state, 'Maro', 4, 6, 25);
  foeAt(state, 0, 10, 4, 38); // warlord
  foeAt(state, 1, 9, 3, 24);
  const hexer = foeAt(state, 2, 9, 4, 19);
  foeAt(state, 3, 11, 6, 19);
  foeAt(state, 4, 7, 2, 12);
  foeAt(state, 5, 9, 7, 15);
  state.round = 2;
  setActive(state, ilsa);
  state.targets = state.units
    .filter((u) => u.team === 'foe' && Math.abs(u.x - ilsa.x) + Math.abs(u.y - ilsa.y) <= 3
      && Math.abs(u.x - ilsa.x) + Math.abs(u.y - ilsa.y) >= 2)
    .map((u) => u.id);
  state.hover = { x: hexer.x, y: hexer.y };
  state.cursor = { x: hexer.x, y: hexer.y };
  state.forecast = forecast(state, ilsa, hexer);
  state.selected = ilsa.id;
  logLine(state, 'Tovin hits Soot Prowler for 10.', 'good');
  logLine(state, 'Ash Hexer hits Sera for 7.', 'bad');
  logLine(state, 'Round 2 — Ilsa to act.', 'plain');
  state.time = 4.1;
  return state;
}

export function arrangeVictory(state) {
  place(state, 'Sera', 9, 4, 24);
  place(state, 'Tovin', 8, 3, 18);
  place(state, 'Ilsa', 8, 5, 15);
  place(state, 'Maro', 9, 6, 28);
  for (const foe of state.units.filter((u) => u.team === 'foe')) {
    foe.hp = 0; foe.dead = true; foe.deathT = 2;
  }
  state.round = 7;
  state.result = 'won-game';
  state.stats = { dealt: 214, taken: 96, felled: 20, healed: 58 };
  state.time = 3.2;
  return state;
}
