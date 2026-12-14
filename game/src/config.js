// Cinder Banner: every balance number and piece of flavour text lives here,
// so the rules, AI and renderer all read from one table.

export const VIEW = { width: 1280, height: 720 };
export const BOARD = { cols: 12, rows: 9, tile: 64, x: 36, y: 104 };
export const PANEL_X = 836;

export const TERRAIN = {
  '.': { name: 'Ashen Plain', cost: 1, defense: 0, evade: 0, glyph: '' },
  'r': { name: 'Old Road', cost: 1, defense: 0, evade: 0, glyph: '' },
  'f': { name: 'Cinderwood', cost: 2, defense: 2, evade: 15, glyph: 'cover' },
  'h': { name: 'Ember Hill', cost: 2, defense: 1, evade: 10, glyph: 'high ground' },
  'u': { name: 'Broken Ruins', cost: 2, defense: 3, evade: 10, glyph: 'strong cover' },
  'w': { name: 'Siltwater', cost: Infinity, defense: 0, evade: 0, glyph: 'impassable' },
  'b': { name: 'Stone Bridge', cost: 1, defense: 0, evade: 0, glyph: '' },
};

// Player classes. range is [min, max] in Manhattan tiles.
export const HEROES = [
  {
    id: 'blade', name: 'Sera', title: 'Banner Blade', glyph: 'sword',
    hp: 42, move: 5, speed: 7, power: 13, guard: 3, range: [1, 1],
    color: '#e8b34b', dark: '#8a5a17', accent: '#fff3d6',
    ability: 'Whirlwind', abilityText: 'Strike every adjacent foe for 8.',
    blurb: 'Holds the line. Hits like a falling gate.',
  },
  {
    id: 'archer', name: 'Tovin', title: 'Ash Archer', glyph: 'bow',
    hp: 30, move: 5, speed: 9, power: 11, guard: 1, range: [2, 4],
    color: '#7fc46a', dark: '#38662c', accent: '#eaffdf',
    ability: 'Piercing Shot', abilityText: 'A shot that ignores cover, +5 power.',
    blurb: 'Long reach. Deadly from a hill.',
  },
  {
    id: 'mage', name: 'Ilsa', title: 'Ember Mage', glyph: 'staff',
    hp: 27, move: 4, speed: 6, power: 14, guard: 0, range: [2, 3],
    color: '#b07fe8', dark: '#5b348f', accent: '#f3e8ff',
    ability: 'Frost Nova', abilityText: 'Chill foes within 3: -2 move, 5 damage.',
    blurb: 'Splashes fire onto packed enemies.',
  },
  {
    id: 'cleric', name: 'Maro', title: 'Dawn Cleric', glyph: 'halo',
    hp: 33, move: 4, speed: 8, power: 8, guard: 2, range: [1, 2],
    color: '#f2e3c2', dark: '#97793e', accent: '#ffffff',
    ability: 'Mend', abilityText: 'Heal an ally within 3 for 14 HP.',
    blurb: 'Keeps the banner standing.',
  },
];

// Enemy kinds. brain: 'charge' rushes, 'skirmish' keeps range, 'hex' hangs back.
export const FOES = {
  brute: {
    title: 'Cinder Brute', glyph: 'horns', hp: 30, move: 4, speed: 5,
    power: 10, guard: 2, range: [1, 1], brain: 'charge',
    color: '#c4503c', dark: '#6e2418', accent: '#ffd9cf',
  },
  prowler: {
    title: 'Soot Prowler', glyph: 'claws', hp: 20, move: 6, speed: 10,
    power: 8, guard: 1, range: [1, 1], brain: 'charge',
    color: '#8d4a63', dark: '#4c2436', accent: '#ffd7e6',
  },
  spitter: {
    title: 'Gloam Spitter', glyph: 'maw', hp: 18, move: 4, speed: 7,
    power: 8, guard: 0, range: [2, 3], brain: 'skirmish',
    color: '#5d9c8a', dark: '#2c5548', accent: '#dcfff2',
  },
  hexer: {
    title: 'Ash Hexer', glyph: 'hood', hp: 19, move: 4, speed: 6,
    power: 10, guard: 0, range: [2, 3], brain: 'hex',
    color: '#5a6fc4', dark: '#2c386e', accent: '#dfe6ff',
  },
  warlord: {
    title: 'Vex, Ash Warlord', glyph: 'crown', hp: 42, move: 5, speed: 8,
    power: 13, guard: 3, range: [1, 2], brain: 'charge',
    color: '#e05a2b', dark: '#7a2c10', accent: '#ffe3c2',
  },
};

export const HELP_LINES = [
  ['Click a glowing tile', 'move the active hero there'],
  ['Click a red-ringed foe', 'attack — the forecast shows first'],
  ['Q / Ability button', 'use the hero special (cooldown 3)'],
  ['Space / End Turn', 'finish this hero, next in order acts'],
  ['Arrows or WASD + Enter', 'move the cursor and confirm'],
  ['Tab', 'inspect the next unit in turn order'],
  ['H', 'this help      M  mute      R  restart map'],
  ['', ''],
  ['Forest & ruins', 'cover: +defense and evasion'],
  ['Hills', '+1 range and +2 power for ranged units'],
  ['Water', 'impassable — bridges are chokepoints'],
  ['Mage fire splashes', 'neighbours of the target take half'],
  ['Cleric Mend', 'heals instead of attacking'],
];

export const STORY = [
  'The banner of the last free valley still burns.',
  'Four sworn companions carry it through ash and ruin,',
  'map by map, toward the warlord who lit the fires.',
];
