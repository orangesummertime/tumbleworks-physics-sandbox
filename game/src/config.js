// Every tuning number, colour and toolbar layout in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size. The toolbar is a strip across the top; the ground sits below it.

export const FIELD = { width: 1280, height: 720, groundY: 640, toolbarH: 64 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** How many times the solver relaxes constraints and collisions inside one step. Twenty,
 *  not ten: a stack of crates needs the extra passes, or its corners fight their contacts
 *  and the stack walks apart. The scenes are small, so the cost is negligible. */
export const SOLVER_ITERATIONS = 20;

/** Gravity, in pixels per second squared, while gravity is on. */
export const GRAVITY = 1500;

/** The gap the bridge challenge has to span, and the floor of the pit under it. */
export const GAP = { x0: 540, x1: 740, floorY: 696 };

/** Caps so a wild clicking session cannot grow the world without bound. */
export const LIMITS = { particles: 420, bodies: 140, sparks: 240 };

/** Tool ids, in toolbar order. The number is the keyboard shortcut for the tool. */
export const TOOLS = [
  { id: 'ball', key: '1', label: 'Ball', hint: 'Click to drop a ball — drag to make it bigger' },
  { id: 'box', key: '2', label: 'Box', hint: 'Click to drop a wooden crate' },
  { id: 'plank', key: '3', label: 'Plank', hint: 'Drag from one end to the other to lay a plank' },
  { id: 'wheel', key: '4', label: 'Wheel', hint: 'Click to drop a wheel — it rolls' },
  { id: 'pin', key: '5', label: 'Pin', hint: 'Click a part, then click another part or empty space to pin them together' },
  { id: 'rope', key: '6', label: 'Rope', hint: 'Drag between two points to hang a rope' },
  { id: 'erase', key: '7', label: 'Erase', hint: 'Click a part to remove it (pins on it go too)' },
];

/** Toolbar geometry, shared by the renderer (draws it) and the tool handler (clicks it). */
export const TOOLBAR = {
  height: 64,
  buttonX: 12,
  buttonY: 8,
  buttonW: 66,
  buttonH: 48,
  buttonGap: 8,
  modeX: 566,
  modeW: 104,
  weightX: 790,
  weightW: 128,
  gravityX: 930,
  gravityW: 132,
};

/** Ball sizes: a click drops the small one, dragging grows it toward the large one. */
export const BALL = { minR: 10, defaultR: 18, maxR: 48, bigR: 34 };
export const BOX = { size: 48 };
export const PLANK = { minLen: 30, maxLen: 280, halfWidth: 7 };
export const WHEEL = { r: 30 };
export const ROPE = { spacing: 18, maxLen: 320 };

/** The weight ball the bridge test drops: heavy, so a weak bridge feels it. */
export const WEIGHT = { r: 26, massBoost: 4, startX: 170, startY: 520, speed: 330 };

/** Seconds the weight gets to cross before the test is called a failure. */
export const TEST_TIMEOUT = 8;

export const PALETTE = {
  backdrop: '#141a2b',
  skyTop: '#1d2440',
  skyBottom: '#33507a',
  hillFar: '#26355c',
  hillNear: '#2e4066',
  ground: '#5d4128',
  groundTop: '#4a7c3a',
  pit: '#120d08',
  toolbar: '#1b2231',
  toolbarEdge: '#2c3648',
  button: '#2a3347',
  buttonActive: '#3d5a80',
  buttonText: '#eef1f5',
  muted: '#93a0b5',
  text: '#eef1f5',
  accent: '#f2c94c',
  wood: '#b07a3e',
  woodDark: '#7d5527',
  crate: '#c98f4a',
  crateDark: '#8a5a28',
  steel: '#c0c8d4',
  steelDark: '#7c8798',
  pin: '#ffd54a',
  rope: '#d8c49a',
  tire: '#23272f',
  hub: '#d8dee9',
  weight: '#8e9aab',
  weightCore: '#5c6675',
  spark: '#ffd54a',
  flagStart: '#6fcf5f',
  flagGoal: '#f2c94c',
  panel: '#202838',
  danger: '#e5534b',
  ok: '#6fcf5f',
};

export const BALL_COLORS = ['#e5534b', '#4fc3f7', '#f2c94c', '#6fcf5f', '#b388eb', '#ff8a65'];

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the fewest-parts held bridge is kept between visits (this browser only). */
export const BEST_KEY = 'tumbleworks.best-parts';
