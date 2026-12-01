// HostBridge: echte Daten aus der NIGHTLINK.exe (C#, launcher/NightlinkLauncher/HostBridge.cs) über WebView2-Nachrichten.
// v0.1.0 (Vorschau): echte Spielerkennung, PC-Suche, Pfadprüfung, Mod-Status, Logs.
// Installieren, Lobby und Spielstart kommen in späteren Versionen → caps = false, die Screens zeigen das an.
import type {
  Bridge, BridgeCaps, DetectionSource, Friend, GameInstall, Invite, LaunchStep, Lobby, LobbyEvent, LobbyOptions,
  LogLine, ModState, ScanOptions, ScanProgress, SystemCheck, InstallPhase,
} from "./bridge";

interface WebView {
  postMessage(msg: unknown): void;
  postMessageWithAdditionalObjects?(msg: unknown, objs: unknown[]): void;
  addEventListener(type: "message", cb: (e: MessageEvent) => void): void;
}
type HostMsg =
  | { type: "result"; id: number; ok: boolean; result?: unknown; error?: string; cancelled?: boolean }
  | { type: "event"; event: string; data: unknown };

export function hostWebView(): WebView | null {
  const w = (window as unknown as { chrome?: { webview?: WebView } }).chrome?.webview;
  return w ?? null;
}

export class NotAvailableError extends Error {}

export class HostBridge implements Bridge {
  readonly isMock = false;
  readonly mode = "host" as const;
  readonly caps: BridgeCaps = { realDetection: true, install: false, lobby: false, launch: false };
  version = "?";
  nativeDrag = false;
  private steamOnline = false;
  private seq = 0;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  private listeners = new Map<string, Set<(d: unknown) => void>>();
  private logs: LogLine[] = [];
  private logCbs = new Set<(l: LogLine) => void>();

  constructor(private wv: WebView) {
    wv.addEventListener("message", (e) => this.onMessage(e.data as HostMsg));
    this.on("log", (d) => {
      const l = d as LogLine;
      this.logs.push(l);
      if (this.logs.length > 800) this.logs.shift();
      this.logCbs.forEach((cb) => cb(l));
    });
    // Fehler der Oberfläche ins Launcher-Log schreiben
    window.addEventListener("error", (e) => void this.call("log.write", { level: "ERROR", msg: `${e.message} @ ${e.filename}:${e.lineno}` }).catch(() => {}));
    window.addEventListener("unhandledrejection", (e) => void this.call("log.write", { level: "ERROR", msg: `Promise: ${String(e.reason)}` }).catch(() => {}));
  }

  /** Einmalig vor dem ersten Rendern: Version, Steam-Status, bisherige Logs. */
  async init() {
    const info = await this.call<{ version: string; steamOnline: boolean; nativeDrag: boolean; logs: LogLine[] }>("app.info");
    this.version = info.version;
    this.steamOnline = info.steamOnline;
    this.nativeDrag = info.nativeDrag;
    this.logs = info.logs ?? [];
  }

  // ---------------------------------------------------------------- RPC
  call<T = unknown>(method: string, params?: unknown, extra?: unknown[]): Promise<T> {
    const id = ++this.seq;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      const msg = { type: "call", id, method, params: params ?? {} };
      if (extra?.length && this.wv.postMessageWithAdditionalObjects) this.wv.postMessageWithAdditionalObjects(msg, extra);
      else this.wv.postMessage(msg);
    });
  }
  private onMessage(m: HostMsg) {
    if (!m || typeof m !== "object") return;
    if (m.type === "result") {
      const p = this.pending.get(m.id);
      if (!p) return;
      this.pending.delete(m.id);
      if (m.ok) p.resolve(m.result);
      else p.reject(m.cancelled ? new DOMException("Abgebrochen", "AbortError") : new Error(m.error ?? "Unbekannter Fehler"));
    } else if (m.type === "event") {
      this.listeners.get(m.event)?.forEach((cb) => cb(m.data));
    }
  }
  private on(evt: string, cb: (d: unknown) => void): () => void {
    if (!this.listeners.has(evt)) this.listeners.set(evt, new Set());
    this.listeners.get(evt)!.add(cb);
    return () => this.listeners.get(evt)?.delete(cb);
  }

  // ---------------------------------------------------------------- echt
  steamUser() { return { name: "Du", steamId: "—", online: this.steamOnline }; }
  systemChecks() { return this.call<SystemCheck[]>("sys.checks"); }
  detectInstalls() { return this.call<{ sources: DetectionSource[]; installs: GameInstall[] }>("game.detect"); }

  async scanDrives(opts: ScanOptions, onProgress: (p: ScanProgress) => void, onFound: (inst: GameInstall) => void, signal: AbortSignal) {
    const offP = this.on("scan.progress", (d) => onProgress(d as ScanProgress));
    const offF = this.on("scan.found", (d) => onFound(d as GameInstall));
    const onAbort = () => void this.call("game.scan.cancel").catch(() => {});
    signal.addEventListener("abort", onAbort);
    try {
      return await this.call<GameInstall[]>("game.scan.start", opts);
    } finally {
      offP(); offF();
      signal.removeEventListener("abort", onAbort);
    }
  }
  pickFolder() { return this.call<GameInstall | null>("game.pickFolder"); }
  validatePath(path: string) { return this.call<GameInstall>("game.validatePath", { path }); }
  validateDropped(file: File) { return this.call<GameInstall>("game.validateDropped", {}, [file]); }
  getMods(install: GameInstall) { return this.call<ModState>("mods.get", { path: install.path, profile: install.profile ?? null }); }

  getLogs() { return [...this.logs]; }
  onLog(cb: (l: LogLine) => void) { this.logCbs.add(cb); return () => { this.logCbs.delete(cb); }; }
  exportLogs() { return this.call<string>("logs.export"); }
  openFolder(kind: "logs" | "backups" | "game") { void this.call("app.openFolder", { kind }); }
  openUrl(url: string) { void this.call("app.openUrl", { url }); }
  window(cmd: "min" | "max" | "close" | "drag") { void this.call("window", { cmd }); }

  // ---------------------------------------------------------------- noch nicht verfügbar (v0.1.0)
  private na(what: string): never { throw new NotAvailableError(`${what} ist in dieser Vorschau-Version noch nicht verfügbar.`); }
  async installDeps(_ids: string[], _p: (id: string, phase: InstallPhase, pct: number, log: string) => void): Promise<void> { this.na("Installieren"); }
  async uninstallAll(_l: (log: string) => void): Promise<void> { this.na("Deinstallieren"); }
  async restoreBackup(_id: string): Promise<void> { this.na("Backup wiederherstellen"); }
  async deleteBackup(_id: string): Promise<void> { this.na("Backup löschen"); }
  async getFriends(): Promise<Friend[]> { return []; }
  async getInvites(): Promise<Invite[]> { return []; }
  async createLobby(_o: LobbyOptions): Promise<Lobby> { this.na("Multiplayer"); }
  async invite(_s: string): Promise<void> { this.na("Multiplayer"); }
  async kick(_s: string): Promise<void> { this.na("Multiplayer"); }
  async joinLobby(_c: string): Promise<Lobby> { this.na("Multiplayer"); }
  async leaveLobby(): Promise<void> { /* nichts zu tun */ }
  async updateLobby(_p: Partial<LobbyOptions>): Promise<void> { this.na("Multiplayer"); }
  onLobby(_cb: (e: LobbyEvent) => void) { /* keine Lobby-Ereignisse in v0.1.0 */ }
  async launch(_w: boolean, _s: (i: number, step: LaunchStep, state: "run" | "ok" | "err") => void): Promise<void> { this.na("Spielstart"); }
}
