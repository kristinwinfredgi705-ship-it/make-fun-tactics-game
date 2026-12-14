// Emberfall Tactics — mouse and keyboard, unified into game actions.
// Clicking a hero selects, a blue tile moves, a red-ringed foe attacks;
// the keyboard cursor can do everything the mouse can.

import { buttons, tileFromScreen } from './render.js';
import { byId, cls, doAttack, doMove, doSkill, endHeroTurn, heroes, key, rangeTiles, reachable, select, undoMove, unitAt, waitUnit } from './state.js';
import { ensureAudio, play, startDrone, toggleMute } from './audio.js';

export function attachInput(canvas, G, hooks) {
  const pos = ev => {
    const r = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - r.left) * canvas.width / r.width,
      y: (ev.clientY - r.top) * canvas.height / r.height,
    };
  };
  const buttonAt = p => buttons(G).find(b =>
    p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) || null;

  canvas.addEventListener('mousemove', ev => {
    const p = pos(ev);
    const b = buttonAt(p);
    G.hoverButton = b ? b.id : null;
    canvas.style.cursor = b && !b.disabled ? 'pointer' : 'default';
    if (G.screen === 'battle') {
      G.S.hover = tileFromScreen(G.S, p.x, p.y);
      if (G.S.hover) G.S.cursor = { ...G.S.hover };
    }
  });
  canvas.addEventListener('mouseleave', () => { G.S.hover = null; G.hoverButton = null; });

  canvas.addEventListener('click', ev => {
    ensureAudio(); startDrone();
    const p = pos(ev);
    const b = buttonAt(p);
    if (b) { if (!b.disabled) pressButton(G, b.id, hooks); return; }
    if (G.screen !== 'battle' || G.S.phase !== 'hero') return;
    const tile = tileFromScreen(G.S, p.x, p.y);
    if (tile) activateTile(G, tile);
  });

  window.addEventListener('keydown', ev => {
    ensureAudio(); startDrone();
    const S = G.S;
    const k = ev.key.toLowerCase();
    if (k === 'm') { play('select'); hooks.onMute(toggleMute()); return; }
    if (G.screen === 'title' && (k === 'enter' || k === ' ')) { pressButton(G, 'start', hooks); return; }
    if (G.screen === 'help' && (k === 'escape' || k === 'enter')) { pressButton(G, 'back', hooks); return; }
    if (G.screen !== 'battle') return;
    if (ev.repeat && k !== 'arrowup' && k !== 'arrowdown' && k !== 'arrowleft' && k !== 'arrowright') return;
    if (S.phase === 'won' && k === 'enter') { pressButton(G, 'next', hooks); return; }
    if (S.phase === 'lost' && k === 'enter') { pressButton(G, 'retry', hooks); return; }
    if (S.phase !== 'hero') return;
    const dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
      arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
    if (dirs[k]) {
      ev.preventDefault();
      S.cursor.x = Math.max(0, Math.min(11, S.cursor.x + dirs[k][0]));
      S.cursor.y = Math.max(0, Math.min(8, S.cursor.y + dirs[k][1]));
      S.hover = null;
      play('step');
    } else if (k === 'enter') {
      activateTile(G, { ...S.cursor });
    } else if (k === 'tab') {
      ev.preventDefault();
      cycleHero(G);
    } else if (k === 'e') {
      if (endHeroTurn(S)) play('turn'); else play('error');
    } else if (k === 'u') {
      const sel = byId(S, S.selectedId);
      if (sel && undoMove(S, sel)) play('select'); else play('error');
    } else if (k === 'escape') {
      select(S, null); play('select');
    } else if (k === ' ') {
      ev.preventDefault();
      const sel = byId(S, S.selectedId);
      if (sel && !sel.acted) { S.mode = 'attack'; play('select'); }
    } else if (k === '1' || k === '2') {
      pressButton(G, 'skill' + (Number(k) - 1), hooks);
    } else if (k === 'q') {
      const sel = byId(S, S.selectedId);
      if (sel && !sel.done) { waitUnit(S, sel); play('select'); cycleHero(G); }
    }
  });
}

export function cycleHero(G) {
  const S = G.S;
  const ready = heroes(S).filter(u => !u.done);
  if (!ready.length) return;
  const idx = ready.findIndex(u => u.id === S.selectedId);
  const next = ready[(idx + 1) % ready.length];
  select(S, next);
  play('select');
}

function pressButton(G, id, hooks) {
  const S = G.S;
  play('select');
  if (id === 'start') hooks.onStart();
  else if (id === 'help') G.screen = 'help';
  else if (id === 'back') G.screen = 'title';
  else if (id === 'next') hooks.onNext();
  else if (id === 'retry') hooks.onRetry();
  else if (id === 'again') hooks.onStart();
  else if (id === 'endturn') { if (endHeroTurn(S)) play('turn'); else play('error'); }
  else if (id === 'attack') { S.mode = 'attack'; }
  else if (id === 'wait') {
    const sel = byId(S, S.selectedId);
    if (sel) { waitUnit(S, sel); cycleHero(G); }
  } else if (id === 'undo') {
    const sel = byId(S, S.selectedId);
    if (!sel || !undoMove(S, sel)) play('error');
  } else if (id.startsWith('skill')) {
    const sel = byId(S, S.selectedId);
    if (!sel) return;
    const i = Number(id.slice(5));
    const skill = cls(sel).skills[i];
    if (!skill || sel.cooldowns[i] > 0 || sel.acted) { play('error'); return; }
    if (skill.kind === 'dash' || (skill.range[1] === 0)) {
      // Self-centred skills fire immediately — no aiming needed.
      if (doSkill(S, sel, i, { x: sel.x, y: sel.y })) afterAction(G, sel);
      else play('error');
    } else {
      S.mode = 'skill' + i;
    }
  }
}

function afterAction(G, unit) {
  if (unit.done) cycleHero(G);
}

// The one verb: "activate this tile" — select, move, attack, or aim a
// skill, depending on mode and what stands there.
export function activateTile(G, tile) {
  const S = G.S;
  S.cursor = { ...tile };
  const sel = byId(S, S.selectedId);
  const occupant = unitAt(S, tile.x, tile.y);

  // Clicking the selected hero again toggles move/attack, and cancels
  // skill aiming — the fastest way out of a mode you did not mean.
  const aimingHeal = sel && S.mode.startsWith('skill') &&
    cls(sel).skills[Number(S.mode.slice(5))]?.kind === 'heal';
  if (sel && occupant && occupant.id === sel.id && !sel.done && !aimingHeal) {
    S.mode = S.mode === 'move' ? 'attack' : sel.moved ? 'attack' : 'move';
    play('select');
    return;
  }
  if (sel && !sel.done && S.mode.startsWith('skill')) {
    const i = Number(S.mode.slice(5));
    const skill = cls(sel).skills[i];
    const inRange = rangeTiles(S, sel, skill.range)
      .some(t => t.x === tile.x && t.y === tile.y);
    if (inRange && doSkill(S, sel, i, tile)) { afterAction(G, sel); return; }
    play('error');
    return;
  }
  if (sel && !sel.done && S.mode === 'attack' && occupant && occupant.side === 'foe') {
    const inRange = rangeTiles(S, sel, cls(sel).range)
      .some(t => t.x === tile.x && t.y === tile.y);
    if (inRange) { doAttack(S, sel, occupant); afterAction(G, sel); return; }
    play('error');
    return;
  }
  if (occupant && occupant.side === 'hero' && !occupant.done) {
    select(S, occupant); play('select'); return;
  }
  if (sel && !sel.moved && !sel.done) {
    if (reachable(S, sel).has(key(tile.x, tile.y)) &&
        !(tile.x === sel.x && tile.y === sel.y)) {
      doMove(S, sel, tile);
      return;
    }
  }
  if (occupant && occupant.side === 'hero') { select(S, occupant); play('select'); return; }
  if (sel && !sel.done) {
    // Clicking elsewhere while a hero is mid-activation: if they have
    // not moved, treat it as "show me movement again".
    S.mode = sel.moved ? 'attack' : 'move';
  }
}
