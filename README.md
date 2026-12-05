# NIGHTLINK

**Koop-Multiplayer + Mod-Menü + Launcher für Cyberpunk 2077 (PC)** – inoffizielles Fan-Projekt.

> ⚠️ **Status: Vorschau v0.2.0.** Der Launcher erkennt dein Spiel, installiert die Mod-Frameworks (mit Backup und Deinstallieren) und startet das Spiel solo. Multiplayer und Mod-Menü folgen. Fortschritt: [`docs/STATUS.md`](docs/STATUS.md)

## Download
**[Neueste Version auf der Releases-Seite](https://github.com/corneliusbergel-maker/NIGHTLINK/releases)**: `NIGHTLINK.exe` herunterladen und starten. Es ist keine Installation nötig, auch kein .NET.

Die Exe ist noch nicht signiert. Windows zeigt deshalb beim ersten Start evtl. „Der Computer wurde durch Windows geschützt“: auf **„Weitere Informationen“** und dann auf **„Trotzdem ausführen“** klicken. Daten und Logs liegen unter `%LOCALAPPDATA%\NIGHTLINK\`.

## Screenshots (Launcher-Prototyp)
![Spielinstallation](docs/screenshots/02-spiel.png)
![Lobby mit Versions-Mix](docs/screenshots/04-lobby.png)

Weitere Bilder: [`docs/screenshots/`](docs/screenshots/)

## Bestandteile
| Teil | Was es tut |
|---|---|
| **NIGHTLINK Launcher** (`NIGHTLINK.exe`) | findet das Spiel (Steam, GOG, Epic, manuell), installiert die nötigen Mods mit Backup, Lobby mit Steam-Freunden, startet das Spiel |
| **NIGHTLINK Core** | Multiplayer-Synchronisation über Steam-P2P (Free Roam, später experimenteller Story-Koop) |
| **NIGHTLINK Menu** („ICE-BREAKER“) | Mod-Menü im Spiel, Taste **Einfg/Insert**, 67 Funktionen |

## Unterstützte Spielversionen
- Cyberpunk 2077 **Patch 2.5** (PC) über **Steam, GOG oder Epic**.
- **Ältere Versionen:** Patch **2.31** über ein Kompatibilitätsprofil mit älteren Mod-Versionen (experimentell). Weitere 2.x-Patches folgen per Profil-Update.
- **Xbox-App / Microsoft Store / Game Pass: nicht unterstützt.** RED4ext und Cyber Engine Tweaks laufen dort nicht. Der Launcher erkennt diese Version und zeigt einen Hinweis.
- Alle Mitspieler brauchen dieselbe NIGHTLINK-Version. Der Store ist egal.
- **Verschiedene Spielversionen zusammen** (z. B. 2.31 + 2.5) gehen im Free Roam, wenn der Host es erlaubt. Inhalte richten sich nach der ältesten Version. Story-Koop braucht dieselbe Spielversion.
- **Steam muss bei allen Spielern laufen**, auch bei GOG/Epic, weil Lobby und Verbindung über Steam laufen.

## Wichtiger Hinweis zu Spacewar (AppID 480)
NIGHTLINK nutzt für Lobby und P2P Valves öffentliche Steamworks-Test-App **Spacewar (AppID 480)**. Das ist für privates Spielen mit Freunden gedacht. Während NIGHTLINK läuft, zeigt Steam bei dir eventuell „Spacewar“ als Spiel an. Für eine öffentliche Veröffentlichung bräuchte das Projekt eine **eigene Steam-AppID**.

## Rückgängig machen
Vor jeder Installation legt der Launcher ein Backup an. „Deinstallieren“ stellt den Originalzustand wieder her.

## Dokumentation
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) – Architektur, Versionen, Risiken, Machbarkeit
- [`docs/DESIGN.md`](docs/DESIGN.md) – Design-System
- [`docs/MENU_FEATURES.md`](docs/MENU_FEATURES.md) – alle Menü-Funktionen
- [`shared/PROTOCOL.md`](shared/PROTOCOL.md) – Netzwerkprotokoll
- [`CREDITS.md`](CREDITS.md) – Quellen und Lizenzen

---
Cyberpunk 2077 ist eine Marke von CD PROJEKT S.A. Dieses Projekt steht in keiner Verbindung zu CD PROJEKT RED und enthält keine Assets des Spiels.
