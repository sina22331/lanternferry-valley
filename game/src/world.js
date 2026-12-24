// World generation: terrain classification, roads, and every piece of
// scenery in the valley, all from one seed. Rendering and collision both
// read this module, so what you see is exactly what blocks your path.

import { mulberry32, hash2, clamp, dist } from './rng.js';
import { WORLD, riverX, RIVER_HALF, BRIDGES, BAY_Y, LANDMARKS, NPCS, DOCKS } from './data.js';

// --- geography -------------------------------------------------------------
// Soft district borders: a wobble term keeps the six biomes from looking
// like a chequerboard when seen on the full map.
export function districtAt(x, y) {
  const wob = 55 * Math.sin(x / 310 + y / 470) + 35 * Math.sin(y / 190);
  if (y > 1175 + wob * 0.4) return 'harbour';
  if (y < 525 + wob) return x < riverX(y) - 60 ? 'highlands' : 'sunflower';
  if (x < 655 + wob) return 'terraces';
  if (x < riverX(y) - 40) return 'village';
  return 'bamboo';
}

export const isWater = (x, y) =>
  y > BAY_Y + 26 * Math.sin(x / 260) ||
  (y <= BAY_Y && Math.abs(x - riverX(y)) < RIVER_HALF);

export const onBridge = (x, y) =>
  BRIDGES.some((by) => Math.abs(y - by) < 30 && Math.abs(x - riverX(by)) < RIVER_HALF + 90);

// Footpaths: polylines the ground painter tints and lantern posts follow.
export const ROADS = [
  [[855, 790], [1010, 720], [riverX(600) - 120, 600], [riverX(600) + 150, 600], [1560, 640], [1780, 690], [2055, 880]], // village -> bridge -> bamboo shrine
  [[855, 790], [700, 800], [575, 905], [430, 820], [330, 700], [210, 1030]],                                            // village -> terraces
  [[855, 790], [760, 640], [700, 520], [640, 420], [560, 300], [385, 215]],                                             // village -> tram -> snowpeak
  [[855, 790], [840, 1010], [800, 1180], [760, 1300], [1120, 1290], [1470, 1260], [1520, 1310]],                        // village -> harbour
  [[riverX(985) + 150, 985], [1700, 1000], [2055, 880], [2260, 640]],                                                   // south bridge -> shrine -> spring
  [[1560, 640], [1660, 430], [1985, 300], [2220, 470]],                                                                 // east bank -> sunflower plains
  [[855, 790], [790, 845], [760, 920], [700, 1080], [760, 1300]],                                                       // market lane south
];

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return dist(px, py, ax + dx * t, ay + dy * t);
}
export function roadDist(x, y) {
  let best = 1e9;
  for (const road of ROADS)
    for (let i = 0; i < road.length - 1; i++)
      best = Math.min(best, segDist(x, y, road[i][0], road[i][1], road[i + 1][0], road[i + 1][1]));
  return best;
}

// Ground palette per district; the renderer lightens/darkens by tile hash,
// season and time of day on top of these base colours.
export const GROUND = {
  highlands: ['#6f9a6b', '#63905f', '#7aa474'],
  sunflower: ['#a8c65a', '#9cbb4f', '#b4cf68'],
  terraces:  ['#8fce62', '#7fc454', '#9ed873'],
  village:   ['#93c46e', '#87b963', '#a0cd7c'],
  bamboo:    ['#5da873', '#529c68', '#6ab380'],
  harbour:   ['#d9c08a', '#cdb27e', '#e4cb97'],
};

// --- scenery ---------------------------------------------------------------
const KEEP_CLEAR = [
  ...LANDMARKS.map((l) => [l.x, l.y, 95]),
  ...NPCS.map((n) => [n.x, n.y, 62]),
  ...DOCKS.map((d) => [d.x, d.y, 70]),
  [855, 800, 90], [700, 520, 70], [560, 318, 70],
];
const clearOf = (x, y, extra = 0) =>
  KEEP_CLEAR.every(([cx, cy, r]) => dist(x, y, cx, cy) > r + extra);

export function buildWorld(seed = 20261224) {
  const rng = mulberry32(seed);
  const decor = [];       // {kind,x,y,s,v} drawn sorted by y
  const solids = [];      // {x,y,r} or {x,y,w,h} collision
  const gathers = [];     // pickable spots {id,item,x,y,taken}
  const motes = [];       // firefly collectibles {x,y,taken,phase}
  let gid = 0;

  const add = (kind, x, y, s = 1, v = 0) => decor.push({ kind, x, y, s, v, ph: rng() * 6.28 });

  // Village + harbour houses on jittered plots, roofs in festival colours.
  const housePlots = [];
  for (let gx = 690; gx <= 1030; gx += 92)
    for (let gy = 600; gy <= 1010; gy += 96) housePlots.push([gx, gy, 'village']);
  for (let gx = 420; gx <= 1980; gx += 150)
    for (let gy = 1195; gy <= 1305; gy += 110) housePlots.push([gx, gy, 'harbour']);
  const roofs = ['#c94f38', '#b83a5a', '#3a6ea8', '#e07840', '#3e9e6a', '#7a5aa8'];
  for (const [gx, gy, zone] of housePlots) {
    const x = gx + (rng() - 0.5) * 34, y = gy + (rng() - 0.5) * 30;
    if (rng() < 0.22 || isWater(x, y) || !clearOf(x, y, 26) || roadDist(x, y) < 58) continue;
    if (zone === 'village' && districtAt(x, y) !== 'village') continue;
    const s = 0.85 + rng() * 0.5;
    add('house', x, y, s, Math.floor(rng() * roofs.length));
    decor[decor.length - 1].roof = roofs[Math.floor(rng() * roofs.length)];
    solids.push({ x, y: y - 6, w: 64 * s, h: 44 * s });
  }

  // Market stalls around the arch: striped awnings, crates of goods.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const x = 790 + Math.cos(a) * (95 + rng() * 55), y = 860 + Math.sin(a) * (70 + rng() * 40);
    if (!clearOf(x, y, -18) || roadDist(x, y) < 34) continue;
    add('stall', x, y, 0.9 + rng() * 0.3, i % 4);
    solids.push({ x, y, w: 46, h: 30 });
    if (i % 2 === 0) gathers.push({ id: `g${gid++}`, item: 'Lantern Paper', x: x + 30, y: y + 22, taken: false });
  }

  // Vegetation by district. Density is what makes each biome read at a
  // glance in a screenshot: pines NW, bamboo E, sunflowers NE, blossom in
  // the village, reeds along the water.
  const scatter = (count, kind, accept, sLo = 0.8, sHi = 1.3, solidR = 0) => {
    let placed = 0, guard = 0;
    while (placed < count && guard++ < count * 30) {
      const x = 40 + rng() * (WORLD.w - 80), y = 40 + rng() * (BAY_Y - 40);
      if (isWater(x, y) || !clearOf(x, y) || roadDist(x, y) < 40 || !accept(x, y)) continue;
      add(kind, x, y, sLo + rng() * (sHi - sLo), Math.floor(rng() * 4));
      if (solidR) solids.push({ x, y: y - 4, r: solidR });
      placed++;
    }
  };
  scatter(150, 'pine', (x, y) => districtAt(x, y) === 'highlands', 0.9, 1.6, 12);
  scatter(90, 'bamboo', (x, y) => districtAt(x, y) === 'bamboo', 0.9, 1.5, 10);
  scatter(46, 'blossom', (x, y) => ['village', 'terraces'].includes(districtAt(x, y)), 0.9, 1.4, 12);
  scatter(60, 'roundtree', (x, y) => ['sunflower', 'terraces', 'harbour'].includes(districtAt(x, y)), 0.9, 1.4, 12);
  scatter(240, 'sunflower', (x, y) => districtAt(x, y) === 'sunflower', 0.8, 1.25);
  scatter(160, 'flowers', () => true, 0.7, 1.2);
  scatter(70, 'rock', (x, y) => ['highlands', 'bamboo'].includes(districtAt(x, y)), 0.7, 1.5, 14);
  scatter(50, 'grass', () => true, 0.8, 1.3);

  // Reeds hug both banks; lily pads drift on the slow bends.
  for (let y = 60; y < BAY_Y; y += 26) {
    for (const side of [-1, 1]) {
      if (rng() < 0.45) continue;
      const x = riverX(y) + side * (RIVER_HALF - 4 + rng() * 14);
      if (!onBridge(x, y)) add('reeds', x, y + rng() * 16, 0.8 + rng() * 0.6, 0);
    }
    if (rng() < 0.5) add('lily', riverX(y) + (rng() - 0.5) * 90, y + rng() * 20, 0.8 + rng() * 0.7, 0);
  }

  // Lantern posts along every road — the valley's signature at dusk.
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i++) {
      const [ax, ay] = road[i], [bx, by] = road[i + 1];
      const len = dist(ax, ay, bx, by), steps = Math.floor(len / 150);
      for (let s = 1; s <= steps; s++) {
        const t = s / (steps + 1);
        const x = ax + (bx - ax) * t + (rng() - 0.5) * 10;
        const y = ay + (by - ay) * t + (s % 2 ? 30 : -30);
        if (!isWater(x, y)) add('lamp', x, y, 1, Math.floor(rng() * 3));
      }
    }
  }

  // Harbour dressing: crates, barrels, moored boats, gulls' favourite posts.
  for (let i = 0; i < 46; i++) {
    const x = 140 + rng() * 2120, y = 1210 + rng() * 130;
    if (isWater(x, y) || !clearOf(x, y) || roadDist(x, y) < 36) continue;
    add(rng() < 0.55 ? 'crate' : 'barrel', x, y, 0.8 + rng() * 0.5, Math.floor(rng() * 3));
    solids.push({ x, y, r: 15 });
  }
  for (let i = 0; i < 10; i++) {
    const x = 220 + i * 215 + rng() * 60, y = BAY_Y + 70 + rng() * 110;
    add('boat', x, y, 0.9 + rng() * 0.5, i % 4);
  }

  // Gather spots: sunflowers, bamboo shoots, herbs, terrace rice.
  const gatherScatter = (item, count, accept) => {
    let placed = 0, guard = 0;
    while (placed < count && guard++ < count * 40) {
      const x = 60 + rng() * (WORLD.w - 120), y = 60 + rng() * (BAY_Y - 80);
      if (isWater(x, y) || !accept(x, y)) continue;
      gathers.push({ id: `g${gid++}`, item, x, y, taken: false });
      placed++;
    }
  };
  gatherScatter('Sunflower', 14, (x, y) => districtAt(x, y) === 'sunflower');
  gatherScatter('Bamboo Shoot', 14, (x, y) => districtAt(x, y) === 'bamboo');
  gatherScatter('Herb Bundle', 12, (x, y) => ['bamboo', 'highlands'].includes(districtAt(x, y)));
  gatherScatter('Rice Basket', 8, (x, y) => districtAt(x, y) === 'terraces');

  // 40 firefly motes: walk through to collect, they respawn each dawn.
  for (let i = 0; i < 40; i++) {
    let x, y, guard = 0;
    do { x = 80 + rng() * (WORLD.w - 160); y = 80 + rng() * (BAY_Y - 60); }
    while (isWater(x, y) && guard++ < 40);
    motes.push({ x, y, taken: false, phase: rng() * 6.28 });
  }

  // Fishing piers on the bay shore and two river bends.
  const piers = [
    { x: 520, y: BAY_Y + 6, name: 'West Fishing Pier' },
    { x: 1180, y: BAY_Y + 10, name: 'Harbour Fishing Pier' },
    { x: 1860, y: BAY_Y + 6, name: 'East Fishing Pier' },
    { x: riverX(430) - RIVER_HALF - 8, y: 430, name: 'Falls Fishing Rock' },
    { x: riverX(1080) + RIVER_HALF + 8, y: 1080, name: 'Bamboo Fishing Rock' },
  ];

  decor.sort((a, b) => a.y - b.y);
  return { decor, solids, gathers, motes, piers };
}

// Can the keeper stand here? Water blocks except on bridges, docks and
// piers; solids are circles or rectangles with a small foot radius.
export function walkable(world, x, y) {
  if (x < 26 || y < 30 || x > WORLD.w - 26 || y > WORLD.h - 24) return false;
  if (isWater(x, y) && !onBridge(x, y)) {
    const nearDock = DOCKS.some((d) => dist(x, y, d.x, d.y) < 46);
    const nearPier = world.piers.some((p) => dist(x, y, p.x, p.y) < 44);
    if (!nearDock && !nearPier) return false;
  }
  for (const s of world.solids) {
    if (s.r !== undefined) { if (dist(x, y, s.x, s.y) < s.r + 10) return false; }
    else if (Math.abs(x - s.x) < s.w / 2 + 8 && y > s.y - s.h / 2 && y < s.y + s.h / 2 + 12) return false;
  }
  return true;
}

// Tile variation for the ground painter (stable per tile, no shimmer).
export const tileShade = (tx, ty) => hash2(tx, ty, 7);
