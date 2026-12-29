// AURORA HOUSE — sheet geometry, shot calls, rival skips and venues.
// The sheet is drawn left-to-right: hack on the left, house on the right,
// so the whole sheet, both teams' stones and the score fit one screen.

export const VIEW = { width: 1280, height: 720 };

export const SHEET = {
  left: 56, right: 1224, top: 176, bottom: 584,
  centreY: 380,
  hackX: 150,
  hogX: 438,          // hog line: a stone must fully cross it to stay in play
  teeX: 1006,         // tee line through the centre of the house
  backX: 1172,        // back line: past it a stone is out
  houseRadius: 152,   // the 12-foot ring
  stoneRadius: 16,
};

export const TEAMS = {
  you:   { id: 'you',   name: 'YOU',   handle: '#d7263d', handleDark: '#8f1424', label: 'Crimson' },
  rival: { id: 'rival', name: 'RIVAL', handle: '#f4b41a', handleDark: '#a97808', label: 'Gold' },
};

// The five calls a skip can make. weight is the centre of the recommended
// zone on the weight meter (0..1); the meter itself is free — a call is a
// plan, not an autopilot.
export const SHOT_CALLS = [
  { id: 'draw',    key: '1', name: 'DRAW',    weight: 0.41, blurb: 'Slide it into the house and sit shot stone.' },
  { id: 'guard',   key: '2', name: 'GUARD',   weight: 0.30, blurb: 'Park a sentry in front of the house.' },
  { id: 'takeout', key: '3', name: 'TAKEOUT', weight: 0.80, blurb: 'Hit their stone hard and clear the house.' },
  { id: 'freeze',  key: '4', name: 'FREEZE',  weight: 0.44, blurb: 'Tap up and freeze against their shot stone.' },
  { id: 'raise',   key: '5', name: 'RAISE',   weight: 0.60, blurb: 'Drive your own guard into the rings.' },
];

export const RIVALS = [
  {
    id: 'maren', name: 'MAREN VOSS', title: 'The Fjord Wall', style: 'defensive',
    venue: 'Fjordlight Rink', ice: 'keen', friction: 50, frost: 2,
    skill: 0.62, aggression: 0.25,
    quote: '“You may have the house. You may not keep it.”',
    colours: { sky: ['#07182e', '#0d3a4a'], aurora: ['#37e6a0', '#2ea8ff'], boards: '#274b5c' },
  },
  {
    id: 'ilya', name: 'ILYA PETROV', title: 'The Harbour Hammer', style: 'hitter',
    venue: 'Harbour Works Sheet 3', ice: 'heavy', friction: 56, frost: 3,
    skill: 0.78, aggression: 0.85,
    quote: '“Guards are just stones that have not been hit yet.”',
    colours: { sky: ['#140f2e', '#3a1c4d'], aurora: ['#ff9d5c', '#ff5c8a'], boards: '#4a2c50' },
  },
  {
    id: 'sanna', name: 'SANNA HALE', title: 'The Summit Widow', style: 'precise',
    venue: 'Summit Aurora Dome', ice: 'glass', friction: 46, frost: 4,
    skill: 0.92, aggression: 0.5,
    quote: '“I have buried better skips than you on this ice.”',
    colours: { sky: ['#050d24', '#123a6b'], aurora: ['#7dffcb', '#b18cff'], boards: '#1d3a63' },
  },
];

export const MATCH = {
  ends: 8,
  stonesPerTeam: 4,       // four stones each per end, hammer throws last
  freeGuardStones: 4,     // opponent guards in the free guard zone are protected
};
