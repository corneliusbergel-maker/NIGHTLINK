// Screen 04 – Start: Bereitschafts-Check, großer „JACK IN“-Button, Startsequenz (netbridge → Spiel → Core).
import { h, clear } from "../dom";
import { bridge, state, update, modsSummary, subscribe } from "../state";
import { button, chip, statusChip, segbar, badge } from "../ui";
import { onLeave, navigate } from "../router";
import { toast } from "../toast";
import { play } from "../sound";
import { burst, textBurst } from "../fx";

/** Eigene, prozedural erzeugte Skyline (SVG) – keine Spielgrafik. */
function skyline(): Element {
  const W = 1200, H = 360;
  let rects = "", wins = "";
  let x = 0;
  let seed = 7;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  while (x < W) {
    const w = 26 + Math.floor(rnd() * 70);
    const tall = rnd() > 0.82;
    const hgt = tall ? 200 + rnd() * 140 : 60 + rnd() * 150;
    const y = H - hgt;
    rects += `<rect x="${x}" y="${y.toFixed(0)}" width="${w}" height="${hgt.toFixed(0)}"/>`;
    if (tall) rects += `<rect x="${x + w / 2 - 1}" y="${(y - 30).toFixed(0)}" width="2" height="30"/>`;
    for (let wy = y + 10; wy < H - 10; wy += 9) {
      for (let wx = x + 5; wx < x + w - 5; wx += 7) {
        if (rnd() > 0.86) wins += `<rect class="w${Math.floor(rnd() * 3)}" x="${wx}" y="${wy.toFixed(0)}" width="3" height="2"/>`;
      }
    }
    x += w + 2;
  }
  const t = document.createElement("template");
  t.innerHTML = `<svg class="skyline" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs><linearGradient id="skyfade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16161f"/><stop offset="1" stop-color="#0b0b11"/></linearGradient></defs>
    <g fill="url(#skyfade)">${rects}</g><g class="wins">${wins}</g></svg>`;
  return t.content.firstElementChild as Element;
}

export function renderStart(): HTMLElement {
  const checksHost = h("div", { class: "ready-list" });
  const stepsHost = h("div", { class: "launch-steps" });
  const bar = segbar(36);
  const barMeta = h("div", { class: "progress-meta" }, h("span", null, "BEREIT"), h("span", { class: "num" }, "0%"));
  let running = false;

  const jackWord = h("span", { class: "glitch loop", "data-text": "JACK IN" }, "JACK IN");
  const jack = h("button", { class: "jack no-click-sound", type: "button" },
    h("span", { class: "jack-shadow" }),
    h("span", { class: "jack-face" }, h("span", { class: "jack-label" }, jackWord), h("span", { class: "jack-sub mono" }, "NETBRIDGE + SPIEL STARTEN")),
    h("span", { class: "jack-tag mono" }, "NL-01"),
  ) as HTMLButtonElement;
  // Echte Exe: Solo-Start mit den Mod-Frameworks. Das NIGHTLINK-Menü kommt mit Phase 3, Multiplayer mit Phase 4.
  const isHost = bridge.mode === "host";
  const solo = button(isHost ? "Solo starten" : "Solo starten (nur Mod-Menü)", { variant: isHost ? "primary" : "ghost", icon: "power" });

  const readiness = () => {
    const inst = state.selectedInstall;
    const sum = modsSummary(state.mods);
    return [
      { label: "Spielinstallation", ok: !!inst && inst.supported, value: inst ? (inst.supported ? `${inst.store} · ${inst.exeVersion}${inst.profileStatus === "experimental" ? ` · PROFIL ${inst.profile}` : ""}` : "NICHT UNTERSTÜTZT") : "KEINE GEWÄHLT", go: "game", block: true },
      { label: "Abhängigkeiten", ok: !!state.mods && sum.action === 0, value: state.mods ? `${sum.ok}/${sum.total} AKTUELL` : "—", go: "mods", block: true },
      { label: "Steam-Client", ok: state.steamOnline, value: state.steamOnline ? "ONLINE" : "NICHT GESTARTET", go: "", block: false },
      { label: "Lobby", ok: !!state.lobby, value: state.lobby ? `${state.lobby.code} · ${state.lobby.players.filter((p) => p.state === "connected").length} SPIELER` : "KEINE (SOLO MÖGLICH)", go: "lobby", block: false, optional: true },
    ];
  };

  const paint = () => {
    if (running || state.inGame) return;
    clear(checksHost);
    const r = readiness();
    for (const c of r) {
      checksHost.append(h("div", { class: `ready-row ${c.ok ? "ok" : c.optional ? "opt" : "bad"}` },
        h("i", { class: `led ${c.ok ? "ok" : c.optional ? "info" : c.block ? "err" : "warn"}` }),
        h("span", { class: "rl" }, c.label),
        h("span", { class: "rv mono" }, c.value),
        !c.ok && c.go ? button("Öffnen", { variant: "ghost sm", onClick: () => navigate(c.go) }) : null,
      ));
    }
    if (!bridge.caps.launch) {
      jack.disabled = true; jack.classList.add("disabled"); solo.disabled = true;
      hint.textContent = "Vorschau v0.1: Spielstart mit NIGHTLINK kommt mit v0.2. „Demo ansehen“ zeigt den geplanten Ablauf.";
      if (!demoBtn.isConnected) hint.after(demoBtn);
      return;
    }
    const blocked = r.some((c) => c.block && !c.ok);
    const canMp = !blocked && state.steamOnline && !!state.lobby && bridge.caps.lobby;
    jack.disabled = !canMp;
    jack.classList.toggle("disabled", !canMp);
    solo.disabled = blocked;
    hint.textContent = blocked ? "Blockiert: Erst Spielinstallation und Abhängigkeiten in Ordnung bringen."
      : !bridge.caps.lobby ? "Bereit für den Solo-Start mit Mod-Frameworks. Multiplayer (JACK IN) kommt mit Phase 4, das NIGHTLINK-Menü mit Phase 3."
      : !state.steamOnline ? "Steam läuft nicht → nur Solo-Start möglich."
      : !state.lobby ? "Keine Lobby → erstelle oder tritt einer Lobby bei, oder starte Solo."
      : `Bereit. ${state.lobby.players.filter((p) => p.state === "connected").length} Spieler in der Lobby.`;
  };
  const hint = h("div", { class: "jack-hint mono" });
  const demoBtn = h("div", { class: "row", style: "margin-top:10px" }, button("Demo ansehen", { variant: "cyan", icon: "bolt", onClick: () => window.dispatchEvent(new Event("nl:demo")) }));

  const run = async (withLobby: boolean) => {
    if (running) return;
    running = true;
    jack.disabled = true; solo.disabled = true;
    jack.classList.add("disabled");
    play("jack");
    textBurst(jackWord);
    clear(stepsHost);
    stepsHost.classList.remove("hidden");
    const rows: HTMLElement[] = [];
    try {
      await bridge.launch(withLobby, (i, step, st) => {
        if (!rows[i]) {
          rows[i] = h("div", { class: "lstep" });
          stepsHost.append(rows[i]);
        }
        clear(rows[i]);
        rows[i].className = `lstep ${st}`;
        rows[i].append(
          h("span", { class: "li mono" }, String(i + 1).padStart(2, "0")),
          h("span", { class: "ll" }, step.label),
          h("span", { class: "ld mono" }, step.detail),
          st === "run" ? statusChip("busy", "LÄUFT") : st === "ok" ? statusChip("ok", "OK") : statusChip("err", "FEHLER"),
        );
        const pct = ((i + (st === "run" ? 0.4 : 1)) / (isHost ? 3 : 6)) * 100;
        bar.set(pct);
        (barMeta.firstChild as HTMLElement).textContent = step.label.toUpperCase();
        (barMeta.lastChild as HTMLElement).textContent = `${Math.round(pct)}%`;
        if (st === "ok") play("tick");
      });
      update({ inGame: true, netbridge: withLobby ? "on" : state.netbridge });
      toast(withLobby ? "Verbunden" : "Gestartet",
        withLobby ? "Viel Spaß in Night City. Menü im Spiel: EINFG."
          : isHost ? `Das Spiel läuft. CET-Overlay: ${state.mods?.cetOverlayKey === "Home" ? "POS1" : state.mods?.cetOverlayKey ?? "?"}. Das NIGHTLINK-Menü (EINFG) kommt mit Phase 3.`
          : "Mod-Menü im Spiel: EINFG.", "ok", 8000);
      showOnline(withLobby);
    } catch (e) {
      bar.el.classList.add("danger");
      burst(stepsHost);
      toast("Start fehlgeschlagen", (e as Error).message, "err");
      running = false;
      paint();
    }
  };
  jack.addEventListener("click", () => { if (!jack.disabled) void run(true); });
  solo.addEventListener("click", () => void run(false));

  const sideHost = h("div", { class: "start-side" });
  const showOnline = (mp: boolean) => {
    clear(sideHost);
    sideHost.append(h("div", { class: "online-card", "data-augmented-ui": "tl-clip br-clip border" },
      h("div", { class: "lbl-sm" }, "STATUS"),
      h("div", { class: "online-big glitch loop", "data-text": mp ? "ONLINE" : "IM SPIEL" }, mp ? "ONLINE" : "IM SPIEL"),
      h("div", { class: "mono dim" }, mp ? `LOBBY ${state.lobby?.code} · P2P AKTIV` : isHost ? "SOLO · MOD-FRAMEWORKS AKTIV" : "SOLO · MOD-MENÜ AKTIV"),
      h("div", { class: "row", style: "margin-top:16px" },
        // Solo in der echten Exe: Das Spiel läuft unabhängig weiter, der Button blendet nur die Anzeige aus
        isHost && !mp ? null : button("Trennen", { variant: "danger sm", icon: "exit", onClick: () => {
          update({ inGame: false });
          running = false;
          clear(sideHost); clear(stepsHost); bar.set(0); bar.el.classList.remove("danger");
          sideHost.append(checksPanel);
          paint();
          toast("Getrennt", "Das Spiel läuft weiter, Multiplayer ist beendet.", "info");
        } }),
        button("Logs", { variant: "ghost sm", onClick: () => navigate("settings") })),
    ));
  };

  const inst = state.selectedInstall;
  const checksPanel = h("div", { class: "ready-panel", "data-augmented-ui": "tl-clip br-clip border" },
    h("div", { class: "panel-title" }, h("h2", null, "Bereitschaft"), h("span", { class: "lbl" }, "PRE-FLIGHT"), h("span", { class: "ln" })),
    checksHost,
  );
  sideHost.append(checksPanel);

  const el = h("div", { class: "screen start-screen" },
    h("div", { class: "hero" },
      skyline(),
      h("div", { class: "hero-grid" }),
      h("div", { class: "hero-content" },
        h("div", { class: "kicker mono" }, "// 04 — START"),
        h("div", { class: "hero-title" }, "NIGHT CITY", h("br"), h("span", { class: "acc" }, "WARTET.")),
        h("div", { class: "hero-meta" },
          inst ? badge(inst.store) : null,
          inst?.phantomLiberty ? h("span", { class: "badge dlc" }, "PHANTOM LIBERTY") : null,
          h("span", { class: "mono dim" }, inst ? `PATCH ${inst.patch} · ${inst.exeVersion}` : "KEINE INSTALLATION"),
          state.lobby ? chip(state.lobby.options.mode === "freeroam" ? "FREE ROAM" : "STORY-KOOP", "acc") : null,
        ),
        h("div", { class: "jack-wrap" }, jack),
        hint,
        h("div", { class: "row", style: "margin-top:10px" }, solo),
      ),
      sideHost,
    ),
    h("div", { class: "launch-box" },
      h("div", { class: "row" }, h("span", { class: "lbl-sm" }, "STARTSEQUENZ"), h("span", { class: "grow" }), h("span", { class: "mono mute", style: "font-size:11px" }, "STEAM-VERSION: STEAM://RUNGAMEID/1091500 · GOG/EPIC: EXE DIREKT")),
      h("div", { style: "margin-top:10px" }, bar.el), barMeta,
      stepsHost,
    ),
  );

  paint();
  if (state.inGame) { clear(sideHost); showOnline(!!state.lobby); }
  let wasInGame = state.inGame;
  onLeave(subscribe(() => {
    // Spiel wurde beendet (Ereignis aus der Exe) → Startbereich zurücksetzen
    if (wasInGame && !state.inGame && running) {
      running = false;
      clear(sideHost); clear(stepsHost); bar.set(0); bar.el.classList.remove("danger");
      sideHost.append(checksPanel);
    }
    wasInGame = state.inGame;
    paint();
  }));
  return el;
}
