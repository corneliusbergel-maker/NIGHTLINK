# NIGHTLINK Netzwerkprotokoll – Entwurf v1

> Stand: Phase 0 (Entwurf). Wird in Phase 4/5 implementiert und hier verbindlich gepflegt.

## Versionierung
- `PROTO_VERSION` (uint16) = **1**. Jede inkompatible Änderung erhöht sie.
- Lobby-Metadaten (Steam):
  - `nl_proto` = Protokollversion
  - `nl_mod` = NIGHTLINK-Version (SemVer)
  - `nl_game` = Exe-Dateiversion des Hosts, z. B. `3.0.88.46235`
  - `nl_mode` = `freeroam` | `story`
  - `nl_pvp` = `0` | `1`
  - `nl_gore` = `0` | `1` (Ultra-Gore, Host-Regel, live änderbar)
  - `nl_max` = maximale Spielerzahl
- Beitritt nur, wenn `nl_proto`, `nl_mod` (Major.Minor) und `nl_game` gleich sind. Sonst Meldung mit beiden Versionen.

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
| 0x01 | HELLO | rel | C→H | proto, modVersion, gameVersion, steamId, Anzeigename |
| 0x02 | WELCOME | rel | H→C | Spieler-Slot, Lobby-Einstellungen, Rechte, Weltzustand (Zeit, Wetter) |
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

## Tickrate & Interpolation
- Senden: 20 Hz (Snapshots), Fahrzeuge 30 Hz.
- Empfang: Puffer 100 ms, Interpolation zwischen den beiden umgebenden Snapshots. Extrapolation max. 250 ms. Snap bei > 15 m Abweichung.
- Delta: Feldmaske (uint16) gegenüber dem vom Empfänger bestätigten Snapshot (`ack`).
