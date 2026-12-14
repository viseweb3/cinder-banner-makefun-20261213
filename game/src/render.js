// Canvas renderer: the battlefield, terrain, unit silhouettes, range
// overlays, the turn-order bar, side panel with damage forecast, and the
// title / help / victory screens. Reads state, never mutates rules.

import { VIEW, BOARD, PANEL_X, TERRAIN, HELP_LINES, STORY } from './config.js';
import { hash2, clamp } from './rng.js';
import { terrainAt, activeUnit, living } from './state.js';
import { key, effectiveRange } from './rules.js';

export const BUTTONS = {
  ability: { x: PANEL_X + 20, y: 352, w: 368, h: 44, label: 'ABILITY' },
  endTurn: { x: PANEL_X + 20, y: 406, w: 368, h: 48, label: 'END TURN  (Space)' },
  start: { x: 490, y: 520, w: 300, h: 58, label: 'RAISE THE BANNER' },
  again: { x: 490, y: 540, w: 300, h: 56, label: 'PLAY AGAIN' },
};

const INK = '#f5ead2';
const DIM = '#b8a888';
const GOLD = '#e8b34b';

export function tileCenter(x, y) {
  return {
    cx: BOARD.x + (x + 0.5) * BOARD.tile,
    cy: BOARD.y + (y + 0.5) * BOARD.tile,
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = '600') {
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function backdrop(ctx, time) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  g.addColorStop(0, '#241a12');
  g.addColorStop(0.55, '#1a130e');
  g.addColorStop(1, '#120d0a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Drifting embers over the whole scene.
  for (let i = 0; i < 42; i++) {
    const seed = hash2(i, 7);
    const ex = (seed * VIEW.width + time * (6 + seed * 14)) % VIEW.width;
    const ey = VIEW.height - ((hash2(i, 13) * VIEW.height + time * (10 + seed * 22)) % VIEW.height);
    ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(time * 2 + i));
    ctx.fillStyle = i % 3 ? '#ffb35c' : '#ff7a3c';
    ctx.beginPath();
    ctx.arc(ex, ey, 1.4 + seed * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------- terrain ----------

const TILE_COLORS = {
  '.': ['#6d5b3a', '#75633f'], r: ['#8a764f', '#937f55'],
  f: ['#44582e', '#4c6334'], h: ['#7d6440', '#876e47'],
  u: ['#5d5a52', '#66635b'], w: ['#2e5a6e', '#35687e'],
  b: ['#7a6a52', '#84745a'],
};

function drawTile(ctx, state, x, y) {
  const t = terrainAt(state, x, y);
  const px = BOARD.x + x * BOARD.tile;
  const py = BOARD.y + y * BOARD.tile;
  const s = BOARD.tile;
  ctx.fillStyle = TILE_COLORS[t][(x + y) % 2];
  ctx.fillRect(px, py, s, s);
  // Deterministic speckle so ground never looks flat.
  for (let i = 0; i < 7; i++) {
    const sx = px + 5 + hash2(x * 9 + i, y * 7) * (s - 10);
    const sy = py + 5 + hash2(x * 5, y * 11 + i) * (s - 10);
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = hash2(i, x + y) > 0.5 ? '#000000' : '#fff2d0';
    ctx.fillRect(sx, sy, 3, 2);
  }
  ctx.globalAlpha = 1;
  const cx = px + s / 2, cy = py + s / 2;

  if (t === 'f') {
    for (const [ox, oy, r] of [[-14, 8, 15], [12, 10, 17], [0, -12, 19], [-2, 14, 13]]) {
      ctx.fillStyle = '#2e4420';
      ctx.beginPath(); ctx.arc(cx + ox, cy + oy + 3, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3f6030';
      ctx.beginPath(); ctx.arc(cx + ox, cy + oy, r - 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#59803f';
      ctx.beginPath(); ctx.arc(cx + ox - 4, cy + oy - 5, r * 0.45, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#ff9a4d';
    ctx.beginPath(); ctx.arc(cx + 8, cy - 16, 2.4, 0, Math.PI * 2); ctx.fill();
  } else if (t === 'h') {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.moveTo(px + 6, py + s - 8); ctx.lineTo(cx, py + 10); ctx.lineTo(px + s - 6, py + s - 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#9a7c50';
    ctx.beginPath();
    ctx.moveTo(px + 12, py + s - 10); ctx.lineTo(cx, py + 14); ctx.lineTo(px + s - 12, py + s - 10);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8d9b0';
    ctx.beginPath();
    ctx.moveTo(cx - 8, py + 24); ctx.lineTo(cx, py + 14); ctx.lineTo(cx + 8, py + 24);
    ctx.lineTo(cx + 3, py + 28); ctx.lineTo(cx - 3, py + 27);
    ctx.closePath(); ctx.fill();
  } else if (t === 'u') {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(px + 8, py + s - 14, s - 16, 6);
    for (const [ox, hgt] of [[-18, 34], [2, 44], [20, 26]]) {
      ctx.fillStyle = '#8d897e';
      ctx.fillRect(cx + ox - 6, py + s - 12 - hgt, 12, hgt);
      ctx.fillStyle = '#a8a398';
      ctx.fillRect(cx + ox - 8, py + s - 16 - hgt, 16, 6);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(cx + ox + 2, py + s - 12 - hgt, 4, hgt);
    }
  } else if (t === 'w') {
    ctx.strokeStyle = 'rgba(190,230,245,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 18 + Math.sin(state.time * 2 + x + i) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 8, wy);
      ctx.quadraticCurveTo(px + s / 2, wy - 5, px + s - 8, wy);
      ctx.stroke();
    }
  } else if (t === 'b') {
    ctx.fillStyle = '#6b5638';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 3, py + 6 + i * 15, s - 6, 11);
    ctx.fillStyle = '#8a6f47';
    ctx.fillRect(px, py + 2, s, 5);
    ctx.fillRect(px, py + s - 7, s, 5);
  } else if (t === 'r') {
    ctx.fillStyle = 'rgba(60,45,25,0.35)';
    ctx.fillRect(px, cy - 3, s, 2);
    ctx.fillRect(px, cy + 5, s, 2);
  }
  ctx.strokeStyle = 'rgba(20,14,8,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, s - 1, s - 1);
}

// ---------- units ----------

function drawGlyph(ctx, unit, cx, cy, s) {
  ctx.lineCap = 'round';
  const a = unit.accent;
  if (unit.glyph === 'sword') {
    ctx.fillStyle = '#c8ccd4'; // shield
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.42, cy - s * 0.1); ctx.lineTo(cx - s * 0.12, cy - s * 0.16);
    ctx.lineTo(cx - s * 0.14, cy + s * 0.34); ctx.lineTo(cx - s * 0.28, cy + s * 0.48);
    ctx.lineTo(cx - s * 0.42, cy + s * 0.32); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#f4f6fa'; ctx.lineWidth = 4; // blade
    ctx.beginPath(); ctx.moveTo(cx + s * 0.2, cy + s * 0.3); ctx.lineTo(cx + s * 0.48, cy - s * 0.42); ctx.stroke();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx + s * 0.12, cy + s * 0.18); ctx.lineTo(cx + s * 0.3, cy + s * 0.34); ctx.stroke();
  } else if (unit.glyph === 'bow') {
    ctx.strokeStyle = '#7a4d22'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx + s * 0.18, cy, s * 0.42, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = '#e8e2d0'; ctx.lineWidth = 1.6;
    const bx = cx + s * 0.18 + Math.cos(1.25) * s * 0.42;
    ctx.beginPath();
    ctx.moveTo(bx, cy - Math.sin(1.25) * s * 0.42);
    ctx.lineTo(bx, cy + Math.sin(1.25) * s * 0.42); ctx.stroke();
    ctx.strokeStyle = '#d8c9a0'; ctx.lineWidth = 2.4; // arrow
    ctx.beginPath(); ctx.moveTo(cx - s * 0.3, cy); ctx.lineTo(cx + s * 0.52, cy); ctx.stroke();
  } else if (unit.glyph === 'staff') {
    ctx.fillStyle = unit.dark; // pointed hat
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.3, cy - s * 0.34); ctx.lineTo(cx + s * 0.06, cy - s * 0.92);
    ctx.lineTo(cx + s * 0.3, cy - s * 0.34); ctx.closePath(); ctx.fill();
    ctx.fillRect(cx - s * 0.38, cy - s * 0.4, s * 0.76, s * 0.1);
    ctx.strokeStyle = '#6b4a26'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx + s * 0.36, cy + s * 0.46); ctx.lineTo(cx + s * 0.42, cy - s * 0.4); ctx.stroke();
    const glow = 0.7 + 0.3 * Math.sin(performance.now() / 240);
    ctx.fillStyle = `rgba(255,150,60,${glow})`;
    ctx.beginPath(); ctx.arc(cx + s * 0.43, cy - s * 0.5, s * 0.15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff0c8';
    ctx.beginPath(); ctx.arc(cx + s * 0.43, cy - s * 0.5, s * 0.07, 0, Math.PI * 2); ctx.fill();
  } else if (unit.glyph === 'halo') {
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.ellipse(cx, cy - s * 0.62, s * 0.26, s * 0.1, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#c9a44e'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx + s * 0.34, cy + s * 0.46); ctx.lineTo(cx + s * 0.34, cy - s * 0.42); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + s * 0.2, cy - s * 0.3); ctx.lineTo(cx + s * 0.48, cy - s * 0.3); ctx.stroke();
  } else if (unit.glyph === 'horns' || unit.glyph === 'crown') {
    if (unit.glyph === 'horns') {
      ctx.strokeStyle = '#e8dcc4'; ctx.lineWidth = 5;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + side * s * 0.2, cy - s * 0.42);
        ctx.quadraticCurveTo(cx + side * s * 0.52, cy - s * 0.62, cx + side * s * 0.44, cy - s * 0.24);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.3, cy - s * 0.44);
      for (let i = 0; i < 4; i++) {
        ctx.lineTo(cx - s * 0.3 + i * s * 0.2 + s * 0.08, cy - s * 0.72);
        ctx.lineTo(cx - s * 0.3 + (i + 1) * s * 0.2, cy - s * 0.44);
      }
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = '#d8d8de'; ctx.lineWidth = 5; // heavy axe
    ctx.beginPath(); ctx.moveTo(cx + s * 0.34, cy + s * 0.42); ctx.lineTo(cx + s * 0.44, cy - s * 0.3); ctx.stroke();
    ctx.fillStyle = '#b9bec9';
    ctx.beginPath();
    ctx.moveTo(cx + s * 0.44, cy - s * 0.44); ctx.lineTo(cx + s * 0.68, cy - s * 0.2);
    ctx.lineTo(cx + s * 0.46, cy - s * 0.02); ctx.closePath(); ctx.fill();
  } else if (unit.glyph === 'claws') {
    ctx.strokeStyle = a; ctx.lineWidth = 3;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + side * s * 0.3, cy + s * (0.08 + i * 0.13));
        ctx.lineTo(cx + side * s * 0.56, cy + s * (0.02 + i * 0.15));
        ctx.stroke();
      }
    }
    ctx.fillStyle = unit.dark; // ears
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + side * s * 0.12, cy - s * 0.44);
      ctx.lineTo(cx + side * s * 0.3, cy - s * 0.78);
      ctx.lineTo(cx + side * s * 0.34, cy - s * 0.4);
      ctx.closePath(); ctx.fill();
    }
  } else if (unit.glyph === 'maw') {
    ctx.fillStyle = '#1d2b26';
    ctx.beginPath(); ctx.ellipse(cx + s * 0.1, cy - s * 0.16, s * 0.24, s * 0.17, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8f2e2';
    for (let i = 0; i < 4; i++) {
      const tx = cx - s * 0.06 + i * s * 0.11;
      ctx.beginPath();
      ctx.moveTo(tx, cy - s * 0.3); ctx.lineTo(tx + s * 0.05, cy - s * 0.16); ctx.lineTo(tx + s * 0.1, cy - s * 0.3);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#a8e063'; // spit sac
    ctx.beginPath(); ctx.arc(cx - s * 0.3, cy + s * 0.24, s * 0.17, 0, Math.PI * 2); ctx.fill();
  } else if (unit.glyph === 'hood') {
    ctx.fillStyle = unit.dark;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.34, cy - s * 0.1);
    ctx.quadraticCurveTo(cx, cy - s * 0.95, cx + s * 0.34, cy - s * 0.1);
    ctx.lineTo(cx + s * 0.2, cy + s * 0.06); ctx.lineTo(cx - s * 0.2, cy + s * 0.06);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8fd0ff'; // hex orb
    ctx.beginPath(); ctx.arc(cx + s * 0.4, cy + s * 0.12, s * 0.13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#eaf6ff';
    ctx.beginPath(); ctx.arc(cx + s * 0.4, cy + s * 0.12, s * 0.06, 0, Math.PI * 2); ctx.fill();
  }
}

function drawUnit(ctx, state, unit) {
  const { cx, cy } = tileCenter(unit.px + unit.lungeX, unit.py + unit.lungeY);
  const bob = unit.dead ? 0 : Math.sin(state.time * 3 + unit.id * 1.7) * 1.6;
  const s = BOARD.tile * 0.52;
  const alpha = unit.dead ? Math.max(0, 1 - unit.deathT * 1.4) : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (unit.dead) { ctx.translate(cx, cy); ctx.rotate(0.5); ctx.translate(-cx, -cy); }

  // Team ring + active pulse.
  const isActive = activeUnit(state)?.id === unit.id && !unit.dead;
  ctx.strokeStyle = unit.team === 'hero' ? '#57b6ff' : '#ff5a47';
  ctx.lineWidth = isActive ? 3.5 : 2.2;
  ctx.beginPath();
  ctx.ellipse(cx, cy + s * 0.52, s * 0.52, s * 0.2, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (isActive) {
    const pulse = 0.5 + 0.5 * Math.sin(state.time * 5);
    ctx.strokeStyle = `rgba(255,220,130,${0.45 + pulse * 0.5})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy + s * 0.52, s * (0.6 + pulse * 0.1), s * (0.24 + pulse * 0.04), 0, 0, Math.PI * 2);
    ctx.stroke();
    // Bouncing marker over the active unit.
    const my = cy - s * 1.62 + Math.sin(state.time * 5) * 3;
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(cx - 8, my); ctx.lineTo(cx + 8, my); ctx.lineTo(cx, my + 11);
    ctx.closePath(); ctx.fill();
  }

  // Shadow, cloak body, head.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.55, s * 0.44, s * 0.16, 0, 0, Math.PI * 2); ctx.fill();
  const bodyY = cy + bob;
  ctx.fillStyle = unit.dark;
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.4, bodyY + s * 0.52);
  ctx.quadraticCurveTo(cx - s * 0.42, bodyY - s * 0.18, cx, bodyY - s * 0.3);
  ctx.quadraticCurveTo(cx + s * 0.42, bodyY - s * 0.18, cx + s * 0.4, bodyY + s * 0.52);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = unit.color;
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.3, bodyY + s * 0.5);
  ctx.quadraticCurveTo(cx - s * 0.3, bodyY - s * 0.12, cx, bodyY - s * 0.22);
  ctx.quadraticCurveTo(cx + s * 0.3, bodyY - s * 0.12, cx + s * 0.3, bodyY + s * 0.5);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = unit.team === 'hero' ? '#eec39a' : '#c9a184';
  ctx.beginPath(); ctx.arc(cx, bodyY - s * 0.34, s * 0.24, 0, Math.PI * 2); ctx.fill();
  // Eyes: heroes calm, foes glowing.
  ctx.fillStyle = unit.team === 'hero' ? '#2b2018' : '#ffd23c';
  ctx.beginPath(); ctx.arc(cx - s * 0.09, bodyY - s * 0.34, 2.1, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + s * 0.09, bodyY - s * 0.34, 2.1, 0, Math.PI * 2); ctx.fill();

  drawGlyph(ctx, unit, cx, bodyY, s);

  if (unit.flash > 0) {
    ctx.globalAlpha = alpha * unit.flash * 0.75;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(cx, bodyY, s * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = alpha;
  }
  if (unit.chilled > 0 && !unit.dead) {
    ctx.strokeStyle = 'rgba(150,220,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, bodyY, s * 0.58, 0, Math.PI * 2); ctx.stroke();
    text(ctx, '❄', cx + s * 0.44, bodyY - s * 0.5, 15, '#bfe9ff', 'center');
  }
  ctx.restore();

  if (!unit.dead) {
    // Name + HP bar above the unit.
    const w = 52;
    text(ctx, unit.name, cx, cy - s * 1.22, 12.5, unit.team === 'hero' ? '#cfe9ff' : '#ffc9bd', 'center', '700');
    ctx.fillStyle = 'rgba(10,8,6,0.72)';
    roundRect(ctx, cx - w / 2 - 1, cy - s * 1.02, w + 2, 8, 3); ctx.fill();
    const frac = clamp(unit.hp / unit.maxHp, 0, 1);
    ctx.fillStyle = frac > 0.5 ? '#69c24a' : frac > 0.25 ? '#e8b34b' : '#e0523c';
    if (frac > 0) { roundRect(ctx, cx - w / 2, cy - s * 1.02 + 1, w * frac, 6, 3); ctx.fill(); }
    text(ctx, `${unit.hp}`, cx, cy - s * 1.02 + 4, 9.5, '#ffffff', 'center', '700');
  }
}

// ---------- overlays, board, HUD ----------

function drawOverlays(ctx, state) {
  const active = activeUnit(state);
  const showFor = state.phase === 'hero' && active && active.team === 'hero' ? active : null;
  if (showFor && !showFor.moved) {
    for (const [k, cell] of state.reachable) {
      const [x, y] = k.split(',').map(Number);
      if (x === showFor.x && y === showFor.y) continue;
      const px = BOARD.x + x * BOARD.tile, py = BOARD.y + y * BOARD.tile;
      ctx.fillStyle = 'rgba(40,140,255,0.42)';
      ctx.fillRect(px + 2, py + 2, BOARD.tile - 4, BOARD.tile - 4);
      ctx.strokeStyle = 'rgba(160,220,255,0.75)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 2.5, py + 2.5, BOARD.tile - 5, BOARD.tile - 5);
      text(ctx, String(cell.cost), px + 11, py + 11, 11, 'rgba(230,245,255,0.9)', 'center', '700');
    }
  }
  // Attack range wash: every tile the active hero could strike from here.
  if (showFor && !showFor.acted) {
    const [lo, hi] = effectiveRange(state, showFor);
    for (let y = 0; y < BOARD.rows; y++) {
      for (let x = 0; x < BOARD.cols; x++) {
        const d = Math.abs(x - showFor.x) + Math.abs(y - showFor.y);
        if (d < lo || d > hi) continue;
        const px = BOARD.x + x * BOARD.tile, py = BOARD.y + y * BOARD.tile;
        ctx.fillStyle = 'rgba(255,60,40,0.27)';
        ctx.fillRect(px + 3, py + 3, BOARD.tile - 6, BOARD.tile - 6);
      }
    }
    for (const id of state.targets) {
      const foe = state.units.find((u) => u.id === id);
      if (!foe || foe.dead) continue;
      const { cx, cy } = tileCenter(foe.x, foe.y);
      const pulse = 0.5 + 0.5 * Math.sin(state.time * 6);
      const healTarget = foe.team === 'hero';
      ctx.strokeStyle = healTarget
        ? `rgba(90,230,140,${0.75 + pulse * 0.25})`
        : `rgba(255,70,50,${0.75 + pulse * 0.25})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx, cy + 4, 27 + pulse * 3, 0, Math.PI * 2); ctx.stroke();
      text(ctx, healTarget ? '+' : '!', cx + 24, cy - 24, 19,
        healTarget ? '#9fe8a8' : '#ff8a70', 'center');
    }
  }
  // Hover / keyboard cursor.
  const cursor = state.hover || state.cursor;
  if (cursor) {
    const px = BOARD.x + cursor.x * BOARD.tile, py = BOARD.y + cursor.y * BOARD.tile;
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 2.6;
    const c = 13, o = 3;
    for (const [sx, sy, dx, dy] of [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(px + o + sx * (BOARD.tile - 2 * o), py + o + sy * (BOARD.tile - 2 * o) + dy * c);
      ctx.lineTo(px + o + sx * (BOARD.tile - 2 * o), py + o + sy * (BOARD.tile - 2 * o));
      ctx.lineTo(px + o + sx * (BOARD.tile - 2 * o) + dx * c, py + o + sy * (BOARD.tile - 2 * o));
      ctx.stroke();
    }
  }
}

function drawBoard(ctx, state) {
  ctx.save();
  if (state.shake > 0.1) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  // Frame.
  ctx.fillStyle = '#0f0b08';
  roundRect(ctx, BOARD.x - 8, BOARD.y - 8, BOARD.cols * BOARD.tile + 16, BOARD.rows * BOARD.tile + 16, 10);
  ctx.fill();
  ctx.strokeStyle = '#8a6a34';
  ctx.lineWidth = 2;
  roundRect(ctx, BOARD.x - 8, BOARD.y - 8, BOARD.cols * BOARD.tile + 16, BOARD.rows * BOARD.tile + 16, 10);
  ctx.stroke();

  for (let y = 0; y < BOARD.rows; y++) {
    for (let x = 0; x < BOARD.cols; x++) drawTile(ctx, state, x, y);
  }
  drawOverlays(ctx, state);

  const sorted = state.units.slice().sort((a, b) => a.py - b.py);
  for (const unit of sorted) drawUnit(ctx, state, unit);

  // Projectiles.
  for (const p of state.projectiles) {
    const { cx, cy } = tileCenter(p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(cx, cy - 14, p.size, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.4;
    ctx.beginPath(); ctx.arc(cx - p.vx * 6, cy - 14 - p.vy * 6, p.size * 0.7, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  // Particles.
  for (const p of state.particles) {
    const { cx, cy } = tileCenter(p.x - 0.5, p.y - 0.5);
    ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(cx, cy - 10, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Floating combat text.
  for (const f of state.floaters) {
    const { cx, cy } = tileCenter(f.x - 0.5, f.y - 0.5);
    ctx.globalAlpha = clamp(1.2 - f.age, 0, 1);
    ctx.font = "800 21px Georgia, serif";
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10,6,4,0.85)';
    const fy = cy - 34 - f.age * 42;
    ctx.strokeText(f.text, cx, fy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, cx, fy);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  if (state.banner && state.banner.t < 1.6) {
    const a = state.banner.t < 0.25 ? state.banner.t / 0.25
      : state.banner.t > 1.25 ? (1.6 - state.banner.t) / 0.35 : 1;
    ctx.globalAlpha = clamp(a, 0, 1);
    const bx = BOARD.x + BOARD.cols * BOARD.tile / 2;
    ctx.fillStyle = 'rgba(16,11,7,0.82)';
    roundRect(ctx, bx - 300, 330, 600, 92, 12); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
    roundRect(ctx, bx - 300, 330, 600, 92, 12); ctx.stroke();
    text(ctx, state.banner.text, bx, 362, 34, '#ffe9b0', 'center', '800');
    if (state.banner.sub) text(ctx, state.banner.sub, bx, 396, 17, DIM, 'center');
    ctx.globalAlpha = 1;
  }
}

function drawTurnOrder(ctx, state) {
  text(ctx, 'TURN ORDER', 36, 26, 13, GOLD, 'left', '800');
  text(ctx, `${state.mapName}   ·   Round ${state.round}`, 36, 52, 19, INK, 'left', '700');
  const heroesLeft = living(state, 'hero').length;
  const foesLeft = living(state, 'foe').length;
  text(ctx, `Heroes ${heroesLeft}  vs  Foes ${foesLeft} — defeat every foe`, 36, 76, 14.5, DIM);

  // Initiative chips, current actor enlarged with a gold frame.
  let cx = 455;
  const upcoming = state.order.slice(state.turnIndex).concat(state.order.slice(0, state.turnIndex));
  for (let i = 0; i < Math.min(upcoming.length, 11); i++) {
    const unit = state.units.find((u) => u.id === upcoming[i]);
    if (!unit || unit.dead) continue;
    const current = i === 0;
    const w = current ? 86 : 58;
    const y = current ? 12 : 20;
    const h = current ? 64 : 48;
    ctx.fillStyle = unit.team === 'hero' ? 'rgba(28,58,86,0.92)' : 'rgba(86,32,24,0.92)';
    roundRect(ctx, cx, y, w, h, 9); ctx.fill();
    ctx.strokeStyle = current ? GOLD : unit.team === 'hero' ? '#57b6ff' : '#ff5a47';
    ctx.lineWidth = current ? 3 : 1.6;
    roundRect(ctx, cx, y, w, h, 9); ctx.stroke();
    ctx.fillStyle = unit.color;
    ctx.beginPath(); ctx.arc(cx + w / 2, y + (current ? 22 : 17), current ? 13 : 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = unit.dark;
    ctx.beginPath(); ctx.arc(cx + w / 2, y + (current ? 18 : 14), current ? 6 : 5, 0, Math.PI * 2); ctx.fill();
    text(ctx, unit.name.split(',')[0].split(' ').pop(), cx + w / 2, y + h - 12, current ? 14 : 11.5,
      INK, 'center', '700');
    if (current) text(ctx, '▶ NOW', cx + w / 2, y - 1, 0.1, 'transparent', 'center');
    cx += w + 7;
    if (cx > 1230) break;
  }
}

function statPip(ctx, label, value, x, y) {
  text(ctx, label, x, y, 12.5, DIM, 'left', '700');
  text(ctx, String(value), x + 64, y, 15, INK, 'left', '800');
}

function drawButton(ctx, btn, label, enabled, primary) {
  ctx.fillStyle = !enabled ? 'rgba(70,60,48,0.55)'
    : primary ? '#a86f1e' : 'rgba(52,40,26,0.95)';
  roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 10); ctx.fill();
  ctx.strokeStyle = enabled ? GOLD : '#5c5040';
  ctx.lineWidth = 2;
  roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 10); ctx.stroke();
  text(ctx, label, btn.x + btn.w / 2, btn.y + btn.h / 2, 17,
    enabled ? '#fff6df' : '#8d7f68', 'center', '800');
}

function drawPanel(ctx, state, ui) {
  const x = PANEL_X, w = VIEW.width - PANEL_X - 36;
  ctx.fillStyle = 'rgba(26,19,13,0.94)';
  roundRect(ctx, x, BOARD.y - 8, w, BOARD.rows * BOARD.tile + 16, 12); ctx.fill();
  ctx.strokeStyle = '#8a6a34'; ctx.lineWidth = 2;
  roundRect(ctx, x, BOARD.y - 8, w, BOARD.rows * BOARD.tile + 16, 12); ctx.stroke();

  const active = activeUnit(state);
  const shown = state.units.find((u) => u.id === state.selected) || active;
  let y = BOARD.y + 16;
  if (shown) {
    // Portrait medallion.
    ctx.fillStyle = shown.dark;
    ctx.beginPath(); ctx.arc(x + 52, y + 34, 34, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = shown.team === 'hero' ? '#57b6ff' : '#ff5a47';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x + 52, y + 34, 34, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = shown.color;
    ctx.beginPath(); ctx.arc(x + 52, y + 44, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = shown.team === 'hero' ? '#eec39a' : '#c9a184';
    ctx.beginPath(); ctx.arc(x + 52, y + 26, 12, 0, Math.PI * 2); ctx.fill();
    text(ctx, shown.name, x + 100, y + 14, 23, INK, 'left', '800');
    text(ctx, shown.title + (shown.team === 'hero' ? '' : '  ·  enemy'), x + 100, y + 40, 15, GOLD);
    if (active && shown.id === active.id) {
      text(ctx, state.phase === 'foe' ? '● ACTING — enemy turn' : '● YOUR MOVE',
        x + 100, y + 62, 13.5, state.phase === 'foe' ? '#ff9a80' : '#9fe8a8', 'left', '800');
    }
    // HP bar.
    const frac = clamp(shown.hp / shown.maxHp, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, x + 20, y + 80, w - 40, 18, 6); ctx.fill();
    ctx.fillStyle = frac > 0.5 ? '#69c24a' : frac > 0.25 ? '#e8b34b' : '#e0523c';
    if (frac > 0) { roundRect(ctx, x + 21, y + 81, (w - 42) * frac, 16, 6); ctx.fill(); }
    text(ctx, `HP  ${shown.hp} / ${shown.maxHp}`, x + w / 2, y + 89, 14, '#ffffff', 'center', '800');

    const ground = TERRAIN[terrainAt(state, shown.x, shown.y)];
    const [lo, hi] = effectiveRange(state, shown);
    const sy = y + 114;
    statPip(ctx, 'MOVE', shown.move - (shown.chilled > 0 ? 2 : 0), x + 24, sy);
    statPip(ctx, 'POWER', shown.power, x + 140, sy);
    statPip(ctx, 'GUARD', shown.guard, x + 262, sy);
    statPip(ctx, 'RANGE', lo === hi ? lo : `${lo}–${hi}`, x + 24, sy + 25);
    statPip(ctx, 'SPEED', shown.speed, x + 140, sy + 25);
    text(ctx, `on ${ground.name}`, x + 262, sy + 25, 13.5, DIM);
    y = sy + 52;
  }

  // Forecast box replaces the hint area while aiming.
  const f = state.forecast;
  if (f) {
    ctx.fillStyle = 'rgba(92,34,22,0.9)';
    roundRect(ctx, x + 20, 280, w - 40, 64, 10); ctx.fill();
    ctx.strokeStyle = '#ff8a5c'; ctx.lineWidth = 2;
    roundRect(ctx, x + 20, 280, w - 40, 64, 10); ctx.stroke();
    text(ctx, 'DAMAGE FORECAST', x + 36, 296, 13.5, '#ffb59a', 'left', '800');
    text(ctx, `${f.attacker.name} → ${f.target.name}`, x + 200, 296, 16, INK, 'left', '700');
    const extras = [
      f.cover ? `cover -${f.cover}` : null,
      f.hillBonus ? `hill +${f.hillBonus}` : null,
      f.splash.length ? `splash ${f.splashDamage} to ${f.splash.length}` : null,
      f.lethal ? 'LETHAL' : null,
    ].filter(Boolean).join('   ');
    text(ctx, `${f.damage} dmg · ${f.hitChance}% hit${extras ? ' · ' + extras : ''}`,
      x + 36, 324, 16, f.lethal ? '#ffd23c' : '#ffe9b0', 'left', '700');
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    roundRect(ctx, x + 20, 280, w - 40, 64, 10); ctx.fill();
    const activeHero = active && active.team === 'hero' && state.phase === 'hero';
    const hint = state.phase === 'foe' ? 'The enemy is moving… hold the line.'
      : activeHero && !active.moved && !active.acted
        ? `Blue tiles: ${active.name} can move there.\nRed wash: strike range. Hover a foe\nto preview damage, then click.`
        : activeHero && !active.acted
          ? 'Click a red-ringed foe to strike,\nor press Q for the special ability.'
          : 'Turn spent. Space hands over to\nthe next unit in the order above.';
    hint.split('\n').forEach((line, i) => {
      text(ctx, line, x + 36, 296 + i * 19, 14, DIM);
    });
  }

  const canAct = state.phase === 'hero' && active && active.team === 'hero' && !active.acted;
  const abilityReady = canAct && active.ability && active.cooldown === 0;
  drawButton(ctx, BUTTONS.ability,
    active && active.ability
      ? `${state.abilityArmed ? '✦ ' : ''}${active.ability.toUpperCase()}${active.cooldown ? `  (ready in ${active.cooldown})` : '  (Q)'}`
      : 'ABILITY',
    !!abilityReady, state.abilityArmed);
  drawButton(ctx, BUTTONS.endTurn, BUTTONS.endTurn.label,
    state.phase === 'hero' && !!active && active.team === 'hero', true);
  if (active && active.abilityText) {
    text(ctx, active.ability + ': ' + active.abilityText, x + w / 2,
      BUTTONS.endTurn.y + BUTTONS.endTurn.h + 14, 12.5, DIM, 'center');
  }

  // Battle log.
  const ly = 502;
  text(ctx, 'BATTLE LOG', x + 24, ly, 12.5, GOLD, 'left', '800');
  state.log.slice(0, 7).forEach((entry, i) => {
    const color = entry.tone === 'good' ? '#b6e3a8' : entry.tone === 'bad' ? '#ffb59a' : DIM;
    text(ctx, '· ' + entry.text, x + 24, ly + 24 + i * 21, 13.5, color);
  });
  text(ctx, ui.muted ? 'M unmute · H help' : 'M mute · H help · R restart map',
    x + 24, 664, 12.5, '#7d6f58');
}

export function drawBattle(ctx, state, ui) {
  backdrop(ctx, state.time);
  drawTurnOrder(ctx, state);
  drawBoard(ctx, state);
  drawPanel(ctx, state, ui);
  text(ctx, 'Click blue tile to move · click red-ringed foe to attack · Q ability · Space end turn · arrows + Enter work too',
    BOARD.x, 700, 14, DIM);
}

// ---------- title, help, endings ----------

function bannerFlag(ctx, cx, top, time) {
  ctx.strokeStyle = '#5c4326';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(cx, top); ctx.lineTo(cx, top + 190); ctx.stroke();
  const wave = Math.sin(time * 3) * 7;
  const grad = ctx.createLinearGradient(cx, top, cx + 150, top);
  grad.addColorStop(0, '#b8431f');
  grad.addColorStop(1, '#e07a2b');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(cx, top + 6);
  ctx.quadraticCurveTo(cx + 78, top - 6 + wave, cx + 152, top + 22 + wave);
  ctx.quadraticCurveTo(cx + 78, top + 52 + wave, cx, top + 74);
  ctx.closePath(); ctx.fill();
  // A white flame sigil on the cloth.
  ctx.fillStyle = '#fff3d6';
  const fx = cx + 62, fy = top + 40 + wave * 0.4;
  ctx.beginPath();
  ctx.moveTo(fx, fy - 24);
  ctx.quadraticCurveTo(fx + 16, fy - 2, fx + 9, fy + 14);
  ctx.quadraticCurveTo(fx, fy + 22, fx - 9, fy + 14);
  ctx.quadraticCurveTo(fx - 16, fy - 2, fx, fy - 24);
  ctx.fill();
}

export function drawTitle(ctx, state, ui) {
  backdrop(ctx, state.time);
  ctx.globalAlpha = 0.5;
  drawBoard(ctx, state);
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(14,10,7,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  bannerFlag(ctx, 872, 96, state.time);
  text(ctx, 'CINDER BANNER', 640, 168, 84, '#ffe9b0', 'center', '800');
  text(ctx, 'A  T U R N - B A S E D   T A C T I C S   C A M P A I G N', 640, 224, 19, GOLD, 'center', '700');
  STORY.forEach((line, i) => text(ctx, line, 640, 278 + i * 27, 19, INK, 'center'));

  // The four companions, named with their roles.
  const heroes = state.units.filter((u) => u.team === 'hero');
  heroes.forEach((hero, i) => {
    const cx = 340 + i * 200, cy = 412;
    ctx.fillStyle = 'rgba(26,19,13,0.92)';
    roundRect(ctx, cx - 88, cy - 52, 176, 108, 12); ctx.fill();
    ctx.strokeStyle = hero.color; ctx.lineWidth = 2;
    roundRect(ctx, cx - 88, cy - 52, 176, 108, 12); ctx.stroke();
    ctx.fillStyle = hero.color;
    ctx.beginPath(); ctx.arc(cx, cy - 22, 19, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = hero.dark;
    ctx.beginPath(); ctx.arc(cx, cy - 30, 9, 0, Math.PI * 2); ctx.fill();
    text(ctx, hero.name, cx, cy + 12, 19, INK, 'center', '800');
    text(ctx, hero.title, cx, cy + 35, 13.5, DIM, 'center');
  });

  drawButton(ctx, BUTTONS.start, BUTTONS.start.label, true, true);
  text(ctx, 'Mouse or keyboard · 3 maps · initiative turns · terrain cover · damage forecasts · H for help',
    640, 622, 15.5, DIM, 'center');
  text(ctx, 'Defeat every foe on each map. If all four heroes fall, the banner falls.',
    640, 650, 15.5, DIM, 'center');
}

export function drawHelp(ctx, state) {
  ctx.fillStyle = 'rgba(10,7,5,0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = 'rgba(28,20,14,0.97)';
  roundRect(ctx, 290, 96, 700, 528, 16); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
  roundRect(ctx, 290, 96, 700, 528, 16); ctx.stroke();
  text(ctx, 'HOW TO COMMAND', 640, 140, 32, '#ffe9b0', 'center', '800');
  text(ctx, 'Units act in the initiative order shown at the top. On a hero turn:',
    640, 178, 16, DIM, 'center');
  HELP_LINES.forEach(([left, right], i) => {
    const y = 218 + i * 30;
    if (left) text(ctx, left, 350, y, 16.5, INK, 'left', '700');
    if (right) text(ctx, right, 640, y, 16.5, DIM, 'left');
  });
  text(ctx, 'Press H or click anywhere to return to the battle.', 640, 592, 15, GOLD, 'center');
}

export function drawEnding(ctx, state, ui) {
  backdrop(ctx, state.time);
  ctx.globalAlpha = 0.45;
  drawBoard(ctx, state);
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(14,10,7,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const won = state.result === 'won-game' || state.result === 'won-map';
  if (won) bannerFlag(ctx, 560, 70, state.time);
  text(ctx, state.result === 'won-game' ? 'THE BANNER STANDS'
    : state.result === 'won-map' ? 'MAP CLEARED' : 'THE BANNER FALLS',
  640, 250, 64, won ? '#ffe9b0' : '#ffb59a', 'center', '800');
  const sub = state.result === 'won-game'
    ? 'Vex is felled and the valley breathes again. The four companions walk home under a clean sky.'
    : state.result === 'won-map'
      ? 'The field is yours. The wounded are tended (+8 HP) and the march continues…'
      : 'Ash takes another valley. Raise the banner and try the map again.';
  text(ctx, sub, 640, 306, 18, INK, 'center');
  const s = state.stats;
  const lines = [
    `Rounds fought: ${state.round}`,
    `Damage dealt: ${s.dealt}      Damage taken: ${s.taken}`,
    `Foes felled: ${s.felled}      Healing done: ${s.healed}`,
    `Heroes standing: ${living(state, 'hero').map((u) => u.name).join(', ') || 'none'}`,
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 360 + i * 30, 18, DIM, 'center'));
  drawButton(ctx, BUTTONS.again,
    state.result === 'won-map' ? 'MARCH TO THE NEXT MAP' : BUTTONS.again.label, true, true);
}
