// Boot-Screen: Glitch-Logo + Systemcheck mit Status-Chips + segmentierter Ladebalken.
import { h, sleep, hex } from "../dom";
import { typewriter, decode, reducedFx } from "../fx";
import { play } from "../sound";
import { LOGO_SVG, statusChip, segbar, button } from "../ui";
import { bridge } from "../state";

export async function runBoot(onDone: () => void): Promise<void> {
  const root = document.getElementById("boot")!;
  root.innerHTML = "";
  root.classList.remove("hidden", "leaving");

  const logo = h("div", { class: "boot-logo" },
    h("div", { class: "boot-mark", html: LOGO_SVG }),
    h("div", { class: "boot-word glitch loop ca", "data-text": "NIGHTLINK" }, "NIGHTLINK"),
  );
  const sub = h("div", { class: "boot-sub mono" });
  const list = h("div", { class: "boot-list" });
  const bar = segbar(40);
  const pct = h("span", { class: "num" }, "0%");
  const phase = h("span", null, "INITIALISIERUNG");
  const footer = h("div", { class: "boot-foot" });
  const skip = button("Überspringen", { variant: "ghost sm", onClick: () => finish(true) });

  root.append(
    h("div", { class: "boot-corner tl mono" }, `SYS://BOOT  ·  NODE 0x${hex(4)}  ·  NL-PROTO 1`),
    h("div", { class: "boot-corner tr mono" }, bridge.mode === "host" ? `LAUNCHER v${(bridge as { version?: string }).version ?? "?"}` : "LAUNCHER // PROTOTYP"),
    h("div", { class: "boot-center" },
      logo, sub,
      h("div", { class: "boot-panel" }, list,
        h("div", { class: "boot-progress" }, bar.el, h("div", { class: "progress-meta" }, phase, pct)),
      ),
      footer,
    ),
    h("div", { class: "boot-corner bl mono" }, "© 2026 NIGHTLINK · FAN-PROJEKT · KEINE VERBINDUNG ZU CD PROJEKT RED"),
    h("div", { class: "boot-corner br" }, skip),
  );

  let finished = false;
  const finish = (skipped = false) => {
    if (finished) return;
    finished = true;
    if (!skipped) play("confirm");
    root.classList.add("leaving");
    play("glitch");
    setTimeout(() => { root.classList.add("hidden"); onDone(); }, reducedFx() ? 10 : 420);
  };

  play("open");
  await sleep(reducedFx() ? 0 : 700);
  await typewriter(sub, "NEURAL LINK SUBSYSTEM // INITIALISIERE KOMPONENTEN", 18, true);

  const checks = await bridge.systemChecks();
  let worst: "ok" | "warn" | "err" = "ok";
  for (let i = 0; i < checks.length; i++) {
    if (finished) return;
    const c = checks[i];
    const val = h("span", { class: "bv mono" });
    const chipHolder = h("span", { class: "bc" }, statusChip("busy", "PRÜFE"));
    const row = h("div", { class: "boot-row" },
      h("span", { class: "bi mono" }, String(i + 1).padStart(2, "0")),
      h("span", { class: "bl" }, c.label),
      h("span", { class: "bd" }),
      val, chipHolder);
    list.appendChild(row);
    phase.textContent = c.label.toUpperCase();
    await sleep(reducedFx() ? 0 : 260 + Math.random() * 200);
    await decode(val, c.value, 300);
    chipHolder.innerHTML = "";
    chipHolder.appendChild(statusChip(c.status, c.status === "ok" ? "OK" : c.status === "warn" ? "HINWEIS" : "FEHLER"));
    if (c.status === "err") { worst = "err"; play("error"); } else { play("tick"); if (c.status === "warn" && worst === "ok") worst = "warn"; }
    const p = ((i + 1) / checks.length) * 100;
    bar.set(p);
    pct.textContent = `${Math.round(p)}%`;
  }
  phase.textContent = worst === "ok" ? "SYSTEM BEREIT" : worst === "warn" ? "BEREIT MIT HINWEISEN" : "PROBLEME GEFUNDEN";
  if (worst === "err") bar.el.classList.add("danger");
  if (finished) return;
  skip.classList.add("hidden");

  footer.append(
    h("div", { class: `boot-verdict ${worst}` },
      worst === "ok" ? "Alle Systeme bereit. Willkommen zurück." :
      worst === "warn" ? "Bereit, aber einige Punkte brauchen deine Aufmerksamkeit." :
      "Einige Punkte blockieren den Multiplayer. Details im Launcher."),
    h("div", { class: "btn-wrap" }, button("Weiter", { variant: "primary lg", onClick: () => finish() })),
  );
  // Bei „alles OK“ automatisch weiter
  if (worst === "ok") setTimeout(() => finish(), 1800);
}
