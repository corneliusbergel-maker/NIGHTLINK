# UI-Tests (Playwright)

Browser-Tests für die Launcher-Oberfläche (`dist/index.html`). Sie klicken alle Screens und Szenarien durch und melden JS-Fehler (`NO ERRORS` = bestanden).

## Einrichten (einmalig)
```bash
cd launcher/ui
npm install
npm install --no-save playwright
npx playwright install chromium
npm run check          # baut dist/index.html
```

## Ausführen
Alle Skripte nehmen zwei Argumente: Ausgabeordner für Screenshots und Pfad zur `dist/index.html`.

```bash
mkdir -p ../../out/shots
node tests/shoot.cjs     ../../out/shots "$(pwd)/dist/index.html"   # alle Screens + 7 Szenarien
node tests/scan-test.cjs ../../out/shots "$(pwd)/dist/index.html"   # PC-Suche, Pfad-Dialog
node tests/gore-test.cjs ../../out/shots "$(pwd)/dist/index.html"   # Ultra-Gore in der Lobby
node tests/mix-test.cjs  ../../out/shots "$(pwd)/dist/index.html"   # Profil 2.31 + Versions-Mix
node tests/host-test.cjs ../../out/shots "$(pwd)/dist/index.html"   # simuliert den C#-Host (HostBridge/RPC)
node tests/sfx-test.cjs  "$(pwd)/dist/index.html"                   # misst Lautstärke aller UI-Sounds
node tests/showcase.cjs  ../../docs/screenshots "$(pwd)/dist/index.html"  # Screenshots für README (2x)
```

Unter Windows (PowerShell) den Pfad als `"$PWD\dist\index.html"` übergeben.

`host-test.cjs` ersetzt `window.chrome.webview` durch einen Fake mit denselben Nachrichtenformaten wie `launcher/NightlinkLauncher/HostBridge.cs`. Wer das RPC-Format ändert, muss beide Seiten und diesen Test anpassen.
