// Build: bündelt TypeScript + CSS + Fonts in EINE selbstständige HTML-Datei (dist/index.html).
// Diese Datei ist gleichzeitig der klickbare Prototyp (Phase 1) und die UI, die der C#-Host
// in Phase 2 als eingebettete Ressource in WebView2 lädt. Keine externen Requests.
import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const r = (...p) => join(root, ...p);

// Schriften (SIL OFL 1.1) als data:-URIs, nur Latin-Subset (enthält ä, ö, ü, ß)
const fonts = [
  ["Rajdhani", "rajdhani", [500, 600, 700]],
  ["Orbitron", "orbitron", [700, 900]],
  ["Share Tech Mono", "share-tech-mono", [400]],
];
let fontCss = "";
for (const [family, pkg, weights] of fonts) {
  for (const w of weights) {
    const file = r("node_modules", "@fontsource", pkg, "files", `${pkg}-latin-${w}-normal.woff2`);
    const b64 = readFileSync(file).toString("base64");
    fontCss += `@font-face{font-family:"${family}";font-style:normal;font-weight:${w};font-display:block;src:url(data:font/woff2;base64,${b64}) format("woff2");}\n`;
  }
}

const css = [
  fontCss,
  readFileSync(r("vendor", "augmented-ui.min.css"), "utf8"),
  ...["tokens.css", "base.css", "components.css", "effects.css", "screens.css"].map((f) => readFileSync(r("styles", f), "utf8")),
].join("\n");

const js = await build({
  entryPoints: [r("src", "main.ts")],
  bundle: true,
  format: "iife",
  target: "chrome120",
  minify: true,
  write: false,
  legalComments: "none",
});

const banner = "/*! NIGHTLINK Launcher UI – MIT. Enthält augmented-ui 2.0.0 (BSD-2-Clause, (c) 2020 James0x57/PropJockey) und Schriften Rajdhani, Orbitron, Share Tech Mono (SIL OFL 1.1). Lizenztexte: licenses/ */\n";
const html = readFileSync(r("index.html"), "utf8")
  .replace("<!--@STYLES@-->", () => `<style>${banner}${css}</style>`)
  .replace("<!--@SCRIPT@-->", () => `<script>${js.outputFiles[0].text.replace(/<\/script/gi, "<\\/script")}</script>`);

mkdirSync(r("dist"), { recursive: true });
writeFileSync(r("dist", "index.html"), html);
console.log(`dist/index.html  ${(html.length / 1024).toFixed(0)} KB`);
