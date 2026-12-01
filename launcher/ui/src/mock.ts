// MockBridge: simuliert Steam, Spielerkennung, Installer, Lobby und Spielstart für den Prototyp.
// Alle Namen sind erfunden. Versionen entsprechen dem Stand aus docs/ARCHITECTURE.md.
import type {
  Bridge, DetectionSource, Friend, GameInstall, Invite, Lobby, LobbyEvent, LobbyOptions, LobbyPlayer,
  LaunchStep, LogLevel, LogLine, LogSource, ModDep, ModState, ScanDrive, ScanOptions, ScanProgress, SystemCheck,
} from "./bridge";
import { sleep, timeStr } from "./dom";

export type Scenario = "standard" | "ready" | "old" | "nosteam" | "nogame" | "notfound" | "xbox" | "patch";

export const SCENARIOS: { id: Scenario; label: string; desc: string }[] = [
  { id: "standard", label: "Erster Start", desc: "Steam + GOG gefunden, Xbox erkannt, einige Mods fehlen" },
  { id: "ready", label: "Alles bereit", desc: "Alle Abhängigkeiten aktuell" },
  { id: "old", label: "Ältere Version", desc: "Patch 2.31 → Kompatibilitätsprofil mit älteren Mods, Versions-Mix" },
  { id: "nosteam", label: "Steam aus", desc: "Steam-Client läuft nicht" },
  { id: "nogame", label: "Spiel woanders", desc: "Kein Launcher kennt das Spiel → PC-Suche findet es auf E:" },
  { id: "notfound", label: "Nirgends gefunden", desc: "PC-Suche findet nichts → Pfad selbst angeben" },
  { id: "xbox", label: "Nur Xbox", desc: "Nur die nicht unterstützte Xbox-Version vorhanden" },
  { id: "patch", label: "Neuer Patch", desc: "Spiel-Update, Frameworks noch nicht kompatibel" },
];

const GAME_VER = "3.0.88.46235";
const CHECKS_OK = [
  { label: "bin\\x64", ok: true }, { label: "archive\\pc\\content", ok: true }, { label: "r6", ok: true }, { label: "engine", ok: true },
];

const STEAM_INSTALL: GameInstall = {
  id: "steam-1", store: "STEAM", path: "D:\\SteamLibrary\\steamapps\\common\\Cyberpunk 2077",
  exeVersion: GAME_VER, patch: "2.5", phantomLiberty: true, checks: CHECKS_OK, supported: true,
  detectedBy: "Steam · libraryfolders.vdf (AppID 1091500)",
  profile: "2.5", profileStatus: "stable", contentLevel: 250,
};
const GOG_INSTALL: GameInstall = {
  id: "gog-1", store: "GOG", path: "C:\\GOG Games\\Cyberpunk 2077",
  exeVersion: GAME_VER, patch: "2.5", phantomLiberty: false, checks: CHECKS_OK, supported: true,
  detectedBy: "GOG Galaxy · Registry",
  profile: "2.5", profileStatus: "stable", contentLevel: 250,
};
const XBOX_INSTALL: GameInstall = {
  id: "xbox-1", store: "XBOX", path: "C:\\XboxGames\\Cyberpunk 2077\\Content",
  exeVersion: "2.5.2.0", patch: "2.5", phantomLiberty: true,
  checks: [{ label: "bin\\x64\\Cyberpunk2077.exe", ok: false }, { label: "archive\\pc\\content", ok: true }, { label: "r6", ok: true }, { label: "engine", ok: true }],
  supported: false, profile: "2.5", profileStatus: null, contentLevel: 0,
  reason: "RED4ext und Cyber Engine Tweaks unterstützen die Xbox-/Microsoft-Store-Version nicht (RED4ext Issue #159). NIGHTLINK funktioniert mit Steam, GOG und Epic.",
  detectedBy: "Xbox-App · XboxGames-Ordner",
};
const OLD_NOTE = "Ältere Spielversion: Kompatibilitätsprofil 2.31 (experimentell) mit älteren Framework-Versionen. Spielen mit Spielern auf anderen Versionen ist im Free Roam möglich.";
const OLD_INSTALL: GameInstall = {
  ...STEAM_INSTALL, id: "steam-old", exeVersion: "3.0.80.51928", patch: "2.31", phantomLiberty: true,
  profile: "2.31", profileStatus: "experimental", contentLevel: 231, note: OLD_NOTE,
};
/** Ziel-Versionen je Profil (wie installer/dependencies.json → gameProfiles) */
const PROFILE_TARGETS: Record<string, Record<string, string>> = {
  "2.31": { red4ext: "1.30.0", cet: "1.37.1", redscript: "1.0.2", codeware: "1.20.6", archivexl: "1.27.5", tweakxl: "1.11.5" },
};
const PATCH_INSTALL: GameInstall = {
  ...STEAM_INSTALL, exeVersion: "3.0.89.10422", patch: "2.6 (?)", supported: false, profile: null, profileStatus: null, contentLevel: 0,
  reason: "Spiel-Update erkannt: 3.0.89.10422 ist noch nicht im Kompatibilitäts-Manifest. RED4ext/CET müssen erst aktualisiert werden. Bitte später erneut prüfen.",
};

const FRIENDS: Friend[] = [
  { steamId: "76561198000000101", name: "Glitchfox", status: "in-nl", game: "NIGHTLINK // Lobby", hue: 12 },
  { steamId: "76561198000000102", name: "Kowalski_77", status: "online", hue: 190 },
  { steamId: "76561198000000103", name: "nyx", status: "online", hue: 280 },
  { steamId: "76561198000000104", name: "Razorwire", status: "ingame", game: "Spielt etwas anderes", hue: 50 },
  { steamId: "76561198000000105", name: "dataghost", status: "away", hue: 140 },
  { steamId: "76561198000000106", name: "Mira.exe", status: "online", hue: 330 },
  { steamId: "76561198000000107", name: "Tomasz_K", status: "offline", hue: 220 },
  { steamId: "76561198000000108", name: "chromeheart", status: "offline", hue: 0 },
];

function deps(s: Scenario): ModDep[] {
  const all = s === "ready";
  const d: ModDep[] = [
    { id: "red4ext", name: "RED4ext", repo: "wopss/RED4ext", license: "MIT", installed: "1.31.1", target: "1.31.1", status: "ok" },
    { id: "cet", name: "Cyber Engine Tweaks", repo: "maximegmd/CyberEngineTweaks", license: "GPL-3.0*", installed: "1.38.1", target: "1.38.1", status: "ok" },
    { id: "redscript", name: "redscript", repo: "jac3km4/redscript", license: "MIT", installed: all ? "1.0.2" : "1.0.1", target: "1.0.2", status: all ? "ok" : "outdated" },
    { id: "codeware", name: "Codeware", repo: "psiberx/cp2077-codeware", license: "MIT", installed: all ? "1.21.6" : "1.21.4", target: "1.21.6", status: all ? "ok" : "outdated" },
    { id: "archivexl", name: "ArchiveXL", repo: "psiberx/cp2077-archive-xl", license: "MIT", installed: all ? "1.28.13" : null, target: "1.28.13", status: all ? "ok" : "missing" },
    { id: "tweakxl", name: "TweakXL", repo: "psiberx/cp2077-tweak-xl", license: "MIT", installed: "1.12.2", target: "1.12.2", status: "ok" },
    { id: "nightlink", name: "NIGHTLINK Core + Menu", repo: "corneliusbergel-maker/NIGHTLINK", license: "MIT", installed: all ? "0.1.0" : null, target: "0.1.0", status: all ? "ok" : "missing", own: true },
  ];
  return d;
}

export class MockBridge implements Bridge {
  readonly isMock = true;
  readonly mode = "demo" as const;
  readonly caps = { realDetection: false, install: true, lobby: true, launch: true };
  private lobbyCbs: ((e: LobbyEvent) => void)[] = [];
  private logCbs: ((l: LogLine) => void)[] = [];
  private logs: LogLine[] = [];
  private lobby: Lobby | null = null;
  private modState: ModState;
  private timers: number[] = [];

  constructor(public scenario: Scenario) {
    this.modState = {
      deps: deps(scenario),
      backups: [
        { id: "bk-20261128-2114", created: "28.11.2026 21:14", label: "Vor Installation RED4ext 1.31.1, CET 1.38.1", files: 214, size: 38_400_000 },
        { id: "bk-20261102-1830", created: "02.11.2026 18:30", label: "Vor Installation TweakXL 1.12.2", files: 12, size: 4_100_000 },
      ],
      cetOverlayKey: "POS1 (Home)",
    };
    this.seedLogs();
    // Laufende Hintergrund-Logs, damit der Log-Viewer „lebt“
    this.timers.push(window.setInterval(() => this.ambientLog(), 3500));
  }

  dispose() { this.timers.forEach((t) => clearInterval(t)); this.timers = []; }

  steamUser() { return { name: "Du", steamId: "76561198000000001", online: this.scenario !== "nosteam" }; }

  // ---------------- Logging ----------------
  private log(level: LogLevel, src: LogSource, msg: string) {
    const l: LogLine = { ts: timeStr(), level, src, msg };
    this.logs.push(l);
    if (this.logs.length > 800) this.logs.shift();
    this.logCbs.forEach((cb) => cb(l));
  }
  private seedLogs() {
    const seed: [LogLevel, LogSource, string][] = [
      ["INFO", "LAUNCHER", "NIGHTLINK Launcher 0.1.0 (Prototyp) gestartet"],
      ["DEBUG", "LAUNCHER", "WebView2 Runtime 131.0.2903.86"],
      ["INFO", "LAUNCHER", "Manifest geladen: installer/dependencies.json (manifestVersion 1)"],
      ["INFO", "LAUNCHER", `Steam-Client: ${this.scenario === "nosteam" ? "nicht gefunden" : "läuft (PID 6120)"}`],
      ["DEBUG", "LAUNCHER", "Erkennung: Steam libraryfolders.vdf → 2 Bibliotheken"],
      ["DEBUG", "LAUNCHER", "Erkennung: GOG Registry HKLM\\SOFTWARE\\WOW6432Node\\GOG.com\\Games\\1423049311"],
      ["WARN", "LAUNCHER", "Erkennung: Xbox-Installation gefunden, nicht unterstützt (kein Cyberpunk2077.exe)"],
    ];
    for (const [lv, src, m] of seed) this.log(lv, src, m);
  }
  private ambientLog() {
    const pool: [LogLevel, LogSource, string][] = [
      ["DEBUG", "LAUNCHER", "Heartbeat: UI ↔ Host OK (2 ms)"],
      ["DEBUG", "NETBRIDGE", "SteamAPI_RunCallbacks()"],
      ["INFO", "NETBRIDGE", "Relay-Netzwerk bereit (SDR)"],
      ["DEBUG", "LAUNCHER", "Manifest-Prüfung: keine Änderung"],
    ];
    if (this.lobby) pool.push(["DEBUG", "NETBRIDGE", `P2P: ${this.lobby.players.filter((p) => p.state === "connected").length} Verbindungen, 0 Verluste`]);
    const p = pool[Math.floor(Math.random() * pool.length)];
    this.log(p[0], p[1], p[2]);
  }
  getLogs() { return [...this.logs]; }
  onLog(cb: (l: LogLine) => void) { this.logCbs.push(cb); return () => { this.logCbs = this.logCbs.filter((x) => x !== cb); }; }
  async exportLogs() {
    await sleep(700);
    const d = new Date();
    const name = `nightlink-logs-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}-${timeStr(d).replace(/:/g, "").slice(0, 4)}.zip`;
    this.log("INFO", "LAUNCHER", `Logs exportiert: Desktop\\${name}`);
    return name;
  }
  openFolder(kind: string) { this.log("INFO", "LAUNCHER", `Ordner öffnen: ${kind}`); }
  openUrl(url: string) { window.open(url, "_blank", "noopener"); }
  window(cmd: string) { this.log("DEBUG", "LAUNCHER", `Fenster: ${cmd} (im Prototyp ohne Wirkung)`); }

  // ---------------- Systemcheck ----------------
  async systemChecks(): Promise<SystemCheck[]> {
    const s = this.scenario;
    const inst = s === "nogame" || s === "notfound" ? null : s === "xbox" ? XBOX_INSTALL : s === "patch" ? PATCH_INSTALL : s === "old" ? OLD_INSTALL : STEAM_INSTALL;
    const modsOk = s === "ready";
    return [
      { id: "steam", label: "Steam-Client", value: s === "nosteam" ? "NICHT GESTARTET" : "LÄUFT · ANGEMELDET", status: s === "nosteam" ? "err" : "ok" },
      { id: "game", label: "Spielinstallation", value: inst ? "GEFUNDEN" : "NICHT IN LAUNCHERN · PC-SUCHE LÄUFT", status: inst ? "ok" : "warn" },
      { id: "source", label: "Quelle", value: inst ? inst.store + (s === "standard" ? " (+ GOG, XBOX)" : "") : "—", status: inst ? (inst.store === "XBOX" ? "err" : "ok") : "warn" },
      { id: "version", label: "Spielversion", value: inst?.exeVersion ? `${inst.exeVersion} · PATCH ${inst.patch}${inst.profileStatus === "experimental" ? " · PROFIL EXPERIMENTELL" : ""}` : "—", status: !inst ? "warn" : inst.supported ? "ok" : s === "patch" ? "warn" : "err" },
      { id: "dlc", label: "Phantom Liberty", value: inst?.phantomLiberty ? "INSTALLIERT" : "NICHT ERKANNT", status: "ok" },
      { id: "mods", label: "Mod-Frameworks", value: modsOk ? "7/7 AKTUELL" : "3/7 AKTUELL · 4 AKTION NÖTIG", status: modsOk ? "ok" : "warn" },
      { id: "runtime", label: "WebView2 / Netz", value: "OK · GITHUB ERREICHBAR", status: "ok" },
    ];
  }

  // ---------------- Spielerkennung ----------------
  async detectInstalls() {
    await sleep(500);
    const s = this.scenario;
    const installs: GameInstall[] =
      s === "nogame" || s === "notfound" ? [] : s === "old" ? [OLD_INSTALL] : s === "xbox" ? [XBOX_INSTALL] : s === "patch" ? [PATCH_INSTALL] :
      s === "ready" ? [STEAM_INSTALL] : [STEAM_INSTALL, GOG_INSTALL, XBOX_INSTALL];
    const has = (st: string) => installs.filter((i) => i.store === st).length;
    const sources: DetectionSource[] = [
      { id: "steam", label: "Steam", detail: "libraryfolders.vdf · AppID 1091500", status: has("STEAM") ? "found" : "none", count: has("STEAM") },
      { id: "gog", label: "GOG / Galaxy", detail: "Registry GOG.com\\Games", status: has("GOG") ? "found" : "none", count: has("GOG") },
      { id: "epic", label: "Epic Games", detail: "ProgramData\\Epic\\…\\Manifests\\*.item", status: "none", count: 0 },
      { id: "xbox", label: "Xbox-App / MS Store", detail: "XboxGames-Ordner + Registry", status: has("XBOX") ? "found" : "none", count: has("XBOX") },
      { id: "heroic", label: "Heroic Launcher", detail: "%APPDATA%\\heroic\\…", status: "skipped", count: 0 },
      { id: "playnite", label: "Playnite", detail: "%APPDATA%\\Playnite\\library", status: "skipped", count: 0 },
    ];
    return { sources, installs };
  }

  /**
   * Simuliert die PC-weite Suche. Echte Umsetzung (Phase 2): siehe docs/ARCHITECTURE.md §3.1a.
   * Funde werden SOFORT über onFound gemeldet, nicht erst am Ende.
   */
  async scanDrives(opts: ScanOptions, onProgress: (p: ScanProgress) => void, onFound: (inst: GameInstall) => void, signal: AbortSignal) {
    const drives: ScanDrive[] = [
      { letter: "C:", label: "System", type: "fixed", state: "pending" },
      { letter: "D:", label: "Spiele-SSD", type: "fixed", state: "pending" },
      { letter: "E:", label: "Daten-HDD", type: "fixed", state: "pending" },
      { letter: "F:", label: "USB-Stick", type: "removable", state: opts.includeRemovable ? "pending" : "skipped" },
      { letter: "Z:", label: "NAS", type: "network", state: opts.includeNetwork ? "pending" : "skipped" },
    ];
    const dirs = ["Program Files", "Program Files (x86)", "Games", "Spiele", "SteamLibrary\\steamapps\\common", "Users\\Du\\Downloads", "Epic Games", "GOG Games", "Modding", "Backup", "Heroic\\Games"];
    const skipped = ["Windows", "$Recycle.Bin", "System Volume Information", "ProgramData\\Microsoft", "WindowsApps"];
    // Wo die Simulation etwas „findet“ (Ordner außerhalb jedes Launchers)
    const hits: { drive: string; step: number; inst: GameInstall }[] = [];
    if (this.scenario === "nogame") hits.push({ drive: "E:", step: 9, inst: { ...STEAM_INSTALL, id: "scan-e", store: "OTHER", path: "E:\\Spiele\\Cyberpunk 2077", detectedBy: "PC-Suche (Laufwerk E:)" } });
    if (this.scenario === "standard") hits.push({ drive: "E:", step: 16, inst: { ...OLD_INSTALL, id: "scan-copy", store: "OTHER", path: "E:\\Backup\\Cyberpunk 2077 (Kopie)", phantomLiberty: false, detectedBy: "PC-Suche (Laufwerk E:)" } });
    const active = drives.filter((d) => d.state === "pending");
    const STEPS = 34;
    const found: GameInstall[] = [];
    let n = 0;
    this.log("INFO", "LAUNCHER", `PC-Suche gestartet: ${active.map((d) => d.letter).join(" ")} (übersprungen: ${drives.filter((d) => d.state === "skipped").map((d) => d.letter).join(" ") || "—"})`);
    for (let di = 0; di < active.length; di++) {
      const d = active[di];
      d.state = "scanning";
      for (let i = 0; i < STEPS; i++) {
        if (signal.aborted) { this.log("WARN", "LAUNCHER", "PC-Suche abgebrochen"); throw new DOMException("Abgebrochen", "AbortError"); }
        n += 41 + Math.floor(Math.random() * 90);
        if (i % 11 === 5) this.log("DEBUG", "LAUNCHER", `Übersprungen: ${d.letter}\\${skipped[(i + di) % skipped.length]} (Systemordner)`);
        const hit = hits.find((h) => h.drive === d.letter && h.step === i);
        if (hit) {
          found.push(hit.inst);
          this.log("INFO", "LAUNCHER", `PC-Suche: Fund ${hit.inst.path}\\bin\\x64\\Cyberpunk2077.exe (${hit.inst.exeVersion})`);
          onFound(structuredClone(hit.inst));
        }
        onProgress({
          drive: d.letter, currentPath: `${d.letter}\\${dirs[(i * 3 + di) % dirs.length]}\\…`, scannedDirs: n, found: found.length,
          percent: ((di * STEPS + i + 1) / (active.length * STEPS)) * 100, drives: structuredClone(drives),
        });
        await sleep(d.type === "removable" ? 45 : 85);
      }
      d.state = "done";
    }
    onProgress({ drive: "", currentPath: "Fertig.", scannedDirs: n, found: found.length, percent: 100, drives: structuredClone(drives) });
    this.log("INFO", "LAUNCHER", `PC-Suche beendet: ${n} Ordner, ${found.length} Fund(e)`);
    return found;
  }

  async validatePath(raw: string) {
    await sleep(350);
    const path = raw.trim().replace(/^"|"$/g, "").replace(/\//g, "\\").replace(/\\+$/, "");
    if (!path) throw new Error("Bitte einen Pfad angeben.");
    if (!/^[a-zA-Z]:\\/.test(path) && !path.startsWith("\\\\")) throw new Error("Ungültiger Pfad. Beispiel: D:\\Games\\Cyberpunk 2077");
    // Spielordner aus Exe-/bin\x64-Pfad ableiten
    const root = path.replace(/\\bin\\x64(\\cyberpunk2077\.exe)?$/i, "").replace(/\\cyberpunk2077\.exe$/i, "");
    if (/xboxgames|windowsapps/i.test(root)) {
      this.log("WARN", "LAUNCHER", `Pfad geprüft: ${root} → Xbox-Version (nicht unterstützt)`);
      return { ...XBOX_INSTALL, id: "manual-x" + Date.now(), path: root, detectedBy: "Manuell eingegeben" };
    }
    if (!/cyberpunk/i.test(root)) {
      this.log("WARN", "LAUNCHER", `Pfad geprüft: ${root} → keine Cyberpunk2077.exe`);
      throw new Error(`In „${root}“ gibt es kein bin\\x64\\Cyberpunk2077.exe. Gib den Spielordner an (der Ordner, in dem bin, archive, r6 und engine liegen).`);
    }
    this.log("INFO", "LAUNCHER", `Pfad geprüft: ${root} → Cyberpunk 2077 ${GAME_VER}`);
    return { ...STEAM_INSTALL, id: "manual-" + Date.now(), store: "OTHER" as const, path: root, detectedBy: "Manuell eingegeben" };
  }

  async pickFolder() {
    await sleep(400);
    this.log("INFO", "LAUNCHER", "Ordnerauswahl: E:\\Spiele\\Cyberpunk 2077");
    return { ...STEAM_INSTALL, id: "manual-1", store: "OTHER" as const, path: "E:\\Spiele\\Cyberpunk 2077", detectedBy: "Manuell gewählt" };
  }

  async validateDropped(file: File) {
    await sleep(500);
    if (file.name.toLowerCase() !== "cyberpunk2077.exe") throw new Error(`„${file.name}“ ist nicht Cyberpunk2077.exe`);
    this.log("INFO", "LAUNCHER", `Drag & Drop: ${file.name} validiert`);
    return { ...STEAM_INSTALL, id: "drop-" + Date.now(), store: "OTHER" as const, path: "F:\\Games\\Cyberpunk 2077", detectedBy: "Drag & Drop" };
  }

  // ---------------- Mods ----------------
  async getMods(install?: GameInstall) {
    await sleep(250);
    const st = structuredClone(this.modState);
    const targets = install?.profile ? PROFILE_TARGETS[install.profile] : undefined;
    if (targets) {
      for (const d of st.deps) {
        if (!targets[d.id]) continue;
        d.target = targets[d.id];
        // Szenario „Ältere Version“: passende ältere Mods sind installiert, nur zwei fehlen
        if (this.scenario === "old") {
          d.installed = d.id === "archivexl" || d.id === "nightlink" ? null : d.target;
          d.status = d.installed ? "ok" : "missing";
        }
      }
    }
    return st;
  }

  async installDeps(ids: string[], onProgress: (id: string, phase: "download" | "backup" | "extract" | "verify" | "done", pct: number, log: string) => void) {
    const bk = { id: "bk-" + Date.now(), created: new Date().toLocaleString("de-DE").slice(0, 17).replace(",", ""), label: "Vor Installation: " + ids.join(", "), files: 0, size: 0 };
    for (const id of ids) {
      const dep = this.modState.deps.find((d) => d.id === id)!;
      const zip = `${dep.name.replace(/\s/g, "")}-${dep.target}.zip`;
      onProgress(id, "download", 0, `↓ github.com/${dep.repo}/releases → ${zip}`);
      for (let p = 0; p <= 100; p += 10) { onProgress(id, "download", p, ""); await sleep(55); }
      onProgress(id, "backup", 100, `⧉ Backup: ${Math.floor(Math.random() * 20) + 3} Dateien gesichert`);
      bk.files += 8; bk.size += 2_300_000;
      await sleep(250);
      onProgress(id, "extract", 100, `⇲ Entpacke ${zip} → Spielordner`);
      await sleep(300);
      onProgress(id, "verify", 100, `✓ Prüfsummen OK (SHA-256)`);
      await sleep(200);
      dep.installed = dep.target; dep.status = "ok";
      onProgress(id, "done", 100, `${dep.name} ${dep.target} installiert`);
      this.log("INFO", "LAUNCHER", `Installiert: ${dep.name} ${dep.target}`);
    }
    if (ids.includes("cet") || ids.includes("nightlink")) this.log("INFO", "LAUNCHER", "CET bindings.json: overlay_key = POS1 (Insert reserviert für NIGHTLINK)");
    this.modState.backups.unshift(bk);
  }

  async uninstallAll(onLog: (l: string) => void) {
    const steps = ["NIGHTLINK-Dateien entfernen (37)", "Abhängigkeiten entfernen (214 Dateien)", "Backup bk-20261102-1830 wiederherstellen", "Prüfe Originalzustand", "Fertig: Spielordner im Originalzustand"];
    for (const s of steps) { onLog(s); await sleep(450); }
    this.modState.deps.forEach((d) => { d.installed = null; d.status = "missing"; });
    this.log("WARN", "LAUNCHER", "Deinstallation abgeschlossen, Originalzustand wiederhergestellt");
  }
  async restoreBackup(id: string) { await sleep(900); this.log("INFO", "LAUNCHER", `Backup ${id} wiederhergestellt`); }
  async deleteBackup(id: string) { await sleep(200); this.modState.backups = this.modState.backups.filter((b) => b.id !== id); this.log("INFO", "LAUNCHER", `Backup ${id} gelöscht`); }

  // ---------------- Lobby ----------------
  async getFriends() { await sleep(300); return this.scenario === "nosteam" ? [] : FRIENDS.map((f) => ({ ...f })); }
  async getInvites(): Promise<Invite[]> {
    if (this.scenario === "nosteam") return [];
    return [{ id: "inv-1", from: FRIENDS[0], code: "NL-7F3K-Q9ZD", mode: "freeroam" }];
  }
  onLobby(cb: (e: LobbyEvent) => void) { this.lobbyCbs.push(cb); }
  private emit(e: LobbyEvent) { this.lobbyCbs.forEach((cb) => cb(e)); }
  /** Eigene Spielversion = gewählte Installation (Demo: 2.5 bzw. 2.31) */
  get selfPatch() { return this.scenario === "old" ? "2.31" : "2.5"; }
  private self(): LobbyPlayer { return { steamId: "76561198000000001", name: "Du", role: "HOST", ping: 0, state: "connected", self: true, hue: 50, patch: this.selfPatch }; }

  async createLobby(opts: LobbyOptions) {
    if (this.scenario === "nosteam") throw new Error("Steam läuft nicht. Starte Steam und versuche es erneut.");
    this.log("INFO", "NETBRIDGE", "netbridge gestartet (AppID 480, PID 9932)");
    await sleep(700);
    this.lobby = { code: "NL-" + rnd4() + "-" + rnd4(), options: opts, players: [this.self()], isHost: true };
    this.log("INFO", "NETBRIDGE", `Lobby erstellt ${this.lobby.code} (FriendsOnly, max ${opts.maxPlayers}, nl_proto=1, nl_game=${this.selfPatch}, nl_mix=${opts.versionMix ? 1 : 0}, nl_pvp=${opts.pvp ? 1 : 0}, nl_gore=${opts.gore ? 1 : 0})`);
    this.startPingSim();
    return structuredClone(this.lobby);
  }

  async invite(steamId: string) {
    if (!this.lobby) return;
    const f = FRIENDS.find((x) => x.steamId === steamId)!;
    if (this.lobby.players.some((p) => p.steamId === steamId)) return;
    // Simulation der Spielversionen: Kowalski_77 spielt Patch 2.31, nyx Patch 2.2 (noch ohne Profil), alle anderen 2.5
    const friendPatch = f.name === "Kowalski_77" ? "2.31" : f.name === "nyx" ? "2.2" : "2.5";
    this.lobby.players.push({ steamId, name: f.name, role: "SPIELER", ping: null, state: "invited", hue: f.hue, patch: friendPatch });
    this.log("INFO", "NETBRIDGE", `InviteUserToLobby → ${f.name}`);
    this.emit({ type: "update", lobby: structuredClone(this.lobby) });
    await sleep(1800 + Math.random() * 1200);
    if (!this.lobby) return;
    const p = this.lobby.players.find((x) => x.steamId === steamId);
    if (!p) return;
    const reject = (reason: string) => {
      this.lobby!.players = this.lobby!.players.filter((x) => x.steamId !== steamId);
      this.log("WARN", "NETBRIDGE", `Beitritt abgelehnt: ${f.name} (Patch ${friendPatch}): ${reason}`);
      this.emit({ type: "rejected", name: f.name, reason });
      this.emit({ type: "update", lobby: structuredClone(this.lobby!) });
    };
    if (friendPatch !== this.selfPatch) {
      const hasProfile = friendPatch === "2.5" || friendPatch === "2.31";
      if (!hasProfile) return reject(`${f.name} spielt Patch ${friendPatch}. Für diese Version gibt es noch kein Kompatibilitätsprofil (geplant).`);
      if (!this.lobby.options.versionMix) return reject(`Spielversion verschieden: ${f.name} hat Patch ${friendPatch}, Host hat Patch ${this.selfPatch}. Tipp: „Gemischte Spielversionen“ in der Lobby erlauben (nur Free Roam).`);
      const common = Number(friendPatch.replace(".", "").padEnd(3, "0")) < Number(this.selfPatch.replace(".", "").padEnd(3, "0")) ? friendPatch : this.selfPatch;
      this.log("INFO", "NETBRIDGE", `Versions-Mix: ${f.name} Patch ${friendPatch} ↔ Host ${this.selfPatch} → gemeinsamer Inhaltsstand ${common}`);
      this.emit({ type: "notice", title: "Versions-Mix aktiv", msg: `${f.name} spielt Patch ${friendPatch}. Gemeinsamer Inhaltsstand: Patch ${common}. Neuere Inhalte (Fahrzeuge, Waffen, Wetter) werden in Spawn-Listen ausgeblendet bzw. bei Älteren ersetzt.` });
    }
    p.state = "joining";
    this.emit({ type: "update", lobby: structuredClone(this.lobby) });
    await sleep(1100);
    if (!this.lobby) return;
    p.state = "connected";
    p.ping = 30 + Math.floor(Math.random() * 60);
    this.log("INFO", "NETBRIDGE", `P2P verbunden: ${f.name} (Relay, ${p.ping} ms)`);
    this.emit({ type: "update", lobby: structuredClone(this.lobby) });
  }

  async kick(steamId: string) {
    if (!this.lobby) return;
    const p = this.lobby.players.find((x) => x.steamId === steamId);
    this.lobby.players = this.lobby.players.filter((x) => x.steamId !== steamId);
    this.log("WARN", "NETBRIDGE", `Spieler gekickt: ${p?.name}`);
    this.emit({ type: "update", lobby: structuredClone(this.lobby) });
  }

  async joinLobby(code: string) {
    if (this.scenario === "nosteam") throw new Error("Steam läuft nicht.");
    const norm = code.trim().toUpperCase();
    if (!/^NL-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(norm)) throw new Error("Ungültiger Lobby-Code. Format: NL-XXXX-XXXX");
    this.log("INFO", "NETBRIDGE", `JoinLobby ${norm}`);
    await sleep(1200);
    if (norm === "NL-0000-0000") throw new Error("Lobby nicht gefunden oder voll.");
    const host = FRIENDS[0];
    this.lobby = {
      code: norm, isHost: false,
      options: { mode: "freeroam", maxPlayers: 4, pvp: true, rights: "trusted", allowFun: true, gore: true, versionMix: true },
      players: [
        { steamId: host.steamId, name: host.name, role: "HOST", ping: 42, state: "connected", hue: host.hue, patch: "2.5" },
        { ...this.self(), role: "SPIELER", ping: 0 },
        { steamId: FRIENDS[5].steamId, name: FRIENDS[5].name, role: "SPIELER", ping: 67, state: "connected", hue: FRIENDS[5].hue, patch: "2.31" },
      ],
    };
    this.log("INFO", "NETBRIDGE", `Lobby beigetreten: ${norm}, Host ${host.name} (Patch 2.5), Versions-Mix erlaubt, eigene Version ${this.selfPatch}`);
    this.startPingSim();
    return structuredClone(this.lobby);
  }

  async updateLobby(patch: Partial<LobbyOptions>) {
    if (!this.lobby || !this.lobby.isHost) return;
    this.lobby.options = { ...this.lobby.options, ...patch };
    const parts = Object.entries(patch).map(([k, v]) => `nl_${k}=${v === true ? 1 : v === false ? 0 : v}`);
    this.log("INFO", "NETBRIDGE", `SetLobbyData ${parts.join(" ")} → an alle Spieler verteilt`);
    this.emit({ type: "update", lobby: structuredClone(this.lobby) });
  }

  async leaveLobby() {
    this.lobby = null;
    this.log("INFO", "NETBRIDGE", "Lobby verlassen, P2P-Sessions geschlossen");
  }

  private startPingSim() {
    this.timers.push(window.setInterval(() => {
      if (!this.lobby) return;
      let changed = false;
      for (const p of this.lobby.players) {
        if (p.state === "connected" && !p.self && p.ping !== null) {
          p.ping = Math.max(12, Math.min(180, p.ping + Math.round((Math.random() - 0.5) * 14)));
          changed = true;
        }
      }
      if (changed) this.emit({ type: "update", lobby: structuredClone(this.lobby) });
    }, 1500));
  }

  // ---------------- Spielstart ----------------
  async launch(withLobby: boolean, onStep: (i: number, step: LaunchStep, state: "run" | "ok" | "err") => void) {
    const steps: LaunchStep[] = [
      { id: "compat", label: "Kompatibilität prüfen", detail: `Spiel ${GAME_VER} ↔ Manifest · 7/7 Mods aktuell` },
      { id: "netbridge", label: "netbridge starten", detail: withLobby ? "AppID 480 · SteamAPI_Init OK · PID 9932" : "übersprungen (Solo)" },
      { id: "lobby", label: "Lobby synchronisieren", detail: withLobby ? "nl_proto=1 · Versionen identisch" : "übersprungen (Solo)" },
      { id: "game", label: "Spiel starten", detail: "steam://rungameid/1091500" },
      { id: "core", label: "Warte auf NIGHTLINK Core", detail: "Named Pipe \\\\.\\pipe\\nightlink-14872 verbunden" },
      { id: "online", label: withLobby ? "Verbunden" : "Bereit", detail: withLobby ? "Remote-Spieler werden geladen" : "Mod-Menü: Taste EINFG" },
    ];
    for (let i = 0; i < steps.length; i++) {
      onStep(i, steps[i], "run");
      await sleep(i === 3 ? 1600 : i === 4 ? 1400 : 700);
      if (this.scenario === "nosteam" && steps[i].id === "netbridge" && withLobby) {
        onStep(i, { ...steps[i], detail: "SteamAPI_Init fehlgeschlagen: Steam läuft nicht" }, "err");
        this.log("ERROR", "NETBRIDGE", "SteamAPI_Init() == false (Steam-Client nicht aktiv)");
        throw new Error("Steam läuft nicht");
      }
      onStep(i, steps[i], "ok");
      this.log("INFO", i === 1 || i === 2 ? "NETBRIDGE" : i === 4 ? "CORE" : "LAUNCHER", `${steps[i].label}: ${steps[i].detail}`);
    }
  }
}

function rnd4() {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 4; i++) s += a[Math.floor(Math.random() * a.length)];
  return s;
}
