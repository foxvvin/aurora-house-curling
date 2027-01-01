// Rendering: the whole sheet from above, aurora sky over the boards,
// broadcast HUD with end / hammer / score, a house magnifier inset,
// and the menu, cup and end-of-end overlays. Everything is canvas
// vector art — no image assets — so the screenshots are the game.

import { VIEW, SHEET, TEAMS, SHOT_CALLS, RIVALS } from './config.js';
import { scoreEnd } from './physics.js';

const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';

export function drawScene(ctx, state, time) {
  ctx.save();
  if (state.shake > 0.2) {
    ctx.translate(Math.sin(time / 31) * state.shake, Math.cos(time / 27) * state.shake * 0.7);
  }
  drawSky(ctx, state, time);
  ctx.save();
  const cam = state.cam || { scale: 1, x: 640, y: 380 };
  ctx.translate(640, 380); ctx.scale(cam.scale, cam.scale); ctx.translate(-cam.x, -cam.y);
  drawSheet(ctx, state);
  drawTrails(ctx, state);
  if (state.mode === 'aim' || state.mode === 'charging') drawAimPreview(ctx, state);
  drawStones(ctx, state, time);
  if (state.mode === 'sliding') drawSweepers(ctx, state, time);
  drawParticles(ctx, state);
  ctx.restore();
  drawSnow(ctx, time);
  if (state.mode !== 'menu' && state.mode !== 'cup') {
    drawHud(ctx, state);
    drawHouseInset(ctx, state);
    drawBottomBar(ctx, state, time);
  }
  if (state.mode === 'menu' || state.mode === 'cup') drawMenu(ctx, state, time);
  if (state.rating) drawRating(ctx, state, time);
  if (state.mode === 'endScore') drawEndOverlay(ctx, state);
  if (state.mode === 'matchEnd') drawMatchOverlay(ctx, state);
  ctx.restore();
}

// Ice-chip spray and impact rings from granite collisions.
function drawParticles(ctx, state) {
  for (const p of state.particles || []) {
    const a = Math.max(0, p.life / p.maxLife);
    if (p.ring) {
      ctx.strokeStyle = `rgba(255,255,255,${0.75 * a})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.fillStyle = `rgba(240,250,255,${0.9 * a})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// Live counting: which stones score if the end stopped right now,
// numbered nearest-first like a broadcast graphic.
export function countingStones(state) {
  const result = scoreEnd(state.stones);
  if (!result.team) return { team: null, points: 0, ranked: [] };
  const ranked = state.stones
    .filter((st) => st.inPlay
      && Math.hypot(st.x - SHEET.teeX, st.y - SHEET.centreY) <= SHEET.houseRadius + SHEET.stoneRadius)
    .map((st) => ({ stone: st, d: Math.hypot(st.x - SHEET.teeX, st.y - SHEET.centreY) }))
    .sort((a, b) => a.d - b.d);
  const counting = [];
  for (const entry of ranked) {
    if (entry.stone.team !== result.team) break;
    counting.push(entry.stone);
  }
  return { team: result.team, points: result.points, ranked: counting };
}

function drawSky(ctx, state, time) {
  const colours = state.rival.colours;
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, colours.sky[0]); grad.addColorStop(0.35, colours.sky[1]);
  grad.addColorStop(1, '#0a1626');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Aurora ribbons drifting over the rink roofline.
  for (let band = 0; band < 3; band++) {
    ctx.beginPath();
    for (let x = 0; x <= VIEW.width; x += 16) {
      const y = 34 + band * 26 + Math.sin(x / 210 + time / 2600 + band * 1.7) * 17
        + Math.sin(x / 74 - time / 1700) * 5;
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.strokeStyle = hexA(colours.aurora[band % 2], 0.34 - band * 0.08);
    ctx.lineWidth = 15 - band * 3.5; ctx.lineCap = 'round'; ctx.stroke();
  }
  // Stars.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 90; i++) {
    const x = (i * 173) % VIEW.width, y = (i * 61) % 150;
    ctx.globalAlpha = 0.25 + ((i * 37) % 10) / 16;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;

  // Aurora curtains: vertical light veils hanging over the roofline.
  for (let band = 0; band < 2; band++) {
    for (let x = 0; x < VIEW.width; x += 22) {
      const sway = Math.sin(x / 190 + time / 2400 + band * 2.1) * 26;
      const top = 6 + band * 34 + Math.sin(x / 150 + time / 3000) * 10;
      const len = 92 + Math.sin(x / 97 - time / 1900 + band) * 30;
      const g = ctx.createLinearGradient(0, top, 0, top + len);
      g.addColorStop(0, hexA(colours.aurora[band % 2], 0.30));
      g.addColorStop(1, hexA(colours.aurora[(band + 1) % 2], 0));
      ctx.fillStyle = g;
      ctx.fillRect(x + sway * 0.3, top, 15, len);
    }
  }
  // Mountain ridge and pine silhouettes behind the rink.
  ctx.fillStyle = 'rgba(8,22,40,0.85)';
  ctx.beginPath(); ctx.moveTo(0, 168);
  for (let x = 0; x <= VIEW.width; x += 80) {
    ctx.lineTo(x + 40, 108 + ((x * 7) % 53));
    ctx.lineTo(x + 80, 168);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(5,16,30,0.95)';
  for (let x = 14; x < VIEW.width; x += 46) {
    const h = 30 + ((x * 13) % 22);
    ctx.beginPath();
    ctx.moveTo(x, 172 - h); ctx.lineTo(x - 9, 172); ctx.lineTo(x + 9, 172);
    ctx.closePath(); ctx.fill();
  }
  // Crowd silhouettes behind the boards, top and bottom.
  ctx.fillStyle = 'rgba(6,14,26,0.88)';
  for (let x = 8; x < VIEW.width; x += 26) {
    const bob = Math.sin(time / 480 + x / 40) * 2;
    ctx.beginPath(); ctx.arc(x, 158 + bob, 8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 13, 700 - bob, 8, 0, Math.PI * 2); ctx.fill();
  }
}

function drawSheet(ctx, state) {
  const { left, right, top, bottom, centreY, teeX } = SHEET;
  // Boards and advertising hoardings.
  ctx.fillStyle = state.rival.colours.boards;
  roundRect(ctx, left - 16, top - 22, right - left + 32, bottom - top + 44, 18); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = `700 15px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillText(`AURORA HOUSE  ·  ${state.rival.venue.toUpperCase()}  ·  ICE: ${state.rival.ice.toUpperCase()}`,
    VIEW.width / 2, top - 6);

  // Ice with a cold gradient and pebbled sheen.
  const ice = ctx.createLinearGradient(left, top, right, bottom);
  ice.addColorStop(0, '#dceef7'); ice.addColorStop(0.55, '#c3dfef'); ice.addColorStop(1, '#e8f4fa');
  ctx.fillStyle = ice;
  roundRect(ctx, left, top, right - left, bottom - top, 10); ctx.fill();
  ctx.save();
  roundRect(ctx, left, top, right - left, bottom - top, 10); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 420; i++) {
    const x = left + ((i * 389) % (right - left)), y = top + ((i * 211) % (bottom - top));
    ctx.fillRect(x, y, 2.4, 1.4);
  }
  // Frost patches: pale rough spots that slow a stone.
  for (const patch of state.ice.frost) {
    const g = ctx.createRadialGradient(patch.x, patch.y, 4, patch.x, patch.y, patch.rx);
    g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(patch.x, patch.y, patch.rx, patch.ry, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Diagonal broadcast sheen sweeping the ice.
  const sheen = ctx.createLinearGradient(left, top, right, bottom);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.42, 'rgba(255,255,255,0.20)');
  sheen.addColorStop(0.58, 'rgba(125,211,252,0.10)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(left, top, right - left, bottom - top);
  ctx.restore();

  // Centre-ice emblem and side lines, so the long sheet reads as a rink.
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = '#2b6cb0';
  ctx.font = `900 64px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillText('AURORA', 560, centreY - 96);
  ctx.font = `900 30px ${FONT}`;
  ctx.fillText('H O U S E', 560, centreY + 128);
  ctx.restore();
  ctx.strokeStyle = 'rgba(38,92,140,0.35)'; ctx.lineWidth = 3;
  line(ctx, left + 8, top + 34, right - 8, top + 34);
  line(ctx, left + 8, bottom - 34, right - 8, bottom - 34);

  // Sheet markings: centre line, hog line, tee line, back line, hack.
  ctx.strokeStyle = 'rgba(38,92,140,0.55)'; ctx.lineWidth = 3;
  line(ctx, left + 8, centreY, right - 8, centreY);
  ctx.strokeStyle = 'rgba(215,38,61,0.8)'; ctx.lineWidth = 6;
  line(ctx, SHEET.hogX, top + 6, SHEET.hogX, bottom - 6);
  ctx.strokeStyle = 'rgba(38,92,140,0.75)'; ctx.lineWidth = 4;
  line(ctx, teeX, top + 6, teeX, bottom - 6);
  line(ctx, SHEET.backX, top + 6, SHEET.backX, bottom - 6);
  ctx.fillStyle = '#5b3a1e';
  roundRect(ctx, SHEET.hackX - 26, centreY - 30, 12, 60, 4); ctx.fill();
  ctx.fillStyle = 'rgba(20,50,80,0.75)';
  ctx.font = `700 13px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillText('HOG LINE', SHEET.hogX, bottom - 14);
  ctx.fillText('BACK LINE', SHEET.backX, top + 24);

  drawHouseRings(ctx, teeX, centreY, SHEET.houseRadius);
}

export function drawHouseRings(ctx, cx, cy, radius) {
  const rings = [
    [radius, '#2b6cb0'], [radius * 0.66, '#f4f9fc'],
    [radius * 0.34, '#d7263d'], [radius * 0.12, '#f4f9fc'],
  ];
  for (const [r, colour] of rings) {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = colour; ctx.fill();
    ctx.strokeStyle = 'rgba(20,50,80,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#123a5c'; ctx.fill();
}

// Polished brush trails: the swept path stays shinier than the pebble.
function drawTrails(ctx, state) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const trail of state.ice.trails) {
    if (trail.length < 2) continue;
    ctx.beginPath();
    trail.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 19; ctx.stroke();
    ctx.strokeStyle = 'rgba(140,200,235,0.5)'; ctx.lineWidth = 3; ctx.stroke();
  }
  if (state.liveTrail && state.liveTrail.length > 1) {
    ctx.beginPath();
    state.liveTrail.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = state.sweeping ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.6)';
    ctx.lineWidth = state.sweeping ? 23 : 16; ctx.stroke();
  }
}

function drawAimPreview(ctx, state) {
  // Dotted predicted line with the curl bent in, plus the skip's broom
  // target where the call wants the stone to finish.
  const points = state.aimPreview || [];
  ctx.fillStyle = 'rgba(18,58,92,0.8)';
  points.forEach((p, i) => {
    if (i % 2) return;
    ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fill();
  });
  const target = state.callTarget;
  if (target) {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(target.x, target.y, 24, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#d7263d'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(target.x, target.y, 24, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(target.x, target.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#d7263d'; ctx.fill();
    ctx.font = `900 16px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(5,16,30,0.85)';
    roundRect(ctx, target.x - 42, target.y - 58, 84, 24, 8); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(state.call.name, target.x, target.y - 41);
  }
  // Ghost stone: where this line finishes at the call's weight.
  if (state.aimGhost) {
    ctx.save(); ctx.globalAlpha = 0.5;
    drawStone(ctx, { x: state.aimGhost.x, y: state.aimGhost.y, team: 'you' }, 0);
    ctx.restore();
    ctx.strokeStyle = 'rgba(215,38,61,0.85)'; ctx.lineWidth = 2.4;
    ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.arc(state.aimGhost.x, state.aimGhost.y, 21, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  // Curler in the hack, stone in hand.
  drawCurler(ctx, SHEET.hackX - 6, SHEET.centreY, TEAMS.you, 0);
  drawStone(ctx, { x: SHEET.hackX + 26, y: SHEET.centreY, team: 'you' }, 0);
}

export function drawStone(ctx, stone, time) {
  const r = SHEET.stoneRadius;
  ctx.beginPath(); ctx.ellipse(stone.x + 3, stone.y + 5, r, r * 0.82, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(20,50,80,0.28)'; ctx.fill();
  const body = ctx.createRadialGradient(stone.x - 6, stone.y - 7, 3, stone.x, stone.y, r);
  body.addColorStop(0, '#fdfefe'); body.addColorStop(0.55, '#cfdbe4'); body.addColorStop(1, '#8fa5b5');
  ctx.beginPath(); ctx.arc(stone.x, stone.y, r, 0, Math.PI * 2);
  ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = 'rgba(40,70,100,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  // Granite speckle and the coloured handle, turning as it slides.
  ctx.fillStyle = 'rgba(90,115,135,0.7)';
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + (stone.id ? String(stone.id).length : 0);
    ctx.fillRect(stone.x + Math.cos(a) * r * 0.62, stone.y + Math.sin(a) * r * 0.62, 2.4, 2.4);
  }
  ctx.beginPath(); ctx.ellipse(stone.x - 6, stone.y - 8, 7, 4, -0.6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
  const team = TEAMS[stone.team];
  const turn = stone.moving ? time / 320 * (stone.spin || 1) : 0.6;
  ctx.save(); ctx.translate(stone.x, stone.y); ctx.rotate(turn);
  ctx.fillStyle = team.handleDark;
  roundRect(ctx, -11, -4.5, 22, 9, 4.5); ctx.fill();
  ctx.fillStyle = team.handle;
  roundRect(ctx, -11, -4.5, 22, 5.5, 3); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
  ctx.fillStyle = '#f7fafc'; ctx.fill();
  ctx.restore();
}

function drawStones(ctx, state, time) {
  for (const stone of state.stones) {
    if (!stone.inPlay) continue;
    // Motion streak behind a travelling stone.
    const speed = Math.hypot(stone.vx || 0, stone.vy || 0);
    if (speed > 90) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 9; ctx.lineCap = 'round';
      line(ctx, stone.x - stone.vx * 0.16, stone.y - stone.vy * 0.16, stone.x, stone.y);
    }
    drawStone(ctx, stone, time);
  }
  // Numbered badges on the stones currently counting.
  const counting = countingStones(state);
  counting.ranked.forEach((stone, i) => {
    const pulse = i === 0 ? 1 + Math.sin(time / 240) * 0.14 : 1;
    ctx.beginPath(); ctx.arc(stone.x + 15, stone.y - 15, 10 * pulse, 0, Math.PI * 2);
    ctx.fillStyle = TEAMS[stone.team].handle; ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = `900 12px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), stone.x + 15, stone.y - 11);
  });
}

function drawCurler(ctx, x, y, team, lean) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(lean);
  ctx.fillStyle = 'rgba(20,50,80,0.3)';
  ctx.beginPath(); ctx.ellipse(2, 16, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1d3557';
  roundRect(ctx, -8, -6, 17, 24, 7); ctx.fill();           // legs / slider
  ctx.fillStyle = team.handle;
  roundRect(ctx, -10, -26, 21, 24, 8); ctx.fill();          // jacket
  ctx.beginPath(); ctx.arc(0, -33, 9, 0, Math.PI * 2);      // head
  ctx.fillStyle = '#f2c9a0'; ctx.fill();
  ctx.fillStyle = team.handleDark;
  ctx.beginPath(); ctx.arc(0, -36, 9.5, Math.PI, Math.PI * 2); ctx.fill(); // hat
  ctx.restore();
}

// Two sweepers flanking the delivered stone, brushes scrubbing — the
// brush trail behind them is the tell that sweeping is happening.
function drawSweepers(ctx, state, time) {
  const stone = state.delivered;
  if (!stone || !stone.inPlay) return;
  const team = TEAMS[stone.team];
  for (const side of [-1, 1]) {
    const scrub = state.sweeping ? Math.sin(time / 55 + side) * 9 : 0;
    const x = stone.x + 54 + scrub, y = stone.y + side * 42;
    drawCurler(ctx, x - 14, y, team, 0.25);
    ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    line(ctx, x - 8, y - 8, stone.x + 26, stone.y + side * 12);
    ctx.fillStyle = state.sweeping ? '#ffd166' : '#c9a227';
    roundRect(ctx, stone.x + 16, stone.y + side * 12 - 6, 22, 12, 4); ctx.fill();
  }
  if (state.sweeping) {
    ctx.font = `900 22px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillStyle = '#123a5c';
    ctx.fillText('SWEEP!', stone.x, stone.y - 62);
  }
}

// Broadcast HUD: end, hammer and score are always on screen, with the
// ends scoreboard, stones remaining and whose turn it is.
function drawHud(ctx, state) {
  ctx.fillStyle = 'rgba(5,16,30,0.82)';
  roundRect(ctx, 18, 14, VIEW.width - 36, 104, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(125,211,252,0.5)'; ctx.lineWidth = 2;
  roundRect(ctx, 18, 14, VIEW.width - 36, 104, 16); ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#7dd3fc'; ctx.font = `800 17px ${FONT}`;
  ctx.fillText('AURORA HOUSE', 40, 44);
  ctx.fillStyle = '#ffffff'; ctx.font = `900 34px ${FONT}`;
  ctx.fillText(`END ${state.end} / ${state.endsTotal}`, 40, 86);
  const hammerName = state.hammer === 'you' ? 'YOU' : state.rival.name;
  ctx.fillStyle = '#ffd166'; ctx.font = `800 19px ${FONT}`;
  drawHammerIcon(ctx, 268, 74);
  ctx.fillText(`HAMMER: ${hammerName}`, 292, 82);

  // Score, centre.
  ctx.textAlign = 'center';
  ctx.font = `800 17px ${FONT}`; ctx.fillStyle = TEAMS.you.handle;
  ctx.fillText('YOU', 548, 44);
  ctx.fillStyle = TEAMS.rival.handle;
  ctx.fillText(state.rival.name, 732, 44);
  ctx.fillStyle = '#ffffff'; ctx.font = `900 46px ${FONT}`;
  ctx.fillText(`${state.score.you} — ${state.score.rival}`, 640, 88);

  // Ends scoreboard, right.
  const sx = 856, sy = 30, cell = 40;
  ctx.font = `700 14px ${FONT}`; ctx.fillStyle = '#9fc7e8';
  for (let e = 0; e < state.endsTotal; e++) {
    ctx.fillText(String(e + 1), sx + e * cell + cell / 2, sy + 12);
    const row = state.endScores[e];
    ctx.fillStyle = row && row.you ? '#ffffff' : 'rgba(255,255,255,0.45)';
    ctx.fillText(row ? String(row.you) : '·', sx + e * cell + cell / 2, sy + 38);
    ctx.fillStyle = row && row.rival ? '#ffffff' : 'rgba(255,255,255,0.45)';
    ctx.fillText(row ? String(row.rival) : '·', sx + e * cell + cell / 2, sy + 64);
    ctx.fillStyle = '#9fc7e8';
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1;
  line(ctx, sx, sy + 20, sx + state.endsTotal * cell, sy + 20);
  line(ctx, sx, sy + 46, sx + state.endsTotal * cell, sy + 46);

  // Live shot chip: who is counting, and how many.
  const counting = countingStones(state);
  if (counting.team) {
    const label = counting.team === 'you' ? `SHOT: YOU +${counting.points}` : `SHOT: ${state.rival.name} +${counting.points}`;
    ctx.font = `900 15px ${FONT}`;
    const w = ctx.measureText(label).width + 26;
    ctx.fillStyle = TEAMS[counting.team].handle;
    roundRect(ctx, 268, 92, w, 24, 12); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
    ctx.fillText(label, 268 + w / 2, 109);
  }

  // Stones remaining pips under the score.
  drawStonePips(ctx, 486, 112, state.stonesLeft.you, TEAMS.you);
  drawStonePips(ctx, 716, 112, state.stonesLeft.rival, TEAMS.rival);
}

function drawStonePips(ctx, x, y, count, team) {
  for (let i = 0; i < 4; i++) {
    ctx.beginPath(); ctx.arc(x + i * 22, y - 5, 8, 0, Math.PI * 2);
    ctx.fillStyle = i < count ? team.handle : 'rgba(255,255,255,0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
}

function drawHammerIcon(ctx, x, y) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.6);
  ctx.fillStyle = '#c98a3d'; roundRect(ctx, -3, -2, 6, 24, 3); ctx.fill();
  ctx.fillStyle = '#e8eef4'; roundRect(ctx, -13, -13, 26, 12, 3); ctx.fill();
  ctx.restore();
}

// Broadcast house magnifier: the rings enlarged, bottom-right, so shot
// stone is readable even while the full sheet is on screen.
function drawHouseInset(ctx, state) {
  if (state.mode === 'menu' || state.mode === 'cup') return;
  const cx = 1146, cy = 646, r = 47;
  ctx.beginPath(); ctx.arc(cx, cy, r + 9, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(5,16,30,0.85)'; ctx.fill();
  ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 3; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r + 4, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#dceef7'; ctx.fillRect(cx - r - 6, cy - r - 6, (r + 6) * 2, (r + 6) * 2);
  drawHouseRings(ctx, cx, cy, r);
  const scale = r / SHEET.houseRadius;
  for (const stone of state.stones) {
    if (!stone.inPlay) continue;
    const dx = (stone.x - SHEET.teeX) * scale, dy = (stone.y - SHEET.centreY) * scale;
    if (Math.hypot(dx, dy) > r + 10) continue;
    ctx.beginPath(); ctx.arc(cx + dx, cy + dy, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#eef4f8'; ctx.fill();
    ctx.strokeStyle = TEAMS[stone.team].handle; ctx.lineWidth = 3.4; ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#bfe3ff'; ctx.font = `800 12px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillText('HOUSE CAM', cx, cy + r + 22);
}

// Bottom bar: shot calls, weight meter, turn prompt, commentary ticker.
function drawBottomBar(ctx, state, time) {
  if (state.mode === 'menu' || state.mode === 'cup') return;
  ctx.fillStyle = 'rgba(5,16,30,0.82)';
  roundRect(ctx, 18, 600, 1050, 104, 16); ctx.fill();

  // Shot call chips.
  SHOT_CALLS.forEach((call, i) => {
    const x = 36 + i * 128, y = 614, active = state.call.id === call.id;
    ctx.fillStyle = active ? '#d7263d' : 'rgba(255,255,255,0.12)';
    roundRect(ctx, x, y, 118, 40, 10); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = `900 17px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillText(`${call.key} ${call.name}`, x + 59, y + 26);
  });

  // Weight meter with the call's recommended zone lit.
  const mx = 36, my = 676, mw = 620, mh = 16;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, mx, my, mw, mh, 9); ctx.fill();
  const zoneX = mx + (state.call.weight - 0.055) * mw;
  ctx.fillStyle = 'rgba(55,230,160,0.75)';
  roundRect(ctx, zoneX, my, 0.11 * mw, mh, 9); ctx.fill();
  if (state.power > 0) {
    const grad = ctx.createLinearGradient(mx, 0, mx + mw, 0);
    grad.addColorStop(0, '#37e6a0'); grad.addColorStop(0.6, '#ffd166'); grad.addColorStop(1, '#d7263d');
    ctx.fillStyle = grad;
    roundRect(ctx, mx, my, Math.max(12, state.power * mw), mh, 9); ctx.fill();
  }
  ctx.fillStyle = '#bfe3ff'; ctx.font = `800 14px ${FONT}`; ctx.textAlign = 'left';
  ctx.fillText('WEIGHT', mx, my - 6);
  ctx.textAlign = 'right';
  ctx.fillText(state.spin > 0 ? 'TURN: IN-TURN (Q/E)' : 'TURN: OUT-TURN (Q/E)', mx + mw, my - 6);

  // Broom stamina: pulse the brush, do not just hold it down.
  const bx = 690, by = 612, bw = 150;
  ctx.fillStyle = '#bfe3ff'; ctx.font = `800 12px ${FONT}`; ctx.textAlign = 'left';
  ctx.fillText('BROOM', bx, by - 4);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, bx + 52, by - 13, bw, 11, 6); ctx.fill();
  const broom = state.broom ?? 1;
  ctx.fillStyle = broom > 0.45 ? '#37e6a0' : broom > 0.25 ? '#ffd166' : '#d7263d';
  roundRect(ctx, bx + 52, by - 13, Math.max(8, broom * bw), 11, 6); ctx.fill();

  // Aurora Surge: charged by made shots, spent with F on a perfect sweep.
  const surge = state.surge ?? 0;
  ctx.fillStyle = '#bfe3ff'; ctx.font = `800 12px ${FONT}`; ctx.textAlign = 'left';
  ctx.fillText('SURGE [F]', 910, by - 4);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, 910, by + 2, 140, 11, 6); ctx.fill();
  const sg = ctx.createLinearGradient(910, 0, 1050, 0);
  sg.addColorStop(0, '#37e6a0'); sg.addColorStop(1, '#b18cff');
  ctx.fillStyle = sg;
  if (surge > 0) { roundRect(ctx, 910, by + 2, Math.max(8, surge / 100 * 140), 11, 6); ctx.fill(); }
  if (surge >= 40) {
    ctx.fillStyle = '#37e6a0'; ctx.font = `900 12px ${FONT}`;
    ctx.fillText('READY!', 910, by + 30);
  }

  // Turn prompt + commentary.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166'; ctx.font = `900 20px ${FONT}`;
  ctx.fillText(state.prompt || '', 690, 642);
  ctx.fillStyle = '#e6f2fb'; ctx.font = `600 16.5px ${FONT}`;
  wrapText(ctx, state.commentary || '', 690, 668, 360, 21, 2);
}

function drawMenu(ctx, state, time) {
  ctx.fillStyle = 'rgba(4,12,24,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7dd3fc'; ctx.font = `800 22px ${FONT}`;
  ctx.fillText('THE AURORA CUP · 8 ENDS · 4 STONES EACH · HAMMER THROWS LAST', VIEW.width / 2, 196);
  ctx.fillStyle = '#ffffff'; ctx.font = `900 86px ${FONT}`;
  ctx.fillText('AURORA HOUSE', VIEW.width / 2, 272);
  ctx.font = `600 21px ${FONT}`; ctx.fillStyle = '#cfe8f7';
  ctx.fillText('Call the shot. Set the weight. Sweep it home. Live counting, broom stamina, living ice.', VIEW.width / 2, 308);

  // Rival cards.
  RIVALS.forEach((rival, i) => {
    const x = 176 + i * 316, y = 340, w = 296, h = 218;
    const unlocked = i <= state.cupProgress;
    const selected = state.rival.id === rival.id;
    ctx.fillStyle = selected ? 'rgba(215,38,61,0.9)' : 'rgba(10,28,48,0.92)';
    roundRect(ctx, x, y, w, h, 18); ctx.fill();
    ctx.strokeStyle = selected ? '#ffd166' : 'rgba(125,211,252,0.55)';
    ctx.lineWidth = selected ? 4 : 2;
    roundRect(ctx, x, y, w, h, 18); ctx.stroke();
    drawPortrait(ctx, x + w / 2, y + 52, rival, unlocked);
    ctx.fillStyle = '#ffffff'; ctx.font = `900 27px ${FONT}`;
    ctx.fillText(unlocked ? rival.name : '???', x + w / 2, y + 118);
    ctx.fillStyle = '#ffd166'; ctx.font = `800 17px ${FONT}`;
    ctx.fillText(unlocked ? rival.title : 'Win the previous match to unlock', x + w / 2, y + 144);
    ctx.fillStyle = '#cfe8f7'; ctx.font = `600 16px ${FONT}`;
    ctx.fillText(unlocked ? `${rival.venue} · ${'★'.repeat(i + 1)}${'☆'.repeat(2 - i)}` : '', x + w / 2, y + 168);
    ctx.fillText(unlocked ? `Ice: ${rival.ice} · Style: ${rival.style}` : '', x + w / 2, y + 190);
    ctx.font = `italic 600 15px ${FONT}`;
    if (unlocked) wrapText(ctx, rival.quote, x + w / 2, y + 208, w - 36, 16, 2);
    if (state.cupWins.includes(rival.id)) {
      ctx.fillStyle = '#37e6a0';
      roundRect(ctx, x + w - 104, y + 12, 92, 26, 13); ctx.fill();
      ctx.fillStyle = '#052e1b'; ctx.font = `900 15px ${FONT}`;
      ctx.fillText('✓ BEATEN', x + w - 58, y + 30);
    }
  });

  const pulse = 0.85 + Math.sin(time / 320) * 0.15;
  ctx.globalAlpha = pulse;
  const pg = ctx.createLinearGradient(490, 0, 790, 0);
  pg.addColorStop(0, '#d7263d'); pg.addColorStop(1, '#f4602e');
  ctx.fillStyle = pg;
  roundRect(ctx, 490, 572, 300, 54, 27); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
  roundRect(ctx, 490, 572, 300, 54, 27); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = `900 27px ${FONT}`;
  ctx.fillText('▶  PLAY MATCH', VIEW.width / 2, 608);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#9fc7e8'; ctx.font = `600 17px ${FONT}`;
  ctx.fillText('Mouse aims · hold mouse / SPACE for weight, release to deliver · hold to sweep · F perfect sweep · 1–5 calls · Q/E turn',
    VIEW.width / 2, 644);
}

function drawEndOverlay(ctx, state) {
  // Panel on the left so the house and the counting stones stay visible.
  ctx.fillStyle = 'rgba(5,16,30,0.92)';
  roundRect(ctx, 64, 216, 660, 318, 22); ctx.fill();
  ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 3;
  roundRect(ctx, 64, 216, 660, 318, 22); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7dd3fc'; ctx.font = `800 20px ${FONT}`;
  ctx.fillText(`END ${state.end} COMPLETE`, 394, 272);
  ctx.fillStyle = '#ffffff'; ctx.font = `900 42px ${FONT}`;
  wrapText(ctx, state.endMessage, 394, 328, 590, 48, 2);
  ctx.font = `800 25px ${FONT}`; ctx.fillStyle = '#ffd166';
  ctx.fillText(`YOU ${state.score.you} — ${state.score.rival} ${state.rival.name}`, 394, 446);
  ctx.fillStyle = '#cfe8f7'; ctx.font = `700 19px ${FONT}`;
  ctx.fillText(state.end >= state.endsTotal && state.score.you !== state.score.rival
    ? 'ENTER for the final result' : 'ENTER for the next end', 394, 492);
}

function drawMatchOverlay(ctx, state) {
  overlayPanel(ctx, 820, 420);
  ctx.textAlign = 'center';
  const won = state.score.you > state.score.rival;
  ctx.fillStyle = won ? '#37e6a0' : '#ff8fa3'; ctx.font = `900 58px ${FONT}`;
  ctx.fillText(won ? 'YOU TAKE THE MATCH' : `${state.rival.name} TAKES IT`, VIEW.width / 2, 262);
  ctx.fillStyle = '#ffffff'; ctx.font = `900 40px ${FONT}`;
  ctx.fillText(`YOU ${state.score.you} — ${state.score.rival} ${state.rival.name}`, VIEW.width / 2, 318);
  ctx.fillStyle = '#cfe8f7'; ctx.font = `600 20px ${FONT}`;
  const s = state.stats;
  const lines = [
    `Draws in the house: ${s.drawMade}/${s.drawTried}   ·   Takeouts made: ${s.takeoutMade}/${s.takeoutTried}`,
    `Guards standing: ${s.guardMade}/${s.guardTried}   ·   Steals: ${s.steals}   ·   Best end: ${s.bestEnd}`,
    won && state.cupProgress < 2 ? 'The next rival is unlocked in the Aurora Cup.' : '',
    won && state.cupWins.length >= 3 ? '🏆 AURORA CUP CHAMPION — every skip beaten.' : '',
  ].filter(Boolean);
  lines.forEach((lineText, i) => ctx.fillText(lineText, VIEW.width / 2, 372 + i * 34));
  ctx.fillStyle = '#ffd166'; ctx.font = `800 21px ${FONT}`;
  ctx.fillText('ENTER — back to the Aurora Cup', VIEW.width / 2, 540);
}

function overlayPanel(ctx, w, h) {
  const x = (VIEW.width - w) / 2, y = (VIEW.height - h) / 2;
  ctx.fillStyle = 'rgba(5,16,30,0.9)';
  roundRect(ctx, x, y, w, h, 22); ctx.fill();
  ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 3;
  roundRect(ctx, x, y, w, h, 22); ctx.stroke();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

function wrapText(ctx, text, cx, y, maxWidth, lineHeight, maxLines) {
  const words = String(text).split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    const trial = current ? `${current} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && current) {
      lines.push(current); current = word;
      if (lines.length >= maxLines) break;
    } else current = trial;
  }
  if (current && lines.length < maxLines) lines.push(current);
  const align = ctx.textAlign;
  lines.forEach((lineText, i) => {
    ctx.fillText(lineText, align === 'center' ? cx : cx, y + i * lineHeight);
  });
}

function hexA(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

// Falling snow over the whole broadcast.
function drawSnow(ctx, time) {
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 70; i++) {
    const x = (i * 197 + time / 38 * (1 + (i % 3) * 0.4)) % VIEW.width;
    const y = (i * 89 + time / 16 * (1 + (i % 4) * 0.3)) % VIEW.height;
    ctx.globalAlpha = 0.18 + ((i * 31) % 10) / 22;
    ctx.beginPath(); ctx.arc(x, y, 1.4 + (i % 3), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Big broadcast rating banner for a made shot.
function drawRating(ctx, state, time) {
  const remain = state.rating.until - performance.now();
  const a = state.frozen ? 1 : Math.max(0, Math.min(1, remain / 700));
  ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center';
  const pop = 1 + Math.min(0.12, Math.max(0, (remain - 2200)) / 4000);
  ctx.translate(VIEW.width / 2, 150); ctx.scale(pop, pop);
  ctx.font = `900 44px ${FONT}`;
  ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(5,16,30,0.9)';
  ctx.strokeText(state.rating.text, 0, 0);
  const g = ctx.createLinearGradient(-220, 0, 220, 0);
  g.addColorStop(0, '#37e6a0'); g.addColorStop(0.55, '#ffd166'); g.addColorStop(1, '#ff8fa3');
  ctx.fillStyle = g; ctx.fillText(state.rating.text, 0, 0);
  ctx.font = `900 17px ${FONT}`; ctx.fillStyle = '#e6f2fb';
  ctx.strokeText(state.rating.sub, 0, 30); ctx.fillText(state.rating.sub, 0, 30);
  ctx.restore();
}

// Vector portrait for a rival skip card.
function drawPortrait(ctx, cx, cy, rival, unlocked) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, 38, 0, Math.PI * 2);
  const g = ctx.createLinearGradient(cx, cy - 38, cx, cy + 38);
  g.addColorStop(0, rival.colours.sky[1]); g.addColorStop(1, rival.colours.sky[0]);
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = rival.colours.aurora[0]; ctx.lineWidth = 3; ctx.stroke();
  ctx.clip();
  ctx.fillStyle = TEAMS.rival.handle;
  ctx.beginPath(); ctx.ellipse(cx, cy + 44, 30, 22, 0, Math.PI, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy + 2, 17, 0, Math.PI * 2);
  ctx.fillStyle = unlocked ? '#f2c9a0' : '#5a6b7a'; ctx.fill();
  ctx.fillStyle = rival.id === 'sanna' ? '#e8eef4' : rival.id === 'ilya' ? '#2b2118' : '#7a4a21';
  ctx.beginPath(); ctx.arc(cx, cy - 4, 18, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  if (rival.id === 'sanna') { ctx.fillRect(cx - 20, cy - 6, 7, 30); ctx.fillRect(cx + 13, cy - 6, 7, 30); }
  if (unlocked) {
    ctx.fillStyle = '#1d3557';
    ctx.beginPath(); ctx.arc(cx - 6, cy + 2, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 6, cy + 2, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1d3557'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy + 8, 6, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  }
  ctx.restore();
}
