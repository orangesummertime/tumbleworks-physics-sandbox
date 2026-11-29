// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between four screens: title, play, paused and challenge result.
//
// ?seed=N fixes the random colours. ?shot=start|play|build|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot; the status line then carries the scene's diagnostics for the maker.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FAILED, EVENT_HELD, EVENT_IMPACT } from './world.js';
import {
  ACTION_CLEAR, ACTION_CONFIRM, ACTION_GRAVITY, ACTION_MODE, ACTION_MUTE, ACTION_PAUSE,
  ACTION_RESET, ACTION_TEST, createInput,
} from './input.js';
import { createToolHandler } from './tools.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_RESULT, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
const tools = createToolHandler(world, (x, y) => renderer.hitButton(x, y));

// A script error while staging a screenshot must show up in the page, not just the console.
window.addEventListener('error', (event) => {
  status.textContent = `ERROR: ${event.message}`;
});

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  const ch = world.state.challenge;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      status.textContent = `shot-ready ${name} phase=${ch.phase} bodies=${world.state.bodies.filter((b) => b.alive).length} parts=${world.state.partsUsed}`;
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y) => renderer.toLogical(x, y));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let muted = false;
  let accumulator = 0;
  let last = performance.now();
  let lastParts = world.state.partsUsed;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Build with tools 1 to 7, or press B for the bridge challenge.');
  }

  function showResult() {
    screen = SCREEN_RESULT;
    const ch = world.state.challenge;
    if (ch.phase === 'held') {
      if (best === 0 || ch.partsAtTest < best) {
        best = ch.partsAtTest;
        saveBest(best);
      }
      audio.success();
      announce(`Bridge held with ${ch.partsAtTest} parts. Best ${best}.`);
    } else {
      audio.fail();
      announce('Bridge failed. Press Space to keep building.');
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    const pointer = input.pointer;
    if (pointer.justDown) {
      audio.unlock();
      if (screen === SCREEN_PLAY) tools.pointerDown(pointer.x, pointer.y, pointer.button, input.shift());
      else if (screen === SCREEN_TITLE || screen === SCREEN_RESULT) {
        if (screen === SCREEN_RESULT) world.state.challenge.phase = 'build';
        startGame();
      }
    }
    if (pointer.moved && screen === SCREEN_PLAY) tools.pointerMove(pointer.x, pointer.y);
    if (pointer.justUp && screen === SCREEN_PLAY) tools.pointerUp(pointer.x, pointer.y);
    if (screen === SCREEN_PLAY && world.state.partsUsed > lastParts) audio.place();
    if (screen === SCREEN_PLAY && world.state.partsUsed < lastParts) audio.erase();
    lastParts = world.state.partsUsed;

    if (actions.has(ACTION_CONFIRM)) {
      if (screen === SCREEN_TITLE) startGame();
      else if (screen === SCREEN_RESULT) {
        world.state.challenge.phase = 'build';
        screen = SCREEN_PLAY;
        announce('Keep building.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions.has(ACTION_PAUSE)) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (screen !== SCREEN_PLAY) return;
    for (const action of actions) {
      if (action.startsWith('tool:')) {
        world.state.tool = action.slice(5);
        world.state.pendingPin = -1;
        world.state.preview = null;
      }
    }
    if (actions.has(ACTION_CLEAR)) {
      world.clearAll();
      announce('Cleared.');
    }
    if (actions.has(ACTION_GRAVITY)) {
      world.state.gravityOn = !world.state.gravityOn;
      announce(`Gravity ${world.state.gravityOn ? 'on' : 'off'}.`);
    }
    if (actions.has(ACTION_MODE)) {
      world.setMode(world.state.mode === 'free' ? 'challenge' : 'free');
      announce(world.state.mode === 'challenge' ? 'Bridge challenge. Span the gap, then drop the weight.' : 'Free play.');
    }
    if (actions.has(ACTION_TEST)) {
      if (world.startTest()) announce('Weight dropped!');
    }
    if (actions.has(ACTION_MUTE)) {
      muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions.has(ACTION_RESET)) {
      world.clearAll();
      announce('Rebuilt the gap.');
    }
  }

  function step() {
    const events = world.step(STEP);
    if (events & EVENT_IMPACT) audio.clack();
    if (events & EVENT_HELD) showResult();
    else if (events & EVENT_FAILED) showResult();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      while (accumulator >= STEP) {
        world.step(STEP);
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
        if (screen !== SCREEN_PLAY) {
          accumulator = 0;
          break;
        }
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
    input.endFrame();
  }

  // Leaving the tab pauses a running game rather than letting the world tumble unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // The title screen's yard: a cart, a ramp and a crate tower, already tumbling.
  buildTitleYard(world);
  announce('Tumbleworks. Press Space or click to start.');
  requestAnimationFrame(frame);
}

function buildTitleYard(world) {
  // Same starter scene as the start screenshot, so the title screen a player sees is the
  // one the cover shows.
  const box = world.addBox(305, 566, 48, 0);
  const wheelL = world.addWheel(281, 610, 30);
  const wheelR = world.addWheel(329, 610, 30);
  const boxPs = world.state.bodies[box].ps;
  world.addPin(boxPs[3], world.state.bodies[wheelL].ps[0]);
  world.addPin(boxPs[2], world.state.bodies[wheelR].ps[0]);
  const ramp = world.addPlank(700, 636, 900, 556);
  const rampPs = world.state.bodies[ramp].ps;
  const anchorA = world.addAnchor(700, 636);
  const anchorB = world.addAnchor(900, 556);
  world.addPin(world.state.bodies[anchorA].ps[0], rampPs[0]);
  world.addPin(world.state.bodies[anchorB].ps[0], rampPs[1]);
  world.addBall(872, 522, 18, 1);
  world.addBox(1050, 613, 48, 0);
  world.addBox(1150, 613, 48, 0);
  world.addBall(180, 622, 20, 0);
  world.addBall(220, 622, 14, 4);
  world.addBall(560, 622, 18, 3);
  world.addBall(1100, 622, 16, 2);
}

if (shot) runShot(shot);
else runGame();
