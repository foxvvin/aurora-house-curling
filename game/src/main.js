// AURORA HOUSE — match flow and input. Eight ends against a rival skip,
// four stones each per end, hammer throws last. The player calls the
// shot (1–5), aims with the mouse, sets weight by holding SPACE, picks
// the turn with Q/E, then sweeps the stone home. The rival skip answers
// with simulated candidate shots (see ai.js).

import { VIEW, SHEET, SHOT_CALLS, RIVALS, MATCH } from './config.js';
import {
  makeStone, stepStones, settleOutOfPlay, anyMoving, simulateShot,
  scoreEnd, inFreeGuardZone, speedOf,
} from './physics.js';
import { chooseAiShot, drawSpeed } from './ai.js';
import { drawScene } from './render.js';
import { classifyShot, pickLine, endSummary, sheetCall } from './commentary.js';
import { initAudio, toggleMute, setStoneAudio, graniteClick, crowdSwell, releaseWhoosh } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width; canvas.height = VIEW.height;

let seed = 20261229;
function rng() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }

const saved = loadProgress();
const state = {
  mode: 'menu',
  rival: RIVALS[Math.min(saved.cupProgress, 2)],
  cupProgress: saved.cupProgress,
  cupWins: saved.cupWins,
  stones: [], end: 1, endsTotal: MATCH.ends,
  score: { you: 0, rival: 0 }, endScores: [],
  hammer: 'you', turnTeam: 'rival',
  stonesLeft: { you: 4, rival: 4 },
  call: SHOT_CALLS[0], callTarget: null, aimAngle: 0, aimPreview: [],
  spin: 1, power: 0, charging: false, chargeDir: 1,
  delivered: null, sweeping: false, liveTrail: null,
  broom: 1, particles: [], shake: 0, aimGhost: null,
  surge: 0, rating: null, cam: { scale: 1, x: 640, y: 380 },
  perfectSweepUntil: 0, chargeByMouse: false,
  ice: { friction: 50, frost: [], trails: [] },
  prompt: '', commentary: 'Welcome to Aurora House.',
  endMessage: '', stats: freshStats(),
  mouse: { x: SHEET.teeX, y: SHEET.centreY, down: false },
  keys: {}, aiTimer: 0, beforeShot: [], thrownThisEnd: 0,
};

function freshStats() {
  return {
    drawTried: 0, drawMade: 0, takeoutTried: 0, takeoutMade: 0,
    guardTried: 0, guardMade: 0, steals: 0, bestEnd: 0,
  };
}

function loadProgress() {
  try {
    const raw = localStorage.getItem('aurora-house-cup');
    if (raw) { const p = JSON.parse(raw); return { cupProgress: p.cupProgress || 0, cupWins: p.cupWins || [] }; }
  } catch { /* private mode: play without saving */ }
  return { cupProgress: 0, cupWins: [] };
}

function saveProgress() {
  try {
    localStorage.setItem('aurora-house-cup',
      JSON.stringify({ cupProgress: state.cupProgress, cupWins: state.cupWins }));
  } catch { /* ignore */ }
}

// ---------- match flow ----------

function startMatch(rival) {
  state.rival = rival;
  state.score = { you: 0, rival: 0 };
  state.endScores = [];
  state.end = 1;
  state.hammer = rng() < 0.5 ? 'you' : 'rival';
  state.stats = freshStats();
  state.surge = 0; state.rating = null; state.cam = { scale: 1, x: 640, y: 380 };
  state.commentary = `${rival.name}, ${rival.title}, at ${rival.venue}. ${rival.quote}`;
  startEnd();
}

function startEnd() {
  state.stones = [];
  state.stonesLeft = { you: MATCH.stonesPerTeam, rival: MATCH.stonesPerTeam };
  state.thrownThisEnd = 0;
  state.delivered = null; state.liveTrail = null; state.power = 0;
  state.ice = {
    friction: state.rival.friction,
    frost: makeFrost(state.rival.frost),
    trails: [],
  };
  state.turnTeam = state.hammer === 'you' ? 'rival' : 'you';
  state.prompt = state.turnTeam === 'you' ? 'Your stone — call it.' : `${state.rival.name} to throw…`;
  state.mode = state.turnTeam === 'you' ? 'aim' : 'aiWait';
  state.aiTimer = 1.1;
  updateCallTarget();
}

function makeFrost(count) {
  const patches = [];
  for (let i = 0; i < count; i++) {
    patches.push({
      x: 520 + rng() * 420, y: SHEET.centreY + (rng() - 0.5) * 250,
      rx: 55 + rng() * 60, ry: 26 + rng() * 26,
    });
  }
  return patches;
}

function deliver(team, angle, speed, spin, callId) {
  const stone = makeStone(team, `${team}-${state.end}-${state.thrownThisEnd}`);
  stone.x = SHEET.hackX + 26; stone.y = SHEET.centreY;
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = spin; stone.moving = true;
  state.beforeShot = state.stones.map((s) => ({ ...s }));
  state.stones.push(stone);
  state.delivered = stone;
  state.broom = 1;   // fresh sweepers for every delivery
  state.liveTrail = [{ x: stone.x, y: stone.y }];
  state.stonesLeft[team]--;
  state.thrownThisEnd++;
  state.mode = 'sliding';
  state.power = 0;
  state.prompt = team === 'you' ? 'SWEEP! Hold mouse / S' : `${state.rival.name} delivers…`;
  releaseWhoosh();
  if (team === 'you') {
    if (callId === 'draw' || callId === 'freeze') state.stats.drawTried++;
    if (callId === 'takeout' || callId === 'raise') state.stats.takeoutTried++;
    if (callId === 'guard') state.stats.guardTried++;
  }
}

function afterStoneStops() {
  const delivered = state.delivered;
  settleOutOfPlay(state.stones, delivered.id);
  enforceFreeGuardZone(delivered);
  if (state.liveTrail && state.liveTrail.length > 4) state.ice.trails.push(state.liveTrail);
  state.liveTrail = null;
  setStoneAudio(0, false);

  const kind = classifyShot(state.beforeShot, state.stones, delivered, state.call.id);
  if (delivered.team === 'you') {
    if (kind === 'drawButton' || kind === 'drawHouse' || kind === 'freeze') state.stats.drawMade++;
    if (kind === 'takeout' || kind === 'raise') state.stats.takeoutMade++;
    if (kind === 'guard') state.stats.guardMade++;
    state.commentary = pickLine(kind, rng);
    if (kind === 'drawButton' || kind === 'takeout') crowdSwell(kind === 'takeout');
    const RATINGS = {
      drawButton: ['PERFECT DRAW!', 30], takeout: ['TAKEOUT!', 26],
      raise: ['RAISE MADE!', 24], freeze: ['FROZEN SOLID!', 22],
      drawHouse: ['IN THE HOUSE', 14], guard: ['GUARD SET', 12],
    };
    const rating = RATINGS[kind];
    if (rating) {
      state.surge = Math.min(100, state.surge + rating[1]);
      state.rating = { text: rating[0], sub: `+${rating[1]} AURORA SURGE`, until: performance.now() + 2600 };
    }
  } else {
    state.commentary = kind === 'takeout' ? pickLine('rivalHit', rng)
      : (kind === 'drawButton' || kind === 'drawHouse') ? pickLine('rivalDraw', rng)
      : pickLine(kind, rng);
  }
  const call = sheetCall(state.stones, state.hammer,
    state.stonesLeft.you + state.stonesLeft.rival);
  if (call && state.stonesLeft.you + state.stonesLeft.rival > 0) state.commentary = call;

  if (state.stonesLeft.you === 0 && state.stonesLeft.rival === 0) { finishEnd(); return; }
  state.turnTeam = state.turnTeam === 'you' ? 'rival' : 'you';
  state.delivered = null;
  if (state.turnTeam === 'you') {
    state.mode = 'aim';
    state.prompt = state.stonesLeft.you === 1 && state.hammer === 'you'
      ? 'Last stone — hammer in hand.' : 'Your stone — call it.';
    updateCallTarget();
  } else {
    state.mode = 'aiWait'; state.aiTimer = 1.0;
    state.prompt = `${state.rival.name} is reading the sheet…`;
  }
}

// Free guard zone: before the fifth stone of the end, an opponent guard
// in the zone may not be removed — it is restored and the shooter comes
// off, exactly as the rulebook says.
function enforceFreeGuardZone(delivered) {
  if (state.thrownThisEnd > MATCH.freeGuardStones) return;
  const foe = delivered.team === 'you' ? 'rival' : 'you';
  for (const before of state.beforeShot) {
    if (before.team !== foe || !inFreeGuardZone(before)) continue;
    const now = state.stones.find((s) => s.id === before.id);
    if (now && !now.inPlay) {
      now.inPlay = true; now.x = before.x; now.y = before.y; now.vx = 0; now.vy = 0;
      delivered.inPlay = false;
      state.commentary = 'Free guard zone! The guard is restored and the shooter comes off.';
    }
  }
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  const row = { you: 0, rival: 0 };
  if (result.team) {
    row[result.team] = result.points;
    state.score[result.team] += result.points;
    if (result.team !== state.hammer) state.stats.steals += result.team === 'you' ? 1 : 0;
    if (result.team === 'you') state.stats.bestEnd = Math.max(state.stats.bestEnd, result.points);
    state.hammer = result.team === 'you' ? 'rival' : 'you';
  }
  state.endScores[state.end - 1] = row;
  state.endMessage = endSummary(result, state.hammer === 'you' ? 'rival' : 'you', state.end, state.endsTotal);
  if (result.points >= 2) crowdSwell(true);
  state.mode = 'endScore';
  state.prompt = '';
}

function nextEndOrMatch() {
  if (state.end >= state.endsTotal) {
    if (state.score.you === state.score.rival) {
      state.endsTotal++;           // extra end, hammer as it stands
      state.endMessage = 'Tied after eight — an extra end decides it.';
      state.end++;
      startEnd();
      return;
    }
    finishMatch();
    return;
  }
  state.end++;
  startEnd();
}

function finishMatch() {
  state.mode = 'matchEnd';
  if (state.score.you > state.score.rival) {
    if (!state.cupWins.includes(state.rival.id)) state.cupWins.push(state.rival.id);
    const idx = RIVALS.indexOf(state.rival);
    state.cupProgress = Math.max(state.cupProgress, Math.min(2, idx + 1));
    saveProgress();
    crowdSwell(true);
  }
}

// ---------- aiming ----------

function updateCallTarget() {
  const foe = state.stones.filter((s) => s.inPlay && s.team === 'rival');
  const inHouse = foe.filter((s) => Math.hypot(s.x - SHEET.teeX, s.y - SHEET.centreY) <= SHEET.houseRadius + 16)
    .sort((a, b) => Math.hypot(a.x - SHEET.teeX, a.y - SHEET.centreY) - Math.hypot(b.x - SHEET.teeX, b.y - SHEET.centreY));
  const ownGuard = state.stones.find((s) => s.inPlay && s.team === 'you' && inFreeGuardZone(s));
  switch (state.call.id) {
    case 'guard': state.callTarget = { x: SHEET.teeX - SHEET.houseRadius - 66, y: SHEET.centreY }; break;
    case 'takeout': state.callTarget = inHouse[0] ? { x: inHouse[0].x, y: inHouse[0].y } : { x: SHEET.teeX, y: SHEET.centreY }; break;
    case 'freeze': state.callTarget = inHouse[0] ? { x: inHouse[0].x - 36, y: inHouse[0].y } : { x: SHEET.teeX - 40, y: SHEET.centreY }; break;
    case 'raise': state.callTarget = ownGuard ? { x: ownGuard.x, y: ownGuard.y } : { x: SHEET.teeX - SHEET.houseRadius - 66, y: SHEET.centreY }; break;
    default: state.callTarget = { x: SHEET.teeX, y: SHEET.centreY };
  }
}

function updateAim() {
  const targetY = state.mouse.y;
  state.aimAngle = Math.atan2(targetY - SHEET.centreY, SHEET.teeX - SHEET.hackX);
  // Preview the line at draw weight so the curl bend is visible.
  const preview = simulateShot(state.stones, {
    team: 'you', id: 'preview', angle: state.aimAngle, spin: state.spin,
    speed: drawSpeed(state.ice) * (state.call.id === 'takeout' ? 1.55 : 1),
  }, state.ice);
  const ghost = preview[preview.length - 1];
  state.aimPreview = [];
  // Step a lone stone along the line at draw weight for the path dots,
  // with the same friction and curl the real delivery will feel.
  let x = SHEET.hackX + 26, y = SHEET.centreY;
  const speed0 = drawSpeed(state.ice)
    * (state.call.id === 'takeout' ? 1.55 : state.call.id === 'guard' ? 0.86 : 1);
  let vx = Math.cos(state.aimAngle) * speed0;
  let vy = Math.sin(state.aimAngle) * speed0;
  const dt = 1 / 30;
  for (let i = 0; i < 260; i++) {
    const speed = Math.hypot(vx, vy);
    if (speed < 10) break;
    const ux = vx / speed, uy = vy / speed;
    const curl = state.spin * 1500 / (speed + 90);
    const newSpeed = Math.max(0, speed - state.ice.friction * dt);
    vx = ux * newSpeed + (-uy) * curl * dt;
    vy = uy * newSpeed + (ux) * curl * dt;
    x += vx * dt; y += vy * dt;
    if (i % 3 === 0) state.aimPreview.push({ x, y });
    if (x > SHEET.backX + 30) break;
  }
  state.aimGhost = ghost && ghost.inPlay ? { x: ghost.x, y: ghost.y } : null;
  return ghost;
}

function playerDeliver() {
  const speed = 120 + state.power * 430;
  deliver('you', state.aimAngle, speed, state.spin, state.call.id);
}

function aiDeliver() {
  const shot = chooseAiShot({
    stones: state.stones, ice: state.ice,
    rivalStonesLeft: state.stonesLeft.rival, hammer: state.hammer,
  }, state.rival, rng);
  state.call = SHOT_CALLS.find((c) => c.id === shot.kind) || SHOT_CALLS[0];
  state.prompt = `${state.rival.name} calls ${shot.kind.toUpperCase()}…`;
  deliver('rival', shot.angle, shot.speed, shot.spin, shot.kind);
  state.prompt = `${state.rival.name} calls ${shot.kind.toUpperCase()}…`;
  state.aiSweep = shot.sweep;
}

// Granite-on-granite: a spray of ice chips and a ring flash, harder
// hits shake the broadcast camera a touch.
function spawnImpact(event) {
  const n = Math.min(26, 6 + Math.floor(event.power / 9));
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, v = 40 + rng() * event.power * 0.55;
    state.particles.push({
      x: event.x, y: event.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 26,
      life: 0.55 + rng() * 0.4, maxLife: 0.95, r: 1.6 + rng() * 2.6,
    });
  }
  state.particles.push({ ring: true, x: event.x, y: event.y, life: 0.32, maxLife: 0.32, r: 8 });
  if (event.power > 150) state.shake = Math.min(5, event.power / 55);
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.life -= dt;
    if (p.ring) { p.r += dt * 190; continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += 260 * dt; p.vx *= 0.94;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

// ---------- input ----------

canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  state.mouse.x = (e.clientX - rect.left) * VIEW.width / rect.width;
  state.mouse.y = (e.clientY - rect.top) * VIEW.height / rect.height;
});
canvas.addEventListener('mousedown', () => {
  initAudio(); state.mouse.down = true;
  if (state.mode === 'aim') {
    const chip = SHOT_CALLS.findIndex((c, i) =>
      state.mouse.x >= 36 + i * 128 && state.mouse.x <= 154 + i * 128
      && state.mouse.y >= 614 && state.mouse.y <= 654);
    if (chip >= 0) {
      state.call = SHOT_CALLS[chip];
      state.commentary = `${state.call.name}: ${state.call.blurb}`;
      updateCallTarget(); return;
    }
    state.mode = 'charging'; state.power = 0; state.chargeDir = 1;
    state.chargeByMouse = true; return;
  }
  if (state.mode === 'menu' || state.mode === 'cup') { startMatch(state.rival); return; }
  if (state.mode === 'endScore') { nextEndOrMatch(); return; }
  if (state.mode === 'matchEnd') { state.mode = 'menu'; return; }
});
window.addEventListener('mouseup', () => {
  state.mouse.down = false;
  if (state.mode === 'charging' && state.chargeByMouse) {
    state.chargeByMouse = false; playerDeliver();
  }
});
// Touch: drag to aim, press-hold to charge, release to deliver,
// hold during the slide to sweep.
canvas.addEventListener('touchstart', (e) => {
  e.preventDefault(); initAudio();
  const t = e.touches[0], rect = canvas.getBoundingClientRect();
  state.mouse.x = (t.clientX - rect.left) * VIEW.width / rect.width;
  state.mouse.y = (t.clientY - rect.top) * VIEW.height / rect.height;
  state.mouse.down = true;
  if (state.mode === 'menu' || state.mode === 'cup') { startMatch(state.rival); return; }
  if (state.mode === 'endScore') { nextEndOrMatch(); return; }
  if (state.mode === 'aim') {
    state.mode = 'charging'; state.power = 0; state.chargeDir = 1;
    state.chargeByMouse = true;
  }
}, { passive: false });
canvas.addEventListener('touchmove', (e) => {
  e.preventDefault();
  const t = e.touches[0], rect = canvas.getBoundingClientRect();
  state.mouse.x = (t.clientX - rect.left) * VIEW.width / rect.width;
  state.mouse.y = (t.clientY - rect.top) * VIEW.height / rect.height;
}, { passive: false });
canvas.addEventListener('touchend', (e) => {
  e.preventDefault(); state.mouse.down = false;
  if (state.mode === 'charging' && state.chargeByMouse) {
    state.chargeByMouse = false; playerDeliver();
  }
}, { passive: false });

window.addEventListener('keydown', (e) => {
  initAudio();
  if (e.repeat) return;
  state.keys[e.key.toLowerCase()] = true;
  const key = e.key.toLowerCase();
  if (key === 'm') { state.commentary = toggleMute() ? 'Sound off.' : 'Sound on.'; return; }
  if (key === 'f' && state.mode === 'sliding' && state.delivered?.team === 'you') {
    if (state.surge >= 40) {
      state.surge -= 40;
      state.perfectSweepUntil = performance.now() + 2500;
      state.rating = { text: 'PERFECT SWEEP!', sub: 'AURORA SURGE SPENT', until: performance.now() + 1600 };
    } else {
      state.commentary = 'Aurora Surge needs 40 — make shots to charge it.';
    }
    return;
  }

  if (state.mode === 'menu' || state.mode === 'cup') {
    const idx = RIVALS.indexOf(state.rival);
    if (key === 'arrowright') state.rival = RIVALS[Math.min(state.cupProgress, idx + 1)];
    if (key === 'arrowleft') state.rival = RIVALS[Math.max(0, idx - 1)];
    if (key === 'enter' || key === ' ') startMatch(state.rival);
    return;
  }
  if (state.mode === 'endScore' && (key === 'enter' || key === ' ')) { nextEndOrMatch(); return; }
  if (state.mode === 'matchEnd' && (key === 'enter' || key === ' ')) { state.mode = 'menu'; return; }

  if (state.mode === 'aim') {
    const call = SHOT_CALLS.find((c) => c.key === key);
    if (call) { state.call = call; state.commentary = `${call.name}: ${call.blurb}`; updateCallTarget(); }
    if (key === 'q') state.spin = 1;
    if (key === 'e') state.spin = -1;
    if (key === ' ') { state.mode = 'charging'; state.power = 0; state.chargeDir = 1; }
  }
});
window.addEventListener('keyup', (e) => {
  state.keys[e.key.toLowerCase()] = false;
  if (e.key === ' ' && state.mode === 'charging') playerDeliver();
});

// ---------- main loop ----------

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;

  if (state.mode === 'aim') updateAim();
  if (state.mode === 'charging') {
    updateAim();
    state.power += state.chargeDir * dt / 1.5;
    if (state.power >= 1) { state.power = 1; state.chargeDir = -1; }
    if (state.power <= 0) { state.power = 0; state.chargeDir = 1; }
  }
  if (state.mode === 'aiWait') {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0) aiDeliver();
  }
  if (state.mode === 'sliding' && !state.frozen) {
    const stone = state.delivered;
    const playerSweep = stone.team === 'you' && (state.mouse.down || state.keys.s);
    const aiSweep = stone.team === 'rival' && state.aiSweep && speedOf(stone) > 120;
    state.sweeping = Boolean(playerSweep || aiSweep);
    // Broom stamina: holding the brush down tires the sweepers out,
    // pulsing it keeps the polish strong. Same rule for the rival.
    const perfect = performance.now() < state.perfectSweepUntil;
    if (perfect) state.sweeping = true;
    state.broom = Math.max(0.15, Math.min(1,
      state.broom + (state.sweeping && !perfect ? -0.30 : 0.20) * dt));
    state.ice.sweepPower = perfect ? 1 : state.sweeping ? 0.35 + 0.65 * state.broom : 0;
    // Sub-step so fast takeouts do not tunnel through stones.
    const steps = 3;
    for (let i = 0; i < steps; i++) {
      const events = stepStones(state.stones, dt / steps, state.ice,
        state.sweeping ? stone.id : null);
      for (const event of events) {
        graniteClick(event.power);
        if (event.power > 55) spawnImpact(event);
      }
    }
    if (stone.inPlay && state.liveTrail) {
      const lastPoint = state.liveTrail[state.liveTrail.length - 1];
      if (Math.hypot(stone.x - lastPoint.x, stone.y - lastPoint.y) > 14) {
        state.liveTrail.push({ x: stone.x, y: stone.y });
      }
    }
    // A stone that leaves the sheet is out of play at once.
    for (const s of state.stones) {
      if (s.inPlay && (s.x - SHEET.stoneRadius > SHEET.backX + 26
        || s.y < SHEET.top - 10 || s.y > SHEET.bottom + 10)) {
        s.inPlay = false; s.vx = 0; s.vy = 0; s.moving = false;
      }
    }
    setStoneAudio(speedOf(stone), state.sweeping);
    if (!anyMoving(state.stones)) afterStoneStops();
  } else if (state.mode !== 'sliding') {
    state.sweeping = false;
  }

  // Broadcast camera: ease into the house as a stone arrives there.
  const camTarget = state.mode === 'sliding' && state.delivered && state.delivered.x > 620
    ? { scale: 1.32, x: 880, y: SHEET.centreY }
    : { scale: 1, x: 640, y: 380 };
  const ease = Math.min(1, dt * 2.6);
  state.cam.scale += (camTarget.scale - state.cam.scale) * ease;
  state.cam.x += (camTarget.x - state.cam.x) * ease;
  state.cam.y += (camTarget.y - state.cam.y) * ease;
  if (state.rating && performance.now() > state.rating.until && !state.frozen) state.rating = null;
  updateParticles(dt);
  state.shake = Math.max(0, state.shake - dt * 26);
  drawScene(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__auroraHouse = state;   // playtest hook: live match state

// ---------- screenshot staging (?shot=cover|aim|house|cup) ----------
// Deterministic staged sheets rendered by the real game code, the same
// pattern the kit starter uses, so the entry screenshots show the game
// at its most complete: sweeping mid-shot, aiming, scoring, the cup.

function stageStone(team, x, y, id) {
  const stone = makeStone(team, id);
  stone.x = x; stone.y = y; stone.inPlay = true;
  return stone;
}

function stageMatch() {
  state.rival = RIVALS[2];
  state.end = 5; state.endsTotal = 8;
  state.score = { you: 4, rival: 3 };
  state.endScores = [{ you: 2, rival: 0 }, { you: 0, rival: 1 }, { you: 1, rival: 0 }, { you: 1, rival: 2 }];
  state.hammer = 'you';
  state.stonesLeft = { you: 2, rival: 1 };
  state.ice = { friction: RIVALS[2].friction, frost: makeFrost(3), trails: [] };
  state.stones = [
    stageStone('you', SHEET.teeX - 18, SHEET.centreY - 26, 'you-a'),
    stageStone('rival', SHEET.teeX + 44, SHEET.centreY + 30, 'rival-a'),
    stageStone('you', SHEET.teeX - 84, SHEET.centreY + 58, 'you-b'),
    stageStone('rival', SHEET.teeX - 120, SHEET.centreY - 66, 'rival-b'),
    stageStone('you', SHEET.teeX - SHEET.houseRadius - 62, SHEET.centreY - 12, 'you-guard'),
    stageStone('rival', SHEET.teeX + 96, SHEET.centreY - 84, 'rival-c'),
  ];
  state.ice.trails = [[
    { x: 300, y: 398 }, { x: 430, y: 404 }, { x: 560, y: 402 },
    { x: 690, y: 392 }, { x: 800, y: 378 }, { x: 880, y: 366 },
  ]];
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot === 'cover') {
  stageMatch();
  const flying = stageStone('you', 706, 392, 'you-flying');
  flying.moving = true; flying.vx = 240; flying.spin = 1;
  state.stones.push(flying);
  state.delivered = flying;
  state.mode = 'sliding';
  state.sweeping = true;
  state.liveTrail = [
    { x: 210, y: 384 }, { x: 320, y: 392 }, { x: 440, y: 398 }, { x: 540, y: 398 }, { x: 630, y: 394 }, { x: 706, y: 392 },
  ];
  state.broom = 0.72;
  state.surge = 68;
  state.cam = { scale: 1.22, x: 860, y: SHEET.centreY };
  state.rating = { text: 'PERFECT DRAW!', sub: '+30 AURORA SURGE', until: performance.now() + 999999 };
  state.particles = [
    { ring: true, x: 752, y: 384, life: 0.2, maxLife: 0.32, r: 34 },
    ...Array.from({ length: 18 }, (_, i) => ({
      x: 752 + Math.cos(i * 2.4) * (14 + (i % 5) * 9),
      y: 384 + Math.sin(i * 2.4) * (10 + (i % 4) * 8) - 6,
      vx: 0, vy: 0, life: 0.9, maxLife: 0.95, r: 2.6 + (i % 3),
    })),
  ];
  state.prompt = 'SWEEP! Hold mouse / S';
  state.commentary = 'Drawn with the turn — sweep it past the guard and it sits shot stone.';
  // Freeze the staged sheet mid-slide for the cover screenshot.
  state.frozen = true;
} else if (shot === 'aim') {
  stageMatch();
  state.mode = 'aim';
  state.call = SHOT_CALLS[0];
  state.mouse.y = SHEET.centreY - 58;
  state.power = 0.37;
  state.surge = 45;
  state.prompt = 'Your stone — call it.';
  state.commentary = 'DRAW: slide it into the house and sit shot stone. Weight in the green.';
  updateCallTarget(); updateAim();
} else if (shot === 'house') {
  stageMatch();
  state.mode = 'endScore';
  state.endMessage = 'You score 2 in end 5 — hammer does its work.';
  state.score = { you: 6, rival: 3 };
  state.endScores[4] = { you: 2, rival: 0 };
  state.commentary = 'Shot stone crimson, second counting — two on the board.';
} else if (shot === 'cup') {
  state.mode = 'menu';
  state.cupProgress = 2;
  state.cupWins = ['maren', 'ilya'];
  state.rival = RIVALS[2];
}
