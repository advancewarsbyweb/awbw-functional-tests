// Where CO powers aim their missiles: Rachel's Covering Fire, Von Bolt's Ex Machina and
// Sturm's Meteor Strike.
//
// The aim rule: every tile is scored by what a blast of radius 2 there would do (enemy units
// count for it, the caster's own against it). Rows are scanned top to bottom, each left to
// right, and only a strictly higher score replaces the best so far, so the first tile scanned
// keeps a tie. Von Bolt scores value lost (price x HP lost); Sturm scores the value of the
// units in the blast and must centre on an enemy unit; Rachel's three missiles score foot
// soldiers' HP lost x4, then value lost, then HP lost, all aimed on the board as it stands
// before any of them lands. A missile takes 3 HP (Sturm's 4) and never takes a unit below 1 HP.
//
// The expected targets and HP were worked out with libaw (https://github.com/collinjackson/libaw),
// an open-source AWBW rules engine. Its missile aim matches every Covering Fire, Ex Machina and
// Meteor Strike among 177 recorded in classic-engine games (173 checkable; in 4, Sonja hid
// the HP), and so does its damage. It plays each board's setup below under every luck roll and
// gets the same targets and HP every time.
//
// Each case needs its own map with predeployed units (missile-maps-setup.cy.ts makes them), since a game can't start with units
// or a charged power meter. The terrain is in test_maps/TestMapMissile*_01_2026-11-29.txt
// (10 x 14). Place the units listed for each case (PEN plus the case's own) in the map editor,
// then put the map's id in setup-data.json. A case without an id is skipped.
//
// All six maps share the pen along the bottom: four columns of a BM Fighter (row 10) above an
// OS Bomber (row 11) above a BM Neotank on the road (row 12). On day 1 each OS Bomber hits the
// Neotank below it, then on BM's turn each Fighter shoots its Bomber down. That fills BM's
// meter (Von Bolt's 10 stars at the least lucky rolls), and no enemy unit is left in the pen.
// It sits 5 rows below the targets, so no blast reaches both.

export type Country = 'OS' | 'BM';
export type Placed = { country: Country; unit: string; x: number; y: number };
export type Attack = { from: [number, number]; to: [number, number] };

export const ANDY = 1;
export const RACHEL = 28;
export const STURM = 29;
export const VON_BOLT = 30;

export const PEN_COLUMNS = [1, 3, 5, 7];
export const PEN: Placed[] = PEN_COLUMNS.flatMap((x) => [
  { country: 'BM', unit: 'Fighter', x, y: 10 },
  { country: 'OS', unit: 'Bomber', x, y: 11 },
  { country: 'BM', unit: 'Neotank', x, y: 12 },
]);
// Sturm's units hit 20% weaker, so his pen has a second Fighter beside each Bomber
export const STURM_PEN: Placed[] = PEN_COLUMNS.map((x) => ({
  country: 'BM',
  unit: 'Fighter',
  x: x + 1,
  y: 11,
}));
export const OS_PEN_ATTACKS: Attack[] = PEN_COLUMNS.map((x) => ({ from: [x, 11], to: [x, 12] }));
export const BM_PEN_ATTACKS: Attack[] = PEN_COLUMNS.map((x) => ({ from: [x, 10], to: [x, 11] }));
export const STURM_PEN_ATTACKS: Attack[] = PEN_COLUMNS.map((x) => ({
  from: [x + 1, 11],
  to: [x, 11],
}));

export type MissileCase = {
  title: string;
  mapKey: string;
  co: number;
  power: 'cop' | 'scop';
  units: Placed[]; // besides the pen
  setup: Attack[]; // BM's attacks before the power, besides the pen's
  hpBefore: { at: [number, number]; hp: number[] }[]; // HP after setup (some vary with luck)
  targets: number[][];
  hpAfter: { at: [number, number]; hp: number }[];
};

export const CASES: MissileCase[] = [
  {
    // A tie goes to the first tile scanned: rows top to bottom, so the upper Tank's blast
    // (its top tile, two above it) wins although the other Tank is further left.
    title: 'Ex Machina: a tie goes to the first tile scanned',
    mapKey: 'MissileTieMapId',
    co: VON_BOLT,
    power: 'scop',
    units: [
      { country: 'OS', unit: 'Tank', x: 7, y: 2 },
      { country: 'OS', unit: 'Tank', x: 2, y: 4 },
    ],
    setup: [],
    hpBefore: [],
    targets: [[7, 0]],
    hpAfter: [
      { at: [7, 2], hp: 7 },
      { at: [2, 4], hp: 10 },
    ],
  },
  {
    // The strictly best blast wins, though it's scanned later and its centre is empty:
    // 2 Tanks + Recon (54,000 lost) beats the lone Md.Tank (48,000).
    title: 'Ex Machina: the strictly best blast wins',
    mapKey: 'MissileBestMapId',
    co: VON_BOLT,
    power: 'scop',
    units: [
      { country: 'OS', unit: 'Md.Tank', x: 1, y: 1 },
      { country: 'OS', unit: 'Tank', x: 5, y: 4 },
      { country: 'OS', unit: 'Tank', x: 7, y: 4 },
      { country: 'OS', unit: 'Recon', x: 6, y: 5 },
    ],
    setup: [],
    hpBefore: [],
    targets: [[6, 3]],
    hpAfter: [
      { at: [1, 1], hp: 10 },
      { at: [5, 4], hp: 7 },
      { at: [7, 4], hp: 7 },
      { at: [6, 5], hp: 7 },
    ],
  },
  {
    // Every unit in the blast counts, air units included: 2 B-Copters (54,000 lost) beat the
    // Md.Tank (48,000). Leaving air units out would hit the Md.Tank.
    title: 'Ex Machina: air units in the blast count',
    mapKey: 'MissileAirMapId',
    co: VON_BOLT,
    power: 'scop',
    units: [
      { country: 'OS', unit: 'Md.Tank', x: 1, y: 1 },
      { country: 'OS', unit: 'B-Copter', x: 5, y: 4 },
      { country: 'OS', unit: 'B-Copter', x: 6, y: 4 },
    ],
    setup: [],
    hpBefore: [],
    targets: [[5, 3]],
    hpAfter: [
      { at: [1, 1], hp: 10 },
      { at: [5, 4], hp: 7 },
      { at: [6, 4], hp: 7 },
    ],
  },
  {
    // Rachel aims all three missiles before any lands, so two can stack on one blast. Three
    // Infantry on mountains, shelled to 5 HP, take the first (foot soldiers) and the third (HP
    // lost: 9 against 6 for the two full Infantry). Aimed after the first had landed, the
    // third would go to the full Infantry instead (their 6 against 3). The Md.Tank takes the
    // second (value). Stacked, the shelled Infantry stop at 1 HP.
    title: 'Covering Fire: all three missiles are aimed before any lands',
    mapKey: 'MissileRachelMapId',
    co: RACHEL,
    power: 'scop',
    units: [
      { country: 'OS', unit: 'Infantry', x: 1, y: 1 }, // on a mountain
      { country: 'OS', unit: 'Infantry', x: 2, y: 1 }, // on a mountain
      { country: 'OS', unit: 'Infantry', x: 1, y: 2 }, // on a mountain
      { country: 'BM', unit: 'Artillery', x: 4, y: 1 },
      { country: 'BM', unit: 'Artillery', x: 5, y: 1 },
      { country: 'BM', unit: 'Artillery', x: 4, y: 2 },
      { country: 'OS', unit: 'Infantry', x: 8, y: 1 },
      { country: 'OS', unit: 'Infantry', x: 8, y: 2 },
      { country: 'OS', unit: 'Md.Tank', x: 6, y: 5 },
    ],
    setup: [
      { from: [4, 1], to: [1, 1] },
      { from: [5, 1], to: [2, 1] },
      { from: [4, 2], to: [1, 2] },
    ],
    hpBefore: [
      { at: [1, 1], hp: [5] },
      { at: [2, 1], hp: [5] },
      { at: [1, 2], hp: [5] },
    ],
    targets: [
      [1, 0],
      [6, 3],
      [1, 0],
    ],
    hpAfter: [
      { at: [1, 1], hp: 1 },
      { at: [2, 1], hp: 1 },
      { at: [1, 2], hp: 1 },
      { at: [8, 1], hp: 10 },
      { at: [8, 2], hp: 10 },
      { at: [6, 5], hp: 7 },
    ],
  },
  {
    // Sturm's meteor must centre on an enemy unit: the empty tile between the Tanks would hit
    // both (Von Bolt would take it), so it lands on the first Tank scanned, for 4 HP.
    title: "Meteor Strike: Sturm's meteor centres on an enemy unit",
    mapKey: 'MissileSturmMapId',
    co: STURM,
    power: 'cop',
    units: [
      { country: 'OS', unit: 'Tank', x: 2, y: 2 },
      { country: 'OS', unit: 'Tank', x: 6, y: 2 },
    ],
    setup: [],
    hpBefore: [],
    targets: [[2, 2]],
    hpAfter: [
      { at: [2, 2], hp: 6 },
      { at: [6, 2], hp: 10 },
    ],
  },
  {
    // A missile takes 3 HP from every unit in the blast but never destroys one: a Tank
    // shelled to 2 or 3 HP (on a road) is left at 1 HP, the full Tank beside it at 7.
    title: 'Ex Machina: 3 HP to each unit, never below 1 HP',
    mapKey: 'MissileFloorMapId',
    co: VON_BOLT,
    power: 'scop',
    units: [
      { country: 'OS', unit: 'Tank', x: 3, y: 2 }, // on a road
      { country: 'OS', unit: 'Tank', x: 4, y: 2 },
      { country: 'BM', unit: 'Artillery', x: 0, y: 2 },
    ],
    setup: [{ from: [0, 2], to: [3, 2] }],
    hpBefore: [{ at: [3, 2], hp: [2, 3] }],
    targets: [[3, 1]],
    hpAfter: [
      { at: [3, 2], hp: 1 },
      { at: [4, 2], hp: 7 },
    ],
  },
];
