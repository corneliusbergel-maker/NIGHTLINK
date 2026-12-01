# NIGHTLINK – Architektur (Phase 0)

> Stand: 2026-12-01 · Status: **freigegeben** (Nutzer-OK am 2026-12-01: ENTSCHEIDUNG 1–3, Xbox nur Hinweis, Lizenz MIT, Repo bleibt öffentlich)
> Grundlage: `docs/MASTER_PROMPT.md`. Abweichungen vom Master-Prompt sind unten als **ENTSCHEIDUNG** markiert.

---

## 1. Versionsstand (geprüft am 2026-12-01)

| Komponente | Aktuelle Version | Datum | Unterstützt | Quelle |
|---|---|---|---|---|
| **Cyberpunk 2077** | **Patch 2.5** („Edgerunners 2 Update“), Hotfix **2.500.200** | 22.10.2026 / 27.10.2026 | – | Patch-Meldungen (wccftech, psu.com, mp1st) |
| Exe-Dateiversion Patch 2.5 | **3.0.88.46235** | – | – | RED4ext.SDK `Runtime.hpp`, CET v1.38.0 Release-Notes |
| **RED4ext** | **v1.31.1** | 11.11.2026 | **nur Patch ≥ 2.5** (seit v1.31.0) | Quellcode `App.cpp`: `minimumVersion = RUNTIME_VERSION_2_50` |
| **Cyber Engine Tweaks** | **v1.38.1** | 26.10.2026 | Patch 2.5 (ältere entfernt) | GitHub Releases |
| **redscript** | **v1.0.2** | 23.11.2026 | Compiler 1.0 (Breaking Changes ggü. 0.5) | GitHub Releases |
| **Codeware** | **v1.21.6** | 27.11.2026 | Patch 2.5 seit 1.21.0 | GitHub Releases |
| **ArchiveXL** | **v1.28.13** (stabil), 1.28.14-beta.1 | 25.11.2026 | Patch 2.5 seit 1.28.0 | GitHub Releases |
| **TweakXL** | **v1.12.2** | 13.11.2026 | Patch 2.5 seit 1.12.0 | GitHub Releases |
| **Steamworks SDK** | **v1.65** | Juli 2026 | – | Valve / gamingonlinux |
| **Steamworks.NET** (MIT) | **2025.165.0** (= SDK 1.65) | 29.10.2026 | – | GitHub Releases |

**Nicht verifiziert** (Seiten waren aus der Cloud-Umgebung nicht erreichbar, du prüfst es in Phase 2 am echten Spiel):
- ob Hotfix 2.500.200 die Exe-Build-Nummer geändert hat (TweakXL 1.12.2 meldet „Fixed game version detection“, das deutet darauf hin),
- der genaue Ordner, an dem Phantom Liberty erkennbar ist (Kandidaten: `archive\pc\ep1\`, `r6\cache\tweakdb_ep1.bin`). Der Launcher prüft beide und loggt, was er findet.

**Folge für den Launcher:** Er liest die Exe-Version **nicht gegen eine feste Liste**, sondern gegen ein Kompatibilitäts-Manifest (`installer/dependencies.json`), das er beim Start aus unserem GitHub-Repo aktualisiert. So muss bei einem Spiel-Patch nur das Manifest angepasst werden, nicht die Exe.

---

## 2. Die drei harten Befunde aus Phase 0 (bitte lesen)

### 2.1 Xbox-App / Microsoft Store / Game Pass: Mods laufen dort nicht
- RED4ext-Issue **#159** (24.10.2026, geschlossen als „not planned“): Die Xbox-PC-Version hat keine `Cyberpunk2077.exe` (sie startet über `cpLauncher.exe`) und keine `cyberpunk2077_addresses.json`. Der Maintainer schreibt: „we can't support this version of the game“.
- CET hängt an RED4ext → läuft dort ebenfalls nicht (CET-Issue #1082 ist offen, keine Antwort).
- **Konsequenz:** NIGHTLINK **erkennt** die Xbox-Version (Badge XBOX), installiert dort aber nichts und zeigt eine klare Meldung: *„Diese Spielversion wird von RED4ext/CET nicht unterstützt. NIGHTLINK funktioniert mit Steam, GOG und Epic.“* Ein eigener Workaround (Pattern-Scanning, Exe-Patching) wäre ein Eingriff in eine DRM-geschützte UWP-Installation und fällt unter die Regel „kein DRM-Bypass“. Den bauen wir nicht.
- Steam, GOG und Epic: unterstützt (die gleiche Exe-Basis, RED4ext nennt keine Store-Einschränkung).

### 2.2 CyberpunkMP darf NICHT als Code-Basis genutzt werden
Der Master-Prompt sagt „übernimm dessen Puppet-, Interpolations- und Fahrzeug-Logik“. Die Lizenz von **tiltedphoques/CyberpunkMP** ist aber **keine Open-Source-Lizenz**, sondern ein eigener Lizenzvertrag (Tilted Phoques SRL, 20.11.2024):
- **§1.2:** verbietet, die Software „oder einen Teil davon“ für ein **konkurrierendes Produkt** zu nutzen, ausdrücklich auch „studying, reverse engineering, or analyzing the Software for the purpose of creating … a competing product“.
- **§1.3:** Ableitungen nur unter derselben Lizenz und **nicht über Modding-Plattformen** (Nexus).
- MIT-lizenziert sind nur: `code/scripting/EmotySystem`, `code/scripting/JobSystem`, `code/assets/redscript/Plugins` (Emotes, Jobs, Taxi, Lieferungen, Mappins).

NIGHTLINK ist ein Koop-Multiplayer-Mod und damit klar ein Konkurrenzprodukt. Ich habe die Analyse deshalb **abgebrochen, bevor ich den Sync-Code gelesen habe**, und den Klon gelöscht. Behalten habe ich nur die MIT-Teile (als Referenz für Emotes/Mappins).
- **ENTSCHEIDUNG 1:** Die Synchronisation (Puppets, Interpolation, Fahrzeuge) bauen wir **selbst**, auf Basis von:
  - öffentlich dokumentierten Spiel-APIs (Codeware `DynamicEntitySystem`, `TeleportationFacility`, Animations-Features, `VehicleSystem`),
  - allgemein bekannten Netcode-Techniken (Snapshot-Interpolation nach Gaffer on Games / Valve-Source-Netcode, die frei beschreibbar sind),
  - MIT-Code von Codeware/RED4ext/redscript.
- Das ist mehr Arbeit, aber sauber. Phase 5 wird dadurch länger (siehe Risiken).

### 2.3 Das GitHub-Repo ist öffentlich → kein Steamworks-SDK im Repo
`corneliusbergel-maker/NIGHTLINK` ist **public**. Die Steamworks-SDK-Header darf man laut Valves SDK-Vereinbarung nicht öffentlich weiterverteilen, und der Download braucht einen Steamworks-Partner-Login.
- **ENTSCHEIDUNG 2 (Abweichung vom Master-Prompt):** `netbridge` wird in **C# mit Steamworks.NET (MIT)** gebaut statt in C++.
  - Steamworks.NET liefert die erlaubte Laufzeit-DLL `steam_api64.dll` mit und deckt `ISteamMatchmaking`, `ISteamFriends` und `ISteamNetworkingMessages` vollständig ab.
  - Gleiche Sprache und gleicher Build wie der Launcher, also weniger Fehlerquellen.
  - Wir können es **hier in der Cloud bauen** und per GitHub Actions automatisch als Windows-Exe ausliefern.
  - Das Sidecar-Prinzip bleibt **exakt** wie geplant: eigener Prozess, AppID 480, Named Pipe zum Spiel.
  - Wenn du auf C++ bestehst, geht das auch. Dann musst du das SDK selbst laden und lokal bauen.

---

## 3. Komponenten und Datenfluss

```
 ┌──────────────────────────── Windows-PC jedes Spielers ─────────────────────────────┐
 │                                                                                     │
 │  NIGHTLINK.exe (C# .NET 8, WebView2)          netbridge (C#, Steamworks.NET, 480)   │
 │  ├ Spielerkennung / Validierung     startet → ├ Lobby (ISteamMatchmaking)           │
 │  ├ Installer / Backup / Restore     ◄──IPC──► ├ Freunde/Einladungen (ISteamFriends) │
 │  ├ Lobby-UI (zeigt netbridge-Status)          ├ P2P (ISteamNetworkingMessages)      │
 │  └ Start: netbridge → Spiel                   └ Named Pipe Server  \\.\pipe\nightlink│
 │                                                          ▲                          │
 │                                                          │ Pipe (Binär, längenpräfixiert)
 │  Cyberpunk2077.exe (Steam/GOG/Epic)                      │                          │
 │  ├ RED4ext ─► nightlink_core.dll (C++) ──────────────────┘                          │
 │  │            ├ Pipe-Client, Nachrichten-Queue (Thread)                             │
 │  │            └ registriert native Funktionen: NightlinkNet.Send/Poll/State         │
 │  ├ redscript/Codeware: Menü (ink), Insert-Hotkey, Puppet-Steuerung, Hooks           │
 │  └ CET (Lua): Feature-Module features/<kategorie>/<name>.lua                        │
 └─────────────────────────────────────────────────────────────────────────────────────┘
                     ▲                                       ▲
                     └──── Steam Datagram Relay (P2P) ───────┘  (andere Spieler)
```

### 3.1 Launcher (`launcher/`)
- .NET 8, WinForms-Host mit **WebView2**. UI = HTML/CSS/TypeScript (gebündelt als eingebettete Ressourcen).
- `dotnet publish -r win-x64 -p:PublishSingleFile=true --self-contained` ergibt eine einzelne `NIGHTLINK.exe`.
- WebView2-Runtime ist auf Windows 10/11 vorinstalliert. Falls sie fehlt, erscheint eine Meldung mit Link zum Evergreen-Installer.
- Brücke JS ↔ C# über `chrome.webview.postMessage` mit typisierten JSON-Nachrichten. Kein `AddHostObjectToScript`, damit die Angriffsfläche klein bleibt.
- Logs: `%LOCALAPPDATA%\NIGHTLINK\logs\launcher-YYYYMMDD.log` (eigener schlanker Logger statt Serilog: keine Abhängigkeit, threadsicher), Export als ZIP auf den Desktop. Weil die Exe portabel ist, liegt der Ordner unter LocalAppData statt neben der Exe.
- Release: GitHub Actions baut bei Tag `v*` auf `windows-latest` und hängt `NIGHTLINK.exe` + SHA256 an das Release (`.github/workflows/release.yml`).
- UI-Sounds: WebView2 wird mit `AdditionalBrowserArguments = "--autoplay-policy=no-user-gesture-required"` gestartet, damit der Start-Sound beim Öffnen ohne vorherigen Klick spielt.

### 3.1a Spielsuche auf dem ganzen PC (Nutzerwunsch vom 2026-12-01, erweitert Master-Prompt §4)

Der Launcher sucht nicht nur in den bekannten Launchern, sondern **automatisch auf allen Laufwerken**. Ein Klick auf „Alle Laufwerke durchsuchen“ ist dafür nicht nötig.

**Ablauf:**
1. **Stufe 1, Launcher (Millisekunden):** Steam, GOG, Epic, Xbox, Heroic, Playnite wie in §4 des Master-Prompts. Dazu kommt der **Cache** der letzten Funde (`%LOCALAPPDATA%\NIGHTLINK\installs.json`). Gecachte Pfade werden nur neu validiert, nicht gesucht.
2. **Stufe 2, PC-Suche (Hintergrund, startet sofort nach Stufe 1):**
   - Durchsucht werden alle Laufwerke aus `DriveInfo.GetDrives()` mit `DriveType.Fixed` und `Removable`, `Network` nur auf Wunsch (Einstellung, Standard aus).
   - **Jeder Fund wird sofort gemeldet und verwendet**, wenn noch keine nutzbare Installation gewählt ist. Weitere Funde erscheinen in der Liste und sind auswählbar.
   - Nicht nutzbare Funde werden angezeigt und begründet, aber nicht ausgewählt: Xbox-Version, alte oder zu neue Spielversion.
3. **Stufe 3, manuell:** Gibt es nach der Suche **keine nutzbare** Installation, öffnet sich automatisch der Dialog „Spielpfad angeben“. Akzeptiert werden:
   - Spielordner, `bin\x64`-Ordner oder die Exe selbst
   - eingetippt oder eingefügt (auch mit Anführungszeichen oder `/`)
   - über „Durchsuchen …“ oder per Drag & Drop
   - Bei falschem Pfad kommt eine klare Meldung, was fehlt.

**Technische Umsetzung (C#, Phase 2):**
- Pro Laufwerk ein Task, insgesamt begrenzt auf 2 parallele Laufwerke, damit HDDs nicht thrashen. Der Thread läuft mit `ThreadPriority.BelowNormal` bzw. niedriger I/O-Priorität.
- `Directory.EnumerateFiles(root, "Cyberpunk2077.exe", new EnumerationOptions { RecurseSubdirectories = true, IgnoreInaccessible = true, AttributesToSkip = ReparsePoint | System | Offline })`, iterativ mit eigener Ordner-Queue. So gibt es Fortschritt pro Ordner, Abbruch per `CancellationToken` und keine Endlosschleifen durch Junctions oder Symlinks.
- Treffer gilt nur, wenn die Exe in `…\bin\x64\` liegt und die Ordnerprüfung (`archive\pc\content`, `r6`, `engine`) passt. Xbox-Layout wird separat erkannt (`cpLauncher.exe` + `Content\`).
- **Übersprungen:** `Windows`, `$Recycle.Bin`, `System Volume Information`, `ProgramData\Microsoft`, `Program Files\WindowsApps` (geschützt), `AppData\Local\Temp`, `node_modules`, `.git`.
- Fortschritt wird über erledigte Top-Level-Ordner je Laufwerk geschätzt. Ein exakter Prozentwert ist ohne MFT-Zugriff nicht möglich. Der MFT-/USN-Weg wäre schneller, braucht aber Adminrechte und ist deshalb **bewusst nicht** eingeplant.
- Erwartete Dauer: SSD mit ~1 TB ca. 30 s bis 2 min, große HDD mehrere Minuten. Die UI bleibt dabei voll bedienbar.
- Alle Funde, übersprungenen Ordner und Fehler landen im Log (`launcher-*.log`).
- Einstellungen: „Beim Start alle Laufwerke durchsuchen“ (Standard an), „USB/externe Platten einbeziehen“ (an), „Netzlaufwerke einbeziehen“ (aus). Ist die automatische Suche aus, wird trotzdem gesucht, wenn kein Launcher eine nutzbare Installation kennt.

### 3.2 netbridge (`netbridge/`)
- Eigener Prozess, wird vom Launcher gestartet. **Umgebungsvariablen `SteamAppId`/`SteamGameId` werden vorher gelöscht und `SteamAppId=480` gesetzt**, weil Steam sie sonst vom Elternprozess erbt. Zusätzlich liegt `steam_appid.txt` mit `480` daneben.
- Lobby: `CreateLobby(k_ELobbyTypeFriendsOnly, max)`. Metadaten: `nl_proto`, `nl_mod`, `nl_game`, `nl_mode`, `nl_pvp`. Weil sich **alle** Spacewar-Nutzer einen Lobby-Raum teilen, filtert jede Suche nach `nl_proto`.
- Einladen: `ISteamMatchmaking.InviteUserToLobby` aus der Freundesliste des Launchers. Beitreten: über Einladung (`LobbyInvite_t`, `GameLobbyJoinRequested_t`), über „Freund beitreten“ (`GetFriendGamePlayed` → Lobby-ID) oder per Lobby-Code (Lobby-ID als Text zum Kopieren).
- Transport: `ISteamNetworkingMessages` mit Kanal 0 = zuverlässig (Events), Kanal 1 = unzuverlässig (Snapshots). Ping über `ISteamNetworkingUtils`/eigene Ping-Nachrichten.
- **Versions-Check vor dem Beitritt:** Lobby-Metadaten `nl_proto`, `nl_mod` und `nl_game` müssen übereinstimmen, sonst klare Meldung (z. B. „Host spielt 3.0.88.46235, du 3.0.88.40000“).
- Logs: `logs/netbridge-*.log`.

### 3.3 Core-Plugin (`core-plugin/`, C++ RED4ext)
- Klein halten. Aufgaben: Pipe-Client in eigenem Thread, Ringpuffer, **native Script-Funktionen** registrieren (`NightlinkNet.Send(channel, bytes)`, `NightlinkNet.Poll()`, `NightlinkNet.GetState()`), Logging nach `logs/core-*.log`.
- Baut mit CMake + RED4ext.SDK (MIT, per FetchContent). **Build auf GitHub Actions (`windows-latest`, MSVC)**, Artefakt-Download für dich. Hier in der Linux-Cloud kann ich es nicht kompilieren.
- `runtime = RED4EXT_V1_RUNTIME_VERSION_INDEPENDENT` (wie Codeware) plus eigene Versionsprüfung.

### 3.4 Insert-Hotkey — ENTSCHEIDUNG 3 (Vereinfachung)
Der Master-Prompt sieht einen eigenen Input-Listener im RED4ext-Plugin vor. **Codeware bietet das schon fertig und stabil an:**
```swift
GameInstance.GetCallbackSystem().RegisterCallback(n"Input/Key", this, n"OnKeyInput")
  .AddTarget(InputTarget.Key(EInputKey.IK_Insert, EInputAction.IACT_Release));
```
Wir nutzen das (weniger eigener C++-Code, weniger Bruchrisiko bei Patches).
CET-Overlay-Taste: Der Installer schreibt in `bin\x64\plugins\cyber_engine_tweaks\bindings.json` den Eintrag `"cet": { "overlay_key": 10133099161583616 }` (= **Pos1/Home**, VK 0x24 << 48). Das passiert **nur**, wenn noch keine Taste gesetzt ist oder sie auf Insert liegt. Vorher wird ein Backup angelegt.

### 3.5 Mod-Menü (`menu-ui/` + `cet-mod/`)
- **UI: Codeware-ink** (`inkComponent`, Codeware-UI-Framework für Buttons, Textfeld und Popups). Damit sieht das Menü aus wie ein Teil des Spiels und nutzt die spieleigenen Fonts (Rajdhani/Orbitron liegen im Spiel unter `base\gameplay\gui\fonts\`), Sounds und Animationen.
- **Logik: Lua (CET)**, ein Modul pro Funktion: `features/<kategorie>/<name>.lua` mit `id, name, category, scope, requiresHost, onEnable, onDisable, onTick, netSync`.
- **Brücke ink ↔ Lua:** Das Menü (redscript) ruft Methoden einer `NightlinkMenuBridge`-Klasse auf, und Lua hängt sich per `ObserveAfter("NightlinkMenuBridge", "OnFeatureToggled", …)` daran. Lua → UI läuft über `Game.GetScriptableSystemsContainer():Get("Nightlink.MenuSystem")`. Beide Wege sind dokumentierte CET-Mechanismen.
- **Risiko:** Mauszeiger und Eingabefokus für ein ink-Overlay außerhalb der Spielmenüs. Codeware-Popups lösen das. Wenn das für die Navigation nicht reicht, nutzen wir für Teile **CET-ImGui mit eigenem Theme** (Fallback laut Master-Prompt). Entscheidung fällt in einem frühen Spike in Phase 3.

### 3.6 Netzwerkmodell
- **Host-authoritative.** Der Host ist die Wahrheit für Zeit, Wetter, Welt-Cheats, gespawnte Lobby-Entities, Quest-Facts (Story) und NPCs (Story).
- **Spieler-Zustände** sendet jeder Client selbst (Client-Authority über die eigene Position, sonst fühlt sich Bewegung schlecht an). Der Host verteilt weiter.
- **Snapshot-Interpolation:** 20 Hz Senderate, Puffer 100 ms, lineare Position und Slerp-Rotation, Extrapolation max. 250 ms, Teleport bei > 15 m Abweichung.
- **Delta-Kompression:** Pro Feld Bitmaske gegenüber dem zuletzt bestätigten Snapshot. Positionen quantisiert (1 cm), Rotation als Smallest-Three-Quaternion (32 bit).
- Protokoll versioniert (`shared/PROTOCOL.md`). Max. 4 Spieler zum Start, intern bis 8 vorgesehen.

### 3.7 Ultra-Gore (Nutzerwunsch vom 2026-12-01)

Schalter wie PvP: Der Host stellt ihn beim Erstellen der Lobby ein und kann ihn live umschalten. Er wird an alle verteilt (`nl_gore`, `LOBBY_RULES`). Jeder Spieler kann Ultra-Gore **für sich ausblenden** (Einstellung „Ultra-Gore bei mir immer ausblenden“), denn es ist rein optisch. Im Singleplayer ist es ein normaler Menü-Schalter.

**Recherche bestehender Mods (Stand 2026-12-01, nur Suchergebnisse; Nexus und Fachseiten sind aus der Cloud-Umgebung gesperrt):**

| Mod | Was es macht | Nutzbar für uns? |
|---|---|---|
| **GoreRunner** (Cazanu, Nexus, Sept. 2025) | neue Gib-Effekte, mehr Blut, angelehnt an Edgerunners. Laut Berichten Steam/Epic/GOG | Läuft über Spieldateien (Archive), die beim Spielstart geladen werden. **Nicht zur Laufzeit an/aus schaltbar.** Lizenz/Permissions nicht prüfbar → **kein Code/Asset übernehmen**. Optional: Launcher erkennt, ob es installiert ist, und zeigt einen Hinweis. |
| **Dismemberment Settings** (Nexus 12901) | Zerstückelungs-Chance und „Hit Dismemberment Factor“ für Grund- und Nahkampfwaffen per Regler einstellbar | Bestätigt, dass die Chance über Spielwerte steuerbar ist. **Nur die Idee** übernehmen, eigener Code. |
| **2077 More Gore** (AK47OG) | hochauflösende Blut-Texturen | Texturen = fremde Assets → nicht übernehmen |
| **BattleX** (manavortex, DarthMops) | Axt mit zusätzlicher Zerstückelung über Spiel-Granaten-/Limb-Removal-Effekte | Bestätigt, dass die Spiel-eigenen Effekte nutzbar sind. Nur Idee. |
| Reduce Gore (Nexus 4675) | Gegenteil (weniger Gore) | — |

**Unsere Umsetzung (eigener Code, zur Laufzeit schaltbar):**
1. **Zerstückelungs-Chance auf Maximum:** Die zuständigen TweakDB-Werte (Chance/Hit-Faktor je Waffengruppe) werden in Phase 3 im Spiel ermittelt und per `TweakDB:SetFlat` umgeschaltet. Beim Ausschalten werden die Originalwerte zurückgeschrieben.
2. **Erzwungene Zerstückelung bei Kills:** redscript-Hook auf den Tod von NPCs/Puppets. Er ruft die spieleigene Dismemberment-Funktion für das getroffene Körperteil auf, bei Explosionen für mehrere Teile.
3. **Mehr Blut:** spieleigene Blut-VFX/Decals öfter und größer auslösen. Keine fremden Texturen.
4. **Multiplayer:** Der Host bestimmt Körperteil und Wundtyp und schickt `DISMEMBER` an alle. So sehen alle dasselbe.

**Grenzen (ehrlich):**
- V selbst kann im Spiel nicht zerstückelt werden. Das gilt nur für NPCs und die Remote-Spieler-Puppets.
- Der genaue Name der Dismemberment-Funktion und der TweakDB-Werte ist **noch nicht verifiziert**. Status 🟡, erster Test in Phase 3.
- Mehr Effekte gleichzeitig kosten FPS. Deshalb gibt es eine Obergrenze pro Sekunde.

### 3.8 Ältere Spielversionen und Versions-Mix (Nutzerwunsch vom 2026-12-01)

**Ziel 1: Mit älteren Patches spielen.**
- Jede Spielversion bekommt ein **Kompatibilitätsprofil** in `installer/dependencies.json` → `gameProfiles`. Es enthält Exe-Version(en), Status, Inhaltsstand und die passenden Framework-Versionen.
- Der Launcher wählt das Profil anhand der Exe-Dateiversion. Eine andere Revision mit gleichem Build (Hotfix) zählt zum selben Profil. Mod-Status und Installation (ab v0.2) nutzen die Zielversionen des Profils.

| Profil | Exe | Status | Framework-Versionen |
|---|---|---|---|
| 2.5 | 3.0.88.46235 | **stable** | RED4ext 1.31.1, CET 1.38.1, redscript 1.0.2, Codeware 1.21.6, ArchiveXL 1.28.13, TweakXL 1.12.2 |
| 2.31 | 3.0.80.51928 | **experimental** | RED4ext 1.30.0, CET 1.37.1, redscript 1.0.2 (?), Codeware 1.20.6, ArchiveXL 1.27.5, TweakXL 1.11.5 |
| 2.3, 2.21, 2.2, 2.13, 2.12 | aus RED4ext.SDK | **planned** | werden noch ermittelt |

- **Herleitung 2.31:** CET 1.38.0, Codeware 1.21.0, ArchiveXL 1.28.0, TweakXL 1.12.0 und RED4ext 1.31.0 haben mit dem 2.5-Update ältere Patches entfernt. Das Profil nimmt jeweils die letzte Release davor (Git-Tags). RED4ext 1.29.0 brachte laut Nexus-Changelog Support für 2.31. Die einzelnen Release-Notizen sind **noch nicht** geprüft, deshalb „experimental“.
- **Ältere Profile:** Datenpunkte sind bekannt (RED4ext 1.26.0 unterstützt 2.2+, CET 1.34.x gehört zu 2.2), aber noch keine vollständige Matrix. Profile lassen sich per Manifest-Update nachliefern, ohne neue Exe.
- **Patch 1.x (vor 2.0):** nicht vorgesehen. Spielsysteme (Perks, Polizei, Fahrzeugkampf) und Modding-APIs unterscheiden sich grundlegend.
- **NIGHTLINK selbst:**
  - Core-Plugin mit `RED4EXT_V1_RUNTIME_VERSION_INDEPENDENT` (wie Codeware), damit es auf allen 2.x-Patches lädt.
  - redscript/Lua nutzt nur APIs, die es in allen unterstützten Profilen gibt. Neuere APIs werden pro Profil per Feature-Flag abgefragt.
  - Ob redscript 1.0 unter 2.31 läuft, ist ungeprüft. Falls nicht, nutzt das 2.31-Profil redscript 0.5.32, und unser Skriptcode muss für beide Compiler kompilieren.

**Ziel 2: Ältere und neuere Spielversion zusammen (Versions-Mix).**
- Das Netzwerkprotokoll ist **spielversionsneutral**. Es überträgt Positionen, Zustände und TweakDB-IDs (Hashes), keine Speicherstrukturen. Deshalb ist ein Mix grundsätzlich möglich.
- **Regeln:**
  1. NIGHTLINK-Protokoll und NIGHTLINK-Version (Major.Minor) müssen gleich sein.
  2. Jeder Spieler braucht ein Profil (stable/experimental).
  3. Der Host erlaubt „Gemischte Spielversionen“ (Standard: an, **nur Free Roam**).
  4. **Story-Koop verlangt immer dieselbe Spielversion**, weil Quests, Quest-Facts und Szenen sich je Patch unterscheiden.
- **Gemeinsamer Inhaltsstand** = ältester Patch in der Lobby (`contentLevel`, z. B. 231):
  - **Inhaltsabgleich beim Beitritt:** Jeder Client schickt eine Liste (Hashes) seiner spawnbaren Fahrzeug-, Waffen-, NPC- und Wetter-Records. Der Host bildet die Schnittmenge und verteilt sie. Die Spawn-Listen im Mod-Menü zeigen nur Inhalte, die **alle** haben.
  - **Fallback:** Trifft trotzdem eine unbekannte TweakDB-ID ein (z. B. ein Fahrzeug, das nur in 2.5 existiert), prüft der Empfänger `TweakDB:GetRecord`. Fehlt der Eintrag, nimmt er einen Ersatz derselben Klasse (Fahrzeug → ähnliches Fahrzeug, Waffe → gleicher Waffentyp, Kleidung → Standard-Outfit) und schreibt es ins Log.
  - **Aussehen und Ausrüstung von Remote-Spielern:** Teile, die beim Empfänger fehlen, werden ersetzt. Ein 2.31-Spieler sieht einen 2.5-Spieler also eventuell mit Ersatzkleidung.
  - **Welt (Zeit, Wetter):** Wetter-IDs, die der ältere Client nicht kennt, werden auf das nächste bekannte Wetter abgebildet.
  - **Menü-Funktionen,** die es nur in neueren Patches gibt (z. B. Fahrzeugfarbe ab 2.2), sind in einer gemischten Lobby für alle gesperrt, mit Tooltip.
- **Grenzen (ehrlich):**
  - Unterschiede in Physik, Animationen oder KI zwischen Patches können zu kleinen Abweichungen führen, etwa bei Fahrzeug-Handling oder NPC-Verhalten.
  - Funktioniert nur zwischen Patches mit Profil. Ein Mix 2.31 + 2.5 ist das erste Testziel.
  - Mehr Profile im Mix bedeuten mehr Testaufwand. Jede Kombination wird in Phase 5 einzeln getestet und in `docs/STATUS.md` eingetragen.

---

## 4. Was realistisch ist (ehrliche Einschätzung)

| Ziel | Einschätzung | Begründung |
|---|---|---|
| Launcher komplett (Erkennung, Installer, Backup, Lobby-UI, Start) | ✅ **sicher machbar** | Reine Windows-/C#-Arbeit. |
| Mod-Menü Singleplayer (≈ 45 der 67 Funktionen) | ✅ **machbar** | Spiel-APIs sind gut erforscht. Einzelne Funktionen sind als „zu prüfen“ markiert (`docs/MENU_FEATURES.md`). |
| Steam-Lobby, Einladung, P2P, Ping (AppID 480) | ✅ **machbar** | Standard-Steamworks. Offener Punkt: zwei Steam-Apps gleichzeitig (Spiel 1091500 + netbridge 480). Laut Steam-Verhalten erlaubt, wird aber **in Phase 4 als Erstes getestet**. |
| Remote-Spieler sichtbar, Bewegung, Rotation | 🟡 **machbar, viel Arbeit** | Puppet über `DynamicEntitySystem` + Teleport/Locomotion pro Frame. |
| Aussehen exakt wie das V des anderen Spielers | 🟠 **Forschungsaufgabe** | Die Charaktererstellung auf einen NPC-Puppet zu übertragen ist nicht trivial. Plan: Spike in Phase 5 (Fotomodus-Puppet-Technik, `CharacterCustomizationSystem`). Fallback: Körpertyp + Kleidung + Waffe, Gesicht als Preset. |
| Animationen (laufen, sprinten, springen, Deckung, schießen) | 🟠 **teilweise** | Locomotion-Animationen über AnimFeatures/Bewegung am NPC sind machbar. Schuss-Animationen und Effekte sind aufwendiger. |
| Fahrzeuge + Beifahrer + Schießen aus dem Auto | 🟠 **teilweise** | Fahrzeug-Sync (Position/Velocity) ja. Puppet als Insasse über Mount-System ist möglich, aber fehleranfällig. |
| Zeit/Wetter für alle | ✅ machbar | `TimeSystem`, Codeware `WeatherSystem.SetWeather`. |
| PvP-Schaden | 🟡 machbar | Treffer auf Puppet → Host → Ziel-Client zieht HP ab. |
| **Story-Koop** (Bauplan: `docs/STORY_COOP.md`) | 🔴 **experimentell, nur Teilergebnisse** | Wie im Master-Prompt beschrieben: Quest-Facts spiegeln, Teleport nach Szenen, Zuschauermodus. Cutscenes/Dialoge werden **nicht** synchron für alle. |
| Xbox-Version | ⛔ **nicht möglich** | siehe 2.1 |
| Ältere Patches (2.31 sofort, weitere 2.x per Profil) | 🟡 **machbar** | Ältere Framework-Versionen je Profil, siehe §3.8 |
| Versions-Mix im Free Roam (z. B. 2.31 + 2.5) | 🟠 **machbar mit Abstrichen** | Gemeinsamer Inhaltsstand, Ersatz für fehlende Inhalte. Story-Koop nur mit gleicher Version. |

**Aufwand grob:** Phase 1 ≈ 1 Sitzung, Phase 2 ≈ 2–3, Phase 3 ≈ 3–5, Phase 4 ≈ 2, Phase 5 ≈ 5+ (Spikes), Phase 6 offen.

---

## 5. Risiken

| # | Risiko | Wahrscheinlichkeit | Gegenmaßnahme |
|---|---|---|---|
| R1 | Spiel-Patch bricht RED4ext/CET/Codeware | hoch (jeder Patch) | Manifest mit unterstützten Exe-Versionen. Der Launcher warnt und blockiert „JACK IN“, bis die Frameworks aktualisiert sind. |
| R2 | Steam erlaubt netbridge (480) nicht parallel zum Spiel (1091500) | niedrig | Smoke-Test als allererste Aufgabe in Phase 4. Plan B: Transport ohne Steam (direktes UDP mit NAT-Hole-Punching, Lobby-Code zum Austauschen), Steam nur noch für die Freundesliste. |
| R3 | ink-Menü bekommt keinen sauberen Maus-/Tastaturfokus im Free Roam | mittel | Spike in Phase 3. Fallback CET-ImGui mit eigenem Theme. |
| R4 | Aussehen-Sync nicht 1:1 möglich | mittel–hoch | Fallback-Stufen (s. o.). Ehrlich kommunizieren. |
| R5 | Puppet-Animationen wirken „rutschig“ | mittel | Locomotion-Variablen setzen statt nur teleportieren. Iterativ mit deinen Videos/Logs. |
| R6 | redscript 1.0 bricht ältere Beispiele/Mods | mittel | Nur für Compiler 1.0 schreiben, keine alten Snippets ungeprüft übernehmen. |
| R7 | Spacewar-Lobbys anderer Nutzer tauchen auf | sicher | Filter über `nl_proto`, Lobby-Typ FriendsOnly. |
| R8 | Ich kann nichts im Spiel testen | sicher | Ausführliches Logging, Testchecklisten pro Phase, Debug-Overlay mit Netz-Statistiken. |
| R9 | WebView2-Runtime fehlt | niedrig | Erkennen + Meldung mit Download-Link. |
| R10 | Antivirus meldet Single-File-Exe | mittel | Unsigniert ist das normal. Hinweis in der README, optional Code-Signing später. |

---

## 6. Übernahmen aus anderen Projekten (Lizenzprüfung)

| Projekt | Lizenz | Nutzung in NIGHTLINK |
|---|---|---|
| RED4ext + RED4ext.SDK | MIT | SDK für `nightlink_core.dll`. Wird zur Laufzeit als Abhängigkeit installiert. |
| Cyber Engine Tweaks | GPL-3.0 + Ausnahme §7 | Nur API-Nutzung → unsere Lua-Mods dürfen eigene Lizenz haben. **Kein CET-Code kopieren.** |
| Codeware, ArchiveXL, TweakXL | MIT | API-Nutzung, Beispiel-Snippets aus dem Codeware-Wiki dürfen übernommen werden (mit Credit). |
| redscript | MIT | Compiler (Abhängigkeit). |
| WolvenKit/cet-examples | MIT | Lua-Beispiele dürfen übernommen werden. |
| augmented-ui 2.0.0 | BSD-2-Clause | CSS im Launcher (lokal eingebettet, Lizenztext beilegen). |
| Steamworks.NET | MIT | netbridge. |
| CyberpunkMP | **proprietär (Konkurrenzklausel)** | **Nicht nutzen.** Ausnahme: MIT-Teile (Emotes/Mappins-redscript) als Referenz. |
| Appearance Menu Mod | keine offene Lizenz (verweist auf Nexus) | Nur Ideen und öffentliche Spiel-APIs, **kein Code**. |
| Native Settings UI (justarandomguyintheinternet/CP77_nativeSettings) | keine Lizenzdatei | Nur Ideen, kein Code. |
| Braindance Protocol (WolvenKit) | GPL-3.0 | Ideen ja. Code nur, wenn wir das jeweilige Lua-Modul auch unter GPL-3.0 stellen → **vermeiden**. |
| Simple Menu (Nexus 818) | unbekannt (Nexus-Permissions nicht erreichbar) | Nur Ideen. |

Details und spätere Einträge: `CREDITS.md`.

---

## 7. Build & Auslieferung

- **Launcher + netbridge:** `dotnet publish` (geht auch in der Linux-Cloud mit `EnableWindowsTargeting=true`). Ergebnis: `NIGHTLINK.exe`. netbridge wird als zweite Exe eingebettet und beim ersten Start nach `%LOCALAPPDATA%\NIGHTLINK\bin\` entpackt.
- **Core-Plugin:** GitHub Actions `windows-latest` (MSVC, CMake).
- **Release-Paket:** GitHub Actions baut ein ZIP (`NIGHTLINK.exe` + `mod/` mit `.reds`, Lua, `nightlink_core.dll`). Der Launcher installiert `mod/` ins Spiel.
- **Mod-Installation im Spielordner:** `bin\x64\plugins\cyber_engine_tweaks\mods\nightlink\`, `r6\scripts\nightlink\`, `red4ext\plugins\nightlink\`.
- **Backup:** Vor jeder Installation werden alle Dateien gesichert, die überschrieben würden, nach `NIGHTLINK\backups\<zeitstempel>\` + `manifest.json` (Liste neu angelegter Dateien). „Deinstallieren“ löscht genau diese Dateien und stellt das Backup wieder her.

## 8. Entscheidungen (freigegeben am 2026-12-01)

1. ENTSCHEIDUNG 1–3 (eigene Sync statt CyberpunkMP, netbridge in C# mit Steamworks.NET, Insert über Codeware): **ja**
2. Xbox-Version: erkennen + klare Meldung: **ja**
3. Lizenz NIGHTLINK: **MIT** (`LICENSE`)
4. Repo bleibt **öffentlich**
