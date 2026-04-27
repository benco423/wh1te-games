// Tiny Web Audio sound effects
let ctx: AudioContext | null = null;
const getCtx = () => {
  if (typeof window === "undefined") return null;
  if (!ctx) ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
  return ctx;
};

type Sound = "hover" | "click" | "error" | "coin" | "open" | "close";

const PRESETS: Record<Sound, { freq: number; vol: number; dur: number; type?: OscillatorType }> = {
  hover: { freq: 760, vol: 0.025, dur: 70, type: "sine" },
  click: { freq: 1180, vol: 0.06, dur: 110, type: "triangle" },
  error: { freq: 200, vol: 0.08, dur: 260, type: "sawtooth" },
  coin: { freq: 1760, vol: 0.07, dur: 150, type: "square" },
  open: { freq: 520, vol: 0.05, dur: 180, type: "triangle" },
  close: { freq: 320, vol: 0.05, dur: 160, type: "triangle" },
};

export const playSound = (type: Sound) => {
  try {
    const c = getCtx();
    if (!c) return;
    const cfg = PRESETS[type];
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = cfg.type ?? "sine";
    osc.frequency.value = cfg.freq;
    gain.gain.value = cfg.vol;
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start();
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + cfg.dur / 1000);
    osc.stop(c.currentTime + cfg.dur / 1000 + 0.02);
  } catch {
    /* noop */
  }
};
