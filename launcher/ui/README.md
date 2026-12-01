# NIGHTLINK Launcher – UI (WebView2)

HTML/CSS/TypeScript-Oberfläche des Launchers. Der Build erzeugt **eine einzige, selbstständige Datei** `dist/index.html`. Sie enthält Schriften, CSS und JS und lädt nichts aus dem Internet.
- **Phase 1:** klickbarer Prototyp mit simulierten Daten (`src/mock.ts`)
- **Phase 2:** wird vom C#-Host als eingebettete Ressource in WebView2 geladen. Dann ersetzt eine `WebViewBridge` die `MockBridge`, mit derselben Schnittstelle `src/bridge.ts`.

## Prototyp ansehen
`dist/index.html` per Doppelklick in **Microsoft Edge** oder Chrome öffnen. WebView2 nutzt dieselbe Engine wie Edge.

- **Szenarien:** über den Schalter „◆ PROTOTYP“ oben rechts, oder per URL `index.html?scenario=nosteam`. Verfügbar sind `standard`, `ready`, `nosteam`, `nogame`, `notfound`, `xbox`, `patch`.
- **Fenstergröße:** Unter 1280 × 760 wird die Oberfläche proportional verkleinert.

## Bauen
```bash
npm install
npm run check      # Typprüfung (tsc) + Build (esbuild) → dist/index.html
```

## Aufbau
| Datei | Inhalt |
|---|---|
| `styles/tokens.css` | Design-Tokens aus `docs/DESIGN.md` |
| `styles/base.css` | App-Rahmen: Titelleiste, Navigation, Statusleiste |
| `styles/components.css` | Buttons, Panels, Chips, Schalter, Regler, Tabellen, Konsole, Toasts |
| `styles/effects.css` | Glitch, Scanlines, Bildschirmwechsel, „Effekte reduzieren“ |
| `styles/screens.css` | Boot, Spiel, Mods, Lobby, Start, System |
| `src/bridge.ts` | Schnittstelle UI ↔ C#-Host (Vertrag für Phase 2) |
| `src/mock.ts` | Simulierte Daten und Szenarien |
| `src/screens/*.ts` | Die sechs Screens |
| `vendor/augmented-ui.min.css` | augmented-ui 2.0.0 (BSD-2-Clause) |
