// Rendering: the whole valley is drawn with canvas shapes — no images.
// Order: ground tiles, roads, river, bridges, quest route, then every
// object (scenery, landmarks, neighbours, ferry, tram, keeper) sorted by
// y for depth, then dusk lighting, lantern glow and weather on top.

import { clamp, lerp, dist, hash2, pulse, TAU } from './rng.js';
import { WORLD, riverX, RIVER_HALF, BRIDGES, BAY_Y, LANDMARKS, DOCKS, TRAM, SEASONS } from './data.js';
import { districtAt, GROUND, ROADS, tileShade } from './world.js';

export const VIEW = { w: 1280, h: 720 };

const rr = (ctx, x, y, w, h, r) => {           // rounded rect path
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
};
export { rr };

function shadow(ctx, x, y, rx, ry = rx * 0.32, a = 0.20) {
  ctx.fillStyle = `rgba(24,44,30,${a})`;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill();
}

// --- ground -----------------------------------------------------------------
function drawGround(ctx, st, view) {
  const TILE = 40, season = SEASONS[st.season];
  const x0 = Math.max(0, Math.floor(view.x / TILE) * TILE);
  const y0 = Math.max(0, Math.floor(view.y / TILE) * TILE);
  for (let y = y0; y < view.y + view.h + TILE; y += TILE) {
    for (let x = x0; x < view.x + view.w + TILE; x += TILE) {
      const cx = x + TILE / 2, cy = y + TILE / 2;
      const d = districtAt(cx, cy);
      const shades = GROUND[d];
      let col = shades[Math.floor(tileShade(x / TILE, y / TILE) * 3) % 3];
      if (d === 'terraces') {                       // flooded contour bands
        const band = Math.floor((cy + 90 * Math.sin(cx / 260)) / 64) % 3;
        col = ['#69b8a6', '#8fce62', '#a5dd7e'][band];
      }
      if (d === 'highlands') {                      // snow cap around the peak
        const dp = dist(cx, cy, 385, 215);
        if (dp < 300) col = dp < 150 ? '#eef4f6' : dp < 225 ? '#c9d8cf' : col;
      }
      if (d === 'village' && dist(cx, cy, 790, 855) < 150) col = '#e3cf9f';  // market plaza
      ctx.fillStyle = col;
      ctx.fillRect(x, y, TILE + 1, TILE + 1);
      if (season.ground > 0) {                      // autumn / winter wash
        ctx.fillStyle = st.season === 3
          ? `rgba(238,244,247,${season.ground * (0.55 + tileShade(x / TILE, y / TILE) * 0.45)})`
          : `rgba(216,138,54,${season.ground})`;
        ctx.fillRect(x, y, TILE + 1, TILE + 1);
      }
      // speckle detail, stable per tile
      const h = hash2(x / TILE, y / TILE, 21);
      if (h > 0.55 && d !== 'harbour') {
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.fillRect(x + h * 26, y + ((h * 37) % 1) * 28, 5, 3);
      }
      if (d === 'sunflower' && h > 0.3 && st.season !== 3) {   // seedling rows (not in snow)
        ctx.fillStyle = 'rgba(90,130,40,0.35)';
        ctx.fillRect(x + 6, y + 18, 28, 3);
      }
    }
  }
}

function strokeRoad(ctx, pts, width, colour) {
  ctx.strokeStyle = colour; ctx.lineWidth = width;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

function drawRoadsAndRiver(ctx, st, view) {
  for (const road of ROADS) {
    strokeRoad(ctx, road, 34, 'rgba(146,112,66,0.55)');
    strokeRoad(ctx, road, 26, '#e6d3a3');
    strokeRoad(ctx, road, 3, 'rgba(255,250,230,0.5)');
  }
  // river body
  const grad = ctx.createLinearGradient(view.x, 0, view.x + view.w, 0);
  grad.addColorStop(0, '#3f8fb8'); grad.addColorStop(0.5, '#63b8d4'); grad.addColorStop(1, '#3f8fb8');
  ctx.fillStyle = grad;
  ctx.beginPath();
  for (let y = -40; y <= BAY_Y + 40; y += 40) {
    const x = riverX(y) - RIVER_HALF;
    y === -40 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  for (let y = BAY_Y + 40; y >= -40; y -= 40) ctx.lineTo(riverX(y) + RIVER_HALF, y);
  ctx.closePath(); ctx.fill();
  // harbour bay
  ctx.beginPath();
  ctx.moveTo(-40, WORLD.h + 40);
  for (let x = -40; x <= WORLD.w + 40; x += 60) ctx.lineTo(x, BAY_Y + 26 * Math.sin(x / 260));
  ctx.lineTo(WORLD.w + 40, WORLD.h + 40);
  ctx.closePath(); ctx.fill();
  // animated sparkle + current lines
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    const y = ((i * 173 + st.t * 26) % (BAY_Y + 160)) - 60;
    const x = riverX(y) + (hash2(i, 3) - 0.5) * RIVER_HALF * 1.35;
    if (x < view.x - 40 || x > view.x + view.w + 40 || y < view.y - 40 || y > view.y + view.h + 40) continue;
    ctx.beginPath(); ctx.moveTo(x - 13, y); ctx.quadraticCurveTo(x, y - 4, x + 13, y); ctx.stroke();
  }
  for (let i = 0; i < 40; i++) {                    // bay wavelets
    const x = hash2(i, 9) * WORLD.w, y = BAY_Y + 50 + hash2(i, 11) * 190;
    if (x < view.x - 40 || x > view.x + view.w + 40 || y < view.y - 40 || y > view.y + view.h + 40) continue;
    const bob = Math.sin(st.t * 1.6 + i) * 3;
    ctx.beginPath(); ctx.moveTo(x - 18, y + bob); ctx.quadraticCurveTo(x, y - 5 + bob, x + 18, y + bob); ctx.stroke();
  }
  // sandy banks
  ctx.strokeStyle = 'rgba(230,211,163,0.85)'; ctx.lineWidth = 7;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let y = -40; y <= BAY_Y + 20; y += 40) {
      const x = riverX(y) + side * (RIVER_HALF + 3);
      y === -40 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // footbridges: arched planks + rails + end lanterns
  for (const by of BRIDGES) {
    const cx = riverX(by), w = RIVER_HALF * 2 + 130;
    shadow(ctx, cx, by + 34, w / 2, 13, 0.16);
    ctx.fillStyle = '#a9743f'; rr(ctx, cx - w / 2, by - 26, w, 52, 10); ctx.fill();
    ctx.fillStyle = '#c08a4e'; rr(ctx, cx - w / 2, by - 26, w, 44, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(90,58,28,0.55)'; ctx.lineWidth = 2;
    for (let x = cx - w / 2 + 14; x < cx + w / 2 - 6; x += 22) {
      ctx.beginPath(); ctx.moveTo(x, by - 24); ctx.lineTo(x, by + 16); ctx.stroke();
    }
    ctx.strokeStyle = '#7c5228'; ctx.lineWidth = 5;
    for (const dy of [-26, 18]) {
      ctx.beginPath(); ctx.moveTo(cx - w / 2, by + dy);
      ctx.quadraticCurveTo(cx, by + dy - 12, cx + w / 2, by + dy); ctx.stroke();
    }
  }
  // tram cable
  ctx.strokeStyle = 'rgba(40,44,52,0.75)'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(TRAM.a.x, TRAM.a.y - 66); ctx.lineTo(TRAM.b.x, TRAM.b.y - 66); ctx.stroke();
  ctx.strokeStyle = 'rgba(40,44,52,0.35)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(TRAM.a.x, TRAM.a.y - 58); ctx.lineTo(TRAM.b.x, TRAM.b.y - 58); ctx.stroke();
}

// Dotted route to the active quest target, with a bouncing marker.
function drawRoute(ctx, st) {
  const target = st.routeTarget;
  if (!target) return;
  const p = st.player;
  const mx = (p.x + target.x) / 2, my = (p.y + target.y) / 2 - dist(p.x, p.y, target.x, target.y) * 0.14;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,214,90,0.95)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.setLineDash([2, 17]); ctx.lineDashOffset = -st.t * 42;
  ctx.beginPath(); ctx.moveTo(p.x, p.y - 8); ctx.quadraticCurveTo(mx, my, target.x, target.y - 10); ctx.stroke();
  ctx.setLineDash([]);
  const bob = Math.sin(st.t * 3.2) * 6;
  ctx.strokeStyle = 'rgba(255,214,90,0.9)'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.ellipse(target.x, target.y + 4, 30 + pulse(st.t, 3) * 8, 11, 0, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#e8483f';
  ctx.beginPath();
  ctx.moveTo(target.x, target.y - 34 + bob);
  ctx.quadraticCurveTo(target.x - 15, target.y - 62 + bob, target.x, target.y - 72 + bob);
  ctx.quadraticCurveTo(target.x + 15, target.y - 62 + bob, target.x, target.y - 34 + bob);
  ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(target.x, target.y - 56 + bob, 6.5, 0, TAU); ctx.fill();
  ctx.restore();
}

// --- scenery pieces ----------------------------------------------------------
function treeCanopy(ctx, x, y, r, colour, dark) {
  shadow(ctx, x + 6, y + r * 0.72, r * 0.95);
  ctx.fillStyle = '#6d4a2c'; ctx.fillRect(x - 4, y + r * 0.25, 8, r * 0.62);
  for (const [ox, oy, orad, c] of [[-r * 0.42, r * 0.1, r * 0.62, dark], [r * 0.42, r * 0.08, r * 0.6, dark],
                                    [0, -r * 0.34, r * 0.78, colour], [-r * 0.3, -r * 0.12, r * 0.5, colour],
                                    [r * 0.34, -r * 0.16, r * 0.48, colour]]) {
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + ox, y + oy, orad, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  ctx.beginPath(); ctx.arc(x - r * 0.26, y - r * 0.52, r * 0.3, 0, TAU); ctx.fill();
}

function drawDecor(ctx, st, d) {
  const { x, y, s, v } = d, season = st.season;
  switch (d.kind) {
    case 'house': {
      const w = 76 * s, h = 52 * s;
      shadow(ctx, x + 8, y + h * 0.52, w * 0.58, 12);
      ctx.fillStyle = ['#fdf3dd', '#f7e8c8', '#f3dfc0', '#efe6d8'][v % 4];
      rr(ctx, x - w / 2, y - h / 2, w, h, 5); ctx.fill();
      ctx.strokeStyle = 'rgba(120,84,44,0.35)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = d.roof || '#c94f38';                       // pitched roof
      ctx.beginPath();
      ctx.moveTo(x - w / 2 - 9 * s, y - h / 2 + 4);
      ctx.lineTo(x, y - h / 2 - 34 * s);
      ctx.lineTo(x + w / 2 + 9 * s, y - h / 2 + 4);
      ctx.quadraticCurveTo(x, y - h / 2 + 16 * s, x - w / 2 - 9 * s, y - h / 2 + 4);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath(); ctx.moveTo(x, y - h / 2 - 34 * s); ctx.lineTo(x + w / 2 + 9 * s, y - h / 2 + 4);
      ctx.quadraticCurveTo(x + w / 4, y - h / 2 + 10 * s, x, y - h / 2 - 6 * s); ctx.fill();
      if (season === 3) { ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath(); ctx.moveTo(x - w / 2 - 4, y - h / 2); ctx.lineTo(x, y - h / 2 - 34 * s);
        ctx.lineTo(x + w / 2 + 4, y - h / 2); ctx.quadraticCurveTo(x, y - h / 2 - 14 * s, x - w / 2 - 4, y - h / 2); ctx.fill(); }
      ctx.fillStyle = '#7c5228'; rr(ctx, x - 9 * s, y + h / 2 - 26 * s, 18 * s, 26 * s, 7 * s); ctx.fill();
      const litWin = st.darkness > 0.25;
      ctx.fillStyle = litWin ? '#ffd76a' : '#9fd0dc';
      for (const dx of [-w * 0.32, w * 0.32]) { rr(ctx, x + dx - 8 * s, y - 4 * s, 16 * s, 15 * s, 3); ctx.fill();
        ctx.strokeStyle = 'rgba(120,84,44,0.6)'; ctx.lineWidth = 1.6; ctx.stroke(); }
      if (litWin) st._glows.push([x, y, 56 * s, 0.19]);
      break;
    }
    case 'stall': {
      const cols = [['#e8483f', '#fdf3dd'], ['#3a6ea8', '#fdf3dd'], ['#e8a33c', '#b83a5a'], ['#3e9e6a', '#fdf3dd']][v % 4];
      shadow(ctx, x + 5, y + 24, 34, 9);
      ctx.fillStyle = '#a9743f'; rr(ctx, x - 27, y - 2, 54, 26, 4); ctx.fill();
      const goods = ['#e8483f', '#f2c14e', '#7fbf5a', '#e07840', '#b83a5a'];
      for (let i = 0; i < 5; i++) { ctx.fillStyle = goods[(i + v) % 5];
        ctx.beginPath(); ctx.arc(x - 18 + i * 9, y + 3 + (i % 2) * 5, 5.4, 0, TAU); ctx.fill(); }
      for (const dx of [-26, 26]) { ctx.strokeStyle = '#7c5228'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(x + dx, y + 22); ctx.lineTo(x + dx, y - 30); ctx.stroke(); }
      for (let i = 0; i < 6; i++) { ctx.fillStyle = cols[i % 2];   // striped awning
        ctx.beginPath();
        ctx.moveTo(x - 34 + i * 11.4, y - 26); ctx.lineTo(x - 28 + i * 11.4, y - 44);
        ctx.lineTo(x - 16.6 + i * 11.4, y - 44); ctx.lineTo(x - 22.6 + i * 11.4, y - 26);
        ctx.closePath(); ctx.fill(); }
      break;
    }
    case 'pine': {
      const h = 74 * s;
      shadow(ctx, x + 7, y + 6, 26 * s, 8);
      ctx.fillStyle = '#5d4026'; ctx.fillRect(x - 4, y - 14 * s, 8, 16 * s);
      const greens = season === 3 ? ['#4a7a63', '#5d8a72', '#74997f'] : ['#2c6e4a', '#35855a', '#45a06c'];
      for (let i = 0; i < 3; i++) {
        const w = (56 - i * 14) * s, ty = y - 12 * s - i * 24 * s;
        ctx.fillStyle = greens[i];
        ctx.beginPath(); ctx.moveTo(x - w / 2, ty); ctx.lineTo(x, ty - 36 * s); ctx.lineTo(x + w / 2, ty);
        ctx.quadraticCurveTo(x, ty - 10 * s, x - w / 2, ty); ctx.fill();
      }
      if (season === 3) { ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath(); ctx.moveTo(x - 12 * s, y - h + 16 * s); ctx.lineTo(x, y - h); ctx.lineTo(x + 12 * s, y - h + 16 * s); ctx.fill(); }
      break;
    }
    case 'bamboo': {
      shadow(ctx, x + 5, y + 5, 24 * s, 7);
      // at night the grove thins and brightens so it reads as a backdrop
      // with clearings, not a dense dark hatch wall
      const night = st.darkness > 0.4;
      const stalks = night ? [-1, 0, 1] : [-2, -1, 0, 1, 2];
      for (const i of stalks) {
        const bx = x + i * 11 * s, bh = (66 + ((i * 37 + v * 13) % 26)) * s;
        ctx.strokeStyle = night ? (i % 2 ? '#57b877' : '#4aa873')
          : (i % 2 ? '#3e9e6a' : '#35855a');
        ctx.lineWidth = 6.5 * s; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(bx, y);
        ctx.quadraticCurveTo(bx + i * 3, y - bh * 0.6, bx + i * 6, y - bh); ctx.stroke();
        ctx.strokeStyle = 'rgba(20,70,44,0.5)'; ctx.lineWidth = 2;
        for (let j = 1; j < 4; j++) { const sy = y - bh * j / 4;
          ctx.beginPath(); ctx.moveTo(bx - 3.4 * s + i * j, sy); ctx.lineTo(bx + 3.4 * s + i * j, sy); ctx.stroke(); }
        ctx.fillStyle = season === 2 ? '#c9a13c' : night ? '#74c892' : '#57b877';
        for (let j = 0; j < (night ? 3 : 4); j++) {
          const lx = bx + i * 6 + (j % 2 ? 13 : -13) * s, ly = y - bh + j * 9 * s;
          ctx.beginPath(); ctx.ellipse(lx, ly, 13 * s, 4.4 * s, j % 2 ? 0.6 : -0.6, 0, TAU); ctx.fill();
        }
      }
      break;
    }
    case 'blossom': treeCanopy(ctx, x, y - 26 * s, 34 * s, ['#f2a7c3', '#57b877', '#e07840', '#e8eef0'][season], '#2c7a52'); break;
    case 'roundtree': treeCanopy(ctx, x, y - 24 * s, 32 * s, ['#45a06c', '#57b877', '#e07840', '#dfe9ee'][season], '#2c7a52'); break;
    case 'sunflower': {
      const sway = Math.sin(st.t * 1.8 + d.ph) * 2.4;
      const winter = season === 3;      // spent heads: pale, drooping, no gold
      ctx.strokeStyle = winter ? '#7a8a6a' : '#4a8a3c'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + sway, y - 16 * s, x + sway * 1.6, y - 30 * s); ctx.stroke();
      ctx.fillStyle = winter ? '#8a9a7e' : '#57a047';
      ctx.beginPath(); ctx.ellipse(x - 8 * s, y - 13 * s, 9 * s, 4 * s, -0.6, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + 8 * s, y - 19 * s, 9 * s, 4 * s, 0.6, 0, TAU); ctx.fill();
      const hx = x + sway * 1.6, hy = y - (winter ? 30 : 34) * s;
      ctx.fillStyle = winter ? '#d8cfb8' : season === 2 ? '#e8a33c' : '#f2b83c';
      const pr = winter ? 0.72 : 1;
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU;
        ctx.beginPath(); ctx.ellipse(hx + Math.cos(a) * 10 * s * pr, hy + Math.sin(a) * 10 * s * pr, 7.5 * s * pr, 4 * s * pr, a, 0, TAU); ctx.fill(); }
      ctx.fillStyle = winter ? '#6a5a44' : '#7c5228'; ctx.beginPath(); ctx.arc(hx, hy, 8 * s, 0, TAU); ctx.fill();
      ctx.fillStyle = '#96682f'; ctx.beginPath(); ctx.arc(hx - 2 * s, hy - 2 * s, 4.6 * s, 0, TAU); ctx.fill();
      break;
    }
    case 'flowers': {
      const cols = ['#f2a7c3', '#fdf3dd', '#f2c14e', '#b83a5a'];
      for (let i = 0; i < 6; i++) {
        const fx = x + (hash2(i, v, 3) - 0.5) * 44, fy = y + (hash2(i, v, 5) - 0.5) * 22;
        ctx.fillStyle = cols[(i + v) % 4];
        ctx.beginPath(); ctx.arc(fx, fy, 3.6, 0, TAU); ctx.fill();
        ctx.fillStyle = '#f2b83c'; ctx.beginPath(); ctx.arc(fx, fy, 1.5, 0, TAU); ctx.fill();
      }
      break;
    }
    case 'grass': {
      ctx.strokeStyle = 'rgba(46,110,64,0.75)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        const sway = Math.sin(st.t * 2 + d.ph + i) * 2;
        ctx.beginPath(); ctx.moveTo(x + i * 5, y);
        ctx.quadraticCurveTo(x + i * 5 + sway, y - 9 * s, x + i * 7 + sway * 1.6, y - 15 * s); ctx.stroke();
      }
      break;
    }
    case 'rock': {
      shadow(ctx, x + 5, y + 8 * s, 22 * s, 7);
      ctx.fillStyle = '#8d9a9c';
      ctx.beginPath(); ctx.moveTo(x - 22 * s, y + 8 * s); ctx.lineTo(x - 12 * s, y - 16 * s);
      ctx.lineTo(x + 6 * s, y - 24 * s); ctx.lineTo(x + 22 * s, y - 4 * s); ctx.lineTo(x + 18 * s, y + 8 * s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#aebbbc';
      ctx.beginPath(); ctx.moveTo(x - 12 * s, y - 16 * s); ctx.lineTo(x + 6 * s, y - 24 * s);
      ctx.lineTo(x + 10 * s, y - 6 * s); ctx.lineTo(x - 4 * s, y - 2 * s); ctx.closePath(); ctx.fill();
      if (season === 3) { ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath(); ctx.ellipse(x, y - 20 * s, 13 * s, 5 * s, -0.2, 0, TAU); ctx.fill(); }
      break;
    }
    case 'reeds': {
      ctx.strokeStyle = '#4a8a5c'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        const sway = Math.sin(st.t * 1.7 + d.ph + i * 0.7) * 3;
        ctx.beginPath(); ctx.moveTo(x + i * 5, y);
        ctx.quadraticCurveTo(x + i * 5 + sway, y - 16 * s, x + i * 6 + sway * 1.7, y - 30 * s); ctx.stroke();
        if (i % 2 === 0) { ctx.fillStyle = '#8a6a48';
          ctx.beginPath(); ctx.ellipse(x + i * 6 + sway * 1.7, y - 32 * s, 3, 7 * s, 0, 0, TAU); ctx.fill(); }
      }
      break;
    }
    case 'lily': {
      const bob = Math.sin(st.t * 1.4 + d.ph) * 1.6;
      ctx.fillStyle = '#3e9e6a';
      ctx.beginPath(); ctx.ellipse(x, y + bob, 15 * s, 8 * s, 0.3, 0.4, TAU - 0.4); ctx.fill();
      if (v % 3 === 0) { ctx.fillStyle = '#f2a7c3';
        ctx.beginPath(); ctx.arc(x + 4, y - 3 + bob, 4.6, 0, TAU); ctx.fill();
        ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(x + 4, y - 3 + bob, 1.9, 0, TAU); ctx.fill(); }
      break;
    }
    case 'lamp': {
      shadow(ctx, x + 3, y + 3, 10, 4);
      ctx.strokeStyle = '#5d4026'; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 46); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y - 46); ctx.quadraticCurveTo(x + 12, y - 52, x + 16, y - 44); ctx.stroke();
      const sway = Math.sin(st.t * 2 + d.ph) * 2;
      const lx = x + 16 + sway, ly = y - 32;
      const glow = 0.35 + st.darkness * 0.65;
      ctx.fillStyle = ['#e8483f', '#f2a33c', '#f2c14e'][v % 3];
      ctx.beginPath(); ctx.ellipse(lx, ly, 9.5, 12, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = `rgba(255,224,140,${0.55 + glow * 0.45})`;
      ctx.beginPath(); ctx.ellipse(lx, ly, 5.6, 8.6, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(90,40,20,0.5)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(lx, ly, 9.5, 12, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#c94f38'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(lx, ly + 12); ctx.lineTo(lx, ly + 19); ctx.stroke();
      if (st.darkness > 0.12) st._glows.push([lx, ly, 52, 0.20 * glow]);
      break;
    }
    case 'crate': {
      shadow(ctx, x + 4, y + 12 * s, 18 * s, 6);
      ctx.fillStyle = '#b0824e'; rr(ctx, x - 15 * s, y - 14 * s, 30 * s, 27 * s, 3); ctx.fill();
      ctx.strokeStyle = '#7c5228'; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 15 * s, y - 14 * s); ctx.lineTo(x + 15 * s, y + 13 * s);
      ctx.moveTo(x + 15 * s, y - 14 * s); ctx.lineTo(x - 15 * s, y + 13 * s); ctx.stroke();
      break;
    }
    case 'barrel': {
      shadow(ctx, x + 4, y + 13 * s, 15 * s, 5);
      ctx.fillStyle = '#96682f';
      ctx.beginPath(); ctx.ellipse(x, y, 14 * s, 17 * s, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#b0824e';
      ctx.beginPath(); ctx.ellipse(x, y - 15 * s, 12.5 * s, 5 * s, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#5d4026'; ctx.lineWidth = 2.6;
      for (const dy of [-8, 4]) { ctx.beginPath(); ctx.ellipse(x, y + dy * s, 14 * s, 5.4 * s, 0, 0.15, Math.PI - 0.15); ctx.stroke(); }
      break;
    }
    case 'boat': {
      const bob = Math.sin(st.t * 1.3 + d.ph) * 3, tilt = Math.sin(st.t * 1.1 + d.ph) * 0.03;
      ctx.save(); ctx.translate(x, y + bob); ctx.rotate(tilt); ctx.scale(s, s);
      ctx.fillStyle = 'rgba(20,60,80,0.25)';
      ctx.beginPath(); ctx.ellipse(4, 16, 52, 10, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = ['#c94f38', '#3a6ea8', '#3e9e6a', '#e8a33c'][v % 4];
      ctx.beginPath(); ctx.moveTo(-52, -6); ctx.quadraticCurveTo(0, 22, 52, -6);
      ctx.lineTo(40, -16); ctx.lineTo(-40, -16); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fdf3dd'; rr(ctx, -16, -38, 32, 24, 4); ctx.fill();
      ctx.fillStyle = '#7c5228'; ctx.beginPath();
      ctx.moveTo(-20, -38); ctx.lineTo(0, -50); ctx.lineTo(20, -38); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#5d4026'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(26, -14); ctx.lineTo(26, -58); ctx.stroke();
      ctx.fillStyle = 'rgba(253,243,221,0.92)';
      ctx.beginPath(); ctx.moveTo(26, -58); ctx.lineTo(26, -20); ctx.lineTo(48, -20); ctx.closePath(); ctx.fill();
      ctx.restore();
      break;
    }
  }
}

// --- landmark structures ------------------------------------------------------
function landmarkLantern(ctx, st, x, y, lit, big = false) {
  const s = big ? 1.5 : 1;
  ctx.strokeStyle = '#4a3421'; ctx.lineWidth = 5 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 58 * s); ctx.stroke();
  ctx.fillStyle = '#6d4a2c'; rr(ctx, x - 13 * s, y - 4, 26 * s, 7, 3); ctx.fill();
  const ly = y - 72 * s, sway = Math.sin(st.t * 1.8 + x * 0.01) * 2;
  ctx.fillStyle = lit ? '#e8483f' : '#9a8f7d';
  ctx.beginPath(); ctx.ellipse(x + sway, ly, 15 * s, 19 * s, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = lit ? '#ffe08c' : '#c9c0ab';
  ctx.beginPath(); ctx.ellipse(x + sway, ly, 9 * s, 14 * s, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(90,40,20,0.55)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.ellipse(x + sway, ly, 15 * s, 19 * s, 0, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + sway - 15 * s, ly); ctx.lineTo(x + sway + 15 * s, ly); ctx.stroke();
  ctx.fillStyle = '#c94f38'; rr(ctx, x + sway - 3, ly + 19 * s, 6, 12 * s, 3); ctx.fill();
  if (lit) st._glows.push([x + sway, ly, (big ? 112 : 80) * (0.75 + st.darkness * 0.6), 0.24 + st.darkness * 0.22]);
  if (!lit) {  // gentle "light me" sparkle
    const a = pulse(st.t, 2.4, x);
    ctx.fillStyle = `rgba(255,230,150,${0.35 + a * 0.5})`;
    ctx.beginPath(); ctx.arc(x + sway + 20, ly - 16, 3 + a * 2.4, 0, TAU); ctx.fill();
  }
}

function drawLandmark(ctx, st, lm) {
  const { x, y } = lm, lit = st.lit.has(lm.id);
  shadow(ctx, x + 8, y + 16, 52, 15, 0.18);
  ctx.save(); ctx.translate(x, y);
  switch (lm.kind) {
    case 'beacon': case 'lighthouse': {
      const h = lm.kind === 'lighthouse' ? 150 : 118;
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? '#e8483f' : '#fdf3dd';
        const w0 = 30 - i * 3.4, w1 = 30 - (i + 1) * 3.4, y0 = -i * h / 5, y1 = -(i + 1) * h / 5;
        ctx.beginPath(); ctx.moveTo(-w0, y0); ctx.lineTo(w0, y0); ctx.lineTo(w1, y1); ctx.lineTo(-w1, y1);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#3a3a4a'; rr(ctx, -17, -h - 26, 34, 28, 5); ctx.fill();
      ctx.fillStyle = lit ? '#ffe08c' : '#8d9a9c'; rr(ctx, -11, -h - 20, 22, 17, 4); ctx.fill();
      ctx.fillStyle = '#c94f38';
      ctx.beginPath(); ctx.moveTo(-21, -h - 26); ctx.lineTo(0, -h - 46); ctx.lineTo(21, -h - 26); ctx.closePath(); ctx.fill();
      if (lit && st.darkness > 0.15) {               // rotating light beam
        const a = st.t * 0.5 + x;
        const g = ctx.createRadialGradient(0, -h - 12, 4, 0, -h - 12, 260);
        g.addColorStop(0, 'rgba(255,224,140,0.5)'); g.addColorStop(1, 'rgba(255,224,140,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(0, -h - 12);
        ctx.lineTo(Math.cos(a - 0.16) * 260, -h - 12 + Math.sin(a - 0.16) * 90);
        ctx.lineTo(Math.cos(a + 0.16) * 260, -h - 12 + Math.sin(a + 0.16) * 90);
        ctx.closePath(); ctx.fill();
      }
      break;
    }
    case 'gate': case 'arch': case 'shrine': {
      const c = lm.kind === 'shrine' ? '#35855a' : '#c94f38';
      ctx.fillStyle = c;
      for (const dx of [-42, 42]) { rr(ctx, dx - 7, -86, 14, 92, 4); ctx.fill(); }
      ctx.beginPath(); ctx.moveTo(-62, -86); ctx.quadraticCurveTo(0, -112, 62, -86);
      ctx.lineTo(62, -70); ctx.quadraticCurveTo(0, -94, -62, -70); ctx.closePath(); ctx.fill();
      rr(ctx, -50, -58, 100, 11, 4); ctx.fill();
      ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(0, -80, 9, 0, TAU); ctx.fill();
      for (const dx of [-42, 0, 42]) {                // hanging lanterns
        ctx.fillStyle = lit ? '#e8483f' : '#9a8f7d';
        ctx.beginPath(); ctx.ellipse(dx, -38, 10, 13, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = lit ? '#ffe08c' : '#c9c0ab';
        ctx.beginPath(); ctx.ellipse(dx, -38, 5.6, 9, 0, 0, TAU); ctx.fill();
      }
      if (lit) st._glows.push([x, y - 44, 104, 0.24 + st.darkness * 0.22]);
      break;
    }
    case 'windmill': {
      ctx.fillStyle = '#f3dfc0';
      ctx.beginPath(); ctx.moveTo(-30, 6); ctx.lineTo(-17, -104); ctx.lineTo(17, -104); ctx.lineTo(30, 6);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c94f38';
      ctx.beginPath(); ctx.moveTo(-24, -104); ctx.lineTo(0, -132); ctx.lineTo(24, -104); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7c5228'; rr(ctx, -10, -34, 20, 38, 8); ctx.fill();
      ctx.save(); ctx.translate(0, -112); ctx.rotate(st.t * 0.55);
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = 'rgba(253,243,221,0.96)';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(9, -16); ctx.lineTo(13, -72); ctx.lineTo(-3, -72);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#a9743f'; ctx.lineWidth = 2.4; ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = '#7c5228'; ctx.beginPath(); ctx.arc(0, -112, 7, 0, TAU); ctx.fill();
      break;
    }
    case 'bell': {
      ctx.fillStyle = '#8a5a34';
      for (const dx of [-30, 30]) { rr(ctx, dx - 6, -96, 12, 102, 4); ctx.fill(); }
      ctx.fillStyle = '#3a6ea8';
      ctx.beginPath(); ctx.moveTo(-52, -92); ctx.lineTo(0, -128); ctx.lineTo(52, -92);
      ctx.quadraticCurveTo(0, -78, -52, -92); ctx.fill();
      const sway = Math.sin(st.t * 1.1) * 0.05;
      ctx.save(); ctx.translate(0, -88); ctx.rotate(sway);
      ctx.fillStyle = '#d9a83c';
      ctx.beginPath(); ctx.moveTo(-19, 34); ctx.quadraticCurveTo(-17, -2, -8, -14);
      ctx.lineTo(8, -14); ctx.quadraticCurveTo(17, -2, 19, 34);
      ctx.quadraticCurveTo(0, 42, -19, 34); ctx.fill();
      ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.ellipse(-6, 6, 5, 13, 0.2, 0, TAU); ctx.fill();
      ctx.restore();
      break;
    }
    case 'wheel': {
      ctx.strokeStyle = '#7c5228'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(-34, 12); ctx.lineTo(0, -38); ctx.lineTo(34, 12); ctx.stroke();
      ctx.save(); ctx.translate(0, -38); ctx.rotate(st.t * 0.4);
      ctx.strokeStyle = '#a9743f'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(0, 0, 44, 0, TAU); ctx.stroke();
      ctx.lineWidth = 4.4;
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * TAU;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 44, Math.sin(a) * 44); ctx.stroke();
        ctx.fillStyle = '#c08a4e';
        rr(ctx, Math.cos(a) * 44 - 8, Math.sin(a) * 44 - 6, 16, 12, 3); ctx.fill();
      }
      ctx.restore();
      ctx.fillStyle = 'rgba(99,184,212,0.75)';
      ctx.beginPath(); ctx.ellipse(0, 16, 56, 13, 0, 0, TAU); ctx.fill();
      break;
    }
    case 'falls': {
      ctx.fillStyle = '#8d9a9c';
      ctx.beginPath(); ctx.moveTo(-58, 10); ctx.lineTo(-44, -96); ctx.lineTo(-8, -122);
      ctx.lineTo(34, -104); ctx.lineTo(56, 10); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#aebbbc';
      ctx.beginPath(); ctx.moveTo(-44, -96); ctx.lineTo(-8, -122); ctx.lineTo(10, -60); ctx.lineTo(-26, -34);
      ctx.closePath(); ctx.fill();
      const fg = ctx.createLinearGradient(0, -104, 0, 14);
      fg.addColorStop(0, 'rgba(190,230,245,0.95)'); fg.addColorStop(1, 'rgba(99,184,212,0.9)');
      ctx.fillStyle = fg; rr(ctx, -13, -104, 27, 116, 9); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const yy = -96 + ((st.t * 90 + i * 31) % 104);
        ctx.beginPath(); ctx.moveTo(-7 + i * 6, yy); ctx.lineTo(-7 + i * 6, yy + 15); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 6; i++) {
        const mx = Math.sin(st.t * 2 + i * 2.1) * 22, my = 8 - Math.abs(Math.sin(st.t * 1.6 + i)) * 10;
        ctx.beginPath(); ctx.arc(mx, my, 7 + (i % 3) * 3, 0, TAU); ctx.fill();
      }
      break;
    }
    case 'pond': case 'spring': {
      ctx.fillStyle = lm.kind === 'spring' ? '#7fd4c9' : '#63b8d4';
      ctx.beginPath(); ctx.ellipse(0, 0, 74, 34, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, 0, 56, 24, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(140,110,70,0.8)'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.ellipse(0, 0, 78, 37, 0, 0, TAU); ctx.stroke();
      if (lm.kind === 'spring') {
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        for (let i = 0; i < 7; i++) {
          const sx = Math.sin(i * 2.4 + st.t * 0.7) * 42;
          const sy = -14 - ((st.t * 22 + i * 17) % 52);
          ctx.beginPath(); ctx.arc(sx, sy, 8 + (i % 3) * 4, 0, TAU); ctx.fill();
        }
      } else {
        ctx.fillStyle = '#3e9e6a';
        for (const [lx, ly] of [[-34, -6], [22, 8], [40, -12]]) {
          ctx.beginPath(); ctx.ellipse(lx, ly, 15, 8, 0.3, 0.5, TAU - 0.5); ctx.fill();
        }
        ctx.fillStyle = '#f2a7c3'; ctx.beginPath(); ctx.arc(24, 2, 6, 0, TAU); ctx.fill();
      }
      break;
    }
    case 'hives': {
      for (let i = 0; i < 4; i++) {
        const hx = -46 + i * 31, hy = (i % 2) * 16 - 8;
        for (let j = 0; j < 3; j++) {
          ctx.fillStyle = ['#f2c14e', '#e8a33c', '#f2b83c'][j];
          rr(ctx, hx - 13 + j * 2, hy - j * 15, 26 - j * 4, 16, 6); ctx.fill();
        }
        ctx.fillStyle = '#7c5228'; ctx.beginPath(); ctx.arc(hx, hy + 6, 3.6, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = '#3a3a4a';
      for (let i = 0; i < 8; i++) {
        const a = st.t * 2.2 + i * 0.9;
        ctx.beginPath(); ctx.arc(Math.cos(a) * (34 + (i % 3) * 12), -34 + Math.sin(a * 1.7) * 13, 2.6, 0, TAU); ctx.fill();
      }
      break;
    }
    case 'scarecrow': {
      ctx.strokeStyle = '#7c5228'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(0, -74); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-40, -56); ctx.lineTo(40, -62); ctx.stroke();
      ctx.fillStyle = '#3a6ea8'; rr(ctx, -17, -72, 34, 44, 8); ctx.fill();
      ctx.fillStyle = '#e8dcc0'; ctx.beginPath(); ctx.arc(0, -86, 14, 0, TAU); ctx.fill();
      ctx.fillStyle = '#f2c14e';
      ctx.beginPath(); ctx.ellipse(0, -97, 26, 7, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-13, -97); ctx.lineTo(0, -116); ctx.lineTo(13, -97); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3a3a4a';
      ctx.beginPath(); ctx.arc(-5, -88, 2.2, 0, TAU); ctx.arc(5, -88, 2.2, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#3a3a4a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, -82, 6, 0.25, Math.PI - 0.25); ctx.stroke();
      ctx.strokeStyle = '#e8c85a'; ctx.lineWidth = 3;
      for (const dx of [-40, 40]) for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo(dx, -58); ctx.lineTo(dx + (i - 1.5) * 5, -40); ctx.stroke();
      }
      break;
    }
    case 'roost': {
      ctx.strokeStyle = '#6d4a2c'; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 10); ctx.quadraticCurveTo(-8, -52, 4, -92); ctx.stroke();
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(2, -66); ctx.quadraticCurveTo(34, -82, 56, -74); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-2, -84); ctx.quadraticCurveTo(-34, -98, -52, -88); ctx.stroke();
      treeCanopy(ctx, -38, -104, 30, '#57b877', '#2c7a52');
      treeCanopy(ctx, 42, -96, 26, '#57b877', '#2c7a52');
      // two herons
      for (const [hx, hy, flip] of [[40, -86, 1], [-34, -100, -1]]) {
        ctx.fillStyle = '#eef2f4';
        ctx.beginPath(); ctx.ellipse(hx, hy, 15, 9, flip * -0.25, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#eef2f4'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(hx + flip * 11, hy - 4);
        ctx.quadraticCurveTo(hx + flip * 20, hy - 16, hx + flip * 17, hy - 24); ctx.stroke();
        ctx.fillStyle = '#f2a33c';
        ctx.beginPath(); ctx.moveTo(hx + flip * 17, hy - 26); ctx.lineTo(hx + flip * 31, hy - 22);
        ctx.lineTo(hx + flip * 17, hy - 19); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#3a3a4a'; ctx.beginPath(); ctx.arc(hx + flip * 16, hy - 24, 2, 0, TAU); ctx.fill();
      }
      break;
    }
    case 'hollow': {
      treeCanopy(ctx, 0, -78, 52, '#45a06c', '#2c7a52');
      ctx.fillStyle = '#6d4a2c'; rr(ctx, -13, -52, 26, 62, 9); ctx.fill();
      ctx.fillStyle = '#3d2817';
      ctx.beginPath(); ctx.ellipse(0, -22, 15, 20, 0, 0, TAU); ctx.fill();
      // a panda having a nap by the hollow
      ctx.fillStyle = '#fdfdf8';
      ctx.beginPath(); ctx.ellipse(44, -8, 24, 17, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(62, -22, 14, 0, TAU); ctx.fill();
      ctx.fillStyle = '#2c2c34';
      for (const [ex, ey] of [[52, -33], [72, -33]]) { ctx.beginPath(); ctx.arc(ex, ey, 6, 0, TAU); ctx.fill(); }
      for (const [ex, ey] of [[57, -23], [68, -23]]) {
        ctx.beginPath(); ctx.ellipse(ex, ey, 3.6, 5, 0.4, 0, TAU); ctx.fill();
      }
      ctx.beginPath(); ctx.ellipse(30, -2, 9, 6, 0.5, 0, TAU); ctx.fill();
      break;
    }
    case 'teahouse': case 'hut': {
      const w = 104, h = 62;
      ctx.fillStyle = '#fdf3dd'; rr(ctx, -w / 2, -h, w, h + 8, 6); ctx.fill();
      ctx.strokeStyle = 'rgba(120,84,44,0.4)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = lm.kind === 'teahouse' ? '#35855a' : '#7c5228';
      ctx.beginPath(); ctx.moveTo(-w / 2 - 14, -h + 6); ctx.quadraticCurveTo(0, -h - 52, w / 2 + 14, -h + 6);
      ctx.quadraticCurveTo(0, -h + 22, -w / 2 - 14, -h + 6); ctx.fill();
      ctx.fillStyle = '#7c5228'; rr(ctx, -13, -40, 26, 46, 9); ctx.fill();
      ctx.fillStyle = st.darkness > 0.2 ? '#ffd76a' : '#9fd0dc';
      for (const dx of [-34, 34]) { rr(ctx, dx - 11, -46, 22, 20, 4); ctx.fill();
        ctx.strokeStyle = '#7c5228'; ctx.lineWidth = 2; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(dx, -46); ctx.lineTo(dx, -26); ctx.stroke(); }
      // hanging sign lanterns
      for (const dx of [-44, 44]) {
        ctx.fillStyle = lit ? '#e8483f' : '#9a8f7d';
        ctx.beginPath(); ctx.ellipse(dx, -52, 10, 13, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = lit ? '#ffe08c' : '#c9c0ab';
        ctx.beginPath(); ctx.ellipse(dx, -52, 5.6, 9, 0, 0, TAU); ctx.fill();
      }
      if (lit) st._glows.push([x, y - 52, 96, 0.23 + st.darkness * 0.22]);
      break;
    }
    case 'cranes': {
      for (const flip of [-1, 1]) {
        ctx.save(); ctx.scale(flip, 1); ctx.translate(52, 0);
        ctx.strokeStyle = '#8a5a34'; ctx.lineWidth = 9; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-24, 10); ctx.lineTo(0, -104); ctx.lineTo(24, 10); ctx.stroke();
        ctx.lineWidth = 7;
        ctx.beginPath(); ctx.moveTo(0, -104); ctx.lineTo(64, -76); ctx.stroke();
        const sway = Math.sin(st.t * 0.9 + flip) * 7;
        ctx.strokeStyle = '#5d4026'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(58, -78); ctx.lineTo(58 + sway, -34); ctx.stroke();
        ctx.fillStyle = '#b0824e'; rr(ctx, 42 + sway, -34, 32, 28, 3); ctx.fill();
        ctx.strokeStyle = '#7c5228'; ctx.lineWidth = 2.2; ctx.stroke();
        ctx.restore();
      }
      break;
    }
    default: break;
  }
  ctx.restore();
  landmarkLantern(ctx, st, x + 56, y + 22, lit, lm.kind === 'lighthouse' || lm.kind === 'beacon');
}

// --- people -------------------------------------------------------------------
export function drawPerson(ctx, st, x, y, o) {
  const s = o.scale || 1;
  const walk = o.moving ? Math.sin(o.phase) : 0;
  const bob = o.moving ? Math.abs(Math.cos(o.phase)) * 3 : Math.sin(st.t * 2 + (o.seed || 0)) * 1.1;
  shadow(ctx, x, y + 3, 17 * s, 6 * s, 0.26);
  ctx.save(); ctx.translate(x, y - bob); ctx.scale(s * (o.dir < 0 ? -1 : 1), s);
  // legs / shoes
  ctx.fillStyle = '#4a3a5a';
  rr(ctx, -9 + walk * 6, -14, 7.5, 14, 3); ctx.fill();
  rr(ctx, 2 - walk * 6, -14, 7.5, 14, 3); ctx.fill();
  ctx.fillStyle = '#3a2c22';
  rr(ctx, -11 + walk * 6, -3.4, 10, 4.6, 2); ctx.fill();
  rr(ctx, 1 - walk * 6, -3.4, 10, 4.6, 2); ctx.fill();
  // robe body with sash
  ctx.fillStyle = o.colour;
  ctx.beginPath(); ctx.moveTo(-13, -12); ctx.quadraticCurveTo(-15, -38, -9, -46);
  ctx.lineTo(9, -46); ctx.quadraticCurveTo(15, -38, 13, -12);
  ctx.quadraticCurveTo(0, -6, -13, -12); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  ctx.beginPath(); ctx.moveTo(-13, -12); ctx.quadraticCurveTo(-15, -38, -9, -46);
  ctx.lineTo(-2, -46); ctx.quadraticCurveTo(-6, -26, -5, -10); ctx.closePath(); ctx.fill();
  ctx.fillStyle = o.sash || '#f2c14e'; rr(ctx, -12.4, -27, 24.8, 6.4, 3); ctx.fill();
  // arms
  ctx.strokeStyle = o.colour; ctx.lineWidth = 7.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-10, -42); ctx.quadraticCurveTo(-18, -32, -16 + walk * 4, -21); ctx.stroke();
  if (o.lantern) {
    ctx.beginPath(); ctx.moveTo(10, -42); ctx.quadraticCurveTo(20, -36, 24, -27); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(10, -42); ctx.quadraticCurveTo(18, -32, 16 - walk * 4, -21); ctx.stroke();
  }
  ctx.fillStyle = '#f6c99b';
  ctx.beginPath(); ctx.arc(-16 + walk * 4, -20, 4, 0, TAU); ctx.fill();
  if (!o.lantern) { ctx.beginPath(); ctx.arc(16 - walk * 4, -20, 4, 0, TAU); ctx.fill(); }
  // head
  ctx.fillStyle = '#f6c99b'; ctx.beginPath(); ctx.arc(0, -57, 12.6, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(232,120,110,0.55)';
  ctx.beginPath(); ctx.arc(-7.4, -52.4, 3.2, 0, TAU); ctx.arc(7.4, -52.4, 3.2, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2c2c34';
  ctx.beginPath(); ctx.arc(-4.4, -57.6, 1.9, 0, TAU); ctx.arc(4.4, -57.6, 1.9, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#8a5a44'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(0, -52.8, 4.4, 0.3, Math.PI - 0.3); ctx.stroke();
  // hat: keeper's wide straw hat or neighbour caps
  if (o.hatStyle === 'straw') {
    ctx.fillStyle = '#e8c85a';
    ctx.beginPath(); ctx.ellipse(0, -66, 21, 6.4, -0.06, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-11, -66); ctx.quadraticCurveTo(0, -84, 11, -66); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c94f38'; rr(ctx, -11.4, -69.4, 22.8, 5, 2.4); ctx.fill();
  } else {
    ctx.fillStyle = o.hat || '#e8dcc0';
    ctx.beginPath(); ctx.arc(0, -62, 13, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -62, 16.4, 4.6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = o.colour; rr(ctx, -13, -66.4, 26, 4.6, 2); ctx.fill();
  }
  ctx.restore();
  if (o.lantern) {
    // lantern on a short pole, held out to the side (screen-space so the
    // glow can be registered for the lighting pass)
    const lx = x + 30 * s * (o.dir < 0 ? -1 : 1), ly = y - 34 * s - bob + Math.sin(st.t * 2.6) * 2.2;
    ctx.strokeStyle = '#5d4026'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + 22 * s * (o.dir < 0 ? -1 : 1), y - 28 * s - bob);
    ctx.lineTo(lx, ly - 15 * s); ctx.stroke();
    ctx.fillStyle = '#e8483f';
    ctx.beginPath(); ctx.ellipse(lx, ly, 11.5 * s, 14.5 * s, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.ellipse(lx, ly, 6.6 * s, 10.6 * s, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(90,40,20,0.55)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(lx, ly, 11.5 * s, 14.5 * s, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#c94f38'; rr(ctx, lx - 2.6, ly + 14.5 * s, 5.2, 10 * s, 2.4); ctx.fill();
    st._glows.push([lx, ly, 82 * s * (0.55 + st.darkness * 0.8), 0.15 + st.darkness * 0.26]);
  }
  if (o.name) {
    ctx.font = '700 14.5px system-ui, sans-serif';
    const w = ctx.measureText(o.name).width + 18;
    ctx.fillStyle = 'rgba(24,38,32,0.72)';
    rr(ctx, x - w / 2, y - 104 * s, w, 22, 11); ctx.fill();
    ctx.fillStyle = '#fdf6e3'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(o.name, x, y - 104 * s + 11.5);
  }
  if (o.marker) {
    const bobY = Math.sin(st.t * 3.4 + (o.seed || 0)) * 4;
    const my = y - (o.name ? 128 : 104) * s + bobY;
    ctx.fillStyle = o.marker === '?' ? '#57b877' : '#f2b83c';
    ctx.beginPath(); ctx.arc(x, my, 13, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#fdf6e3'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.fillStyle = '#3a2c14'; ctx.font = '900 17px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(o.marker, x, my + 1);
  }
}

// --- ferry & tram ---------------------------------------------------------------
function drawFerry(ctx, st) {
  const f = st.ferryPos;
  const bob = Math.sin(st.t * 1.8) * 2.4;
  ctx.save(); ctx.translate(f.x, f.y + bob); ctx.rotate(f.angle || 0);
  ctx.fillStyle = 'rgba(20,60,80,0.28)';
  ctx.beginPath(); ctx.ellipse(0, 20, 66, 13, 0, 0, TAU); ctx.fill();
  if (st.ride && st.ride.kind === 'ferry') {          // wake
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath(); ctx.moveTo(-58 - i * 16, -8 + i * 3);
      ctx.quadraticCurveTo(-72 - i * 18, 4, -58 - i * 16, 16 - i * 2); ctx.stroke();
    }
  }
  ctx.fillStyle = '#8a5a34';
  ctx.beginPath(); ctx.moveTo(-64, -8); ctx.quadraticCurveTo(0, 30, 64, -8);
  ctx.lineTo(50, -22); ctx.lineTo(-50, -22); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c08a4e'; rr(ctx, -52, -26, 104, 9, 4); ctx.fill();
  ctx.strokeStyle = 'rgba(90,58,28,0.5)'; ctx.lineWidth = 2;
  for (let x = -44; x <= 44; x += 14) { ctx.beginPath(); ctx.moveTo(x, -17); ctx.lineTo(x - 4, 8); ctx.stroke(); }
  // canopy with lantern string
  ctx.strokeStyle = '#5d4026'; ctx.lineWidth = 4.4;
  for (const dx of [-34, 34]) { ctx.beginPath(); ctx.moveTo(dx, -20); ctx.lineTo(dx, -58); ctx.stroke(); }
  ctx.fillStyle = '#35855a';
  ctx.beginPath(); ctx.moveTo(-48, -54); ctx.quadraticCurveTo(0, -90, 48, -54);
  ctx.quadraticCurveTo(0, -38, -48, -54); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.moveTo(-48, -54); ctx.quadraticCurveTo(0, -90, 48, -54);
  ctx.quadraticCurveTo(0, -66, -48, -54); ctx.fill();
  for (let i = 0; i < 5; i++) {
    const lx = -36 + i * 18, ly = -50 + Math.sin(i / 4 * Math.PI) * 5;
    ctx.fillStyle = ['#e8483f', '#f2c14e', '#f2a7c3', '#f2c14e', '#e8483f'][i];
    ctx.beginPath(); ctx.ellipse(lx, ly, 6.4, 8.2, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.ellipse(lx, ly, 3.6, 5.6, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
  if (st.darkness > 0.1) st._glows.push([f.x, f.y - 48, 88, 0.19 + st.darkness * 0.20]);
}

function drawTram(ctx, st) {
  const p = st.tramPos;
  // station huts
  for (const s of [TRAM.a, TRAM.b]) {
    shadow(ctx, s.x + 6, s.y + 12, 42, 11);
    ctx.fillStyle = '#fdf3dd'; rr(ctx, s.x - 34, s.y - 46, 68, 54, 6); ctx.fill();
    ctx.fillStyle = '#c94f38';
    ctx.beginPath(); ctx.moveTo(s.x - 44, s.y - 42); ctx.lineTo(s.x, s.y - 74); ctx.lineTo(s.x + 44, s.y - 42);
    ctx.quadraticCurveTo(s.x, s.y - 30, s.x - 44, s.y - 42); ctx.fill();
    ctx.fillStyle = '#7c5228'; rr(ctx, s.x - 10, s.y - 26, 20, 34, 8); ctx.fill();
    ctx.strokeStyle = '#3a3a4a'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(s.x, s.y - 70); ctx.lineTo(s.x, s.y - 66); ctx.stroke();
  }
  const sway = Math.sin(st.t * 1.4) * 0.02;
  ctx.save(); ctx.translate(p.x, p.y - 66); ctx.rotate(sway);
  ctx.strokeStyle = '#3a3a4a'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 16); ctx.stroke();
  ctx.fillStyle = '#e8483f'; rr(ctx, -27, 16, 54, 44, 9); ctx.fill();
  ctx.fillStyle = '#fdf3dd'; rr(ctx, -27, 16, 54, 13, 6); ctx.fill();
  ctx.fillStyle = st.darkness > 0.2 ? '#ffd76a' : '#bfe3ee';
  for (const dx of [-16, 0, 16]) { rr(ctx, dx - 6.4, 33, 12.8, 15, 3); ctx.fill(); }
  ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(0, 22.4, 4.6, 0, TAU); ctx.fill();
  ctx.restore();
  if (st.darkness > 0.12) st._glows.push([p.x, p.y - 26, 72, 0.34 + st.darkness * 0.3]);
}

function drawDock(ctx, st, d, showSign = true) {
  const dir = -d.side;                       // planks reach into the river
  shadow(ctx, d.x + dir * 22, d.y + 14, 46, 10, 0.16);
  ctx.fillStyle = '#a9743f';
  rr(ctx, Math.min(d.x, d.x + dir * 62), d.y - 17, 62, 34, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(90,58,28,0.55)'; ctx.lineWidth = 2.2;
  for (let i = 1; i < 6; i++) {
    const x = d.x + dir * i * 10.4;
    ctx.beginPath(); ctx.moveTo(x, d.y - 16); ctx.lineTo(x, d.y + 16); ctx.stroke();
  }
  for (const dy of [-15, 15]) {
    ctx.fillStyle = '#6d4a2c';
    ctx.beginPath(); ctx.arc(d.x + dir * 56, d.y + dy, 5.4, 0, TAU); ctx.fill();
  }
  // signpost + lantern (the FERRY board only shows on the two docks
  // nearest the keeper, so a wide view is not wallpapered with signs)
  ctx.strokeStyle = '#5d4026'; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(d.x - dir * 8, d.y + 8); ctx.lineTo(d.x - dir * 8, d.y - 44); ctx.stroke();
  if (showSign) {
    ctx.fillStyle = '#fdf3dd'; rr(ctx, d.x - dir * 8 - 30, d.y - 62, 60, 21, 5); ctx.fill();
    ctx.strokeStyle = '#a9743f'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#5d4026'; ctx.font = '700 11.5px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('FERRY', d.x - dir * 8, d.y - 51);
  }
  const lx = d.x - dir * 8 + 24, ly = d.y - 30;
  ctx.fillStyle = '#e8483f';
  ctx.beginPath(); ctx.ellipse(lx, ly, 8.4, 11, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.ellipse(lx, ly, 4.8, 7.6, 0, 0, TAU); ctx.fill();
  if (st.darkness > 0.1) st._glows.push([lx, ly, 62, 0.36 + st.darkness * 0.32]);
}

// --- main world pass -------------------------------------------------------------
export function drawWorld(ctx, st) {
  const cam = st.cam;
  const view = {
    x: cam.x - VIEW.w / 2 / cam.zoom, y: cam.y - VIEW.h / 2 / cam.zoom,
    w: VIEW.w / cam.zoom, h: VIEW.h / cam.zoom,
  };
  st._glows = [];
  ctx.save();
  ctx.translate(VIEW.w / 2, VIEW.h / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  // out-of-world backdrop
  ctx.fillStyle = '#4a7a58';
  ctx.fillRect(view.x - 80, view.y - 80, view.w + 160, view.h + 160);
  drawGround(ctx, st, view);
  drawRoadsAndRiver(ctx, st, view);
  const signedDocks = new Set([...DOCKS]
    .sort((a, b) => dist(st.player.x, st.player.y, a.x, a.y) - dist(st.player.x, st.player.y, b.x, b.y))
    .slice(0, 2)
    .filter((d) => dist(st.player.x, st.player.y, d.x, d.y) < 520)
    .map((d) => d.id));
  for (const d of DOCKS) if (d.x > view.x - 140 && d.x < view.x + view.w + 140 &&
    d.y > view.y - 140 && d.y < view.y + view.h + 140) drawDock(ctx, st, d, signedDocks.has(d.id));

  // gather spots sparkle so players can spot them
  for (const g of st.world.gathers) {
    if (g.taken || g.x < view.x - 60 || g.x > view.x + view.w + 60 ||
        g.y < view.y - 60 || g.y > view.y + view.h + 60) continue;
    const a = pulse(st.t, 3, g.x * 0.05);
    ctx.fillStyle = 'rgba(255,236,160,0.9)';
    ctx.beginPath(); ctx.arc(g.x, g.y - 12 - a * 5, 3.4 + a * 2, 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgba(255,214,90,${0.35 + a * 0.4})`; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(g.x, g.y + 3, 17, 6, 0, 0, TAU); ctx.stroke();
    if (g.item === 'Sunflower') drawDecor(ctx, st, { kind: 'sunflower', x: g.x, y: g.y + 8, s: 1.15, v: 0, ph: g.x });
    else if (g.item === 'Bamboo Shoot') {
      ctx.fillStyle = '#a8d88a';
      ctx.beginPath(); ctx.moveTo(g.x - 8, g.y + 6); ctx.quadraticCurveTo(g.x, g.y - 26, g.x + 8, g.y + 6);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#57a047'; ctx.lineWidth = 2.4;
      for (const dy of [-6, -14]) { ctx.beginPath(); ctx.moveTo(g.x - 6, g.y + dy); ctx.lineTo(g.x + 6, g.y + dy); ctx.stroke(); }
    } else {
      ctx.fillStyle = '#57b877';
      for (let i = 0; i < 5; i++) {
        const a2 = i / 5 * TAU;
        ctx.beginPath(); ctx.ellipse(g.x + Math.cos(a2) * 8, g.y - 4 + Math.sin(a2) * 4, 8, 4, a2, 0, TAU); ctx.fill();
      }
    }
  }
  // firefly motes
  for (const m of st.world.motes) {
    if (m.taken || m.x < view.x - 40 || m.x > view.x + view.w + 40 ||
        m.y < view.y - 40 || m.y > view.y + view.h + 40) continue;
    const mx = m.x + Math.sin(st.t * 1.3 + m.phase) * 14;
    const my = m.y - 22 + Math.cos(st.t * 1.7 + m.phase) * 9;
    const a = 0.45 + pulse(st.t, 4, m.phase) * 0.55;
    ctx.fillStyle = `rgba(255,240,150,${a})`;
    ctx.beginPath(); ctx.arc(mx, my, 3.6, 0, TAU); ctx.fill();
    if (st.darkness > 0.25) st._glows.push([mx, my, 30, 0.30 * a]);
  }

  // depth-sorted entities
  const items = [];
  for (const d of st.world.decor) {
    if (d.x > view.x - 130 && d.x < view.x + view.w + 130 &&
        d.y > view.y - 170 && d.y < view.y + view.h + 90) items.push({ y: d.y, d });
  }
  for (const lm of LANDMARKS) {
    if (lm.x > view.x - 220 && lm.x < view.x + view.w + 220 &&
        lm.y > view.y - 280 && lm.y < view.y + view.h + 120) items.push({ y: lm.y + 18, lm });
  }
  for (const n of st.npcs) items.push({ y: n.y, npc: n });
  items.push({ y: st.ferryPos.y + 10, ferry: true });
  items.push({ y: TRAM.a.y + 30, tram: true });
  if (!st.ride) items.push({ y: st.player.y, player: true });
  items.sort((a, b) => a.y - b.y);
  for (const it of items) {
    if (it.d) drawDecor(ctx, st, it.d);
    else if (it.lm) {
      drawLandmark(ctx, st, it.lm);
      const near = st.mode === 'play' && (dist(st.player.x, st.player.y, it.lm.x, it.lm.y) < 330 || st.showLabels);
      if (near) {
        ctx.font = '700 15px system-ui, sans-serif';
        const label = `${st.lit.has(it.lm.id) ? '🏮 ' : ''}${it.lm.name}`;
        const w = ctx.measureText(label).width + 20;
        ctx.fillStyle = 'rgba(24,38,32,0.66)';
        rr(ctx, it.lm.x - w / 2, it.lm.y + 34, w, 24, 12); ctx.fill();
        ctx.fillStyle = '#fdf6e3'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(label, it.lm.x, it.lm.y + 46.5);
      }
    } else if (it.npc) {
      const n = it.npc;
      drawPerson(ctx, st, n.x, n.y, {
        colour: n.colour, hat: n.hat, dir: n.dir, moving: n.moving, phase: n.phase,
        name: st.mode === 'play' && (dist(st.player.x, st.player.y, n.x, n.y) < 270 || st.showLabels) ? n.name : null,
        marker: st.mode === 'play' ? st.npcMarker(n) : null, seed: n.x * 0.01,
      });
    } else if (it.ferry) {
      drawFerry(ctx, st);
      if (st.ride && st.ride.kind === 'ferry')
        drawPerson(ctx, st, st.ferryPos.x - 6, st.ferryPos.y - 16, {
          colour: '#1f7a6d', sash: '#f2c14e', hatStyle: 'straw', dir: 1, lantern: true, scale: 1.02,
        });
    } else if (it.tram) {
      drawTram(ctx, st);
      if (st.ride && st.ride.kind === 'tram')
        drawPerson(ctx, st, st.tramPos.x, st.tramPos.y - 8, {
          colour: '#1f7a6d', sash: '#f2c14e', hatStyle: 'straw', dir: 1, lantern: false, scale: 0.92,
        });
    } else if (it.player) {
      const p = st.player;
      if (st.mode === 'title') {           // hero ring on the title screen
        ctx.strokeStyle = `rgba(255,214,90,${0.65 + pulse(st.t, 3) * 0.35})`;
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(p.x, p.y + 6, 34, 12, 0, 0, TAU); ctx.stroke();
      }
      drawPerson(ctx, st, p.x, p.y, {
        colour: '#1f7a6d', sash: '#f2c14e', hatStyle: 'straw', dir: p.dir,
        moving: p.moving, phase: p.phase, lantern: true,
        scale: st.mode === 'title' ? 1.5 : 1.12,
        name: st.showLabels ? 'You · Lantern Keeper' : null,
      });
    }
  }

  drawRoute(ctx, st);
  // sky lanterns drifting up (festival / released by the player)
  for (const L of st.skyLanterns) {
    const lx = L.x + Math.sin(st.t * 0.8 + L.phase) * 16, ly = L.y;
    ctx.fillStyle = '#f2a33c';
    ctx.beginPath(); ctx.ellipse(lx, ly, 13, 16, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.ellipse(lx, ly, 7.6, 11.6, 0, 0, TAU); ctx.fill();
    st._glows.push([lx, ly, 62, 0.30]);
  }
  ctx.restore();

  // --- screen-space lighting --------------------------------------------------
  const toScreen = ([x, y, r, a]) => [
    (x - cam.x) * cam.zoom + VIEW.w / 2,
    (y - cam.y) * cam.zoom + VIEW.h / 2,
    r * cam.zoom, a,
  ];
  if (st.darkness > 0.02) {
    ctx.fillStyle = `rgba(18,26,66,${st.darkness * 0.46})`;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }
  // golden-hour warmth
  if (st.golden > 0.02) {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
    g.addColorStop(0, `rgba(255,166,88,${st.golden * 0.30})`);
    g.addColorStop(0.55, `rgba(255,120,80,${st.golden * 0.13})`);
    g.addColorStop(1, 'rgba(120,60,90,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    const sun = ctx.createRadialGradient(VIEW.w * 0.78, VIEW.h * 0.16, 10, VIEW.w * 0.78, VIEW.h * 0.16, 420);
    sun.addColorStop(0, `rgba(255,214,140,${st.golden * 0.55})`);
    sun.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = sun; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }
  if (st._glows.length) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const glow of st._glows) {
      const [sx, sy, r, a] = toScreen(glow);
      if (sx < -r || sx > VIEW.w + r || sy < -r || sy > VIEW.h + r) continue;
      const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, r);
      g.addColorStop(0, `rgba(255,206,110,${a})`);
      g.addColorStop(0.45, `rgba(255,170,80,${a * 0.38})`);
      g.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  drawWeather(ctx, st);
  // vignette
  const vg = ctx.createRadialGradient(VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.42, VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.95);
  vg.addColorStop(0, 'rgba(10,20,16,0)'); vg.addColorStop(1, 'rgba(10,20,16,0.30)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
}

function drawWeather(ctx, st) {
  const kind = st.weather === 2 ? 'rain'
    : st.weather === 3 && st.season === 0 ? 'petal'   // petal drift is spring-only
    : SEASONS[st.season].particle;
  const n = kind === 'rain' ? 130 : kind === 'firefly' ? (st.darkness > 0.3 ? 42 : 0) : 64;
  if (!n) return;
  for (let i = 0; i < n; i++) {
    const h1 = hash2(i, 31), h2 = hash2(i, 47);
    if (kind === 'rain') {
      const x = ((h1 * 1500 + st.t * 190) % 1420) - 70;
      const y = ((h2 * 860 + st.t * 640) % 860) - 70;
      ctx.strokeStyle = 'rgba(190,220,240,0.55)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 7, y + 21); ctx.stroke();
    } else if (kind === 'firefly') {
      const x = h1 * VIEW.w + Math.sin(st.t * 0.9 + i * 2.3) * 34;
      const y = h2 * VIEW.h + Math.cos(st.t * 1.2 + i * 1.7) * 24;
      const a = pulse(st.t, 3, i * 1.3);
      ctx.fillStyle = `rgba(255,240,150,${0.25 + a * 0.7})`;
      ctx.beginPath(); ctx.arc(x, y, 2.4 + a * 1.6, 0, TAU); ctx.fill();
    } else {
      const fall = kind === 'snow' ? 42 : 30;
      const x = ((h1 * 1400 + st.t * (kind === 'petal' ? 46 : 22) + Math.sin(st.t + i) * 26) % 1400) - 60;
      const y = ((h2 * 820 + st.t * fall) % 820) - 50;
      ctx.save(); ctx.translate(x, y); ctx.rotate(st.t * (0.7 + h1) + i);
      ctx.fillStyle = kind === 'snow' ? 'rgba(255,255,255,0.92)'
        : kind === 'leaf' ? 'rgba(224,120,64,0.9)' : 'rgba(248,183,205,0.92)';
      ctx.beginPath(); ctx.ellipse(0, 0, kind === 'snow' ? 3.2 : 6.4, kind === 'snow' ? 3.2 : 3.4, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }
  if (kind === 'rain') { ctx.fillStyle = 'rgba(70,90,120,0.14)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h); }
}
