// The rival skip: imagines candidate shots with the real physics,
// scores the sheet each one leaves behind, and plays the best it can
// see — with execution noise set by the rival's skill, so Maren misses
// lines that Sanna makes. Personality shifts what it values: the
// Harbour Hammer pays extra for takeouts, the Fjord Wall for guards.

import { SHEET } from './config.js';
import { simulateShot, scoreEnd, inFreeGuardZone } from './physics.js';

// Value of a resting sheet for `team`: points it would score now,
// shot-stone control, guards standing, opponent stones cleared.
export function evaluateSheet(stones, team, rival) {
  const foe = team === 'you' ? 'rival' : 'you';
  const result = scoreEnd(stones);
  let value = 0;
  if (result.team === team) value += 3 + result.points * 2.2;
  if (result.team === foe) value -= 3 + result.points * 2.2;
  for (const stone of stones) {
    if (!stone.inPlay) continue;
    const d = Math.hypot(stone.x - SHEET.teeX, stone.y - SHEET.centreY);
    if (stone.team === team) {
      if (d <= SHEET.houseRadius) value += 1.6 - d / SHEET.houseRadius;
      else if (inFreeGuardZone(stone)) value += rival.style === 'defensive' ? 0.9 : 0.55;
    } else if (d <= SHEET.houseRadius) {
      value -= 1.2 - (d / SHEET.houseRadius) * 0.6;
    }
  }
  return value;
}

function candidateShots(stones, team, rival, stonesLeft, hasHammer) {
  const foe = team === 'you' ? 'rival' : 'you';
  const shots = [];
  const foeInHouse = stones.filter((s) => s.inPlay && s.team === foe
    && Math.hypot(s.x - SHEET.teeX, s.y - SHEET.centreY) <= SHEET.houseRadius + 16);
  const ownGuards = stones.filter((s) => s.inPlay && s.team === team && inFreeGuardZone(s));

  // Draws to spots around the button, both turns.
  for (const [tx, ty] of [[0, 0], [-46, -40], [-46, 40], [30, -64], [30, 64], [-88, 0]]) {
    for (const spin of [1, -1]) shots.push(aimAt(tx, ty, spin, 'draw'));
  }
  // Guards in front of the house.
  for (const gy of [-70, 0, 70]) for (const spin of [1, -1]) {
    shots.push({ kind: 'guard', angle: Math.atan2(SHEET.centreY + gy - SHEET.centreY, 760), spin, speedFactor: 0.86 });
  }
  // Takeouts on every opponent stone in the house, hit-and-roll angles.
  for (const target of foeInHouse) {
    for (const roll of [-0.02, 0, 0.02]) {
      shots.push({
        kind: 'takeout', spin: roll >= 0 ? 1 : -1, speedFactor: 1.62,
        angle: Math.atan2(target.y - SHEET.centreY, target.x - SHEET.hackX) + roll,
        target,
      });
    }
    // Freeze against it.
    shots.push({
      kind: 'freeze', spin: 1, speedFactor: 1.04,
      angle: Math.atan2(target.y - SHEET.centreY, target.x - 34 - SHEET.hackX),
      target,
    });
  }
  // Raise own guards in.
  for (const guard of ownGuards) {
    shots.push({
      kind: 'raise', spin: 1, speedFactor: 1.28,
      angle: Math.atan2(guard.y - SHEET.centreY, guard.x - SHEET.hackX),
      target: guard,
    });
  }
  // Last stone with hammer and already scoring: peel to blank the end
  // and keep hammer is a real skip's option — value it via simulation.
  if (hasHammer && stonesLeft === 1) {
    shots.push({ kind: 'peel', spin: 1, speedFactor: 1.8, angle: 0 });
  }
  return shots;
}

function aimAt(offsetX, offsetY, spin, kind) {
  // Aim wide of the target; the curl brings it back. The preview in
  // simulateShot decides whether the guess was any good.
  const tx = SHEET.teeX + offsetX, ty = SHEET.centreY + offsetY;
  return {
    kind, spin, speedFactor: 1.0,
    angle: Math.atan2(ty - spin * 46 - SHEET.centreY, tx - SHEET.hackX),
  };
}

// Base delivery speed that reaches the tee on this ice, from friction.
export function drawSpeed(ice) {
  const distance = SHEET.teeX - SHEET.hackX;
  return Math.sqrt(2 * ice.friction * distance) * 1.02;
}

export function chooseAiShot(state, rival, rng) {
  const team = 'rival';
  const base = drawSpeed(state.ice);
  const candidates = candidateShots(state.stones, team, rival, state.rivalStonesLeft, state.hammer === team);
  let best = null;
  for (const shot of candidates) {
    const speed = base * shot.speedFactor;
    const after = simulateShot(state.stones, { ...shot, team, id: 'ai-look', speed }, state.ice);
    let value = evaluateSheet(after, team, rival);
    if (shot.kind === 'takeout') value += rival.aggression * 0.7;
    if (shot.kind === 'guard' && rival.style === 'defensive') value += 0.5;
    value += rng() * (1 - rival.skill) * 1.4;   // weaker skips misread the sheet
    if (!best || value > best.value) best = { ...shot, speed, value };
  }
  // Execution noise: angle and weight wobble inversely with skill.
  const wobble = 1 - rival.skill;
  best.angle += (rng() - 0.5) * 0.016 * wobble * 2.2;
  best.speed *= 1 + (rng() - 0.5) * 0.07 * wobble * 2;
  best.sweep = rng() < 0.75;
  return best;
}
