// Sound, with no audio files: short WebAudio bleeps, made only after the player has
// interacted (browsers block audio before that). Muted with M; nothing here can throw out
// of the game loop.

export function createAudio() {
  let context = null;
  let muted = false;
  let lastClack = 0;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  function blip(freq, duration, type, gainValue, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (ctx === null) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
      gain.gain.setValueAtTime(gainValue, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {
      // Audio is decoration; a failure here never breaks the game.
    }
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    place() {
      blip(520, 0.07, 'triangle', 0.12, 760);
    },
    erase() {
      blip(300, 0.09, 'triangle', 0.1, 160);
    },
    clack() {
      const now = performance.now();
      if (now - lastClack < 70) return;
      lastClack = now;
      blip(140 + Math.random() * 60, 0.05, 'square', 0.05, 90);
    },
    pin() {
      blip(880, 0.06, 'sine', 0.12, 1320);
    },
    success() {
      blip(523, 0.12, 'triangle', 0.14);
      window.setTimeout(() => blip(659, 0.12, 'triangle', 0.14), 110);
      window.setTimeout(() => blip(784, 0.22, 'triangle', 0.16), 220);
    },
    fail() {
      blip(320, 0.25, 'sawtooth', 0.08, 110);
    },
  };
}
