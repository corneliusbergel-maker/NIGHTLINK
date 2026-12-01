// Text- und Bewegungseffekte: Tippmaschine, Dekodieren, Glitch-Burst.
import { sleep } from "./dom";
import { play } from "./sound";

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&@*+=/\\<>";

export function reducedFx(): boolean {
  return document.documentElement.classList.contains("reduce-fx") ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Schreibt Text Zeichen für Zeichen (18–30 ms je Zeichen laut DESIGN.md). */
export async function typewriter(el: HTMLElement, text: string, msPerChar = 22, sound = false): Promise<void> {
  if (reducedFx()) { el.textContent = text; return; }
  el.classList.add("caret");
  el.textContent = "";
  for (let i = 0; i < text.length; i++) {
    el.textContent += text[i];
    if (sound && text[i] !== " ") play("type");
    await sleep(msPerChar);
  }
  el.classList.remove("caret");
}

/** Zufallszeichen „rasten“ auf den Zielwert ein (~400 ms). */
export async function decode(el: HTMLElement, text: string, duration = 400): Promise<void> {
  if (reducedFx()) { el.textContent = text; return; }
  const steps = Math.max(4, Math.round(duration / 30));
  for (let s = 0; s <= steps; s++) {
    const fixed = Math.floor((s / steps) * text.length);
    let out = text.slice(0, fixed);
    for (let i = fixed; i < text.length; i++) out += text[i] === " " ? " " : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
    el.textContent = out;
    await sleep(30);
  }
  el.textContent = text;
}

/** Einmaliger Glitch-Burst (300 ms) auf einem Element. */
export function burst(el: Element) {
  if (reducedFx()) return;
  el.classList.remove("fx-burst");
  void (el as HTMLElement).offsetWidth; // Reflow, damit die Animation neu startet
  el.classList.add("fx-burst");
  setTimeout(() => el.classList.remove("fx-burst"), 320);
}

/** Glitch-Text-Burst (für .glitch[data-text]). */
export function textBurst(el: Element) {
  if (reducedFx()) return;
  el.classList.remove("burst");
  void (el as HTMLElement).offsetWidth;
  el.classList.add("burst");
  setTimeout(() => el.classList.remove("burst"), 320);
}
