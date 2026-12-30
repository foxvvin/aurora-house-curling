// Stone physics: friction, curl from rotation, sweeping, collisions.
// A stone is {x, y, vx, vy, spin, team, id, moving, trail[]}. spin is the
// turn put on the handle: +1 curls one way, -1 the other, and the curl
// grows as the stone slows — the late bend that makes a draw bite.

import { SHEET } from './config.js';

export const RESTITUTION = 0.92;

export function makeStone(team, id) {
  return {
    team, id, x: SHEET.hackX, y: SHEET.centreY, vx: 0, vy: 0,
    spin: 1, moving: false, inPlay: true, swept: 0, trail: [],
  };
}

export function speedOf(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

// One physics step for every stone on the sheet. `ice` carries the venue
// friction, frost patches (slow spots) and whether the delivered stone is
// being swept this frame. Returns collision events for sound/commentary.
export function stepStones(stones, dt, ice, sweptId = null) {
  const events = [];
  for (const stone of stones) {
    if (!stone.inPlay) continue;
    const speed = speedOf(stone);
    if (speed < 2.5) { stone.vx = 0; stone.vy = 0; stone.moving = false; continue; }
    stone.moving = true;
    const ux = stone.vx / speed, uy = stone.vy / speed;

    // Curl: lateral acceleration from rotation, stronger as the stone dies.
    // Sweeping polishes the ice: less friction and a straighter line.
    const sweeping = stone.id === sweptId;
    let friction = ice.friction;
    let curl = stone.spin * 1500 / (speed + 90);
    if (sweeping) {
      // Broom power fades as the sweepers tire: pulse the brush to keep
      // full polish, hold it down and the effect melts away.
      const power = ice.sweepPower ?? 1;
      friction *= 1 - 0.20 * power; curl *= 1 - 0.48 * power; stone.swept += dt;
    }
    for (const patch of ice.frost) {
      const dx = (stone.x - patch.x) / patch.rx, dy = (stone.y - patch.y) / patch.ry;
      if (dx * dx + dy * dy < 1) friction *= 1.55;
    }
    if (onBrushTrail(stone, ice.trails)) friction *= 0.88;

    const newSpeed = Math.max(0, speed - friction * dt);
    stone.vx = ux * newSpeed + (-uy) * curl * dt;
    stone.vy = uy * newSpeed + (ux) * curl * dt;
    stone.x += stone.vx * dt;
    stone.y += stone.vy * dt;
    if (speedOf(stone) < 2.5) { stone.vx = 0; stone.vy = 0; stone.moving = false; }
  }

  // Stone-on-stone: equal masses, near-elastic, momentum mostly transfers.
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i], b = stones[j];
      if (!a.inPlay || !b.inPlay) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy), min = SHEET.stoneRadius * 2;
      if (dist === 0 || dist >= min) continue;
      const nx = dx / dist, ny = dy / dist, overlap = (min - dist) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel <= 0) continue;
      const impulse = rel * (1 + RESTITUTION) / 2;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      a.moving = speedOf(a) >= 2.5; b.moving = speedOf(b) >= 2.5;
      events.push({ type: 'hit', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, power: rel, a, b });
    }
  }
  return events;
}

function onBrushTrail(stone, trails) {
  for (const trail of trails) {
    for (let i = 0; i < trail.length; i += 3) {
      const dx = stone.x - trail[i].x, dy = stone.y - trail[i].y;
      if (dx * dx + dy * dy < 900) return true;
    }
  }
  return false;
}

// Stones that finish out of bounds leave play: past the back line, off the
// side, or hogged (stopped before fully crossing the hog line).
export function settleOutOfPlay(stones, deliveredId) {
  const removed = [];
  for (const stone of stones) {
    if (!stone.inPlay || stone.moving) continue;
    const out = stone.x - SHEET.stoneRadius > SHEET.backX
      || stone.y < SHEET.top + 6 || stone.y > SHEET.bottom - 6
      || (stone.id === deliveredId && stone.x + SHEET.stoneRadius < SHEET.hogX && stone.x > SHEET.hackX + 40);
    if (out) { stone.inPlay = false; removed.push(stone); }
  }
  return removed;
}

export function anyMoving(stones) {
  return stones.some((s) => s.inPlay && s.moving);
}

// Dry-run a delivery on copies of the stones — the AI skip's imagination
// and the aim preview both use this. Returns final copies.
export function simulateShot(stones, shot, ice) {
  const copies = stones.map((s) => ({ ...s, trail: [] }));
  const delivered = makeStone(shot.team, shot.id);
  delivered.x = SHEET.hackX + 26; delivered.y = SHEET.centreY;
  delivered.vx = Math.cos(shot.angle) * shot.speed;
  delivered.vy = Math.sin(shot.angle) * shot.speed;
  delivered.spin = shot.spin; delivered.moving = true;
  copies.push(delivered);
  const simIce = { friction: ice.friction, frost: ice.frost, trails: [] };
  for (let t = 0; t < 60 * 14; t++) {
    stepStones(copies, 1 / 60, simIce, shot.sweep ? delivered.id : null);
    if (!anyMoving(copies)) break;
  }
  settleOutOfPlay(copies, delivered.id);
  return copies;
}

// How an end scores from a set of resting stones: the team with the
// closest stone in the house counts every stone nearer than the
// opponent's best. Returns {team, points, shotStone} or a blank end.
export function scoreEnd(stones) {
  const inHouse = stones.filter((s) => s.inPlay
    && Math.hypot(s.x - SHEET.teeX, s.y - SHEET.centreY) <= SHEET.houseRadius + SHEET.stoneRadius);
  if (!inHouse.length) return { team: null, points: 0, shotStone: null };
  const ranked = inHouse
    .map((s) => ({ stone: s, d: Math.hypot(s.x - SHEET.teeX, s.y - SHEET.centreY) }))
    .sort((a, b) => a.d - b.d);
  const winner = ranked[0].stone.team;
  let points = 0;
  for (const entry of ranked) {
    if (entry.stone.team !== winner) break;
    points++;
  }
  return { team: winner, points, shotStone: ranked[0].stone };
}

export function inFreeGuardZone(stone) {
  const inHouse = Math.hypot(stone.x - SHEET.teeX, stone.y - SHEET.centreY)
    <= SHEET.houseRadius + SHEET.stoneRadius;
  return stone.inPlay && !inHouse && stone.x > SHEET.hogX && stone.x < SHEET.teeX;
}
