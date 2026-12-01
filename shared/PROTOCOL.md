# NIGHTLINK Netzwerkprotokoll – Entwurf v1

> Stand: Phase 0 (Entwurf). Wird in Phase 4/5 implementiert und hier verbindlich gepflegt.

## Versionierung
- `PROTO_VERSION` (uint16) = **1**. Jede inkompatible Änderung erhöht sie.
- Lobby-Metadaten (Steam):
  - `nl_proto` = Protokollversion
  - `nl_mod` = NIGHTLINK-Version (SemVer)
  - `nl_game` = Patch des Hosts (Profil), z. B. `2.5`; `nl_gamebuild` = Exe-Dateiversion, z. B. `3.0.88.46235`
  - `nl_mix` = `0` | `1`: gemischte Spielversionen erlaubt (nur Free Roam)
  - `nl_content` = aktueller gemeinsamer Inhaltsstand der Lobby (z. B. `231`)
  - `nl_mode` = `freeroam` | `story`
  - `nl_pvp` = `0` | `1`
  - `nl_gore` = `0` | `1` (Ultra-Gore, Host-Regel, live änderbar)
  - `nl_max` = maximale Spielerzahl
- **Beitritt erlaubt**, wenn
  1. `nl_proto` und `nl_mod` (Major.Minor) gleich sind und
  2. der Client ein Kompatibilitätsprofil hat (stable/experimental) und
  3. entweder sein Patch gleich `nl_game` ist oder `nl_mix=1` gilt (nie im Story-Koop).
- Sonst kommt eine Meldung mit beiden Versionen und, wo passend, dem Tipp „Gemischte Spielversionen erlauben“.

## Transportschichten
1. **Steam P2P** (`ISteamNetworkingMessages`) zwischen netbridge-Prozessen:
   - Kanal 0 = reliable (Events)
   - Kanal 1 = unreliable (Snapshots)
2. **Named Pipe** `\\.\pipe\nightlink-<PID des Spiels>` zwischen netbridge und `nightlink_core.dll`:
   - Byte-Modus, Rahmen = `uint32 Länge | uint16 Typ | Payload`
   - Little Endian

## Nachrichtenkopf (P2P)
| Feld | Typ | Bedeutung |
|---|---|---|
| type | uint8 | Nachrichtentyp |
| seq | uint16 | Sequenznummer (Wraparound) |
| ack | uint16 | letzte empfangene Snapshot-Seq (für Delta) |

## Nachrichtentypen (Auszug)
| ID | Name | Kanal | Richtung | Inhalt |
|---|---|---|---|---|
| 0x01 | HELLO | rel | C→H | proto, modVersion, gamePatch, gameBuild, contentLevel, steamId, Anzeigename |
| 0x02 | WELCOME | rel | H→C | Spieler-Slot, Lobby-Einstellungen, Rechte, Weltzustand (Zeit, Wetter), gemeinsamer Inhaltsstand |
| 0x06 | CONTENT_OFFER | rel | C→H | Hash-Listen der spawnbaren Records je Kategorie (Fahrzeug, Waffe, NPC, Wetter), komprimiert |
| 0x07 | CONTENT_COMMON | rel | H→alle | Schnittmenge aller Spieler + `contentLevel`; bei jedem Beitritt/Verlassen neu |
| 0x03 | REJECT | rel | H→C | Grundcode + Text |
| 0x04 | PLAYER_JOIN / 0x05 PLAYER_LEAVE | rel | H→alle | Slot, steamId, Name, Aussehen-Blob |
| 0x10 | PLAYER_SNAPSHOT | unrel | C→H→alle | Slot, Tick, Position (3× int32, cm), Yaw/Pitch (2× int16), Velocity (3× int16, cm/s), Locomotion-State (uint8), Flags (Waffe gezogen, zielt, duckt, im Fahrzeug), Waffen-Record-Hash (uint64), Fahrzeug-Netz-ID (uint16) |
| 0x11 | VEHICLE_SNAPSHOT | unrel | Fahrer→H→alle | Netz-ID, Position, Rotation (Smallest-Three, 32 bit), Velocity, Winkelgeschwindigkeit, Lenkung/Gas |
| 0x20 | WORLD_TIME | rel | H→alle | Spielzeit in Sekunden, eingefroren?, Dilation |
| 0x21 | WORLD_WEATHER | rel | H→alle | Wetter-ID, Blendzeit |
| 0x30 | ENTITY_SPAWN / 0x31 ENTITY_DESPAWN | rel | H→alle | Netz-ID, Record-ID (TweakDBID als uint64), Position, Tags |
| 0x40 | FEATURE_EVENT | rel | beliebig→H→Ziel | Feature-ID, Ziel-Slot(s), Payload (msgpack) |
| 0x41 | PERMISSIONS | rel | H→alle | Rechte-Bitmaske pro Slot |
| 0x50 | DAMAGE | rel | Angreifer→H→Opfer | Opfer-Slot, Menge, Typ (nur wenn PvP an) |
| 0x51 | DISMEMBER | rel | H→alle | Ziel (Slot oder Netz-ID), Körperteil (uint8), Wundtyp (uint8), Trefferposition. Nur bei `nl_gore=1`, damit alle denselben Körperteil fallen sehen |
| 0x42 | LOBBY_RULES | rel | H→alle | geänderte Regeln (PvP, Ultra-Gore, Rechte) |
| 0x60 | PING / 0x61 PONG | unrel | beidseitig | Zeitstempel |
| 0x70 | QUEST_FACT | rel | H→alle | Story-Modus: Fact-Name-Hash, Wert |

## Versions-Mix: unbekannte Inhalte
- Jede TweakDB-ID im Protokoll (Fahrzeug, Waffe, Kleidung, NPC, Wetter) wird beim Empfänger mit `TweakDB:GetRecord` geprüft.
- Fehlt sie: Ersatz aus derselben Klasse (Fallback-Tabelle je Kategorie), Log-Eintrag `[CORE] Fallback <id> → <ersatz>`.
- Das Mod-Menü bietet in gemischten Lobbys nur Inhalte aus `CONTENT_COMMON` an.

## Tickrate & Interpolation
- Senden: 20 Hz (Snapshots), Fahrzeuge 30 Hz.
- Empfang: Puffer 100 ms, Interpolation zwischen den beiden umgebenden Snapshots. Extrapolation max. 250 ms. Snap bei > 15 m Abweichung.
- Delta: Feldmaske (uint16) gegenüber dem vom Empfänger bestätigten Snapshot (`ack`).
