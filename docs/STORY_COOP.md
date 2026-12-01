# Story-Koop – Bauplan (Phase 6)

> Stand: 2026-12-01 · Status: **Konzept**, noch nicht umgesetzt.
> Voraussetzungen: Phase 3 (Mod-Menü/Spiel-Plugin), Phase 4 (netbridge, Lobby), Phase 5 (Free-Roam-Sync: Spieler, Fahrzeuge, NPC-Grundlagen).

## 1. Ehrliche Ausgangslage

Der Nutzerwunsch lautet: die **gesamte Story im Koop reibungslos** spielen. Das ist als Zusage **nicht erreichbar**.
- **Singleplayer-Engine:** Cyberpunk 2077 ist dafür gebaut. Quests (Quest-Graphen), Dialoge (Choice-Hubs), Zwischensequenzen (Scene-System) und Telefonate hängen an genau einem Spieler-Charakter.
- **Kein Vorbild:** Keine bekannte Mod hat vollständigen Story-Koop erreicht. CyberpunkMP synchronisiert nur Free Roam.
- **Unterschiedlicher Aufwand je Quest:** Jede Quest nutzt andere Spielsysteme, etwa Verfolgungsjagden, Braindances, Netrunning, Sequenzen mit Szenen-Kamera oder Mehrfach-Enden. Reibungslos wird es nur dort, wo eine Quest einzeln getestet und angepasst wurde.

**Realistisches Ziel:** „Gäste begleiten den Host durch seine Story“. Kämpfe, Fahrten und offene Abschnitte spielen alle gemeinsam. Bei Dialogen und Zwischensequenzen schauen die Gäste zu, und bei Entscheidungen stimmen alle ab. Die Qualität steigt Quest für Quest mit Tests. Eine Liste hält fest, welche Quest wie gut läuft (§6).

## 2. Grundmodell: Gäste im Spiel des Hosts

| Thema | Regel |
|---|---|
| Spielstand | Nur der **Spielstand des Hosts** zählt. Gäste laden ihren eigenen Charakter, ihr Story-Fortschritt wird **nicht** verändert. |
| Speichern bei Gästen | Während einer Story-Sitzung **gesperrt**. Damit kann der Story-Stand des Hosts nie in den Spielstand eines Gastes geraten (Codeware `Session/BeforeSave` + Speichermenü deaktivieren). |
| Belohnungen | XP, Eddies und Items aus Host-Quests bekommen Gäste optional als „Koop-Belohnung“ in ihren eigenen Spielstand. Host-Einstellung, Standard aus, damit kein Spielstand „kaputt-gelevelt“ wird. |
| Version | Alle Spieler brauchen denselben Patch und dieselben DLCs (Phantom Liberty, wenn der Host PL-Inhalte spielt). Kein Versions-Mix (siehe ARCHITECTURE §3.8). |
| Besitz | Jeder Spieler braucht sein eigenes, legal erworbenes Spiel. Es gibt keinerlei Umgehung. |

## 3. Bausteine und technischer Ansatz

| # | Baustein | Ansatz | Machbarkeit |
|---|---|---|---|
| 1 | **Quest-Fortschritt anzeigen** | Host liest aktive Quest, Ziele und Journal (`JournalManager`, Codeware `GetEntries`) und schickt sie als `QUEST_STATE`. Gäste sehen ein **eigenes NIGHTLINK-Journal** (ink-Overlay), nicht ihr Spieljournal. | 🟡 machbar |
| 2 | **Quest-Facts spiegeln** | Nur für Welt-Zustände, die Gäste sehen müssen (Türen offen, NPC anwesend, Gebiet freigeschaltet). Host sendet ausgewählte Facts (`QUEST_FACT`), Gäste setzen sie **nur in der laufenden Sitzung**. Eine Whitelist je Quest verhindert, dass fremde Quests beim Gast starten. | 🟠 experimentell, pro Quest |
| 3 | **Wegpunkte/Ziele** | Quest-Marker des Hosts werden bei Gästen als NIGHTLINK-Mappins gesetzt (Codeware `MappinSystem`). | ✅ machbar |
| 4 | **Dialoge** | Host spricht. Gäste bekommen Untertitel und Sprecher als Overlay und stehen als Zuschauer in der Nähe. | 🟡 machbar |
| 5 | **Entscheidungen (Abstimmung)** | Host liest die Antwortoptionen des Choice-Hubs und schickt sie an alle. Gäste stimmen im Overlay ab (Timer 15 s, Host sieht die Stimmen). Der Host entscheidet, Abstimmung als Hilfe. Lobby-Option: „Host entscheidet allein“. | 🟡 machbar |
| 6 | **Zwischensequenzen/Szenen** | Host spielt die Szene. Gäste: Variante A **Zuschauer-Kamera** (Host sendet Kamera-Position/Blickrichtung mit 30 Hz, Gast-Kamera folgt). Variante B Schwarzblende + Text „Host in Zwischensequenz“. Nach der Szene **Teleport zum Host**. | 🟠 A experimentell, B sicher |
| 7 | **Kämpfe** | Host ist Autorität über Gegner im Umkreis (Spawn, Position, Gesundheit, Tod). Gäste sehen Gegner als synchronisierte Puppets, Treffer von Gästen gehen an den Host. Baut auf der NPC-Sync aus Phase 5 auf. | 🟠 aufwendig |
| 8 | **Fahrzeuge in Quests** | Host fährt, Gäste sitzen als Beifahrer (Sitz-Sync aus Phase 5) und können aus dem Auto schießen. Skriptgesteuerte Verfolgungen laufen nur beim Host, Gäste sind Mitfahrer. | 🟡 machbar |
| 9 | **Telefonate, Holo-Anrufe, SMS** | Nur beim Host. Gäste bekommen Untertitel und Text-Kopie. | ✅ machbar |
| 10 | **Gesperrte Bereiche, Aufzüge, Türen** | Gäste werden **mit** dem Host teleportiert (Aufzug, Tür, Ladezone). Zustand der Tür vom Host. | 🟡 machbar |
| 11 | **Schnellreise, Schlafen, Zeitsprünge** | Vom Host ausgelöst. Gäste werden mitgenommen (Teleport + Zeit-Sync). | ✅ machbar |
| 12 | **Tod des Hosts / Neuladen** | Host lädt einen Checkpoint. Gäste werden zur neuen Position teleportiert, Gegner werden neu synchronisiert. | 🟡 machbar |
| 13 | **Braindance, Netrunning-Sequenzen, Minispiele** | Nur Host. Gäste sehen die Zuschauer-Kamera oder warten mit Anzeige. | 🟠 nur Zuschauer |
| 14 | **Romanzen, Ende, Abspann** | Nur Host, Gäste als Zuschauer. | Zuschauer |

## 4. Was Gäste nie können (Grenzen)

- Eigene Dialogoptionen auswählen, die die Story ändern (nur abstimmen)
- Quests im eigenen Spielstand abschließen
- Szenen aus eigener Perspektive erleben (V ist immer der Host-Charakter)
- In einer anderen Spielversion oder ohne die vom Host gespielten DLCs teilnehmen

## 5. Umsetzung in Stufen

| Stufe | Inhalt | Ergebnis |
|---|---|---|
| **6a „Begleiten“** | Speichersperre für Gäste, Quest-Anzeige (1), Marker (3), Untertitel (4, 9), Teleport nach Szenen/Ladezonen (6B, 10, 11, 12) | Ganze Story **begleitbar**, Kämpfe noch ohne gemeinsame Gegner |
| **6b „Gemeinsam kämpfen“** | Gegner-Sync im Host-Umkreis (7), Quest-Fahrzeuge (8) | Kämpfe gemeinsam |
| **6c „Mitentscheiden“** | Abstimmung bei Entscheidungen (5) | Gruppe stimmt mit ab |
| **6d „Kino“** | Zuschauer-Kamera in Szenen (6A), Braindance-Zuschauer (13) | Zwischensequenzen gemeinsam ansehen |
| **6e „Quest-Feinschliff“** | Quest für Quest testen, Fact-Whitelist und Sonderfälle je Quest (2) | Liste in §6 füllt sich mit „gut spielbar“ |

## 6. Quest-Testliste (wird während Phase 6 gefüllt)

Bewertung je Quest: **A** gemeinsam gut spielbar · **B** spielbar mit Teleports/Zuschauer-Stellen · **C** nur Host, Gäste warten · **–** ungetestet

| Bereich | Status |
|---|---|
| Prolog (Lebenswege, „The Heist“) | – |
| Akt 2 – Hauptquests | – |
| Akt 2 – Nebenaufträge / Fixer-Gigs | – |
| Akt 3 – Enden | – |
| Phantom Liberty – Hauptquests | – |
| Phantom Liberty – Gigs / Dogtown | – |

Jede getestete Quest bekommt eine Zeile mit Patch, Datum, Bewertung und bekannten Problemen.

## 7. Netzwerk (Ergänzung zu `shared/PROTOCOL.md`)

| ID | Name | Inhalt |
|---|---|---|
| 0x70 | QUEST_FACT | Fact-Hash, Wert (nur Whitelist) |
| 0x71 | QUEST_STATE | aktive Quest, Ziele, Journal-Auszug |
| 0x72 | SCENE_STATE | Szene läuft/endet, Modus (Zuschauer/Schwarzblende), Ziel-Teleport |
| 0x73 | SCENE_CAMERA | Kamera-Position + Rotation + FOV (30 Hz, unzuverlässig) |
| 0x74 | DIALOG_LINE | Sprecher, Untertitel |
| 0x75 | CHOICE_OPEN / 0x76 CHOICE_VOTE / 0x77 CHOICE_RESULT | Abstimmung |
| 0x78 | TRAVEL | Schnellreise/Ladezone/Neuladen → Ziel für alle |

## 8. Aufwand (ehrlich)

Story-Koop ist der größte Teil des Projekts.
- **Stufe 6a:** realistisch in einigen Arbeitssitzungen nach Phase 5.
- **Stufen 6b bis 6e:** viele Iterationen mit Spieltests auf deinem PC (Logs, Videos), über Wochen bis Monate.
- **„Reibungslos“** entsteht Quest für Quest, nicht in einem Schritt.
