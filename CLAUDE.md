# CLAUDE.md – Projekt NIGHTLINK

Verbindlicher Auftrag: `docs/MASTER_PROMPT.md`. Abweichungen sind in `docs/ARCHITECTURE.md` (ENTSCHEIDUNG 1–3) begründet und gelten erst nach Freigabe durch den Nutzer.

## Arbeitsweise
- Strikt in Phasen arbeiten (siehe `docs/STATUS.md`). Nach jeder Phase: bauen, Testanleitung für Windows geben, auf Feedback (Logs/Screenshots) warten.
- `docs/STATUS.md` nach jeder Änderung aktuell halten.
- UI-Texte auf Deutsch. Code sauber kommentiert.
- Jede Komponente loggt ausführlich nach `NIGHTLINK/logs/`.
- Keine Platzhalter, die nur so tun als ob. Grenzen ehrlich benennen.

## Harte Regeln
- **Kein Code aus tiltedphoques/CyberpunkMP** außer den MIT-Teilen (`code/assets/redscript/Plugins`, `EmotySystem`, `JobSystem`). Lizenz §1.2 verbietet Konkurrenzprodukte, auch Analyse zu diesem Zweck.
- Kein Code aus Mods ohne offene Lizenz (AMM, Native Settings UI, Simple Menu): nur Ideen/Spiel-APIs.
- Kein CET-Quellcode kopieren (GPL). Nur die CET-API nutzen.
- Keine CDPR-Assets im Launcher. Keine Crack-/DRM-/Besitzprüfungs-Umgehung.
- Steamworks-SDK-Header nie ins (öffentliche) Repo.
- Jede Übernahme in `CREDITS.md` eintragen.
- redscript-Code für Compiler **1.0** schreiben.

## Zielversionen (Stand 2026-12-01)
Kompatibilitätsprofile in `installer/dependencies.json` (2.5 stable, 2.31 experimental, ältere geplant). Code nur mit APIs schreiben, die in allen Profilen existieren (sonst Feature-Flag).
Spiel Patch 2.5 (Exe 3.0.88.46235) · RED4ext 1.31.1 · CET 1.38.1 · redscript 1.0.2 · Codeware 1.21.6 · ArchiveXL 1.28.13 · TweakXL 1.12.2 · Steamworks SDK 1.65 / Steamworks.NET 2025.165.0
