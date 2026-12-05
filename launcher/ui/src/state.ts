// Globaler App-Zustand mit einfachem Abo-Mechanismus (Statusleiste, Navigation, Screens).
import type { Bridge, GameInstall, Lobby, ModState, ScanProgress } from "./bridge";

export interface Settings {
  lang: "de" | "en";
  accent: "yellow" | "cyan" | "red";
  reduceFx: boolean;
  sound: boolean;
  volume: number;
  hoverSounds: boolean;
  scanlines: boolean;
  autoManifest: boolean;
  minimizeOnLaunch: boolean;
  gameArgs: string;
  autoScan: boolean;        // beim Start automatisch alle Laufwerke durchsuchen
  scanRemovable: boolean;   // USB-Sticks / externe Platten einbeziehen
  scanNetwork: boolean;     // Netzlaufwerke einbeziehen (langsam)
  goreOptOut: boolean;      // Ultra-Gore bei mir nie anzeigen, auch wenn der Host es anschaltet
}

/** Zustand der PC-weiten Suche (läuft im Hintergrund, auf jedem Screen sichtbar). */
export interface ScanState extends ScanProgress { running: boolean; done: boolean; cancelled: boolean; }

export interface AppState {
  steamOnline: boolean;
  installs: GameInstall[];
  selectedInstall: GameInstall | null;
  mods: ModState | null;
  lobby: Lobby | null;
  netbridge: "off" | "on";
  inGame: boolean;
  scan: ScanState | null;
  settings: Settings;
}

const SETTINGS_KEY = "nightlink.settings.v2"; // v2: leisere Sound-Standards

function loadSettings(): Settings {
  const def: Settings = {
    lang: "de", accent: "yellow", reduceFx: false, sound: true, volume: 0.35, hoverSounds: true,
    scanlines: true, autoManifest: true, minimizeOnLaunch: true, gameArgs: "-skipStartScreen",
    autoScan: true, scanRemovable: true, scanNetwork: false, goreOptOut: false,
  };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...def, ...JSON.parse(raw) };
  } catch { /* Speicher nicht verfügbar → Standardwerte */ }
  return def;
}

export const state: AppState = {
  steamOnline: false,
  installs: [],
  selectedInstall: null,
  mods: null,
  lobby: null,
  netbridge: "off",
  inGame: false,
  scan: null,
  settings: loadSettings(),
};

type Listener = (s: AppState) => void;
const listeners = new Set<Listener>();

export function subscribe(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function update(patch: Partial<AppState>) {
  Object.assign(state, patch);
  listeners.forEach((fn) => fn(state));
}

export function saveSettings(patch: Partial<Settings>) {
  state.settings = { ...state.settings, ...patch };
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings)); } catch { /* ignorieren */ }
  listeners.forEach((fn) => fn(state));
}

/** Die aktive Bridge (Mock im Prototyp). Wird von main.ts gesetzt. */
export let bridge: Bridge;
export function setBridge(b: Bridge) { bridge = b; }

export function modsSummary(m: ModState | null): { ok: number; total: number; action: number } {
  if (!m) return { ok: 0, total: 0, action: 0 };
  // Geplante eigene Komponenten (noch nicht installierbar) zählen weder mit noch als offene Aktion
  const deps = m.deps.filter((d) => d.status !== "planned");
  const ok = deps.filter((d) => d.status === "ok").length;
  return { ok, total: deps.length, action: deps.length - ok };
}
