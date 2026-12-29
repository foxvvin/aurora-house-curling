// Broadcast commentary ticker: reads the sheet after every stone and
// calls it like a curling broadcast — shot stone, steals, blanks,
// hammer pressure and the free guard zone all get named.

import { SHEET } from './config.js';
import { scoreEnd } from './physics.js';

const LINES = {
  drawButton: ['Drawn right to the button — that is shot stone and then some.',
    'It bites late and settles on the pin. Beautiful weight.'],
  drawHouse: ['Into the rings and counting. The house is getting crowded.',
    'A tidy draw — now the guards matter.'],
  guard: ['A sentry posted in front of the house. Come and get it.',
    'Guard up. The draw behind it just got harder to reach.'],
  takeout: ['CRACK — granite on granite, and the house is cleared!',
    'Hit and gone. That is how you answer a shot stone.'],
  freeze: ['Frozen right against it. Try moving that without moving both.',
    'A freeze — the cruellest stone in curling to play against.'],
  raise: ['Raised in off the guard! The sentry becomes the scorer.',
    'Driven into the rings — the raise pays off.'],
  hogged: ['Hogged! It never crossed the hog line and it comes off.',
    'Too light — the sweepers could not save that one.'],
  through: ['Through the house and out the back. Too much weight.',
    'It sails through the rings. The skip winces.'],
  stealWatch: ['No hammer, and sitting shot — a steal is brewing.',
    'The hammer team is chasing this end now.'],
  blankWatch: ['An empty house late in the end — someone is playing for the blank.',
    'Nothing counting. Hammer is worth keeping.'],
  rivalDraw: ['The rival skip draws in and takes shot stone away.',
    'Answered. The house changes hands again.'],
  rivalHit: ['The rival clears the house with authority.',
    'A heavy hit from the other end — your stone is gone.'],
};

export function pickLine(kind, rng) {
  const pool = LINES[kind] || LINES.drawHouse;
  return pool[Math.floor(rng() * pool.length)];
}

// Classify what a delivered stone just did, for commentary and stats.
export function classifyShot(before, after, delivered, callId) {
  const stone = after.find((s) => s.id === delivered.id);
  if (!stone || !stone.inPlay) {
    return delivered.x < SHEET.hogX ? 'hogged' : 'through';
  }
  const foe = delivered.team === 'you' ? 'rival' : 'you';
  const foeBefore = before.filter((s) => s.inPlay && s.team === foe
    && Math.hypot(s.x - SHEET.teeX, s.y - SHEET.centreY) <= SHEET.houseRadius + 16).length;
  const foeAfter = after.filter((s) => s.inPlay && s.team === foe
    && Math.hypot(s.x - SHEET.teeX, s.y - SHEET.centreY) <= SHEET.houseRadius + 16).length;
  const d = Math.hypot(stone.x - SHEET.teeX, stone.y - SHEET.centreY);
  if (foeAfter < foeBefore && callId === 'takeout') return 'takeout';
  if (callId === 'freeze' && d <= SHEET.houseRadius) return 'freeze';
  if (callId === 'raise' && d <= SHEET.houseRadius) return 'raise';
  if (callId === 'guard' && d > SHEET.houseRadius) return 'guard';
  if (d < 34) return 'drawButton';
  if (d <= SHEET.houseRadius) return 'drawHouse';
  return 'guard';
}

export function endSummary(result, hammerTeam, endNumber, endsTotal) {
  if (!result.team) return `End ${endNumber} blanked — hammer stays put.`;
  const who = result.team === 'you' ? 'You score' : 'Rival scores';
  const steal = result.team !== hammerTeam ? ' — a STEAL without hammer!' : '';
  const late = endNumber >= endsTotal - 1 && result.points >= 3 ? ' That may be the match.' : '';
  return `${who} ${result.points} in end ${endNumber}${steal}.${late}`;
}

export function sheetCall(stones, hammerTeam, stonesLeftTotal) {
  const result = scoreEnd(stones);
  if (!result.team && stonesLeftTotal <= 2) return pickLine('blankWatch', Math.random);
  if (result.team && result.team !== hammerTeam && stonesLeftTotal <= 3) {
    return pickLine('stealWatch', Math.random);
  }
  return null;
}
