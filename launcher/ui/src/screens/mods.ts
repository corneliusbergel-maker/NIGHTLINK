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

  const actionable = () => (state.mods?.deps ?? []).filter((d) => d.status !== "ok").map((d) => d.id);

  const runInstall = async (ids: string[], verb: string) => {
    if (busy || ids.length === 0) return;
    busy = true;
    paint();
    logLine(`${verb}: ${ids.length} Komponente(n)`, "src");
    try {
      await bridge.installDeps(ids, (id, phase, pct, msg) => {
        const rb = rowBars.get(id);
        if (rb) { rb.bar.set(phase === "download" ? pct * 0.6 : phase === "backup" ? 70 : phase === "extract" ? 85 : phase === "verify" ? 95 : 100); rb.phase.textContent = PHASE_LABEL[phase]; }
        if (msg) logLine(msg, phase === "done" ? "ok" : "");
      });
      await refreshMods();
      toast(verb, "Abgeschlossen. Backup wurde angelegt.", "ok");
    } finally {
      busy = false;
      paint();
    }
  };

  const depRow = (d: ModDep) => {
    const bar = segbar(14, "cyan thin");
    const phase = h("span", { class: "mono row-phase" });
    rowBars.set(d.id, { bar, phase });
    const status =
      d.status === "ok" ? chip("AKTUELL", "ok") :
      d.status === "outdated" ? chip("UPDATE", "warn") :
      d.status === "missing" ? chip(d.own ? "IN ARBEIT" : "FEHLT", d.own ? "info" : "err") :
      d.status === "unknown" ? chip("INSTALLIERT ?", "info") : chip("DEFEKT", "err");
    const canInstall = bridge.caps.install;
    const act =
      // Vorschau-Exe: noch kein automatisches Installieren → Link zur offiziellen Release-Seite
      !canInstall ? (d.own ? h("span", { class: "mono mute", style: "font-size:11px" }, "KOMMT MIT PHASE 3") :
        button("Release-Seite", { variant: "ghost sm", icon: "link", tip: `github.com/${d.repo}/releases öffnen`, onClick: () => bridge.openUrl(`https://github.com/${d.repo}/releases`) })) :
      d.status === "ok" ? button("Reparieren", { variant: "ghost sm", icon: "repair", disabled: busy, onClick: () => runInstall([d.id], "Reparieren") }) :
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
        button("Wiederherstellen", { variant: "sm", disabled: busy, onClick: async () => { logLine(`Stelle ${b.id} wieder her …`); await bridge.restoreBackup(b.id); logLine(`${b.id} wiederhergestellt`, "ok"); toast("Backup", "Wiederhergestellt", "ok"); } }),
        button("", { variant: "ghost sm", icon: "trash", tip: "Backup löschen", disabled: busy, onClick: async () => { await bridge.deleteBackup(b.id); await refreshMods(); paint(); } }),
      ));
    }
    primary.disabled = busy || sum.action === 0 || !bridge.caps.install;
    primary.lastChild!.textContent = !bridge.caps.install ? "Installieren: ab v0.2" : busy ? "Läuft …" : sum.action ? `Alles installieren (${sum.action})` : "Alles aktuell";
    repairAll.disabled = busy || !bridge.caps.install;
    uninstall.disabled = busy || !bridge.caps.install;
  };

  const primary = button("Alles installieren", { variant: "primary", icon: "download", onClick: () => runInstall(actionable(), "Installation") });
  const repairAll = button("Alles reparieren", { variant: "", icon: "repair", onClick: () => runInstall((state.mods?.deps ?? []).map((d) => d.id), "Reparatur") });
  const uninstall = holdButton("Deinstallieren", async () => {
    if (busy) return;
    busy = true; paint();
    logLine("Deinstallation gestartet …", "src");
    await bridge.uninstallAll((l) => logLine(l));
    await refreshMods();
    busy = false; paint();
    toast("Deinstalliert", "Originalzustand des Spielordners wiederhergestellt.", "warn");
  }, { icon: "trash" });

  const previewNote = bridge.caps.install ? null : h("div", { class: "c-12" }, h("div", { class: "note warn" },
    h("b", null, "Vorschau v0.1"),
    h("span", null, "Hier siehst du den echten Stand deiner Installation. NIGHTLINK verändert in dieser Version noch nichts am Spielordner. Automatisches Installieren, Backup und Deinstallieren kommen mit v0.2. Bis dahin führen die Buttons „Release-Seite“ zu den offiziellen Downloads.")));
  const el = h("div", { class: "screen" },
    screenHead("02", "MOD-STATUS", "Abhängigkeiten", "NIGHTLINK lädt die passenden Versionen direkt aus den offiziellen GitHub-Releases. Vor jeder Änderung entsteht ein Backup, „Deinstallieren“ stellt den Originalzustand wieder her."),
    h("div", { class: "grid stagger" },
      previewNote,
      h("div", { class: "c-12" },
        h("section", { class: "panel mods-summary", "data-augmented-ui": "tl-clip br-clip border" },
          h("div", { class: "gauge" }, gaugeText, gaugeSub),
          h("div", { class: "sum-bar" }, gauge.el, h("div", { class: "progress-meta" }, h("span", null, "MANIFEST v2 · STAND 2026-12-01"), h("span", null, state.selectedInstall?.profile ? `PROFIL ${state.selectedInstall.profile}${state.selectedInstall.profileStatus === "experimental" ? " (EXPERIMENTELL)" : ""} · ${state.selectedInstall.exeVersion}` : "KEIN PROFIL"))),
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
