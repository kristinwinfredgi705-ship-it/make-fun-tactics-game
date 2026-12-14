// Emberfall Tactics — all art is drawn in code on one canvas:
// an isometric board, chibi units with class silhouettes, terrain
// props, particles, and the whole interface. No images, no fonts
// beyond the system stack.

import { CLASSES, STATUS } from './data.js';
import { W, H, byId, cls, dist, forecast, heroes, foes, key, rangeTiles, reachable, rating, terrainAt, turnOrder, unitAt } from './state.js';

export const VIEW = { w: 1280, h: 800 };
const TW = 90, TH = 45, OX = 442, OY = 184;
export const PANEL_X = 976;

export function iso(x, y, height = 0) {
  return { x: OX + (x - y) * TW / 2, y: OY + (x + y) * TH / 2 - height * 15 };
}

// Picking: test diamonds front-to-back so tall tiles win their pixels.
export function tileFromScreen(S, mx, my) {
  let best = null, bestScore = 1e9;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = iso(x, y, terrainAt(S, x, y).height);
    const score = Math.abs(mx - c.x) / (TW / 2) + Math.abs(my - c.y) / (TH / 2);
    if (score < 1 && score < bestScore) { bestScore = score; best = { x, y }; }
  }
  return best;
}

const hash = (x, y, n) => {
  let v = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(ctx, s, x, y, size = 15, color = '#f3ead8', align = 'left', weight = '600') {
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}
function diamond(ctx, cx, cy, w = TW, h = TH) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - h / 2); ctx.lineTo(cx + w / 2, cy);
  ctx.lineTo(cx, cy + h / 2); ctx.lineTo(cx - w / 2, cy);
  ctx.closePath();
}

// ---- backdrop -------------------------------------------------------
function backdrop(ctx, time) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, '#2b2033'); g.addColorStop(0.45, '#4a2f33');
  g.addColorStop(0.75, '#6e4234'); g.addColorStop(1, '#241a16');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Dusk sun low behind the board.
  const sun = ctx.createRadialGradient(442, 215, 10, 442, 215, 380);
  sun.addColorStop(0, 'rgba(255,190,110,0.55)');
  sun.addColorStop(0.35, 'rgba(255,140,80,0.22)');
  sun.addColorStop(1, 'rgba(255,120,60,0)');
  ctx.fillStyle = sun; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = '#ffd9a0';
  ctx.beginPath(); ctx.arc(442, 208, 40, 0, Math.PI * 2); ctx.fill();
  // Far ridge lines.
  for (const [base, amp, col] of [[330, 70, '#3a2a3d'], [390, 55, '#2e2130']]) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, base);
    for (let x = 0; x <= VIEW.w; x += 64)
      ctx.lineTo(x, base - Math.abs(Math.sin(x * 0.011 + base)) * amp - hash(x, base, 1) * 24);
    ctx.lineTo(VIEW.w, VIEW.h); ctx.lineTo(0, VIEW.h); ctx.closePath(); ctx.fill();
  }
  // Drifting embers — the whole valley still smoulders.
  for (let i = 0; i < 46; i++) {
    const ex = (hash(i, 3, 1) * VIEW.w + time * (6 + hash(i, 3, 2) * 14)) % VIEW.w;
    const ey = VIEW.h - ((hash(i, 3, 3) * VIEW.h + time * (10 + hash(i, 3, 4) * 22)) % VIEW.h);
    ctx.fillStyle = `rgba(255,${150 + Math.floor(hash(i, 3, 5) * 70)},70,${0.25 + 0.5 * Math.abs(Math.sin(time * 2 + i))})`;
    ctx.beginPath(); ctx.arc(ex, ey, 1.4 + hash(i, 3, 6) * 1.8, 0, Math.PI * 2); ctx.fill();
  }
}

// ---- terrain --------------------------------------------------------
function drawTile(ctx, S, x, y) {
  const code = S.map[y][x], t = terrainAt(S, x, y);
  const c = iso(x, y, t.height);
  const depth = 13 + t.height * 15;
  // Side faces first so the board reads as a raised slab of earth.
  ctx.fillStyle = '#4a382a';
  ctx.beginPath();
  ctx.moveTo(c.x - TW / 2, c.y); ctx.lineTo(c.x, c.y + TH / 2);
  ctx.lineTo(c.x, c.y + TH / 2 + depth); ctx.lineTo(c.x - TW / 2, c.y + depth);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3a2c20';
  ctx.beginPath();
  ctx.moveTo(c.x + TW / 2, c.y); ctx.lineTo(c.x, c.y + TH / 2);
  ctx.lineTo(c.x, c.y + TH / 2 + depth); ctx.lineTo(c.x + TW / 2, c.y + depth);
  ctx.closePath(); ctx.fill();
  diamond(ctx, c.x, c.y);
  ctx.fillStyle = t.colors[(x + y) % 2];
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,22,16,0.35)'; ctx.lineWidth = 1; ctx.stroke();
  const r1 = hash(x, y, 1), r2 = hash(x, y, 2);
  if (code === '.' || code === 'h') {
    ctx.strokeStyle = code === 'h' ? 'rgba(90,70,40,0.5)' : 'rgba(50,80,35,0.55)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const gx = c.x + (hash(x, y, 10 + i) - 0.5) * 40, gy = c.y + (hash(x, y, 20 + i) - 0.5) * 16;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 6); ctx.moveTo(gx, gy); ctx.lineTo(gx + 2.5, gy - 7); ctx.stroke();
    }
    if (code === 'h') { // rocky outcrop + a height chevron
      ctx.fillStyle = '#8d7c62';
      ctx.beginPath(); ctx.moveTo(c.x - 16, c.y + 4); ctx.lineTo(c.x - 6, c.y - 9); ctx.lineTo(c.x + 4, c.y + 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#77664f';
      ctx.beginPath(); ctx.moveTo(c.x - 6, c.y - 9); ctx.lineTo(c.x + 4, c.y + 4); ctx.lineTo(c.x - 2, c.y + 4); ctx.closePath(); ctx.fill();
      text(ctx, '▲', c.x + 20, c.y - 4, 11, 'rgba(255,240,200,0.85)', 'center');
    }
  } else if (code === '~') {
    ctx.strokeStyle = 'rgba(190,225,245,0.55)'; ctx.lineWidth = 1.8;
    for (let i = 0; i < 2; i++) {
      const wy = c.y - 5 + i * 10 + Math.sin(S.time * 2.2 + x * 1.3 + y + i * 2) * 1.6;
      ctx.beginPath();
      ctx.moveTo(c.x - 20 + r1 * 8, wy);
      ctx.quadraticCurveTo(c.x - 6, wy - 3.5, c.x + 6, wy);
      ctx.quadraticCurveTo(c.x + 15, wy + 3, c.x + 23, wy - 1);
      ctx.stroke();
    }
  } else if (code === 'b') {
    ctx.strokeStyle = 'rgba(80,55,30,0.7)'; ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(c.x + i * 11 - 12, c.y + i * 5.5 + 6);
      ctx.lineTo(c.x + i * 11 + 12, c.y + i * 5.5 - 6);
      ctx.stroke();
    }
    ctx.fillStyle = '#6e5233';
    ctx.beginPath(); ctx.arc(c.x - 26, c.y - 2, 3, 0, Math.PI * 2); ctx.arc(c.x + 26, c.y - 2, 3, 0, Math.PI * 2); ctx.fill();
  } else if (code === 's') {
    ctx.strokeStyle = 'rgba(255,120,50,0.65)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(c.x - 18 + r1 * 10, c.y + 3);
    ctx.lineTo(c.x - 4, c.y - 2); ctx.lineTo(c.x + 8, c.y + 4); ctx.lineTo(c.x + 20, c.y - 3);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,150,60,${0.5 + 0.4 * Math.sin(S.time * 3 + x + y)})`;
    ctx.beginPath(); ctx.arc(c.x + (r2 - 0.5) * 30, c.y + (r1 - 0.5) * 12, 2, 0, Math.PI * 2); ctx.fill();
  } else if (code === 'r') {
    ctx.fillStyle = 'rgba(60,52,44,0.35)';
    diamond(ctx, c.x, c.y, TW * 0.62, TH * 0.62); ctx.fill();
  }
}

function drawProp(ctx, S, x, y) {
  const code = S.map[y][x];
  const c = iso(x, y, terrainAt(S, x, y).height);
  if (code === 'f') {
    for (const [ox, oy, s] of [[-15, 2, 0.8], [13, -3, 1], [0, 7, 0.65]]) {
      const px = c.x + ox, py = c.y + oy;
      ctx.fillStyle = '#4a3421'; ctx.fillRect(px - 2 * s, py - 8 * s, 4 * s, 9 * s);
      for (let i = 0; i < 3; i++) {
        const wdt = (15 - i * 3.5) * s, top = py - (14 + i * 10) * s;
        ctx.fillStyle = ['#2e5230', '#38663c', '#437a47'][i];
        ctx.beginPath();
        ctx.moveTo(px - wdt, top + 13 * s); ctx.lineTo(px, top); ctx.lineTo(px + wdt, top + 13 * s);
        ctx.closePath(); ctx.fill();
      }
    }
  } else if (code === 'r') {
    // Broken pillars and a fallen lintel.
    for (const [ox, hgt] of [[-16, 26], [15, 17]]) {
      ctx.fillStyle = '#a3988a'; ctx.fillRect(c.x + ox - 4.5, c.y - hgt, 9, hgt);
      ctx.fillStyle = '#8a7f72'; ctx.fillRect(c.x + ox - 6, c.y - hgt - 4, 12, 5);
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(c.x + ox + 1, c.y - hgt, 3.5, hgt);
    }
    ctx.save();
    ctx.translate(c.x + 2, c.y + 7); ctx.rotate(0.32);
    ctx.fillStyle = '#968a7c'; ctx.fillRect(-15, -3.5, 30, 7);
    ctx.restore();
  }
}

// ---- units ----------------------------------------------------------
function drawWeapon(ctx, weapon, x, y, face, trim) {
  ctx.save(); ctx.translate(x, y); ctx.scale(face, 1);
  ctx.lineCap = 'round';
  if (weapon === 'sword' || weapon === 'greatsword') {
    const len = weapon === 'greatsword' ? 34 : 26;
    ctx.strokeStyle = '#d9dee6'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(4, 2); ctx.lineTo(4 + len * 0.62, -len * 0.78); ctx.stroke();
    ctx.strokeStyle = trim; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-1, 6); ctx.lineTo(9, -3); ctx.stroke();
  } else if (weapon === 'axe') {
    ctx.strokeStyle = '#6e4a2c'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(2, 8); ctx.lineTo(14, -16); ctx.stroke();
    ctx.fillStyle = '#c9ced8';
    ctx.beginPath(); ctx.moveTo(14, -18); ctx.quadraticCurveTo(27, -14, 24, -2);
    ctx.quadraticCurveTo(17, -6, 13, -5); ctx.closePath(); ctx.fill();
  } else if (weapon === 'daggers' || weapon === 'claws') {
    ctx.strokeStyle = '#e2e7f0'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(6, 4); ctx.lineTo(17, -4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-8, 6); ctx.lineTo(-17, -2); ctx.stroke();
  } else if (weapon === 'bow') {
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(10, -8, 17, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,235,220,0.85)'; ctx.lineWidth = 1.2;
    const ex = 10 + Math.cos(1.25) * 17, ey = Math.sin(1.25) * 17;
    ctx.beginPath(); ctx.moveTo(ex, -8 - ey); ctx.lineTo(ex, -8 + ey); ctx.stroke();
  } else if (weapon === 'staff') {
    ctx.strokeStyle = '#6e4a2c'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(6, 12); ctx.lineTo(13, -26); ctx.stroke();
    const glow = ctx.createRadialGradient(13, -30, 1, 13, -30, 13);
    glow.addColorStop(0, 'rgba(255,190,90,0.95)'); glow.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(13, -30, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffb35c'; ctx.beginPath(); ctx.arc(13, -30, 4.4, 0, Math.PI * 2); ctx.fill();
  } else if (weapon === 'mace') {
    ctx.strokeStyle = '#8a6f3f'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(4, 6); ctx.lineTo(13, -12); ctx.stroke();
    ctx.fillStyle = '#e8d9a8'; ctx.beginPath(); ctx.arc(14, -15, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff3d0'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(14, -24); ctx.lineTo(14, -6); ctx.moveTo(7, -15); ctx.lineTo(21, -15); ctx.stroke();
  } else if (weapon === 'orb') {
    const glow = ctx.createRadialGradient(12, -14, 1, 12, -14, 14);
    glow.addColorStop(0, 'rgba(210,150,255,0.95)'); glow.addColorStop(1, 'rgba(130,60,200,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(12, -14, 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c99aff'; ctx.beginPath(); ctx.arc(12, -14, 5, 0, Math.PI * 2); ctx.fill();
  } else if (weapon === 'sling') {
    ctx.strokeStyle = '#a8845c'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(4, 2); ctx.quadraticCurveTo(18, -16, 24, -4); ctx.stroke();
    ctx.fillStyle = '#9a8f82'; ctx.beginPath(); ctx.arc(24, -4, 3.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawUnit(ctx, S, u) {
  const c = CLASSES[u.classId];
  const ground = iso(u.animX, u.animY, terrainAt(S, Math.round(u.animX), Math.round(u.animY)).height);
  let lungeX = 0, lungeY = 0;
  for (const ev of S.events) {
    if (ev.kind === 'lunge' && ev.unitId === u.id) {
      const p = Math.sin(Math.min(1, ev.t / ev.dur) * Math.PI);
      const to = iso(ev.to.x, ev.to.y);
      lungeX = (to.x - ground.x) * 0.42 * p; lungeY = (to.y - ground.y) * 0.42 * p - p * 6;
    }
  }
  const bob = u.dead ? 0 : Math.sin(S.time * 2.4 + u.id * 1.7) * 1.6;
  const x = ground.x + lungeX, y = ground.y + lungeY - u.hop * 26 + bob;
  const alpha = u.dead ? Math.max(0, 1 - u.deathT * 1.4) : 1;
  ctx.save(); ctx.globalAlpha = alpha;
  // Team ring + shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(ground.x, ground.y + 3, 19, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = u.side === 'hero' ? 'rgba(120,200,255,0.9)' : 'rgba(255,110,90,0.9)';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.ellipse(ground.x, ground.y + 3, 20, 8.5, 0, 0, Math.PI * 2); ctx.stroke();
  if (S.selectedId === u.id) {
    const pulse = 1 + Math.sin(S.time * 6) * 0.08;
    ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(ground.x, ground.y + 3, 25 * pulse, 11 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
  }
  const dim = u.done && u.side === 'hero' && S.phase === 'hero';
  if (dim) ctx.globalAlpha = alpha * 0.55;
  const big = u.classId === 'warden' || u.classId === 'brute' ? 1.14 : 1;
  ctx.save(); ctx.translate(x, y); ctx.scale(big, big);
  if (u.dead) ctx.rotate(1.25 * Math.min(1, u.deathT * 3));
  // Cloak / body.
  ctx.fillStyle = c.color;
  ctx.beginPath();
  ctx.moveTo(-11, 2); ctx.quadraticCurveTo(-13, -20, -6, -27);
  ctx.lineTo(6, -27); ctx.quadraticCurveTo(13, -20, 11, 2);
  ctx.quadraticCurveTo(0, 6, -11, 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.moveTo(0, -27); ctx.lineTo(6, -27);
  ctx.quadraticCurveTo(13, -20, 11, 2); ctx.quadraticCurveTo(5, 4, 0, 3); ctx.closePath(); ctx.fill();
  // Belt + trim.
  ctx.fillStyle = c.trim; ctx.fillRect(-9, -13, 18, 3.4);
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(-2.4, -13.6, 4.8, 4.6);
  if (u.classId === 'knight' || u.classId === 'warden') { // shield
    ctx.fillStyle = u.classId === 'knight' ? '#7d93ad' : '#4a4256';
    ctx.beginPath();
    ctx.moveTo(-19, -24); ctx.lineTo(-7, -24); ctx.lineTo(-7, -8);
    ctx.quadraticCurveTo(-13, -2, -19, -8); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = c.trim; ctx.lineWidth = 1.8; ctx.stroke();
    text(ctx, '⚑', -13, -16, 11, c.trim, 'center');
  }
  // Head.
  ctx.fillStyle = u.side === 'foe' ? '#c9a58a' : '#f0c8a0';
  ctx.beginPath(); ctx.arc(0, -35, 9.5, 0, Math.PI * 2); ctx.fill();
  // Hood / helm / hair by class.
  ctx.fillStyle = c.color;
  if (u.classId === 'knight' || u.classId === 'warden') {
    ctx.beginPath(); ctx.arc(0, -37, 10.4, Math.PI, 0); ctx.fill();
    ctx.fillRect(-10.4, -37, 20.8, 3);
    ctx.fillStyle = c.trim; ctx.fillRect(-1.6, -50, 3.2, 7);
    if (u.classId === 'warden') { // ember horns
      ctx.strokeStyle = '#ff9a4a'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-9, -42); ctx.quadraticCurveTo(-17, -50, -15, -58); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(9, -42); ctx.quadraticCurveTo(17, -50, 15, -58); ctx.stroke();
    }
  } else if (u.classId === 'cleric') {
    ctx.beginPath(); ctx.arc(0, -36, 11, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,190,0.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, -48, 8, 2.6, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (u.classId === 'mage' || u.classId === 'hexer') {
    ctx.beginPath();
    ctx.moveTo(-12, -36); ctx.lineTo(3, -58); ctx.lineTo(12, -36); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -36, 13, 3.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c.trim; ctx.beginPath(); ctx.arc(3, -58, 2.6, 0, Math.PI * 2); ctx.fill();
  } else if (u.classId === 'rogue' || u.classId === 'stalker') {
    ctx.beginPath(); ctx.arc(0, -36, 10.6, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
    ctx.fillRect(-10.6, -36, 21.2, 5);
  } else {
    ctx.beginPath(); ctx.arc(0, -37.5, 9.8, Math.PI, 0); ctx.fill();
    ctx.fillStyle = c.trim; ctx.fillRect(-9.8, -38.5, 19.6, 2.6);
  }
  // Eyes (angry for the Ashen host).
  ctx.fillStyle = u.side === 'foe' ? '#ff5a3a' : '#2b2118';
  const look = u.face * 2.2;
  ctx.beginPath(); ctx.arc(-3.4 + look, -34, 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(3.4 + look, -34, 1.5, 0, Math.PI * 2); ctx.fill();
  drawWeapon(ctx, c.weapon, 8, -16, u.face, c.trim);
  if (u.flash > 0) {
    ctx.globalAlpha = alpha * u.flash * 0.75;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, -24, 17, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = dim ? alpha * 0.55 : alpha;
  }
  ctx.restore();
  // HP bar with the number on it + status pips: exact health at a
  // glance is what kill-or-heal decisions are made from.
  if (!u.dead) {
    const bw = 44, bx = ground.x - bw / 2, by = ground.y - 68 * big + bob;
    ctx.fillStyle = 'rgba(12,8,6,0.78)'; rr(ctx, bx - 1.5, by - 1.5, bw + 3, 13, 3.5); ctx.fill();
    const frac = u.hp / u.maxHp;
    ctx.fillStyle = frac > 0.5 ? '#6fce62' : frac > 0.25 ? '#e8c84a' : '#e85a4a';
    if (frac > 0) { rr(ctx, bx, by, bw * frac, 10, 2.5); ctx.fill(); }
    if (u.shield > 0) { ctx.fillStyle = '#9ad8ff'; rr(ctx, bx, by, Math.min(bw, u.shield * 2), 3, 1.2); ctx.fill(); }
    text(ctx, String(u.hp), ground.x, by + 5.5, 10.5, '#ffffff', 'center', '800');
    const pips = [];
    if (u.stun > 0) pips.push(STATUS.stun);
    if (u.burn > 0) pips.push(STATUS.burn);
    if (u.shield > 0) pips.push(STATUS.shield);
    pips.forEach((s, i) => text(ctx, s.icon, ground.x + 27 + i * 13, by + 5, 12, s.color, 'center'));
    if (u.done && u.side === 'hero') text(ctx, '✓', ground.x - 28, by + 5, 13, '#9ad8a8', 'center', '700');
  }
  ctx.restore();
}

// ---- highlights & effects -------------------------------------------
function highlights(S) {
  const sel = byId(S, S.selectedId);
  const out = { move: new Map(), attack: [], attackRange: [], skill: [], path: null, aoe: [] };
  if (!sel || sel.dead || S.phase !== 'hero') return out;
  if (S.mode === 'move' && !sel.moved) {
    out.move = reachable(S, sel);
    const hov = S.hover || S.cursor;
    const dest = out.move.get(key(hov.x, hov.y));
    if (dest) out.path = dest.path;
  } else if (S.mode === 'attack') {
    // The whole range in faint red, the foes inside it in strong red:
    // where you could strike matters as much as who is there now.
    out.attackRange = rangeTiles(S, sel, cls(sel).range);
    out.attack = out.attackRange
      .filter(t => { const u = unitAt(S, t.x, t.y); return u && u.side === 'foe'; });
  } else if (S.mode.startsWith('skill')) {
    const skill = cls(sel).skills[Number(S.mode.slice(5))];
    if (skill) {
      out.skill = rangeTiles(S, sel, skill.range);
      const hov = S.hover || S.cursor;
      if (skill.kind === 'nova' && skill.range[1] > 0)
        for (let dy = -skill.radius; dy <= skill.radius; dy++)
          for (let dx = -skill.radius; dx <= skill.radius; dx++)
            out.aoe.push({ x: hov.x + dx, y: hov.y + dy });
      if (skill.kind === 'pierce') {
        const dx = Math.sign(hov.x - sel.x), dy = Math.sign(hov.y - sel.y);
        if ((dx === 0) !== (dy === 0))
          for (let i = 1; i <= 5; i++) out.aoe.push({ x: sel.x + dx * i, y: sel.y + dy * i });
      }
    }
  }
  return out;
}

function drawHighlights(ctx, S, hl) {
  const pulse = 0.32 + Math.sin(S.time * 5) * 0.1;
  for (const t of hl.move.values()) {
    const c = iso(t.x, t.y, terrainAt(S, t.x, t.y).height);
    diamond(ctx, c.x, c.y, TW - 4, TH - 2);
    ctx.fillStyle = `rgba(90,170,255,${pulse})`; ctx.fill();
    ctx.strokeStyle = 'rgba(160,215,255,0.8)'; ctx.lineWidth = 1.4; ctx.stroke();
  }
  for (const t of hl.skill) {
    const c = iso(t.x, t.y, terrainAt(S, t.x, t.y).height);
    diamond(ctx, c.x, c.y, TW - 4, TH - 2);
    ctx.fillStyle = `rgba(200,130,255,${pulse * 0.8})`; ctx.fill();
    ctx.strokeStyle = 'rgba(220,180,255,0.75)'; ctx.lineWidth = 1.4; ctx.stroke();
  }
  for (const t of hl.aoe) {
    if (t.x < 0 || t.y < 0 || t.x >= W || t.y >= H) continue;
    const c = iso(t.x, t.y, terrainAt(S, t.x, t.y).height);
    diamond(ctx, c.x, c.y, TW - 2, TH - 1);
    ctx.fillStyle = 'rgba(255,110,50,0.5)'; ctx.fill();
    ctx.strokeStyle = '#ffb35c'; ctx.lineWidth = 2; ctx.stroke();
  }
  for (const t of hl.attackRange) {
    const c = iso(t.x, t.y, terrainAt(S, t.x, t.y).height);
    diamond(ctx, c.x, c.y, TW - 4, TH - 2);
    ctx.fillStyle = 'rgba(255,90,70,0.16)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,140,115,0.45)'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  for (const t of hl.attack) {
    const c = iso(t.x, t.y, terrainAt(S, t.x, t.y).height);
    diamond(ctx, c.x, c.y, TW - 2, TH - 1);
    ctx.fillStyle = `rgba(255,70,50,${pulse + 0.14})`; ctx.fill();
    ctx.strokeStyle = '#ff8a6a'; ctx.lineWidth = 2.2; ctx.stroke();
    text(ctx, '⚔', c.x, c.y - 46 + Math.sin(S.time * 6) * 3, 17, '#ffd2c2', 'center');
  }
  if (hl.path && hl.path.length > 1) {
    ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 3; ctx.setLineDash([2, 7]);
    ctx.lineCap = 'round'; ctx.beginPath();
    hl.path.forEach((p, i) => {
      const c = iso(p.x, p.y, terrainAt(S, p.x, p.y).height);
      i === 0 ? ctx.moveTo(c.x, c.y) : ctx.lineTo(c.x, c.y);
    });
    ctx.stroke(); ctx.setLineDash([]);
    const end = hl.path[hl.path.length - 1];
    const c = iso(end.x, end.y, terrainAt(S, end.x, end.y).height);
    ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(c.x, c.y, 15, 7, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // Cursor / hover frame.
  const cur = S.hover || S.cursor;
  if (cur && S.phase === 'hero') {
    const c = iso(cur.x, cur.y, terrainAt(S, cur.x, cur.y).height);
    diamond(ctx, c.x, c.y, TW + 2, TH + 1);
    ctx.strokeStyle = 'rgba(255,240,200,0.95)'; ctx.lineWidth = 2.4; ctx.stroke();
  }
}

function drawEffects(ctx, S) {
  for (const ev of S.events) {
    if (ev.kind === 'projectile') {
      const p = Math.min(1, ev.t / ev.dur);
      const a = iso(ev.from.x, ev.from.y), b = iso(ev.to.x, ev.to.y);
      const x = a.x + (b.x - a.x) * p, y = a.y - 34 + (b.y - 26 - (a.y - 34)) * p - Math.sin(p * Math.PI) * 46;
      ctx.strokeStyle = ev.color; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - (b.x - a.x) * 0.045, y - (b.y - a.y) * 0.045 + 4); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = '#fff6e0'; ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
    } else if (ev.kind === 'burst') {
      const c = iso(ev.x, ev.y);
      const p = ev.t / 0.6;
      for (let i = 0; i < ev.n; i++) {
        const ang = hash(i, ev.x, ev.y) * Math.PI * 2;
        const spd = 26 + hash(i, ev.y, ev.x) * 62;
        const px = c.x + Math.cos(ang) * spd * p;
        const py = c.y - 26 + Math.sin(ang) * spd * p * 0.7 + (ev.rise ? -p * 34 : p * p * 42);
        ctx.globalAlpha = 1 - p;
        ctx.fillStyle = ev.color;
        ctx.beginPath(); ctx.arc(px, py, 2.6 * (1 - p) + 0.8, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (ev.kind === 'nova') {
      const c = iso(ev.x, ev.y);
      const p = ev.t / 0.55;
      const grad = ctx.createRadialGradient(c.x, c.y - 14, 4, c.x, c.y - 14, 120 * (0.4 + p));
      grad.addColorStop(0, 'rgba(255,230,180,0.9)');
      grad.addColorStop(0.5, ev.color + 'cc');
      grad.addColorStop(1, 'rgba(255,80,30,0)');
      ctx.globalAlpha = 1 - p * 0.85;
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.ellipse(c.x, c.y - 14, 125 * (0.4 + p), 58 * (0.4 + p), 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      for (let i = 0; i < 16; i++) {
        const ang = i / 16 * Math.PI * 2;
        ctx.fillStyle = '#ffd9a0';
        ctx.beginPath();
        ctx.arc(c.x + Math.cos(ang) * 105 * p, c.y - 14 + Math.sin(ang) * 48 * p - p * 26, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (ev.kind === 'float') {
      const delay = ev.delay || 0;
      if (ev.t < delay) continue;
      const p = (ev.t - delay) / 1.15;
      const c = iso(ev.x, ev.y);
      ctx.globalAlpha = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
      const size = ev.big ? 27 : 19;
      ctx.font = `800 ${size}px Georgia, serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,12,8,0.85)';
      const fy = c.y - 74 - p * 38;
      ctx.strokeText(ev.text, c.x, fy);
      ctx.fillStyle = ev.color; ctx.fillText(ev.text, c.x, fy);
      ctx.globalAlpha = 1;
    }
  }
}

// ---- interface ------------------------------------------------------
// Buttons are computed here and hit-tested by input.js, so what is
// drawn is exactly what is clickable.
export function buttons(G) {
  const S = G.S, out = [];
  if (G.screen === 'title') {
    out.push({ id: 'start', x: 490, y: 556, w: 300, h: 58, label: '⚑  BEGIN THE CAMPAIGN' });
    out.push({ id: 'help', x: 490, y: 626, w: 300, h: 44, label: 'HOW TO PLAY' });
    return out;
  }
  if (G.screen === 'help') {
    out.push({ id: 'back', x: 490, y: 690, w: 300, h: 48, label: 'BACK' });
    return out;
  }
  // Campaign first: after the final battle S.phase is still 'won', and
  // the campaign screen must offer PLAY AGAIN, not claim the banner
  // a second time and re-add the battle to the totals.
  if (G.screen === 'campaign') {
    out.push({ id: 'again', x: 490, y: 620, w: 300, h: 56, label: '↻  PLAY AGAIN' });
    return out;
  }
  if (S.phase === 'won') {
    out.push({ id: 'next', x: 490, y: 600, w: 300, h: 56, label: S.levelIndex >= 2 ? '⚑  CLAIM THE BANNER' : 'NEXT BATTLE  →' });
    return out;
  }
  if (S.phase === 'lost') {
    out.push({ id: 'retry', x: 490, y: 600, w: 300, h: 56, label: '↻  TRY AGAIN' });
    return out;
  }
  const sel = byId(S, S.selectedId);
  const bx = PANEL_X + 16, bw = 272;
  if (sel && S.phase === 'hero' && !sel.done) {
    out.push({ id: 'attack', x: bx, y: 470, w: bw, h: 40, label: `⚔  ATTACK  (range ${cls(sel).range[0]}–${cls(sel).range[1]})`, active: S.mode === 'attack', disabled: sel.acted });
    cls(sel).skills.forEach((s, i) => {
      const cd = sel.cooldowns[i];
      out.push({
        id: 'skill' + i, x: bx, y: 518 + i * 48, w: bw, h: 40,
        label: `${s.icon}  ${s.name}${cd > 0 ? `  ·  ${cd} turns` : ''}`,
        active: S.mode === 'skill' + i, disabled: cd > 0 || sel.acted,
      });
    });
    out.push({ id: 'wait', x: bx, y: 614, w: 128, h: 40, label: 'WAIT  ⛨+4' });
    out.push({
      id: 'undo', x: bx + 144, y: 614, w: 128, h: 40, label: '↩  UNDO MOVE',
      disabled: !(S.undo && S.undo.unitId === sel.id && sel.moved && !sel.acted),
    });
  }
  out.push({ id: 'endturn', x: bx, y: 700, w: bw, h: 52, label: S.phase === 'hero' ? 'END TURN  ⏎' : 'ENEMY TURN…', disabled: S.phase !== 'hero', primary: true });
  return out;
}

function drawButton(ctx, b, hoverId) {
  const hover = hoverId === b.id && !b.disabled;
  rr(ctx, b.x, b.y, b.w, b.h, 10);
  ctx.fillStyle = b.disabled ? 'rgba(70,58,48,0.75)'
    : b.primary ? (hover ? '#c95f36' : '#a84a2c')
    : b.active ? '#7a4a8c'
    : hover ? 'rgba(120,92,64,0.95)' : 'rgba(84,64,48,0.92)';
  ctx.fill();
  ctx.strokeStyle = b.active ? '#e2b8ff' : 'rgba(240,210,160,0.55)';
  ctx.lineWidth = b.active ? 2.4 : 1.4; ctx.stroke();
  text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, b.h > 48 ? 19 : 16,
    b.disabled ? '#a89a88' : '#fff3dc', 'center', '700');
}

function portrait(ctx, u, x, y, s = 1) {
  // Same headgear silhouettes as the board units, so the turn-order
  // strip and the panel read as the same five heroes at a glance.
  const c = CLASSES[u.classId];
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = c.color;
  ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = c.trim; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = u.side === 'foe' ? '#c9a58a' : '#f0c8a0';
  ctx.beginPath(); ctx.arc(0, -2, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = c.color;
  if (u.classId === 'mage' || u.classId === 'hexer') { // pointed hat
    ctx.beginPath();
    ctx.moveTo(-12, -7); ctx.lineTo(3, -24); ctx.lineTo(12, -7); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -7, 13, 3.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c.trim; ctx.beginPath(); ctx.arc(3, -24, 2.6, 0, Math.PI * 2); ctx.fill();
  } else if (u.classId === 'knight' || u.classId === 'warden') { // helm
    ctx.beginPath(); ctx.arc(0, -5, 11, Math.PI, 0); ctx.fill();
    ctx.fillRect(-11, -5, 22, 3.2);
    ctx.fillStyle = c.trim; ctx.fillRect(-1.7, -19, 3.4, 6);
    if (u.classId === 'warden') {
      ctx.strokeStyle = '#ff9a4a'; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-9, -10); ctx.quadraticCurveTo(-16, -17, -14, -23); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(9, -10); ctx.quadraticCurveTo(16, -17, 14, -23); ctx.stroke();
    }
  } else if (u.classId === 'cleric') { // hood + halo
    ctx.beginPath(); ctx.arc(0, -4, 11.4, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,190,0.95)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, -16, 8, 2.6, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (u.classId === 'rogue' || u.classId === 'stalker') { // deep hood
    ctx.beginPath(); ctx.arc(0, -4, 11.2, Math.PI * 0.88, Math.PI * 2.12); ctx.fill();
    ctx.fillRect(-11.2, -4, 22.4, 5);
  } else { // archer, brute, slinger: cap and trim band
    ctx.beginPath(); ctx.arc(0, -5, 10.4, Math.PI, 0); ctx.fill();
    ctx.fillStyle = c.trim; ctx.fillRect(-10.4, -6.4, 20.8, 2.8);
  }
  ctx.fillStyle = u.side === 'foe' ? '#ff5a3a' : '#2b2118';
  ctx.beginPath(); ctx.arc(-3.6, -1, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(3.6, -1, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawTopBar(ctx, G) {
  const S = G.S;
  ctx.fillStyle = 'rgba(24,16,14,0.88)'; ctx.fillRect(0, 0, VIEW.w, 62);
  ctx.fillStyle = 'rgba(240,190,120,0.5)'; ctx.fillRect(0, 62, VIEW.w, 2);
  text(ctx, '⚑ EMBERFALL TACTICS', 22, 24, 19, '#ffd9a0', 'left', '800');
  text(ctx, S.title, 22, 47, 14, '#cbb894', 'left', '600');
  // Turn order strip.
  const order = turnOrder(S);
  const startX = 662 - order.length * 25;
  text(ctx, 'TURN ORDER', startX - 12, 31, 12, '#a89a80', 'right', '700');
  order.forEach((u, i) => {
    const x = startX + 22 + i * 50;
    const isSel = S.selectedId === u.id;
    const isActive = (S.phase === 'hero') === (u.side === 'hero');
    ctx.globalAlpha = u.done ? 0.38 : 1;
    portrait(ctx, u, x, 31, isSel ? 1.12 : 0.92);
    if (isSel) {
      ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, 31, 25, 0, Math.PI * 2); ctx.stroke();
    } else if (isActive && !u.done) {
      ctx.strokeStyle = u.side === 'hero' ? 'rgba(120,200,255,0.8)' : 'rgba(255,110,90,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, 31, 21, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (i < order.length - 1) text(ctx, '›', x + 25, 31, 16, '#8a7a64', 'center');
  });
  const phaseText = S.phase === 'hero' ? `TURN ${S.turn} · YOUR MOVE`
    : S.phase === 'foe' ? `TURN ${S.turn} · ENEMY`
    : S.phase === 'won' ? '⚑ VICTORY' : 'THE BANNER FALLS';
  rr(ctx, 1052, 12, 206, 38, 9);
  ctx.fillStyle = S.phase === 'hero' ? '#2e5c7a' : S.phase === 'won' ? '#c9a23a' : '#7a332a'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,230,190,0.6)'; ctx.lineWidth = 1.4; ctx.stroke();
  text(ctx, phaseText, 1155, 32, 16, S.phase === 'won' ? '#2b1f08' : '#fff3dc', 'center', '800');
}

function wrap(ctx, s, x, y, maxW, size, color, lh = 19) {
  ctx.font = `600 ${size}px Georgia, serif`;
  const words = s.split(' ');
  let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) {
      text(ctx, line.trim(), x, yy, size, color); yy += lh; line = '';
    }
    line += w + ' ';
  }
  if (line.trim()) text(ctx, line.trim(), x, yy, size, color);
  return yy + lh;
}

function drawPanel(ctx, G) {
  const S = G.S;
  ctx.fillStyle = 'rgba(26,18,16,0.92)';
  rr(ctx, PANEL_X, 76, 288, 712, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(240,190,120,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();
  const px = PANEL_X + 18;
  const sel = byId(S, S.selectedId);
  const hovTile = S.hover || S.cursor;
  const hovUnit = hovTile ? unitAt(S, hovTile.x, hovTile.y) : null;
  const focus = (S.phase === 'hero' && hovUnit && hovUnit.side === 'foe' && sel) ? hovUnit
    : sel || hovUnit;
  if (focus) {
    const c = cls(focus);
    portrait(ctx, focus, px + 26, 116, 1.25);
    text(ctx, focus.name, px + 62, 102, 20, '#fff3dc', 'left', '800');
    text(ctx, `${c.name} · ${c.role}`, px + 62, 126, 13.5, '#cbb894');
    // HP bar.
    rr(ctx, px, 148, 252, 16, 5); ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
    const frac = focus.hp / focus.maxHp;
    ctx.fillStyle = frac > 0.5 ? '#6fce62' : frac > 0.25 ? '#e8c84a' : '#e85a4a';
    if (frac > 0) { rr(ctx, px, 148, 252 * frac, 16, 5); ctx.fill(); }
    text(ctx, `HP ${focus.hp} / ${focus.maxHp}${focus.shield ? `  ⛨${focus.shield}` : ''}`,
      px + 126, 157, 13.5, '#ffffff', 'center', '800');
    const stats = [
      ['⚔ DMG', c.dmg], ['⛨ DEF', c.def], ['➤ MOVE', c.move],
      ['◎ RANGE', `${c.range[0]}–${c.range[1]}`], ['✦ SPEED', c.spd], ['⌖ HIT', c.hit + '%'],
    ];
    stats.forEach(([label, val], i) => {
      const sx = px + (i % 3) * 86, sy = 186 + Math.floor(i / 3) * 34;
      text(ctx, label, sx, sy, 12, '#a89a80', 'left', '700');
      text(ctx, String(val), sx, sy + 17, 17, '#fff3dc', 'left', '800');
    });
    let yy = 268;
    if (focus.stun) { text(ctx, '✸ Stunned — loses next turn', px, yy, 14, STATUS.stun.color); yy += 20; }
    if (focus.burn) { text(ctx, `♨ Burning — 3 damage at turn start (${focus.burn})`, px, yy, 14, STATUS.burn.color); yy += 20; }
    yy = wrap(ctx, c.blurb, px, yy + 2, 252, 13.5, '#d8cbb2', 18);
    // Skills with cooldown pips.
    c.skills.forEach((s, i) => {
      const cd = focus.cooldowns[i];
      text(ctx, `${s.icon} ${s.name}`, px, yy + 8, 15, cd > 0 ? '#8a7a64' : '#e2b8ff', 'left', '800');
      text(ctx, cd > 0 ? `ready in ${cd}` : 'ready', px + 252, yy + 8, 12.5, cd > 0 ? '#8a7a64' : '#8affa8', 'right', '700');
      yy = wrap(ctx, s.desc, px, yy + 28, 252, 12.5, '#bfae94', 16) + 4;
    });
  } else {
    text(ctx, 'No unit selected', px, 110, 18, '#cbb894', 'left', '700');
    wrap(ctx, 'Click one of your five heroes (blue rings), or press Tab to cycle. Blue tiles are movement, red rings are targets.', px, 140, 252, 14, '#d8cbb2', 20);
  }
  // Forecast box while aiming: honest numbers before you commit,
  // for plain attacks, strike skills, area skills and heals alike.
  let fy = 452, forecastShown = false;
  if (sel && hovTile && S.phase === 'hero' && !sel.acted && !sel.done) {
    const skill = S.mode.startsWith('skill')
      ? cls(sel).skills[Number(S.mode.slice(5))] : null;
    let label = null, detail = null, good = false;
    if (hovUnit && hovUnit.side === 'foe' && (S.mode === 'attack' || (skill && skill.kind === 'strike'))) {
      const mult = skill ? skill.mult : 1;
      const f = forecast(S, sel, hovUnit, mult, skill && skill.id === 'lance');
      const inRange = rangeTiles(S, sel, skill ? skill.range : cls(sel).range)
        .some(t => t.x === hovUnit.x && t.y === hovUnit.y);
      label = `${skill ? skill.name : 'Attack'} → ${hovUnit.name}`;
      detail = inRange
        ? `${f.hit}% to hit · ${f.dmg} dmg${f.crit ? ' · CRIT from behind!' : ''}${f.cover ? ` · cover -${f.cover}%` : ''}${skill && skill.id === 'lance' ? ' · ignores cover' : ''}${f.high > 0 ? ' · high ground +2' : ''}${f.dmg >= hovUnit.hp + hovUnit.shield ? ' · LETHAL' : ''}`
        : 'Out of range from here — move closer.';
      good = inRange;
    } else if (skill && skill.kind === 'nova') {
      const caught = foes(S).filter(u =>
        Math.max(Math.abs(u.x - hovTile.x), Math.abs(u.y - hovTile.y)) <= skill.radius);
      const friends = sel.classId === 'mage' ? heroes(S).filter(u => u.id !== sel.id &&
        Math.max(Math.abs(u.x - hovTile.x), Math.abs(u.y - hovTile.y)) <= skill.radius).length : 0;
      label = `${skill.name} → ${caught.length} foe${caught.length === 1 ? '' : 's'} in the patch`;
      detail = caught.length
        ? `~${Math.max(1, Math.round(cls(sel).dmg * skill.mult))} dmg each${skill.status === 'burn' ? ' + Burn' : ''}${friends ? ` · ⚠ ${friends} friend${friends === 1 ? '' : 's'} inside!` : ''}`
        : 'No foe in the patch — aim elsewhere.';
      good = caught.length > 0;
    } else if (skill && skill.kind === 'pierce') {
      const dx = Math.sign(hovTile.x - sel.x), dy = Math.sign(hovTile.y - sel.y);
      let count = 0;
      if ((dx === 0) !== (dy === 0))
        for (let i = 1; i <= 5; i++) {
          const u = unitAt(S, sel.x + dx * i, sel.y + dy * i);
          if (u && u.side === 'foe') count++;
        }
      label = `${skill.name} → ${count} foe${count === 1 ? '' : 's'} in line`;
      detail = count ? 'Straight rows and columns only.' : 'Aim along a row or column with foes in it.';
      good = count > 0;
    } else if (skill && skill.kind === 'heal' && hovUnit && hovUnit.side === 'hero') {
      label = `${skill.name} → ${hovUnit.name}`;
      detail = hovUnit.hp >= hovUnit.maxHp
        ? 'Already at full health.'
        : `Restores ${Math.min(skill.amount, hovUnit.maxHp - hovUnit.hp)} HP.`;
      good = hovUnit.hp < hovUnit.maxHp;
    }
    if (label) {
      rr(ctx, px - 6, 404, 264, 58, 9);
      ctx.fillStyle = good ? 'rgba(122,51,42,0.85)' : 'rgba(60,50,44,0.85)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,170,130,0.7)'; ctx.lineWidth = 1.4; ctx.stroke();
      text(ctx, label, px + 6, 420, 14.5, '#ffd2c2', 'left', '800');
      text(ctx, detail, px + 6, 443, 13.5, '#fff3dc');
      forecastShown = true;
    }
  }
  // Terrain readout for the hovered tile.
  if (hovTile && S.phase === 'hero' && !forecastShown) {
    const t = terrainAt(S, hovTile.x, hovTile.y);
    const bits = [t.name];
    if (t.cover) bits.push(`cover ${t.cover}%`);
    if (t.height) bits.push('high ground: +1 range, +2 dmg');
    if (!isFinite(t.cost)) bits.push('impassable');
    else if (t.cost > 1) bits.push(`move cost ${t.cost}`);
    text(ctx, '⌖ ' + bits.join(' · '), px, fy + 8, 12.5, '#9ab8c9');
  }
  for (const b of buttons(G)) if (b.x >= PANEL_X) drawButton(ctx, b, G.hoverButton);
}

function drawLog(ctx, G) {
  const S = G.S;
  ctx.fillStyle = 'rgba(22,15,13,0.88)';
  rr(ctx, 16, 716, 944, 72, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(240,190,120,0.35)'; ctx.lineWidth = 1.4; ctx.stroke();
  const lines = S.log.slice(-3);
  lines.forEach((line, i) => {
    text(ctx, (i === lines.length - 1 ? '▸ ' : '  ') + line, 34, 736 + i * 20, 14.5,
      i === lines.length - 1 ? '#ffe9c4' : '#a89a80');
  });
  text(ctx, 'Click hero → blue tile moves · red ring attacks · Tab next · E end turn · M mute',
    944, 736, 12.5, '#8a7a64', 'right');
  text(ctx, `Foes left ${foes(S).length} · Heroes standing ${heroes(S).length}/5 · Par ${S.par} turns`,
    944, 764, 13, '#cbb894', 'right', '700');
}

function drawBanner(ctx, S) {
  const b = S.banner;
  if (!b || b.t >= b.dur || S.phase === 'won' || S.phase === 'lost') return;
  const p = b.t / b.dur;
  const alpha = p < 0.15 ? p / 0.15 : p > 0.8 ? (1 - p) / 0.2 : 1;
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(18,12,12,0.72)';
  ctx.fillRect(0, 300, 960, b.sub ? 118 : 92);
  ctx.fillStyle = 'rgba(240,190,120,0.7)';
  ctx.fillRect(0, 300, 960, 2); ctx.fillRect(0, 300 + (b.sub ? 118 : 92) - 2, 960, 2);
  text(ctx, b.text, 480, b.sub ? 340 : 346, 40, '#ffd9a0', 'center', '800');
  if (b.sub) text(ctx, b.sub, 480, 382, 17, '#e8dcc2', 'center', '600');
  ctx.restore();
}

function drawEndPanel(ctx, G) {
  const S = G.S;
  ctx.fillStyle = 'rgba(14,9,10,0.62)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const won = S.phase === 'won';
  rr(ctx, 340, 150, 600, 420, 18);
  ctx.fillStyle = 'rgba(34,24,22,0.97)'; ctx.fill();
  ctx.strokeStyle = won ? '#e8c84a' : '#8a4a42'; ctx.lineWidth = 2.6; ctx.stroke();
  text(ctx, won ? '⚑  VICTORY' : 'THE BANNER FALLS', 640, 212, 46, won ? '#ffd24a' : '#e88a7a', 'center', '800');
  text(ctx, S.title, 640, 252, 18, '#cbb894', 'center', '700');
  if (won) {
    // Rank medallion.
    ctx.beginPath(); ctx.arc(640, 330, 46, 0, Math.PI * 2);
    ctx.fillStyle = '#7a5a24'; ctx.fill();
    ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 3.4; ctx.stroke();
    text(ctx, rating(S), 640, 334, 52, '#fff3d0', 'center', '800');
    text(ctx, 'RANK', 640, 392, 13, '#a89a80', 'center', '700');
    const rows = [
      ['Turns taken', `${S.turn}  (par ${S.par})`],
      ['Heroes standing', `${heroes(S).length} / 5`],
      ['Damage dealt', S.stats.dealt],
      ['Damage taken', S.stats.taken],
      ['Healing done', S.stats.healed],
      ['Foes felled', S.stats.kills],
    ];
    rows.forEach(([label, val], i) => {
      const x = 420 + (i % 2) * 250, y = 436 + Math.floor(i / 2) * 36;
      text(ctx, label, x, y, 14.5, '#a89a80');
      text(ctx, String(val), x + 190, y, 17, '#fff3dc', 'right', '800');
    });
  } else {
    wrap(ctx, 'The Ashen host keeps the field tonight. Reposition, use cover and high ground, keep Sister Maud behind the line — and try again, Commander.', 430, 320, 420, 17, '#e8dcc2', 26);
    text(ctx, `You lasted ${S.turn} turns · ${foes(S).length} foes remained`, 640, 470, 16, '#cbb894', 'center');
  }
  for (const b of buttons(G)) drawButton(ctx, b, G.hoverButton);
}

function drawTitle(ctx, G) {
  const S = G.S;
  ctx.fillStyle = 'rgba(16,10,14,0.55)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // The ninth banner itself, torn but flying.
  const bx = 640, by = 96;
  ctx.strokeStyle = '#5c4630'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by + 210); ctx.stroke();
  const wave = Math.sin(S.time * 2.6) * 7;
  ctx.fillStyle = '#a83a2c';
  ctx.beginPath();
  ctx.moveTo(bx, by + 6);
  ctx.quadraticCurveTo(bx + 74, by - 6 + wave, bx + 148, by + 14 + wave);
  ctx.lineTo(bx + 128, by + 52 + wave * 0.6);
  ctx.lineTo(bx + 150, by + 84 + wave);
  ctx.quadraticCurveTo(bx + 72, by + 68, bx, by + 82);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#e8c84a'; ctx.lineWidth = 2.4; ctx.stroke();
  text(ctx, 'IX', bx + 66, by + 46 + wave * 0.5, 40, '#ffd24a', 'center', '800');
  ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.arc(bx, by - 4, 7, 0, Math.PI * 2); ctx.fill();
  text(ctx, 'EMBERFALL', 640, 356, 84, '#ffd9a0', 'center', '800');
  text(ctx, 'T A C T I C S', 640, 414, 40, '#ffb35c', 'center', '800');
  text(ctx, 'Ashes of the Ninth Banner — a turn-based tactics campaign in three battles',
    640, 458, 18, '#e8dcc2', 'center');
  const feats = ['⬢ 12×9 isometric grid · cover & high ground', '⚔ 5 heroes · 10 skills · cooldowns',
    '♨ Stun, burn & shields', '⚑ 3 battles · S-rank to chase'];
  text(ctx, feats.join('    '), 640, 496, 15, '#cbb894', 'center', '700');
  for (const b of buttons(G)) drawButton(ctx, b, G.hoverButton);
  text(ctx, 'Mouse + keyboard · fully offline · every pixel and sound drawn in code',
    640, 716, 14, '#a89a80', 'center');
  text(ctx, 'Command Ser Brannic, Wisp, Yara, Odile and Sister Maud against the Ashen host.',
    640, 742, 14, '#a89a80', 'center');
}

function drawHelp(ctx, G) {
  ctx.fillStyle = 'rgba(16,10,14,0.78)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  rr(ctx, 290, 70, 700, 590, 18);
  ctx.fillStyle = 'rgba(34,24,22,0.98)'; ctx.fill();
  ctx.strokeStyle = 'rgba(240,190,120,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, 'HOW TO COMMAND', 640, 116, 34, '#ffd9a0', 'center', '800');
  const lines = [
    ['Goal', 'Defeat every foe on the map. Clear all three battles; rank S needs par turns with all five heroes standing.'],
    ['Your turn', 'Each hero may move once and act once, in any order. Click a hero, click a blue tile to move, then click a red-ringed foe to attack — or use a skill (purple). Undo Move takes a move back before acting; Wait guards for +4 shield.'],
    ['Terrain', 'Forest and ruins give cover (harder to hit). Hills give +1 range, +2 damage and +8% hit. Rivers block; bridges cross. Rough ground costs 2 movement.'],
    ['Forecast', 'Hover a foe while aiming: hit chance and damage are shown before you commit. Wisp doubles damage from behind. Odile’s nova burns friends too — mind the patch.'],
    ['Skills', 'Every hero has two skills on cooldowns: stuns, piercing shots, area fire, heals and shields. The Ashen host uses theirs as well.'],
    ['Enemy AI', 'Foes hunt your healer and the wounded, take cover and high ground, and spend skills to secure kills. Keep Maud screened.'],
    ['Keys', 'Arrows/WASD move the cursor · Enter select/confirm · Tab next hero · 1/2 skills · Space attack mode · Q wait/guard · U undo move · E end turn · Esc cancel · M mute.'],
  ];
  let y = 162;
  for (const [head, body] of lines) {
    text(ctx, head, 340, y, 16.5, '#ffb35c', 'left', '800');
    y = wrap(ctx, body, 470, y, 470, 15, '#e8dcc2', 21) + 14;
  }
  for (const b of buttons(G)) drawButton(ctx, b, G.hoverButton);
}

function drawCampaign(ctx, G) {
  ctx.fillStyle = 'rgba(14,9,10,0.66)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  rr(ctx, 340, 140, 600, 450, 18);
  ctx.fillStyle = 'rgba(34,24,22,0.97)'; ctx.fill();
  ctx.strokeStyle = '#e8c84a'; ctx.lineWidth = 2.6; ctx.stroke();
  text(ctx, '⚑', 640, 216, 54, '#ffd24a', 'center');
  text(ctx, 'THE BANNER FLIES AGAIN', 640, 282, 38, '#ffd24a', 'center', '800');
  wrap(ctx, 'The Ash Warden is ash, the ford and the ruins are yours, and the ninth banner snaps in a clean wind for the first time in a year. The valley will remember who held the line.', 430, 336, 420, 17, '#e8dcc2', 26);
  const t = G.campaign;
  const rows = [
    ['Battles won', '3 / 3'], ['Total turns', t.turns],
    ['Damage dealt', t.dealt], ['Healing done', t.healed],
    ['Foes felled', t.kills], ['Backstab crits', t.crits],
  ];
  rows.forEach(([label, val], i) => {
    const x = 420 + (i % 2) * 250, y = 452 + Math.floor(i / 2) * 36;
    text(ctx, label, x, y, 14.5, '#a89a80');
    text(ctx, String(val), x + 190, y, 17, '#fff3dc', 'right', '800');
  });
  for (const b of buttons(G)) drawButton(ctx, b, G.hoverButton);
}

export function draw(ctx, G) {
  const S = G.S;
  ctx.save();
  if (S.shake > 0) {
    const m = S.shake * 9;
    ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
  }
  backdrop(ctx, S.time);
  const hl = G.screen === 'battle' ? highlights(S) : { move: new Map(), attack: [], attackRange: [], skill: [], path: null, aoe: [] };
  // Board slab shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(442, 648, 440, 62, 0, 0, Math.PI * 2); ctx.fill();
  const tiles = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) tiles.push([x, y]);
  tiles.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]));
  for (const [x, y] of tiles) drawTile(ctx, S, x, y);
  drawHighlights(ctx, S, hl);
  // Props and units interleave by depth so trees can hide a rogue.
  const drawables = [];
  for (const [x, y] of tiles) {
    const code = S.map[y][x];
    if (code === 'f' || code === 'r') drawables.push({ d: x + y + 0.4, fn: () => drawProp(ctx, S, x, y) });
  }
  for (const u of S.units) {
    if (u.dead && u.deathT > 0.8) continue;
    drawables.push({ d: u.animX + u.animY + 0.5, fn: () => drawUnit(ctx, S, u) });
  }
  drawables.sort((a, b) => a.d - b.d).forEach(d => d.fn());
  drawEffects(ctx, S);
  ctx.restore();
  if (G.screen === 'title') { drawTitle(ctx, G); return; }
  if (G.screen === 'help') { drawHelp(ctx, G); return; }
  drawTopBar(ctx, G);
  drawPanel(ctx, G);
  drawLog(ctx, G);
  drawBanner(ctx, S);
  if (G.screen === 'campaign') drawCampaign(ctx, G);
  else if (S.phase === 'won' || S.phase === 'lost') drawEndPanel(ctx, G);
}
