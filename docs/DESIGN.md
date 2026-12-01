# NIGHTLINK – Design-System

> Stand: Phase 0 · Gilt für Launcher (HTML/CSS in WebView2) und, sinngemäß, das Ingame-Menü (ink).
> **Keine CDPR-Assets.** Alles hier ist eigene Formsprache, nachempfunden. Die Werte sind ein Startpunkt und werden nach deinem Feedback zum Prototyp (Phase 1) feinjustiert.

## 0. Quellenlage (ehrlich)

| Referenz | Zugriff | Was wir daraus ziehen |
|---|---|---|
| Behance Vilimovský, CDPR UI (Teil 2) | nur Suchauszüge (Seite per JS geladen) | Rot als **bewusste Hauptfarbe** des Spiel-UIs (andere Farbschemata „fühlten sich nicht richtig an“) |
| Behance Blumert, Ingame-Ads/Ladebildschirme | Suchauszüge | Zwei Ebenen: Werbung/Diegetik **laut**, Menüs **ruhig**. Im Launcher: ruhige Rahmen, laute Akzente nur im Hero-Bereich. |
| ArtStation Kuźmińska | Berichte über ihre Posts | Icons: dünne Striche, eckig, modular → **eigene** Icons in diesem Stil |
| GDC 2023 „UI in Cyberpunk 2077“ (A. Antonik) | Folien-Zusammenfassung | UI-Budget wurde vor allem durch **Fonts** gesprengt → max. 3 Schriftfamilien, WOFF2, Rahmen als CSS/SVG statt Bitmaps |
| Interface In Game / UX-Kritik | Suchauszüge | Zu viel Rot macht **Gefahr unsichtbar**, Text zu klein, Glow schadet Lesbarkeit → separate Gefahrenfarbe, Mindestgröße 14 px, Glow nur auf Display-Text |
| SitePoint/jh3y Glitch-Button | Technik aus der bekannten Codepen-Fassung | Clip-Path-Slices + Translate-Jitter, 2 s Loop |
| augmented-ui 2.0.0 (BSD-2) | **Quellcode gelesen** | Syntax und Variablen siehe §6 |
| Codeware-Wiki | Quellcode gelesen | Spiel-Rot in ink: `HDRColor(1.1761, 0.3809, 0.3476)` (HDR > 1.0 = leuchtet) |

Seiten, die die Cloud-Umgebung nicht abrufen konnte (sitepoint.com, chrislemke.github.io, interfaceingame.com, behance.net), stehen als „nicht direkt gelesen“ in diesem Dokument. Alle Zahlen ohne Quellenangabe sind **unsere Festlegungen**.

## 1. Farben (Tokens)

```css
:root {
  /* Flächen */
  --nl-bg:          #0A0A0F;   /* Grund-Schwarz (Master-Prompt) */
  --nl-bg-2:        #0E0E15;   /* leicht abgehoben */
  --nl-panel:       #12121A;   /* Panels (Master-Prompt) */
  --nl-panel-glass: rgba(18, 8, 10, .82);

  /* Akzente */
  --nl-yellow:      #FCEE0A;   /* Primär: Marke, CTA „JACK IN“, Hero */
  --nl-cyan:        #00F0FF;   /* aktiv, ausgewählt, „verfügbar“, Links */
  --nl-red:         #FF5D52;   /* Spiel-UI-Rahmenrot (Salmon), Linien und Rahmen im Ingame-Stil */
  --nl-danger:      #FF003C;   /* NUR Warnung/Fehler/Gefahr, getrennt vom Rahmenrot */
  --nl-ok:          #1EF2A0;   /* Status OK */

  /* Text */
  --nl-text:        #E6E6E6;
  --nl-text-dim:    #8A8F98;
  --nl-text-mute:   #5A5F68;

  /* Linien */
  --nl-line:        rgba(255, 93, 82, .35);   /* Rahmenrot 35 % */
  --nl-line-soft:   rgba(255, 93, 82, .15);
  --nl-line-cyan:   rgba(0, 240, 255, .45);
}
```

**Regeln**
- Gelb = Marke/Hauptaktion (max. **1 gelbe Hauptaktion pro Screen**).
- Cyan = Interaktion/Zustand „an“/Fokus.
- Rahmenrot = Struktur (Linien, Ticks, Labels). **Nie** für Fehler.
- Gefahrenrot `#FF003C` = Fehler, PvP an, Kick, Deinstallieren.
- Theme-Varianten (Menü-Einstellung 63): Primärfarbe wechselt zwischen Gelb, Cyan und Rot (`--nl-accent`).
- Kontrast: Fließtext `#E6E6E6` auf `#0A0A0F` = 16:1. Dim-Text `#8A8F98` nur für Labels (≥ 4.5:1 erfüllt).

## 2. Typografie

| Rolle | Font | Größe/Gewicht | Laufweite | Sonstiges |
|---|---|---|---|---|
| Display (Logo, Screen-Titel) | **Orbitron** 700 / 900 | 56 px | 0.08em | Großbuchstaben, Glow erlaubt |
| H1 | **Rajdhani** 700 | 32 px | 0.06em | Großbuchstaben |
| H2 / Panel-Titel | Rajdhani 600 | 22 px | 0.05em | Großbuchstaben |
| Body | Rajdhani 500 | 16–18 px | 0.02em | **nie unter 14 px** |
| Buttons | Rajdhani 700 | 16 px (groß: 28 px) | 0.12em | Großbuchstaben |
| Labels / technisch | **Share Tech Mono** | 12–13 px | 0.12em | Großbuchstaben, z. B. `SYS://BOOT` |
| Werte / Zahlen | Share Tech Mono | 14–16 px | 0 | `font-variant-numeric: tabular-nums` |

Alle drei Fonts stehen unter der **SIL Open Font License**. Sie werden als WOFF2 lokal eingebettet (Launcher läuft offline), Lizenztexte liegen bei. Rajdhani ist laut Community-Analysen auch die Haupt-UI-Schrift des Spiels, die Wahl passt also. Im Spiel nutzt das ink-Menü die **spieleigenen** Fonts zur Laufzeit.

## 3. Formsprache

- **Abgeschrägte Ecken: immer 45°.**
  - Chips/kleine Buttons: **8 px**
  - Buttons/Listeneinträge: **12 px**
  - Panels: **16 px**
  - Hero-Rahmen / großer CTA: **24 px**
  - Standard: **oben links + unten rechts** abgeschrägt, die anderen Ecken bleiben eckig. Varianten: nur unten rechts (Tabs), Kerbe unten rechts (Haupt-CTA, wie der Glitch-Button).
- **Linien:**
  - Rahmen 1 px (`--nl-line`)
  - Fokus/Auswahl 2 px (`--nl-cyan`)
  - aktiver Listeneintrag: **3 px Balken links** in Akzentfarbe
  - Eck-Ticks: 12 × 2 px an Panel-Ecken
- **Deko (sparsam, max. 2 pro Panel):**
  - Datenstreifen: 4–6 schmale Balken mit 2 px Abstand
  - Barcode: SVG mit 1–3 px Strichen, 24 px hoch
  - Technische Labels in Mono: `SYS://`, `0xA1-NODE`, `NL-SEC 04`, `//STATUS`
  - Laufende Hex-Zahlen in Ecken (Opacity .4)
- **Scanlines:** `repeating-linear-gradient(0deg, rgba(255,255,255,.035) 0 1px, transparent 1px 4px)` als fixed Overlay, `pointer-events: none`.
- **Chromatic Aberration:** nur auf Display-Text: `text-shadow: -1px 0 rgba(255,0,60,.6), 1px 0 rgba(0,240,255,.6)`. Beim Glitch kurz verstärkt (±3 px).
- **Glow:** `filter: drop-shadow(0 0 6px color-mix(in srgb, var(--c) 60%, transparent))` auf einem **Wrapper**, weil Clip-Path `box-shadow` abschneidet.

### Clip-Path-Vorlagen (rein CSS, ohne augmented-ui)
```css
--cut: 16px;
/* TL + BR abgeschrägt */
clip-path: polygon(var(--cut) 0, 100% 0, 100% calc(100% - var(--cut)),
                   calc(100% - var(--cut)) 100%, 0 100%, 0 var(--cut));
/* Haupt-CTA mit Kerbe unten rechts (angelehnt an den Glitch-Button) */
clip-path: polygon(0 0, 100% 0, 100% 100%, 95% 100%, 95% 90%, 85% 90%, 85% 100%, 8% 100%, 0 70%);
```

## 4. Layout-Raster

- **Fenster:** min. 1280 × 760, Standard 1440 × 860, rahmenlos mit eigener Titelleiste (Drag-Bereich 40 px).
- **Grundeinheit 4 px**, Abstands-Skala: 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64.
- **Struktur:**
  - links **Navigationsleiste 248 px** (Screens als vertikale Tabs mit Index `01`–`06`)
  - Inhalt: 12-Spalten-Raster, **24 px Gutter**, 32 px Innenrand
  - unten **Statusleiste 32 px** (Steam, Spiel, Lobby, Version, Uhrzeit)
  - oben **Titelleiste 40 px** (Logo, Systemlabel, Fenster-Buttons)
- Panels haben 24 px Innenabstand, Panel-Titel sitzen auf der Rahmenlinie (Label „schneidet“ die Linie).
- Negativraum: Hero-Bereich (Start-Screen) darf 50 % leer sein, mit eigener abstrakter Stadt-Silhouette in SVG.

## 5. Bewegung

| Element | Dauer | Easing | Detail |
|---|---|---|---|
| Hover (Buttons, Listeneinträge) | **120 ms** | `cubic-bezier(.2,.8,.2,1)` | Farbe/Rahmen → Akzent, `translateX(4px)`, Glow an |
| Hover-Glitch auf CTA | einmalig **300 ms** | `steps(1)` | 4 Clip-Slices + Jitter ±3 % |
| Klick | 80 ms | linear | `scale(.98)`, Flash-Overlay 10 % Weiß |
| Panel öffnen | **220 ms** | `cubic-bezier(.2,.8,.2,1)` | Clip-Wipe links→rechts + Opacity mit `steps(3)` in den ersten 60 ms (Flackern) |
| Screen-Wechsel | 260 ms | gleich | alter Screen 80 ms Glitch-out, neuer Wipe-in, Elemente gestaffelt +40 ms |
| Boot-Logo Glitch | 1.2 s | `steps(1)` | Slices, RGB-Versatz, dann stabil |
| Tippmaschine (Statuszeilen) | 18–30 ms/Zeichen | – | Block-Cursor `▌` blinkt 1 s, `steps(2)` |
| Text-Decode (Werte) | ~400 ms | – | Zufallszeichen → Zielwert, 30 ms Schritte |
| Ladebalken | segmentiert | – | 24–40 Segmente à 6 px + 2 px Lücke, füllen sich in Schritten |
| Dauer-Glitch (Logo, „JACK IN“) | 2 s Loop, sichtbar ~0–60 % | `steps(1)` | nach jh3y-Technik, **nur** auf max. 1 Element gleichzeitig |
| Scanline-Sweep | 6 s Loop | linear | ein heller 2-px-Balken wandert vertikal (Opacity .06) |

`prefers-reduced-motion: reduce` schaltet Glitch, Flackern und Sweep aus, Fades bleiben (120 ms). In den Einstellungen gibt es zusätzlich den Schalter „Effekte reduzieren“.

**Sounds:** eigene, komplett synthetisch erzeugte UI-Sounds (WebAudio, `launcher/ui/src/sound.ts`). Keine Spiel-Sounds, keine fremden Samples.

- **Leitlinie: leise, kurz, weich, nicht nervig.**
  - Signalkette: Tiefpass 6,5 kHz gegen Schärfe, dann Kompressor gegen Spitzen, dazu ein kurzes digitales Echo mit wenig Anteil für den „Cyberpunk-Raum“.
  - Jeder Sound hat eine Mindestpause, damit sich nichts stapelt.
  - Ist das Fenster minimiert oder im Hintergrund, gibt es keine Sounds.
- **Standardlautstärke 35 %**, abgestimmt per Messung (`measureSfx`, Spitze/RMS in dBFS):

| Sound | Wann | Charakter | Spitze bei 35 % |
|---|---|---|---|
| open | Launcher öffnet (Boot) | Synth-Swell mit Filterfahrt, Daten-Chirps, ruhiger Akkord (~1,4 s) | −24 dBFS |
| jack | „JACK IN“ | Aufbau, digitales Stottern, tiefes Einrasten (~1,2 s) | −22 dBFS |
| click | Buttons | weicher Pluck + kurzer Transient | −39 dBFS |
| toggleOn / toggleOff | Schalter | Ton gleitet hoch bzw. runter | −39 / −42 dBFS |
| nav | Screenwechsel | gefilterter Whoosh + Datenblip | −37 dBFS |
| modal | Dialog öffnet | Whoosh nach oben | −37 dBFS |
| confirm | Erfolg | sanfte Quinte | −33 dBFS |
| error | Fehler | tiefes, gedämpftes „dun-dun“ (nicht schrill) | −30 dBFS |
| notify | Hinweis-Toast | Ping mit Echo | −39 dBFS |
| hover / tick / type / slider / glitch | Überfahren, Boot-Zeilen, Tippmaschine, Regler, Boot-Ende | kaum hörbare Ticks | −48 bis −54 dBFS |

- Bei 100 % bleibt alles unter −13 dBFS.
- **Einstellungen:** UI-Sounds an/aus, Hover-Sounds an/aus, Lautstärke, „Probehören“-Buttons.
- **Start-Sound:** Im normalen Browser ist er erst nach dem ersten Klick hörbar (Autoplay-Regel). In WebView2 (Phase 2) wird Autoplay erlaubt, dann erklingt er direkt beim Öffnen.

## 6. augmented-ui (BSD-2, v2.0.0)

- Lokal eingebettet (`launcher/ui/vendor/augmented-ui.min.css` + `LICENSE`).
- Syntax: `data-augmented-ui="tl-clip br-clip border"` (Mixins mit Leerzeichen getrennt, z. B. `tl-clip`, `br-clip-x`, `tr-rect`, `inlay`, `both`).
- **Richtige Variablennamen** (aus dem Quellcode):
  - `--aug-tl1`, `--aug-br1` (Größe, Standard 15 px)
  - `--aug-border-all` (Standard 4 px), `--aug-border-bg`
  - `--aug-inlay-all`, `--aug-inlay-bg`
  - Nicht `--aug-tl`, das wird ignoriert.
- **Achtung:** augmented-ui belegt `::before`/`::after` und setzt `position: relative; isolation: isolate`. Eigene Pseudo-Elemente gehören deshalb auf ein Kind- oder Wrapper-Element.

```html
<section class="panel" data-augmented-ui="tl-clip br-clip border">…</section>
```
```css
.panel { --aug-tl1: 16px; --aug-br1: 16px; --aug-border-all: 1px; --aug-border-bg: var(--nl-line); }
```

## 7. Komponenten

- **Button primär (CTA):** Gelb gefüllt, schwarzer Text, Kerben-Clip, Hover = Glitch-Burst + Cyan-Schatten-Versatz 4 px (`::before`).
- **Button sekundär:** transparent, 1 px Rahmen, Text in Akzentfarbe, Hover = Fläche 10 % Akzent + Balken links.
- **Gefahr-Button:** wie sekundär, aber `--nl-danger`, Bestätigung durch 1 s Gedrückthalten (Füllbalken).
- **Status-Chip:** 8-px-Clip, Mono 12 px, Punkt-LED links (OK grün pulsierend 1.6 s, Fehler rot, Warnung gelb, Prüfung cyan rotierend).
- **Store-Badge:** STEAM / GOG / EPIC / XBOX / SONSTIGE als Mono-Text in Rahmen (keine Store-Logos).
- **Schalter (Toggle):** 40 × 18 px Parallelogramm (Skew −20°), an = Cyan + Glow.
- **Regler:** Track 2 px, Segment-Markierungen alle 10 %, Griff als 10 × 18 px Parallelogramm, Wert in Mono rechts.
- **Liste:** Zeilen 44 px, Index in Mono links (`01`), Hover/Fokus = Balken links + Hintergrund 6 % Akzent.
- **Panel:** `--nl-panel` + 1 px `--nl-line`, Titel auf der Rahmenlinie, Eck-Ticks, optional Barcode rechts oben.
- **Toast:** rechts unten, 360 px, Wipe-in, 5 s.

## 8. Ingame-Menü „NIGHTLINK // ICE-BREAKER“

- Gleiche Struktur wie im Master-Prompt:
  - links Kategorien (8)
  - rechts Funktionsliste mit Schalter/Regler
  - oben Suchfeld + Favoriten-Leiste
  - unten Statuszeile (Lobby · Ping · aktive Cheats)
- **Größe:** 960 × 640 bei 1080p, skalierbar 75–150 %. Position verschiebbar (Einstellung 64).
- **Farben in ink (HDR):**
  - Rahmenrot `HDRColor(1.1761, 0.3809, 0.3476, 1.0)` (Codeware-Beispiel)
  - Cyan ≈ `HDRColor(0.368, 0.964, 1.0, 1.0)`
  - Gelb ≈ `HDRColor(0.988, 0.933, 0.039, 1.0)`
  - Die Werte werden im Spiel feinjustiert.
- **Scope-Tags** pro Funktion: `[SELBST]` Cyan, `[ZIEL]` Gelb, `[ALLE]` Rahmenrot. Gesperrt = ausgegraut + Schloss + Tooltip „Host-Freigabe nötig“.
- **Öffnen:** 220-ms-Glitch-Wipe, UI-Sound des Spiels (Ink-Sound-Events zur Laufzeit).
