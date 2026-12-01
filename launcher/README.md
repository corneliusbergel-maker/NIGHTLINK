# launcher
- `ui/`: Oberfläche (HTML/CSS/TypeScript). Build: `npm run check` erzeugt `ui/dist/index.html`.
- `NightlinkLauncher/`: C#-Host (.NET 8, WinForms + WebView2). Die Oberfläche und `installer/dependencies.json` sind eingebettet.

Lokal bauen (Windows): `dotnet publish launcher/NightlinkLauncher/NightlinkLauncher.csproj -c Release -o out` erzeugt `out/NIGHTLINK.exe`.
Mit `NIGHTLINK_DEV=1` gestartet, sind die WebView2-DevTools (F12) und das Kontextmenü aktiv.
