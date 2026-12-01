// PC-weite Spielsuche: läuft automatisch im Hintergrund, übernimmt Funde sofort,
// und fragt nach dem Pfad, wenn am Ende keine nutzbare Installation existiert.
import type { GameInstall } from "./bridge";
import { bridge, state, update } from "./state";
import { refreshMods } from "./screens/mods";
import { toast } from "./toast";
import { openPathDialog } from "./pathdialog";

let ctrl: AbortController | null = null;

const norm = (p: string) => p.toLowerCase().replace(/[\\/]+$/, "");
export const samePath = (a: string, b: string) => norm(a) === norm(b);

/** Fügt eine Installation hinzu und verwendet sie sofort, falls noch keine nutzbare gewählt ist. */
export function adoptInstall(inst: GameInstall, source: string): boolean {
  if (!state.installs.some((i) => samePath(i.path, inst.path))) {
    update({ installs: [...state.installs, inst] });
  }
  const cur = state.selectedInstall;
  const take = inst.supported && (!cur || !cur.supported || samePath(cur.path, inst.path));
  if (take) {
    update({ selectedInstall: state.installs.find((i) => samePath(i.path, inst.path)) ?? inst });
    void refreshMods();
    toast(`${source}: Installation übernommen`, `${inst.path} wird jetzt verwendet.`, "ok", 6000);
  } else if (!inst.supported) {
    toast(`${source}: gefunden, aber nicht nutzbar`, `${inst.path}: ${inst.reason ?? "nicht unterstützt"}`, "warn", 7000);
  } else {
    toast(`${source}: weitere Installation`, `${inst.path} (unter „Spiel“ auswählbar)`, "info");
  }
  return take;
}

export function startScan(manual = false) {
  if (state.scan?.running) return;
  const my = new AbortController();
  ctrl = my;
  update({ scan: { running: true, done: false, cancelled: false, drive: "", currentPath: "Starte …", scannedDirs: 0, found: 0, percent: 0, drives: [] } });
  const opts = { includeRemovable: state.settings.scanRemovable, includeNetwork: state.settings.scanNetwork };
  bridge.scanDrives(opts,
    (p) => { if (my === ctrl) update({ scan: { ...p, running: true, done: false, cancelled: false } }); },
    (inst) => {
      if (my !== ctrl) return;
      // Bereits über Launcher bekannte Ordner nicht doppelt melden
      if (state.installs.some((i) => samePath(i.path, inst.path))) return;
      adoptInstall(inst, "PC-Suche");
    },
    my.signal,
  ).then(() => finish(my, false), () => finish(my, true));
  if (manual) toast("PC-Suche", "Alle Laufwerke werden durchsucht. Du kannst den Launcher währenddessen normal benutzen.", "info");
}

export function cancelScan() { ctrl?.abort(); }

/** Beim Szenario-Wechsel: laufende Suche verwerfen, ohne dass ihr Ende den neuen Zustand überschreibt. */
export function resetScan() { const c = ctrl; ctrl = null; c?.abort(); }

function finish(my: AbortController, cancelled: boolean) {
  if (my !== ctrl) return; // veraltete Suche (z. B. nach Szenario-Wechsel)
  ctrl = null;
  if (state.scan) update({ scan: { ...state.scan, running: false, done: true, cancelled } });
  if (cancelled) return;
  if (!state.installs.some((i) => i.supported)) {
    whenBootHidden(() => openPathDialog(state.installs.length
      ? "Auf deinem PC wurde nur eine Version gefunden, die NIGHTLINK nicht nutzen kann. Gib den Ordner einer Steam-, GOG- oder Epic-Installation an."
      : "Cyberpunk 2077 wurde weder in einem Launcher noch auf deinen Laufwerken gefunden. Gib den Spielordner bitte selbst an."));
  }
}

/** Dialog erst zeigen, wenn der Boot-Screen weg ist. */
function whenBootHidden(fn: () => void) {
  const boot = document.getElementById("boot");
  if (!boot || boot.classList.contains("hidden")) { fn(); return; }
  setTimeout(() => whenBootHidden(fn), 300);
}
