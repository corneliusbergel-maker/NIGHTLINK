// Screen 01 – Spiel-Ordner: gefundene Installationen, Tiefen-Scan, Ordnerwahl, Drag & Drop.
import { h, clear } from "../dom";
import type { GameInstall, DetectionSource, ScanDrive } from "../bridge";
import { bridge, state, update, subscribe } from "../state";
import { panel, button, badge, chip, segbar, screenHead, icon } from "../ui";
import { onLeave } from "../router";
import { toast } from "../toast";
import { burst } from "../fx";
import { refreshMods } from "./mods";
import { startScan, cancelScan, adoptInstall } from "../scan";

const DRIVE_TYPE: Record<ScanDrive["type"], string> = { fixed: "FESTPLATTE", removable: "WECHSELMEDIUM", network: "NETZWERK" };

export function renderGame(): HTMLElement {
  // ---------- Liste der Installationen (aktualisiert sich live, auch während der PC-Suche) ----------
  const listHost = h("div", { class: "install-list" });
  let listSig = "";
  const paintList = (force = false) => {
    const sig = state.installs.map((i) => i.path).join("|") + "#" + (state.selectedInstall?.path ?? "");
    if (!force && sig === listSig) return;
    listSig = sig;
    clear(listHost);
    if (state.installs.length === 0) {
      listHost.append(h("div", { class: "empty" }, state.scan?.running
        ? "In keinem Launcher gefunden. Die PC-Suche läuft, Funde erscheinen hier sofort."
        : "Keine Installation gefunden. Gib den Spielordner unten rechts selbst an."));
      return;
    }
    state.installs.forEach((inst) => listHost.appendChild(installCard(inst, () => paintList(true))));
  };

  // ---------- Erkennungsquellen ----------
  const srcHost = h("div", { class: "src-list" });
  let sources: DetectionSource[] = [];
  const paintSources = () => {
    clear(srcHost);
    for (const s of sources) {
      srcHost.append(h("div", { class: "src-row" },
        h("i", { class: `led ${s.status === "found" ? "ok" : s.status === "none" ? "off" : "info"}` }),
        h("div", { class: "grow" }, h("div", { class: "src-name" }, s.label), h("div", { class: "src-detail mono" }, s.detail)),
        h("span", { class: "src-state mono" }, s.status === "found" ? `${s.count} GEFUNDEN` : s.status === "none" ? "—" : "NICHT INSTALLIERT"),
      ));
    }
    const sc = state.scan;
    const pcFound = state.installs.filter((i) => i.detectedBy.startsWith("PC-Suche")).length;
    srcHost.append(h("div", { class: "src-row" },
      h("i", { class: `led ${sc?.running ? "info" : pcFound ? "ok" : "off"}` }),
      h("div", { class: "grow" }, h("div", { class: "src-name" }, "Alle Laufwerke"), h("div", { class: "src-detail mono" }, "PC-Suche · bin\\x64\\Cyberpunk2077.exe")),
      h("span", { class: "src-state mono" }, sc?.running ? `LÄUFT ${Math.round(sc.percent)}%` : pcFound ? `${pcFound} GEFUNDEN` : sc?.done ? "—" : "WARTET"),
    ));
  };

  // ---------- PC-Suche (automatisch, im Hintergrund) ----------
  const scanBar = segbar(48, "cyan");
  const scanPath = h("span", { class: "mono scan-path" });
  const scanStats = h("span", { class: "num" });
  const scanState = h("span", { class: "scan-state" });
  const drivesHost = h("div", { class: "drive-chips" });
  const scanBtn = button("Erneut suchen", { variant: "cyan", icon: "scan", onClick: () => startScan(true) });
  const cancelBtn = button("Abbrechen", { variant: "ghost sm", icon: "x", onClick: () => cancelScan() });
  const paintScan = () => {
    const sc = state.scan;
    scanBtn.classList.toggle("hidden", !!sc?.running);
    cancelBtn.classList.toggle("hidden", !sc?.running);
    clear(scanState);
    if (!sc) {
      scanState.append(chip("NICHT GESTARTET", ""));
      scanPath.textContent = state.settings.autoScan ? "Startet automatisch." : "Automatische Suche ist in den Einstellungen aus.";
      scanStats.textContent = "";
      scanBar.set(0);
      scanBtn.lastChild!.textContent = "Alle Laufwerke durchsuchen";
      return;
    }
    scanBtn.lastChild!.textContent = "Erneut suchen";
    scanState.append(sc.running ? chip("SUCHE LÄUFT", "info busy") : sc.cancelled ? chip("ABGEBROCHEN", "warn") : chip("ABGESCHLOSSEN", "ok"));
    scanBar.set(sc.percent);
    scanPath.textContent = sc.running ? sc.currentPath : sc.cancelled ? "Suche abgebrochen." : "Alle Laufwerke durchsucht.";
    scanStats.textContent = `${sc.scannedDirs.toLocaleString("de-DE")} Ordner · ${sc.found} Fund${sc.found === 1 ? "" : "e"}`;
    clear(drivesHost);
    for (const d of sc.drives) {
      drivesHost.append(h("span", { class: `drive ${d.state}`, "data-tip": `${d.label} · ${DRIVE_TYPE[d.type]}${d.state === "skipped" ? " · übersprungen (Einstellungen)" : ""}` },
        h("b", null, d.letter), h("small", null, d.state === "scanning" ? "SUCHT" : d.state === "done" ? "FERTIG" : d.state === "skipped" ? "AUS" : "WARTET")));
    }
  };

  // ---------- Manuell: Pfad eingeben / Ordner wählen / Drag & Drop ----------
  const pathIn = h("input", { class: "input", placeholder: "D:\\Games\\Cyberpunk 2077", spellcheck: "false", autocomplete: "off" }) as HTMLInputElement;
  const pathErr = h("div", { class: "note err hidden", style: "margin-top:10px" });
  const useBtn = button("Übernehmen", { variant: "cyan", icon: "check" });
  const tryPath = async () => {
    useBtn.disabled = true;
    pathErr.classList.add("hidden");
    try {
      const inst = await bridge.validatePath(pathIn.value);
      adoptInstall(inst, "Manuell");
      if (!inst.supported) throw new Error(inst.reason ?? "Nicht unterstützt.");
      pathIn.value = "";
    } catch (e) {
      clear(pathErr); pathErr.append(h("b", null, "Fehler"), h("span", null, (e as Error).message)); pathErr.classList.remove("hidden");
      burst(pathIn);
    } finally { useBtn.disabled = false; }
  };
  useBtn.addEventListener("click", () => void tryPath());
  pathIn.addEventListener("keydown", (e) => { if (e.key === "Enter") void tryPath(); });

  const drop = h("div", { class: "dropzone" },
    h("div", { class: "dz-icon" }, icon("download", "dz-svg")),
    h("div", { class: "dz-title" }, "Cyberpunk2077.exe hierher ziehen"),
    h("div", { class: "dz-sub mono" }, "aus bin\\x64\\ · oder"),
  );
  drop.appendChild(button("Ordner wählen", { icon: "folder", onClick: async () => {
    const inst = await bridge.pickFolder();
    if (inst) adoptInstall(inst, "Ordnerauswahl");
  } }));
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", async (e) => {
    e.preventDefault();
    drop.classList.remove("over");
    const f = e.dataTransfer?.files?.[0];
    if (!f) return;
    try {
      adoptInstall(await bridge.validateDropped(f), "Drag & Drop");
    } catch (err) {
      burst(drop);
      toast("Ungültige Datei", (err as Error).message + ". Bitte die Exe aus bin\\x64 verwenden.", "err");
    }
  });

  const el = h("div", { class: "screen" },
    screenHead("01", "SPIEL-ORDNER", "Spielinstallation", "NIGHTLINK sucht Cyberpunk 2077 zuerst in allen bekannten Launchern und danach automatisch auf allen Laufwerken deines PCs. Jeder Fund wird sofort verwendet. Findet sich nichts, gibst du den Ordner selbst an."),
    h("div", { class: "grid stagger" },
      h("div", { class: "c-8 stack" },
        panel("Gefundene Installationen", "LAUNCHER + PC-SUCHE", [listHost], { barcode: true }),
        panel("PC-Suche", "ALLE LAUFWERKE · AUTOMATISCH", [
          h("div", { class: "row" }, scanState, h("span", { class: "grow" }), scanStats, scanBtn, cancelBtn),
          h("div", { style: "margin-top:14px" }, scanBar.el),
          h("div", { class: "progress-meta" }, scanPath, h("span", null, "SUCHE: bin\\x64\\Cyberpunk2077.exe")),
          drivesHost,
          h("div", { class: "mono mute", style: "font-size:11px;margin-top:10px;letter-spacing:.06em" }, "ÜBERSPRUNGEN: Windows, $Recycle.Bin, System Volume Information, ProgramData\\Microsoft, Verknüpfungen/Junctions. Läuft im Hintergrund weiter, auch wenn du den Screen wechselst."),
        ], { cls: "cyan" }),
      ),
      h("div", { class: "c-4 stack" },
        panel("Pfad angeben", "MANUELL", [
          h("div", { class: "field" }, h("label", null, "Spielordner, bin\\x64 oder Exe"), pathIn, h("div", { class: "row", style: "margin-top:4px" }, useBtn)),
          pathErr,
          h("div", { style: "margin-top:16px" }, drop),
        ]),
        panel("Erkennungsquellen", "SCAN-LOG", [srcHost]),
      ),
    ),
  );

  paintList(true);
  paintScan();
  paintSources();
  onLeave(subscribe(() => { paintList(); paintScan(); paintSources(); }));
  void bridge.detectInstalls().then((r) => { sources = r.sources; paintSources(); });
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
      inst.profileStatus === "experimental" ? h("span", { class: "badge exp", "data-tip": "Ältere Spielversion mit eigenem Kompatibilitätsprofil (ältere Framework-Versionen). Noch wenig getestet." }, `PROFIL ${inst.profile} · EXPERIMENTELL`) : null,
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
    !inst.reason && inst.note ? h("div", { class: "note", style: "margin-top:12px" }, h("b", null, "Profil"), h("span", null, inst.note)) : null,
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
