// Interface: HUD, title screen, full valley map, quest journal, dialogue,
// shop, help and the festival win screen. All canvas, all legible at
// 1280x720 — text is sized for screenshots, not just for play.

import { clamp, dist, pulse, TAU, wrapText } from './rng.js';
import { WORLD, TITLE, STRIP, DISTRICTS, LANDMARKS, DOCKS, riverX, RIVER_HALF, BAY_Y,
         SEASONS, WEATHERS, SHOP, HELP_LINES, NPCS, QUESTS } from './data.js';
import { districtAt, GROUND, ROADS } from './world.js';
import { rr, drawPerson, VIEW } from './render.js';

const INK = '#22352b', PAPER = 'rgba(253,246,227,0.96)', GOLD = '#f2b83c';
const font = (w, s) => `${w} ${s}px system-ui, "Segoe UI", sans-serif`;

function panel(ctx, x, y, w, h, r = 16, fill = PAPER) {
  ctx.save();
  ctx.shadowColor = 'rgba(16,30,22,0.38)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 7;
  ctx.fillStyle = fill; rr(ctx, x, y, w, h, r); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(122,90,48,0.55)'; ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, r); ctx.stroke();
}
function text(ctx, s, x, y, f, colour = INK, align = 'left') {
  ctx.font = f; ctx.fillStyle = colour; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function lanternIcon(ctx, x, y, s = 1, lit = true) {
  ctx.fillStyle = lit ? '#e8483f' : '#b8ac94';
  ctx.beginPath(); ctx.ellipse(x, y, 8 * s, 10.5 * s, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = lit ? '#ffe9a8' : '#d8cfb8';
  ctx.beginPath(); ctx.ellipse(x, y, 4.6 * s, 7.4 * s, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#c94f38'; rr(ctx, x - 2, y + 10.5 * s, 4, 6 * s, 2); ctx.fill();
}
export const clockText = (hour) => {
  const h = Math.floor(hour) % 24, m = Math.floor((hour % 1) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};
const seasonName = (st) => SEASONS[st.season].name;

// --- HUD ----------------------------------------------------------------------
export function drawHUD(ctx, st) {
  // top bar
  ctx.fillStyle = 'rgba(24,40,32,0.82)'; ctx.fillRect(0, 0, VIEW.w, 48);
  ctx.fillStyle = 'rgba(242,184,60,0.9)'; ctx.fillRect(0, 48, VIEW.w, 3);
  lanternIcon(ctx, 30, 23, 1.05);
  text(ctx, 'LANTERNFERRY VALLEY', 50, 25, font(800, 18), '#fdf6e3');
  // lantern progress
  const lit = st.lit.size;
  text(ctx, `🏮 ${lit} / 18 lanterns`, 318, 25, font(700, 16.5), '#ffe9a8');
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; rr(ctx, 318, 38, 150, 5, 2.5); ctx.fill();
  ctx.fillStyle = GOLD; rr(ctx, 318, 38, 150 * lit / 18, 5, 2.5); ctx.fill();
  const sunIcon = st.hour > 6 && st.hour < 19 ? '☀' : '☾';
  text(ctx, `Day ${st.day}   ${sunIcon} ${clockText(st.hour)}   ${seasonName(st)}   ${WEATHERS[st.weather]}`,
    662, 25, font(700, 17), '#eaf4e6', 'center');
  text(ctx, `Quests ${st.questsDone.size} / 24`, 958, 25, font(700, 16.5), '#cfe8d8', 'center');
  // coins
  ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(1092, 24, 11, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 2.4; ctx.stroke();
  text(ctx, '¢', 1092, 25, font(900, 14), '#7a5a10', 'center');
  text(ctx, String(st.coins), 1112, 25, font(800, 18), '#ffe9a8');
  text(ctx, st.muted ? 'Sound off' : 'Sound on', 1252, 25, font(700, 14), '#cfe8d8', 'right');

  drawMinimap(ctx, st);
  drawQuestTracker(ctx, st);

  // stamina + satchel summary, bottom left (hidden while dialogue is open,
  // so the conversation panel never clips it)
  if (st.mode !== 'dialogue') {
    panel(ctx, 18, VIEW.h - 88, 252, 72, 13, 'rgba(24,40,32,0.78)');
    text(ctx, 'Stamina', 34, VIEW.h - 70, font(700, 13.5), '#cfe8d8');
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; rr(ctx, 104, VIEW.h - 76, 150, 10, 5); ctx.fill();
    ctx.fillStyle = st.stamina > 0.25 ? '#7fdc8a' : '#e8483f';
    rr(ctx, 104, VIEW.h - 76, 150 * clamp(st.stamina, 0, 1), 10, 5); ctx.fill();
    // satchel items fitted by measured width over two lines; anything that
    // still does not fit collapses to "+n more (J)" instead of overflowing
    const items = Object.entries(st.inventory).filter(([, n]) => n > 0)
      .map(([k, n]) => `${k} ×${n}`);
    ctx.font = font(600, 12.5);
    const fits = (s) => ctx.measureText(s).width <= 220;
    const lines = [];
    let rest = items;
    for (let li = 0; li < 2 && rest.length; li++) {
      let take = 0, line = '';
      while (take < rest.length) {
        const trial = line ? `${line} · ${rest[take]}` : rest[take];
        const left = rest.length - take - 1;
        const suffix = li === 1 && left > 0 ? ` · +${left} more (J)` : '';
        if (!fits(trial + suffix)) break;
        line = trial; take++;
      }
      if (!take) {                       // one very long name: show it alone
        line = rest[0]; take = 1;
        if (li === 1 && rest.length > 1) line += ` · +${rest.length - 1} more (J)`;
      } else if (li === 1 && take < rest.length) {
        line += ` · +${rest.length - take} more (J)`;
      }
      lines.push(line);
      rest = rest.slice(take);
    }
    if (!lines.length) lines.push('Satchel empty — gather, fish, trade');
    lines.forEach((ln, i) => text(ctx, ln, 34, VIEW.h - 46 + i * 20, font(600, 12.5), '#fdf6e3'));
  }

  // interaction prompt
  if (st.prompt) {
    ctx.font = font(800, 17);
    const w = ctx.measureText(st.prompt).width + 52;
    panel(ctx, VIEW.w / 2 - w / 2, VIEW.h - 86, w, 44, 22, 'rgba(24,40,32,0.88)');
    lanternIcon(ctx, VIEW.w / 2 - w / 2 + 26, VIEW.h - 65, 0.95);
    text(ctx, st.prompt, VIEW.w / 2 + 14, VIEW.h - 63, font(800, 17), '#fdf6e3', 'center');
  }
  // toast
  if (st.toast && st.t < st.toast.until) {
    const a = clamp((st.toast.until - st.t) / 0.5, 0, 1);
    ctx.save(); ctx.globalAlpha = a;
    ctx.font = font(800, 19);
    const w = ctx.measureText(st.toast.text).width + 56;
    panel(ctx, VIEW.w / 2 - w / 2, 66, w, 48, 24, 'rgba(253,246,227,0.97)');
    lanternIcon(ctx, VIEW.w / 2 - w / 2 + 28, 89, 1);
    text(ctx, st.toast.text, VIEW.w / 2 + 14, 91, font(800, 19), INK, 'center');
    ctx.restore();
  }
  // route edge arrow when the target is off-screen
  if (st.routeTarget && st.mode === 'play') {
    const sx = (st.routeTarget.x - st.cam.x) * st.cam.zoom + VIEW.w / 2;
    const sy = (st.routeTarget.y - st.cam.y) * st.cam.zoom + VIEW.h / 2;
    if (sx < 30 || sx > VIEW.w - 30 || sy < 80 || sy > VIEW.h - 30) {
      const cx = clamp(sx, 56, VIEW.w - 56), cy = clamp(sy, 104, VIEW.h - 56);
      const ang = Math.atan2(sy - VIEW.h / 2, sx - VIEW.w / 2);
      const metres = Math.round(dist(st.player.x, st.player.y, st.routeTarget.x, st.routeTarget.y) / 10);
      ctx.save(); ctx.translate(cx, cy);
      ctx.fillStyle = 'rgba(24,40,32,0.85)';
      ctx.beginPath(); ctx.arc(0, 0, 27, 0, TAU); ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.rotate(ang); ctx.fillStyle = GOLD;
      ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(-7, -9); ctx.lineTo(-3, 0); ctx.lineTo(-7, 9);
      ctx.closePath(); ctx.fill();
      ctx.restore();
      text(ctx, `${metres} m`, cx, cy + 40, font(800, 14), '#fdf6e3', 'center');
    }
  }
}

function drawMinimap(ctx, st) {
  const x = VIEW.w - 222, y = 62, w = 204, h = 138;
  panel(ctx, x - 5, y - 5, w + 10, h + 10, 14, 'rgba(24,40,32,0.85)');
  const sx = w / WORLD.w, sy = h / WORLD.h;
  const cell = 8;
  for (let gy = 0; gy < h; gy += cell)
    for (let gx = 0; gx < w; gx += cell) {
      const wx = gx / sx, wy = gy / sy;
      ctx.fillStyle = wy > BAY_Y ? '#63b8d4' : GROUND[districtAt(wx, wy)][1];
      ctx.fillRect(x + gx, y + gy, cell, cell);
    }
  ctx.strokeStyle = '#63b8d4'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let wy = 0; wy <= BAY_Y; wy += 60) {
    const px = x + riverX(wy) * sx, py = y + wy * sy;
    wy === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.stroke();
  for (const lm of LANDMARKS) {
    ctx.fillStyle = st.lit.has(lm.id) ? '#ffd76a' : 'rgba(60,50,40,0.75)';
    ctx.beginPath(); ctx.arc(x + lm.x * sx, y + lm.y * sy, 3.1, 0, TAU); ctx.fill();
  }
  if (st.routeTarget) {
    ctx.strokeStyle = 'rgba(255,214,90,0.95)'; ctx.lineWidth = 2.4;
    ctx.setLineDash([2, 5]); ctx.lineDashOffset = -st.t * 14;
    ctx.beginPath();
    ctx.moveTo(x + st.player.x * sx, y + st.player.y * sy);
    ctx.lineTo(x + st.routeTarget.x * sx, y + st.routeTarget.y * sy);
    ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#e8483f';
    ctx.beginPath(); ctx.arc(x + st.routeTarget.x * sx, y + st.routeTarget.y * sy, 4.6, 0, TAU); ctx.fill();
  }
  const px = x + st.player.x * sx, py = y + st.player.y * sy;
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px, py, 5.6, 0, TAU); ctx.fill();
  ctx.fillStyle = '#1f7a6d'; ctx.beginPath(); ctx.arc(px, py, 3.8, 0, TAU); ctx.fill();
  text(ctx, 'M — valley map', x + w / 2, y + h + 22, font(700, 13), '#fdf6e3', 'center');
}

function drawQuestTracker(ctx, st) {
  const q = st.activeQuest;
  panel(ctx, 18, 62, 308, q ? 104 : 76, 15, 'rgba(253,246,227,0.94)');
  text(ctx, '✦ QUEST', 36, 84, font(900, 13.5), '#b86a1e');
  if (!q) {
    text(ctx, 'Light all 18 landmark lanterns', 36, 108, font(800, 16.5));
    text(ctx, 'Talk to neighbours (gold !) for 24 quests.', 36, 129, font(600, 13.5), '#5a6a5e');
    return;
  }
  text(ctx, q.title, 36, 108, font(800, 17));
  const obj = st.questObjectiveText(q);
  const lines = wrapText(obj, 272, (s) => { ctx.font = font(600, 14); return ctx.measureText(s).width; });
  lines.slice(0, 2).forEach((ln, i) => text(ctx, ln, 36, 131 + i * 19, font(600, 14), '#44564a'));
  if (st.routeTarget) {
    const m = Math.round(dist(st.player.x, st.player.y, st.routeTarget.x, st.routeTarget.y) / 10);
    text(ctx, `◈ ${m} m`, 310, 84, font(800, 14), '#b86a1e', 'right');
  }
}

// --- title screen (over the live valley) ---------------------------------------
export function drawTitle(ctx, st) {
  const g = ctx.createLinearGradient(0, 0, 0, 300);
  g.addColorStop(0, 'rgba(20,36,44,0.62)'); g.addColorStop(1, 'rgba(20,36,44,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW.w, 300);
  const g2 = ctx.createLinearGradient(0, VIEW.h - 240, 0, VIEW.h);
  g2.addColorStop(0, 'rgba(20,36,44,0)'); g2.addColorStop(1, 'rgba(20,36,44,0.66)');
  ctx.fillStyle = g2; ctx.fillRect(0, VIEW.h - 240, VIEW.w, 240);

  lanternIcon(ctx, VIEW.w / 2 - 352, 84, 1.7);
  lanternIcon(ctx, VIEW.w / 2 + 352, 84, 1.7);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 64px Georgia, "Times New Roman", serif';
  ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(24,40,32,0.85)';
  ctx.strokeText(TITLE, VIEW.w / 2, 86);
  const tg = ctx.createLinearGradient(0, 52, 0, 120);
  tg.addColorStop(0, '#fff6d8'); tg.addColorStop(0.6, '#ffd76a'); tg.addColorStop(1, '#f2a33c');
  ctx.fillStyle = tg; ctx.fillText(TITLE, VIEW.w / 2, 86);
  text(ctx, 'An open-world lantern-keeping adventure — cross the valley on foot, by ferry and by tram',
    VIEW.w / 2, 136, font(700, 19), '#fdf6e3', 'center');
  // quantified strip
  ctx.font = font(900, 21);
  const w = ctx.measureText(STRIP).width + 64;
  panel(ctx, VIEW.w / 2 - w / 2, 158, w, 46, 23, 'rgba(24,40,32,0.88)');
  text(ctx, STRIP, VIEW.w / 2, 182, font(900, 21), '#ffe9a8', 'center');

  // feature card, bottom left
  panel(ctx, 30, VIEW.h - 196, 412, 166, 16, 'rgba(253,246,227,0.95)');
  text(ctx, 'THE VALLEY AWAITS', 54, VIEW.h - 170, font(900, 14), '#b86a1e');
  const feats = [
    '🏮  Light 18 landmark lanterns, peak to shore',
    '⛴  Ride 12 signed ferry routes + the hillside tram',
    '✦  24 quests · fish, gather, trade, deliver',
    '☀  Day & night, rain, petals, 4 seasons (C)',
  ];
  feats.forEach((f, i) => text(ctx, f, 54, VIEW.h - 140 + i * 27, font(700, 15.5)));
  // controls card, bottom right
  panel(ctx, VIEW.w - 384, VIEW.h - 196, 354, 166, 16, 'rgba(24,40,32,0.88)');
  text(ctx, 'HOW TO PLAY', VIEW.w - 360, VIEW.h - 170, font(900, 14), GOLD);
  const keys = ['WASD / arrows — walk      Shift — sprint', 'E — talk · gather · fish · board · light',
    'M — valley map        J — journal', 'C — season     T — wait an hour     H — help'];
  keys.forEach((k, i) => text(ctx, k, VIEW.w - 360, VIEW.h - 140 + i * 27, font(700, 15.5), '#fdf6e3'));
  const a = 0.72 + pulse(st.t, 3.4) * 0.28;
  ctx.save(); ctx.globalAlpha = a;
  panel(ctx, VIEW.w / 2 - 170, VIEW.h - 78, 340, 52, 26, 'rgba(232,72,63,0.96)');
  text(ctx, '▶   Press ENTER to begin', VIEW.w / 2, VIEW.h - 51, font(900, 21), '#fff', 'center');
  ctx.restore();
}

// --- full valley map -------------------------------------------------------------
export function drawMap(ctx, st) {
  ctx.fillStyle = 'rgba(18,30,26,0.72)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, 34, 26, VIEW.w - 68, VIEW.h - 52, 20, '#f3e6c4');
  text(ctx, 'LANTERNFERRY VALLEY — MAP', 66, 62, '900 27px Georgia, serif', '#4a3421');
  text(ctx, `${st.lit.size} / 18 lanterns lit   ·   ${st.questsDone.size} / 24 quests done   ·   Day ${st.day}, ${clockText(st.hour)}, ${seasonName(st)}`,
    66, 92, font(700, 15.5), '#7a5a30');
  text(ctx, 'M / Esc — close', VIEW.w - 66, 62, font(800, 15), '#7a5a30', 'right');

  const mx = 62, my = 112, mw = 856, mh = 536;
  const sx = mw / WORLD.w, sy = mh / WORLD.h;
  ctx.save(); rr(ctx, mx, my, mw, mh, 14); ctx.clip();
  const cell = 7;
  for (let gy = 0; gy < mh; gy += cell)
    for (let gx = 0; gx < mw; gx += cell) {
      const wx = gx / sx, wy = gy / sy;
      ctx.fillStyle = wy > BAY_Y + 26 * Math.sin(wx / 260) ? '#63b8d4' : GROUND[districtAt(wx, wy)][1];
      ctx.fillRect(mx + gx, my + gy, cell, cell);
    }
  // snowpeak
  ctx.fillStyle = '#eef4f6';
  ctx.beginPath(); ctx.ellipse(mx + 385 * sx, my + 215 * sy, 86 * sx * 2.2, 60 * sy * 2.2, 0, 0, TAU); ctx.fill();
  // subtle terrain texture per district, so the map reads as a place and
  // not flat colour blocks (drawn under roads, labels and pins)
  const at = (x, y) => [mx + x * sx, my + y * sy];
  ctx.save(); ctx.globalAlpha = 0.55;
  ctx.fillStyle = '#2c6e4a';                                   // highland pines
  for (const [x, y] of [[170, 170], [255, 345], [520, 165], [705, 255], [145, 440], [770, 450], [610, 120]]) {
    const [px, py] = at(x, y);
    ctx.beginPath(); ctx.moveTo(px, py - 9); ctx.lineTo(px - 6, py + 6); ctx.lineTo(px + 6, py + 6);
    ctx.closePath(); ctx.fill();
  }
  for (const [x, y] of [[1600, 225], [2110, 175], [2310, 385], [1745, 545], [2210, 585], [1520, 380]]) {
    const [px, py] = at(x, y);                                 // sunflower heads
    ctx.fillStyle = '#f2b83c'; ctx.beginPath(); ctx.arc(px, py, 6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#7c5228'; ctx.beginPath(); ctx.arc(px, py, 2.8, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = '#2c7a52'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  for (const [x, y] of [[1640, 770], [2160, 745], [1740, 1030], [2060, 1060], [2310, 960], [1560, 950]]) {
    const [px, py] = at(x, y);                                 // bamboo culms
    for (const dx of [-5, 0, 5]) {
      ctx.beginPath(); ctx.moveTo(px + dx, py + 8); ctx.lineTo(px + dx * 1.5, py - 10); ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgba(46,130,110,0.8)'; ctx.lineWidth = 2.4;
  for (let i = 0; i < 3; i++) {                                // terrace contours
    const [x0, yy] = at(120, 815 + i * 42), [x1] = at(405, 0);
    ctx.beginPath(); ctx.moveTo(x0, yy);
    ctx.quadraticCurveTo((x0 + x1) / 2, yy - 13, x1, yy + 3); ctx.stroke();
  }
  ctx.fillStyle = '#c94f38';                                   // village rooftops
  for (const [x, y] of [[675, 895], [985, 895], [880, 1135], [715, 1065]]) {
    const [px, py] = at(x, y);
    ctx.beginPath(); ctx.moveTo(px - 8, py + 4); ctx.lineTo(px, py - 7); ctx.lineTo(px + 8, py + 4);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2.2;
  for (const [x, y] of [[300, 1445], [700, 1490], [1100, 1440], [1500, 1500], [1900, 1455], [2250, 1505]]) {
    const [px, py] = at(x, y);                                 // harbour waves
    ctx.beginPath(); ctx.moveTo(px - 11, py);
    ctx.quadraticCurveTo(px - 4, py - 5, px + 2, py);
    ctx.quadraticCurveTo(px + 7, py + 4, px + 12, py - 1); ctx.stroke();
  }
  ctx.restore();
  // roads
  ctx.strokeStyle = 'rgba(230,211,163,0.95)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach(([x, y], i) => i ? ctx.lineTo(mx + x * sx, my + y * sy) : ctx.moveTo(mx + x * sx, my + y * sy));
    ctx.stroke();
  }
  // river + ferry route
  ctx.strokeStyle = '#4aa3c8'; ctx.lineWidth = RIVER_HALF * 2 * sx; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let wy = 0; wy <= BAY_Y; wy += 40) {
    const px = mx + riverX(wy) * sx, py = my + wy * sy;
    wy === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(150,210,232,0.65)'; ctx.lineWidth = RIVER_HALF * 1.05 * sx;
  ctx.beginPath();                                             // lighter mid-channel
  for (let wy = 0; wy <= BAY_Y; wy += 40) {
    const px = mx + riverX(wy) * sx, py = my + wy * sy;
    wy === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.6;
  ctx.setLineDash([7, 7]); ctx.lineDashOffset = -st.t * 20;
  ctx.beginPath();
  DOCKS.forEach((d, i) => {
    const px = mx + riverX(d.y) * sx, py = my + d.y * sy;
    i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  });
  ctx.stroke(); ctx.setLineDash([]);
  for (const d of DOCKS) {
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#3a6ea8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(mx + d.x * sx, my + d.y * sy, 4.6, 0, TAU); ctx.fill(); ctx.stroke();
  }
  // quest route
  if (st.routeTarget) {
    ctx.strokeStyle = '#e8483f'; ctx.lineWidth = 3.6; ctx.setLineDash([2, 9]);
    ctx.lineDashOffset = -st.t * 30; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(mx + st.player.x * sx, my + st.player.y * sy);
    ctx.quadraticCurveTo(mx + (st.player.x + st.routeTarget.x) / 2 * sx,
      my + ((st.player.y + st.routeTarget.y) / 2 - 90) * sy,
      mx + st.routeTarget.x * sx, my + st.routeTarget.y * sy);
    ctx.stroke(); ctx.setLineDash([]);
  }
  // district names
  for (const d of DISTRICTS) {
    ctx.font = '900 19px Georgia, serif';
    ctx.lineWidth = 4.4; ctx.strokeStyle = 'rgba(253,246,227,0.85)';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const px = mx + d.x * sx, py = my + d.y * sy;
    ctx.strokeText(d.name.toUpperCase(), px, py);
    ctx.fillStyle = 'rgba(46,64,48,0.92)'; ctx.fillText(d.name.toUpperCase(), px, py);
  }
  // neighbours (under the pins, so their dots never cover a label)
  for (const n of st.npcs) {
    ctx.fillStyle = n.colour; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(mx + n.x * sx, my + n.y * sy, 5, 0, TAU); ctx.fill(); ctx.stroke();
  }
  // landmark pins + labels
  LANDMARKS.forEach((lm, i) => {
    const px = mx + lm.x * sx, py = my + lm.y * sy;
    const lit = st.lit.has(lm.id);
    ctx.fillStyle = lit ? '#f2b83c' : '#fdf6e3';
    ctx.strokeStyle = lit ? '#b86a1e' : '#7a6a52'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px, py, 9.5, 0, TAU); ctx.fill(); ctx.stroke();
    // every pin keeps its number; gold fill alone means "lit"
    text(ctx, String(i + 1), px, py + 0.5, font(900, 11), lit ? '#7a4a10' : '#5a4a34', 'center');
    ctx.font = font(700, 12);
    const label = lm.name;
    const w = ctx.measureText(label).width + 12;
    const place = { snowpeak: [-1, -8], tramtop: [-1, 12], pinegate: [1, 0], falls: [1, 0],
      windmill: [-1, -18], beehives: [0, 22], scarecrow: [0, -28], mirrorpond: [-1, -20],
      waterwheel: [-1, 12], heron: [1, 6], bell: [0, -30], market: [1, 24], teahouse: [1, -16],
      panda: [1, -18], shrine: [0, 22], hotpot: [-1, -20], lighthouse: [1, 10], cranes: [-1, 12] }[lm.id]
      || [i % 2 ? 1 : -1, 0];
    const lx = clamp(place[0] === 0 ? px - w / 2 : px + place[0] * 14 - (place[0] < 0 ? w : 0),
      mx + 4, mx + mw - w - 4);
    const ly = clamp(py - 10 + place[1], my + 4, my + mh - 24);
    ctx.fillStyle = 'rgba(253,246,227,0.88)'; rr(ctx, lx, ly, w, 19, 9); ctx.fill();
    text(ctx, label, lx + w / 2, ly + 10, font(700, 12), '#3d3222', 'center');
  });
  // player arrow
  const px = mx + st.player.x * sx, py = my + st.player.y * sy;
  ctx.save(); ctx.translate(px, py);
  ctx.fillStyle = '#e8483f'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(9, 9); ctx.lineTo(0, 4); ctx.lineTo(-9, 9);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  // YOU sits above the arrow on its own pill, clear of landmark chips below
  ctx.fillStyle = 'rgba(253,246,227,0.92)'; rr(ctx, px - 19, py - 35, 38, 17, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(194,46,38,0.65)'; ctx.lineWidth = 1.6; ctx.stroke();
  text(ctx, 'YOU', px, py - 26, font(900, 12), '#c22e26', 'center');
  ctx.restore();
  ctx.strokeStyle = 'rgba(122,90,48,0.7)'; ctx.lineWidth = 2.4;
  rr(ctx, mx, my, mw, mh, 14); ctx.stroke();
  // compass
  ctx.save(); ctx.translate(mx + mw - 40, my + 44);
  ctx.fillStyle = 'rgba(253,246,227,0.9)'; ctx.beginPath(); ctx.arc(0, 0, 27, 0, TAU); ctx.fill();
  ctx.fillStyle = '#c94f38';
  ctx.beginPath(); ctx.moveTo(0, -21); ctx.lineTo(6, 4); ctx.lineTo(-6, 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7a8a7e';
  ctx.beginPath(); ctx.moveTo(0, 21); ctx.lineTo(6, -4); ctx.lineTo(-6, -4); ctx.closePath(); ctx.fill();
  text(ctx, 'N', 0, -33, font(900, 15), '#4a3421', 'center');
  ctx.restore();

  // sidebar: legend + active quest + ferry list
  const bx = 942, bw = 272;
  panel(ctx, bx, 112, bw, 536, 14, 'rgba(253,246,227,0.97)');
  let ly = 140;
  text(ctx, 'LEGEND', bx + 22, ly, font(900, 15), '#b86a1e'); ly += 27;
  // first two rows draw the actual numbered pins used on the map
  const legend = [
    ['pin-lit', 'Gold pin = lit landmark'],
    ['pin-unlit', 'Cream pin = unlit — press E'],
    ['○', 'Ferry dock — 12 routes'], ['- -', 'Ferry route down the river'],
    ['●', 'Neighbour (gold ! = quest)'], ['▲', 'You, the lantern keeper'],
  ];
  for (const [icon, label] of legend) {
    if (icon.startsWith('pin')) {
      const litPin = icon === 'pin-lit';
      ctx.fillStyle = litPin ? '#f2b83c' : '#fdf6e3';
      ctx.strokeStyle = litPin ? '#b86a1e' : '#7a6a52'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(bx + 24, ly, 9, 0, TAU); ctx.fill(); ctx.stroke();
      text(ctx, '7', bx + 24, ly + 0.5, font(900, 10.5), litPin ? '#7a4a10' : '#5a4a34', 'center');
    } else {
      text(ctx, icon, bx + 24, ly, font(800, 15), '#3a6ea8', 'center');
    }
    text(ctx, label, bx + 46, ly, font(600, 14));
    ly += 22.5;
  }
  ly += 8;
  text(ctx, 'ACTIVE QUEST', bx + 22, ly, font(900, 15), '#b86a1e'); ly += 26;
  if (st.activeQuest) {
    const lines = wrapText(st.activeQuest.title, bw - 44,
      (s) => { ctx.font = font(800, 16.5); return ctx.measureText(s).width; });
    lines.slice(0, 2).forEach((ln) => { text(ctx, ln, bx + 22, ly, font(800, 16.5)); ly += 21; });
    const obj = wrapText(st.questObjectiveText(st.activeQuest), bw - 44,
      (s) => { ctx.font = font(600, 14.5); return ctx.measureText(s).width; });
    obj.slice(0, 3).forEach((ln) => { text(ctx, ln, bx + 22, ly, font(600, 14.5), '#44564a'); ly += 19; });
    text(ctx, `Reward ${st.activeQuest.reward} coins`, bx + 22, ly + 1, font(800, 14.5), '#b86a1e');
    ly += 30;
  } else {
    text(ctx, 'None — find a gold ! neighbour.', bx + 22, ly, font(600, 14.5), '#44564a');
    ly += 30;
  }
  text(ctx, 'FERRY DOCKS, NORTH → SOUTH', bx + 22, ly, font(900, 13.5), '#b86a1e'); ly += 24;
  // two columns (1–6 down the left, 7–12 down the right) so all twelve
  // stay inside the panel even when the quest text wraps an extra line
  const shortDock = (name) => name.replace('Bellbridge West', 'Bellbridge W')
    .replace('Southbridge East', 'Southbridge E');
  DOCKS.forEach((d, i) => {
    const col = i < 6 ? 0 : 1, row = i % 6;
    text(ctx, `${i + 1}. ${shortDock(d.name)}`, bx + 20 + col * 130, ly + row * 19,
      font(600, 12), '#44564a');
  });
  ly += 6 * 19 + 8;
  text(ctx, 'E at a dock rides on, Q rides back.', bx + 22, ly, font(600, 12.5), '#7a5a30');
  text(ctx, 'Light all 18 pins for the festival.', bx + 22, ly + 20, font(600, 12.5), '#7a5a30');
}

// --- journal ---------------------------------------------------------------------
export function drawJournal(ctx, st) {
  ctx.fillStyle = 'rgba(18,30,26,0.66)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, 150, 54, 980, 612, 20);
  text(ctx, 'KEEPER’S JOURNAL', 190, 98, '900 28px Georgia, serif', '#4a3421');
  text(ctx, `Day ${st.day} · ${seasonName(st)} · ${st.coins} coins · ${st.lit.size}/18 lanterns · ${st.questsDone.size}/24 quests`,
    190, 128, font(700, 15.5), '#7a5a30');
  text(ctx, 'J / Esc — close', 1090, 98, font(800, 15), '#7a5a30', 'right');
  // quests column
  text(ctx, 'QUESTS', 190, 168, font(900, 15), '#b86a1e');
  let y = 196;
  const npcName = (id) => NPCS.find((n) => n.id === id)?.name || id;
  for (const q of QUESTS) {
    const done = st.questsDone.has(q.id);
    const active = st.activeQuest?.id === q.id;
    const known = done || active || st.questsSeen.has(q.id);
    const mark = done ? '✓' : active ? '✦' : known ? '·' : '?';
    text(ctx, mark, 196, y, font(900, 15), done ? '#3e9e6a' : active ? '#e8483f' : '#a89880', 'center');
    text(ctx, known ? q.title : 'Undiscovered quest', 216, y,
      font(active ? 800 : 600, 14.5), done ? '#7a8a7e' : INK);
    if (known) text(ctx, npcName(q.giver).split(' ')[0], 600, y, font(600, 13), '#8a9a8e', 'right');
    y += 19.2;
    if (y > 640) break;
  }
  // satchel + lanterns column. The satchel is two compact columns and the
  // landmark section sits at a fixed height, so even a satchel holding
  // every item type in the game cannot push it off the panel.
  const bx = 650;
  text(ctx, 'SATCHEL', bx, 168, font(900, 15), '#b86a1e');
  const items = Object.entries(st.inventory).filter(([, n]) => n > 0);
  if (!items.length) {
    text(ctx, 'Empty — gather glowing spots, fish piers,', bx, 196, font(600, 14.5), '#5a6a5e');
    text(ctx, 'or trade at the Lantern Market stall.', bx, 219, font(600, 14.5), '#5a6a5e');
  }
  items.forEach(([k, n], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = bx + col * 228, y2 = 196 + row * 23;
    text(ctx, `• ${k}`, x, y2, font(700, 14));
    text(ctx, `× ${n}`, x + 208, y2, font(800, 14), '#b86a1e', 'right');
  });
  if (items.length <= 8) {
    text(ctx, 'F — release a sky lantern · C — change season', bx, 356, font(600, 13.5), '#8a9a8e');
  }
  const ly0 = 398;
  text(ctx, 'LANDMARK LANTERNS', bx, ly0, font(900, 15), '#b86a1e');
  LANDMARKS.forEach((lm, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = bx + col * 228, y2 = ly0 + 28 + row * 24;
    lanternIcon(ctx, x + 9, y2, 0.82, st.lit.has(lm.id));
    text(ctx, lm.name, x + 26, y2, font(600, 13), st.lit.has(lm.id) ? INK : '#8a9a8e');
  });
  text(ctx, 'Light all 18 to start the Lantern Festival.', bx, ly0 + 28 + 9 * 24,
    font(700, 14.5), '#b86a1e');
}

// --- dialogue ----------------------------------------------------------------------
export function drawDialogue(ctx, st) {
  const d = st.dialogue;
  if (!d) return;
  const y = VIEW.h - 218;
  panel(ctx, 90, y, VIEW.w - 180, 188, 20);
  // portrait
  ctx.save();
  ctx.beginPath(); ctx.arc(196, y + 94, 66, 0, TAU); ctx.clip();
  const g = ctx.createLinearGradient(0, y + 28, 0, y + 160);
  g.addColorStop(0, '#bfe3d8'); g.addColorStop(1, '#7fb8a4');
  ctx.fillStyle = g; ctx.fillRect(130, y + 28, 132, 132);
  const fake = { ...st, _glows: [], darkness: 0 };
  drawPerson(ctx, fake, 196, y + 158, {
    colour: d.npc.colour, hat: d.npc.hat, dir: 1, scale: 1.55, seed: 2,
  });
  ctx.restore();
  ctx.strokeStyle = 'rgba(122,90,48,0.7)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(196, y + 94, 66, 0, TAU); ctx.stroke();
  text(ctx, d.npc.name, 292, y + 42, font(900, 23), '#4a3421');
  const lines = wrapText(d.text, d.quest ? 520 : 830,
    (s) => { ctx.font = font(600, 18.5); return ctx.measureText(s).width; });
  lines.slice(0, 4).forEach((ln, i) => text(ctx, ln, 292, y + 78 + i * 27, font(600, 18.5), '#33463a'));
  if (d.quest) {
    const qx = 850;
    panel(ctx, qx, y + 24, 308, 140, 14, 'rgba(255,243,205,0.98)');
    text(ctx, d.questState === 'complete' ? '✦ QUEST COMPLETE?' : '✦ NEW QUEST', qx + 20, y + 50,
      font(900, 13.5), '#b86a1e');
    const tl = wrapText(d.quest.title, 268,
      (s) => { ctx.font = font(900, 18); return ctx.measureText(s).width; });
    tl.slice(0, 2).forEach((ln, i) => text(ctx, ln, qx + 20, y + 78 + i * 23, font(900, 18)));
    text(ctx, `Reward: ${d.quest.reward} coins`, qx + 20, y + 78 + tl.length * 23 + 4,
      font(800, 15), '#7a5a30');
  }
  const hint = d.quest
    ? (d.questState === 'complete' ? 'E — hand it in        Esc — not yet' : 'E — accept quest        Esc — maybe later')
    : 'E / Esc — close';
  text(ctx, hint, 292, y + 162, font(800, 15.5), '#b86a1e');
}

// --- shop / help / win ----------------------------------------------------------------
export function drawShop(ctx, st) {
  ctx.fillStyle = 'rgba(18,30,26,0.55)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, 340, 108, 600, 504, 20);
  text(ctx, '🏮 LANTERN MARKET STALL', 640, 152, '900 27px Georgia, serif', '#4a3421', 'center');
  text(ctx, `You have ${st.coins} coins · press 1–6 to buy · Esc to leave`,
    640, 184, font(700, 15.5), '#7a5a30', 'center');
  SHOP.forEach((s, i) => {
    const y = 228 + i * 60;
    const afford = st.coins >= s.price;
    panel(ctx, 376, y - 24, 528, 50, 12, afford ? 'rgba(255,251,238,0.98)' : 'rgba(238,230,214,0.9)');
    text(ctx, String(i + 1), 402, y + 1, font(900, 19), '#b86a1e', 'center');
    text(ctx, s.item, 432, y - 8, font(800, 17.5), afford ? INK : '#9a8f7d');
    text(ctx, s.blurb, 432, y + 14, font(600, 13.5), '#7a8a7e');
    const owned = st.inventory[s.item] || 0;
    if (owned) text(ctx, `owned ×${owned}`, 790, y + 1, font(700, 14), '#3e9e6a', 'right');
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(838, y + 1, 10, 0, TAU); ctx.fill();
    text(ctx, String(s.price), 856, y + 1, font(900, 17), afford ? '#7a5a10' : '#b0a48e');
  });
}

export function drawHelp(ctx, st) {
  ctx.fillStyle = 'rgba(18,30,26,0.62)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, 330, 84, 620, 552, 20);
  text(ctx, 'HOW TO KEEP THE VALLEY LIT', 640, 130, '900 26px Georgia, serif', '#4a3421', 'center');
  text(ctx, 'Light all 18 landmark lanterns to begin the Lantern Festival.',
    640, 162, font(700, 16), '#7a5a30', 'center');
  HELP_LINES.forEach(([k, v], i) => {
    const y = 202 + i * 35;
    text(ctx, k, 392, y, font(900, 16.5), '#b86a1e');
    text(ctx, v, 548, y, font(600, 15.5));
  });
  text(ctx, 'Progress saves automatically in this browser.  H / Esc — close',
    640, 604, font(700, 14.5), '#7a8a7e', 'center');
}

export function drawWin(ctx, st) {
  ctx.fillStyle = 'rgba(16,22,52,0.45)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, 290, 168, 700, 384, 24, 'rgba(253,246,227,0.97)');
  lanternIcon(ctx, 400, 238, 1.9); lanternIcon(ctx, 880, 238, 1.9);
  text(ctx, '🏮 THE LANTERN FESTIVAL 🏮', 640, 240, '900 36px Georgia, serif', '#4a3421', 'center');
  const lines = [
    'All 18 landmark lanterns burn from Snowpeak to the lighthouse.',
    'The river carries their light through every district, and the',
    'whole valley has come down to the banks to watch.',
    '',
    `Quests completed: ${st.questsDone.size} / 24      Coins: ${st.coins}      Days: ${st.day}`,
    'Thank you for keeping the valley lit, keeper.',
  ];
  lines.forEach((ln, i) => text(ctx, ln, 640, 300 + i * 32, font(i === 4 ? 900 : 600, 18),
    i === 4 ? '#b86a1e' : '#33463a', 'center'));
  panel(ctx, 490, 478, 300, 48, 24, 'rgba(232,72,63,0.96)');
  text(ctx, 'Enter — keep exploring', 640, 503, font(900, 18), '#fff', 'center');
}
