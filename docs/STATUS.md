# NIGHTLINK – Status

> Wird nach jeder Phase aktualisiert. Legende: ✅ fertig · 🧪 fertig, ungetestet · 🔄 in Arbeit · ⏳ offen · ⛔ blockiert

## Phasen
| Phase | Inhalt | Status |
|---|---|---|
| 0 | Analyse & Plan | ✅ fertig, **wartet auf deine Freigabe** |
| 1 | Launcher-HTML-Prototyp | ⏳ |
| 2 | Launcher fertig (.exe) | ⏳ |
| 3 | Mod-Menü Singleplayer | ⏳ |
| 4 | netbridge + Lobby | ⏳ |
| 5 | Free-Roam-Sync | ⏳ |
| 6 | Story-Koop (experimentell) | ⏳ |
| 7 | Feinschliff | ⏳ |

## Phase 0 – Ergebnisse
- ✅ Versionen geprüft: Spiel **Patch 2.5** (Exe 3.0.88.46235, Hotfix 2.500.200), RED4ext 1.31.1, CET 1.38.1, redscript 1.0.2, Codeware 1.21.6, ArchiveXL 1.28.13, TweakXL 1.12.2, Steamworks SDK 1.65 → `docs/ARCHITECTURE.md` §1
- ✅ Lizenzen geprüft → `docs/ARCHITECTURE.md` §6, `CREDITS.md`
- ✅ Design-Referenzen ausgewertet → `docs/DESIGN.md`
- ✅ Funktionskatalog mit Machbarkeit (67 Funktionen) → `docs/MENU_FEATURES.md`
- ✅ Protokoll-Entwurf → `shared/PROTOCOL.md`
- ✅ Abhängigkeits-Manifest (Entwurf) → `installer/dependencies.json`

## Offene Entscheidungen (brauchen dein OK)
1. Eigene Sync-Logik statt CyberpunkMP (Lizenz verbietet Konkurrenzprodukte)
2. netbridge in C# + Steamworks.NET statt C++ (Repo ist öffentlich, SDK darf nicht ins Repo)
3. Insert-Hotkey über Codeware-Callback statt eigenem RED4ext-Input-Hook
4. Xbox-Version: nur erkennen + Hinweis (RED4ext unterstützt sie nicht)
5. Lizenz für NIGHTLINK (Vorschlag MIT) und ob das Repo öffentlich bleibt

## Nicht verifiziert (wird in Phase 2/3 am echten Spiel geprüft)
- Exe-Build-Nummer nach Hotfix 2.500.200
- Erkennungsmerkmal für Phantom Liberty (`archive\pc\ep1\` vs. `r6\cache\tweakdb_ep1.bin`)
- Asset-Dateinamen der Framework-Releases (`installer/dependencies.json`)
- Ob Steam zwei Apps gleichzeitig (Spiel 1091500 + netbridge 480) problemlos zulässt (Phase 4, erster Test)

## Bekannte Bugs
- keine (noch kein Code)
