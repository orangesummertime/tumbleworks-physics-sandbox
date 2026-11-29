// The screenshot scenes behind ?shot=start|play|build|end. Each one builds a real scene out
// of the game's own parts, then plays the real simulation forward for a fixed number of
// steps, so the frame is what a short game really looks like and the same seed always gives
// the same frame. Nothing here is staged by hand in the renderer: the bridge in the play
// scene really is collapsing, and the one in the end scene really held the weight.
import { FIELD, STEP } from './config.js';
import { SCREEN_PLAY, SCREEN_RESULT, SCREEN_TITLE } from './render.js';

/** Build the title scene's yard: a little cart, a ramp, a tower of crates, balls at rest. */
function buildTitleYard(world) {
  world.reset();
  // A cart: a crate pinned to two wheels.
  const box = world.addBox(305, 566, 48, 0);
  const wheelL = world.addWheel(281, 610, 30);
  const wheelR = world.addWheel(329, 610, 30);
  const boxPs = world.state.bodies[box].ps;
  world.addPin(boxPs[3], world.state.bodies[wheelL].ps[0]);
  world.addPin(boxPs[2], world.state.bodies[wheelR].ps[0]);
  // A ramp pinned at both ends, with a ball about to roll down it.
  const ramp = world.addPlank(700, 636, 900, 556);
  const rampPs = world.state.bodies[ramp].ps;
  const anchorA = world.addAnchor(700, 636);
  const anchorB = world.addAnchor(900, 556);
  world.addPin(world.state.bodies[anchorA].ps[0], rampPs[0]);
  world.addPin(world.state.bodies[anchorB].ps[0], rampPs[1]);
  world.addBall(872, 522, 18, 1);
  // Two spare crates standing clear of each other on the ground.
  world.addBox(1050, 613, 48, 0);
  world.addBox(1150, 613, 48, 0);
  world.addBall(180, 622, 20, 0);
  world.addBall(220, 622, 14, 4);
  world.addBall(560, 622, 18, 3);
  world.addBall(1100, 622, 16, 2);
}

/** A weak bridge: one plank pinned at the left cliff only, so the weight brings it down.
 *  The plank's centreline sits 7 px below the cliff tops, so its top is flush with the
 *  ground and the weight rolls straight onto it instead of bouncing off the lip. */
function buildWeakBridge(world) {
  world.setMode('challenge');
  const plank = world.addPlank(520, 647, 760, 647);
  const anchor = world.addAnchor(520, 647);
  world.addPin(world.state.bodies[anchor].ps[0], world.state.bodies[plank].ps[0]);
  world.addBall(300, 600, 18, 1);
  world.addBall(360, 610, 14, 2);
  world.addBox(180, 616, 48, 0);
  world.startTest();
}

/** A strong bridge: a two-plank deck pinned at both cliffs, hung from anchors above. */
function buildStrongBridge(world) {
  world.setMode('challenge');
  // A slight arch, peaked at the joint, so the weight rolls over the top instead of
  // settling in a dip; the deck runs past the cliff edges so the weight meets the
  // planks' flat tops, not their ends. Both suspension ropes end at the joint itself,
  // pinned there at rest 0, so they hold it at deck height instead of letting it sag.
  const left = world.addPlank(500, 640, 640, 634);
  const right = world.addPlank(640, 634, 780, 640);
  const leftPs = world.state.bodies[left].ps;
  const rightPs = world.state.bodies[right].ps;
  const anchorL = world.addAnchor(500, 640);
  const anchorR = world.addAnchor(780, 640);
  world.addPin(world.state.bodies[anchorL].ps[0], leftPs[0]);
  world.addPin(world.state.bodies[anchorR].ps[0], rightPs[1]);
  world.addPin(leftPs[1], rightPs[0]);
  // A support post under the joint, bolted to the pit floor: the two deck planks are a
  // hinge at the joint and would flip down into a V under the weight, so the post is
  // what keeps the deck flat. It stands below the deck, clear of the weight's path.
  // (Ropes were tried here first: a rope exactly spanning anchor to joint is taut from
  // the start, so its sag hauls the joint up and arches the deck — the post holds true.)
  const anchorPost = world.addAnchor(640, 690);
  const post = world.addPlank(640, 634, 640, 690);
  const postPs = world.state.bodies[post].ps;
  world.addPin(world.state.bodies[anchorPost].ps[0], postPs[1]);
  world.addPin(postPs[0], leftPs[1]);
  world.startTest();
}

/** A tower half built, with a plank about to be laid across its top. Only configurations
 *  this engine holds steady: a pinned cart, a pinned ramp, single crates on the ground, a
 *  plank flat on the ground, a hanging rope — never a plank roof balanced on a narrow
 *  crate with a ball on it (a wobbly table: the ball rolls, the plank tips, the tower
 *  goes), and never two crates flush side by side (their coincident edges shove apart). */
function buildBuildScene(world) {
  world.reset();
  // A pinned ramp on the left, with a ball about to roll down it.
  const ramp = world.addPlank(200, 636, 400, 556);
  const rampPs = world.state.bodies[ramp].ps;
  const rampA = world.addAnchor(200, 636);
  const rampB = world.addAnchor(400, 556);
  world.addPin(world.state.bodies[rampA].ps[0], rampPs[0]);
  world.addPin(world.state.bodies[rampB].ps[0], rampPs[1]);
  world.addBall(372, 522, 18, 1);
  // A pinned cart on the right: a crate on two wheels.
  const box = world.addBox(950, 566, 48, 0);
  const wheelL = world.addWheel(926, 610, 30);
  const wheelR = world.addWheel(974, 610, 30);
  const boxPs = world.state.bodies[box].ps;
  world.addPin(boxPs[3], world.state.bodies[wheelL].ps[0]);
  world.addPin(boxPs[2], world.state.bodies[wheelR].ps[0]);
  // One crate, one plank flat on the ground, one loose wheel, balls at rest.
  world.addBox(600, 613, 48, 0);
  world.addPlank(420, 637, 520, 637);
  world.addWheel(1050, 610, 30);
  world.addBall(100, 622, 18, 0);
  world.addBall(700, 622, 18, 3);
  world.addBall(1100, 622, 14, 2);
  // A ball hung from a rope on an anchor, swinging gently.
  const anchor = world.addAnchor(1200, 300);
  const rope = world.addRope(1200, 300, 1200, 430);
  const ball = world.addBall(1200, 458, 16, 1);
  const ropePs = world.state.bodies[rope].ps;
  const ballPs = world.state.bodies[ball].ps;
  world.addPin(world.state.bodies[anchor].ps[0], ropePs[0]);
  world.addPin(ropePs[ropePs.length - 1], ballPs[0]);
  // The player's next plank, mid-drag, as the renderer draws a live preview.
  world.state.preview = { kind: 'plank', x0: 560, y0: 480, x1: 680, y1: 420 };
  world.state.tool = 'plank';
}

function stepFor(world, seconds) {
  for (let i = 0; i < seconds / STEP; i += 1) world.step(STEP);
}

/**
 * Set `world` to the named scene (start, play, build or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  if (name === 'play') {
    buildWeakBridge(world);
    stepFor(world, 2.6);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'build') {
    buildBuildScene(world);
    stepFor(world, 1.2);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    buildStrongBridge(world);
    let held = false;
    for (let i = 0; i < 8 / STEP; i += 1) {
      world.step(STEP);
      if (world.state.challenge.phase === 'held') {
        held = true;
        break;
      }
      if (world.state.challenge.phase === 'failed') break;
    }
    stepFor(world, 0.4);
    return { screen: SCREEN_RESULT, best: held ? world.state.challenge.partsAtTest : 0 };
  }
  buildTitleYard(world);
  stepFor(world, 4);
  return { screen: SCREEN_TITLE, best: 0 };
}
