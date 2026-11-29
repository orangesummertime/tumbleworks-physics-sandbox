// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Flat shapes with shaded edges, canvas text for the toolbar, hints and panels.
import { BALL_COLORS, FIELD, FONT, GAP, PALETTE, PLANK, TOOLBAR, TOOLS } from './config.js';
import { KIND_ANCHOR, KIND_BALL, KIND_BOX, KIND_PLANK, KIND_ROPE, KIND_WEIGHT, KIND_WHEEL } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULT = 'result';

/** The panel's width; its height grows with its lines: room for the title, the lines and the prompt. */
const PANEL = { width: 640, top: 138, line: 32, bottom: 76 };
const HINT_Y = 712;

/** Toolbar buttons, in the order config.js lays them out, with their hit rectangles. */
export function toolbarButtons() {
  const buttons = [];
  for (let i = 0; i < TOOLS.length; i += 1) {
    buttons.push({
      id: `tool:${TOOLS[i].id}`,
      x: TOOLBAR.buttonX + i * (TOOLBAR.buttonW + TOOLBAR.buttonGap),
      y: TOOLBAR.buttonY,
      w: TOOLBAR.buttonW,
      h: TOOLBAR.buttonH,
    });
  }
  buttons.push({ id: 'mode:free', x: TOOLBAR.modeX, y: TOOLBAR.buttonY, w: TOOLBAR.modeW, h: TOOLBAR.buttonH });
  buttons.push({ id: 'mode:challenge', x: TOOLBAR.modeX + TOOLBAR.modeW + TOOLBAR.buttonGap, y: TOOLBAR.buttonY, w: TOOLBAR.modeW, h: TOOLBAR.buttonH });
  buttons.push({ id: 'weight', x: TOOLBAR.weightX, y: TOOLBAR.buttonY, w: TOOLBAR.weightW, h: TOOLBAR.buttonH });
  buttons.push({ id: 'gravity', x: TOOLBAR.gravityX, y: TOOLBAR.buttonY, w: TOOLBAR.gravityW, h: TOOLBAR.buttonH });
  return buttons;
}

function hitButton(x, y) {
  for (const b of toolbarButtons()) {
    if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) return b.id;
  }
  return null;
}

function roundRect(context, x, y, w, h, r) {
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  let skyGradient = null;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
    skyGradient = null;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight ? '700 ' : ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? '700 ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawBackdrop() {
    if (!skyGradient) {
      skyGradient = context.createLinearGradient(0, 0, 0, FIELD.height);
      skyGradient.addColorStop(0, PALETTE.skyTop);
      skyGradient.addColorStop(1, PALETTE.skyBottom);
    }
    context.fillStyle = skyGradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // A low moon, far hills, and a dotted grid so empty space still reads as a workshop yard.
    context.fillStyle = '#f5edd0';
    context.beginPath();
    context.arc(1120, 130, 34, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.hillFar;
    context.beginPath();
    context.moveTo(0, FIELD.groundY);
    context.quadraticCurveTo(320, 480, 640, FIELD.groundY);
    context.quadraticCurveTo(960, 540, 1280, FIELD.groundY);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.hillNear;
    context.beginPath();
    context.moveTo(0, FIELD.groundY);
    context.quadraticCurveTo(420, 560, 840, FIELD.groundY);
    context.quadraticCurveTo(1080, 580, 1280, FIELD.groundY);
    context.closePath();
    context.fill();
    context.fillStyle = 'rgba(255,255,255,0.05)';
    for (let gx = 40; gx < FIELD.width; gx += 80) {
      for (let gy = 100; gy < FIELD.groundY - 20; gy += 80) {
        context.fillRect(gx, gy, 2, 2);
      }
    }
  }

  function drawGround(state) {
    const gy = FIELD.groundY;
    if (state.mode === 'challenge') {
      context.fillStyle = PALETTE.pit;
      context.fillRect(GAP.x0, gy, GAP.x1 - GAP.x0, GAP.floorY - gy + 24);
      context.fillStyle = PALETTE.ground;
      context.fillRect(0, gy, GAP.x0, FIELD.height - gy);
      context.fillRect(GAP.x1, gy, FIELD.width - GAP.x1, FIELD.height - gy);
      context.fillStyle = PALETTE.groundTop;
      context.fillRect(0, gy, GAP.x0, 8);
      context.fillRect(GAP.x1, gy, FIELD.width - GAP.x1, 8);
      context.fillStyle = '#3a2c1c';
      context.fillRect(GAP.x0, GAP.floorY, GAP.x1 - GAP.x0, 6);
      drawFlag(GAP.x0 - 26, gy, 'START', PALETTE.flagStart);
      drawFlag(GAP.x1 + 8, gy, 'GOAL', PALETTE.flagGoal);
    } else {
      context.fillStyle = PALETTE.ground;
      context.fillRect(0, gy, FIELD.width, FIELD.height - gy);
      context.fillStyle = PALETTE.groundTop;
      context.fillRect(0, gy, FIELD.width, 8);
    }
    // Dirt speckles on the ground.
    context.fillStyle = 'rgba(0,0,0,0.18)';
    for (let gx = 24; gx < FIELD.width; gx += 64) {
      context.fillRect(gx, gy + 26, 10, 4);
      context.fillRect(gx + 30, gy + 48, 7, 3);
    }
  }

  function drawFlag(x, groundY, label, color) {
    context.strokeStyle = '#d8dee9';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(x, groundY);
    context.lineTo(x, groundY - 52);
    context.stroke();
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(x, groundY - 52);
    context.lineTo(x + 34, groundY - 44);
    context.lineTo(x, groundY - 34);
    context.closePath();
    context.fill();
    text(label, x + 17, groundY - 58, 14, color, 'center', true);
  }

  function drawBallBody(p, color, outline) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = outline;
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = 'rgba(255,255,255,0.35)';
    context.beginPath();
    context.arc(p.x - p.r * 0.35, p.y - p.r * 0.4, p.r * 0.28, 0, Math.PI * 2);
    context.fill();
  }

  function drawBodies(state) {
    const { particles, bodies, constraints } = state;
    // Ropes first, under the parts they hang.
    for (const body of bodies) {
      if (!body.alive || body.kind !== KIND_ROPE) continue;
      context.strokeStyle = PALETTE.rope;
      context.lineWidth = 3;
      context.beginPath();
      let started = false;
      for (const pi of body.ps) {
        const p = particles[pi];
        if (!p.alive) continue;
        if (!started) {
          context.moveTo(p.x, p.y);
          started = true;
        } else context.lineTo(p.x, p.y);
      }
      context.stroke();
    }
    for (const body of bodies) {
      if (!body.alive) continue;
      if (body.kind === KIND_BALL) {
        const p = particles[body.ps[0]];
        if (p.alive) drawBallBody(p, BALL_COLORS[body.color % BALL_COLORS.length], 'rgba(0,0,0,0.35)');
      } else if (body.kind === KIND_WEIGHT) {
        const p = particles[body.ps[0]];
        if (!p.alive) continue;
        drawBallBody(p, PALETTE.weight, '#3a414d');
        context.fillStyle = PALETTE.weightCore;
        context.beginPath();
        context.arc(p.x, p.y, p.r * 0.45, 0, Math.PI * 2);
        context.fill();
        text('10t', p.x, p.y + 5, 13, '#eef1f5', 'center', true);
      } else if (body.kind === KIND_WHEEL) {
        const p = particles[body.ps[0]];
        if (!p.alive) continue;
        context.fillStyle = PALETTE.tire;
        context.beginPath();
        context.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = '#12151c';
        context.lineWidth = 3;
        context.stroke();
        context.strokeStyle = PALETTE.hub;
        context.lineWidth = 4;
        for (let s = 0; s < 3; s += 1) {
          const a = body.angle + (s * Math.PI * 2) / 3;
          context.beginPath();
          context.moveTo(p.x, p.y);
          context.lineTo(p.x + Math.cos(a) * (p.r - 4), p.y + Math.sin(a) * (p.r - 4));
          context.stroke();
        }
        context.fillStyle = PALETTE.hub;
        context.beginPath();
        context.arc(p.x, p.y, 7, 0, Math.PI * 2);
        context.fill();
      } else if (body.kind === KIND_BOX) {
        const pts = body.ps.map((pi) => particles[pi]).filter((p) => p.alive);
        if (pts.length !== 4) continue;
        context.fillStyle = PALETTE.crate;
        context.beginPath();
        context.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < 4; i += 1) context.lineTo(pts[i].x, pts[i].y);
        context.closePath();
        context.fill();
        context.strokeStyle = PALETTE.crateDark;
        context.lineWidth = 3;
        context.stroke();
        context.strokeStyle = 'rgba(138,90,40,0.7)';
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(pts[0].x, pts[0].y);
        context.lineTo(pts[2].x, pts[2].y);
        context.moveTo(pts[1].x, pts[1].y);
        context.lineTo(pts[3].x, pts[3].y);
        context.stroke();
      } else if (body.kind === KIND_PLANK) {
        const a = particles[body.ps[0]];
        const b = particles[body.ps[1]];
        if (!a.alive || !b.alive) continue;
        context.strokeStyle = PALETTE.wood;
        context.lineWidth = PLANK.halfWidth * 2;
        context.lineCap = 'round';
        context.beginPath();
        context.moveTo(a.x, a.y);
        context.lineTo(b.x, b.y);
        context.stroke();
        context.strokeStyle = PALETTE.woodDark;
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(a.x, a.y);
        context.lineTo(b.x, b.y);
        context.stroke();
        context.fillStyle = PALETTE.woodDark;
        context.beginPath();
        context.arc(a.x, a.y, 3, 0, Math.PI * 2);
        context.arc(b.x, b.y, 3, 0, Math.PI * 2);
        context.fill();
      } else if (body.kind === KIND_ANCHOR) {
        const p = particles[body.ps[0]];
        if (!p.alive) continue;
        context.fillStyle = PALETTE.steel;
        context.beginPath();
        context.arc(p.x, p.y, 8, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = PALETTE.steelDark;
        context.lineWidth = 2;
        context.stroke();
        context.beginPath();
        context.moveTo(p.x - 5, p.y);
        context.lineTo(p.x + 5, p.y);
        context.moveTo(p.x, p.y - 5);
        context.lineTo(p.x, p.y + 5);
        context.stroke();
      }
    }
    // Pins: a gold bolt at each end of a pin constraint.
    for (const c of constraints) {
      if (!c.alive || c.kind !== 'pin') continue;
      for (const pi of [c.a, c.b]) {
        const p = particles[pi];
        if (!p.alive) continue;
        context.fillStyle = PALETTE.pin;
        context.beginPath();
        context.arc(p.x, p.y, 5, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = '#8a6d00';
        context.lineWidth = 1.5;
        context.stroke();
      }
    }
    // Impact sparks.
    for (const s of state.sparks) {
      context.fillStyle = `rgba(255,213,74,${Math.max(0, s.life / 0.35).toFixed(2)})`;
      context.fillRect(s.x - 2, s.y - 2, 4, 4);
    }
  }

  function drawPreview(state) {
    const preview = state.preview;
    const mouse = state.mouse;
    if (preview && preview.kind === 'plank') {
      const len = Math.hypot(preview.x1 - preview.x0, preview.y1 - preview.y0);
      context.strokeStyle = len >= 30 && len <= 280 ? 'rgba(176,122,62,0.85)' : 'rgba(229,83,75,0.85)';
      context.lineWidth = PLANK.halfWidth * 2;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(preview.x0, preview.y0);
      context.lineTo(preview.x1, preview.y1);
      context.stroke();
      text(`${Math.round(len)} px`, (preview.x0 + preview.x1) / 2, (preview.y0 + preview.y1) / 2 - 14, 14, PALETTE.text, 'center');
    } else if (preview && preview.kind === 'rope') {
      context.strokeStyle = 'rgba(216,196,154,0.85)';
      context.setLineDash([6, 5]);
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(preview.x0, preview.y0);
      context.lineTo(preview.x1, preview.y1);
      context.stroke();
      context.setLineDash([]);
    } else if (preview && preview.kind === 'ball') {
      context.strokeStyle = 'rgba(238,241,245,0.8)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(preview.x1, preview.y1, preview.r, 0, Math.PI * 2);
      context.stroke();
    }
    if (state.tool === 'pin' && state.pendingPin >= 0) {
      const p = state.particles[state.pendingPin];
      if (p && p.alive && mouse) {
        context.strokeStyle = PALETTE.pin;
        context.setLineDash([5, 4]);
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(p.x, p.y);
        context.lineTo(mouse.x, mouse.y);
        context.stroke();
        context.setLineDash([]);
        text('click a part or empty space to pin here', mouse.x + 14, mouse.y - 10, 14, PALETTE.pin, 'left');
      }
    }
    if (state.tool === 'pin' && state.hover >= 0) {
      const p = state.particles[state.hover];
      if (p && p.alive) {
        context.strokeStyle = PALETTE.pin;
        context.lineWidth = 2;
        context.beginPath();
        context.arc(p.x, p.y, p.r + 6, 0, Math.PI * 2);
        context.stroke();
      }
    }
  }

  function drawToolIcon(toolId, cx, cy) {
    context.save();
    context.translate(cx, cy);
    if (toolId === 'ball') {
      drawBallBody({ x: 0, y: 2, r: 11 }, '#e5534b', 'rgba(0,0,0,0.35)');
    } else if (toolId === 'box') {
      context.fillStyle = PALETTE.crate;
      context.fillRect(-11, -9, 22, 22);
      context.strokeStyle = PALETTE.crateDark;
      context.lineWidth = 2;
      context.strokeRect(-11, -9, 22, 22);
    } else if (toolId === 'plank') {
      context.strokeStyle = PALETTE.wood;
      context.lineWidth = 7;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(-14, 10);
      context.lineTo(14, -10);
      context.stroke();
    } else if (toolId === 'wheel') {
      context.fillStyle = PALETTE.tire;
      context.beginPath();
      context.arc(0, 0, 12, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.hub;
      context.beginPath();
      context.arc(0, 0, 4, 0, Math.PI * 2);
      context.fill();
    } else if (toolId === 'pin') {
      context.fillStyle = PALETTE.pin;
      context.beginPath();
      context.arc(0, 0, 7, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#8a6d00';
      context.lineWidth = 1.5;
      context.stroke();
    } else if (toolId === 'rope') {
      context.strokeStyle = PALETTE.rope;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(-14, -12);
      context.quadraticCurveTo(0, 12, 14, -12);
      context.stroke();
    } else if (toolId === 'erase') {
      context.strokeStyle = '#e5534b';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(-9, -9);
      context.lineTo(9, 9);
      context.moveTo(9, -9);
      context.lineTo(-9, 9);
      context.stroke();
    }
    context.restore();
  }

  function drawToolbar(state) {
    context.fillStyle = PALETTE.toolbar;
    context.fillRect(0, 0, FIELD.width, TOOLBAR.height);
    context.fillStyle = PALETTE.toolbarEdge;
    context.fillRect(0, TOOLBAR.height - 2, FIELD.width, 2);
    for (let i = 0; i < TOOLS.length; i += 1) {
      const tool = TOOLS[i];
      const x = TOOLBAR.buttonX + i * (TOOLBAR.buttonW + TOOLBAR.buttonGap);
      const active = state.tool === tool.id;
      context.fillStyle = active ? PALETTE.buttonActive : PALETTE.button;
      roundRect(context, x, TOOLBAR.buttonY, TOOLBAR.buttonW, TOOLBAR.buttonH, 8);
      context.fill();
      if (active) {
        context.strokeStyle = PALETTE.accent;
        context.lineWidth = 2;
        roundRect(context, x, TOOLBAR.buttonY, TOOLBAR.buttonW, TOOLBAR.buttonH, 8);
        context.stroke();
      }
      drawToolIcon(tool.id, x + TOOLBAR.buttonW / 2, TOOLBAR.buttonY + 17);
      text(tool.label, x + TOOLBAR.buttonW / 2, TOOLBAR.buttonY + 42, 12, PALETTE.buttonText, 'center');
      text(tool.key, x + TOOLBAR.buttonW - 7, TOOLBAR.buttonY + 13, 10, PALETTE.muted, 'right');
    }
    const modeButton = (id, label, active) => {
      const x = id === 'mode:free' ? TOOLBAR.modeX : TOOLBAR.modeX + TOOLBAR.modeW + TOOLBAR.buttonGap;
      context.fillStyle = active ? PALETTE.buttonActive : PALETTE.button;
      roundRect(context, x, TOOLBAR.buttonY, TOOLBAR.modeW, TOOLBAR.buttonH, 8);
      context.fill();
      if (active) {
        context.strokeStyle = PALETTE.accent;
        context.lineWidth = 2;
        roundRect(context, x, TOOLBAR.buttonY, TOOLBAR.modeW, TOOLBAR.buttonH, 8);
        context.stroke();
      }
      text(label, x + TOOLBAR.modeW / 2, TOOLBAR.buttonY + 30, 13, PALETTE.buttonText, 'center', active);
    };
    modeButton('mode:free', 'Free Play', state.mode === 'free');
    modeButton('mode:challenge', 'Bridge', state.mode === 'challenge');
    const testing = state.challenge.phase === 'testing';
    context.fillStyle = state.mode === 'challenge' && !testing ? '#4a6b35' : PALETTE.button;
    roundRect(context, TOOLBAR.weightX, TOOLBAR.buttonY, TOOLBAR.weightW, TOOLBAR.buttonH, 8);
    context.fill();
    text(testing ? 'Testing…' : 'Drop weight  [T]', TOOLBAR.weightX + TOOLBAR.weightW / 2, TOOLBAR.buttonY + 30, 13, PALETTE.buttonText, 'center');
    context.fillStyle = PALETTE.button;
    roundRect(context, TOOLBAR.gravityX, TOOLBAR.buttonY, TOOLBAR.gravityW, TOOLBAR.buttonH, 8);
    context.fill();
    text(`Gravity ${state.gravityOn ? 'ON' : 'OFF'}  [G]`, TOOLBAR.gravityX + TOOLBAR.gravityW / 2, TOOLBAR.buttonY + 30, 13, PALETTE.buttonText, 'center');
    text(`Parts ${state.partsUsed}`, 1140, 30, 16, PALETTE.text, 'left', true);
    if (state.mode === 'challenge' && state.challenge.phase === 'testing') {
      text(`Test ${Math.max(0, 8 - state.challenge.timer).toFixed(1)}s`, 1140, 50, 13, PALETTE.accent, 'left');
    }
  }

  function drawHints(state) {
    const tool = TOOLS.find((t) => t.id === state.tool);
    let hint = tool ? tool.hint : '';
    if (state.mode === 'challenge' && state.challenge.phase === 'build') {
      hint = 'Bridge the gap! Planks + pins across, then Drop weight [T].  ';
    } else if (state.mode === 'challenge' && state.challenge.phase === 'testing') {
      hint = 'The weight is rolling — hold on…';
    }
    text(hint, 16, HINT_Y, 15, PALETTE.muted, 'left');
    text('Space pause · C clear · B mode · M sound', FIELD.width - 16, HINT_Y, 15, PALETTE.muted, 'right');
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(10,14,24,0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    roundRect(context, x, y, PANEL.width, height, 12);
    context.fill();
    context.strokeStyle = PALETTE.toolbarEdge;
    context.lineWidth = 2;
    roundRect(context, x, y, PANEL.width, height, 12);
    context.stroke();
    text(title, FIELD.width / 2, y + 72, 46, PALETTE.text, 'center', true);
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 34, 22, PALETTE.accent, 'center');
  }

  const TITLE_LINES = [
    'A physics sandbox: drop balls, stack crates, lay planks,',
    'pin parts together and watch it all tumble.',
    'Bridge the gap — span it, then drop the 10t weight.',
    'Tools 1–7 · Space pause · G gravity · C clear · T test',
    '',
  ];
  const PAUSED_LINES = ['The world is holding its breath.'];
  const RESULT_LINES = ['', '', ''];

  /** Paint one frame: the yard, the parts, the toolbar, then a panel for the screen. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawBackdrop();
    drawGround(state);
    drawBodies(state);
    drawPreview(state);
    drawToolbar(state);
    if (screen === SCREEN_PLAY) {
      drawHints(state);
      return;
    }
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[4] = best > 0 ? `Best bridge so far: ${best} parts` : 'No bridge has held yet — build the first one';
      drawPanel('TUMBLEWORKS', TITLE_LINES, 'Click or press Space to play');
      return;
    }
    if (screen === SCREEN_PAUSED) {
      drawHints(state);
      drawPanel('Paused', PAUSED_LINES, 'Press Space or P to carry on');
      return;
    }
    if (screen === SCREEN_RESULT) {
      const held = state.challenge.phase === 'held';
      const parts = state.challenge.partsAtTest;
      RESULT_LINES[0] = held ? `The bridge held under the 10t weight!` : 'The bridge gave way — the weight took a swim.';
      RESULT_LINES[1] = `Parts used: ${parts}${held && best > 0 ? `  ·  Best: ${best} parts` : ''}`;
      RESULT_LINES[2] = held ? 'Fewer parts, stronger bridge. Can you beat it?' : 'Add pins, shorten the span, hang a rope — then try again.';
      drawPanel(held ? 'Bridge held!' : 'Bridge failed', RESULT_LINES, 'Space: keep building  ·  R: rebuild the gap');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return {
    draw,
    hitButton,
    /** Canvas client pixels to playfield coordinates, for mouse input. */
    toLogical(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (clientX - rect.left - view.x / (window.devicePixelRatio || 1)) / (view.scale / (window.devicePixelRatio || 1)),
        y: (clientY - rect.top - view.y / (window.devicePixelRatio || 1)) / (view.scale / (window.devicePixelRatio || 1)),
      };
    },
  };
}
