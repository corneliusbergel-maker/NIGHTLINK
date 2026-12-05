# NIGHTLINK – Status

> Wird nach jeder Phase aktualisiert. Legende: ✅ fertig · 🧪 fertig, ungetestet · 🔄 in Arbeit · ⏳ offen · ⛔ blockiert

> Übergabe an eine lokale Claude-Code-Session auf dem Windows-PC: `docs/HANDOFF_PROMPT.md`

## Phasen
| Phase | Inhalt | Status |
|---|---|---|
| 0 | Analyse & Plan | ✅ fertig, freigegeben |
| 1 | Launcher-HTML-Prototyp | ✅ fertig (Design-Feedback offen) |
| 2 | Launcher fertig (.exe) | 🧪 **v0.2.0-preview gebaut** (lokal auf Windows): Installieren/Backup/Deinstallieren/Solo-Start echt, gegen Testordner geprüft. Test am echten Spiel durch den Nutzer offen |
| 3 | Mod-Menü Singleplayer | ⏳ |
| 4 | netbridge + Lobby | ⏳ |
| 5 | Free-Roam-Sync | ⏳ |
| 6 | Story-Koop (experimentell) | ⏳ Bauplan fertig: `docs/STORY_COOP.md` (Stufen 6a–6e, Quest-Testliste) |
| 7 | Feinschliff | ⏳ |

## Phase 0 – Ergebnisse
- ✅ Versionen geprüft: Spiel **Patch 2.5** (Exe 3.0.88.46235, Hotfix 2.500.200), RED4ext 1.31.1, CET 1.38.1, redscript 1.0.2, Codeware 1.21.6, ArchiveXL 1.28.13, TweakXL 1.12.2, Steamworks SDK 1.65 → `docs/ARCHITECTURE.md` §1
- ✅ Lizenzen geprüft → `docs/ARCHITECTURE.md` §6, `CREDITS.md`
- ✅ Design-Referenzen ausgewertet → `docs/DESIGN.md`
- ✅ Funktionskatalog mit Machbarkeit (67 Funktionen) → `docs/MENU_FEATURES.md`
- ✅ Protokoll-Entwurf → `shared/PROTOCOL.md`
- ✅ Abhängigkeits-Manifest (Entwurf) → `installer/dependencies.json`

## Phase 2 – Stand v0.2.0-preview (2026-12-05)
- ✅ **Asset-Namen und ZIP-Inhalte verifiziert** (alle 11 Pakete der Profile 2.5 und 2.31). Korrigiert: RED4ext heißt `red4ext-X.zip` (nicht `red4ext_`), Codeware/ArchiveXL/TweakXL-Muster trafen auch die `-pdb`-Pakete, redscript auch das macOS-Paket. Alle ZIPs sind auf den Spielordner ausgerichtet.
- ✅ Manifest Revision 3: SHA-256 je Version, `tagPrefix`, `cleanup` (redscript `r6/cache/modded/`, RED4ext `red4ext/logs/`), CET-Erkennung nur noch über die `.asi` (der Ordner allein blieb nach Deinstallation mit eigenen CET-Mods stehen)
- ✅ `Installer.cs`: Download aus GitHub-Releases (API, nur `github.com/<repo>/releases/download/`), Prüfsumme (Manifest, sonst GitHub-`digest`), Download-Cache `downloads\<sha256>.zip`, Pfadprüfung (nur `bin/x64`, `red4ext`, `r6`, `engine`, `archive/pc/mod`, `mods`), atomares Schreiben
- ✅ Backup vor jeder Änderung (`backups\<zeit>\files` + `backup.json`), Installationsprotokoll je Spiel (`games\<id>\state.json`), überschriebene fremde Dateien dauerhaft in `games\<id>\originals\`
- ✅ Deinstallieren = Originalzustand (eigene Dateien weg, Originale zurück, Laufzeit-Caches weg, fremde Dateien wie eigene CET-Mods bleiben). Backup-Wiederherstellen = genau diesen Schritt rückgängig machen
- ✅ Status „DEFEKT“ (Dateien fehlen), redscript-Version aus dem Protokoll (scc.exe hat keine Dateiversion), eigene Komponente als „geplant“ (blockiert den Start nicht mehr)
- ✅ CET-Overlay-Taste → Pos1 (nur wenn leer oder Einfg), eigene Belegung bleibt
- ✅ Solo-Start (`GameLauncher.cs`): Steam `steam://rungameid/1091500`, sonst Exe direkt mit Startoptionen; wartet auf den Prozess, meldet das Spielende
- ✅ Manifest-Update aus dem Repo (höchste `revision` gewinnt: eingebettet / Cache / GitHub), Format- und Plausibilitätsprüfung
- ✅ Tests (Windows, lokal): 24 Prüfungen gegen einen Test-Spielordner (Installieren, Defekt + Reparieren, CET-Taste, Deinstallieren = exakt Originalzustand, Restore, Profil 2.31 mit echtem Download, kaputter Cache) + Spielstart mit einer Attrappe (Version 3.0.88.46235): blockiert ohne Mods, unsichere Startoptionen, Doppelstart, Installieren bei laufendem Spiel; Spielende erkannt
- ✅ UI-Tests (`launcher/ui/tests`, Playwright) alle `NO ERRORS`; `host-test.cjs` deckt jetzt auch Installieren, Backup wiederherstellen, Deinstallieren, Solo-Start und Spielende über die RPC-Ereignisse ab
- ✅ Auf diesem PC geprüft (Handoff §3): Exe startet, Erkennung inkl. Exe-Version 3.0.88.46235 und Phantom Liberty (beide Merkmale `archive\pc\ep1` und `r6\cache\tweakdb_ep1.bin` vorhanden), PC-Suche C:+D: 182.625 Ordner in 68 s, 1 Fund, Dateiversionen der DLLs = Release-Tags (außer redscript `scc.exe`: ohne Versionsinfo → Installationsprotokoll)
- ℹ️ Entwicklung: `NIGHTLINK_HOME` lenkt den Datenordner um (Tests ohne echte Nutzerdaten)
- 🧪 Nicht am echten Spiel geprüft: Start über Steam/Epic, ob CET die gesetzte Overlay-Taste ohne Nachfrage übernimmt, Schreibrechte unter „Programme“
- ⏳ offen: Release v0.2.0 auf GitHub (durch den Nutzer), Framework-Versionen fürs 2.31-Profil gegen die Release-Notizen prüfen, Profile für 2.3 und älter

## Phase 2 – Stand (v0.1.0-preview)
- ✅ **Erweiterung (Nutzerwunsch): ältere Spielversionen + Versions-Mix**
  - Kompatibilitätsprofile im Manifest (v2): 2.5 stable, 2.31 experimental, 2.3/2.21/2.2/2.13/2.12 geplant
  - Launcher erkennt das Profil, Mod-Status nutzt dessen Zielversionen
  - Lobby-Regel „Gemischte Spielversionen“ (Free Roam), Patch je Spieler, gemeinsamer Inhaltsstand
  - Konzept: `docs/ARCHITECTURE.md` §3.8, Protokoll: `shared/PROTOCOL.md`
  - ⏳ offen: Framework-Versionen fürs 2.31-Profil gegen die Release-Notizen prüfen; Profile für 2.3 und älter ermitteln
- ✅ C#-Launcher `launcher/NightlinkLauncher` (.NET 8, WinForms + WebView2), Single-File `NIGHTLINK.exe` (self-contained, win-x64)
- ✅ Windows-Build über GitHub Actions (`.github/workflows/release.yml`): bei jedem Push als Artefakt (erster Lauf erfolgreich am 2026-12-01), bei veröffentlichtem Release/Tag `v*` wird die Exe an das Release gehängt
- ℹ️ Diese Arbeitsumgebung darf keine Tags pushen und keine Releases anlegen → das Release legt der Nutzer auf GitHub an (Anleitung in der Antwort / `docs/releases/v0.1.0-preview.md`)
- 🧪 **Echt, aber noch nicht auf Windows getestet:**
  - Systemcheck
  - Spielerkennung: Steam (libraryfolders.vdf + appmanifest), GOG (Registry), Epic (Manifeste), Xbox (XboxGames + .GamingRoot), Heroic, Cache
  - PC-Suche auf allen Laufwerken (eigener Thread, niedrige I/O-Priorität, Junctions/Systemordner übersprungen)
  - Pfad-Validierung inkl. Drag & Drop mit echtem Pfad
  - Patch-Erkennung über Exe-Dateiversion
  - Mod-Status über Dateiversionen
  - Logs + ZIP-Export
- ✅ Oberfläche erkennt die Exe (HostBridge) und zeigt nicht verfügbare Teile ehrlich an; Demo-Modus über „◆“
- ⏳ v0.2: Installieren/Aktualisieren/Reparieren aus GitHub-Releases, Backup/Restore/Deinstallieren, Spielstart, CET-Overlay-Taste setzen, Manifest-Update aus dem Repo
- Daten/Logs: `%LOCALAPPDATA%\NIGHTLINK\` (logs, webview, ui, installs.json)

## Phase 1 – Ergebnisse
- ✅ Klickbarer Prototyp aller Screens: `launcher/ui/dist/index.html` (eine Datei, offline)
  - Boot-Screen mit Systemcheck
  - 01 Spiel-Ordner (Installationen, Tiefen-Scan, Ordnerwahl, Drag & Drop, Erkennungsquellen)
  - 02 Mods (Abhängigkeiten, Installieren/Aktualisieren/Reparieren/Deinstallieren mit Halten-Bestätigung, Backups, Protokoll)
  - 03 Lobby (Erstellen, Beitreten per Einladung/Code/Freund, Freundesliste, Spieler mit Ping, Kick, Versions-Ablehnung)
  - 04 Start („JACK IN“, Solo-Start, Bereitschafts-Check, Startsequenz)
  - 05 System (Einstellungen, Log-Viewer mit Filtern, ZIP-Export)
- ✅ 7 Prototyp-Szenarien: Erster Start, Alles bereit, Steam aus, Spiel woanders, Nirgends gefunden, Nur Xbox, Neuer Patch
- ✅ **Erweiterung (Nutzerwunsch):** überarbeitete UI-Sounds im Cyberpunk-Stil, bewusst leise (Standard 35 %, per Messung abgestimmt). Start-Sound, Klicks, Schalter, Screenwechsel, Dialog, Erfolg/Fehler/Hinweis, Jack In. Hover-Sounds separat abschaltbar, Probehören in den Einstellungen. Details: `docs/DESIGN.md` §5
- ✅ **Erweiterung (Nutzerwunsch):** Ultra-Gore-Schalter in der Lobby (wie PvP, Host schaltet live für alle, jeder kann es für sich ausblenden). Recherche und Umsetzungsplan in `docs/ARCHITECTURE.md` §3.7
- ✅ **Erweiterung (Nutzerwunsch):** automatische PC-Suche auf allen Laufwerken im Hintergrund. Funde werden sofort verwendet. Ohne nutzbaren Fund öffnet sich der Dialog „Spielpfad angeben“. Dazu Pfad-Eingabefeld auf dem Spiel-Screen, Laufwerksanzeige, Fortschritt in der Statusleiste und Such-Einstellungen. Plan für die echte Umsetzung: `docs/ARCHITECTURE.md` §3.1a
- ✅ Effekte: Glitch, Scanlines, Tippmaschine, Dekodieren, segmentierte Balken, eigene UI-Sounds (WebAudio), „Effekte reduzieren“, 3 Akzentfarben
- ✅ TypeScript strikt typgeprüft. Playwright-Durchlauf aller Screens und Szenarien ohne JS-Fehler.
- ✅ `src/bridge.ts` = Schnittstelle für Phase 2 (C#-Host ersetzt die MockBridge)
- 🧪 Auf Windows/Edge noch nicht von dir angesehen

## Entscheidungen (freigegeben am 2026-12-01)
1. Eigene Sync-Logik statt CyberpunkMP ✅
2. netbridge in C# + Steamworks.NET ✅
3. Insert-Hotkey über Codeware-Callback ✅
4. Xbox-Version: nur erkennen + Hinweis ✅
5. Lizenz MIT, Repo bleibt öffentlich ✅

## Nicht verifiziert (wird in Phase 2/3 am echten Spiel geprüft)
- Exe-Build-Nummer nach Hotfix 2.500.200
- Erkennungsmerkmal für Phantom Liberty (`archive\pc\ep1\` vs. `r6\cache\tweakdb_ep1.bin`)
- ~~Asset-Dateinamen der Framework-Releases~~ → am 2026-12-05 geprüft und korrigiert
- Ob Steam zwei Apps gleichzeitig (Spiel 1091500 + netbridge 480) problemlos zulässt (Phase 4, erster Test)

## Bekannte Bugs / offene Punkte
- Exe unsigniert → Windows SmartScreen-Warnung beim ersten Start
- Linux-Testbuild meldet MSB3277 (WPF-Referenz von WebView2), betrifft nur den Entwicklungs-Container, nicht den Windows-Build
- Mod-Versionen werden aus Datei-Versionsinfos gelesen, sonst aus dem NIGHTLINK-Installationsprotokoll. Bei von Hand installierten Mods ohne Versionsinfo (z. B. redscript) zeigt NIGHTLINK „INSTALLIERT ?“; „Reparieren“ übernimmt sie in das Protokoll
