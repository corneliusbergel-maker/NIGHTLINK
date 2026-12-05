// Screen 02 – Mod-Status: Abhängigkeiten, Installieren/Aktualisieren/Reparieren/Deinstallieren, Backups.
import { h, clear, fmtBytes, timeStr } from "../dom";
import type { ModDep, InstallPhase } from "../bridge";
import { bridge, state, update, modsSummary } from "../state";
import { panel, button, holdButton, chip, segbar, screenHead, icon } from "../ui";
import { toast } from "../toast";

export async function refreshMods() {
  if (!state.selectedInstall || !state.selectedInstall.supported) { update({ mods: null }); return; }
  update({ mods: await bridge.getMods(state.selectedInstall) });
}

const PHASE_LABEL: Record<InstallPhase, string> = {
  download: "DOWNLOAD", backup: "BACKUP", extract: "ENTPACKEN", verify: "PRÜFEN", done: "FERTIG",
};

export function renderMods(): HTMLElement {
  const tableHost = h("div");
  const backupHost = h("div");
  const consoleEl = h("div", { class: "console", style: "height:178px" });
  const gauge = segbar(28, "ok");
  const gaugeText = h("div", { class: "gauge-num" });
  const gaugeSub = h("div", { class: "gauge-sub mono" });
  let busy = false;
  const rowBars = new Map<string, { bar: ReturnType<typeof segbar>; phase: HTMLElement }>();

  const logLine = (msg: string, cls = "") => {
    consoleEl.append(h("div", { class: "ln compact" }, h("span", { class: "ts" }, timeStr()), h("span", { class: cls }, msg)));
    consoleEl.scrollTop = consoleEl.scrollHeight;
  };
  logLine("Installer bereit. Vor jeder Änderung wird automatisch ein Backup angelegt.", "dim");

  // Geplante eigene Komponenten sind (noch) nicht installierbar
  const installable = () => (state.mods?.deps ?? []).filter((d) => d.status !== "planned");
  const actionable = () => installable().filter((d) => d.status !== "ok").map((d) => d.id);

  /** Führt eine Aktion am Spielordner aus: sperrt die Buttons, zeigt Fehler im Protokoll und als Meldung. */
  const guarded = async (title: string, fn: () => Promise<void>, okMsg: string, okKind: "ok" | "warn" = "ok") => {
    if (busy) return;
    busy = true;
    paint();
    try {
      await fn();
      toast(title, okMsg, okKind);
    } catch (e) {
      const msg = (e as Error).message;
      logLine(`✗ ${msg}`, "err");
      toast(`${title} fehlgeschlagen`, msg, "err", 9000);
    } finally {
      try { await refreshMods(); } catch { /* Status bleibt wie zuletzt */ }
      busy = false;
      paint();
    }
  };

  const runInstall = (ids: string[], verb: string) => {
    if (ids.length === 0) return;
    return guarded(verb, async () => {
      logLine(`${verb}: ${ids.length} Komponente(n)`, "src");
      await bridge.installDeps(ids, (id, phase, pct, msg) => {
        const rb = rowBars.get(id);
        if (rb) { rb.bar.set(phase === "download" ? pct * 0.6 : phase === "backup" ? 70 : phase === "extract" ? 85 : phase === "verify" ? 95 : 100); rb.phase.textContent = PHASE_LABEL[phase]; }
        if (msg) logLine(msg, phase === "done" ? "ok" : "");
      });
    }, "Abgeschlossen. Backup wurde angelegt.");
  };

  const depRow = (d: ModDep) => {
    const bar = segbar(14, "cyan thin");
    const phase = h("span", { class: "mono row-phase" });
    rowBars.set(d.id, { bar, phase });
    const status =
      d.status === "ok" ? chip("AKTUELL", "ok") :
      d.status === "outdated" ? chip("UPDATE", "warn") :
      d.status === "planned" ? chip("IN ARBEIT", "info") :
      d.status === "missing" ? chip(d.own ? "IN ARBEIT" : "FEHLT", d.own ? "info" : "err") :
      d.status === "unknown" ? chip("INSTALLIERT ?", "info") : chip("DEFEKT", "err");
    const canInstall = bridge.caps.install;
    const act =
      d.status === "planned" ? h("span", { class: "mono mute", style: "font-size:11px" }, "KOMMT MIT PHASE 3") :
      // Ohne Installer (Demo ohne Exe): Link zur offiziellen Release-Seite
      !canInstall ? (d.own ? h("span", { class: "mono mute", style: "font-size:11px" }, "KOMMT MIT PHASE 3") :
        button("Release-Seite", { variant: "ghost sm", icon: "link", tip: `github.com/${d.repo}/releases öffnen`, onClick: () => bridge.openUrl(`https://github.com/${d.repo}/releases`) })) :
      d.status === "ok" ? button("Reparieren", { variant: "ghost sm", icon: "repair", disabled: busy, onClick: () => runInstall([d.id], "Reparieren") }) :
      d.status === "broken" ? button("Reparieren", { variant: "cyan sm", icon: "repair", disabled: busy, onClick: () => runInstall([d.id], "Reparieren") }) :
      button(d.status === "missing" ? "Installieren" : "Aktualisieren", { variant: "cyan sm", icon: "download", disabled: busy, onClick: () => runInstall([d.id], d.status === "missing" ? "Installieren" : "Aktualisieren") });
    return h("tr", null,
      h("td", null, h("div", { class: "name" }, d.name, d.own ? h("span", { class: "own-tag mono" }, "NIGHTLINK") : null), h("div", { class: "sub" }, `github.com/${d.repo}`)),
      h("td", { class: "mono dim" }, d.license),
      h("td", { class: "num", "data-tip": d.note ?? undefined }, d.installed ?? h("span", { class: "mute" }, d.status === "unknown" ? "?" : "—")),
      h("td", { class: "num" }, d.target),
      h("td", null, status),
      h("td", { style: "width:120px" }, bar.el, phase),
      h("td", { style: "text-align:right" }, act),
    );
  };

  const paint = () => {
    rowBars.clear();
    clear(tableHost);
    clear(backupHost);
    const m = state.mods;
    if (!m) {
      tableHost.append(h("div", { class: "empty" }, state.selectedInstall ? "Diese Installation wird nicht unterstützt. Wähle unter „Spiel“ eine Steam-, GOG- oder Epic-Version." : "Zuerst unter „Spiel“ eine Installation wählen."));
      gauge.set(0); gaugeText.textContent = "—"; gaugeSub.textContent = "KEINE INSTALLATION";
      return;
    }
    const sum = modsSummary(m);
    gauge.set((sum.ok / sum.total) * 100);
    gaugeText.textContent = `${sum.ok}/${sum.total}`;
    gaugeSub.textContent = sum.action ? `${sum.action} AKTION NÖTIG` : "ALLES AKTUELL";
    tableHost.append(h("table", { class: "table" },
      h("thead", null, h("tr", null, ...["Komponente", "Lizenz", "Installiert", "Ziel", "Status", "", ""].map((t) => h("th", null, t)))),
      h("tbody", null, ...m.deps.map(depRow)),
    ));
    if (m.backups.length === 0) backupHost.append(h("div", { class: "empty" }, bridge.caps.install ? "Keine Backups vorhanden" : "Noch keine Backups. NIGHTLINK hat nichts verändert."));
    for (const b of m.backups) {
      backupHost.append(h("div", { class: "list-row" },
        icon("restore"),
        h("div", { class: "grow" }, h("div", { style: "font-weight:700" }, b.created), h("div", { class: "mono mute", style: "font-size:11.5px" }, `${b.label} · ${b.files} Dateien · ${fmtBytes(b.size)}`)),
        button("Wiederherstellen", { variant: "sm", disabled: busy, tip: "Macht genau diesen Schritt rückgängig", onClick: () => guarded("Backup", async () => {
          logLine(`Stelle ${b.created} („${b.label}“) wieder her …`, "src");
          await bridge.restoreBackup(b.id, (l) => logLine(l));
          logLine(`✓ ${b.created} wiederhergestellt`, "ok");
        }, "Wiederhergestellt") }),
        button("", { variant: "ghost sm", icon: "trash", tip: "Backup löschen (dieser Schritt lässt sich danach nicht mehr einzeln rückgängig machen)", disabled: busy, onClick: () => guarded("Backup", () => bridge.deleteBackup(b.id), "Gelöscht") }),
      ));
    }
    primary.disabled = busy || sum.action === 0 || !bridge.caps.install;
    primary.lastChild!.textContent = !bridge.caps.install ? "Installieren: ab v0.2" : busy ? "Läuft …" : sum.action ? `Alles installieren (${sum.action})` : "Alles aktuell";
    repairAll.disabled = busy || !bridge.caps.install;
    uninstall.disabled = busy || !bridge.caps.install;
  };

  const primary = button("Alles installieren", { variant: "primary", icon: "download", onClick: () => runInstall(actionable(), "Installation") });
  const repairAll = button("Alles reparieren", { variant: "", icon: "repair", onClick: () => runInstall(installable().map((d) => d.id), "Reparatur") });
  const uninstall = holdButton("Deinstallieren", () => guarded("Deinstallieren", async () => {
    logLine("Deinstallation gestartet …", "src");
    await bridge.uninstallAll((l) => logLine(l));
  }, "Originalzustand des Spielordners wiederhergestellt.", "warn"), { icon: "trash" });

  const previewNote = bridge.caps.install
    ? (bridge.mode === "host" ? h("div", { class: "c-12" }, h("div", { class: "note" },
        h("b", null, "So arbeitet der Installer"),
        h("span", null, "Downloads kommen nur aus den offiziellen GitHub-Releases und werden per SHA-256 geprüft. Vorher vorhandene Dateien landen im Backup. „Deinstallieren“ entfernt nur, was NIGHTLINK installiert hat. Eigene Mods und Logs bleiben erhalten. Das Spiel muss dafür geschlossen sein."))) : null)
    : h("div", { class: "c-12" }, h("div", { class: "note warn" },
        h("b", null, "Vorschau"),
        h("span", null, "Hier siehst du den echten Stand deiner Installation. Automatisches Installieren ist hier nicht verfügbar. Die Buttons „Release-Seite“ führen zu den offiziellen Downloads.")));
  const el = h("div", { class: "screen" },
    screenHead("02", "MOD-STATUS", "Abhängigkeiten", "NIGHTLINK lädt die passenden Versionen direkt aus den offiziellen GitHub-Releases. Vor jeder Änderung entsteht ein Backup, „Deinstallieren“ stellt den Originalzustand wieder her."),
    h("div", { class: "grid stagger" },
      previewNote,
      h("div", { class: "c-12" },
        h("section", { class: "panel mods-summary", "data-augmented-ui": "tl-clip br-clip border" },
          h("div", { class: "gauge" }, gaugeText, gaugeSub),
          h("div", { class: "sum-bar" }, gauge.el, h("div", { class: "progress-meta" }, h("span", null, state.mods?.manifestInfo ?? "MANIFEST v2"), h("span", null, state.selectedInstall?.profile ? `PROFIL ${state.selectedInstall.profile}${state.selectedInstall.profileStatus === "experimental" ? " (EXPERIMENTELL)" : ""} · ${state.selectedInstall.exeVersion}` : "KEIN PROFIL"))),
          h("div", { class: "row sum-actions" }, h("div", { class: "btn-wrap" }, primary), repairAll, uninstall),
        ),
      ),
      h("div", { class: "c-12" }, panel("Komponenten", "DEPENDENCY GRAPH", [tableHost], { barcode: true })),
      h("div", { class: "c-7" }, panel("Installationsprotokoll", "LIVE", [consoleEl])),
      h("div", { class: "c-5 stack" },
        panel("Backups", "RESTORE POINTS", [backupHost, h("div", { class: "row", style: "margin-top:12px" }, button("Backup-Ordner öffnen", { variant: "ghost sm", icon: "folder", onClick: () => bridge.openFolder("backups") }))]),
        state.mods?.cetOverlayKey && bridge.mode === "host" ? h("div", { class: "note" }, h("b", null, "CET-Taste"), h("span", null, `Aktuelle CET-Overlay-Taste: ${state.mods.cetOverlayKey}`)) : null,
        h("div", { class: "note acc" }, h("b", null, "Tasten"), h("span", null, "Das NIGHTLINK-Menü liegt auf EINFG (Insert). Die CET-Overlay-Taste wird dafür auf POS1 (Home) gesetzt, aber nur, wenn sie noch nicht belegt war oder auf Insert lag.")),
      ),
    ),
  );

  paint();
  if (!state.mods) void refreshMods().then(paint);
  return el;
}
