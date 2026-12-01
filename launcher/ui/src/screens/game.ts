// Screen 01 – Spiel-Ordner: gefundene Installationen, Tiefen-Scan, Ordnerwahl, Drag & Drop.
import { h, clear } from "../dom";
import type { GameInstall, DetectionSource } from "../bridge";
import { bridge, state, update } from "../state";
import { panel, button, badge, chip, segbar, screenHead, icon } from "../ui";
import { toast } from "../toast";
import { burst } from "../fx";
import { refreshMods } from "./mods";

let scanAbort: AbortController | null = null;

export function renderGame(): HTMLElement {
  const listHost = h("div", { class: "install-list" }, h("div", { class: "empty" }, "Suche Installationen …"));
  const srcHost = h("div", { class: "src-list" });

  const paintList = () => {
    clear(listHost);
    if (state.installs.length === 0) {
      listHost.append(h("div", { class: "empty" }, "Keine Installation gefunden. Starte den Tiefen-Scan oder wähle den Ordner manuell."));
      return;
    }
    state.installs.forEach((inst) => listHost.appendChild(installCard(inst, paintList)));
  };

  const paintSources = (sources: DetectionSource[]) => {
    clear(srcHost);
    for (const s of sources) {
      srcHost.append(h("div", { class: "src-row" },
        h("i", { class: `led ${s.status === "found" ? "ok" : s.status === "none" ? "off" : "info"}` }),
        h("div", { class: "grow" }, h("div", { class: "src-name" }, s.label), h("div", { class: "src-detail mono" }, s.detail)),
        h("span", { class: "src-state mono" }, s.status === "found" ? `${s.count} GEFUNDEN` : s.status === "none" ? "—" : "NICHT INSTALLIERT"),
      ));
    }
  };

  // ---------- Tiefen-Scan ----------
  const scanBar = segbar(48, "cyan");
  const scanPath = h("span", { class: "mono scan-path" }, "Bereit. Systemordner (Windows, ProgramData, $Recycle.Bin) werden übersprungen.");
  const scanStats = h("span", { class: "num" }, "0 Ordner · 0 Treffer");
  const scanBtn = button("Alle Laufwerke durchsuchen", { variant: "cyan", icon: "scan" });
  const cancelBtn = button("Abbrechen", { variant: "ghost sm", icon: "x" });
  cancelBtn.classList.add("hidden");
  scanBtn.addEventListener("click", async () => {
    scanAbort = new AbortController();
    scanBtn.disabled = true;
    cancelBtn.classList.remove("hidden");
    try {
      const found = await bridge.scanDrives((p) => {
        scanBar.set(p.percent);
        scanPath.textContent = p.currentPath;
        scanStats.textContent = `${p.scannedDirs.toLocaleString("de-DE")} Ordner · ${p.found} Treffer · ${p.drive}`;
      }, scanAbort.signal);
      const added = found.filter((f) => !state.installs.some((i) => i.path === f.path));
      if (added.length) {
        update({ installs: [...state.installs, ...added], selectedInstall: state.selectedInstall ?? added[0] });
        paintList();
        toast("Tiefen-Scan", `${added.length} neue Installation gefunden`, "ok");
      } else {
        toast("Tiefen-Scan", "Keine weiteren Installationen gefunden", "info");
      }
      scanPath.textContent = "Scan abgeschlossen.";
    } catch {
      scanPath.textContent = "Scan abgebrochen.";
      toast("Tiefen-Scan", "Abgebrochen", "warn");
    } finally {
      scanBtn.disabled = false;
      cancelBtn.classList.add("hidden");
      scanAbort = null;
    }
  });
  cancelBtn.addEventListener("click", () => scanAbort?.abort());

  // ---------- Drag & Drop ----------
  const drop = h("div", { class: "dropzone" },
    h("div", { class: "dz-icon" }, icon("download", "dz-svg")),
    h("div", { class: "dz-title" }, "Cyberpunk2077.exe hierher ziehen"),
    h("div", { class: "dz-sub mono" }, "aus bin\\x64\\ · oder"),
  );
  const pickBtn = button("Ordner wählen", { variant: "", icon: "folder", onClick: async () => {
    const inst = await bridge.pickFolder();
    if (inst) addInstall(inst);
  } });
  drop.appendChild(pickBtn);
  const addInstall = (inst: GameInstall) => {
    if (!state.installs.some((i) => i.path === inst.path)) update({ installs: [...state.installs, inst] });
    update({ selectedInstall: inst });
    paintList();
    void refreshMods();
    toast("Installation hinzugefügt", inst.path, "ok");
  };
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", async (e) => {
    e.preventDefault();
    drop.classList.remove("over");
    const f = e.dataTransfer?.files?.[0];
    if (!f) return;
    try {
      addInstall(await bridge.validateDropped(f.name, ""));
    } catch (err) {
      burst(drop);
      toast("Ungültige Datei", (err as Error).message + ". Bitte die Exe aus bin\\x64 verwenden.", "err");
    }
  });

  const el = h("div", { class: "screen" },
    screenHead("01", "SPIEL-ORDNER", "Spielinstallation", "NIGHTLINK erkennt Cyberpunk 2077 unabhängig vom Store. Wähle die Installation, mit der du spielen willst. Unterstützt: Steam, GOG und Epic, Patch 2.5."),
    h("div", { class: "grid stagger" },
      h("div", { class: "c-8 stack" },
        panel("Gefundene Installationen", "AUTO-ERKENNUNG", [listHost], { barcode: true }),
        panel("Tiefen-Scan", "ALLE LAUFWERKE", [
          h("div", { class: "row" }, scanBtn, cancelBtn, h("span", { class: "grow" }), scanStats),
          h("div", { style: "margin-top:16px" }, scanBar.el),
          h("div", { class: "progress-meta" }, scanPath, h("span", null, "SUCHE: bin\\x64\\Cyberpunk2077.exe")),
        ], { cls: "cyan" }),
      ),
      h("div", { class: "c-4 stack" },
        panel("Manuell", "DRAG & DROP", [drop]),
        panel("Erkennungsquellen", "SCAN-LOG", [srcHost]),
      ),
    ),
  );

  void bridge.detectInstalls().then(({ sources, installs }) => {
    // Bereits manuell/gescannt hinzugefügte Einträge behalten
    const extra = state.installs.filter((i) => !installs.some((x) => x.path === i.path));
    const all = [...installs, ...extra];
    const sel = state.selectedInstall && all.some((i) => i.path === state.selectedInstall!.path)
      ? state.selectedInstall : all.find((i) => i.supported) ?? all[0] ?? null;
    update({ installs: all, selectedInstall: sel });
    paintList();
    paintSources(sources);
  });
  return el;
}

function installCard(inst: GameInstall, repaint: () => void): HTMLElement {
  const selected = state.selectedInstall?.path === inst.path;
  const card = h("div", {
    class: `install-card ${selected ? "selected" : ""} ${inst.supported ? "" : "unsupported"}`,
    "data-augmented-ui": "tl-clip br-clip border",
  },
    h("div", { class: "ic-head" },
      h("span", { class: "radio" }),
      badge(inst.store),
      inst.phantomLiberty ? h("span", { class: "badge dlc" }, "PHANTOM LIBERTY") : null,
      h("span", { class: "grow" }),
      inst.supported ? chip("KOMPATIBEL", "ok") : chip(inst.store === "XBOX" ? "NICHT UNTERSTÜTZT" : "UPDATE NÖTIG", inst.store === "XBOX" ? "err" : "warn"),
    ),
    h("div", { class: "ic-path mono" }, inst.path),
    h("div", { class: "ic-meta" },
      h("span", null, h("span", { class: "lbl-sm" }, "VERSION "), h("b", { class: "num" }, inst.exeVersion ?? "?"), inst.patch ? ` · Patch ${inst.patch}` : ""),
      h("span", null, h("span", { class: "lbl-sm" }, "QUELLE "), inst.detectedBy),
    ),
    h("div", { class: "ic-checks" }, ...inst.checks.map((c) => h("span", { class: `ck ${c.ok ? "ok" : "bad"}` }, c.ok ? "✓ " : "✕ ", c.label))),
    inst.reason ? h("div", { class: `note ${inst.store === "XBOX" ? "err" : "warn"}`, style: "margin-top:12px" }, h("b", null, "Hinweis"), h("span", null, inst.reason)) : null,
  );
  card.addEventListener("click", () => {
    if (!inst.supported) {
      burst(card);
      toast("Nicht auswählbar", inst.store === "XBOX" ? "Die Xbox-Version kann nicht gemoddet werden." : "Diese Version ist noch nicht kompatibel.", "warn");
      return;
    }
    update({ selectedInstall: inst });
    repaint();
    void refreshMods();
  });
  return card;
}
