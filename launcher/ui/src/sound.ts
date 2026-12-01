// Eigene, synthetisch erzeugte UI-Sounds (WebAudio). Keine Spiel-Sounds.
// Der AudioContext startet erst nach der ersten Nutzerinteraktion (Browser-Regel).

type SoundName = "hover" | "click" | "confirm" | "error" | "boot" | "tick" | "jack";

let ctx: AudioContext | null = null;
let enabled = true;
let volume = 0.5;
let lastHover = 0;

export function setSoundEnabled(v: boolean) { enabled = v; }
export function setSoundVolume(v: number) { volume = Math.max(0, Math.min(1, v)); }
export function isSoundEnabled() { return enabled; }

function ac(): AudioContext | null {
  // Browser-Regel: Audio erst nach einer Nutzerinteraktion. In WebView2 (Phase 2) wird Autoplay erlaubt.
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  if (!ctx && ua && !ua.hasBeenActive) return null;
  if (!ctx) {
    try { ctx = new AudioContext(); } catch { return null; }
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function blip(freq: number, dur: number, type: OscillatorType, gain: number, slideTo?: number, delay = 0) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain * volume, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, gain: number, delay = 0) {
  const a = ac();
  if (!a) return;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = "highpass";
  f.frequency.value = 2400;
  const g = a.createGain();
  g.gain.value = gain * volume;
  src.connect(f).connect(g).connect(a.destination);
  src.start(a.currentTime + delay);
}

export function play(name: SoundName) {
  if (!enabled) return;
  switch (name) {
    case "hover": {
      const now = performance.now();
      if (now - lastHover < 60) return; // nicht spammen
      lastHover = now;
      blip(2400, 0.03, "square", 0.025);
      break;
    }
    case "tick": blip(1800, 0.02, "square", 0.02); break;
    case "click": blip(900, 0.06, "square", 0.05, 1500); noise(0.03, 0.04); break;
    case "confirm": blip(660, 0.08, "triangle", 0.08); blip(990, 0.12, "triangle", 0.08, undefined, 0.07); break;
    case "error": blip(220, 0.16, "sawtooth", 0.06, 140); blip(180, 0.16, "sawtooth", 0.05, 110, 0.1); break;
    case "boot": blip(110, 0.5, "sawtooth", 0.05, 440); noise(0.25, 0.05, 0.05); blip(880, 0.08, "square", 0.04, undefined, 0.45); break;
    case "jack": blip(80, 0.9, "sawtooth", 0.08, 1200); noise(0.5, 0.08, 0.1); blip(1320, 0.2, "triangle", 0.08, undefined, 0.8); break;
  }
}

/** Hover-/Klick-Sounds global an alle Buttons hängen (Event-Delegation). */
export function bindGlobalSounds(root: HTMLElement) {
  root.addEventListener("pointerover", (e) => {
    const t = (e.target as HTMLElement).closest("button, .list-row.clickable, .swatch");
    const from = (e.relatedTarget as HTMLElement | null)?.closest?.("button, .list-row.clickable, .swatch");
    if (t && t !== from && !(t as HTMLButtonElement).disabled) play("hover");
  });
  root.addEventListener("click", (e) => {
    const t = (e.target as HTMLElement).closest("button");
    if (t && !t.disabled && !t.classList.contains("no-click-sound")) play("click");
  });
}
