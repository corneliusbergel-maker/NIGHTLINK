// Schnittstelle UI ↔ C#-Host.
// Phase 1 (Prototyp): MockBridge simuliert alle Daten.
// Phase 2: WebViewBridge implementiert dasselbe Interface über chrome.webview.postMessage.

export type Store = "STEAM" | "GOG" | "EPIC" | "XBOX" | "OTHER";
export type Status = "ok" | "warn" | "err";

export interface SystemCheck { id: string; label: string; value: string; status: Status; }

export interface GameInstall {
  id: string;
  store: Store;
  path: string;
  exeVersion: string | null;   // Dateiversion der Exe, z. B. 3.0.88.46235
  patch: string | null;        // Anzeigename, z. B. 2.5
  phantomLiberty: boolean;
  checks: { label: string; ok: boolean }[];
  supported: boolean;
  reason?: string;             // Begründung, wenn nicht unterstützt
  detectedBy: string;          // woher die Installation stammt
  /** Kompatibilitätsprofil (installer/dependencies.json → gameProfiles), z. B. "2.31" */
  profile?: string | null;
  profileStatus?: "stable" | "experimental" | "planned" | null;
  /** Inhaltsstand für Versions-Mix: 2.31 → 231. Die Lobby nutzt den kleinsten gemeinsamen Stand. */
  contentLevel?: number;
  note?: string | null;
}

export interface DetectionSource { id: string; label: string; detail: string; status: "found" | "none" | "skipped"; count: number; }

/** Laufwerk für die PC-weite Suche. Netzlaufwerke nur auf Wunsch (langsam). */
export type DriveType = "fixed" | "removable" | "network";
export interface ScanDrive { letter: string; label: string; type: DriveType; state: "pending" | "scanning" | "done" | "skipped"; }
export interface ScanOptions { includeRemovable: boolean; includeNetwork: boolean; }
export interface ScanProgress { drive: string; currentPath: string; scannedDirs: number; found: number; percent: number; drives: ScanDrive[]; }

/** planned = eigene Komponente, noch nicht installierbar (zählt nicht als offene Aktion) */
export type DepStatus = "ok" | "outdated" | "missing" | "broken" | "unknown" | "planned";
export interface ModDep {
  id: string; name: string; repo: string; license: string;
  installed: string | null; target: string; status: DepStatus;
  own?: boolean;  // NIGHTLINK-eigene Komponente
  note?: string | null;
}
export interface Backup { id: string; created: string; label: string; files: number; size: number; }
export interface ModState { deps: ModDep[]; backups: Backup[]; cetOverlayKey: string; manifestInfo?: string; }
export type InstallPhase = "download" | "backup" | "extract" | "verify" | "done";

export type FriendStatus = "in-nl" | "online" | "ingame" | "away" | "offline";
export interface Friend { steamId: string; name: string; status: FriendStatus; game?: string; hue: number; }

export interface LobbyOptions {
  mode: "freeroam" | "story"; maxPlayers: number; pvp: boolean; rights: "host" | "trusted" | "all"; allowFun: boolean;
  /** Ultra-Gore: erzwungene Zerstückelung + mehr Blut bei NPCs/Puppets. Host-Einstellung, wird an alle verteilt (nl_gore). */
  gore: boolean;
  /** Gemischte Spielversionen erlauben (nur Free Roam). Inhalte richten sich nach der ältesten Version in der Lobby. */
  versionMix: boolean;
}
export interface LobbyPlayer {
  steamId: string; name: string; role: "HOST" | "SPIELER"; ping: number | null; state: "connected" | "invited" | "joining"; self?: boolean; hue: number;
  /** Spielversion dieses Spielers (Patch), z. B. "2.31" */
  patch?: string;
}
export interface Lobby { code: string; options: LobbyOptions; players: LobbyPlayer[]; isHost: boolean; }
export interface Invite { id: string; from: Friend; code: string; mode: LobbyOptions["mode"]; }

export type LobbyEvent =
  | { type: "update"; lobby: Lobby }
  | { type: "rejected"; name: string; reason: string }
  | { type: "closed"; reason: string }
  | { type: "notice"; title: string; msg: string };

export interface LaunchStep { id: string; label: string; detail: string; }

export type LogLevel = "DEBUG" | "INFO" | "WARN" | "ERROR";
export type LogSource = "LAUNCHER" | "NETBRIDGE" | "CORE" | "CET" | "UI";
export interface LogLine { ts: string; level: LogLevel; src: LogSource; msg: string; }

/** Was die aktive Bridge wirklich kann. Die Vorschau-Exe (v0.2.0) erkennt, installiert und startet solo; Lobby/Multiplayer fehlt noch (Phase 4). */
export interface BridgeCaps { realDetection: boolean; install: boolean; lobby: boolean; launch: boolean; }

export interface Bridge {
  readonly isMock: boolean;
  /** "host" = echte Daten aus der NIGHTLINK.exe, "demo" = Simulation (Prototyp/Demo-Modus) */
  readonly mode: "host" | "demo";
  readonly caps: BridgeCaps;
  steamUser(): { name: string; steamId: string; online: boolean };
  systemChecks(): Promise<SystemCheck[]>;
  detectInstalls(): Promise<{ sources: DetectionSource[]; installs: GameInstall[] }>;
  /**
   * Durchsucht ALLE Laufwerke des PCs nach bin\x64\Cyberpunk2077.exe (bzw. Xbox-Layout).
   * Jeder Fund wird sofort über onFound gemeldet (nicht erst am Ende), damit er direkt verwendet werden kann.
   */
  scanDrives(opts: ScanOptions, onProgress: (p: ScanProgress) => void, onFound: (inst: GameInstall) => void, signal: AbortSignal): Promise<GameInstall[]>;
  pickFolder(): Promise<GameInstall | null>;
  /** Per Drag & Drop abgelegte Datei prüfen (in der Exe liefert WebView2 den echten Pfad). */
  validateDropped(file: File): Promise<GameInstall>;
  /** Prüft einen vom Nutzer eingegebenen Pfad: Spielordner, bin\x64-Ordner oder direkt die Exe. Wirft mit verständlicher Meldung. */
  validatePath(path: string): Promise<GameInstall>;
  getMods(install: GameInstall): Promise<ModState>;
  installDeps(ids: string[], onProgress: (id: string, phase: InstallPhase, pct: number, log: string) => void): Promise<void>;
  uninstallAll(onLog: (log: string) => void): Promise<void>;
  restoreBackup(id: string, onLog?: (log: string) => void): Promise<void>;
  deleteBackup(id: string): Promise<void>;
  getFriends(): Promise<Friend[]>;
  getInvites(): Promise<Invite[]>;
  createLobby(opts: LobbyOptions): Promise<Lobby>;
  invite(steamId: string): Promise<void>;
  kick(steamId: string): Promise<void>;
  joinLobby(codeOrInvite: string): Promise<Lobby>;
  leaveLobby(): Promise<void>;
  /** Host ändert Lobby-Regeln live (z. B. PvP, Ultra-Gore). */
  updateLobby(patch: Partial<LobbyOptions>): Promise<void>;
  onLobby(cb: (e: LobbyEvent) => void): void;
  launch(withLobby: boolean, onStep: (i: number, step: LaunchStep, state: "run" | "ok" | "err") => void): Promise<void>;
  getLogs(): LogLine[];
  /** Rückgabe: Funktion zum Abmelden. */
  onLog(cb: (l: LogLine) => void): () => void;
  exportLogs(): Promise<string>;
  openFolder(kind: "logs" | "backups" | "game"): void;
  /** Öffnet eine Webseite im Standardbrowser (nur GitHub/Microsoft). */
  openUrl(url: string): void;
  window(cmd: "min" | "max" | "close" | "drag"): void;
}
