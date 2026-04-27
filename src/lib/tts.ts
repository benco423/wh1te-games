/**
 * Robust browser SpeechSynthesis helper with high-quality voice selection.
 *
 * Selects the best available natural-sounding German voice, prioritizing
 * Google/Microsoft neural voices over the default robotic ones.
 *
 * Critical: utterance must be created in the SAME synchronous tick as the
 * user gesture (button click / keypress).
 */

let voicesReadyPromise: Promise<SpeechSynthesisVoice[]> | null = null;
let cachedBestVoice: SpeechSynthesisVoice | null = null;

const ensureVoices = (): Promise<SpeechSynthesisVoice[]> => {
  if (voicesReadyPromise) return voicesReadyPromise;
  voicesReadyPromise = new Promise((resolve) => {
    const synth = window.speechSynthesis;
    const got = synth.getVoices();
    if (got.length) {
      resolve(got);
      return;
    }
    const handler = () => {
      const v = synth.getVoices();
      if (v.length) {
        synth.removeEventListener("voiceschanged", handler);
        resolve(v);
      }
    };
    synth.addEventListener("voiceschanged", handler);
    let tries = 0;
    const poll = setInterval(() => {
      tries++;
      const v = synth.getVoices();
      if (v.length || tries > 30) {
        clearInterval(poll);
        synth.removeEventListener("voiceschanged", handler);
        resolve(v);
      }
    }, 100);
  });
  return voicesReadyPromise;
};

/**
 * Pick the best-sounding German voice available.
 * Priority: Google neural > Microsoft natural > Apple enhanced > generic German.
 */
const pickBestGermanVoice = (voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null => {
  if (cachedBestVoice && voices.includes(cachedBestVoice)) return cachedBestVoice;

  const isGerman = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().startsWith("de");
  const germanVoices = voices.filter(isGerman);
  if (germanVoices.length === 0) return null;

  // Priority list — pick the female "Schritt-2-Stimme" the user prefers.
  // She liked the voice that played in step 2 (warmer, female German).
  const priorities: Array<(v: SpeechSynthesisVoice) => boolean> = [
    // Google Deutschland (female default on Chrome) — this is usually the "step 2" voice
    (v) => /google.*deutsch/i.test(v.name),
    (v) => /google.*german/i.test(v.name),
    // Microsoft natural Katja (warm female)
    (v) => /microsoft.*katja.*online.*natural/i.test(v.name),
    (v) => /microsoft.*katja/i.test(v.name),
    (v) => /microsoft.*hedda/i.test(v.name),
    // Apple female enhanced
    (v) => /anna.*\(enhanced\)/i.test(v.name),
    (v) => /helena.*\(enhanced\)/i.test(v.name),
    (v) => /(anna|helena|marlene|petra)/i.test(v.name) && isGerman(v),
    // Generic female German
    (v) => /female/i.test(v.name) && isGerman(v),
    // Any de-DE
    (v) => v.lang.toLowerCase() === "de-de",
    () => true,
  ];

  for (const test of priorities) {
    const found = germanVoices.find(test);
    if (found) {
      cachedBestVoice = found;
      return found;
    }
  }
  cachedBestVoice = germanVoices[0];
  return cachedBestVoice;
};

export interface SpeakOptions {
  lang?: string;
  rate?: number;
  pitch?: number;
  volume?: number;
  onEnd?: () => void;
  onStart?: () => void;
  onError?: () => void;
}

/**
 * Speak text. Must be called from inside a click/keydown handler on first use
 * to satisfy autoplay policies.
 */
export const speak = (text: string, opts: SpeakOptions = {}) => {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const synth = window.speechSynthesis;

  // Resolve voice synchronously if possible — same voice in EVERY step.
  if (!cachedBestVoice) {
    const v = synth.getVoices();
    if (v.length) pickBestGermanVoice(v);
  }

  const doSpeak = () => {
    try { synth.cancel(); } catch { /* noop */ }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = opts.lang ?? "de-DE";
    u.rate = opts.rate ?? 0.96;
    u.pitch = opts.pitch ?? 1.0;
    u.volume = opts.volume ?? 1;
    if (opts.onEnd) u.onend = opts.onEnd;
    if (opts.onStart) u.onstart = opts.onStart;
    if (opts.onError) u.onerror = opts.onError;
    if (cachedBestVoice) u.voice = cachedBestVoice;
    synth.speak(u);
    return u;
  };

  // If voice already cached, speak immediately. Otherwise wait briefly.
  if (cachedBestVoice) return doSpeak();
  // Voice not yet ready → defer until voiceschanged fires
  ensureVoices().then((voices) => {
    pickBestGermanVoice(voices);
    doSpeak();
  });
  return undefined;
};

export const cancelSpeech = () => {
  try { window.speechSynthesis?.cancel(); } catch { /* noop */ }
};

export const initTTSKeepAlive = () => {
  if (typeof window === "undefined") return;
  ensureVoices();
  // Workaround for Chrome bug where speech stops after ~15s
  setInterval(() => {
    const synth = window.speechSynthesis;
    if (synth?.speaking && !synth.paused) {
      synth.pause();
      synth.resume();
    }
  }, 10000);
};

/** Returns the currently selected voice's display name (for debugging / UI). */
export const getCurrentVoiceName = async (): Promise<string | null> => {
  const voices = await ensureVoices();
  const v = pickBestGermanVoice(voices);
  return v?.name ?? null;
};
