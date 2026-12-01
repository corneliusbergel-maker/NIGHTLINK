// Wiederverwendbare UI-Bausteine im NIGHTLINK-Stil.
import { h, hex, type Child } from "./dom";
import { play } from "./sound";

/** Eigenes Logo (kein CDPR-Asset): stilisiertes „N“ aus Leiterbahnen in einem abgeschrägten Chip. */
export const LOGO_SVG = `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <path d="M8 2h32l6 6v32l-6 6H8l-6-6V8z" stroke="currentColor" stroke-width="2.5"/>
  <path d="M14 34V14l20 20V14" stroke="currentColor" stroke-width="4" stroke-linecap="square"/>
  <circle cx="14" cy="14" r="2.6" fill="currentColor"/><circle cx="34" cy="34" r="2.6" fill="currentColor"/>
  <path d="M2 24h5M41 24h5M24 2v5M24 41v5" stroke="currentColor" stroke-width="2"/>
</svg>`;

export const ICONS: Record<string, string> = {
  folder: `<path d="M3 6h7l2 2h9v11H3z"/>`,
  scan: `<path d="M4 4h5M4 4v5M20 4h-5M20 4v5M4 20h5M4 20v-5M20 20h-5M20 20v-5M4 12h16"/>`,
  download: `<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>`,
  repair: `<path d="M14 4l6 6-9 9H5v-6z M12 6l6 6"/>`,
  trash: `<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>`,
  restore: `<path d="M4 12a8 8 0 1 0 3-6.2M4 4v5h5"/>`,
  user: `<path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6"/>`,
  plus: `<path d="M12 4v16M4 12h16"/>`,
  copy: `<path d="M8 8h12v12H8zM4 4h12v4M4 4v12h4"/>`,
  exit: `<path d="M10 4H4v16h6M14 8l4 4-4 4M8 12h10"/>`,
  zip: `<path d="M5 3h10l4 4v14H5zM10 3v2h2v2h-2v2h2v2h-2v3h2"/>`,
  bolt: `<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>`,
  power: `<path d="M12 3v8M6.3 6.3a8 8 0 1 0 11.4 0"/>`,
  link: `<path d="M10 14l4-4M8 12l-2 2a3 3 0 0 0 4 4l2-2M16 12l2-2a3 3 0 0 0-4-4l-2 2"/>`,
  check: `<path d="M4 12l5 5L20 6"/>`,
  x: `<path d="M5 5l14 14M19 5L5 19"/>`,
  kick: `<path d="M5 12h10M11 7l5 5-5 5M19 4v16"/>`,
  crown: `<path d="M3 18h18M4 8l4 4 4-7 4 7 4-4-2 10H6z"/>`,
  lock: `<path d="M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3"/>`,
  cog: `<path d="M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>`,
};

export function icon(name: string, cls = "ic"): Element {
  const t = document.createElement("template");
  t.innerHTML = `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true">${ICONS[name] ?? ""}</svg>`;
  return t.content.firstElementChild as Element;
}

interface BtnOpts { variant?: string; icon?: string; onClick?: (e: MouseEvent) => void; disabled?: boolean; tip?: string; title?: string; }
export function button(label: Child, o: BtnOpts = {}): HTMLButtonElement {
  return h("button", {
    class: `btn ${o.variant ?? ""}`, onclick: o.onClick, disabled: o.disabled, "data-tip": o.tip, title: o.title, type: "button",
  }, o.icon ? icon(o.icon) : null, label) as HTMLButtonElement;
}

/** Gefahr-Button: 1 s gedrückt halten (Füllbalken), dann Aktion. */
export function holdButton(label: string, onConfirm: () => void, o: { icon?: string; variant?: string } = {}): HTMLButtonElement {
  const fill = h("span", { class: "fill" });
  const b = button([fill, label], { variant: `danger hold no-click-sound ${o.variant ?? ""}`, icon: o.icon, tip: "1 Sekunde gedrückt halten" });
  let t: number | undefined;
  const start = () => { if (b.disabled) return; b.classList.add("holding"); t = window.setTimeout(() => { b.classList.remove("holding"); onConfirm(); }, 1000); };
  const stop = () => { b.classList.remove("holding"); clearTimeout(t); };
  b.addEventListener("pointerdown", start);
  ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => b.addEventListener(ev, stop));
  return b;
}

export function chip(text: Child, kind: string = ""): HTMLElement {
  return h("span", { class: `chip ${kind}` }, h("i", { class: "led" }), text);
}

export function statusChip(s: "ok" | "warn" | "err" | "busy" | "info", text: string) {
  return chip(text, s === "busy" ? "info busy" : s);
}

export function badge(store: string): HTMLElement {
  const map: Record<string, string> = { STEAM: "steam", GOG: "gog", EPIC: "epic", XBOX: "xbox", OTHER: "other" };
  return h("span", { class: `badge ${map[store] ?? "other"}` }, store === "OTHER" ? "SONSTIGE" : store);
}

/** Panel mit augmented-ui-Rahmen, Titel auf der Linie und optionalem Barcode. */
export function panel(title: string, label: string | null, children: Child[], o: { cls?: string; barcode?: boolean; aug?: string; extra?: Child } = {}): HTMLElement {
  return h("section", { class: `panel ticks ${o.cls ?? ""}`, "data-augmented-ui": o.aug ?? "tl-clip br-clip border" },
    h("i", { class: "tk a" }), h("i", { class: "tk b" }),
    h("div", { class: "panel-title" },
      h("h2", null, title),
      label ? h("span", { class: "lbl" }, label) : null,
      h("span", { class: "ln" }),
      o.extra ?? null,
      o.barcode ? barcode(60, 16) : null,
    ),
    ...children,
  );
}

/** Zufälliger Barcode als SVG (Deko). */
export function barcode(w: number, hgt: number): Element {
  let x = 0, rects = "";
  while (x < w) {
    const bw = 1 + Math.floor(Math.random() * 3);
    if (Math.random() > 0.35) rects += `<rect x="${x}" y="0" width="${bw}" height="${hgt}"/>`;
    x += bw + 1 + Math.floor(Math.random() * 2);
  }
  const t = document.createElement("template");
  t.innerHTML = `<svg class="barcode bc" width="${w}" height="${hgt}" viewBox="0 0 ${w} ${hgt}" fill="currentColor" aria-hidden="true">${rects}</svg>`;
  return t.content.firstElementChild as Element;
}

export function toggle(label: string, on: boolean, onChange: (v: boolean) => void, tip?: string): HTMLElement {
  const el = h("button", { class: `toggle no-click-sound ${on ? "on" : ""}`, type: "button", "data-tip": tip, style: "background:none;border:0;padding:0" },
    h("span", { class: "sw" }), h("span", { class: "tv" }, on ? "AN" : "AUS"), h("span", { class: "tl" }, label));
  el.addEventListener("click", () => {
    const v = !el.classList.contains("on");
    el.classList.toggle("on", v);
    (el.querySelector(".tv") as HTMLElement).textContent = v ? "AN" : "AUS";
    play(v ? "toggleOn" : "toggleOff");
    onChange(v);
  });
  return el;
}

export function slider(min: number, max: number, value: number, onInput: (v: number) => void, fmt: (v: number) => string = String, step = 1): HTMLElement {
  const out = h("span", { class: "sv" }, fmt(value));
  const inp = h("input", { type: "range", min, max, step, value }) as HTMLInputElement;
  const paint = () => inp.style.setProperty("--p", `${((Number(inp.value) - min) / (max - min)) * 100}%`);
  paint();
  inp.addEventListener("input", () => { paint(); out.textContent = fmt(Number(inp.value)); onInput(Number(inp.value)); });
  const ticks = h("div", { class: "slider-ticks" }, ...Array.from({ length: 11 }, () => h("i")));
  return h("div", null, h("div", { class: "slider" }, inp, out), ticks);
}

export function segmented<T extends string>(opts: { id: T; label: string; sub?: string }[], value: T, onChange: (v: T) => void, cls = ""): HTMLElement {
  const wrap = h("div", { class: `segmented ${cls}` });
  for (const o of opts) {
    const b = h("button", { type: "button", class: o.id === value ? "on" : "" }, o.label, o.sub ? h("small", null, o.sub) : null);
    b.addEventListener("click", () => {
      wrap.querySelectorAll("button").forEach((x) => x.classList.remove("on"));
      b.classList.add("on");
      onChange(o.id);
    });
    wrap.appendChild(b);
  }
  return wrap;
}

/** Segmentierter Ladebalken. Rückgabe: Element + Setter (0–100). */
export function segbar(segments = 32, cls = ""): { el: HTMLElement; set: (pct: number) => void } {
  const el = h("div", { class: `segbar ${cls}` }, ...Array.from({ length: segments }, () => h("i")));
  const cells = Array.from(el.children) as HTMLElement[];
  return {
    el,
    set(pct: number) {
      const n = Math.round((Math.max(0, Math.min(100, pct)) / 100) * segments);
      cells.forEach((c, i) => c.classList.toggle("on", i < n));
    },
  };
}

export function screenHead(idx: string, kicker: string, title: string, desc: string): HTMLElement {
  return h("header", { class: "screen-head" },
    h("div", { class: "kicker" }, `// ${idx} — ${kicker}`),
    h("h1", { class: "glitch burst", "data-text": title }, title),
    h("p", null, desc),
    h("div", { class: "rule" }, h("i", { class: "tick" }), h("span", { class: "line" }), h("span", { class: "code" }, `0x${hex(4)}-NODE // SEC ${idx}`), h("i", { class: "tick" })),
  );
}

export function avatar(name: string, hue: number, size = 34): HTMLElement {
  return h("span", { class: "avatar", style: `width:${size}px;height:${size}px;background:hsl(${hue} 90% 60%)` }, name.slice(0, 2).toUpperCase());
}

export function pingBars(ping: number | null): HTMLElement {
  const lvl = ping === null ? 0 : ping < 50 ? 4 : ping < 90 ? 3 : ping < 140 ? 2 : 1;
  const cls = lvl >= 3 ? "ok" : lvl === 2 ? "warn" : "err";
  return h("span", { class: `ping ${cls}` },
    h("span", { class: "bars" }, ...[1, 2, 3, 4].map((i) => h("i", { class: i <= lvl ? "on" : "", style: `height:${3 + i * 3}px` }))),
    h("span", { class: "num" }, ping === null ? "—" : `${ping} ms`));
}
