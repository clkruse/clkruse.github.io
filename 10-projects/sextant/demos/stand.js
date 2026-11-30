'use strict';
/* Measuring altitude on land (§4.0), drawn as a drafted elevation. A
   telescope rides in a yoke on a pedestal and its angle is read off a
   graduated quadrant behind the pivot: aim it at the star and the
   quadrant reads the star's altitude. Put the same pedestal on a rolling
   deck and it no longer measures anything steady, since the deck it
   measures from tilts under it while the star stays put. */

(function demoStand() {
  const d = createDemo('demo-stand', {
    aspect: 1.75,
    maxH: 420,
    compactAspect: 0.88,
    compactMaxH: 520,
    draw,
  });

  // the star's true altitude
  const STAR = 35;
  // the telescope's field of view, as a half-angle: a sighting telescope
  // sees a few degrees of sky, so the star shows only near the axis
  const FOV = 2;
  // the telescope's angle above its own base, as read off the quadrant
  const aim = addValue(d, {
    label: 'telescope angle',
    min: 0,
    max: 90,
    step: 0.5,
    value: 20,
    fmt: v => `${v.toFixed(1)}°`,
  });
  let atSea = false;
  addCheck(d, 'on a rocking deck', v => { atSea = v; });

  let geo = null;
  d.canvas.classList.add('grab');
  // which end of the telescope the drag took hold of: the eyepiece end
  // swings the tube from behind, the objective end from in front
  let byBack = false;
  addDrag(d.canvas, {
    hit: p => nearGrab(p, geo && geo.grab),
    start(p) {
      if (!geo) return;
      byBack = (p.x - geo.P.x) * geo.u.x + (p.y - geo.P.y) * geo.u.y < 0;
      this.move(p);
    },
    move(p) {
      if (!geo) return;
      // the pointer's angle seen from the pivot, measured from the base
      let a = Math.atan2(geo.P.y - p.y, p.x - geo.P.x) * R2D - geo.roll + (byBack ? 180 : 0);
      while (a > 180) a -= 360;
      while (a <= -180) a += 360;
      if (a < -45) a = a < -135 ? 90 : 0;
      a = clamp(a, 0, 90);
      aim.set(Math.round(a * 2) / 2, { emit: false });
    },
  });

  // the deck's roll in degrees: two swells, so it never quite repeats
  const rollAt = t => 6.5 * Math.sin(t * 1.25) + 2.2 * Math.sin(t * 2.7 + 1.1);
  // eased in and out as the deck switch flips
  let sea = 0;
  d.animating = () => atSea || sea > 0;

  // line weights: the instrument's outline, its lesser parts, and the
  // thin work of dimensions, leaders and hatching
  const HEAVY = 1.5, MEDIUM = 0.9, THIN = 0.55;

  function draw(ctx, w, h, t) {
    ctx.fillStyle = PLATE.paper;
    ctx.fillRect(0, 0, w, h);
    const compact = w < 500;
    sea += ((atSea ? 1 : 0) - sea) * 0.06;
    if (Math.abs(sea - (atSea ? 1 : 0)) < 0.002) sea = atSea ? 1 : 0;
    const roll = rollAt(t) * sea;
    const ink = PLATE.ink;
    const pad = compact ? 10 : 16;
    const lsize = compact ? 6.5 : 7;
    const poly = pts => {
      const path = new Path2D();
      pts.forEach((q, i) => path[i ? 'lineTo' : 'moveTo'](q.x, q.y));
      path.closePath();
      return path;
    };
    const outline = (path, weight = HEAVY) => {
      ctx.save();
      ctx.fillStyle = PLATE.paper; ctx.fill(path);
      ctx.strokeStyle = ink; ctx.lineWidth = weight; ctx.setLineDash([]); ctx.stroke(path);
      ctx.restore();
    };

    plateText(ctx, atSea ? 'THE SAME STAND ON A ROLLING DECK' : 'A TELESCOPE ON A LEVEL STAND',
      w / 2, pad + 4, { size: compact ? 7.5 : 9, weight: 600, align: 'center' });

    // ——— the frame that rolls with the deck, about the pedestal's foot ———
    // on a wide figure the instrument stands in the middle of the field to
    // the right of the data block and eyepiece
    const G = { x: w * (compact ? 0.5 : 0.6), y: h - (compact ? 40 : 44) };
    const H = Math.min(h * (compact ? 0.34 : 0.4), compact ? 130 : 176);
    const rr = roll * D2R;
    const cr = Math.cos(rr), sr = Math.sin(rr);
    // a point u along the deck and v up from it, on the page
    const on = (u, v) => ({ x: G.x + u * cr - v * sr, y: G.y - (u * sr + v * cr) });
    const P = on(0, H);
    // a direction a degrees up from the deck, on the page
    const deckDir = a => ({ x: Math.cos((a + roll) * D2R), y: -Math.sin((a + roll) * D2R) });
    // the telescope pivots near its balance point
    const L = Math.min(w * (compact ? 0.46 : 0.4), (P.y - pad - 30) / 0.58);
    const fore = L * 0.58, aft = L * 0.42;
    const Ra = Math.min(aft * 0.8, H - (compact ? 30 : 38));
    const trueAim = aim.v + roll;
    const onStar = Math.abs(trueAim - STAR) < 0.3;
    geo = { P, roll, u: deckDir(aim.v) };

    // ——— ground or deck: a heavy line over a hatched strip ———
    // the deck stops short of the left margin, so the true horizontal can be
    // named beyond its end, where the rolling deck never reaches
    const thLines = compact ? ['TRUE', 'HORIZONTAL'] : ['TRUE HORIZONTAL'];
    const thW = Math.max(...thLines.map(t => plateTextWidth(ctx, t, { size: lsize })));
    const gl = Math.min(compact ? w * 0.44 : Math.min(w * 0.42, 300), G.x - pad - thW - 8, w - pad - G.x - 44);
    ctx.save();
    ctx.translate(G.x, G.y); ctx.rotate(-rr);
    const sp = new Path2D(); sp.rect(-gl, 0, gl * 2, 7);
    plateHatch(ctx, sp, { x: -gl, y: 0, w: gl * 2, h: 7 }, { spacing: 4, weight: 0.45, slope: -1 });
    ctx.restore();
    plateLine(ctx, on(-gl, 0), on(gl, 0), { weight: HEAVY });

    // the true horizontal, once the deck stops being level, and the roll
    if (sea > 0.01) {
      ctx.save();
      ctx.globalAlpha = sea;
      // it ends just past the deck on the right, leaving the roll's figures clear
      plateLine(ctx, { x: pad, y: G.y }, { x: G.x + gl + 2, y: G.y }, { kind: 'long', weight: THIN });
      thLines.forEach((t, i) => plateText(ctx, t, pad, G.y + 12 + i * plateSize(lsize) * 1.25, { size: lsize, align: 'left' }));
      // the roll, dimensioned at the deck's end
      const rd = gl * 0.94;
      ctx.strokeStyle = ink; ctx.lineWidth = THIN;
      ctx.beginPath(); ctx.arc(G.x, G.y, rd, Math.min(0, -rr), Math.max(0, -rr)); ctx.stroke();
      const rl = { x: G.x + gl + 7, y: G.y - Math.sin(rr) * gl / 2 };
      plateText(ctx, 'ROLL', rl.x, rl.y - 6, { size: lsize, weight: 600, align: 'left' });
      plateDataText(ctx, `${roll >= 0 ? '+' : '−'}${Math.abs(roll).toFixed(1)}°`, rl.x, rl.y + 6, { size: lsize + 0.5, align: 'left' });
      ctx.restore();
    }

    // ——— the star and its line of sight ———
    const sd = { x: Math.cos(STAR * D2R), y: -Math.sin(STAR * D2R) };
    const starR = compact ? 6.5 : 8;
    const reach = Math.min((w - pad - 16 - P.x) / sd.x, (P.y - pad - 30) / -sd.y);
    const star = { x: P.x + sd.x * reach, y: P.y + sd.y * reach };
    plateLine(ctx, { x: star.x - sd.x * (starR + 4), y: star.y - sd.y * (starR + 4) }, P, { kind: 'construction', weight: THIN });
    starGlyph(ctx, star.x, star.y, starR, ink);
    plateText(ctx, 'STAR', star.x - starR - 6, star.y, { size: lsize + 0.5, weight: 600, align: 'right' });

    // ——— the graduated quadrant behind the axis: 0° level, 90° straight
    // down; the telescope's tail reads on it ———
    const back = a => deckDir(a + 180);
    const rp = (q, r) => ({ x: P.x + q.x * r, y: P.y + q.y * r });
    const band = compact ? 7 : 9;
    const rim = Ra + band * 0.3;
    const rect = (u0, u1, v0, v1, weight) => outline(poly([on(u0, v0), on(u1, v0), on(u1, v1), on(u0, v1)]), weight);
    // a bar of half-width hw from p to q
    const bar = (p, q, hw, weight) => {
      const l = Math.hypot(q.x - p.x, q.y - p.y) || 1, nx = -(q.y - p.y) / l * hw, ny = (q.x - p.x) / l * hw;
      outline(poly([{ x: p.x + nx, y: p.y + ny }, { x: q.x + nx, y: q.y + ny }, { x: q.x - nx, y: q.y - ny }, { x: p.x - nx, y: p.y - ny }]), weight);
    };
    // the stand's proportions: a base as wide as the arc, two legs up to the axis
    const bw = Math.max(Ra * 0.95, compact ? 44 : 60), cw = compact ? 5 : 6.5;
    const fw = bw * 0.7, lw = compact ? 3.4 : 4.6;
    const legA = Math.atan2(fw, H - 10) * R2D;   // a leg's lean from the vertical
    // three spokes carry the limb from the hub
    for (const a of [0, 45, 90]) bar(rp(back(a), 3), rp(back(a), rim - band + 1), compact ? 1.5 : 2, MEDIUM);
    {
      const limb = new Path2D();
      for (let a = -3; a <= 93; a += 1) { const q = rp(back(a), rim); limb[a === -3 ? 'moveTo' : 'lineTo'](q.x, q.y); }
      for (let a = 93; a >= -3; a -= 1) { const q = rp(back(a), rim - band); limb.lineTo(q.x, q.y); }
      limb.closePath();
      outline(limb, MEDIUM);
    }
    // graduations: every degree where there is room, longer at fives and tens
    ctx.save();
    ctx.strokeStyle = ink; ctx.lineWidth = 0.45;
    for (let a = 0; a <= 90; a += compact ? 2 : 1) {
      const q = back(a), e = a;
      const len = e % 10 === 0 ? band * 0.82 : e % 5 === 0 ? band * 0.58 : band * 0.34;
      const q0 = rp(q, rim - len), q1 = rp(q, rim);
      ctx.beginPath(); ctx.moveTo(q0.x, q0.y); ctx.lineTo(q1.x, q1.y); ctx.stroke();
    }
    ctx.restore();
    // figures outside the limb, but none where a leg stands or the
    // telescope's tail lies across them
    for (const a of compact ? [0, 30, 60] : [0, 10, 20, 30, 40, 50, 60, 70, 80]) {
      if (Math.abs(a - aim.v) < (compact ? 9 : 6.5)) continue;
      if (Math.abs(a - (90 - legA)) < (compact ? 9 : 5.5)) continue;
      const q = rp(back(a), rim + (compact ? 9 : 10));
      plateDataText(ctx, `${a}`, q.x, q.y, { size: compact ? 6.5 : 7, align: 'center' });
    }

    // ——— the stand: an A-frame on a plate with levelling screws ———
    for (const sx of [-1, 1]) {
      const c = sx * (bw - (compact ? 5 : 8)), hw = compact ? 3.2 : 4;
      rect(c - hw - 0.5, c + hw + 0.5, 0, 2, MEDIUM);   // the pad on the ground
      rect(c - 1.4, c + 1.4, 2, 4, THIN);               // its threaded stem
      rect(c - hw, c + hw, 10, 13.5, MEDIUM);           // the knurled head over the plate
      for (let k = -hw + 1; k < hw; k += 1.5) plateLine(ctx, on(c + k, 10.5), on(c + k, 13), { weight: 0.4 });
    }
    // the legs and a tie between them; then the plate they stand on and a
    // shoe at each foot, drawn over their ends
    const legAt = (sx, f) => on(sx * (fw + (cw * 0.5 - fw) * f), 10 + (H - 10) * f);
    const tieF = 0.3;
    bar(legAt(-1, tieF), legAt(1, tieF), compact ? 1.8 : 2.4, MEDIUM);
    for (const sx of [-1, 1]) bar(legAt(sx, -0.03), legAt(sx, 1), lw, HEAVY);
    rect(-bw, bw, 4, 10, HEAVY);
    for (const sx of [-1, 1]) rect(sx * fw - lw - 5, sx * fw + lw + 5, 10, 14, MEDIUM);

    // centerline of the pedestal, through the pivot
    plateLine(ctx, on(0, -10), on(0, H + 16), { kind: 'construction', weight: THIN });

    // ——— the telescope ———
    const u = deckDir(aim.v);
    const n = { x: -u.y, y: u.x };
    const at = (s, tt = 0) => ({ x: P.x + u.x * s + n.x * tt, y: P.y + u.y * s + n.y * tt });
    // a length of tube from s0 to s1, of radius r0 opening (or closing) to r1
    const seg = (s0, s1, r0, weight = HEAVY, r1 = r0) => outline(poly([at(s0, r0), at(s1, r1), at(s1, -r1), at(s0, -r0)]), weight);
    // a knurled grip: fine lines across the tube
    const knurl = (s0, s1, r) => { for (let x = s0 + 1.4; x < s1 - 0.6; x += 1.8) plateLine(ctx, at(x, r - 0.9), at(x, -r + 0.9), { weight: 0.4 }); };
    const tr = compact ? 4.8 : 6.4;
    // a finger takes the telescope, from eyepiece to objective
    geo.grab = [[at(-aft), at(fore)]];
    const bk = back(aim.v);
    // from the eye forward: eyecup, eyepiece barrel, knurled focus ring,
    // draw tube, main tube, objective cell, dew shield
    seg(-aft, -aft + L * 0.03, tr * 0.95, MEDIUM, tr * 0.6);
    seg(-aft + L * 0.03, -aft + L * 0.085, tr * 0.55, MEDIUM);
    seg(-aft + L * 0.085, -aft + L * 0.135, tr * 0.9, MEDIUM);
    knurl(-aft + L * 0.085, -aft + L * 0.135, tr * 0.9);
    seg(-aft + L * 0.135, -aft + L * 0.2, tr * 0.72, MEDIUM);
    seg(-aft + L * 0.2, fore * 0.8, tr);
    // a ring at each end of the main tube
    seg(-aft + L * 0.2, -aft + L * 0.2 + 3, tr * 1.1, MEDIUM);
    seg(fore * 0.8 - 3, fore * 0.8, tr * 1.1, MEDIUM);
    seg(fore * 0.8, fore * 0.87, tr * 1.24);
    seg(fore * 0.87, fore, tr * 1.14, MEDIUM);
    // the objective lens inside its cell, as hidden lines
    for (const dx of [-1.6, 1.6]) plateLine(ctx, at(fore * 0.835 + dx, tr * 1.12), at(fore * 0.835 + dx, -tr * 1.12), { kind: 'short', weight: THIN });
    // the cradle the yoke holds, with its two clamp bands
    seg(-L * 0.05, L * 0.05, tr * 1.32, MEDIUM);
    for (const sx of [-1, 1]) plateLine(ctx, at(sx * L * 0.034, tr * 1.32), at(sx * L * 0.034, -tr * 1.32), { weight: THIN });
    // the index, clamped to the tail where it crosses the limb: a small
    // plate with the line the reading is taken at
    {
      const ih = compact ? 6.5 : 8.5;
      const i0 = rim - band - 3, i1 = rim + 3;
      const c0 = rp(bk, i0), c1 = rp(bk, i1), tx = -bk.y * ih, ty = bk.x * ih;
      outline(poly([{ x: c0.x + tx, y: c0.y + ty }, { x: c1.x + tx, y: c1.y + ty }, { x: c1.x - tx, y: c1.y - ty }, { x: c0.x - tx, y: c0.y - ty }]), MEDIUM);
      plateLine(ctx, rp(bk, i0 + 1.5), rp(bk, i1 - 1.5), { weight: HEAVY });
    }
    // the optical axis, a centerline out along the line of sight
    plateLine(ctx, at(-aft - 8), at(fore + (onStar ? 0 : 70)), { kind: 'construction', weight: THIN });
    // the field of view: two edges spreading from the objective, the same
    // window of sky the eyepiece shows
    // (stopping short of the figure's edge)
    const mouth = at(fore);
    const fl = Math.min(fore * (compact ? 0.75 : 0.95), Math.max(20, (w - pad - mouth.x) / Math.max(0.2, u.x) - 6));
    for (const sg of [1, -1]) {
      const a0 = at(fore, -sg * tr * 1.14), fd = deckDir(aim.v + sg * FOV);
      plateLine(ctx, a0, { x: a0.x + fd.x * fl, y: a0.y + fd.y * fl }, { kind: 'short', weight: THIN });
    }

    // the bearing at the head of the frame, its axis drawn with a center mark
    const yr = tr * 1.9;
    ctx.save();
    ctx.fillStyle = PLATE.paper; ctx.strokeStyle = ink;
    ctx.lineWidth = HEAVY;
    ctx.beginPath(); ctx.arc(P.x, P.y, yr, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.lineWidth = THIN;
    ctx.beginPath(); ctx.arc(P.x, P.y, yr - 2.6, 0, TAU); ctx.stroke();
    ctx.lineWidth = MEDIUM;
    ctx.beginPath(); ctx.arc(P.x, P.y, compact ? 3 : 3.6, 0, TAU); ctx.stroke();
    ctx.lineWidth = THIN;
    const cm = yr + (compact ? 4 : 5);
    ctx.beginPath();
    ctx.moveTo(P.x - cm, P.y); ctx.lineTo(P.x + cm, P.y);
    ctx.moveTo(P.x, P.y - cm); ctx.lineTo(P.x, P.y + cm);
    ctx.stroke();
    ctx.restore();

    // ——— the altitude, dimensioned from the base's level line ———
    const Rd = fore * (compact ? 0.62 : 0.56);
    plateLine(ctx, P, rp(deckDir(0), Rd + 12), { kind: 'construction', weight: THIN });
    if (aim.v > 1.5) {
      ctx.save();
      ctx.strokeStyle = ink; ctx.lineWidth = THIN;
      ctx.beginPath();
      for (let a = 0; a <= aim.v; a += 0.5) { const q = rp(deckDir(a), Rd); ctx[a ? 'lineTo' : 'moveTo'](q.x, q.y); }
      const qe = rp(deckDir(aim.v), Rd); ctx.lineTo(qe.x, qe.y);
      ctx.stroke();
      ctx.restore();
      const tan = a => { const q = deckDir(a + 90); return Math.atan2(q.y, q.x); };
      plateArrowhead(ctx, rp(deckDir(aim.v), Rd), tan(aim.v), 4);
      plateArrowhead(ctx, rp(deckDir(0), Rd), tan(0) + Math.PI, 4);
    }
    {
      const text = `${aim.v.toFixed(1)}°`;
      const ds = compact ? 8.5 : 10;
      const tw = plateTextWidth(ctx, text, { size: ds, weight: 700, font: PLATE.dataFont, uppercase: false, tracking: 0 });
      // in a break in the arc where the angle is wide, beyond it where narrow
      const q = aim.v > 14 ? rp(deckDir(aim.v / 2), Rd) : rp(deckDir(aim.v + 9), Rd + 4);
      ctx.save();
      ctx.fillStyle = PLATE.paper;
      ctx.fillRect(q.x - tw / 2 - 3, q.y - ds * 0.65, tw + 6, ds * 1.3);
      ctx.restore();
      plateDataText(ctx, text, q.x, q.y, { size: ds, weight: 700, align: 'center' });
    }

    // ——— names, on leaders ———
    const vr = compact ? 34 : Math.min(h * 0.125, w * 0.075);
    const view = { x: compact ? pad + vr + 4 : pad + 97, y: (compact ? 104 : 136) + vr };
    const leader = (target, lx, ly, text, align = 'left', weight = 500) => {
      plateLeader(ctx, target, { x: lx + (align === 'left' ? -4 : 4), y: ly }, { head: 3.2 });
      plateText(ctx, text, lx, ly, { size: lsize, weight, align });
    };
    // the telescope, named off its upper side toward the front
    const tt = at(fore * 0.42, -tr);
    {
      const text = onStar && !compact ? 'TELESCOPE · ON THE STAR' : 'TELESCOPE · DRAG';
      const dx = compact ? 26 : 40, ly = tt.y - (compact ? 26 : 30);
      const tw = plateTextWidth(ctx, text, { size: lsize, weight: 700 });
      // on the left unless that would set it over the eyepiece or the data
      // block; then on the right
      const leftEdge = tt.x - dx - tw;
      const overView = leftEdge < view.x + vr + 3 && ly > view.y - vr - 24 && ly < view.y + vr + 9;
      const overBlock = leftEdge < pad + (compact ? 166 : 194) + 8 && ly < pad + (compact ? 18 : 22) + (compact ? 30 : 34) + 10;
      const side = overView || overBlock || leftEdge < pad ? 1 : -1;
      // on the right it goes under a telescope that leans, over one that stands
      const ry = aim.v + roll > 62 ? ly : tt.y + (compact ? 26 : 30);
      leader(tt, tt.x + side * dx, side < 0 ? ly : ry, text, side < 0 ? 'right' : 'left', 700);
    }
    // the quadrant, from its lower limb out to the left
    const qa = rp(back(compact ? 50 : 55), rim);
    leader(qa, P.x - Ra - (compact ? 22 : 34), qa.y + (compact ? 20 : 24), 'GRADUATED ARC', 'right');
    // a levelling screw, named out to the right
    const lx = P.x + bw + (compact ? 12 : 26);
    const ps = on(bw - (compact ? 5 : 8) + 4, 12);
    if (!compact) leader(ps, lx, ps.y - 12, 'LEVELLING SCREW', 'left');
    // (under the line on a phone, where the stand takes up the room above it)
    if (sea < 0.5) { const ge = on(gl, 0); plateText(ctx, 'LEVEL GROUND', ge.x, ge.y + 16, { size: lsize, align: 'right' }); }
    else {
      // riding the deck's left end, over a paper ground where the horizontal passes behind
      const ge = on(-gl, 0);
      const dw = plateTextWidth(ctx, 'DECK', { size: lsize });
      ctx.save(); ctx.fillStyle = PLATE.paper;
      ctx.fillRect(ge.x, ge.y - 8 - plateSize(lsize) * 0.6, dw + 4, plateSize(lsize) * 1.2);
      ctx.restore();
      plateText(ctx, 'DECK', ge.x + 2, ge.y - 8, { size: lsize, align: 'left' });
    }

    // ——— the eyepiece: a reticle, and the star wherever the telescope leaves it ———
    const k = vr / FOV;
    const off = (trueAim - STAR) * k;
    plateEyepiece(ctx, view.x, view.y, vr, () => {
      ctx.save();
      ctx.strokeStyle = ink; ctx.lineWidth = THIN;
      ctx.beginPath();
      ctx.moveTo(view.x - vr, view.y); ctx.lineTo(view.x + vr, view.y);
      ctx.moveTo(view.x, view.y - vr); ctx.lineTo(view.x, view.y + vr);
      // a tick every half degree along both hairs, longer every degree
      for (let g = -FOV; g <= FOV; g += 0.5) {
        if (!g) continue;
        const len = g % 1 === 0 ? 4 : 2;
        ctx.moveTo(view.x + g * k, view.y - len); ctx.lineTo(view.x + g * k, view.y + len);
        ctx.moveTo(view.x - len, view.y + g * k); ctx.lineTo(view.x + len, view.y + g * k);
      }
      ctx.stroke();
      ctx.beginPath(); ctx.arc(view.x, view.y, vr * 0.16, 0, TAU); ctx.stroke();
      ctx.restore();
      if (Math.abs(off) < vr) starReticle(ctx, view.x, view.y + off, compact ? 5 : 6.5, ink);
    }, { title: 'EYEPIECE VIEW', compact });
    if (Math.abs(off) >= vr) {
      const sg = Math.sign(off);
      plateArrowhead(ctx, { x: view.x + 7, y: view.y + sg * (vr - 5) }, sg > 0 ? Math.PI / 2 : -Math.PI / 2, 5);
    }

    // ——— the data block ———
    const rows = sea < 0.5
      ? [['ARC READING', `${aim.v.toFixed(1)}°`], ['STAR', onStar ? 'CENTERED' : Math.abs(off) >= vr ? 'OUT OF VIEW' : 'IN VIEW']]
      : [['STAR ABOVE DECK', `${(STAR - roll).toFixed(1)}°`], ['TRUE ALTITUDE', `${STAR.toFixed(1)}°`]];
    const bx = pad, by = pad + (compact ? 18 : 22);
    const rh = compact ? 15 : 17;
    const c1 = compact ? 92 : 110, c2 = compact ? 74 : 84;
    ctx.save();
    ctx.strokeStyle = ink; ctx.lineWidth = MEDIUM;
    ctx.strokeRect(bx + 0.5, by + 0.5, c1 + c2, rh * rows.length);
    ctx.lineWidth = THIN;
    ctx.beginPath();
    ctx.moveTo(bx + c1 + 0.5, by); ctx.lineTo(bx + c1 + 0.5, by + rh * rows.length);
    for (let i = 1; i < rows.length; i++) { ctx.moveTo(bx, by + rh * i + 0.5); ctx.lineTo(bx + c1 + c2, by + rh * i + 0.5); }
    ctx.stroke();
    ctx.restore();
    rows.forEach(([name, value], i) => {
      const y = by + rh * (i + 0.5) + 0.5;
      plateText(ctx, name, bx + 6, y, { size: compact ? 6 : 6.5, weight: 600 });
      if (/\d/.test(value)) plateDataText(ctx, value, bx + c1 + c2 - 6, y, { size: compact ? 8.5 : 9.5, weight: 700, align: 'right' });
      else plateText(ctx, value, bx + c1 + c2 - 6, y, { size: compact ? 6 : 6.5, weight: 700, align: 'right' });
    });
  }
})();
