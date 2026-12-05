# launcher
- `ui/`: Oberfläche (HTML/CSS/TypeScript). Build: `npm run check` erzeugt `ui/dist/index.html`.
- `NightlinkLauncher/`: C#-Host (.NET 8, WinForms + WebView2). Die Oberfläche und `installer/dependencies.json` sind eingebettet.

Lokal bauen (Windows): `dotnet publish launcher/NightlinkLauncher/NightlinkLauncher.csproj -c Release -o out` erzeugt `out/NIGHTLINK.exe`.
Mit `NIGHTLINK_DEV=1` gestartet, sind die WebView2-DevTools (F12) und das Kontextmenü aktiv.
Mit `NIGHTLINK_HOME=<Ordner>` nutzt der Launcher einen anderen Datenordner als `%LOCALAPPDATA%NIGHTLINK` (Logs, Backups, Installationsprotokolle, Download-Cache). Gedacht für Tests mit einem Test-Spielordner, ohne echte Nutzerdaten zu berühren.

## Installer (v0.2)
- `Installer.cs`: Download aus GitHub-Releases mit SHA-256-Prüfung, Backup vor jeder Änderung, Deinstallieren, Backup wiederherstellen, CET-Overlay-Taste
- `GameLauncher.cs`: Solo-Start (Steam-URI bzw. Exe direkt), wartet auf den Spielprozess
- Daten: `backups<zeit>` (backup.json + files), `games<id>state.json` (was NIGHTLINK installiert hat) + `originals` (überschriebene fremde Dateien), `downloads<sha256>.zip`
