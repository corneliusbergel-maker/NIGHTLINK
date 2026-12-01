// NIGHTLINK UI-Sounds – komplett selbst synthetisiert (WebAudio), keine Spiel-Sounds.
//
// Leitlinie: leise, kurz, weich. Nichts soll nerven.
//  - Signalweg: Quelle → Master (Lautstärke) → Tiefpass 6,5 kHz (nimmt Schärfe) → Kompressor (keine Spitzen) → Ausgang
//  - Dezentes digitales „Echo“ (kurzes Delay, wenig Anteil) für den Cyberpunk-Raumklang
//  - Drosselung: jeder Sound hat eine Mindestpause, Hover-Sounds sind extra leise und abschaltbar
//  - Fenster im Hintergrund/minimiert → keine Sounds

export type SoundName =
  | "open" | "hover" | "click" | "toggleOn" | "toggleOff" | "nav" | "confirm" | "error"
  | "notify" | "tick" | "type" | "glitch" | "modal" | "slider" | "jack" | "boot";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;   // Lautstärke
let bus: AudioNode | null = null;     // Eingang für alle Sounds
let enabled = true;
let hoverEnabled = true;
let volume = 0.35;                    // Standard bewusst niedrig
const lastPlayed = new Map<SoundName, number>();

/** Mindestabstand je Sound in ms (gegen „Maschinengewehr“-Effekte). */
const THROTTLE: Partial<Record<SoundName, number>> = {
  hover: 90, type: 45, tick: 40, slider: 70, glitch: 250, notify: 300, nav: 120, click: 50,
};
/** Relative Lautstärke je Sound (zusätzlich zur Master-Lautstärke). */
const LEVEL: Record<SoundName, number> = {
  open: 0.6, boot: 0.6, jack: 0.65, hover: 0.45, click: 0.8, toggleOn: 0.8, toggleOff: 0.7, nav: 0.7,
  confirm: 0.65, error: 0.65, notify: 0.7, tick: 0.5, type: 0.3, glitch: 0.5, modal: 0.7, slider: 0.35,
};

export function setSoundEnabled(v: boolean) { enabled = v; }
export function setHoverSounds(v: boolean) { hoverEnabled = v; }
export function setSoundVolume(v: number) {
  volume = Math.max(0, Math.min(1, v));
  if (master && ctx) master.gain.setTargetAtTime(gainFor(volume), ctx.currentTime, 0.02);
}
export function isSoundEnabled() { return enabled; }

/**
 * Lautstärke-Kurve, abgestimmt per Messung (measureSfx):
 * Bei 35 % liegen Klicks bei ca. −39 dBFS Spitze (leise, aber klar hörbar), der Start-Sound bei ca. −24 dBFS.
 * Bei 100 % bleibt alles unter −14 dBFS.
 */
const gainFor = (v: number) => 0.9 * v;

function ac(): AudioContext | null {
  // Browser-Regel: Audio erst nach einer Nutzerinteraktion. In WebView2 (Phase 2) wird Autoplay erlaubt,
  // dann ist auch der Start-Sound beim Öffnen des Launchers hörbar.
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  if (!ctx && ua && !ua.hasBeenActive) return null;
  if (!ctx) {
    try { ctx = new AudioContext(); } catch { return null; }
    const chain = buildChain(ctx, volume);
    master = chain.master; bus = chain.bus;
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** Signalkette: Eingang (+ kurzes Echo) → Master → Tiefpass → Kompressor → Ausgang. */
function buildChain(a: BaseAudioContext, vol: number): { master: GainNode; bus: AudioNode } {
  const m = a.createGain();
  m.gain.value = gainFor(vol);
  const lp = a.createBiquadFilter();
  lp.type = "lowpass"; lp.frequency.value = 6500; lp.Q.value = 0.5;
  const comp = a.createDynamicsCompressor();
  comp.threshold.value = -24; comp.knee.value = 18; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.15;
  m.connect(lp).connect(comp).connect(a.destination);
  const delay = a.createDelay(0.5);
  delay.delayTime.value = 0.085;
  const fb = a.createGain(); fb.gain.value = 0.22;
  const damp = a.createBiquadFilter(); damp.type = "lowpass"; damp.frequency.value = 3200;
  const wetG = a.createGain(); wetG.gain.value = 0.14;
  const input = a.createGain();
  input.connect(m);
  input.connect(delay); delay.connect(damp).connect(fb).connect(delay);
  damp.connect(wetG).connect(m);
  return { master: m, bus: input };
}

// ------------------------------------------------------------------ Bausteine

interface ToneOpts { type?: OscillatorType; gain?: number; attack?: number; slideTo?: number; delay?: number; detune?: number; lp?: number; }
/** Einzelton mit weicher Hüllkurve. */
function tone(a: BaseAudioContext, out: AudioNode, freq: number, dur: number, o: ToneOpts = {}) {
  const t = a.currentTime + (o.delay ?? 0);
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(freq, t);
  if (o.detune) osc.detune.value = o.detune;
  if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(o.slideTo, t + dur);
  const peak = o.gain ?? 0.1;
  const att = o.attack ?? 0.004;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + att);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node: AudioNode = osc;
  if (o.lp) { const f = a.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = o.lp; node.connect(f); node = f; }
  node.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.03);
}

/** Gefiltertes Rauschen (für Klick-Transienten, Whoosh, Glitch). */
function noise(a: BaseAudioContext, out: AudioNode, dur: number, o: { gain?: number; type?: BiquadFilterType; freq?: number; freqTo?: number; q?: number; delay?: number } = {}) {
  const t = a.currentTime + (o.delay ?? 0);
  const len = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = o.type ?? "bandpass";
  f.frequency.setValueAtTime(o.freq ?? 3000, t);
  if (o.freqTo) f.frequency.exponentialRampToValueAtTime(o.freqTo, t + dur);
  f.Q.value = o.q ?? 1.2;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain ?? 0.05, t + Math.min(0.01, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t);
  src.stop(t + dur + 0.02);
}

/** Schnelle Folge winziger Töne: der typische „Daten-Chirp“. */
function chirps(a: BaseAudioContext, out: AudioNode, count: number, start: number, gap: number, gain: number) {
  const scale = [1760, 1975, 2349, 2637, 2960, 3136]; // A6-Pentatonik-artig, wirkt „digital“, nicht schrill (Tiefpass)
  for (let i = 0; i < count; i++) {
    tone(a, out, scale[Math.floor(Math.random() * scale.length)], 0.035, { type: "triangle", gain, delay: start + i * gap });
  }
}

/** Weicher Synth-Aufbau (Pad) mit Filterfahrt – für Öffnen und „Jack In“. */
function swell(a: BaseAudioContext, out: AudioNode, base: number, dur: number, gain: number, delay = 0) {
  const t = a.currentTime + delay;
  const f = a.createBiquadFilter();
  f.type = "lowpass"; f.Q.value = 6;
  f.frequency.setValueAtTime(180, t);
  f.frequency.exponentialRampToValueAtTime(2200, t + dur * 0.75);
  f.frequency.exponentialRampToValueAtTime(600, t + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.55);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  f.connect(g).connect(out);
  for (const [mul, det] of [[1, -7], [1, 7], [1.5, 0], [2, 3]] as const) {
    const o = a.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = base * mul;
    o.detune.value = det;
    o.connect(f);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
}

// ------------------------------------------------------------------ Sounds

export function play(name: SoundName) {
  if (!enabled || document.hidden) return;
  if (name === "hover" && !hoverEnabled) return;
  const now = performance.now();
  const th = THROTTLE[name];
  if (th && now - (lastPlayed.get(name) ?? 0) < th) return;
  lastPlayed.set(name, now);
  const a = ac();
  if (!a || !bus) return;
  voice(a, bus, name);
}

/** Erzeugt den eigentlichen Klang (live oder offline für Messungen). */
function voice(a: BaseAudioContext, out: AudioNode, name: SoundName) {
  const L = LEVEL[name];
  switch (name) {
    case "hover":       // kaum hörbares „tik“
      tone(a, out, 2600, 0.022, { type: "sine", gain: 0.05 * L });
      break;
    case "click":       // weicher Pluck + kurzer Transient
      tone(a, out, 1250, 0.05, { type: "triangle", gain: 0.09 * L, slideTo: 820 });
      noise(a, out, 0.018, { gain: 0.05 * L, freq: 4200, q: 2 });
      break;
    case "toggleOn":
      tone(a, out, 880, 0.07, { type: "sine", gain: 0.08 * L, slideTo: 1320 });
      tone(a, out, 1760, 0.05, { type: "triangle", gain: 0.03 * L, delay: 0.04 });
      break;
    case "toggleOff":
      tone(a, out, 1320, 0.07, { type: "sine", gain: 0.07 * L, slideTo: 760 });
      break;
    case "nav":         // Screenwechsel: gefilterter Whoosh + leiser Datenblip
      noise(a, out, 0.13, { gain: 0.05 * L, freq: 700, freqTo: 3400, q: 1.6 });
      tone(a, out, 1975, 0.03, { type: "triangle", gain: 0.035 * L, delay: 0.07 });
      break;
    case "confirm":     // Quinte, sanft
      tone(a, out, 660, 0.1, { type: "triangle", gain: 0.07 * L });
      tone(a, out, 990, 0.14, { type: "triangle", gain: 0.06 * L, delay: 0.07 });
      break;
    case "error":       // tiefes, gedämpftes „dun-dun“ (nicht schrill)
      tone(a, out, 196, 0.09, { type: "square", gain: 0.06 * L, lp: 520 });
      tone(a, out, 165, 0.12, { type: "square", gain: 0.06 * L, lp: 480, delay: 0.11 });
      break;
    case "notify":      // dezenter Ping mit Echo
      tone(a, out, 1568, 0.12, { type: "sine", gain: 0.055 * L });
      tone(a, out, 2349, 0.09, { type: "sine", gain: 0.025 * L, delay: 0.05 });
      break;
    case "tick":
      tone(a, out, 1500, 0.02, { type: "sine", gain: 0.05 * L });
      break;
    case "type":        // Tippmaschine
      tone(a, out, 2100 + Math.random() * 300, 0.012, { type: "sine", gain: 0.04 * L });
      break;
    case "slider":
      tone(a, out, 1900, 0.012, { type: "sine", gain: 0.04 * L });
      break;
    case "glitch":      // kurzes digitales Stottern
      for (let i = 0; i < 4; i++) noise(a, out, 0.012, { gain: 0.03 * L, freq: 1800 + i * 700, q: 3, delay: i * 0.026 });
      break;
    case "modal":       // Dialog öffnet: Whoosh nach oben
      noise(a, out, 0.16, { gain: 0.04 * L, freq: 500, freqTo: 2600, q: 1.2 });
      tone(a, out, 1318, 0.08, { type: "triangle", gain: 0.03 * L, delay: 0.1 });
      break;
    case "open":        // Launcher öffnet: Synth-Swell, Daten-Chirps, ruhiger Akkord am Ende (~1,4 s)
    case "boot":
      swell(a, out, 55, 1.25, 0.045 * L);
      chirps(a, out, 7, 0.35, 0.055, 0.022 * L);
      tone(a, out, 659, 0.6, { type: "sine", gain: 0.035 * L, attack: 0.05, delay: 0.95 });
      tone(a, out, 988, 0.6, { type: "sine", gain: 0.025 * L, attack: 0.05, delay: 0.98 });
      tone(a, out, 1318, 0.5, { type: "sine", gain: 0.015 * L, attack: 0.05, delay: 1.02 });
      break;
    case "jack":        // JACK IN: Aufbau, Glitch, Einrasten
      swell(a, out, 41, 1.0, 0.06 * L);
      for (let i = 0; i < 5; i++) noise(a, out, 0.015, { gain: 0.035 * L, freq: 2500 + i * 400, q: 3, delay: 0.55 + i * 0.03 });
      tone(a, out, 70, 0.22, { type: "sine", gain: 0.12 * L, slideTo: 45, delay: 0.85 });
      tone(a, out, 1318, 0.35, { type: "triangle", gain: 0.04 * L, delay: 0.9 });
      tone(a, out, 1976, 0.3, { type: "sine", gain: 0.02 * L, delay: 0.93 });
      break;
  }
}

/**
 * Messung für Tests/Feinabstimmung: rendert einen Sound offline mit der echten Signalkette
 * und liefert Spitzenpegel und Lautheit in dBFS sowie die hörbare Dauer.
 */
export async function measureSfx(name: SoundName, vol = volume): Promise<{ name: string; peakDb: number; rmsDb: number; audibleMs: number }> {
  const sr = 44100;
  const off = new OfflineAudioContext(1, sr * 2.5, sr);
  const chain = buildChain(off, vol);
  voice(off, chain.bus, name);
  const buf = await off.startRendering();
  const d = buf.getChannelData(0);
  let peak = 0, sum = 0, n = 0, lastLoud = 0;
  for (let i = 0; i < d.length; i++) {
    const v = Math.abs(d[i]);
    if (v > peak) peak = v;
    if (v > 0.001) { sum += v * v; n++; lastLoud = i; }  // nur hörbarer Teil (> -60 dBFS)
  }
  const db = (x: number) => (x > 0 ? Math.round(20 * Math.log10(x) * 10) / 10 : -Infinity);
  return { name, peakDb: db(peak), rmsDb: db(Math.sqrt(sum / Math.max(1, n))), audibleMs: Math.round((lastLoud / sr) * 1000) };
}

export const ALL_SFX: SoundName[] = ["open", "hover", "click", "toggleOn", "toggleOff", "nav", "confirm", "error", "notify", "tick", "type", "glitch", "modal", "slider", "jack"];

/** Globale Hover-/Klick-Sounds per Event-Delegation. Elemente mit data-sfx spielen ihren eigenen Sound. */
export function bindGlobalSounds(root: HTMLElement) {
  const SEL = "button, .list-row.clickable, .swatch, .install-card";
  root.addEventListener("pointerover", (e) => {
    const t = (e.target as HTMLElement).closest(SEL);
    const from = (e.relatedTarget as HTMLElement | null)?.closest?.(SEL);
    if (t && t !== from && !(t as HTMLButtonElement).disabled) play("hover");
  });
  root.addEventListener("click", (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>("button, .install-card");
    if (!t || (t as HTMLButtonElement).disabled || t.classList.contains("no-click-sound")) return;
    const sfx = t.dataset.sfx as SoundName | undefined;
    play(sfx ?? "click");
  });
  // Regler: leises Rasten beim Ziehen
  root.addEventListener("input", (e) => {
    if ((e.target as HTMLInputElement).type === "range") play("slider");
  });
}
