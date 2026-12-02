// Small, quiet, synthesised UI sounds (Web Audio, no files).
// Only on meaningful moments: add to cart, cart open, light switch,
// printer “done” beep, parts snapping together. Off switch in the header.
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = true;
try { enabled = localStorage.getItem('gl-sound') !== 'off'; } catch { /* ignore */ }

function ac() {
  if (!enabled) return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = .32; master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
// audio may only start after a user gesture
['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, () => { if (enabled) ac(); }, { once: true, passive: true }));

function tone(freq: number, dur: number, { type = 'sine' as OscillatorType, vol = .3, delay = 0, slide = 0 } = {}) {
  const c = ac(); if (!c || !master) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + .02);
}
function noise(dur: number, { vol = .15, from = 800, to = 3000, delay = 0, q = 1 } = {}) {
  const c = ac(); if (!c || !master) return;
  const t = c.currentTime + delay;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource(); src.buffer = buf;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * .3); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  src.connect(f).connect(g).connect(master); src.start(t);
}

let lastTick = 0;
export const Sound = {
  get enabled() { return enabled; },
  setEnabled(v: boolean) { enabled = v; try { localStorage.setItem('gl-sound', v ? 'on' : 'off'); } catch { /* ignore */ } if (v) Sound.click(); },
  click() { tone(1800, .04, { type: 'triangle', vol: .12 }); },
  tick() { const n = performance.now(); if (n - lastTick < 60) return; lastTick = n; tone(2400, .02, { type: 'sine', vol: .05 }); },
  pop() { tone(420, .14, { type: 'sine', vol: .35, slide: 520 }); tone(1260, .08, { type: 'triangle', vol: .1, delay: .07 }); },
  coin() { tone(988, .1, { type: 'square', vol: .06 }); tone(1319, .3, { type: 'square', vol: .06, delay: .08 }); },
  whoosh(open = true) { noise(.35, { vol: .12, from: open ? 400 : 2400, to: open ? 2400 : 400, q: .8 }); },
  switchOn() { noise(.03, { vol: .3, from: 3000, to: 2000, q: 4 }); tone(120, .5, { type: 'sine', vol: .06, delay: .03 }); },
  switchOff() { noise(.03, { vol: .25, from: 2000, to: 1400, q: 4 }); },
  snap() { tone(2200, .03, { type: 'square', vol: .06 }); tone(1500, .05, { type: 'triangle', vol: .08, delay: .03 }); },
  swing() { noise(.5, { vol: .05, from: 300, to: 900, q: .5 }); },
  beep() { tone(1568, .09, { type: 'sine', vol: .14 }); tone(2093, .16, { type: 'sine', vol: .14, delay: .12 }); },
  remove() { tone(600, .12, { type: 'sine', vol: .18, slide: -380 }); },
  themeFlip() { tone(660, .08, { type: 'sine', vol: .1 }); tone(990, .12, { type: 'sine', vol: .1, delay: .06 }); }
};
