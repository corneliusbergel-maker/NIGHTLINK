# NIGHTLINK // ICE-BREAKER – Funktionskatalog

> Stand: Phase 0. Für jede der 67 Funktionen: Scope, Host-Pflicht, geplanter technischer Ansatz und Machbarkeit.
> **Legende Machbarkeit:**
> - ✅ bekannte, dokumentierte API
> - 🟡 machbar, Detail wird in Phase 3 im Spiel verifiziert
> - 🟠 experimentell, ggf. eingeschränkt
> - 🌐 braucht Netzwerk (Phase 5)
>
> **Scope:** SELBST / ZIEL (Ziel-Spieler) / ALLE. **Host:** ja = nur Host oder per Host-Freigabe.

Jede Funktion wird ein Modul `cet-mod/features/<kategorie>/<id>.lua` mit dieser Schnittstelle:
```lua
return {
  id = "player.godmode", name = "Gottmodus", category = "player",
  scope = "SELF", requiresHost = false, kind = "toggle",   -- toggle | action | slider | list
  tooltip = "Du nimmst keinen Schaden.",
  onEnable = function(ctx) end, onDisable = function(ctx) end,
  onTick = function(ctx, dt) end,          -- optional
  netSync = nil,                           -- optional: {event="...", apply=function(ctx, payload) end}
}
```

## 1. Spieler (V)
| # | Funktion | Scope | Host | Ansatz | |
|---|---|---|---|---|---|
| 1 | Gottmodus | SELBST | – | `GodModeSystem:AddGodMode(playerID, gameGodModeType.Invulnerable, "NIGHTLINK")` / `ClearGodMode` | ✅ |
| 2 | Unendlich Ausdauer | SELBST | – | `onTick`: StatPool `Stamina` per `StatPoolsSystem:RequestSettingStatPoolValue` auf 100 % | ✅ |
| 3 | Unendlich RAM | SELBST | – | `onTick`: StatPool `Memory` auf Maximum | ✅ |
| 4 | Sofort volle Heilung | SELBST | – | StatPool `Health` auf 100 % + Statuseffekte Blutung/Brand entfernen | ✅ |
| 5 | Super-Sprung (Regler) | SELBST | – | Sprunghöhe über Locomotion-Daten in der TweakDB (`TweakDB:SetFlat`). Der genaue Flat wird in Phase 3 ermittelt (Fallback: vertikaler Impuls beim Absprung). | 🟡 |
| 6 | Laufgeschwindigkeit (Regler) | SELBST | – | StatModifier `MaxSpeed` (Multiplier) über `RPGManager.CreateStatModifier` + `StatsSystem:AddModifier` | ✅ |
| 7 | Noclip / Flug | SELBST | – | Bewegungseingaben abfangen, Spieler pro Frame per `TeleportationFacility` entlang der Kamerarichtung bewegen, Godmode solange aktiv | ✅ |
| 8 | Unsichtbar für NPCs | SELBST | – | Spieler aus der NPC-Wahrnehmung nehmen (Statuseffekt/Sichtbarkeits-Flag). Genaue Methode wird in Phase 3 getestet. | 🟡 |
| 9 | Fahndungslevel löschen | SELBST | – | `PreventionSystem`: Heat auf Stufe 0 | 🟡 |
| 10 | Nie gesucht | SELBST | – | `PreventionSystem` deaktivieren (`TogglePreventionSystem`-Request, den auch Quests nutzen) | 🟡 |
| 11 | Level / Street Cred setzen | SELBST | – | `PlayerDevelopmentData:SetLevel(gamedataProficiencyType.Level / StreetCred, wert, …)` | ✅ |
| 12 | Attribut-/Perk-Punkte | SELBST | – | `PlayerDevelopmentData:AddDevelopmentPoints(n, gamedataDevelopmentPointType.Attribute / Primary)` | ✅ |
| 13 | Eddies hinzufügen | SELBST | – | `TransactionSystem:GiveItem(player, ItemID.FromTDBID("Items.money"), betrag)` | ✅ |
| 14 | Kein Fallschaden | SELBST | – | Fallschaden-Stat bzw. kurzfristiger Godmode beim Fallen (Locomotion-Status „Fall“) | 🟡 |

## 2. Fahrzeuge
| # | Funktion | Scope | Host | Ansatz | |
|---|---|---|---|---|---|
| 15 | Fahrzeug spawnen (Liste) | SELBST | – | Liste aus `TweakDB:GetRecords("gamedataVehicle_Record")`, gruppiert nach `Manufacturer()`, Suche. Spawn mit Codeware `DynamicEntitySystem:CreateEntity(spec)` (recordID, Tag `NIGHTLINK`). Im MP: Host spawnt für alle (🌐). | ✅ |
| 16 | Fahrzeug für Ziel-Spieler | ZIEL | ja | wie 15, Position des Ziels | 🌐 |
| 17 | Reparieren | SELBST | – | `VehicleComponent`-Reparatur + Zerstörungsgitter/Glas zurücksetzen | 🟡 |
| 18 | Umdrehen / aufrichten | SELBST | – | Teleport auf dieselbe Position, Orientierung nur mit Yaw | ✅ |
| 19 | Nitro-Boost (Taste) | SELBST | – | Linearer Impuls in Fahrtrichtung über die Fahrzeugphysik. Methode wird in Phase 3 geprüft. | 🟡 |
| 20 | Höchstgeschwindigkeit × | SELBST | – | TweakDB-Flats der Fahrzeug-Antriebsdaten, gilt nach Neu-Spawn | 🟡 |
| 21 | Unzerstörbar | SELBST | – | GodMode auf der Fahrzeug-EntityID | ✅ |
| 22 | Farbe ändern | SELBST | – | Fahrzeug-Lackierung (seit 2.2 gibt es spieleigene Fahrzeug-Farbanpassung). Die API wird in Phase 3 gesucht. | 🟠 |
| 23 | Fliegendes Auto (Hover) | SELBST | – | Pro Tick Gegenkraft/Positionskorrektur. Wird sich „schwebend“, nicht wie ein echtes Flugzeug anfühlen. | 🟠 |
| 24 | Fahrzeuge im Umkreis entfernen | SELBST/ALLE | ja (MP) | Codeware Spatial Query/TargetingSystem → Fahrzeuge (nicht das eigene) despawnen | 🟡 |
| 25 | Fahrzeug zu dir rufen | SELBST | – | Spieleigene Funktion „Fahrzeug rufen“ (`VehicleSystem`) bzw. Teleport des eigenen Fahrzeugs | ✅ |
| 26 | Lobby-Fahrzeuge aufräumen | ALLE | ja | `DynamicEntitySystem:DeleteTagged("NIGHTLINK_VEH")` auf allen Clients | 🌐 |

## 3. Waffen & Kampf
| # | Funktion | Scope | Host | Ansatz | |
|---|---|---|---|---|---|
| 27 | Waffe erhalten (Liste) | SELBST | – | `gamedataWeaponItem_Record`-Liste mit Suche, Ikonische über Tag `IconicWeapon`. `TransactionSystem:GiveItem` | ✅ |
| 28 | Unendlich Munition | SELBST | – | `onTick`: Munitionstyp der aktiven Waffe nachfüllen | ✅ |
| 29 | Kein Nachladen | SELBST | – | Magazin der aktiven Waffe pro Tick auffüllen | 🟡 |
| 30 | One-Hit-Kill | SELBST | – | redscript `@wrapMethod` im Schadens-Pipeline-Hook: Schaden vom Spieler → tödlich | ✅ |
| 31 | Explosive Munition | SELBST | – | Bei Treffer Explosions-Attack (`Attacks.*`-Record) an der Trefferposition | 🟡 |
| 32 | Schadens-Multiplikator | SELBST | – | gleicher Hook wie 30, Faktor | ✅ |
| 33 | Gegner im Umkreis ausschalten | SELBST | – | Spatial Query → feindliche NPCs → `Kill(player)` | ✅ |
| 34 | Waffe an Ziel-Spieler | ZIEL | ja | Event an Ziel, dort `GiveItem` | 🌐 |

## 4. Teleport
| # | Funktion | Scope | Host | Ansatz | |
|---|---|---|---|---|---|
| 35 | Zum Wegpunkt | SELBST | – | Eigenen Wegpunkt aus dem `MappinSystem` lesen, Höhe per Raycast bestimmen, `TeleportationFacility:Teleport` | ✅ |
| 36 | Zu Spieler X | SELBST | – | Position aus dem letzten Snapshot | 🌐 |
| 37 | Spieler X holen | ZIEL | ja/Erlaubnis | Event → Ziel bestätigt → teleportiert sich | 🌐 |
| 38 | Alle holen | ALLE | ja | wie 37 für alle | 🌐 |
| 39 | Gespeicherte Orte | SELBST | – | JSON in CET-Mod-Ordner (`io` ist dort erlaubt), Name/Position/Yaw | ✅ |
| 40 | Bekannte Orte | SELBST | – | Liste von Koordinaten. **Werte werden in Phase 3 im Spiel gemessen** (Debug-Funktion „Position kopieren“). Ich erfinde keine Koordinaten. | ✅ |

## 5. Welt
| # | Funktion | Scope | Host | Ansatz | |
|---|---|---|---|---|---|
| 41 | Uhrzeit setzen | ALLE (MP) | ja | `TimeSystem:SetGameTimeBySeconds`, im MP vom Host verteilt | ✅ |
| 42 | Zeit einfrieren | ALLE (MP) | ja | Zeit pro Tick auf festen Wert halten | ✅ |
| 43 | Wetter setzen | ALLE (MP) | ja | Codeware `WeatherSystem:SetWeather(id, blend, prio)`. IDs: `24h_weather_sunny`, `_light_clouds`, `_cloudy`, `_heavy_clouds`, `_fog`, `_rain`, `_toxic_rain`, `_pollution`, `_sandstorm`. „Sturm“ = stärkste Regen-Variante (das Spiel hat kein eigenes Sturm-Wetter). Die Liste wird in Phase 3 gegen die Spieldaten geprüft. | ✅ |
| 44 | Zeitlupe | SELBST (SP) / ALLE (MP) | ja (MP) | `TimeSystem:SetTimeDilation("NIGHTLINK", faktor)`. Im MP nur für alle gleichzeitig sinnvoll. | ✅ |
| 45 | Menschenmengen-Dichte | SELBST | – | Spieleinstellung Crowd-Dichte über `SettingsSystem` (nur die Stufen, die das Spiel anbietet) | 🟡 |
| 46 | Verkehrsdichte | SELBST | – | analog über die Traffic-Einstellung bzw. Population-Spawner (Codeware) | 🟡 |
| 47 | NPC spawnen | ALLE (MP) | ja | `DynamicEntitySystem` mit `Character.*`-Record, Freund/Feind über Attitude-Gruppe | ✅ |
| 48 | Gang-Krieg | ALLE (MP) | ja | zwei Gruppen mit verfeindeten Attitude-Gruppen spawnen | 🟡 |
| 49 | NCPD-Gegenangriff aus/an | ALLE (MP) | ja | `PreventionSystem` an/aus (wie 10) | 🟡 |

## 6. Lobby / Party
| # | Funktion | Scope | Host | Ansatz | |
|---|---|---|---|---|---|
| 50 | Spielerliste (Ping, Rolle, Rechte) | – | – | Daten von netbridge über die Pipe | 🌐 |
| 51 | Rechte vergeben | – | ja | Rechte-Tabelle beim Host, wird an alle verteilt | 🌐 |
| 52 | Kicken | – | ja | netbridge: P2P-Session schließen + Lobby-Metadaten-Bann | 🌐 |
| 53 | PvP an/aus | ALLE | ja | Lobby-Einstellung, Puppets ignorieren Treffer, wenn aus | 🌐 |
| 53b | **Ultra-Gore an/aus** | ALLE | ja | Lobby-Regel wie PvP (Host schaltet live um, `nl_gore`). Jeder Spieler kann es für sich ausblenden. Umsetzung siehe `docs/ARCHITECTURE.md` §3.7. Im Singleplayer als SELBST-Schalter unter „Welt“ nutzbar. | 🟡 |
| 54 | Party-Wegpunkt | ALLE | ja/Recht | Custom-Mappin bei allen | 🌐 |
| 55 | Sammelpunkt-Signal | ALLE | Recht | Mappin + Ping-Sound (Spiel-Sound-Event) | 🌐 |
| 56 | Emotes / Chat-Pings | ALLE | – | vordefinierte Pings („Hier her“, „Gefahr“, „Warte“) als Event. Emotes: Ideen aus den MIT-lizenzierten CyberpunkMP-Emotes (Credit). | 🌐 |

## 7. Fun & Minispiele
| # | Funktion | Scope | Host | Ansatz | |
|---|---|---|---|---|---|
| 57 | Rennen erstellen | ALLE | ja | Checkpoints = Positionen + Mappins + Radius-Trigger, Countdown, Zeiten beim Host, Rangliste | 🌐 |
| 58 | Last-Man-Standing | ALLE | ja | Zonen-Radius, PvP an, Tod = Zuschauer | 🌐 🟠 |
| 59 | Fangen | ALLE | ja | „Fänger“-Rolle, Berührung = Distanz < 2 m | 🌐 |
| 60 | Mondgravitation | SELBST (SP) / ALLE (MP) | ja (MP) | Gravitations-/Fall-Parameter der Locomotion (TweakDB). Wird in Phase 3 ermittelt. | 🟠 |
| 61 | Ragdoll-Knopf | SELBST | – | **Einschränkung:** V hat außerhalb des Todes kein Ragdoll. Umsetzung als Niederschlag-/Stolper-Statuseffekt. Echter Ragdoll ist nur für NPCs möglich. | 🟠 |
| 62 | Feuerwerk / Explosionsshow | SELBST/ALLE | ja (MP) | Serie von Explosions-Effekten (ohne Schaden-Flag, sofern möglich) an Positionen | 🟡 |

## 8. Einstellungen
| # | Funktion | Ansatz | |
|---|---|---|---|
| 63 | Theme-Farbe (Gelb/Cyan/Rot) | Akzentfarbe im Menü | ✅ |
| 64 | Skalierung & Position | ink-Root-Scale/Translation, gespeichert | ✅ |
| 65 | Tastenbelegung | Menü-Taste (Standard Insert), Nitro-Taste, Noclip-Taste. Gespeichert in `settings.json` | ✅ |
| 66 | Sound-Effekte an/aus | Flag | ✅ |
| 67 | Alle Cheats zurücksetzen | `onDisable` aller aktiven Module in umgekehrter Reihenfolge | ✅ |

## Zusammenfassung
- **Nachtrag 2026-12-01:** 53b „Ultra-Gore an/aus“ (Nutzerwunsch), damit 68 Funktionen.
- **Versions-Mix (gemischte Spielversionen):** Spawn-Listen (15, 16, 27, 34, 47, 48) zeigen in gemischten Lobbys nur Inhalte, die alle Spieler haben. Funktionen, die es erst in neueren Patches gibt (z. B. 22 Fahrzeugfarbe ab 2.2), sind dann für alle gesperrt. Siehe `docs/ARCHITECTURE.md` §3.8.
- **Ohne Netzwerk (Phase 3):** 51 Funktionen (alle außer 16, 26, 34, 36–38, 50–59). Davon 31 ✅, 16 🟡, 4 🟠.
- **Mit Netzwerk (Phase 5):** 16 Funktionen. Dazu kommen die SP-Funktionen, die im MP Host-gesteuert werden (41–44, 47–49, 60, 62).
- **Story-Modus:** Standardmäßig sind nur SELBST-Funktionen ohne Welt-Einfluss erlaubt (Host kann freigeben).
