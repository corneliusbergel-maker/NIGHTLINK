// Screen-Navigation mit Glitch-out / Wipe-in und Aufräum-Callbacks.
import { reducedFx } from "./fx";
import { play } from "./sound";

export interface ScreenDef { id: string; idx: string; title: string; sub: string; render: () => HTMLElement; cta?: boolean; }

const screens = new Map<string, ScreenDef>();
let current: string | null = null;
let cleanups: (() => void)[] = [];
const navListeners: ((id: string) => void)[] = [];

export function registerScreen(s: ScreenDef) { screens.set(s.id, s); }
export function allScreens() { return [...screens.values()]; }
export function currentScreen() { return current; }
export function onNavigate(fn: (id: string) => void) { navListeners.push(fn); }

/** Vom aktuell gerenderten Screen aufrufen, um Timer/Abos beim Verlassen zu lösen. */
export function onLeave(fn: () => void) { cleanups.push(fn); }

export function navigate(id: string, force = false) {
  const def = screens.get(id);
  const view = document.getElementById("view");
  if (!def || !view) return;
  if (id === current && !force) return;
  cleanups.forEach((fn) => { try { fn(); } catch { /* ignorieren */ } });
  cleanups = [];
  const old = view.firstElementChild as HTMLElement | null;
  if (old) play("nav");
  current = id;
  navListeners.forEach((fn) => fn(id));
  const mount = () => {
    view.innerHTML = "";
    const el = def.render();
    if (!reducedFx()) el.classList.add("fx-wipe-in");
    view.appendChild(el);
  };
  if (old && !reducedFx()) {
    old.classList.add("fx-glitch-out");
    setTimeout(mount, 90);
  } else {
    mount();
  }
}
