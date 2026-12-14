// Emberfall Tactics — battle state and rules.
// One object holds the whole battle; render.js only reads it, input.js
// only calls the actions here. Animation is a queue of timed events the
// main loop drains, so rules resolve instantly but play out on screen.

import { CLASSES, HERO_NAMES, LEVELS, TERRAIN } from './data.js';

export const W = 12, H = 9;
export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const inBoard = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

let nextId = 1;
function makeUnit(classId, side, x, y, levelIndex) {
  const c = CLASSES[classId];
  const scale = side === 'foe' ? 1 + levelIndex * 0.05 : 1;
  return {
    id: nextId++, classId, side, x, y,
    name: side === 'hero' ? HERO_NAMES[classId] : c.name,
    hp: Math.round(c.hp * scale), maxHp: Math.round(c.hp * scale),
    moved: false, acted: false, done: false,
    cooldowns: c.skills.map(() => 0),
    stun: 0, burn: 0, shield: 0,
    face: side === 'hero' ? 1 : -1,
    animX: x, animY: y, hop: 0, flash: 0, dead: false, deathT: 0,
  };
}

export function newBattle(levelIndex, carryHp) {
  const L = LEVELS[levelIndex];
  const units = [];
  for (const [cls, x, y] of L.heroes) {
    const u = makeUnit(cls, 'hero', x, y, levelIndex);
    if (carryHp && carryHp[cls] != null) {
      // Between battles the party catches its breath and Maud works:
      // two thirds of every wound closes, the rest carries as a scar.
      u.hp = Math.min(u.maxHp, carryHp[cls] + Math.ceil((u.maxHp - carryHp[cls]) * 2 / 3));
    }
    units.push(u);
  }
  for (const [cls, x, y] of L.foes) units.push(makeUnit(cls, 'foe', x, y, levelIndex));
  return {
    levelIndex, title: L.title, sub: L.sub, par: L.par,
    map: L.map.map(row => row.split('')),
    units, turn: 1, phase: 'hero', // hero | foe | won | lost
    selectedId: null, mode: 'move', // move | attack | skill0 | skill1
    cursor: { x: 1, y: 4 }, hover: null,
    events: [], log: [`${L.title} — your move, Commander.`],
    stats: { dealt: 0, taken: 0, healed: 0, kills: 0, crits: 0 },
    banner: { text: L.title, sub: L.sub, t: 0, dur: 2.6 },
    shake: 0, time: 0, aiTimer: 0, aiQueue: [], undo: null,
  };
}

export const unitAt = (S, x, y) =>
  S.units.find(u => !u.dead && u.x === x && u.y === y) || null;
export const byId = (S, id) => S.units.find(u => u.id === id) || null;
export const heroes = S => S.units.filter(u => u.side === 'hero' && !u.dead);
export const foes = S => S.units.filter(u => u.side === 'foe' && !u.dead);
export const terrainAt = (S, x, y) => TERRAIN[S.map[y][x]];
export const cls = u => CLASSES[u.classId];

// Turn order strip: heroes then foes, fastest first inside each side,
// finished units dimmed. This is the order the eye should plan around.
export function turnOrder(S) {
  const rank = u => (u.side === 'hero' ? 0 : 100) - cls(u).spd;
  return S.units.filter(u => !u.dead).slice().sort((a, b) => rank(a) - rank(b));
}

// Dijkstra over terrain costs. Occupied tiles block passage for foes of
// the mover but allies may be passed through (not stopped on).
export function reachable(S, unit) {
  const budget = cls(unit).move;
  const cost = new Map([[key(unit.x, unit.y), 0]]);
  const prev = new Map();
  const queue = [[0, unit.x, unit.y]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [c, x, y] = queue.shift();
    if (c > cost.get(key(x, y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBoard(nx, ny)) continue;
      const step = terrainAt(S, nx, ny).cost;
      if (!isFinite(step)) continue;
      const occ = unitAt(S, nx, ny);
      if (occ && occ.side !== unit.side) continue;
      const nc = c + step;
      if (nc > budget) continue;
      if (nc < (cost.get(key(nx, ny)) ?? Infinity)) {
        cost.set(key(nx, ny), nc);
        prev.set(key(nx, ny), key(x, y));
        queue.push([nc, nx, ny]);
      }
    }
  }
  const tiles = new Map();
  for (const [k, c] of cost) {
    const [x, y] = k.split(',').map(Number);
    if (unitAt(S, x, y) && !(x === unit.x && y === unit.y)) continue;
    // Rebuild the path for the dotted preview.
    const path = [];
    let cur = k;
    while (cur) { const [px, py] = cur.split(',').map(Number); path.unshift({ x: px, y: py }); cur = prev.get(cur); }
    tiles.set(k, { x, y, cost: c, path });
  }
  return tiles;
}

// Tiles a unit could strike from where it stands (basic attack range),
// or with a skill's range. Height extends ranged attacks by one.
export function rangeTiles(S, unit, range) {
  let [lo, hi] = range;
  if (hi > 1 && terrainAt(S, unit.x, unit.y).height > 0) hi += 1;
  const out = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
    if (d >= lo && d <= hi) out.push({ x, y });
  }
  return out;
}

// The combat forecast both sides share: hit chance and expected damage.
// Cover and height move the numbers; a rogue behind her target doubles.
export function forecast(S, attacker, defender, mult = 1, ignoreCover = false) {
  const a = cls(attacker), d = cls(defender);
  const cover = ignoreCover ? 0 : terrainAt(S, defender.x, defender.y).cover;
  const high = terrainAt(S, attacker.x, attacker.y).height -
               terrainAt(S, defender.x, defender.y).height;
  let hit = a.hit - cover + high * 8;
  hit = Math.max(45, Math.min(100, hit));
  let dmg = Math.max(1, Math.round(a.dmg * mult) - d.def + (high > 0 ? 2 : 0));
  let crit = false;
  if (attacker.classId === 'rogue' && mult === 1) {
    // Behind = attacking from the side the target is not facing.
    const behind = Math.sign(defender.x - attacker.x) === defender.face ||
                   attacker.x === defender.x;
    if (behind) { dmg *= 2; crit = true; }
  }
  return { hit, dmg, crit, cover, high };
}

function pushEvent(S, ev) { S.events.push({ t: 0, ...ev }); }
export function log(S, line) {
  S.log.push(line);
  if (S.log.length > 40) S.log.shift();
}

function applyDamage(S, source, target, rawDmg, opts = {}) {
  let dmg = rawDmg;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, dmg);
    target.shield -= absorbed; dmg -= absorbed;
    if (absorbed) pushEvent(S, { kind: 'float', x: target.x, y: target.y, text: `⛨-${absorbed}`, color: '#9ad8ff' });
  }
  target.hp -= dmg;
  target.flash = 1;
  if (source && source.side === 'hero') S.stats.dealt += dmg;
  if (target.side === 'hero') S.stats.taken += dmg;
  pushEvent(S, {
    kind: 'float', x: target.x, y: target.y,
    text: dmg === 0 ? '⛨ BLOCKED' : opts.crit ? `${dmg} CRIT!` : `-${dmg}`,
    color: dmg === 0 ? '#9ad8ff' : opts.crit ? '#ffd24a' : (target.side === 'hero' ? '#ff8a7a' : '#ffffff'),
    big: opts.crit,
  });
  pushEvent(S, { kind: 'burst', x: target.x, y: target.y, color: opts.color || '#ffb35c', n: opts.crit ? 22 : 12 });
  if (opts.status === 'stun' && target.hp > 0) {
    target.stun = 1;
    pushEvent(S, { kind: 'float', x: target.x, y: target.y, text: '✸ STUNNED', color: '#ffe27a' });
    pushEvent(S, { kind: 'sound', name: 'stun' });
    log(S, `${target.name} is stunned!`);
  }
  if (opts.status === 'burn' && target.hp > 0) { target.burn = 2; }
  if (target.hp <= 0 && !target.dead) {
    target.hp = 0; target.dead = true; target.deathT = 0;
    if (source && source.side === 'hero') S.stats.kills++;
    log(S, `${target.name} falls${source ? ' to ' + source.name : ''}.`);
    pushEvent(S, { kind: 'burst', x: target.x, y: target.y, color: '#e8e0d0', n: 26 });
    pushEvent(S, { kind: 'sound', name: 'fall' });
  }
  checkEnd(S);
  return dmg;
}

function applyHeal(S, source, target, amount, shield = 0) {
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  if (shield) target.shield = Math.max(target.shield, shield);
  if (source.side === 'hero') S.stats.healed += healed;
  pushEvent(S, {
    kind: 'float', x: target.x, y: target.y,
    text: shield && !healed ? `⛨${shield}` : `+${healed}`,
    color: shield && !healed ? '#9ad8ff' : '#8affa8',
  });
  pushEvent(S, { kind: 'burst', x: target.x, y: target.y, color: '#8affa8', n: 10, rise: true });
}

function checkEnd(S) {
  if (S.phase === 'won' || S.phase === 'lost') return;
  if (foes(S).length === 0) {
    S.phase = 'won';
    S.banner = { text: 'VICTORY', sub: victoryLine(S), t: 0, dur: 999 };
    pushEvent(S, { kind: 'sound', name: 'victory' });
    log(S, 'The field is yours.');
  } else if (heroes(S).length === 0) {
    S.phase = 'lost';
    S.banner = { text: 'THE BANNER FALLS', sub: 'The ashes keep their secret… this time.', t: 0, dur: 999 };
    pushEvent(S, { kind: 'sound', name: 'defeat' });
  }
}

export function rating(S) {
  const alive = heroes(S).length;
  if (S.turn <= S.par && alive === 5) return 'S';
  if (S.turn <= S.par + 2 && alive >= 4) return 'A';
  if (alive >= 3) return 'B';
  return 'C';
}
function victoryLine(S) {
  return `Cleared in ${S.turn} turns · ${heroes(S).length}/5 standing · Rank ${rating(S)}`;
}

// ---- player actions -------------------------------------------------

export function select(S, unit) {
  S.selectedId = unit ? unit.id : null;
  S.mode = unit && !unit.moved ? 'move' : 'attack';
  if (unit) S.cursor = { x: unit.x, y: unit.y };
}

export function doMove(S, unit, tile) {
  if (unit.dead || unit.done || unit.moved) return false;
  const reach = reachable(S, unit);
  const dest = reach.get(key(tile.x, tile.y));
  if (!dest) return false;
  // Remember where this move began so the player can take it back
  // before the unit acts — misclicks should not cost a hero.
  if (unit.side === 'hero') S.undo = { unitId: unit.id, x: unit.x, y: unit.y, face: unit.face };
  unit.face = tile.x >= unit.x ? 1 : -1;
  pushEvent(S, { kind: 'walk', unitId: unit.id, path: dest.path, dur: 0.16 * dest.path.length });
  unit.x = tile.x; unit.y = tile.y;
  unit.moved = true;
  S.mode = 'attack';
  pushEvent(S, { kind: 'sound', name: 'step' });
  return true;
}

function strike(S, attacker, defender, mult, opts = {}) {
  const f = forecast(S, attacker, defender, mult, opts.ignoreCover);
  attacker.face = defender.x >= attacker.x ? 1 : -1;
  const ranged = dist(attacker, defender) > 1;
  pushEvent(S, {
    kind: ranged ? 'projectile' : 'lunge', unitId: attacker.id,
    from: { x: attacker.x, y: attacker.y }, to: { x: defender.x, y: defender.y },
    color: cls(attacker).trim, dur: ranged ? 0.42 : 0.34,
  });
  pushEvent(S, { kind: 'sound', name: ranged ? 'shoot' : 'swing' });
  const roll = Math.random() * 100;
  if (roll > f.hit) {
    // Say why it missed: cover and low ground are the usual culprits,
    // and the player should learn the terrain from the feedback.
    const why = f.cover >= 20 ? ' — cover!' : f.high < 0 ? ' — uphill!' : '';
    pushEvent(S, { kind: 'float', x: defender.x, y: defender.y, text: 'MISS' + why, color: '#c9c2b8', delay: 0.3 });
    pushEvent(S, { kind: 'sound', name: 'miss' });
    log(S, `${attacker.name} misses ${defender.name} (${f.hit}%${f.cover ? `, cover -${f.cover}%` : ''}).`);
    return;
  }
  if (f.crit) S.stats.crits++;
  // Damage lands a beat after the swing so the eye can follow it.
  pushEvent(S, { kind: 'delayed', delay: ranged ? 0.34 : 0.18, run: () => {
    applyDamage(S, attacker, defender, f.dmg, { crit: f.crit, status: opts.status, color: opts.color });
    pushEvent(S, { kind: 'sound', name: f.crit ? 'crit' : 'hit' });
    if (f.crit) S.shake = Math.max(S.shake, 0.35);
  }});
  log(S, `${attacker.name} hits ${defender.name} for ${f.dmg}${f.crit ? ' — from behind!' : ''}.`);
}

export function doAttack(S, unit, target) {
  if (unit.dead || unit.done || unit.acted || !target || target.dead) return false;
  strike(S, unit, target, 1);
  finishAction(S, unit);
  return true;
}

// Skills resolve by kind. `tile` is where the player aimed (a unit's
// tile for strike/heal, a patch centre for nova, a direction for pierce).
export function doSkill(S, unit, skillIndex, tile) {
  const skill = cls(unit).skills[skillIndex];
  if (!skill || unit.dead || unit.done || unit.acted || unit.cooldowns[skillIndex] > 0) return false;
  const foesHit = [], alliesHit = [];
  if (skill.kind === 'strike') {
    const t = unitAt(S, tile.x, tile.y);
    if (!t || t.side === unit.side) return false;
    strike(S, unit, t, skill.mult, { status: skill.status, ignoreCover: skill.id === 'lance', color: '#ff9a4a' });
  } else if (skill.kind === 'heal') {
    const t = unitAt(S, tile.x, tile.y);
    if (!t || t.side !== unit.side || t.hp >= t.maxHp) return false;
    pushEvent(S, { kind: 'sound', name: 'heal' });
    applyHeal(S, unit, t, skill.amount);
    log(S, `${unit.name} mends ${t.name}.`);
  } else if (skill.kind === 'nova' || skill.kind === 'mend') {
    const centre = skill.range[1] === 0 ? { x: unit.x, y: unit.y } : tile;
    for (const u of S.units) {
      if (u.dead || Math.max(Math.abs(u.x - centre.x), Math.abs(u.y - centre.y)) > skill.radius) continue;
      if (skill.kind === 'nova' && u.side !== unit.side) foesHit.push(u);
      // A mage's nova is honest fire: it burns friends in the patch too,
      // at half strength — positioning matters.
      if (skill.kind === 'nova' && u.side === unit.side && u.id !== unit.id && unit.classId === 'mage') alliesHit.push(u);
      if (skill.kind === 'mend' && u.side === unit.side) alliesHit.push(u);
    }
    // Refuse to spend a cooldown on empty ground or a party at full
    // health: a wasted skill should be a choice, never a misclick.
    if (skill.kind === 'nova' && foesHit.length === 0) return false;
    if (skill.kind === 'mend' && (alliesHit.length === 0 ||
        (!skill.shield && alliesHit.every(u => u.hp >= u.maxHp)))) return false;
    pushEvent(S, { kind: 'nova', x: centre.x, y: centre.y, radius: skill.radius, color: skill.kind === 'mend' ? '#8affa8' : '#ff8a3a' });
    pushEvent(S, { kind: 'sound', name: skill.kind === 'mend' ? 'heal' : 'nova' });
    if (skill.kind === 'nova') S.shake = Math.max(S.shake, 0.3);
    for (const t of foesHit) {
      const f = forecast(S, unit, t, skill.mult);
      pushEvent(S, { kind: 'delayed', delay: 0.22, run: () =>
        applyDamage(S, unit, t, f.dmg, { status: skill.status, color: '#ff8a3a' }) });
    }
    for (const t of alliesHit) {
      if (skill.kind === 'mend') applyHeal(S, unit, t, skill.amount, skill.shield || 0);
      else pushEvent(S, { kind: 'delayed', delay: 0.22, run: () =>
        applyDamage(S, unit, t, Math.ceil(cls(unit).dmg * skill.mult / 2), { color: '#ff8a3a' }) });
    }
    log(S, `${unit.name} unleashes ${skill.name}!`);
  } else if (skill.kind === 'pierce') {
    const dx = Math.sign(tile.x - unit.x), dy = Math.sign(tile.y - unit.y);
    // A straight line means a straight line: rows and columns only,
    // never a diagonal thread through the corners of tiles.
    if ((dx === 0 && dy === 0) || (dx !== 0 && dy !== 0)) return false;
    let x = unit.x + dx, y = unit.y + dy, steps = 0;
    const end = { x: unit.x, y: unit.y };
    while (inBoard(x, y) && steps < 5) {
      end.x = x; end.y = y;
      const t = unitAt(S, x, y);
      if (t && t.side !== unit.side) foesHit.push(t);
      x += dx; y += dy; steps++;
    }
    if (foesHit.length === 0) return false;
    pushEvent(S, { kind: 'projectile', unitId: unit.id, from: { x: unit.x, y: unit.y }, to: end, color: '#ffe27a', dur: 0.5 });
    pushEvent(S, { kind: 'sound', name: 'shoot' });
    for (const t of foesHit) {
      const f = forecast(S, unit, t, skill.mult, true);
      pushEvent(S, { kind: 'delayed', delay: 0.3, run: () => applyDamage(S, unit, t, f.dmg, { color: '#ffe27a' }) });
    }
    log(S, `${unit.name}'s arrow threads ${foesHit.length} foe${foesHit.length === 1 ? '' : 's'}.`);
  } else if (skill.kind === 'dash') {
    unit.moved = false;
    S.mode = 'move';
    unit.cooldowns[skillIndex] = skill.cd;
    pushEvent(S, { kind: 'burst', x: unit.x, y: unit.y, color: '#c9b8e8', n: 14 });
    pushEvent(S, { kind: 'sound', name: 'dash' });
    log(S, `${unit.name} slips away — move again.`);
    return true; // dash does not end the activation
  }
  unit.cooldowns[skillIndex] = skill.cd;
  finishAction(S, unit);
  return true;
}

function finishAction(S, unit) {
  unit.acted = true; unit.done = true;
  if (S.undo && S.undo.unitId === unit.id) S.undo = null;
  if (S.selectedId === unit.id) { S.selectedId = null; S.mode = 'move'; }
  if (S.phase === 'hero' && heroes(S).every(u => u.done)) {
    // Everyone has acted: hand over without making the player hunt
    // for the End Turn button.
    setTimeout(() => { if (S.phase === 'hero') endHeroTurn(S); }, 650);
  }
}

export function waitUnit(S, unit) {
  if (unit.dead || unit.done) return false;
  // Waiting is guarding: brace behind the shield for the enemy turn.
  unit.shield = Math.max(unit.shield, 4);
  pushEvent(S, { kind: 'float', x: unit.x, y: unit.y, text: '⛨ GUARD +4', color: '#9ad8ff' });
  pushEvent(S, { kind: 'sound', name: 'shield' });
  log(S, `${unit.name} guards (shield 4).`);
  finishAction(S, unit);
  return true;
}

// Take back the selected hero's move, as long as they have not acted.
export function undoMove(S, unit) {
  if (!S.undo || !unit || S.undo.unitId !== unit.id || unit.acted || unit.done) return false;
  if (unitAt(S, S.undo.x, S.undo.y)) return false;
  unit.x = S.undo.x; unit.y = S.undo.y; unit.face = S.undo.face;
  unit.moved = false;
  S.undo = null;
  S.mode = 'move';
  pushEvent(S, { kind: 'sound', name: 'dash' });
  log(S, `${unit.name} steps back — move again.`);
  return true;
}

// ---- turn flow ------------------------------------------------------

function startOfTurnTicks(S, side) {
  for (const u of S.units) {
    if (u.dead || u.side !== side) continue;
    u.moved = false; u.acted = false; u.done = false;
    u.cooldowns = u.cooldowns.map(c => Math.max(0, c - 1));
    if (u.burn > 0) {
      u.burn--;
      pushEvent(S, { kind: 'float', x: u.x, y: u.y, text: '♨-3', color: '#ff9a4a' });
      pushEvent(S, { kind: 'sound', name: 'burn' });
      applyDamage(S, null, u, 3, { color: '#ff8a3a' });
    }
    if (u.stun > 0 && !u.dead) {
      u.stun = 0; u.done = true; u.moved = true; u.acted = true;
      log(S, `${u.name} is stunned and loses the turn.`);
      pushEvent(S, { kind: 'float', x: u.x, y: u.y, text: '✸ STUNNED', color: '#ffe27a' });
    }
  }
}

export function endHeroTurn(S) {
  if (S.phase !== 'hero') return false;
  // Let the last swing land before the enemy moves: damage still in
  // flight must not resolve in the middle of the AI's turn.
  if (S.events.some(ev => ev.kind === 'delayed' && !ev.fired)) return false;
  S.selectedId = null;
  S.undo = null;
  S.phase = 'foe';
  S.banner = { text: 'ENEMY TURN', sub: '', t: 0, dur: 1.1 };
  startOfTurnTicks(S, 'foe');
  if (S.phase !== 'foe') return true; // burn finished the battle
  S.aiQueue = foes(S).filter(u => !u.done)
    .sort((a, b) => cls(b).spd - cls(a).spd).map(u => u.id);
  S.aiTimer = 0.9;
  pushEvent(S, { kind: 'sound', name: 'turn' });
  return true;
}

function endFoeTurn(S) {
  S.turn++;
  S.phase = 'hero';
  S.banner = { text: `TURN ${S.turn}`, sub: 'Your move, Commander.', t: 0, dur: 1.1 };
  startOfTurnTicks(S, 'hero');
  if (S.phase !== 'hero') return; // burn claimed the last hero
  const first = heroes(S).find(u => !u.done);
  if (first) select(S, first);
  pushEvent(S, { kind: 'sound', name: 'turn' });
  checkEnd(S);
}

// ---- enemy AI -------------------------------------------------------
// Each foe scores every tile it can reach by the best attack available
// from there (kill > wound the soft > wound anyone), with small bonuses
// for cover and high ground and a penalty for standing in a mage's
// nova. Healers and the wounded draw extra attention: the Ashen host
// has read the same tactics primer you have.

function aiBestAction(S, unit) {
  const reach = reachable(S, unit);
  let best = null;
  const consider = (score, plan) => { if (!best || score > best.score) best = { score, ...plan }; };
  for (const tile of reach.values()) {
    const from = { x: tile.x, y: tile.y };
    const coverBonus = terrainAt(S, tile.x, tile.y).cover * 0.04 +
                       terrainAt(S, tile.x, tile.y).height * 0.8;
    const ghost = { ...unit, x: tile.x, y: tile.y };
    // Basic attacks and strike skills from this tile.
    const attacks = [{ mult: 1, skillIndex: -1, range: cls(unit).range }];
    cls(unit).skills.forEach((s, i) => {
      if (unit.cooldowns[i] === 0 && (s.kind === 'strike' || s.kind === 'nova') && s.range[1] > 0)
        attacks.push({ mult: s.mult, skillIndex: i, range: s.range, skill: s });
    });
    for (const atk of attacks) {
      for (const target of heroes(S)) {
        const d = dist(from, target);
        let hi = atk.range[1];
        if (hi > 1 && terrainAt(S, tile.x, tile.y).height > 0) hi += 1;
        if (d < atk.range[0] || d > hi) continue;
        const f = forecast(S, ghost, target, atk.mult);
        let score = f.dmg * (f.hit / 100) + coverBonus;
        if (f.dmg >= target.hp + target.shield) score += 30;          // secure the kill
        if (target.classId === 'cleric') score += 2.5;                 // cut the healer
        if (target.classId === 'mage') score += 1.5;
        score += (1 - target.hp / target.maxHp) * 3.5;                 // finish the wounded
        if (atk.skillIndex >= 0) score += 1.5;                         // spend the good stuff
        if (atk.skill && atk.skill.kind === 'nova') {
          const caught = heroes(S).filter(h =>
            Math.max(Math.abs(h.x - target.x), Math.abs(h.y - target.y)) <= atk.skill.radius).length;
          score += (caught - 1) * 6;
        }
        consider(score, { tile, targetId: target.id, skillIndex: atk.skillIndex, aim: { x: target.x, y: target.y } });
      }
    }
    // Self-centred novas (brute cleave, warden quake) from this tile.
    cls(unit).skills.forEach((s, i) => {
      if (unit.cooldowns[i] > 0 || s.kind !== 'nova' || s.range[1] !== 0) return;
      const caught = heroes(S).filter(h =>
        Math.max(Math.abs(h.x - tile.x), Math.abs(h.y - tile.y)) <= s.radius);
      if (!caught.length) return;
      const score = caught.length * cls(unit).dmg * s.mult * 0.8 + coverBonus + 2;
      consider(score, { tile, targetId: caught[0].id, skillIndex: i, aim: { x: tile.x, y: tile.y } });
    });
    // No attack from here: value closing the distance instead.
    const nearest = Math.min(...heroes(S).map(h => dist(from, h)));
    consider(coverBonus - nearest * 0.55, { tile, targetId: null, skillIndex: -1 });
  }
  return best;
}

export function stepAI(S, dt) {
  if (S.phase !== 'foe') return;
  S.aiTimer -= dt;
  if (S.aiTimer > 0) return;
  const id = S.aiQueue.shift();
  if (id == null) { endFoeTurn(S); return; }
  const unit = byId(S, id);
  if (!unit || unit.dead || unit.done) { S.aiTimer = 0.05; return; }
  if (heroes(S).length === 0) { checkEnd(S); return; }
  const plan = aiBestAction(S, unit);
  if (plan) {
    if (plan.tile.x !== unit.x || plan.tile.y !== unit.y) doMove(S, unit, plan.tile);
    if (plan.targetId != null) {
      const target = byId(S, plan.targetId);
      if (target && !target.dead) {
        if (plan.skillIndex >= 0) doSkill(S, unit, plan.skillIndex, plan.aim);
        else doAttack(S, unit, target);
      }
    }
  }
  if (!unit.done) { unit.done = true; unit.acted = true; }
  S.aiTimer = 0.85;
  if (S.phase === 'foe' && S.aiQueue.length === 0) S.aiTimer = Math.max(S.aiTimer, 0.7);
}

// Advance animation state: event clocks, unit glides, flashes, deaths.
export function tick(S, dt) {
  S.time += dt;
  if (S.banner && S.banner.t < S.banner.dur) S.banner.t += dt;
  S.shake = Math.max(0, S.shake - dt * 1.6);
  for (const u of S.units) {
    u.flash = Math.max(0, u.flash - dt * 3);
    if (u.dead) u.deathT += dt;
    const dx = u.x - u.animX, dy = u.y - u.animY;
    const d = Math.hypot(dx, dy);
    if (d > 0.001) {
      const step = Math.min(d, dt * 5.2);
      u.animX += dx / d * step; u.animY += dy / d * step;
      u.hop = Math.abs(Math.sin(S.time * 14 + u.id)) * 0.14;
    } else u.hop = 0;
  }
  for (const ev of S.events) {
    ev.t += dt;
    if (ev.kind === 'delayed' && !ev.fired && ev.t >= (ev.delay || 0)) { ev.fired = true; ev.run(); }
  }
  S.events = S.events.filter(ev => {
    const life = ev.dur || (ev.kind === 'float' ? 1.15 : ev.kind === 'burst' ? 0.6 :
      ev.kind === 'nova' ? 0.55 : ev.kind === 'delayed' ? (ev.delay || 0) + 0.05 : 0.5);
    return ev.t < life + (ev.delay && ev.kind === 'float' ? ev.delay : 0);
  });
  stepAI(S, dt);
}
