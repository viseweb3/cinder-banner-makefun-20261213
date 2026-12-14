// Three hand-laid battlefields. Each row is 12 tiles:
//   . plain   r road   f forest   h hill   u ruins   w water   b bridge
// Heroes start on the west edge, foes hold the east. Terrain is the plan:
// forests and ruins give cover, hills extend ranged reach, rivers force
// everyone through the bridges.

export const MAPS = [
  {
    name: 'Map 1 — The Burnt Ford',
    intro: 'Prowlers hold the ford. Take the bridge, use the trees.',
    rows: [
      '..f....w.f..',
      '.f..h..w..f.',
      '....f..w.u..',
      '.u.....w....',
      '.rrrrrrbrrr.',
      '....f..w..h.',
      '..h....w.f..',
      '.f...u.w....',
      '....f..w..f.',
    ],
    heroes: [[1, 3], [1, 5], [0, 4], [1, 4]],
    foes: [
      ['prowler', 8, 3], ['prowler', 9, 5], ['brute', 10, 4],
      ['spitter', 10, 2], ['prowler', 8, 6],
    ],
  },
  {
    name: 'Map 2 — Ruins of Saint Vael',
    intro: 'Hexers nest in the ruins. Cover is life; splash them out.',
    rows: [
      '.f..u....f..',
      '...uuu..h...',
      '.h.u....u.f.',
      '....ff......',
      '.r.rrrrrr.r.',
      '....ff...u..',
      '.f....h.uu..',
      '...u....u...',
      '..f..h....f.',
    ],
    heroes: [[1, 3], [1, 5], [0, 4], [1, 4]],
    foes: [
      ['brute', 8, 4], ['hexer', 10, 2], ['hexer', 10, 6],
      ['prowler', 9, 3], ['prowler', 9, 5], ['spitter', 11, 4],
    ],
  },
  {
    name: 'Map 3 — The Warlord’s Ash Court',
    intro: 'Vex waits beyond the river. End the burning here.',
    rows: [
      '.f...w..u.f.',
      '..h..w.uu...',
      '.....w...h..',
      '.u.f.w.f....',
      '.rrrrbrrrr..',
      '....fw...u..',
      '..h..w..f...',
      '.f...w.uu.h.',
      '.....w....f.',
    ],
    heroes: [[1, 3], [1, 5], [0, 4], [1, 4]],
    foes: [
      ['warlord', 10, 4], ['brute', 8, 3],
      ['hexer', 11, 2], ['hexer', 11, 6], ['prowler', 7, 4],
      ['spitter', 9, 1],
    ],
  },
];
