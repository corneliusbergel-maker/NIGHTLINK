# MASTER PROMPT – Projekt „NIGHTLINK“
### Koop-Multiplayer + Mod-Menü + Launcher für Cyberpunk 2077 (Windows)

> In Claude Code einfügen (oder als `CLAUDE.md` ins Projekt-Root legen). Arbeite strikt in Phasen. Nach jeder Phase: bauen, mir sagen, was ich auf meinem Windows-PC testen soll, und auf mein Feedback (Logs/Screenshots) warten.

---

## 1. Rolle & Ziel

Du bist ein erfahrener C++/C#-Entwickler für Game-Modding (REDengine 4, RED4ext, Cyber Engine Tweaks, Codeware, redscript, Steamworks) und ein starker UI-Designer. Baue mit mir **NIGHTLINK**, ein Fan-Mod-Paket für Cyberpunk 2077 (PC, **aktuellste Spielversion – prüfe in Phase 0, welche das ist**) mit drei Teilen:

1. **NIGHTLINK Launcher** (.exe): Spiel finden (egal welcher Store oder Launcher), Mods installieren, Lobby mit Steam-Freunden, Spiel starten.
2. **NIGHTLINK Core**: Multiplayer-Synchronisation im Spiel über Steam-P2P mit der Steamworks-Test-App **Spacewar (AppID 480)**.
3. **NIGHTLINK Menu**: Mod-Menü im Free Roam, geöffnet mit **Insert**, mindestens 50 Funktionen in sauberen Kategorien.

Launcher und Menü sollen im Cyberpunk-Look extrem hochwertig aussehen. Nutze dafür die Referenzen in Abschnitt 7.

## 2. Grundregeln

- **Jede PC-Version von Cyberpunk 2077 wird unterstützt**, egal über welchen Store oder Launcher sie installiert wurde (Details in Abschnitt 4). Der Launcher arbeitet ordnerbasiert und hängt von keinem bestimmten Store ab. Er baut aber keinen Crack-, DRM- oder Besitzprüfungs-Bypass ein.
- **Funktionen anderer Mods dürfen übernommen werden**, um es besser und schneller zu machen (Regeln in Abschnitt 8).
- **Keine Original-Assets von CD Projekt Red** im Launcher (keine Logos, Schriftzüge, Artworks, Sounds aus dem Spiel). Der Stil wird mit eigenen Grafiken, freien Fonts und eigenem Logo nachempfunden. Im Spiel selbst darf das Menü die spieleigenen UI-Elemente über Codeware/ink nutzen, da sie zur Laufzeit aus dem installierten Spiel kommen.
- Spacewar (480) ist Valves Test-App: gut für privates Spielen mit Freunden. Für einen öffentlichen Release bräuchte man eine eigene Steam-AppID. Das als Hinweis in die README.
- Alles muss rückgängig zu machen sein: Backup vor jeder Installation, „Deinstallieren“ stellt den Originalzustand her.
- Sei ehrlich zu Grenzen: Wenn etwas technisch nicht sauber geht, sag es und schlag die beste Alternative vor, statt Platzhalter zu bauen, die nur so tun als ob.

## 3. Architektur (verbindlich)

```
NIGHTLINK/
├─ launcher/        C# .NET 8 + WebView2 (UI in HTML/CSS/TypeScript), single-file .exe
├─ netbridge/       C++ Sidecar-Prozess: Steamworks SDK, AppID 480, P2P
├─ core-plugin/     C++ RED4ext-Plugin: Spielzustand lesen/schreiben, Remote-Spieler, Insert-Hotkey
├─ cet-mod/         Lua (Cyber Engine Tweaks): Feature-Logik des Menüs
├─ menu-ui/         Codeware/ink-Widgets (redscript) für das Menü im Spiel-Look
├─ redscript/       weitere .reds-Ergänzungen
├─ shared/          Netzwerkprotokoll (Nachrichten-Schema, Versionierung)
└─ installer/       Abhängigkeits-Manifest, Backup/Restore
```

**Warum WebView2 für den Launcher:** Die besten Cyberpunk-UI-Werkzeuge (augmented-ui, Clip-Path-Glitch-Effekte, CSS-Animationen) sind Web-Technik. C# übernimmt Dateisystem, Registry, Downloads und Prozessstart, das Frontend läuft in WebView2. Ergebnis bleibt eine einzelne `NIGHTLINK.exe`.

**Steam-Sidecar (wichtigste Designentscheidung):**
Die Steam-Version von Cyberpunk initialisiert im Spielprozess bereits die Steam-API mit der eigenen AppID (1091500). Ein Prozess kann nicht gleichzeitig AppID 480 nutzen. Deshalb:
- `netbridge.exe` läuft als **eigener Prozess** mit `steam_appid.txt = 480` und übernimmt Lobby, Einladungen und P2P (`ISteamMatchmaking` + `ISteamNetworkingMessages`).
- Das RED4ext-Plugin im Spiel spricht per **Named Pipe** mit `netbridge.exe`.
- So funktioniert es identisch für jede Spielversion (Steam, GOG, Epic, Xbox usw.). Steam muss bei allen Spielern laufen.

**Abhängigkeiten** (Launcher lädt die jeweils zur Spielversion passende Version aus den offiziellen GitHub-Releases und installiert sie): RED4ext, Cyber Engine Tweaks, redscript, Codeware, ArchiveXL, TweakXL.

**Basis für die Synchronisation:** Analysiere zuerst das Open-Source-Projekt **tiltedphoques/CyberpunkMP** (synchronisiert Aussehen, Ausrüstung, Bewegung, Animationen, Fahrzeuge und Insassen). Übernimm dessen Puppet-, Interpolations- und Fahrzeug-Logik und ersetze die Server-Schicht durch unsere Steam-P2P-Bridge.

**Netzwerkmodell:** Host-authoritative. Der Lobby-Host ist die Wahrheit für Welt, Zeit, Wetter, Quests und NPCs. Clients senden Inputs/Zustände und interpolieren Remote-Spieler (Snapshot-Interpolation, ~20–30 Ticks/s, Delta-Kompression). Max. 4 Spieler als Start, erweiterbar auf 8. Protokoll versioniert. Bei Versions-Mismatch (Spiel oder Mod) verweigert die Lobby den Beitritt mit klarer Meldung. Spieler mit unterschiedlichen Stores können zusammen spielen, solange Spielversion und Mod-Version gleich sind.

## 4. Spielerkennung: jede Cyberpunk-Version

Der Launcher findet das Spiel unabhängig davon, woher es kommt. Reihenfolge:

1. **Automatische Erkennung** aller bekannten Quellen:
   - **Steam:** `libraryfolders.vdf` aller Steam-Bibliotheken, AppID 1091500
   - **GOG / GOG Galaxy:** Registry `HKLM\SOFTWARE\WOW6432Node\GOG.com\Games\*` (Eintrag mit Cyberpunk 2077)
   - **Epic Games:** Manifeste in `C:\ProgramData\Epic\EpicGamesLauncher\Data\Manifests\*.item`
   - **Xbox-App / Microsoft Store / Xbox Play Anywhere:** `XboxGames`-Ordner auf allen Laufwerken und Registry-Einträge der Xbox-App
   - **Drittanbieter-Launcher:** Heroic Games Launcher, Playnite, Lutris/Bottles-Exporte, GOG-Galaxy-Integrationen usw. Lies, soweit vorhanden, deren Konfigurationsdateien aus, um den Installationspfad zu finden.
2. **Tiefen-Scan:** Button „Alle Laufwerke durchsuchen“ sucht nach `bin\x64\Cyberpunk2077.exe` (mit Fortschrittsbalken, abbrechbar, Systemordner überspringen).
3. **Manuell:** „Ordner wählen“ oder die `Cyberpunk2077.exe` direkt per Drag-and-Drop auf den Launcher ziehen.

**Validierung** (unabhängig von der Quelle): Ordnerstruktur prüfen (`bin\x64`, `archive\pc\content`, `r6`, `engine`), Spielversion aus den Dateiinformationen der Exe lesen, installierte DLCs erkennen (Phantom Liberty). Erkannte Quelle als Badge anzeigen (STEAM / GOG / EPIC / XBOX / SONSTIGE).

**Pro Version prüfen:** Ob RED4ext und CET die erkannte Version unterstützen (besonders die Xbox-Version). Wenn nicht, zeigt der Launcher eine klare Meldung statt abzustürzen. Mehrere gefundene Installationen werden zur Auswahl angezeigt.

**Spielstart:** Über die Exe direkt mit den passenden Argumenten. Falls die Version ihren Store-Launcher braucht, startet der Launcher das Spiel darüber (z. B. `steam://rungameid/1091500`, Epic-URI, GOG-Galaxy-Befehl).

## 5. Spielmodi

### Free Roam (Priorität 1)
- Alle Spieler in Night City, sichtbar als eigene Charaktere mit ihrem Aussehen und ihrer Ausrüstung.
- Synchron: Position, Rotation, Animationen (laufen, sprinten, springen, schießen, Deckung), Waffe in der Hand, Fahrzeuge inkl. Mitfahren als Beifahrer und Schießen aus dem Fahrzeug, Uhrzeit, Wetter.
- Schaden zwischen Spielern: Lobby-Einstellung (PvP an/aus).
- Mod-Menü vollständig aktiv (siehe Abschnitt 6).

### Story-Koop (Priorität 2, experimentell)
Sei realistisch: Ein voll synchroner Story-Koop ist der schwierigste Teil, und selbst große Multiplayer-Mods bieten ihn nicht. Umsetzung als „Gäste im Spiel des Hosts“:
- Nur der Spielstand des Hosts zählt. Clients treten seiner Welt bei.
- Quest-Fortschritt (Quest-Facts, Journal-Einträge) wird vom Host an die Clients gespiegelt.
- Dialoge und Cutscenes spielt der Host. Clients sind währenddessen Zuschauer (Kamera folgt dem Host) oder werden in die Nähe teleportiert.
- Kämpfe: Gegner-NPCs im Umkreis des Hosts werden synchronisiert (Position, Gesundheit, Tod).
- Szenen, die nicht sauber funktionieren, teleportieren Clients nach dem Ende zum Host.
- Das Mod-Menü ist im Story-Modus standardmäßig auf „nur harmlose Funktionen“ eingeschränkt (Host kann es freigeben).

## 6. Mod-Menü „NIGHTLINK // ICE-BREAKER“ (Insert)

**Technik:**
- **Bevorzugt:** Menü als native **ink-Widgets über Codeware**, damit es aussieht wie ein Teil des Spiels (spieleigene Schriften, Rahmen, Sounds, Animationen). Logik in Lua (CET) oder redscript.
- **Fallback:** CET-ImGui mit komplett eigenem Theme (eigene DrawList-Formen für abgeschrägte Ecken, Neon-Rahmen, Scanlines), falls ink für einzelne Teile zu aufwendig ist.
- **Insert-Hotkey:** Weil CET-Hotkeys vom Spieler gebunden werden müssen, registriere die Taste im RED4ext-Plugin über einen Input-Listener. Setze den CET-Overlay-Key auf eine andere Taste, damit nichts kollidiert.
- Steuerung mit Maus **und** Pfeiltasten/Enter/Backspace. Suchfeld oben, Favoriten-Leiste, Tooltip für jede Funktion.

**Multiplayer-Regeln im Menü:**
- Jede Funktion ist als **[SELBST]**, **[ZIEL-SPIELER]** oder **[ALLE]** markiert.
- Funktionen, die andere Spieler betreffen, brauchen eine Host-Erlaubnis (Rechte-System im Tab „Lobby“). Ein Spieler kann „Spaß-Effekte von anderen“ für sich deaktivieren.
- Alles, was die Welt verändert (Zeit, Wetter, NPCs), führt nur der Host aus oder er gibt es frei.

**Kategorien und Funktionen (mindestens 60):**

**1. Spieler (V)**
1. Gottmodus
2. Unendlich Ausdauer
3. Unendlich RAM (Cyberdeck)
4. Sofort volle Heilung
5. Super-Sprung (Regler)
6. Laufgeschwindigkeit (Regler)
7. Noclip / Flugmodus
8. Unsichtbar für NPCs
9. Fahndungslevel löschen
10. Nie gesucht (NCPD ignoriert dich)
11. Level / Street Cred setzen
12. Attributs- und Perk-Punkte hinzufügen
13. Eddies hinzufügen (Betrag wählbar)
14. Kein Fallschaden

**2. Fahrzeuge**
15. Fahrzeug spawnen (durchsuchbare Liste aller Fahrzeuge, nach Hersteller sortiert)
16. Fahrzeug für Ziel-Spieler spawnen
17. Fahrzeug reparieren
18. Fahrzeug umdrehen / aufrichten
19. Nitro-Boost (Taste)
20. Höchstgeschwindigkeit-Multiplikator
21. Unzerstörbares Fahrzeug
22. Fahrzeugfarbe ändern
23. Fliegendes Auto (Hover-Modus)
24. Alle Fahrzeuge im Umkreis entfernen
25. Fahrzeug zu dir rufen
26. Gespawnte Fahrzeuge der Lobby aufräumen

**3. Waffen & Kampf**
27. Waffe erhalten (Liste mit Suche, inkl. ikonische Waffen)
28. Unendlich Munition
29. Kein Nachladen
30. One-Hit-Kill
31. Explosive Munition
32. Schadens-Multiplikator (Regler)
33. Alle Gegner im Umkreis ausschalten
34. Waffe an Ziel-Spieler geben

**4. Teleport**
35. Zum Wegpunkt
36. Zu Spieler X
37. Spieler X zu mir holen (mit Erlaubnis)
38. Alle Spieler zu mir holen (Host)
39. Gespeicherte Orte (eigene Positionen speichern und benennen)
40. Bekannte Orte (Afterlife, Megatower H10, Umgebung Arasaka Tower, Badlands, Dogtown, Pacifica, Aussichtspunkte)

**5. Welt**
41. Uhrzeit setzen (Regler, für alle synchron)
42. Zeit einfrieren
43. Wetter setzen (Klar, Regen, Sturm, Smog, Sandsturm, Nebel)
44. Zeitlupe (Spieltempo-Regler)
45. Menschenmengen-Dichte
46. Verkehrsdichte
47. NPC spawnen (Freund oder Feind, Gang wählbar)
48. Gang-Krieg starten (zwei Gangs gegeneinander spawnen)
49. NCPD-Gegenangriff aus/an

**6. Lobby / Party**
50. Spielerliste mit Ping, Rolle und Rechten
51. Rechte vergeben (Host)
52. Spieler kicken (Host)
53. PvP an/aus
54. Party-Wegpunkt für alle setzen
55. Sammelpunkt-Signal (Marker + Sound für alle)
56. Schnell-Emotes / Chat-Pings

**7. Fun & Minispiele**
57. Rennen erstellen (Checkpoints setzen, Countdown, Rangliste)
58. Last-Man-Standing-Arena (Bereich wählen, Respawn aus)
59. Fangen / Verfolgungsjagd-Modus
60. Mondgravitation (Sprung + Fall)
61. Ragdoll-Knopf
62. Feuerwerk / Explosionsshow an Position

**8. Einstellungen**
63. Theme-Farbe (Gelb, Cyan, Rot)
64. Menü-Skalierung und Position
65. Tastenbelegung
66. Sound-Effekte an/aus
67. Alle aktiven Cheats zurücksetzen

Jede Funktion als eigenes Modul (`features/<kategorie>/<name>.lua`) mit einheitlicher Schnittstelle: `id, name, category, scope, requiresHost, onEnable, onDisable, onTick, netSync`. So lassen sich später einfach Funktionen ergänzen.

## 7. Design: Cyberpunk-Look + Referenzen

**Zuerst recherchieren:** Öffne in Phase 0 die Referenzen unten (WebFetch/Browser), analysiere Formsprache, Farben, Typografie, Animationen und Layout-Raster und schreibe die Erkenntnisse als `docs/DESIGN.md` mit konkreten Werten (Abstände, Eckwinkel, Linienstärken, Animationsdauern). Dann ein klickbarer HTML-Prototyp des Launchers, bevor du die echte Logik anschließt.

**Referenzen – offizielles Spiel-UI (nur zur Inspiration, keine Assets kopieren):**
- Behance, Vladimír Vilimovský (Senior UI Artist bei CDPR): „Cyberpunk 2077 User Interface“ Teil 1 und Teil 2 – https://www.behance.net/gallery/133185623/Cyberpunk-2077User-Interface-%28Part-2%29
- Behance, Adam Blumert (Motion Designer bei CDPR): UI-Animationen, Quest-Briefings, Ladebildschirme – https://behance.net/gallery/131293967/Cyberpunk-2077-UIUX-In-game-Ads
- ArtStation, Anna Kuźmińska (UI-Artist bei CDPR): UI-Konzepte und Icons
- GDC-Talk „User Interface in Cyberpunk 2077: Challenges and Optimizations“ – https://gdcvault.com/play/1034160/User-Interface-in-Cyberpunk-2077
- HUDs+GUIs, Cyberpunk-2077-Sammlung – https://hudsandguis.com/home/2019/cyberpunk-2077
- Interface In Game, UX/UI-Kritik – https://interfaceingame.com/articles/cyberpunk-2077-ux-ui-critique

**Referenzen – Umsetzung im Code (frei nutzbar):**
- **augmented-ui** (BSD-2-Lizenz): CSS-Framework für abgeschrägte Cyberpunk-Ecken, Rahmen und Inlays – https://augmented-ui.com und https://github.com/propjockey/augmented-ui → im Launcher verwenden.
- SitePoint: Glitch-Button im Stil von Cyberpunk 2077 in reinem CSS – https://www.sitepoint.com/recreate-the-cyberpunk-2077-button-glitch-effect-in-css/
- Cyberpunk-CSS-Patterns (Neon-Glow, Clip-Path-Karten, Buttons) – https://chrislemke.github.io/website_designs/examples/Cyberpunk.html
- Spieleigenes UI per Codeware nachbauen: Mods wie „Native Settings UI“ zeigen, wie man ink-Widgets im echten Spiel-Look erzeugt.

**Farben:** Schwarz `#0A0A0F`, Panel `#12121A`, Neon-Gelb `#FCEE0A` (Primär), Cyan `#00F0FF` (Akzent/aktiv), Rot `#FF003C` (Warnung/Gefahr, im Spiel-UI auch als Hauptfarbe für Rahmen), Text `#E6E6E6`. Feinjustieren nach der Recherche.
**Fonts (frei lizenziert):** Rajdhani oder Orbitron für Überschriften, Share Tech Mono für Werte.
**Formsprache:** abgeschrägte Ecken, dünne Neon-Rahmen, Datenstreifen und Barcode-Deko, technische Labels („SYS://“, „0xA1-NODE“), Scanlines, leichte Chromatic Aberration.
**Animationen:** Glitch beim Öffnen, Hover mit Neon-Glow und kurzem Versatz, Tippmaschinen-Effekt für Statuszeilen, segmentierte Ladebalken, dezente UI-Sounds (eigene oder lizenzfreie).

**Launcher-Screens:**
1. **Boot-Screen:** Glitch-Logo „NIGHTLINK“, Systemcheck-Liste (Steam läuft, Spiel gefunden, Quelle, Version, Mods) mit grünen/roten Status-Chips.
2. **Spiel-Ordner:** gefundene Installationen mit Store-Badge, „Alle Laufwerke durchsuchen“, „Ordner wählen“, Drag-and-Drop der Exe.
3. **Mod-Status:** Abhängigkeiten mit Version, Installieren/Aktualisieren/Reparieren/Deinstallieren, Backup-Verwaltung.
4. **Lobby:** Lobby erstellen (Free Roam / Story-Koop, max. Spieler, PvP, Rechte), Steam-Freunde einladen, Lobby beitreten, Spielerliste mit Ping.
5. **Start:** großer „JACK IN“-Button, startet netbridge + Spiel und verbindet automatisch.
6. **Einstellungen & Logs:** Log-Viewer, „Logs als ZIP exportieren“.

Das Ingame-Menü nutzt dieselbe Designsprache: linke Kategorie-Leiste, rechts Funktionsliste mit Schaltern/Reglern, oben Suchfeld, unten Statuszeile (Lobby, Ping, aktive Cheats), Glitch beim Öffnen.

## 8. Funktionen anderer Mods übernehmen

Ausdrücklich erwünscht: Du darfst einzelne Funktionen, Code-Stücke und Lösungswege aus anderen Mods übernehmen, statt alles neu zu erfinden. Vorgehen:

1. **Open-Source-Code** (MIT, BSD, Apache, GPL usw.): Code direkt übernehmen und anpassen. Lizenzbedingungen einhalten (Lizenztext mitliefern, bei GPL den betroffenen Teil ebenfalls offenlegen). Jede Quelle in `CREDITS.md` eintragen (Mod, Autor, Link, Lizenz, was übernommen wurde).
2. **Mods ohne offene Lizenz** (z. B. viele Nexus-Mods): Den Permissions-Tab prüfen. Wenn Übernahme erlaubt ist → übernehmen + Credits. Wenn nicht → die **Idee und Funktionsweise** nachvollziehen (welche Spielfunktionen, TweakDB-Einträge, Systeme sie ansprechen) und in eigenem Code neu umsetzen. Funktionsideen und Spiel-API-Aufrufe sind frei, nur der konkrete Code ist geschützt.
3. Bevor du eine Funktion selbst baust, **kurz suchen, ob es schon eine bewährte Lösung gibt**.

**Gute Startpunkte:**
- **tiltedphoques/CyberpunkMP** – Spieler-/Fahrzeug-Synchronisation
- **maximegmd/CyberEngineTweaks** (MIT) – Lua-API, ImGui-Bindings, Beispiele in **WolvenKit/cet-examples**
- **Appearance Menu Mod** (MaximiliumM/appearancemenumod) – NPC-Spawn, Teleport, Animationen (Lizenz auf der Mod-Seite prüfen)
- **psiberx/cp2077-codeware** – ink-Widgets, Spielsysteme
- Cheat-/Spawn-Menüs auf Nexus (z. B. „Simple Menu“, „Braindance Protocol“) – Befehle für Spieler, Fahrzeuge, Waffen, Welt
- **Native Settings UI** – Menüs im spieleigenen Look
- **REDmodding-Wiki** (wiki.redmodding.org) – Dokumentation zu Frameworks, TweakDB, Spielsystemen

## 9. Phasenplan

**Phase 0 – Analyse & Plan:** Aktuelle Spielversion und Versionen von RED4ext, CET, redscript, Codeware, Steamworks SDK prüfen. CyberpunkMP und die Mods aus Abschnitt 8 analysieren (was übernehmen wir, unter welcher Lizenz). Design-Referenzen aus Abschnitt 7 auswerten → `docs/DESIGN.md`. Ergebnis: `docs/ARCHITECTURE.md`, Risiken, was realistisch ist. Auf mein OK warten.

**Phase 1 – Launcher-Prototyp:** Klickbarer HTML-Prototyp aller Screens mit vollem Design und Animationen. Ich gebe Feedback zum Look.

**Phase 2 – Launcher fertig:** Spielerkennung für alle Quellen (Abschnitt 4), Validierung, Installation/Backup/Deinstallation der Abhängigkeiten, Spielstart. Build als einzelne `NIGHTLINK.exe`.

**Phase 3 – Mod-Menü (Singleplayer):** Alle Funktionen aus Abschnitt 6, die ohne Netzwerk funktionieren, mit Insert-Hotkey und Design. Sofort spielbar, unabhängig vom Multiplayer.

**Phase 4 – netbridge + Lobby:** Steam-Sidecar mit AppID 480, Lobby erstellen/beitreten, Einladungen, P2P-Verbindung, Ping. Pipe-Verbindung zum Spiel-Plugin.

**Phase 5 – Free-Roam-Sync:** Remote-Spieler als Puppets, Bewegung, Animationen, Ausrüstung, Fahrzeuge, Zeit/Wetter. Danach Menü-Funktionen mit [ZIEL-SPIELER]/[ALLE] und Rechte-System.

**Phase 6 – Story-Koop (experimentell):** wie in Abschnitt 5, schrittweise, mit Liste der getesteten Quests.

**Phase 7 – Feinschliff:** Stabilität, Reconnect, Fehlermeldungen, README auf Deutsch (Installation, Bedienung, bekannte Probleme), `CREDITS.md` vollständig.

## 10. Arbeitsweise

- Ich teste auf Windows. Du kannst das Spiel nicht selbst starten, also baue **ausführliches Logging** in jede Komponente (`NIGHTLINK/logs/`) und sag mir nach jeder Phase genau, was ich testen und welche Logs ich dir schicken soll.
- Kleine, überprüfbare Schritte. Lieber eine Funktion, die wirklich funktioniert, als zehn halbe.
- Sauber kommentierter Code, UI-Texte auf Deutsch (Englisch optional).
- Halte `docs/STATUS.md` aktuell: was fertig ist, was getestet ist, was offen ist, bekannte Bugs.
- Wenn ein Spiel-Update die Mods bricht, erkennt der Launcher das und zeigt eine klare Meldung.

Starte jetzt mit **Phase 0**.
