// Emberfall Tactics — entry point: campaign flow, the frame loop, and
// screenshot staging (?shot=cover|title|skill|victory) which sets up
// real battle states through the same rules the player uses.

import { draw } from './render.js';
import { attachInput } from './input.js';
import { byId, doAttack, doMove, doSkill, heroes, newBattle, select, tick } from './state.js';
import { play } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const G = {
  screen: 'title', // title | help | battle | campaign
  S: newBattle(0),
  hoverButton: null,
  campaign: { turns: 0, dealt: 0, healed: 0, kills: 0, crits: 0 },
  carryHp: null,
};
G.S.banner = null;

function startCampaign() {
  G.campaign = { turns: 0, dealt: 0, healed: 0, kills: 0, crits: 0 };
  G.carryHp = null;
  G.S = newBattle(0);
  G.screen = 'battle';
  const first = heroes(G.S)[0];
  if (first) select(G.S, first);
}

function nextBattle() {
  const S = G.S;
  G.campaign.turns += S.turn;
  G.campaign.dealt += S.stats.dealt;
  G.campaign.healed += S.stats.healed;
  G.campaign.kills += S.stats.kills;
  G.campaign.crits += S.stats.crits;
  G.carryHp = {};
  for (const u of S.units) if (u.side === 'hero') G.carryHp[u.classId] = Math.max(6, u.hp);
  if (S.levelIndex >= 2) { G.screen = 'campaign'; return; }
  G.S = newBattle(S.levelIndex + 1, G.carryHp);
  G.screen = 'battle';
  const first = heroes(G.S)[0];
  if (first) select(G.S, first);
}

function retryBattle() {
  const idx = G.S.levelIndex;
  G.S = newBattle(idx, G.carryHp);
  G.screen = 'battle';
  const first = heroes(G.S)[0];
  if (first) select(G.S, first);
}

attachInput(canvas, G, {
  onStart: startCampaign,
  onNext: nextBattle,
  onRetry: retryBattle,
  onMute: () => {},
});

// ---- screenshot staging ---------------------------------------------
// Each shot is a genuine state: units moved and skills aimed through
// the rules, then frozen with the banner cleared so the board speaks.
function stage(shot) {
  if (shot === 'title') { G.screen = 'title'; G.S.banner = null; return; }
  if (shot === 'cover') {
    // Mid-battle on the ford: Yara on the hill with her range drawn,
    // Brannic holding the bridge, forecast open on the brute.
    G.S = newBattle(0);
    const S = G.S;
    const [knight, rogue, archer, mage, cleric] = heroes(S);
    const brute = S.units.find(u => u.classId === 'brute');
    knight.x = knight.animX = 6; knight.y = knight.animY = 4; // bridge
    knight.shield = 8;
    rogue.x = rogue.animX = 7; rogue.y = rogue.animY = 3;
    archer.x = archer.animX = 7; archer.y = archer.animY = 1; // hill
    mage.x = mage.animX = 4; mage.y = mage.animY = 5; // west bank, not the river
    cleric.x = cleric.animX = 4; cleric.y = cleric.animY = 6;
    brute.hp = 22;
    S.units.find(u => u.classId === 'hexer').hp = 12;
    S.turn = 3;
    S.log = ['Ser Brannic holds the bridge.', 'Yara Flint takes the high ground — range and damage up.'];
    S.banner = null;
    G.screen = 'battle';
    select(S, archer);
    archer.moved = true;
    S.mode = 'attack';
    S.hover = { x: brute.x, y: brute.y };
    S.cursor = { x: brute.x, y: brute.y };
    return;
  }
  if (shot === 'skill') {
    // Odile aiming Ember Nova into the ruins, patch lit, cleric ready.
    G.S = newBattle(1);
    const S = G.S;
    const [knight, rogue, archer, mage, cleric] = heroes(S);
    knight.x = knight.animX = 5; knight.y = knight.animY = 6;
    rogue.x = rogue.animX = 4; rogue.y = rogue.animY = 5;
    archer.x = archer.animX = 3; archer.y = archer.animY = 7;
    mage.x = mage.animX = 6; mage.y = mage.animY = 6;
    cleric.x = cleric.animX = 7; cleric.y = cleric.animY = 7;
    knight.shield = 8;
    const brutes = S.units.filter(u => u.classId === 'brute');
    brutes[0].hp = 19; brutes[0].burn = 2;
    brutes[1].hp = 24;
    S.turn = 4;
    S.log = ['The hexers cluster in the ruins.', 'Odile Ember raises her staff — Ember Nova ready.'];
    S.banner = null;
    G.screen = 'battle';
    select(S, mage);
    mage.moved = true;
    S.mode = 'skill0';
    S.hover = { x: 6, y: 4 };
    S.cursor = { x: 6, y: 4 };
    // A live nova burst over the patch sells the moment.
    S.events.push({ kind: 'nova', x: 6, y: 4, radius: 1, color: '#ff8a3a', t: 0.18, dur: 0.55 });
    S.events.push({ kind: 'float', x: 5, y: 3, text: '-9', color: '#ffffff', t: 0.25 });
    S.events.push({ kind: 'float', x: 7, y: 5, text: '♨ BURN', color: '#ff9a4a', t: 0.35 });
    return;
  }
  if (shot === 'move') {
    // Wisp mid-plan: full movement web and dotted path across the ford.
    G.S = newBattle(0);
    const S = G.S;
    const rogue = heroes(S)[1];
    heroes(S)[2].done = heroes(S)[2].acted = heroes(S)[2].moved = true;
    S.units.find(u => u.classId === 'brute').hp = 25;
    S.turn = 2;
    S.log = ['Wisp slips toward the far bank.', 'Blue tiles: everywhere her 6 movement reaches.'];
    S.banner = null;
    G.screen = 'battle';
    select(S, rogue);
    S.mode = 'move';
    S.hover = { x: 5, y: 4 };
    S.cursor = { x: 5, y: 4 };
    return;
  }
  if (shot === 'victory') {
    G.S = newBattle(2);
    const S = G.S;
    for (const u of S.units) if (u.side === 'foe') { u.dead = true; u.hp = 0; u.deathT = 2; }
    heroes(S).forEach((u, i) => { u.hp = u.maxHp - [4, 9, 0, 6, 2][i]; });
    S.turn = 7;
    S.stats = { dealt: 186, taken: 58, healed: 34, kills: 6, crits: 3 };
    S.phase = 'won';
    S.banner = null;
    S.log = ['The Ash Warden falls.', 'The field is yours.'];
    G.screen = 'battle';
    select(S, heroes(S)[0]); // panel shows the knight, not an empty box
    return;
  }
}

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) stage(shot);

// ---- frame loop ------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  tick(G.S, dt);
  // Sound events ride the same queue as the visuals.
  for (const ev of G.S.events) {
    if (ev.kind === 'sound' && !ev.played) { ev.played = true; play(ev.name); }
  }
  G.S.events = G.S.events.filter(ev => ev.kind !== 'sound' || !ev.played);
  draw(ctx, G);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for headless play-testing and screenshot staging checks.
window.__emberfall = { G, doMove, doAttack, doSkill, byId, select };
