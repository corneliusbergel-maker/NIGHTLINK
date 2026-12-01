// Screen 05 – Einstellungen & Logs: Optik, Sound, Verhalten, Log-Viewer mit Filter, ZIP-Export.
import { h, clear } from "../dom";
import type { LogLine, LogSource, LogLevel } from "../bridge";
import { bridge, state, saveSettings } from "../state";
import { panel, button, toggle, slider, segmented } from "../ui";
import { onLeave } from "../router";
import { toast } from "../toast";
import { setSoundEnabled, setSoundVolume, setHoverSounds, play } from "../sound";
import { applySettings } from "../main-settings";

export function renderSettings(): HTMLElement {
  const s = state.settings;

  const accent = h("div", { class: "swatches" }, ...([["yellow", "var(--nl-yellow)", "Gelb"], ["cyan", "var(--nl-cyan)", "Cyan"], ["red", "var(--nl-red)", "Rot"]] as const).map(([id, c, name]) => {
    const b = h("button", { class: `swatch ${s.accent === id ? "on" : ""}`, style: `--c:${c}`, type: "button", "data-tip": name });
    b.addEventListener("click", () => {
      accent.querySelectorAll(".swatch").forEach((x) => x.classList.remove("on"));
      b.classList.add("on");
      saveSettings({ accent: id });
      applySettings();
    });
    return b;
  }));

  const argsIn = h("input", { class: "input", value: s.gameArgs, spellcheck: "false" }) as HTMLInputElement;
  argsIn.addEventListener("change", () => { saveSettings({ gameArgs: argsIn.value }); toast("Gespeichert", "Startargumente übernommen", "ok", 2000); });

  const settingsPanel = panel("Einstellungen", "CONFIG", [
    h("div", { class: "stack", style: "gap:20px" },
      h("div", { class: "field" }, h("label", null, "Sprache"), segmented([{ id: "de", label: "Deutsch" }, { id: "en", label: "English" }], s.lang, (v) => {
        saveSettings({ lang: v });
        if (v === "en") toast("Language", "English UI follows in Phase 2 (all texts are prepared for translation).", "info");
      })),
      h("div", { class: "field" }, h("label", null, "Akzentfarbe"), accent),
      h("div", { class: "stack", style: "gap:12px" },
        toggle("Effekte reduzieren (Glitch, Flackern)", s.reduceFx, (v) => { saveSettings({ reduceFx: v }); applySettings(); }),
        toggle("Scanlines", s.scanlines, (v) => { saveSettings({ scanlines: v }); applySettings(); }),
      ),
      h("div", { class: "field" }, h("label", null, "Sound"),
        h("div", { class: "stack", style: "gap:12px" },
          toggle("UI-Sounds", s.sound, (v) => { saveSettings({ sound: v }); setSoundEnabled(v); }),
          toggle("Hover-Sounds (beim Überfahren)", s.hoverSounds, (v) => { saveSettings({ hoverSounds: v }); setHoverSounds(v); }, "Sehr leises Ticken, wenn die Maus über Buttons fährt"))),
      h("div", { class: "field" }, h("label", null, "Lautstärke UI-Sounds"),
        slider(0, 100, Math.round(s.volume * 100), (v) => { saveSettings({ volume: v / 100 }); setSoundVolume(v / 100); }, (v) => `${v}%`),
        h("div", { class: "row wrap", style: "gap:8px;margin-top:6px" },
          h("span", { class: "lbl-sm" }, "PROBEHÖREN"),
          ...([["Start", "open"], ["Klick", "click"], ["Bestätigen", "confirm"], ["Fehler", "error"], ["Jack In", "jack"]] as const).map(([label, sfx]) =>
            button(label, { variant: "ghost sm no-click-sound", onClick: () => play(sfx) })))),
      h("div", { class: "stack", style: "gap:12px" },
        toggle("Kompatibilitäts-Manifest automatisch aktualisieren", s.autoManifest, (v) => saveSettings({ autoManifest: v }), "Lädt beim Start installer/dependencies.json aus dem GitHub-Repo"),
        toggle("Launcher nach Spielstart minimieren", s.minimizeOnLaunch, (v) => saveSettings({ minimizeOnLaunch: v })),
      ),
      h("div", { class: "field" }, h("label", null, "Inhalt"),
        toggle("Ultra-Gore bei mir immer ausblenden", s.goreOptOut, (v) => saveSettings({ goreOptOut: v }), "Gilt nur für dich, auch wenn der Lobby-Host Ultra-Gore anschaltet")),
      h("div", { class: "field" }, h("label", null, "Spielsuche"),
        h("div", { class: "stack", style: "gap:12px" },
          toggle("Beim Start alle Laufwerke durchsuchen", s.autoScan, (v) => saveSettings({ autoScan: v }), "Aus: Es wird nur gesucht, wenn kein Launcher eine nutzbare Installation kennt"),
          toggle("USB-Sticks / externe Platten einbeziehen", s.scanRemovable, (v) => saveSettings({ scanRemovable: v })),
          toggle("Netzlaufwerke einbeziehen (langsam)", s.scanNetwork, (v) => saveSettings({ scanNetwork: v })))),
      h("div", { class: "field" }, h("label", null, "Zusätzliche Startargumente"), argsIn),
      h("div", { class: "kv" },
        h("dt", null, "Menü-Taste"), h("dd", { class: "mono" }, "EINFG / INSERT"),
        h("dt", null, "CET-Overlay"), h("dd", { class: "mono" }, "POS1 / HOME"),
        h("dt", null, "Version"), h("dd", { class: "mono" }, "NIGHTLINK 0.1.0 · Protokoll 1 · Prototyp"),
      ),
    ),
  ], { barcode: true });

  // ---------------- Log-Viewer ----------------
  let src: "ALLE" | LogSource = "ALLE";
  let minLevel: LogLevel = "DEBUG";
  let autoscroll = true;
  const LV: LogLevel[] = ["DEBUG", "INFO", "WARN", "ERROR"];
  const search = h("input", { class: "input", placeholder: "Filtern …", spellcheck: "false" }) as HTMLInputElement;
  const con = h("div", { class: "console log-view" });
  const count = h("span", { class: "mono mute", style: "font-size:11.5px" });

  const pass = (l: LogLine) =>
    (src === "ALLE" || l.src === src) && LV.indexOf(l.level) >= LV.indexOf(minLevel) &&
    (!search.value || l.msg.toLowerCase().includes(search.value.toLowerCase()));
  const line = (l: LogLine) => h("div", { class: "ln" },
    h("span", { class: "ts" }, l.ts), h("span", { class: `lv-${l.level}` }, l.level), h("span", { class: "src" }, l.src), h("span", null, l.msg));
  const repaint = () => {
    clear(con);
    const all = bridge.getLogs().filter(pass);
    all.slice(-400).forEach((l) => con.append(line(l)));
    count.textContent = `${all.length} ZEILEN`;
    if (autoscroll) con.scrollTop = con.scrollHeight;
  };
  search.addEventListener("input", repaint);
  onLeave(bridge.onLog((l) => {
    if (!pass(l)) return;
    con.append(line(l));
    count.textContent = `${con.childElementCount} ZEILEN`;
    if (autoscroll) con.scrollTop = con.scrollHeight;
  }));

  const exportBtn = button("Logs als ZIP exportieren", { variant: "primary", icon: "zip", onClick: async () => {
    exportBtn.disabled = true;
    const name = await bridge.exportLogs();
    exportBtn.disabled = false;
    toast("Export fertig", `${name} liegt auf deinem Desktop. Schick mir diese Datei bei Problemen.`, "ok", 7000);
  } });

  const logsPanel = panel("Logs", "NIGHTLINK/logs/", [
    h("div", { class: "row wrap", style: "gap:10px" },
      segmented<"ALLE" | LogSource>([{ id: "ALLE", label: "Alle" }, { id: "LAUNCHER", label: "Launcher" }, { id: "NETBRIDGE", label: "netbridge" }, { id: "CORE", label: "Core" }, { id: "CET", label: "CET" }], "ALLE", (v) => { src = v; repaint(); }, "log-src"),
    ),
    h("div", { class: "row", style: "margin-top:10px;gap:10px" },
      h("div", { class: "grow" }, search),
      segmented<LogLevel>([{ id: "DEBUG", label: "Debug+" }, { id: "INFO", label: "Info+" }, { id: "WARN", label: "Warn+" }, { id: "ERROR", label: "Error" }], "DEBUG", (v) => { minLevel = v; repaint(); }, "log-lv"),
    ),
    h("div", { style: "margin-top:12px" }, con),
    h("div", { class: "row wrap", style: "margin-top:12px" },
      h("div", { class: "btn-wrap" }, exportBtn),
      button("Log-Ordner öffnen", { variant: "", icon: "folder", onClick: () => bridge.openFolder("logs") }),
      toggle("Auto-Scroll", true, (v) => { autoscroll = v; }),
      h("span", { class: "grow" }), count,
    ),
  ], { cls: "cyan" });

  const el = h("div", { class: "screen" },
    h("header", { class: "screen-head" },
      h("div", { class: "kicker" }, "// 05 — EINSTELLUNGEN & LOGS"),
      h("h1", { class: "glitch burst", "data-text": "System" }, "System"),
      h("p", null, "Bei Problemen: „Logs als ZIP exportieren“ und mir die Datei schicken. Sie enthält die Logs von Launcher, netbridge, Core-Plugin und CET-Mod."),
    ),
    h("div", { class: "grid stagger" }, h("div", { class: "c-5" }, settingsPanel), h("div", { class: "c-7" }, logsPanel)),
  );
  repaint();
  return el;
}
