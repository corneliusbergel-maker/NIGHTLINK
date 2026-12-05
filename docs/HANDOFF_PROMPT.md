# Übergabe-Prompt für Claude Code (lokal auf dem Windows-PC)

> So benutzen: Repository auf dem PC öffnen, Claude Code im Repo-Ordner starten und alles unterhalb der Linie als erste Nachricht einfügen.
> Stand: 2026-12-04 · Branch `claude/exciting-goldberg-q85kpt` · letzte Version: v0.1.0-preview (gebaut, noch nicht veröffentlicht)
>
> **Nachtrag 2026-12-05 (lokale Session):** Schritt 0 erledigt (Git, Node 24, .NET 8.0.415, gh angemeldet; MSVC/CMake für Phase 4 noch nicht geprüft). Schritt 1 übersprungen: Statt v0.1 direkt v0.2.0-preview veröffentlichen (`docs/releases/v0.2.0-preview.md`). Schritt 3 (v0.2) ist umgesetzt und getestet, Details in `docs/STATUS.md`. Von §3 sind geprüft: Exe startet, Erkennung + Exe-Version, PC-Suche, Dateiversionen, Asset-Namen. Offen sind CET-`bindings.json` am echten Spiel, Profil 2.31 gegen Release-Notizen und Steam mit zwei Apps (Phase 4). Weiter mit Schritt 2 (Test durch den Nutzer an einer Steam-/GOG-/Epic-Installation), dann Schritt 4.

---

Du übernimmst das Projekt **NIGHTLINK** (Koop-Multiplayer, Mod-Menü und Launcher für Cyberpunk 2077 auf dem PC). Bisher hat eine Claude-Code-Cloud-Session daran gearbeitet. Sie konnte weder das Spiel starten noch Windows-Programme ausführen, keine Tags pushen und keine Releases anlegen. **Du läufst auf meinem Windows-PC**, auf dem das Spiel installiert ist. Damit kannst du jetzt das tun, was bisher nicht ging: echte Tests, C++-Builds mit MSVC, Releases.

## 1. Zuerst lesen (in dieser Reihenfolge)

1. `CLAUDE.md`: Arbeitsweise und harte Regeln (verbindlich)
2. `docs/STATUS.md`: was fertig, ungetestet oder offen ist
3. `docs/MASTER_PROMPT.md`: der ursprüngliche Auftrag (Phasen 0–7)
4. `docs/ARCHITECTURE.md`: Entscheidungen 1–3, §3.1a PC-Suche, §3.7 Ultra-Gore, §3.8 ältere Spielversionen und Versions-Mix, Risiken
5. `installer/dependencies.json`: Manifest v2 mit Kompatibilitätsprofilen je Spielversion
6. Bei Bedarf: `docs/DESIGN.md` (Design-System inkl. Sound-Pegeln), `docs/MENU_FEATURES.md` (68 Menü-Funktionen), `shared/PROTOCOL.md` (Netzwerkprotokoll), `docs/STORY_COOP.md` (Bauplan Phase 6), `CREDITS.md`

## 2. Was es gibt und wie es funktioniert

**Gesamtbild:**
- `launcher/` enthält die Oberfläche (`ui/`, TypeScript) und den Windows-Host (`NightlinkLauncher/`, C#).
- `netbridge/`, `core-plugin/`, `cet-mod/`, `menu-ui/` und `redscript/` sind bisher **nur leere Ordner mit README**.
- Spiel-Plugin, Mod-Menü und Multiplayer existieren noch nicht.

**Oberfläche** `launcher/ui/`:
- HTML/CSS/TypeScript, ohne Framework. `npm run check` macht die Typprüfung (tsc) und baut mit esbuild **eine** selbstständige Datei `dist/index.html` (Fonts eingebettet, offline). Diese Datei ist im Repo eingecheckt.
- `src/bridge.ts` ist der **Vertrag** zwischen Oberfläche und Host: Typen plus `Bridge`-Interface mit `caps`, d. h. was die Bridge wirklich kann.
- `src/mock.ts` (`MockBridge`): Simulation für Prototyp und Demo-Modus mit 8 Szenarien (`?scenario=standard|ready|old|nosteam|nogame|notfound|xbox|patch`).
- `src/hostbridge.ts` (`HostBridge`): spricht in der Exe per WebView2-Nachrichten mit C#. Format: `{type:"call",id,method,params}` → `{type:"result",id,ok,result|error}`, Ereignisse `{type:"event",event,data}`.
- `src/main.ts`: Erkennt `window.chrome.webview` und startet dann den Echt-Modus. Das Panel „◆“ oben rechts schaltet zwischen „Echt – dein PC“ und Demo-Szenarien um.
- Screens in `src/screens/`: boot, game, mods, lobby, start, settings. Dazu `src/scan.ts` (PC-Suche, übernimmt Funde sofort), `src/pathdialog.ts` (Pfad angeben) und `src/sound.ts` (synthetische, leise UI-Sounds mit `measureSfx` zum Messen).
- Tests: `launcher/ui/tests/` (Playwright, siehe README dort). Nach jeder UI-Änderung mindestens `shoot.cjs`, `host-test.cjs` und den passenden Fach-Test laufen lassen. Erwartete Ausgabe: `NO ERRORS`.

**Windows-Host** `launcher/NightlinkLauncher/` (.NET 8, WinForms + WebView2 1.0.4258.31):
- `Program.cs`: Einstieg, nur eine Instanz, globale Fehler-Logs
- `MainForm.cs`: rahmenloses Fenster. Lädt die eingebettete `index.html` über die virtuelle Adresse `https://nightlink.ui/`. Autoplay ist erlaubt (Start-Sound). Fenster-Ziehen per CSS `app-region` (`IsNonClientRegionSupportEnabled` per Reflection) oder Fallback „drag“. DevTools gibt es nur mit `NIGHTLINK_DEV=1`.
- `HostBridge.cs`: RPC-Methoden `app.info`, `sys.checks`, `game.detect`, `game.scan.start/cancel`, `game.pickFolder`, `game.validatePath`, `game.validateDropped` (echter Pfad über `postMessageWithAdditionalObjects`), `mods.get`, `logs.export`, `log.write`, `app.openFolder`, `app.openUrl` (nur GitHub/Microsoft), `window`
- `GameDetector.cs`: Steam (libraryfolders.vdf + appmanifest_1091500), GOG (Registry), Epic (Manifeste), Xbox (XboxGames + `.GamingRoot`), Heroic, Cache `installs.json`. Playnite wird übersprungen (LiteDB).
- `DriveScanner.cs`: PC-Suche auf allen Laufwerken in einem eigenen Thread mit niedriger I/O-Priorität. Überspringt Junctions und Systemordner. Jeder Fund wird sofort per Ereignis gemeldet.
- `GameValidator.cs`: Pfad-Normalisierung, Ordnerprüfung, Exe-Version über `FileVersionInfo`, Phantom Liberty, Zuordnung zum Kompatibilitätsprofil.
- `Manifest.cs`: liest das eingebettete `dependencies.json` (`ProfileFor`, `TargetFor`, `PatchFor`).
- `ModStatus.cs`: Mod-Versionen über Dateiversionen, Ziel je Profil, CET-Overlay-Taste aus `bindings.json`.
- `SystemChecks.cs`, `Log.cs`: Logs nach `%LOCALAPPDATA%\NIGHTLINK\logs\`, ZIP-Export auf den Desktop.
- **v0.1.0-preview verändert nichts am Spielordner.** `caps.install`, `caps.lobby` und `caps.launch` sind `false`, die Oberfläche zeigt das ehrlich an.

**Build und Release:**
- Lokal bauen: `dotnet publish launcher/NightlinkLauncher/NightlinkLauncher.csproj -c Release -o out` erzeugt `out/NIGHTLINK.exe` (Single-File, self-contained, ~67 MB).
- Vorher `npm run check` in `launcher/ui`, denn die Exe bettet `ui/dist/index.html` ein.
- `.github/workflows/release.yml`: Windows-Build bei jedem Push (Artefakt). Bei Tag `v*`, veröffentlichtem Release oder manuell hängt er die Exe und SHA256 an das Release. Die Release-Notizen kommen aus `docs/releases/<tag>.md`.

**Kompatibilität:**
- Profile: 2.5 = stable, 2.31 = experimental, 2.3/2.21/2.2/2.13/2.12 = planned.
- Xbox/MS-Store-Version wird erkannt, aber nicht unterstützt (RED4ext Issue #159).
- Versions-Mix (z. B. 2.31 + 2.5) ist nur im Free Roam erlaubt. Story-Koop braucht dieselbe Version.

## 3. Ungeprüft: auf diesem PC verifizieren

- [ ] Startet `NIGHTLINK.exe`? Funktionieren Fenster ziehen, maximieren, minimieren und am Rand vergrößern? Kommt der Start-Sound?
- [ ] Spielerkennung: richtiger Store, Exe-Version (ändert Hotfix 2.500.200 die Build-Nummer?), Phantom-Liberty-Erkennung (`archive\pc\ep1` oder `r6\cache\tweakdb_ep1.bin`?)
- [ ] Dauer der PC-Suche, unerwartete Funde, übersprungene Ordner (Log)
- [ ] Mod-Versionen: Stimmen die Dateiversionen der DLLs mit den Release-Tags überein? Sonst zeigt die UI falsche Versionen oder „INSTALLIERT ?“. Dann `ModStatus.cs` anpassen, z. B. Version aus einer anderen Datei lesen.
- [ ] CET `bindings.json`: Ist das Format `{"cet":{"overlay_key":<uint64>}}` mit VK-Code in den oberen 16 Bit korrekt?
- [ ] Asset-Dateinamen der Framework-Releases (`assetPattern` in `dependencies.json`) gegen die echten GitHub-Releases prüfen
- [ ] Profil 2.31: Versionen gegen die Release-Notizen prüfen. Läuft redscript 1.0 unter 2.31?
- [ ] Läuft Steam mit zwei Apps gleichzeitig (Spiel 1091500 + netbridge mit AppID 480)? Erster Test in Phase 4.

## 4. Was als Nächstes zu tun ist (Reihenfolge einhalten, nach jedem Schritt mich testen lassen)

**Schritt 0: Umgebung.** Prüfe oder installiere: Git, Node.js 22, .NET 8 SDK, GitHub CLI `gh` (angemeldet). Für Phase 4: Visual Studio 2022 Build Tools mit „Desktopentwicklung mit C++“ und CMake. Branch `claude/exciting-goldberg-q85kpt` auschecken und `npm install` in `launcher/ui` ausführen.

**Schritt 1: Release v0.1.0-preview veröffentlichen.**
- Variante A: `git tag v0.1.0-preview` und `git push origin v0.1.0-preview`. Der Workflow erstellt dann das Pre-Release mit der Exe.
- Variante B: `gh release create v0.1.0-preview --target claude/exciting-goldberg-q85kpt --prerelease --title "NIGHTLINK v0.1.0-preview" --notes-file docs/releases/v0.1.0-preview.md`.
- Danach prüfen, ob `NIGHTLINK.exe` und `NIGHTLINK.exe.sha256.txt` unter Assets hängen.

**Schritt 2: Launcher-Test mit mir.** Exe starten und die Punkte aus §3 durchgehen. Logs liegen unter `%LOCALAPPDATA%\NIGHTLINK\logs\` (oder der ZIP-Export). Fehler beheben, `docs/STATUS.md` aktualisieren (🧪 → ✅).

**Schritt 3: Phase 2 fertigstellen (v0.2).**
- **Installer:**
  - Release je Abhängigkeit über die GitHub-API zur **Zielversion des Profils** finden, Asset über `assetPattern`, Download mit Fortschritt (Ereignisse wie bei der PC-Suche).
  - Vor dem Entpacken alle Dateien sichern, die überschrieben würden, nach `%LOCALAPPDATA%\NIGHTLINK\backups\<zeit>\`, dazu ein `manifest.json` mit neu angelegten Dateien.
  - Entpacken in den Spielordner, Prüfsumme bzw. Größe checken.
  - Reparieren = neu installieren. Deinstallieren = neu angelegte Dateien löschen und das Backup zurückspielen.
- **CET-Taste:** `overlay_key` = Home (`10133099161583616`) setzen, **nur** wenn nicht gesetzt oder Insert. Vorher Backup.
- **Spielstart:**
  - Steam: `steam://rungameid/1091500`
  - GOG/Epic/sonstige: Exe direkt mit den Startargumenten aus den Einstellungen
  - Prozess überwachen, Log schreiben
- **Manifest-Update:** Beim Start `installer/dependencies.json` aus dem Repo laden (raw.githubusercontent), Fallback auf die eingebettete Version.
- In `hostbridge.ts`: `caps.install` und `caps.launch` auf `true`, die Methoden über RPC implementieren (gleiche Signaturen wie in `bridge.ts`). Die Mock-Simulation in `mock.ts` dient als Vorbild für Abläufe und Texte.
- Release als v0.2.0-preview.

**Schritt 4: Phase 3, Mod-Menü im Spiel.**
- **Erst ein Spike:** Insert über Codeware `Input/Key`-Callback (`InputTarget.Key(EInputKey.IK_Insert, EInputAction.IACT_Release)`), ein minimales ink-Fenster über das Codeware-UI-Framework (Popup, mit Maus und Tastatur bedienbar) und 3 Funktionen: Gottmodus, Eddies, Uhrzeit.
- Wenn ink-Fokus/Maus nicht sauber klappt: Fallback CET-ImGui mit eigenem Theme.
- Struktur:
  - `menu-ui/` (redscript, **Compiler 1.0**)
  - `cet-mod/features/<kategorie>/<id>.lua` mit Schnittstelle `id, name, category, scope, requiresHost, onEnable, onDisable, onTick, netSync`
  - Brücke ink ↔ Lua über `ObserveAfter` auf eine redscript-Klasse
- Danach die 51 Funktionen ohne Netzwerk aus `docs/MENU_FEATURES.md`. Die 🟡/🟠-Punkte im Spiel ausprobieren und das Ergebnis dokumentieren. Koordinaten für „Bekannte Orte“ im Spiel messen, nicht erfinden.
- Der Launcher installiert die Mod-Dateien mit (Teil des Installers).

**Schritt 5: Phase 4, netbridge und Core-Plugin.**
- `netbridge`: C# mit Steamworks.NET (MIT), eigener Prozess oder `NIGHTLINK.exe --netbridge`.
  - Umgebungsvariablen `SteamAppId`/`SteamGameId` entfernen und `SteamAppId=480` setzen.
  - Lobby FriendsOnly, Metadaten laut `shared/PROTOCOL.md` (`nl_proto`, `nl_mod`, `nl_game`, `nl_mix`, `nl_pvp`, `nl_gore` …).
  - Einladen, Beitreten, `ISteamNetworkingMessages`, Ping.
  - **Als Erstes testen:** Laufen Spiel und netbridge (480) gleichzeitig unter Steam?
- `core-plugin`: C++ RED4ext (RED4ext.SDK per CMake FetchContent, `RED4EXT_V1_RUNTIME_VERSION_INDEPENDENT`).
  - Named-Pipe-Client `\\.\pipe\nightlink-<PID>`
  - Native Script-Funktionen `NightlinkNet.Send/Poll/GetState`
  - Logs nach `%LOCALAPPDATA%\NIGHTLINK\logs\core-*.log`
- CI-Build für das Plugin ergänzen.

**Schritt 6: Phase 5, Free-Roam-Sync.** Puppets über das Codeware `DynamicEntitySystem`, Snapshot-Interpolation (20 Hz, 100 ms Puffer), Fahrzeuge mit Beifahrern, Zeit und Wetter, PvP, Ultra-Gore (`ARCHITECTURE.md` §3.7), Versions-Mix mit Inhaltsabgleich (§3.8). Das Aussehen anderer Spieler 1:1 zu übertragen ist ein **Forschungs-Spike**.

**Schritt 7: Phase 6/7.** Story-Koop nach `docs/STORY_COOP.md` in Stufen 6a–6e, Quest-Testliste führen. Danach Feinschliff und die deutsche README.

## 5. Regeln, an die du dich halten musst

- **Lizenzen:**
  - Kein Code aus tiltedphoques/CyberpunkMP, außer den MIT-Teilen. Die Lizenz verbietet Konkurrenzprodukte und schon die Analyse dafür.
  - Kein CET-Quellcode (GPL).
  - Kein Code aus Mods ohne offene Lizenz (AMM, Native Settings UI, Simple Menu), nur Ideen.
  - Jede Übernahme in `CREDITS.md` eintragen.
- **Recht und Assets:** Keine CDPR-Assets im Launcher. Keine Umgehung von DRM oder Besitzprüfung. Steamworks-SDK-Header nie ins öffentliche Repo.
- **Ehrlichkeit:** Keine Platzhalter, die so tun als ob. Grenzen ehrlich benennen und in der UI über `caps` anzeigen.
- **Arbeitsweise:**
  - In Phasen arbeiten. Nach jedem Schritt bauen, mir eine Testanleitung geben und auf meine Logs/Screenshots warten.
  - `docs/STATUS.md` immer aktuell halten.
  - UI-Texte auf Deutsch, Code kommentieren, jede Komponente loggt ausführlich.
- **Versionen:** Code nur mit APIs, die in allen aktiven Profilen existieren (2.5 und 2.31), sonst Feature-Flag. redscript für Compiler 1.0 schreiben.
- **Commits:** klein und beschreibend, auf dem Branch `claude/exciting-goldberg-q85kpt`. Nach UI-Änderungen `npm run check` und die Tests aus `launcher/ui/tests/`, nach C#-Änderungen `dotnet build`.

**Beginne mit Schritt 0 und 1.** Sag mir danach genau, was ich in Schritt 2 testen soll.
