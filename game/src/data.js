// Emberfall Tactics — static data: terrain, unit classes, skills, levels.
// Everything here is original: names, numbers and maps were written for
// this game. Terrain codes in the level maps:
//   . plain   f forest (cover)   h hill (high ground)   ~ water
//   r ruin (heavy cover)         s scorched earth        b bridge

export const TERRAIN = {
  '.': { name: 'Plain',       cost: 1,        cover: 0,  height: 0, colors: ['#7d9b52', '#72904a'] },
  'f': { name: 'Pine Forest', cost: 2,        cover: 20, height: 0, colors: ['#4d7040', '#45653a'] },
  'h': { name: 'High Ground', cost: 2,        cover: 10, height: 1, colors: ['#a08b5a', '#937f52'] },
  '~': { name: 'River',       cost: Infinity, cover: 0,  height: 0, colors: ['#3d6e8c', '#35627e'] },
  'r': { name: 'Old Ruin',    cost: 2,        cover: 30, height: 0, colors: ['#8a7f72', '#7d7266'] },
  's': { name: 'Scorched',    cost: 1,        cover: 0,  height: 0, colors: ['#5c4a3d', '#534134'] },
  'b': { name: 'Bridge',      cost: 1,        cover: 0,  height: 0, colors: ['#9a7a52', '#8d6f4a'] },
};

// A class: hit points, movement, attack range [min,max], base damage,
// defence (flat reduction), speed (turn-order tiebreak / initiative),
// and two skills. Skill kinds are interpreted by state.js:
//   strike  one target, damage multiplier, optional status
//   pierce  every enemy in a straight line from the caster
//   nova    every enemy within radius of the target tile
//   heal    one ally          mend  every ally within radius
//   dash    move again, then the unit may still act
export const CLASSES = {
  knight: {
    name: 'Knight', role: 'Melee · Tank', hp: 38, move: 4, range: [1, 1],
    dmg: 11, def: 4, spd: 5, hit: 92, color: '#4a7fb5', trim: '#d8c690', weapon: 'sword',
    blurb: 'A shield wall with a heartbeat. Holds the line so others can work.',
    skills: [
      { id: 'slam', name: 'Shield Slam', icon: '◆', cd: 3, kind: 'strike', mult: 0.8, status: 'stun', range: [1, 1],
        desc: 'Bash an adjacent foe: 80% damage and Stun (skips its next turn).' },
      { id: 'rally', name: 'Banner Rally', icon: '⚑', cd: 4, kind: 'mend', radius: 1, amount: 0, shield: 8, range: [0, 0],
        desc: 'Allies beside you gain an 8-point shield.' },
    ],
  },
  rogue: {
    name: 'Rogue', role: 'Melee · Striker', hp: 27, move: 6, range: [1, 1],
    dmg: 10, def: 2, spd: 9, hit: 95, color: '#5d4a7a', trim: '#c9b8e8', weapon: 'daggers',
    blurb: 'Fast feet, faster knives. Strikes from behind for double damage.',
    skills: [
      { id: 'fan', name: 'Knife Fan', icon: '✦', cd: 3, kind: 'nova', radius: 1, mult: 0.7, range: [0, 0],
        desc: 'Every adjacent enemy takes 70% damage.' },
      { id: 'vanish', name: 'Slip Away', icon: '≋', cd: 3, kind: 'dash', range: [0, 0],
        desc: 'Move again (full movement), then still act.' },
    ],
  },
  archer: {
    name: 'Archer', role: 'Ranged · Sniper', hp: 24, move: 5, range: [2, 4],
    dmg: 10, def: 1, spd: 7, hit: 90, color: '#4a7a4f', trim: '#e8d9a8', weapon: 'bow',
    blurb: 'Deadly from a hilltop. Cannot shoot what stands beside her.',
    skills: [
      { id: 'pierce', name: 'Piercing Shot', icon: '➶', cd: 3, kind: 'pierce', mult: 1.1, range: [2, 5],
        desc: 'An arrow through every enemy in a straight line, 110% damage.' },
      { id: 'volley', name: 'Ember Volley', icon: '☄', cd: 4, kind: 'nova', radius: 1, mult: 0.8, status: 'burn', range: [2, 4],
        desc: 'Rain fire on a 3×3 patch: 80% damage and Burn.' },
    ],
  },
  mage: {
    name: 'Mage', role: 'Ranged · AoE', hp: 22, move: 4, range: [1, 3],
    dmg: 12, def: 0, spd: 6, hit: 88, color: '#a84a3a', trim: '#f0c98a', weapon: 'staff',
    blurb: 'Glass cannon of the Ninth Banner. Fire solves clustered problems.',
    skills: [
      { id: 'nova', name: 'Ember Nova', icon: '✺', cd: 3, kind: 'nova', radius: 1, mult: 1.0, status: 'burn', range: [1, 3],
        desc: 'Explode a 3×3 patch: 100% damage and Burn. Mind your friends.' },
      { id: 'lance', name: 'Cinder Lance', icon: '♆', cd: 2, kind: 'strike', mult: 1.5, range: [1, 4],
        desc: 'One foe at long range takes 150% damage. Ignores cover.' },
    ],
  },
  cleric: {
    name: 'Cleric', role: 'Support · Healer', hp: 27, move: 5, range: [1, 2],
    dmg: 7, def: 2, spd: 6, hit: 90, color: '#c9b458', trim: '#fff3d0', weapon: 'mace',
    blurb: 'Keeps the banner standing. Her light also burns the unkind.',
    skills: [
      { id: 'mend', name: 'Radiant Mend', icon: '✚', cd: 2, kind: 'heal', amount: 16, range: [0, 3],
        desc: 'Restore 16 HP to one ally within 3 tiles.' },
      { id: 'dawn', name: 'Dawn Chorus', icon: '☀', cd: 4, kind: 'mend', radius: 2, amount: 9, range: [0, 0],
        desc: 'Every ally within 2 tiles recovers 9 HP.' },
    ],
  },
  // ---- the Ashen host (enemy classes) ----
  brute: {
    name: 'Ash Brute', role: 'Melee · Bruiser', hp: 32, move: 4, range: [1, 1],
    dmg: 9, def: 2, spd: 4, hit: 88, color: '#6e3b2e', trim: '#e08a5a', weapon: 'axe',
    blurb: 'Seven feet of soot and bad temper.',
    skills: [
      { id: 'cleave', name: 'Cleave', icon: '◆', cd: 3, kind: 'nova', radius: 1, mult: 0.7, range: [0, 0],
        desc: 'Every adjacent foe takes 70% damage.' },
    ],
  },
  stalker: {
    name: 'Stalker', role: 'Melee · Hunter', hp: 21, move: 6, range: [1, 1],
    dmg: 8, def: 1, spd: 8, hit: 93, color: '#3d3d4a', trim: '#9ab8c9', weapon: 'claws',
    blurb: 'It hunts whoever looks softest.',
    skills: [
      { id: 'rend', name: 'Rend', icon: '✦', cd: 3, kind: 'strike', mult: 1.4, range: [1, 1],
        desc: '140% damage to one adjacent foe.' },
    ],
  },
  hexer: {
    name: 'Hexer', role: 'Ranged · Curser', hp: 18, move: 4, range: [1, 3],
    dmg: 8, def: 0, spd: 6, hit: 88, color: '#4a2e5c', trim: '#b88ae0', weapon: 'orb',
    blurb: 'Her curses smoulder long after the words end.',
    skills: [
      { id: 'hexfire', name: 'Hexfire', icon: '✺', cd: 3, kind: 'nova', radius: 1, mult: 0.9, status: 'burn', range: [1, 3],
        desc: 'A 3×3 patch burns: 90% damage and Burn.' },
    ],
  },
  slinger: {
    name: 'Slinger', role: 'Ranged · Skirmisher', hp: 19, move: 5, range: [2, 3],
    dmg: 7, def: 1, spd: 7, hit: 89, color: '#7a5c3a', trim: '#e8c98a', weapon: 'sling',
    blurb: 'Stones, spite, and excellent aim.',
    skills: [
      { id: 'hail', name: 'Stone Hail', icon: '☄', cd: 3, kind: 'nova', radius: 1, mult: 0.8, range: [2, 3],
        desc: 'A 3×3 patch takes 80% damage.' },
    ],
  },
  warden: {
    name: 'Ash Warden', role: 'Melee · Boss', hp: 44, move: 4, range: [1, 1],
    dmg: 11, def: 4, spd: 5, hit: 92, color: '#2e2a33', trim: '#ff9a4a', weapon: 'greatsword',
    blurb: 'Keeper of the ninth banner’s ashes. He does not intend to share.',
    skills: [
      { id: 'quake', name: 'Ember Quake', icon: '✺', cd: 3, kind: 'nova', radius: 1, mult: 0.9, status: 'burn', range: [0, 0],
        desc: 'The ground itself attacks: adjacent foes burn.' },
      { id: 'execute', name: 'Execution', icon: '♆', cd: 3, kind: 'strike', mult: 1.5, range: [1, 1],
        desc: '150% damage to one adjacent foe.' },
    ],
  },
};

export const HERO_NAMES = {
  knight: 'Ser Brannic', rogue: 'Wisp', archer: 'Yara Flint',
  mage: 'Odile Ember', cleric: 'Sister Maud',
};

// Three hand-built maps, 12 wide × 9 tall. `heroes` and `foes` are
// [classId, x, y] placements. Par is the turn count for an S rating.
export const LEVELS = [
  {
    title: 'I · The Ford of Cinders',
    sub: 'Cross the river. The Ashen host holds the far bank — take it back.',
    par: 5,
    map: [
      '....f...f...',
      '..f....h..f.',
      '.....~~..h..',
      '.f...~~.r...',
      '.....bb.....',
      '..h..~~..f..',
      '.....~~.....',
      '.f...~~..r..',
      '....f...f...',
    ],
    heroes: [['knight', 1, 4], ['rogue', 1, 2], ['archer', 0, 3], ['mage', 0, 5], ['cleric', 1, 6]],
    foes: [['brute', 8, 4], ['stalker', 9, 2], ['slinger', 10, 5], ['hexer', 10, 3], ['stalker', 9, 6]],
  },
  {
    title: 'II · Ruins of the Ninth Banner',
    sub: 'Their hexers nest in the old stones. Cover is life — use it.',
    par: 6,
    map: [
      'f..r....r..f',
      '..r..ff..r..',
      '....f..f....',
      '.h...rr...h.',
      '.....rr.....',
      '.f...ss...f.',
      '....s..s....',
      '..r..ff..r..',
      'f....hh....f',
    ],
    heroes: [['knight', 5, 8], ['rogue', 3, 7], ['archer', 4, 8], ['mage', 7, 8], ['cleric', 6, 7]],
    foes: [['brute', 5, 3], ['brute', 7, 5], ['hexer', 5, 1], ['hexer', 8, 2], ['slinger', 2, 2], ['stalker', 9, 6]],
  },
  {
    title: 'III · The Ash Warden',
    sub: 'He burned the banner. End him on the scorched hill he stole.',
    par: 7,
    map: [
      's...f....f.s',
      '.s....hh..s.',
      '..f..hhhh.f.',
      '....hsssh...',
      '.r..hsssh.r.',
      '....hsssh...',
      '..f..hhhh.f.',
      '.s...ff...s.',
      's..........s',
    ],
    heroes: [['knight', 5, 8], ['rogue', 3, 8], ['archer', 4, 7], ['mage', 7, 7], ['cleric', 6, 8]],
    foes: [['warden', 6, 3], ['brute', 4, 4], ['brute', 8, 4], ['hexer', 5, 1], ['stalker', 2, 5], ['stalker', 9, 5]],
  },
];

export const STATUS = {
  stun: { name: 'Stunned', icon: '✸', color: '#ffe27a' },
  burn: { name: 'Burning', icon: '♨', color: '#ff9a4a' },
  shield: { name: 'Shielded', icon: '⛨', color: '#9ad8ff' },
};
