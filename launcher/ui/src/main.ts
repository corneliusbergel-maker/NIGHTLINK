// NIGHTLINK Launcher – Einstiegspunkt der UI.
// Baut den App-Rahmen (Titelleiste, Navigation, Statusleiste), registriert die Screens und startet den Boot-Screen.
import { h, clear, hex, timeStr } from "./dom";
import { state, update, subscribe, setBridge, bridge, modsSummary } from "./state";
import { registerScreen, navigate, onNavigate, allScreens } from "./router";
import { MockBridge, SCENARIOS, type Scenario } from "./mock";
import { HostBridge, hostWebView } from "./hostbridge";
import type { Bridge } from "./bridge";
import { LOGO_SVG, barcode } from "./ui";
import { applySettings } from "./main-settings";
import { bindGlobalSounds, measureSfx, ALL_SFX } from "./sound";
import { toast } from "./toast";
import { runBoot } from "./screens/boot";
import { renderGame } from "./screens/game";
import { renderMods, refreshMods } from "./screens/mods";
import { renderLobby } from "./screens/lobby";
import { renderStart } from "./screens/start";
import { renderSettings } from "./screens/settings";
import { startScan, resetScan } from "./scan";
import { closePathDialog } from "./pathdialog";

registerScreen({ id: "game", idx: "01", title: "Spiel", sub: "Installationen", render: renderGame });
registerScreen({ id: "mods", idx: "02", title: "Mods", sub: "Abhängigkeiten", render: renderMods });
registerScreen({ id: "lobby", idx: "03", title: "Lobby", sub: "Crew & Freunde", render: renderLobby });
registerScreen({ id: "start", idx: "04", title: "Jack In", sub: "Spiel starten", render: renderStart, cta: true });
registerScreen({ id: "settings", idx: "05", title: "System", sub: "Einstellungen & Logs", render: renderSettings });

let mock: MockBridge | null = null;
let host: HostBridge | null = null;
const SCENARIO_KEY = "nightlink.proto.scenario";
const MODE_KEY = "nightlink.mode";      // in der Exe: "real" (Standard) oder "demo"
const webview = hostWebView();

/** Modus wählen: Exe → echte Daten (außer Demo gewählt), Browser → immer Demo/Prototyp. */
function readMode(): "real" | Scenario {
  if (webview) {
    try { if (localStorage.getItem(MODE_KEY) !== "demo") return "real"; } catch { return "real"; }
  }
  return readScenario();
}

function readScenario(): Scenario {
  const fromUrl = new URLSearchParams(location.search).get("scenario") as Scenario | null;
  if (fromUrl && SCENARIOS.some((s) => s.id === fromUrl)) return fromUrl;
  try {
    const v = localStorage.getItem(SCENARIO_KEY) as Scenario | null;
    if (v && SCENARIOS.some((s) => s.id === v)) return v;
  } catch { /* ignorieren */ }
  return "standard";
}

// ------------------------------------------------------------------ Rahmen
function buildShell() {
  const app = document.getElementById("app")!;
  clear(app);

  const titlebar = h("header", { class: "titlebar" },
    h("div", { class: "brand" }, h("span", { html: LOGO_SVG, style: "display:contents" }), h("span", { class: "brand-name" }, "NIGHTLINK")),
    h("span", { class: "sys-label" }, h("b", null, "SYS://"), `LAUNCHER  ·  v${host?.version ?? "0.1.0"}  ·  `,
      bridge.mode === "host" ? "VORSCHAU" : webview ? "DEMO-MODUS" : `BUILD PROTO-${hex(4)}`),
    h("span", { class: "spacer" }),
    h("div", { class: "data-strip" }, ...[6, 10, 4, 12, 8, 14, 5, 9].map((x) => h("i", { style: `height:${x}px` }))),
    h("span", { class: "sys-label" }, "0xA1-NODE"),
    h("div", { class: "win-btns" },
      h("button", { type: "button", title: "Minimieren", onclick: () => bridge.window("min") }, "—"),
      h("button", { type: "button", title: "Maximieren", onclick: () => bridge.window("max") }, "□"),
      h("button", { type: "button", class: "close", title: "Schließen", onclick: () => bridge.window("close") }, "✕"),
    ),
  );

  const navItems = h("div", null);
  for (const s of allScreens()) {
    const it = h("button", { class: `nav-item no-click-sound ${s.cta ? "cta" : ""}`, type: "button", "data-screen": s.id },
      h("span", { class: "idx" }, s.idx),
      h("span", null, h("span", { class: "t" }, s.title), h("span", { class: "st" }, s.sub)),
      h("i", { class: "led off nav-led" }),
    );
    it.addEventListener("click", () => navigate(s.id));
    navItems.append(it);
    if (s.id === "start") navItems.append(h("div", { class: "nav-sep" }));
  }
  const replay = h("button", { class: "nav-item", type: "button" },
    h("span", { class: "idx" }, "00"), h("span", null, h("span", { class: "t" }, "Systemcheck"), h("span", { class: "st" }, "Boot erneut")));
  replay.addEventListener("click", () => void runBoot(() => {}));

  const user = bridge.steamUser();
  const node = h("div", { class: "nav-node", "data-augmented-ui": "tl-clip br-clip border" },
    h("div", { class: "row" },
      h("span", { class: "avatar" }, "DU"),
      h("div", null, h("div", { class: "name" }, user.name), h("div", { class: "sub", id: "node-sub" }, user.online ? "STEAM // ONLINE" : "STEAM // OFFLINE")),
    ),
    h("div", { style: "margin-top:10px;color:var(--nl-red)" }, barcode(200, 14)),
    h("div", { class: "hex" }, `ID ${user.steamId.slice(-8)} · 0x${hex(8)}`),
  );

  const nav = h("nav", { class: "sidenav" }, h("div", { class: "nav-label" }, "// NAVIGATION"), navItems, replay, node);
  const view = h("main", { id: "view" });
  const statusbar = h("footer", { class: "statusbar" },
    h("span", { class: "seg", id: "sb-steam" }),
    h("span", { class: "seg", id: "sb-game" }),
    h("span", { class: "seg", id: "sb-mods" }),
    h("span", { class: "seg", id: "sb-lobby" }),
    h("span", { class: "seg", id: "sb-net" }),
    h("span", { class: "seg", id: "sb-scan" }),
    h("span", { class: "spacer" }),
    h("span", { class: "seg mute" }, "NL-PROTO 1"),
    h("span", { class: "seg clock", id: "sb-clock" }, timeStr()),
  );
  // Fenster ziehen: native app-region (neue WebView2) oder Fallback über den Host
  if (webview && host && !host.nativeDrag) {
    titlebar.addEventListener("mousedown", (e) => {
      if (e.button === 0 && !(e.target as HTMLElement).closest("button")) host!.window("drag");
    });
  }
  if (webview) titlebar.addEventListener("dblclick", (e) => { if (!(e.target as HTMLElement).closest("button")) bridge.window("max"); });
  app.append(titlebar, nav, view, statusbar);
  setInterval(() => { const c = document.getElementById("sb-clock"); if (c) c.textContent = timeStr(); }, 1000);
}

function seg(id: string, led: string, label: string, value: string) {
  const el = document.getElementById(id);
  if (!el) return;
  clear(el);
  el.append(h("i", { class: `led ${led}` }), label, h("b", null, value));
}

function paintChrome() {
  const inst = state.selectedInstall;
  const sum = modsSummary(state.mods);
  seg("sb-steam", state.steamOnline ? "ok" : "err", "STEAM", state.steamOnline ? "ONLINE" : "OFFLINE");
  seg("sb-game", inst ? (inst.supported ? "ok" : "err") : "warn", "SPIEL", inst ? `${inst.store === "OTHER" ? "SONSTIGE" : inst.store} · ${inst.patch ?? "?"}` : state.scan?.running ? "SUCHE …" : "—");
  seg("sb-mods", state.mods ? (sum.action ? "warn" : "ok") : "off", "MODS", state.mods ? `${sum.ok}/${sum.total}` : "—");
  seg("sb-lobby", state.lobby ? "ok" : "off", "LOBBY", state.lobby ? `${state.lobby.code} · ${state.lobby.players.filter((p) => p.state === "connected").length}/${state.lobby.options.maxPlayers}` : "—");
  seg("sb-net", state.netbridge === "on" ? "ok" : "off", "NETBRIDGE", state.netbridge === "on" ? (state.inGame ? "IM SPIEL" : "AKTIV") : "AUS");
  const sc = state.scan;
  seg("sb-scan", sc?.running ? "info" : sc?.found ? "ok" : "off", "PC-SUCHE",
    !sc ? "—" : sc.running ? `${Math.round(sc.percent)}% · ${sc.drive || "…"}` : sc.cancelled ? "ABGEBROCHEN" : `FERTIG · ${sc.found} FUND${sc.found === 1 ? "" : "E"}`);
  document.getElementById("sb-scan")?.classList.toggle("busy", !!sc?.running);

  // Status-LEDs in der Navigation
  const ledFor: Record<string, string> = {
    game: inst ? (inst.supported ? "ok" : "err") : "warn",
    mods: state.mods ? (sum.action ? "warn" : "ok") : "off",
    lobby: state.lobby ? "ok" : state.steamOnline ? "off" : "err",
    start: state.inGame ? "ok" : "off",
    settings: "off",
  };
  document.querySelectorAll<HTMLElement>(".nav-item[data-screen]").forEach((n) => {
    const led = n.querySelector(".nav-led");
    if (led) led.className = `led nav-led ${ledFor[n.dataset.screen!] ?? "off"}`;
  });
}

// ------------------------------------------------------------------ Prototyp-Szenarien
function buildDevPanel(active: "real" | Scenario) {
  const panelHost = document.getElementById("devpanel")!;
  clear(panelHost);
  const pick = (mode: "real" | Scenario) => {
    try {
      if (mode === "real") localStorage.setItem(MODE_KEY, "real");
      else { localStorage.setItem(SCENARIO_KEY, mode); if (webview) localStorage.setItem(MODE_KEY, "demo"); }
    } catch { /* ignorieren */ }
    void start(mode);
  };
  const realOpt = webview ? h("button", { type: "button", class: `dev-opt real ${active === "real" ? "on" : ""}` },
    h("b", null, "Echt – dein PC"), h("span", null, "Echte Spielerkennung, PC-Suche, Mod-Status und Logs")) : null;
  realOpt?.addEventListener("click", () => pick("real"));
  const list = h("div", { class: "dev-list hidden" },
    realOpt,
    h("div", { class: "dev-title mono", style: realOpt ? "margin-top:10px" : "" }, webview ? "DEMO · ABLÄUFE ANSEHEN (SIMULIERT)" : "PROTOTYP · SZENARIO WÄHLEN"),
    ...SCENARIOS.map((s) => {
      const b = h("button", { type: "button", class: `dev-opt ${s.id === active ? "on" : ""}` }, h("b", null, s.label), h("span", null, s.desc));
      b.addEventListener("click", () => pick(s.id));
      return b;
    }),
    h("div", { class: "dev-foot mono" }, webview ? "Demo-Daten sind erfunden. „Echt“ zeigt deinen PC." : "Nur im Prototyp sichtbar. Alle Daten sind simuliert."),
  );
  const label = active === "real" ? `VORSCHAU v${host?.version.replace(/-preview$/, "") ?? "?"} · ECHT` : `${webview ? "DEMO" : "PROTOTYP"}: ${SCENARIOS.find((s) => s.id === active)!.label.toUpperCase()}`;
  const tog = h("button", { type: "button", class: `dev-toggle mono ${active === "real" ? "real" : ""}`, "data-sfx": "tick" }, "◆ ", label);
  tog.addEventListener("click", () => list.classList.toggle("hidden"));
  panelHost.append(list, tog);
}

/** Wechsel in den Demo-Modus (z. B. aus „Lobby: kommt später → Demo ansehen“). */
window.addEventListener("nl:demo", () => {
  try { localStorage.setItem(MODE_KEY, "demo"); } catch { /* ignorieren */ }
  void start("standard");
});

// ------------------------------------------------------------------ Start
let unsubChrome: (() => void) | null = null;

async function start(mode: "real" | Scenario) {
  resetScan();
  closePathDialog();
  mock?.dispose();
  mock = null;
  let b: Bridge;
  if (mode === "real" && webview) {
    if (!host) {
      host = new HostBridge(webview);
      try { await host.init(); } catch (e) { console.error(e); }
      // Manifest-Update im Hintergrund (blockiert den Start nicht)
      if (state.settings.autoManifest) {
        void host.refreshManifest().then((r) => { if (r.changed) toast("Manifest aktualisiert", r.info, "info"); }).catch(() => {});
      }
    }
    b = host;
  } else {
    mock = new MockBridge(mode === "real" ? "standard" : mode);
    b = mock;
  }
  setBridge(b);
  update({ steamOnline: b.steamUser().online, installs: [], selectedInstall: null, mods: null, lobby: null, netbridge: "off", inGame: false, scan: null });
  b.onLobby((e) => {
    if (e.type === "update") update({ lobby: e.lobby });
    else if (e.type === "rejected") toast(`Beitritt abgelehnt: ${e.name}`, e.reason, "err", 8000);
    else if (e.type === "closed") { update({ lobby: null, netbridge: "off" }); toast("Lobby geschlossen", e.reason, "warn"); }
    else if (e.type === "notice") toast(e.title, e.msg, "info", 9000);
  });
  buildShell();
  buildDevPanel(mode);
  unsubChrome?.();
  unsubChrome = subscribe(paintChrome);
  paintChrome();

  // Stufe 1: bekannte Launcher (schnell). Stufe 2: automatische PC-Suche auf allen Laufwerken (Hintergrund).
  // Stufe 3: Findet sich nichts Nutzbares, fragt scan.ts nach dem Pfad.
  void b.detectInstalls().then(async ({ installs }) => {
    update({ installs, selectedInstall: installs.find((i) => i.supported) ?? installs[0] ?? null });
    await refreshMods();
    if (state.settings.autoScan) startScan();
    else if (!installs.some((i) => i.supported)) startScan(); // ohne Fund wird trotzdem gesucht
  });

  void runBoot(() => {
    // Mod-Status kann noch laden (z. B. wenn die PC-Suche das Spiel gerade erst gefunden hat) → dann zu „Mods“
    const first = !state.selectedInstall || !state.selectedInstall.supported ? "game" : !state.mods || modsSummary(state.mods).action ? "mods" : "lobby";
    navigate(first, true);
  });
}

// ------------------------------------------------------------------ Skalierung für kleine Fenster
function fit() {
  const app = document.getElementById("app")!;
  const W = 1280, H = 760;
  const s = Math.min(window.innerWidth / W, window.innerHeight / H);
  if (s < 1) {
    app.style.width = `${W}px`; app.style.height = `${H}px`;
    app.style.transform = `scale(${s})`;
    app.style.left = `${(window.innerWidth - W * s) / 2}px`;
    app.style.top = `${(window.innerHeight - H * s) / 2}px`;
  } else {
    app.style.width = "100vw"; app.style.height = "100vh"; app.style.transform = ""; app.style.left = "0"; app.style.top = "0";
  }
}

onNavigate((id) => {
  document.querySelectorAll<HTMLElement>(".nav-item[data-screen]").forEach((n) => n.classList.toggle("active", n.dataset.screen === id));
});
// Nur für Tests: index.html?sfxtest stellt die Sound-Messung bereit
if (new URLSearchParams(location.search).has("sfxtest")) {
  (window as unknown as Record<string, unknown>).__sfx = { measureSfx, ALL_SFX };
}
applySettings();
bindGlobalSounds(document.body);
window.addEventListener("resize", fit);
fit();
void start(readMode());
