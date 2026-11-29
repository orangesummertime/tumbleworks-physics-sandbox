// What the pointer does in the yard: toolbar buttons at the top, and in the playfield one
// action per tool — drop a ball, box or wheel, drag a plank or a rope, pin parts together, or
// erase a part. A drag's live preview lives on the world's state so the renderer can show it.
import { BALL, FIELD, PLANK, ROPE, TOOLBAR } from './config.js';

const PIN_REACH = 30;
const ERASE_REACH = 26;

/** The nearest live particle to (x, y), within `reach`, or -1. */
function nearestParticle(state, x, y, reach) {
  let best = -1;
  let bestD = reach;
  for (let i = 0; i < state.particles.length; i += 1) {
    const p = state.particles[i];
    if (!p.alive) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** The body whose part lies under (x, y): a particle close by, or a point on a plank or crate edge. */
function bodyAt(state, x, y) {
  const pi = nearestParticle(state, x, y, ERASE_REACH);
  if (pi >= 0) {
    for (let i = 0; i < state.bodies.length; i += 1) {
      const body = state.bodies[i];
      if (body.alive && body.ps.includes(pi)) return i;
    }
  }
  for (let i = 0; i < state.bodies.length; i += 1) {
    const body = state.bodies[i];
    if (!body.alive || body.kind !== 'plank') continue;
    const a = state.particles[body.ps[0]];
    const b = state.particles[body.ps[1]];
    if (!a.alive || !b.alive) continue;
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const len2 = ex * ex + ey * ey;
    if (len2 === 0) continue;
    const t = Math.max(0, Math.min(1, ((x - a.x) * ex + (y - a.y) * ey) / len2));
    const cx = a.x + ex * t;
    const cy = a.y + ey * t;
    if (Math.hypot(x - cx, y - cy) < PLANK.halfWidth + 10) return i;
  }
  return -1;
}

function clampYard(x, y) {
  return {
    x: Math.max(12, Math.min(FIELD.width - 12, x)),
    y: Math.max(TOOLBAR.height + 12, Math.min(FIELD.height - 12, y)),
  };
}

export function createToolHandler(world, hitButton) {
  const state = world.state;
  let drag = null;

  /** A toolbar button was clicked; returns true when it handled the click. */
  function toolbarClick(x, y) {
    const id = hitButton(x, y);
    if (id === null) return false;
    if (id.startsWith('tool:')) {
      state.tool = id.slice(5);
      state.pendingPin = -1;
      state.preview = null;
      drag = null;
    } else if (id === 'mode:free') {
      world.setMode('free');
    } else if (id === 'mode:challenge') {
      world.setMode('challenge');
    } else if (id === 'weight') {
      world.startTest();
    } else if (id === 'gravity') {
      state.gravityOn = !state.gravityOn;
    }
    return true;
  }

  function pointerDown(x, y, button, shift) {
    if (button === 2) {
      state.pendingPin = -1;
      state.preview = null;
      drag = null;
      return;
    }
    if (y < TOOLBAR.height) {
      toolbarClick(x, y);
      return;
    }
    const at = clampYard(x, y);
    const tool = state.tool;
    if (tool === 'ball') {
      const r = shift ? BALL.bigR : BALL.defaultR;
      const body = world.addBall(at.x, at.y, r, undefined);
      if (body >= 0) drag = { kind: 'ball', body, x: at.x, y: at.y };
    } else if (tool === 'box') {
      world.addBox(at.x, at.y, 48, 0);
    } else if (tool === 'wheel') {
      world.addWheel(at.x, at.y, 30);
    } else if (tool === 'plank') {
      drag = { kind: 'plank', x0: at.x, y0: at.y, x1: at.x, y1: at.y };
      state.preview = { kind: 'plank', x0: at.x, y0: at.y, x1: at.x, y1: at.y };
    } else if (tool === 'rope') {
      drag = { kind: 'rope', x0: at.x, y0: at.y, x1: at.x, y1: at.y };
      state.preview = { kind: 'rope', x0: at.x, y0: at.y, x1: at.x, y1: at.y };
    } else if (tool === 'pin') {
      const pi = nearestParticle(state, at.x, at.y, PIN_REACH);
      if (pi < 0 && state.pendingPin < 0) {
        // Nothing there: bolt an anchor to the sky, then pin from it next click.
        const anchor = world.addAnchor(at.x, at.y);
        if (anchor >= 0) state.pendingPin = state.bodies[anchor].ps[0];
      } else if (pi < 0) {
        const anchor = world.addAnchor(at.x, at.y);
        if (anchor >= 0) {
          world.addPin(state.pendingPin, state.bodies[anchor].ps[0]);
          state.pendingPin = -1;
        }
      } else if (state.pendingPin < 0) {
        state.pendingPin = pi;
      } else {
        world.addPin(state.pendingPin, pi);
        state.pendingPin = -1;
      }
    } else if (tool === 'erase') {
      const body = bodyAt(state, at.x, at.y);
      if (body >= 0) world.removeBody(body);
    }
  }

  function pointerMove(x, y) {
    const at = clampYard(x, y);
    state.mouse = { x: at.x, y: at.y };
    if (state.tool === 'pin') state.hover = nearestParticle(state, at.x, at.y, PIN_REACH);
    else state.hover = -1;
    if (!drag) return;
    if (drag.kind === 'ball') {
      const body = state.bodies[drag.body];
      if (body && body.alive) {
        const r = Math.max(BALL.minR, Math.min(BALL.maxR, Math.hypot(at.x - drag.x, at.y - drag.y)));
        const p = state.particles[body.ps[0]];
        p.r = r;
        body.r = r;
        state.preview = { kind: 'ball', x1: drag.x, y1: drag.y, r };
      }
    } else if (drag.kind === 'plank' || drag.kind === 'rope') {
      drag.x1 = at.x;
      drag.y1 = at.y;
      state.preview = { kind: drag.kind, x0: drag.x0, y0: drag.y0, x1: at.x, y1: at.y };
    }
  }

  function pointerUp(x, y) {
    if (!drag) return;
    const at = clampYard(x, y);
    if (drag.kind === 'plank') {
      const len = Math.hypot(at.x - drag.x0, at.y - drag.y0);
      if (len >= PLANK.minLen) {
        const ux = (at.x - drag.x0) / len;
        const uy = (at.y - drag.y0) / len;
        const use = Math.min(len, PLANK.maxLen);
        world.addPlank(drag.x0, drag.y0, drag.x0 + ux * use, drag.y0 + uy * use);
      }
    } else if (drag.kind === 'rope') {
      const len = Math.hypot(at.x - drag.x0, at.y - drag.y0);
      if (len >= 20) {
        const ux = (at.x - drag.x0) / len;
        const uy = (at.y - drag.y0) / len;
        const use = Math.min(len, ROPE.maxLen);
        world.addRope(drag.x0, drag.y0, drag.x0 + ux * use, drag.y0 + uy * use);
      }
    }
    state.preview = null;
    drag = null;
  }

  return { pointerDown, pointerMove, pointerUp };
}
