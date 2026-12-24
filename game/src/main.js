// Lanternferry Valley — game state, input, quests, ferry & tram rides,
// day/night, seasons, weather, saving, and the deterministic screenshot
// staging used for the entry's four cover images (?shot=1..4).

import { clamp, lerp, dist, mulberry32 } from './rng.js';
import { WORLD, LANDMARKS, NPCS, QUESTS, DOCKS, TRAM, SHOP, SEASONS } from './data.js';
import { buildWorld, walkable } from './world.js';
import { drawWorld, VIEW } from './render.js';
import { drawHUD, drawTitle, drawMap, drawJournal, drawDialogue, drawShop, drawHelp, drawWin } from './ui.js';
import { ValleyAudio } from './audio.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') || 20261224);
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = new ValleyAudio();
const rng = mulberry32(SEED ^ 0x5eed);

const npcById = (id) => NPCS.find((n) => n.id === id);
const lmById = (id) => LANDMARKS.find((l) => l.id === id);

const st = {
  t: 0, mode: 'title', prevMode: 'play', frozen: false,
  world: buildWorld(SEED),
  player: { x: 880, y: 830, dir: 1, moving: false, phase: 0 },
  cam: { x: 920, y: 760, zoom: 0.74 },
  npcs: NPCS.map((n) => ({ ...n, ax: n.x, ay: n.y, dir: 1, moving: false, phase: 0, wander: rng() * 6.28 })),
  lit: new Set(['bell']),   // tea house starts dark: q04 asks you to light it
  questsDone: new Set(), questsSeen: new Set(),
  activeQuest: null, questStage: 'go',
  inventory: { 'Steamed Buns': 1 }, coins: 40, stamina: 1,
  day: 1, hour: 17.6, season: 0, weather: 3, weatherTimer: 150,
  darkness: 0, golden: 0, muted: false,
  ferryDock: 4, ferryPos: { x: 0, y: 0, angle: 0 },
  tramAt: 'a', tramPos: { x: TRAM.a.x, y: TRAM.a.y },
  ride: null, dialogue: null, prompt: null, toast: null,
  routeTarget: null, skyLanterns: [], showLabels: false,
  fishCooldown: 0, talkCount: {},
};
st.ferryPos = { x: DOCKS[st.ferryDock].x - DOCKS[st.ferryDock].side * 44, y: DOCKS[st.ferryDock].y, angle: 0 };

function toast(text, secs = 3.2) { st.toast = { text, until: st.t + secs }; }

// --- quests ---------------------------------------------------------------------
st.questObjectiveText = (q) => {
  if (st.questStage === 'return') return `Return to ${npcById(q.giver).name}.`;
  switch (q.type) {
    case 'visit': return `Visit ${lmById(q.landmark).name}, then report back.`;
    case 'light': return `Light the ${lmById(q.landmark).name} lantern (press E beside it).`;
    case 'deliver': return `Deliver the ${q.item} to ${npcById(q.to).name}.`;
    case 'gather': return `Gather ${q.item} ×${q.count} — you have ${st.inventory[q.item] || 0}.`;
    default: return q.text;
  }
};
st.npcMarker = (n) => {
  const q = st.activeQuest;
  if (q && ((st.questStage === 'return' && q.giver === n.id) ||
            (q.type === 'deliver' && q.to === n.id && st.questStage === 'go'))) return '?';
  if (!q && QUESTS.some((qq) => qq.giver === n.id && !st.questsDone.has(qq.id))) return '!';
  return null;
};
function questTarget() {
  const q = st.activeQuest;
  if (!q) {
    let best = null, bd = 1e9;
    for (const lm of LANDMARKS) {
      if (st.lit.has(lm.id)) continue;
      const d = dist(st.player.x, st.player.y, lm.x, lm.y);
      if (d < bd) { bd = d; best = lm; }
    }
    return best;
  }
  if (st.questStage === 'return') return npcById(q.giver);
  if (q.type === 'visit' || q.type === 'light') return lmById(q.landmark);
  if (q.type === 'deliver') return npcById(q.to);
  if (q.type === 'gather') {
    if (q.item === 'River Fish') return nearest(st.world.piers);
    if (q.item === 'Firefly') return nearest(st.world.motes.filter((m) => !m.taken));
    return nearest(st.world.gathers.filter((g) => !g.taken && g.item === q.item)) || npcById(q.giver);
  }
  return null;
}
const nearest = (list) => list.reduce((best, p) =>
  (!best || dist(st.player.x, st.player.y, p.x, p.y) < dist(st.player.x, st.player.y, best.x, best.y)) ? p : best, null);

function checkQuestProgress() {
  const q = st.activeQuest;
  if (!q || st.questStage !== 'go') return;
  let done = false;
  if (q.type === 'visit') {
    const lm = lmById(q.landmark);
    done = dist(st.player.x, st.player.y, lm.x, lm.y) < 100;
  } else if (q.type === 'light') done = st.lit.has(q.landmark);
  else if (q.type === 'gather') done = (st.inventory[q.item] || 0) >= q.count;
  if (done) {
    st.questStage = 'return';
    toast(`✦ Objective done — return to ${npcById(q.giver).name}`);
    audio.chime('quest');
  }
}
function acceptQuest(q) {
  st.activeQuest = q; st.questStage = 'go'; st.questsSeen.add(q.id);
  if (q.type === 'deliver') st.inventory[q.item] = (st.inventory[q.item] || 0) + 1;
  toast(`✦ Quest accepted: ${q.title}`);
  audio.chime('quest'); save();
}
function completeQuest(q) {
  if (q.type === 'deliver') st.inventory[q.item] = Math.max(0, (st.inventory[q.item] || 0) - 1);
  if (q.type === 'gather') st.inventory[q.item] = Math.max(0, (st.inventory[q.item] || 0) - q.count);
  st.questsDone.add(q.id); st.activeQuest = null; st.questStage = 'go';
  st.coins += q.reward;
  toast(`✦ Quest complete! +${q.reward} coins (${st.questsDone.size}/24)`);
  audio.chime('coin'); save();
}

// --- interaction ------------------------------------------------------------------
const SHOP_POINT = { x: 790, y: 905 };
function nearestInteractable() {
  const p = st.player;
  const cands = [];
  for (const lm of LANDMARKS)
    if (!st.lit.has(lm.id)) cands.push({ kind: 'light', lm, x: lm.x + 56, y: lm.y + 22, r: 92,
      label: `E — Light the ${lm.name} lantern` });
  for (const n of st.npcs) cands.push({ kind: 'npc', npc: n, x: n.x, y: n.y, r: 74,
    label: `E — Talk to ${n.name}` });
  DOCKS.forEach((d, i) => cands.push({ kind: 'dock', dock: d, index: i, x: d.x, y: d.y, r: 88,
    label: `E — Ferry to ${DOCKS[(i + 1) % 12].name} · Q — ${DOCKS[(i + 11) % 12].name}` }));
  for (const [key, s] of [['a', TRAM.a], ['b', TRAM.b]])
    cands.push({ kind: 'tram', station: key, x: s.x, y: s.y, r: 84,
      label: `E — Ride the tram to ${key === 'a' ? TRAM.b.name : TRAM.a.name}` });
  cands.push({ kind: 'shop', x: SHOP_POINT.x, y: SHOP_POINT.y, r: 96,
    label: 'E — Browse the Lantern Market stall' });
  for (const pier of st.world.piers) cands.push({ kind: 'fish', pier, x: pier.x, y: pier.y, r: 82,
    label: `E — Fish at ${pier.name}` });
  for (const g of st.world.gathers)
    if (!g.taken) cands.push({ kind: 'gather', g, x: g.x, y: g.y, r: 56,
      label: `E — Gather ${g.item}` });
  let best = null, bd = 1e9;
  for (const c of cands) {
    const d = dist(p.x, p.y, c.x, c.y);
    if (d < c.r && d < bd) { bd = d; best = c; }
  }
  return best;
}

const GREETINGS = [
  'Fine light for keeping, keeper. The valley notices when you pass.',
  'Mind the river path after rain — the stones get ideas.',
  'Every lantern you light makes the ferry crossings feel shorter.',
  'Festival week soon. Jin is already counting paper.',
  'Saw a heron take a fish this morning. Whole valley applauded.',
];
function talkTo(npc) {
  const q = st.activeQuest;
  st.talkCount[npc.id] = (st.talkCount[npc.id] || 0) + 1;
  if (q && st.questStage === 'return' && q.giver === npc.id) {
    st.dialogue = { npc, quest: q, questState: 'complete',
      text: `You did it! “${q.title}” — done and dusted. Here, ${q.reward} coins, and my thanks.` };
  } else if (q && q.type === 'deliver' && q.to === npc.id && st.questStage === 'go') {
    st.questStage = 'return';
    st.dialogue = { npc, quest: null,
      text: `The ${q.item}! ${npcById(q.giver).name} remembered. Tell them it arrived safely — and thank you, keeper.` };
    audio.chime('quest');
  } else if (!q) {
    const offer = QUESTS.find((qq) => qq.giver === npc.id && !st.questsDone.has(qq.id));
    if (offer) {
      st.questsSeen.add(offer.id);
      st.dialogue = { npc, quest: offer, questState: 'offer', text: offer.text };
    } else {
      st.dialogue = { npc, quest: null,
        text: st.questsDone.size >= 24 ? 'Every quest done, every neighbour grateful. Keeper, you are the festival.'
          : GREETINGS[(st.talkCount[npc.id] + npc.id.length) % GREETINGS.length] };
    }
  } else {
    st.dialogue = { npc, quest: null,
      text: `Still on “${q.title}”? ${st.questObjectiveText(q)} The dotted route will guide you.` };
  }
  st.mode = 'dialogue';
  audio.chime('talk');
}

function startFerry(fromIdx, toIdx) {
  const from = DOCKS[fromIdx], to = DOCKS[toIdx];
  // a Ferry Token from the market stall buys an express crossing
  const express = (st.inventory['Ferry Token'] || 0) > 0;
  if (express) st.inventory['Ferry Token']--;
  st.ride = { kind: 'ferry', from: fromIdx, to: toIdx, t: 0,
    dur: (2.6 + Math.abs(to.y - from.y) / 130) * (express ? 0.45 : 1) };
  st.mode = 'play';
  toast(`⛴ Ferry: ${from.name} → ${to.name}${express ? ' (express token)' : ''}`, 2.6);
  audio.chime('ferry');
}
function startTram(fromKey) {
  const toKey = fromKey === 'a' ? 'b' : 'a';
  st.ride = { kind: 'tram', from: fromKey, to: toKey, t: 0, dur: 4.2 };
  toast(`🚠 Tram: ${TRAM[fromKey].name} → ${TRAM[toKey].name}`, 2.6);
  audio.chime('ferry');
}
function updateRide(dt) {
  const r = st.ride;
  if (!r) return;
  r.t += dt / r.dur;
  const k = clamp(r.t, 0, 1), ease = k * k * (3 - 2 * k);
  if (r.kind === 'ferry') {
    const from = DOCKS[r.from], to = DOCKS[r.to];
    const y = lerp(from.y, to.y, ease);
    // swing out to mid-river, then back to the far bank
    const bankX = lerp(from.x - from.side * 44, to.x - to.side * 44, ease);
    const midX = (riverCentreX(y));
    const swing = Math.sin(ease * Math.PI);
    st.ferryPos.x = lerp(bankX, midX, swing * 0.85);
    st.ferryPos.y = y;
    st.ferryPos.angle = clamp((to.y - from.y) / 900, -0.22, 0.22) * (to.y > from.y ? 1 : -1) * 0.4;
    st.player.x = st.ferryPos.x; st.player.y = st.ferryPos.y;
    if (k >= 1) {
      st.ferryDock = r.to; st.ride = null;
      st.player.x = to.x - to.side * 6; st.player.y = to.y + 30;
      toast(`⛴ Arrived: ${to.name}`);
      audio.chime('splash'); save();
    }
  } else {
    const a = TRAM[r.from], b = TRAM[r.to];
    st.tramPos.x = lerp(a.x, b.x, ease);
    st.tramPos.y = lerp(a.y, b.y, ease) - Math.sin(ease * Math.PI) * 26;
    st.player.x = st.tramPos.x; st.player.y = st.tramPos.y + 26;
    if (k >= 1) {
      st.tramAt = r.to; st.ride = null;
      st.tramPos = { x: b.x, y: b.y };
      st.player.x = b.x + 52; st.player.y = b.y + 34;
      toast(`🚠 Arrived: ${b.name}`);
      audio.chime('splash'); save();
    }
  }
}
import { riverX as riverCentreX } from './data.js';

function interact(alt = false) {
  if (st.mode === 'dialogue') {
    const d = st.dialogue;
    if (d.quest && d.questState === 'offer') acceptQuest(d.quest);
    else if (d.quest && d.questState === 'complete') completeQuest(d.quest);
    st.dialogue = null; st.mode = 'play';
    return;
  }
  if (st.mode !== 'play' || st.ride) return;
  const it = nearestInteractable();
  if (!it) return;
  if (it.kind === 'light') {
    st.lit.add(it.lm.id); st.coins += 5;
    toast(`🏮 ${it.lm.name} lit! ${st.lit.size} / 18 landmark lanterns (+5 coins)`, 3.8);
    audio.chime('light'); checkQuestProgress(); save();
    if (st.lit.size >= 18) {
      st.hour = 19.4;
      for (let i = 0; i < 26; i++) spawnSkyLantern(true);
      st.mode = 'win';
    }
  } else if (it.kind === 'npc') talkTo(it.npc);
  else if (it.kind === 'dock') startFerry(it.index, (it.index + (alt ? 11 : 1)) % 12);
  else if (it.kind === 'tram') startTram(it.station);
  else if (it.kind === 'shop') { st.mode = 'shop'; audio.chime('talk'); }
  else if (it.kind === 'fish') {
    if (st.fishCooldown > 0) { toast('The fish are thinking it over…'); return; }
    st.fishCooldown = 1.6;
    const roll = rng();
    const catchName = roll < 0.62 ? 'River Fish' : roll < 0.85 ? 'Golden Carp' : 'Old Boot';
    if (catchName === 'Old Boot') { toast('🎣 An old boot. The river keeps its secrets.'); audio.chime('error'); }
    else {
      st.inventory[catchName] = (st.inventory[catchName] || 0) + 1;
      if (catchName === 'Golden Carp') st.coins += 12;
      toast(`🎣 Caught a ${catchName}!${catchName === 'Golden Carp' ? ' +12 coins of luck' : ''}`);
      audio.chime('splash'); checkQuestProgress(); save();
    }
  } else if (it.kind === 'gather') {
    it.g.taken = true;
    st.inventory[it.g.item] = (st.inventory[it.g.item] || 0) + 1;
    toast(`✦ Gathered ${it.g.item} (×${st.inventory[it.g.item]})`, 2.4);
    audio.chime('coin'); checkQuestProgress(); save();
  }
}
function spawnSkyLantern(anywhere = false) {
  st.skyLanterns.push({
    x: anywhere ? 200 + rng() * 2000 : st.player.x + (rng() - 0.5) * 60,
    y: anywhere ? 200 + rng() * 1100 : st.player.y - 60,
    phase: rng() * 6.28, life: 26 + rng() * 18,
  });
}

// --- save / load ------------------------------------------------------------------
const SAVE_KEY = 'lanternferry-valley-v1';
function save() {
  if (SHOT) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      lit: [...st.lit], questsDone: [...st.questsDone], coins: st.coins,
      inventory: st.inventory, day: st.day, season: st.season,
      px: st.player.x, py: st.player.y,
    }));
  } catch { /* private mode etc. — play on without saving */ }
}
function load() {
  if (SHOT) return;
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const s = JSON.parse(raw);
    st.lit = new Set(s.lit || []); st.questsDone = new Set(s.questsDone || []);
    st.coins = s.coins ?? 40; st.inventory = s.inventory || {};
    st.day = s.day || 1; st.season = s.season || 0;
    if (s.px) { st.player.x = s.px; st.player.y = s.py; }
  } catch { /* corrupted save: fresh valley */ }
}

// --- input --------------------------------------------------------------------------
const keys = new Set();
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  audio.start();
  if (e.repeat) { keys.add(k); return; }
  keys.add(k);
  if (st.mode === 'title' && (k === 'enter' || k === ' ')) { st.mode = 'play'; st.cam.zoom = 1.02; return; }
  if (st.mode === 'win' && (k === 'enter' || k === 'escape')) { st.mode = 'play'; return; }
  if (k === 'n') { st.muted = audio.toggleMute(); toast(st.muted ? '♪ Music off' : '♪ Music on', 1.6); return; }
  if (k === 'm') {
    if (st.mode === 'map') st.mode = st.prevMode;
    else if (st.mode === 'play' || st.mode === 'title') { st.prevMode = st.mode; st.mode = 'map'; }
    return;
  }
  if (k === 'j') {
    if (st.mode === 'journal') st.mode = 'play';
    else if (st.mode === 'play') { st.prevMode = 'play'; st.mode = 'journal'; }
    return;
  }
  if (k === 'h') {
    if (st.mode === 'help') st.mode = st.prevMode;
    else if (st.mode === 'play' || st.mode === 'title') { st.prevMode = st.mode; st.mode = 'help'; }
    return;
  }
  if (k === 'escape') {
    // journal and shop only ever open from play; map/help may come from title
    if (['map', 'journal', 'help', 'shop'].includes(st.mode))
      st.mode = st.prevMode === 'title' && !['shop', 'journal'].includes(st.mode) ? 'title' : 'play';
    else if (st.mode === 'dialogue') { st.dialogue = null; st.mode = 'play'; }
    return;
  }
  if (st.mode === 'shop' && /^[1-6]$/.test(k)) {
    const item = SHOP[Number(k) - 1];
    if (st.coins >= item.price) {
      st.coins -= item.price;
      st.inventory[item.item] = (st.inventory[item.item] || 0) + 1;
      toast(`Bought ${item.item} for ${item.price} coins`, 2.2);
      audio.chime('coin'); checkQuestProgress(); save();
    } else { toast(`Not enough coins for ${item.item} (${item.price})`, 2.2); audio.chime('error'); }
    return;
  }
  if (k === 'e') interact(false);
  else if (k === 'q' && st.mode === 'play' && !st.ride) {
    const it = nearestInteractable();
    if (it?.kind === 'dock') startFerry(it.index, (it.index + 11) % 12);
  } else if (k === 'c' && (st.mode === 'play' || st.mode === 'title')) {
    st.season = (st.season + 1) % 4;
    if (st.weather === 3 && st.season !== 0) st.weather = 1;   // petals are spring-only
    toast(`${SEASONS[st.season].name} settles over the valley`, 2.4);
    audio.chime('talk'); save();
  } else if (k === 't' && st.mode === 'play') {
    advanceHour(1); toast(`Time flows… Day ${st.day}`, 1.8);
  } else if (k === 'f' && st.mode === 'play') {
    if ((st.inventory['Sky Lantern'] || 0) > 0) {
      st.inventory['Sky Lantern']--;
      spawnSkyLantern(); toast('🏮 Your sky lantern rises over the river…', 3);
      audio.chime('light'); save();
    } else toast('No sky lantern in your satchel — the market stall sells them.', 2.6);
  }
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointerdown', () => {
  audio.start(); canvas.focus();
  if (st.mode === 'title') { st.mode = 'play'; st.cam.zoom = 1.02; }
});

// --- simulation -----------------------------------------------------------------------
function advanceHour(h) {
  st.hour += h;
  while (st.hour >= 24) {
    st.hour -= 24; st.day++;
    for (const g of st.world.gathers) g.taken = false;   // valley regrows at dawn
    for (const m of st.world.motes) m.taken = false;
  }
}
function updateLight() {
  const h = st.hour;
  // darkness: 0 by day, 1 deep night, smooth through dawn/dusk
  const night = h < 5.2 || h > 20.2 ? 1
    : h < 7.2 ? 1 - (h - 5.2) / 2
    : h > 18.2 ? (h - 18.2) / 2 : 0;
  st.darkness = clamp(night, 0, 1);
  const dusk = Math.exp(-((h - 18.1) ** 2) / 1.1);
  const dawn = Math.exp(-((h - 6.6) ** 2) / 0.8);
  st.golden = clamp(Math.max(dusk, dawn * 0.8), 0, 1);
}
function update(dt) {
  st.t += dt;
  advanceHour(dt / 30);                                  // 1 game hour per 30 s
  updateLight();
  st.fishCooldown = Math.max(0, st.fishCooldown - dt);
  st.weatherTimer -= dt;
  if (st.weatherTimer <= 0) {
    st.weatherTimer = 130 + rng() * 90;
    st.weather = Math.floor(rng() * (st.season === 0 ? 4 : 3));   // no petal drift outside spring
    if (st.mode === 'play') toast(['☀ The sky clears over the valley', '🍃 A breeze combs the bamboo',
      '🌧 Rain drums on the lantern roofs', '🌸 Petals drift down the river'][st.weather], 2.6);
  }
  // neighbours amble around their home spots
  for (const n of st.npcs) {
    const a = st.t * 0.11 + n.wander;
    const nx = n.ax + Math.sin(a) * 34, ny = n.ay + Math.cos(a * 0.83) * 22;
    n.moving = Math.abs(nx - n.x) > 0.02;
    n.dir = nx >= n.x ? 1 : -1;
    n.phase += dt * (n.moving ? 7 : 0);
    n.x = nx; n.y = ny;
  }
  updateRide(dt);
  if (st.mode === 'play' && !st.ride) {
    const left = keys.has('a') || keys.has('arrowleft');
    const right = keys.has('d') || keys.has('arrowright');
    const up = keys.has('w') || keys.has('arrowup');
    const down = keys.has('s') || keys.has('arrowdown');
    let dx = (right ? 1 : 0) - (left ? 1 : 0);
    let dy = (down ? 1 : 0) - (up ? 1 : 0);
    const sprinting = (keys.has('shift')) && st.stamina > 0.02 && (dx || dy);
    st.stamina = clamp(st.stamina + (sprinting ? -dt * 0.30 : dt * 0.20), 0, 1);
    const speed = sprinting ? 335 : 218;
    st.player.moving = !!(dx || dy);
    if (dx || dy) {
      const len = Math.hypot(dx, dy); dx /= len; dy /= len;
      if (dx) st.player.dir = dx > 0 ? 1 : -1;
      st.player.phase += dt * (sprinting ? 13 : 9.5);
      const nx = st.player.x + dx * speed * dt;
      const ny = st.player.y + dy * speed * dt;
      if (walkable(st.world, nx, st.player.y)) st.player.x = nx;
      if (walkable(st.world, st.player.x, ny)) st.player.y = ny;
    }
    // firefly motes
    for (const m of st.world.motes) {
      if (!m.taken && dist(st.player.x, st.player.y, m.x, m.y - 14) < 40) {
        m.taken = true;
        st.inventory.Firefly = (st.inventory.Firefly || 0) + 1;
        toast(`✦ Firefly caught (×${st.inventory.Firefly})`, 1.8);
        audio.chime('coin'); checkQuestProgress();
      }
    }
    checkQuestProgress();
  }
  // sky lanterns drift up and away
  for (const L of st.skyLanterns) { L.y -= dt * 17; L.life -= dt; }
  st.skyLanterns = st.skyLanterns.filter((L) => L.life > 0 && L.y > -80);
  if (st.darkness > 0.75 && rng() < dt * 0.05) spawnSkyLantern(true);
  // camera
  const targetZoom = st.mode === 'title' ? 0.74 : 1.02;
  st.cam.zoom = lerp(st.cam.zoom, targetZoom, 1 - Math.exp(-dt * 3));
  const tx = st.mode === 'title' ? 920 : st.player.x;
  const ty = st.mode === 'title' ? 745 : st.player.y - 24;
  st.cam.x = lerp(st.cam.x, tx, 1 - Math.exp(-dt * 4.5));
  st.cam.y = lerp(st.cam.y, ty, 1 - Math.exp(-dt * 4.5));
  const vw = VIEW.w / 2 / st.cam.zoom, vh = VIEW.h / 2 / st.cam.zoom;
  st.cam.x = clamp(st.cam.x, Math.min(vw, WORLD.w / 2), Math.max(WORLD.w - vw, WORLD.w / 2));
  st.cam.y = clamp(st.cam.y, Math.min(vh, WORLD.h / 2), Math.max(WORLD.h - vh, WORLD.h / 2));
  st.routeTarget = questTarget();
  st.prompt = st.mode === 'play' && !st.ride ? nearestInteractable()?.label || null : null;
}

function render() {
  drawWorld(ctx, st);
  if (st.mode === 'title') drawTitle(ctx, st);
  else if (st.mode === 'map') drawMap(ctx, st);
  else if (st.mode === 'journal') { drawHUD(ctx, st); drawJournal(ctx, st); }
  else if (st.mode === 'help') { if (st.prevMode !== 'title') drawHUD(ctx, st); drawHelp(ctx, st); }
  else {
    drawHUD(ctx, st);
    if (st.mode === 'dialogue') drawDialogue(ctx, st);
    else if (st.mode === 'shop') drawShop(ctx, st);
    else if (st.mode === 'win') drawWin(ctx, st);
  }
}

// --- deterministic screenshot staging ---------------------------------------------------
// Each shot is a real game state rendered by the game's own code, frozen at
// a fixed time so the four images are reproducible frame-for-frame.
function stageShot(n) {
  st.frozen = true; st.showLabels = false;
  const setNpc = (id, x, y, dir = 1) => {
    const npc = st.npcs.find((m) => m.id === id);
    npc.x = npc.ax = x; npc.y = npc.ay = y; npc.dir = dir;
  };
  if (n === 1) {                                   // cover: golden-hour title over the live valley
    st.mode = 'title'; st.t = 14.2; st.hour = 17.9; st.season = 0; st.weather = 3;
    st.lit = new Set(['bell', 'teahouse', 'market', 'waterwheel', 'mirrorpond', 'shrine', 'lighthouse']);
    st.questsDone = new Set(['q01', 'q03', 'q04', 'q24']);
    st.activeQuest = null; st.questStage = 'go';   // no route line across the hero
    // hero keeper in the open foreground of the central road, lantern in
    // hand, village + terraces/waterwheel left, river/bridge/ferry right
    st.player.x = 848; st.player.y = 925; st.player.dir = 1;
    st.cam = { x: 920, y: 760, zoom: 0.86 };
    st.ferryDock = 5;
    st.ferryPos = { x: riverCentreX(920) - 33, y: 920, angle: 0.06 };
    setNpc('mei', 845, 845, 1); setNpc('jin', 760, 790, 1); setNpc('oldwu', 1005, 720, -1);
    setNpc('ana', 925, 675, 1); setNpc('pip', 705, 885, 1);
    for (let i = 0; i < 7; i++) st.skyLanterns.push({ x: 560 + i * 135, y: 600 + (i % 3) * 55, phase: i * 1.7, life: 99 });
  } else if (n === 2) {                            // full valley map
    st.mode = 'map'; st.prevMode = 'play'; st.t = 8.4; st.hour = 10.5; st.season = 1; st.weather = 0;
    st.lit = new Set(['bell', 'teahouse', 'market', 'waterwheel', 'mirrorpond', 'shrine', 'lighthouse', 'windmill', 'heron']);
    st.questsDone = new Set(['q01', 'q03', 'q04', 'q05', 'q07', 'q15', 'q24']);
    st.activeQuest = QUESTS.find((q) => q.id === 'q13'); st.questStage = 'go';
    st.player.x = 880; st.player.y = 815; st.cam = { x: 880, y: 790, zoom: 1.02 };
    st.coins = 128;
  } else if (n === 3) {                            // village quest dialogue among the stalls
    st.mode = 'dialogue'; st.t = 21.7; st.hour = 11.2; st.season = 1; st.weather = 0;
    st.lit = new Set(['bell', 'teahouse', 'market', 'waterwheel', 'mirrorpond']);
    st.questsDone = new Set(['q03', 'q15']);
    st.activeQuest = null; st.coins = 64;
    st.inventory = { 'Steamed Buns': 2, 'Lantern Paper': 1, Firefly: 3 };
    st.player.x = 800; st.player.y = 872; st.player.dir = 1;
    st.cam = { x: 815, y: 820, zoom: 1.06 };
    setNpc('mei', 862, 848, -1); setNpc('jin', 730, 800, 1); setNpc('pip', 945, 935, -1);
    setNpc('ana', 690, 745, 1);
    st.dialogue = { npc: st.npcs.find((m) => m.id === 'mei'),
      quest: QUESTS.find((q) => q.id === 'q01'), questState: 'offer',
      text: QUESTS.find((q) => q.id === 'q01').text };
    st.ferryPos = { x: DOCKS[5].x - DOCKS[5].side * 52, y: DOCKS[5].y, angle: 0 };
  } else if (n === 4) {                            // night ferry crossing, lanterns on the river
    st.mode = 'play'; st.t = 33.9; st.hour = 20.6; st.season = 1; st.weather = 0;
    st.lit = new Set(['bell', 'teahouse', 'market', 'waterwheel', 'mirrorpond', 'shrine',
      'lighthouse', 'windmill', 'heron', 'panda', 'falls', 'cranes']);
    st.questsDone = new Set(['q01', 'q03', 'q04', 'q05', 'q07', 'q09', 'q11', 'q15', 'q16', 'q24']);
    st.activeQuest = QUESTS.find((q) => q.id === 'q10'); st.questStage = 'go';
    st.coins = 186; st.inventory = { 'Bamboo Shoot': 3, Firefly: 5, 'Sky Lantern': 1 };
    const fy = 905;
    st.ride = { kind: 'ferry', from: 6, to: 7, t: 0.52, dur: 5 };
    st.ferryPos = { x: riverCentreX(fy), y: fy, angle: 0.05 };
    st.player.x = st.ferryPos.x; st.player.y = fy; st.player.dir = 1;
    // framed left of the bamboo wall: village + market left, ferry centre-
    // right, south bridge below, bamboo as backdrop rather than the subject
    st.cam = { x: 1225, y: 865, zoom: 0.98 };
    setNpc('rin', 1640, 830, -1); setNpc('oldwu', 1010, 800, 1); setNpc('jin', 900, 770, 1);
    for (let i = 0; i < 10; i++)
      st.skyLanterns.push({ x: 700 + (i * 149) % 950, y: 500 + (i * 83) % 520, phase: i * 2.3, life: 99 });
  }
  updateLight();
  st.routeTarget = questTarget();
  st.prompt = null; st.toast = null;
}

load();
if (SHOT) stageShot(Number(SHOT));
else { updateLight(); st.routeTarget = questTarget(); }

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (!st.frozen) update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
canvas.focus();

// Small QA handle: lets automated playtests drive the real game state.
window.__game = { state: st, interact, startFerry, startTram, talkTo, acceptQuest, version: 'lanternferry-1.0' };
