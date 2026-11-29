// Tumbleworks' own physics: a verlet particle engine. Every part is one or more particles
// (a ball is one, a wheel is one, a plank is two, a crate is four corners) held together by
// distance constraints, and the solver pushes particles out of each other, out of the ground
// and walls, and off the edges of planks and crates. Pins and ropes are constraints too, so a
// bridge, a cart or a hanging rope is just parts tied together. No drawing and no browser in
// here: step() advances one fixed step and returns what happened as bit flags.
import {
  BALL, BOX, FIELD, GAP, GRAVITY, LIMITS, PLANK, ROPE, SOLVER_ITERATIONS, STEP, TEST_TIMEOUT, WEIGHT, WHEEL,
} from './config.js';

export const KIND_BALL = 'ball';
export const KIND_BOX = 'box';
export const KIND_PLANK = 'plank';
export const KIND_WHEEL = 'wheel';
export const KIND_ROPE = 'rope';
export const KIND_ANCHOR = 'anchor';
export const KIND_WEIGHT = 'weight';

export const EVENT_IMPACT = 1;
export const EVENT_HELD = 2;
export const EVENT_FAILED = 4;

const DAMPING = 0.999;
const RESTITUTION = 0.3;
const IMPACT_SPEED = 90;

/** A particle's velocity, in pixels per step, from where it was last step. */
function velX(p) { return p.x - p.px; }
function velY(p) { return p.y - p.py; }

function addParticle(list, x, y, mass, radius, friction) {
  const p = { x, y, px: x, py: y, invMass: mass > 0 ? 1 / mass : 0, r: radius, friction, alive: true };
  list.push(p);
  return list.length - 1;
}

function addConstraint(list, a, b, rest, kind) {
  const c = { a, b, rest, kind, alive: true };
  list.push(c);
  return list.length - 1;
}

/** Push two particles apart so their circles just touch, and bounce them when they hit hard. */
function collideParticles(a, b, events) {
  if (!a.alive || !b.alive) return;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const min = a.r + b.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= min * min || d2 === 0) return;
  const d = Math.sqrt(d2);
  const nx = dx / d;
  const ny = dy / d;
  const total = a.invMass + b.invMass;
  if (total === 0) return;
  const overlap = min - d;
  a.x -= nx * overlap * (a.invMass / total);
  a.y -= ny * overlap * (a.invMass / total);
  b.x += nx * overlap * (b.invMass / total);
  b.y += ny * overlap * (b.invMass / total);
  const rvn = (velX(b) - velX(a)) * nx + (velY(b) - velY(a)) * ny;
  if (rvn < -IMPACT_SPEED / 60) {
    const bounce = -(1 + RESTITUTION) * rvn;
    a.px += nx * bounce * (a.invMass / total);
    a.py += ny * bounce * (a.invMass / total);
    b.px -= nx * bounce * (b.invMass / total);
    b.py -= ny * bounce * (b.invMass / total);
    events.spark = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, hard: -rvn };
  }
}

/**
 * Push a particle out of a line segment (ground, wall, pit floor, or a plank/crate edge).
 * `friction` drags the particle's slide along the segment. `swept` (first solver pass only)
 * also catches a fast particle that jumped clean through the segment in one step — a
 * crate corner falling at 25 px a step would otherwise pass the 3 px zone around the
 * ground line and land underneath it. Returns nothing; writes the impact into `events`
 * when the hit was hard.
 */
function collideSegment(p, x1, y1, x2, y2, halfWidth, friction, events, swept) {
  if (!p.alive) return;
  const ex = x2 - x1;
  const ey = y2 - y1;
  const len2 = ex * ex + ey * ey;
  let t = len2 === 0 ? 0 : ((p.x - x1) * ex + (p.y - y1) * ey) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + ex * t;
  const cy = y1 + ey * t;
  let dx = p.x - cx;
  let dy = p.y - cy;
  const min = p.r + halfWidth;
  const d2 = dx * dx + dy * dy;
  let nx;
  let ny;
  let push;
  if (d2 < min * min) {
    const d = Math.sqrt(d2);
    if (d < 1e-6) {
      // Dead centre on the segment — most often a part resting exactly on the edge it sits
      // on. Push it back out the side it came from (its last position), not blindly
      // upward: upward is wrong for a corner touching the side of the box next to it.
      const ox = p.px - cx;
      const oy = p.py - cy;
      const od = Math.hypot(ox, oy);
      if (od > 1e-6) {
        nx = ox / od;
        ny = oy / od;
      } else {
        nx = 0;
        ny = -1;
      }
    } else {
      nx = dx / d;
      ny = dy / d;
    }
    push = min - d;
  } else if (swept && len2 > 0) {
    // Did the particle's last step carry it through the segment's line? Only when the
    // crossing falls inside the segment: a particle that went around an end is left alone.
    const len = Math.sqrt(len2);
    const lnx = -ey / len;
    const lny = ex / len;
    const d0 = (p.px - x1) * lnx + (p.py - y1) * lny;
    const d1 = (p.x - x1) * lnx + (p.y - y1) * lny;
    if (d0 !== 0 && d1 !== 0 && Math.sign(d0) !== Math.sign(d1)) {
      const u = d0 / (d0 - d1);
      const crossX = p.px + (p.x - p.px) * u;
      const crossY = p.py + (p.y - p.py) * u;
      const along = ((crossX - x1) * ex + (crossY - y1) * ey) / len;
      if (along >= -min && along <= len + min) {
        // The current position is on the far side; the push brings it back to the surface
        // on the side it came from: from d1 to +min (or -min) along that side's normal.
        nx = d0 > 0 ? lnx : -lnx;
        ny = d0 > 0 ? lny : -lny;
        push = min + Math.abs(d1);
      } else return;
    } else return;
  } else return;
  p.x += nx * push;
  p.y += ny * push;
  // Velocity, from before the push: bounce off the segment when the hit was hard, then
  // bleed off the slide along it by the friction. Written once, from one velocity read.
  let nvx = velX(p);
  let nvy = velY(p);
  const vn = nvx * nx + nvy * ny;
  if (vn < -IMPACT_SPEED / 60) {
    const bounce = -(1 + RESTITUTION) * vn;
    nvx += nx * bounce;
    nvy += ny * bounce;
  }
  const vn2 = nvx * nx + nvy * ny;
  const tvx = (nvx - nx * vn2) * (1 - friction);
  const tvy = (nvy - ny * vn2) * (1 - friction);
  p.px = p.x - (nx * vn2 + tvx);
  p.py = p.y - (ny * vn2 + tvy);
  if (vn < -IMPACT_SPEED / 60) {
    events.spark = { x: p.x, y: p.y, hard: -vn };
  }
}

export function createWorld(random) {
  const particles = [];
  const constraints = [];
  const bodies = [];
  const sparks = [];
  const state = {
    particles,
    constraints,
    bodies,
    sparks,
    mode: 'free',
    tool: 'ball',
    gravityOn: true,
    partsUsed: 0,
    challenge: { phase: 'build', timer: 0, partsAtTest: 0, weightBody: -1 },
    preview: null,
    pendingPin: -1,
    hover: -1,
    elapsed: 0,
  };

  function bodyCount() {
    let n = 0;
    for (const b of bodies) if (b.alive && b.kind !== KIND_ANCHOR && b.kind !== KIND_WEIGHT) n += 1;
    return n;
  }

  function refreshParts() {
    state.partsUsed = bodyCount();
  }

  function addBody(kind, ps, extra) {
    const body = { kind, ps, alive: true, angle: 0, ...(extra ?? {}) };
    bodies.push(body);
    // Which kind of body a particle belongs to, for the collision rules: two crate
    // corners never collide with each other (their contact is corner-on-edge), so a
    // stack does not fight itself.
    for (const pi of ps) particles[pi].bodyKind = kind;
    refreshParts();
    return bodies.length - 1;
  }

  function particleCount() {
    let n = 0;
    for (const p of particles) if (p.alive) n += 1;
    return n;
  }

  function addBall(x, y, r, colorIndex) {
    if (particleCount() >= LIMITS.particles || bodies.length >= LIMITS.bodies) return -1;
    const mass = r * r * 0.02;
    const i = addParticle(particles, x, y, mass, r, 0.005);
    return addBody(KIND_BALL, [i], { r, color: colorIndex ?? Math.floor(random() * 6) });
  }

  function addWheel(x, y, r) {
    if (particleCount() >= LIMITS.particles || bodies.length >= LIMITS.bodies) return -1;
    const mass = r * r * 0.02;
    const i = addParticle(particles, x, y, mass, r, 0.001);
    return addBody(KIND_WHEEL, [i], { r });
  }

  function addWeight(x, y) {
    const r = WEIGHT.r;
    const mass = r * r * 0.02 * WEIGHT.massBoost;
    const i = addParticle(particles, x, y, mass, r, 0.005);
    const body = addBody(KIND_WEIGHT, [i], { r });
    particles[i].px = x - WEIGHT.speed * STEP;
    return body;
  }

  function addBox(x, y, size, angle) {
    if (particleCount() + 4 > LIMITS.particles || bodies.length >= LIMITS.bodies) return -1;
    const h = size / 2;
    const c = Math.cos(angle || 0);
    const s = Math.sin(angle || 0);
    const corner = (dx, dy) => {
      const rx = x + dx * c - dy * s;
      const ry = y + dx * s + dy * c;
      // Small corners: a crate's collision surface is its edges, and a fat corner would
      // shove a neighbour crate away from a flush stack.
      return addParticle(particles, rx, ry, size * size * 0.0001, 3, 0.01);
    };
    const ps = [corner(-h, -h), corner(h, -h), corner(h, h), corner(-h, h)];
    for (let e = 0; e < 4; e += 1) addConstraint(constraints, ps[e], ps[(e + 1) % 4], size, 'rigid');
    addConstraint(constraints, ps[0], ps[2], size * Math.SQRT2, 'rigid');
    addConstraint(constraints, ps[1], ps[3], size * Math.SQRT2, 'rigid');
    return addBody(KIND_BOX, ps, { size });
  }

  function addPlank(x1, y1, x2, y2) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < PLANK.minLen || particleCount() + 2 > LIMITS.particles || bodies.length >= LIMITS.bodies) return -1;
    const mass = len * 0.02;
    // The ends are joints, not bumps: a small radius, so a ball rolling onto a plank
    // meets its edge, not a round knob at each end.
    const a = addParticle(particles, x1, y1, mass / 2, 3, 0.008);
    const b = addParticle(particles, x2, y2, mass / 2, 3, 0.008);
    addConstraint(constraints, a, b, len, 'rigid');
    return addBody(KIND_PLANK, [a, b], { len });
  }

  function addRope(x1, y1, x2, y2) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 20 || particleCount() > LIMITS.particles - 4 || bodies.length >= LIMITS.bodies) return -1;
    const count = Math.max(2, Math.round(len / ROPE.spacing));
    const ps = [];
    for (let i = 0; i <= count; i += 1) {
      const t = i / count;
      ps.push(addParticle(particles, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 0.4, 3, 0.01));
    }
    for (let i = 0; i < count; i += 1) addConstraint(constraints, ps[i], ps[i + 1], len / count, 'rope');
    return addBody(KIND_ROPE, ps, {});
  }

  function addAnchor(x, y) {
    if (particleCount() >= LIMITS.particles || bodies.length >= LIMITS.bodies) return -1;
    const i = addParticle(particles, x, y, 0, 5, 0);
    return addBody(KIND_ANCHOR, [i], {});
  }

  /** Tie two particles together at their current distance; a pin to an anchor holds a part in place. */
  function addPin(a, b) {
    if (a === b || a < 0 || b < 0) return -1;
    const pa = particles[a];
    const pb = particles[b];
    if (!pa || !pb || !pa.alive || !pb.alive) return -1;
    for (const c of constraints) {
      if (c.alive && c.kind === 'pin' && ((c.a === a && c.b === b) || (c.a === b && c.b === a))) return -1;
    }
    const rest = Math.hypot(pb.x - pa.x, pb.y - pa.y);
    return addConstraint(constraints, a, b, rest, 'pin');
  }

  function removeBody(index) {
    const body = bodies[index];
    if (!body || !body.alive) return;
    body.alive = false;
    for (const pi of body.ps) {
      if (particles[pi]) particles[pi].alive = false;
    }
    for (const c of constraints) {
      if (!c.alive) continue;
      if (body.ps.includes(c.a) || body.ps.includes(c.b)) c.alive = false;
    }
    if (state.pendingPin >= 0 && body.ps.includes(state.pendingPin)) state.pendingPin = -1;
    refreshParts();
  }

  function clearAll() {
    for (let i = 0; i < bodies.length; i += 1) bodies[i].alive = false;
    for (const p of particles) p.alive = false;
    for (const c of constraints) c.alive = false;
    state.challenge.phase = 'build';
    state.challenge.weightBody = -1;
    state.pendingPin = -1;
    state.preview = null;
    sparks.length = 0;
    refreshParts();
  }

  function setMode(mode) {
    if (mode !== 'free' && mode !== 'challenge') return;
    if (state.mode === mode) return;
    state.mode = mode;
    clearAll();
  }

  /** The static walls, ground and (in challenge mode) the gap and its pit. */
  function staticSegments() {
    const segs = [
      { x1: -40, y1: -40, x2: -40, y2: FIELD.height + 40 },
      { x1: FIELD.width + 40, y1: -40, x2: FIELD.width + 40, y2: FIELD.height + 40 },
    ];
    if (state.mode === 'challenge') {
      segs.push(
        { x1: -40, y1: FIELD.groundY, x2: GAP.x0, y2: FIELD.groundY },
        { x1: GAP.x1, y1: FIELD.groundY, x2: FIELD.width + 40, y2: FIELD.groundY },
        { x1: GAP.x0, y1: FIELD.groundY, x2: GAP.x0, y2: GAP.floorY },
        { x1: GAP.x1, y1: FIELD.groundY, x2: GAP.x1, y2: GAP.floorY },
        { x1: GAP.x0, y1: GAP.floorY, x2: GAP.x1, y2: GAP.floorY },
      );
    } else {
      segs.push({ x1: -40, y1: FIELD.groundY, x2: FIELD.width + 40, y2: FIELD.groundY });
    }
    return segs;
  }

  /** The edges of planks and crates, which other particles can rest on. */
  function dynamicEdges() {
    const edges = [];
    for (const body of bodies) {
      if (!body.alive) continue;
      if (body.kind === KIND_PLANK && body.ps.length === 2) {
        const a = particles[body.ps[0]];
        const b = particles[body.ps[1]];
        if (a.alive && b.alive) edges.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, hw: PLANK.halfWidth, body });
      } else if (body.kind === KIND_BOX && body.ps.length === 4) {
        for (let e = 0; e < 4; e += 1) {
          const a = particles[body.ps[e]];
          const b = particles[body.ps[(e + 1) % 4]];
          // The edge line is the crate's surface: no half-width, so two crates placed
          // flush do not overlap in collision terms the way fat edges would.
          if (a.alive && b.alive) edges.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, hw: 0, body });
        }
      }
    }
    return edges;
  }

  function solveConstraint(c) {
    const a = particles[c.a];
    const b = particles[c.b];
    if (!a.alive || !b.alive) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) return;
    if (c.kind === 'rope' && dist <= c.rest) return;
    const diff = (dist - c.rest) / dist;
    const total = a.invMass + b.invMass;
    if (total === 0) return;
    a.x += dx * diff * (a.invMass / total);
    a.y += dy * diff * (a.invMass / total);
    b.x -= dx * diff * (b.invMass / total);
    b.y -= dy * diff * (b.invMass / total);
  }

  function addSpark(x, y, hard) {
    if (sparks.length >= LIMITS.sparks) sparks.shift();
    const angle = random() * Math.PI * 2;
    const speed = 40 + random() * 120 * Math.min(1, hard / 300);
    sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 60, life: 0.35 });
  }

  function stepChallenge(dt, events) {
    const ch = state.challenge;
    if (state.mode !== 'challenge' || ch.phase !== 'testing') return events;
    ch.timer += dt;
    const weight = bodies[ch.weightBody];
    if (!weight || !weight.alive) {
      ch.phase = 'failed';
      return events | EVENT_FAILED;
    }
    const p = particles[weight.ps[0]];
    if (p.x > GAP.x1 + 30 && p.y > FIELD.groundY - 70 && Math.abs(velX(p)) < 220) {
      ch.phase = 'held';
      return events | EVENT_HELD;
    }
    if (p.y > GAP.floorY - 10 || p.y > FIELD.height + 20) {
      ch.phase = 'failed';
      return events | EVENT_FAILED;
    }
    if (ch.timer >= TEST_TIMEOUT) {
      ch.phase = p.x > GAP.x1 + 30 ? 'held' : 'failed';
      return events | (ch.phase === 'held' ? EVENT_HELD : EVENT_FAILED);
    }
    return events;
  }

  /** Drop the weight ball and start the clock. Only in challenge mode, while building. */
  function startTest() {
    if (state.mode !== 'challenge' || state.challenge.phase !== 'build') return false;
    if (state.challenge.weightBody >= 0) {
      const old = bodies[state.challenge.weightBody];
      if (old && old.alive) return false;
    }
    state.challenge.weightBody = addWeight(WEIGHT.startX, WEIGHT.startY);
    state.challenge.partsAtTest = bodyCount();
    state.challenge.timer = 0;
    state.challenge.phase = 'testing';
    state.preview = null;
    state.pendingPin = -1;
    return true;
  }

  function step(dt) {
    let events = 0;
    state.elapsed += dt;
    const gravity = state.gravityOn ? GRAVITY : 0;
    const accel = gravity * dt * dt;
    for (const p of particles) {
      if (!p.alive || p.invMass === 0) continue;
      const vx = (p.x - p.px) * DAMPING;
      const vy = (p.y - p.py) * DAMPING;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + accel;
    }
    const statics = staticSegments();
    // Union-find over the constraints: particles tied together (a plank's ends, a rope's
    // links, a pin's two ends, a joint's whole cluster) never collide with each other.
    // Without it a joint's particles fight their own pins: a particle sitting exactly on
    // another body's edge is shoved up by the edge's push, the pin drags it back, and the
    // joint ratchets away a little every step.
    const parent = new Int32Array(particles.length);
    for (let i = 0; i < particles.length; i += 1) parent[i] = i;
    const find = (x) => {
      let root = x;
      while (parent[root] !== root) root = parent[root];
      while (parent[x] !== root) {
        const next = parent[x];
        parent[x] = root;
        x = next;
      }
      return root;
    };
    for (const c of constraints) {
      if (!c.alive) continue;
      const ra = find(c.a);
      const rb = find(c.b);
      if (ra !== rb) parent[ra] = rb;
    }
    const linked = (a, b) => find(a) === find(b);
    for (let iter = 0; iter < SOLVER_ITERATIONS; iter += 1) {
      for (const c of constraints) if (c.alive) solveConstraint(c);
      const edges = dynamicEdges();
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        if (!p.alive || p.invMass === 0) continue;
        for (const s of statics) {
          const ev = {};
          // Friction and the swept tunnelling check once a step (the first pass), not
          // once a solver iteration.
          collideSegment(p, s.x1, s.y1, s.x2, s.y2, 0, iter === 0 ? p.friction : 0, ev, iter === 0);
          if (ev.spark) events = recordImpact(ev, events);
        }
      }
      for (let i = 0; i < particles.length; i += 1) {
        const a = particles[i];
        if (!a.alive) continue;
        for (let j = i + 1; j < particles.length; j += 1) {
          const b = particles[j];
          if (!b.alive) continue;
          if (linked(i, j)) continue;
          // Two crate corners never meet as circles: their contact is a corner resting
          // on the other's edge, and the circle push fights that edge contact.
          if (a.bodyKind === KIND_BOX && b.bodyKind === KIND_BOX) continue;
          const ev = {};
          collideParticles(a, b, ev);
          if (ev.spark) events = recordImpact(ev, events);
        }
      }
      for (const edge of edges) {
        for (let i = 0; i < particles.length; i += 1) {
          const p = particles[i];
          if (!p.alive || p.invMass === 0) continue;
          if (edge.body.ps.includes(i)) continue;
          // A particle of the same joint cluster (a joint's particles, a rope tied to a
          // plank) rests on the body through the pin, not by bouncing off its edge: the
          // edge would shove it away from the very point it is pinned to.
          if (linked(i, edge.body.ps[0])) continue;
          const ev = {};
          collideSegment(p, edge.x1, edge.y1, edge.x2, edge.y2, edge.hw, iter === 0 ? p.friction : 0, ev, iter === 0);
          if (ev.spark) events = recordImpact(ev, events);
        }
      }
    }
    // Wheels spin as they roll; crates and planks get their drawn angle from their particles.
    for (const body of bodies) {
      if (!body.alive) continue;
      if (body.kind === KIND_WHEEL) {
        const p = particles[body.ps[0]];
        body.angle += (velX(p) / body.r) * dt;
      } else if (body.kind === KIND_BOX && body.ps.length === 4) {
        const a = particles[body.ps[0]];
        const b = particles[body.ps[1]];
        body.angle = Math.atan2(b.y - a.y, b.x - a.x);
      }
    }
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 500 * dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    return stepChallenge(dt, events);

    function recordImpact(ev, flags) {
      addSpark(ev.spark.x, ev.spark.y, ev.spark.hard);
      return flags | EVENT_IMPACT;
    }
  }

  function reset() {
    clearAll();
    state.mode = 'free';
    state.tool = 'ball';
    state.gravityOn = true;
    state.elapsed = 0;
  }

  reset();
  return {
    state, reset, step, setMode, startTest, clearAll,
    addBall, addBox, addPlank, addWheel, addRope, addAnchor, addPin, removeBody, bodyCount,
  };
}
