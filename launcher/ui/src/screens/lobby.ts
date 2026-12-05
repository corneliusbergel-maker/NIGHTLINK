// Screen 03 – Lobby: erstellen, beitreten, Steam-Freunde einladen, Spielerliste mit Ping.
import { h, clear } from "../dom";
import type { Friend, LobbyOptions, LobbyPlayer } from "../bridge";
import { bridge, state, update, subscribe, saveSettings } from "../state";
import { panel, button, chip, screenHead, toggle, slider, segmented, avatar, pingBars, icon } from "../ui";
import { onLeave, navigate } from "../router";
import { toast } from "../toast";
import { burst } from "../fx";

const GORE_TIP = "Treffer und Kills zerstückeln NPCs und Remote-Spieler deutlich häufiger, mit mehr Blut. Nur optisch, gilt für alle in der Lobby. Jeder Spieler kann es für sich ausblenden.";

const MIX_TIP = "Spieler mit älterem oder neuerem Patch (mit Kompatibilitätsprofil) dürfen beitreten. Inhalte richten sich nach der ältesten Version in der Lobby.";
const MIX_HINT_FREEROAM = "Free Roam: z. B. Patch 2.31 + 2.5 zusammen möglich. Inhalt = ältester Patch in der Lobby.";

/** Patch als Zahl für Vergleiche: "2.31" → 231, "2.5" → 250 */
const patchLevel = (p?: string) => (p ? Number(p.split(".")[0]) * 100 + Number((p.split(".")[1] ?? "0").padEnd(2, "0")) : 0);

const STATUS_TXT: Record<Friend["status"], string> = {
  "in-nl": "IN NIGHTLINK", online: "ONLINE", ingame: "IM SPIEL", away: "ABWESEND", offline: "OFFLINE",
};

export function renderLobby(): HTMLElement {
  const body = h("div");
  const el = h("div", { class: "screen" },
    screenHead("03", "LOBBY", "Crew zusammenstellen", "Lobby und Verbindung laufen über Steam (Spacewar, AppID 480). Alle brauchen dieselbe NIGHTLINK-Version. Verschiedene Spielversionen sind im Free Roam möglich, der Store ist egal."),
    body,
  );
  let lastMode: "setup" | "lobby" | null = null;
  const paint = () => {
    const mode = state.lobby ? "lobby" : "setup";
    if (mode === "lobby" && lastMode === "lobby") { updateSlots(); return; }
    if (mode === "setup" && lastMode === "setup") return; // Formular nicht zurücksetzen
    lastMode = mode;
    clear(body);
    body.append(mode === "lobby" ? lobbyView() : setupView());
  };
  paint();
  onLeave(subscribe(() => paint()));
  return el;
}

// ------------------------------------------------------------------ Setup (keine Lobby)
function setupView(): HTMLElement {
  if (!bridge.caps.lobby) {
    return h("div", { class: "grid stagger" }, h("div", { class: "c-12" },
      panel("Multiplayer kommt später", "PHASE 4", [
        h("div", { class: "note warn" }, h("b", null, "Noch nicht verfügbar"), h("span", null, "Lobby, Einladungen und die Verbindung über Steam (netbridge) entstehen in Phase 4, die Synchronisation im Spiel in Phase 5. Diese Vorschau erkennt das Spiel, installiert die Mod-Frameworks und startet solo.")),
        h("div", { class: "row", style: "margin-top:16px" },
          button("Demo ansehen", { variant: "cyan", icon: "bolt", onClick: () => window.dispatchEvent(new Event("nl:demo")) }),
          h("span", { class: "mono mute", style: "font-size:11.5px" }, "Zeigt den geplanten Ablauf mit erfundenen Daten. Zurück über „◆“ oben rechts → „Echt – dein PC“.")),
      ], { cls: "cyan" })));
  }
  if (!state.steamOnline) {
    return h("div", { class: "grid stagger" }, h("div", { class: "c-12" },
      panel("Steam nicht verbunden", "NETBRIDGE OFFLINE", [
        h("div", { class: "note err" }, h("b", null, "Steam läuft nicht."), h("span", null, "Lobby, Einladungen und Verbindung brauchen den Steam-Client, auch wenn du das Spiel über GOG oder Epic besitzt. Starte Steam, melde dich an und prüfe erneut.")),
        h("div", { class: "row", style: "margin-top:16px" }, button("Erneut prüfen", { variant: "cyan", icon: "restore", onClick: () => toast("Steam", "Steam-Client weiterhin nicht gefunden (Prototyp-Szenario „Steam aus“).", "err") })),
      ], { cls: "danger" })));
  }
  const opts: LobbyOptions = { mode: "freeroam", maxPlayers: 4, pvp: false, rights: "trusted", allowFun: true, gore: false, versionMix: true };
  const mixHint = h("div", { class: "mono mute", style: "font-size:11.5px;margin-top:-4px" }, MIX_HINT_FREEROAM);
  const maxHint = h("div", { class: "mono mute", style: "font-size:11.5px;margin-top:4px" }, "4 Spieler: empfohlen");

  const createBtn = button("Lobby erstellen", { variant: "primary lg", icon: "plus" });
  createBtn.addEventListener("click", async () => {
    createBtn.disabled = true;
    try {
      // Story-Koop braucht immer dieselbe Spielversion
      const lobby = await bridge.createLobby({ ...opts, versionMix: opts.mode === "story" ? false : opts.versionMix });
      update({ lobby, netbridge: "on" });
      toast("Lobby erstellt", `Code ${lobby.code}. Lade jetzt Freunde ein.`, "ok");
    } catch (e) {
      toast("Fehler", (e as Error).message, "err");
      createBtn.disabled = false;
    }
  });

  const create = panel("Lobby erstellen", "HOST", [
    h("div", { class: "stack", style: "gap:18px" },
      h("div", { class: "field" }, h("label", null, "Spielmodus"),
        segmented([{ id: "freeroam", label: "Free Roam", sub: "NIGHT CITY OFFEN" }, { id: "story", label: "Story-Koop", sub: "EXPERIMENTELL" }], opts.mode, (v) => {
          opts.mode = v;
          mixHint.textContent = v === "story" ? "STORY-KOOP: alle brauchen dieselbe Spielversion (Quests unterscheiden sich je Patch)." : MIX_HINT_FREEROAM;
          mixHint.style.color = v === "story" ? "var(--nl-warn)" : "";
          if (v === "story") toast("Story-Koop", "Experimentell: Nur der Spielstand des Hosts zählt, Cutscenes spielt der Host. Mod-Menü ist eingeschränkt.", "warn", 7000);
        }, "tall")),
      h("div", { class: "field" }, h("label", null, "Maximale Spieler"),
        slider(2, 8, 4, (v) => { opts.maxPlayers = v; maxHint.textContent = v <= 4 ? `${v} Spieler: empfohlen` : `${v} Spieler: experimentell (Start-Ziel sind 4)`; maxHint.style.color = v <= 4 ? "" : "var(--nl-warn)"; }, (v) => `${v}`), maxHint),
      h("div", { class: "field" }, h("label", null, "Rechte für Menü-Funktionen an anderen"),
        segmented([{ id: "host", label: "Host" }, { id: "trusted", label: "Freigabe" }, { id: "all", label: "Alle" }], opts.rights, (v) => { opts.rights = v; })),
      h("div", { class: "stack", style: "gap:12px" },
        toggle("PvP-Schaden zwischen Spielern", opts.pvp, (v) => { opts.pvp = v; }),
        toggle("Ultra-Gore (Zerstückelung + mehr Blut)", opts.gore, (v) => { opts.gore = v; }, GORE_TIP),
        toggle("Gemischte Spielversionen erlauben", opts.versionMix, (v) => { opts.versionMix = v; }, MIX_TIP),
        mixHint,
        toggle("Spaß-Effekte von anderen auf mich zulassen", opts.allowFun, (v) => { opts.allowFun = v; }, "Jeder Spieler kann das für sich selbst ausschalten"),
      ),
      h("div", { class: "btn-wrap" }, createBtn),
    ),
  ], { cls: "accent", barcode: true });

  // Beitreten
  const codeIn = h("input", { class: "input", placeholder: "NL-XXXX-XXXX", maxlength: 12, spellcheck: "false" }) as HTMLInputElement;
  const joinBtn = button("Beitreten", { variant: "cyan", icon: "link" });
  const doJoin = async (code: string) => {
    joinBtn.disabled = true;
    try {
      const lobby = await bridge.joinLobby(code);
      update({ lobby, netbridge: "on" });
      toast("Beigetreten", `Lobby ${lobby.code}. Versionen identisch.`, "ok");
    } catch (e) {
      burst(codeIn);
      toast("Beitritt fehlgeschlagen", (e as Error).message, "err");
    } finally { joinBtn.disabled = false; }
  };
  joinBtn.addEventListener("click", () => doJoin(codeIn.value));
  codeIn.addEventListener("keydown", (e) => { if (e.key === "Enter") void doJoin(codeIn.value); });
  codeIn.addEventListener("input", () => { codeIn.value = codeIn.value.toUpperCase(); });

  const invitesHost = h("div", null, h("div", { class: "empty" }, "Lade Einladungen …"));
  void bridge.getInvites().then((inv) => {
    clear(invitesHost);
    if (!inv.length) { invitesHost.append(h("div", { class: "empty" }, "Keine offenen Einladungen")); return; }
    for (const i of inv) {
      invitesHost.append(h("div", { class: "list-row invite" },
        avatar(i.from.name, i.from.hue),
        h("div", { class: "grow" }, h("div", { style: "font-weight:700" }, i.from.name), h("div", { class: "mono mute ellip", style: "font-size:11px" }, i.code), h("div", { class: "mono mute ellip", style: "font-size:11px" }, `${i.mode === "freeroam" ? "FREE ROAM" : "STORY-KOOP"} · VERSION OK`)),
        button("Annehmen", { variant: "primary sm", icon: "check", onClick: () => doJoin(i.code) }),
      ));
    }
  });

  const join = panel("Beitreten", "CLIENT", [
    h("div", { class: "field" }, h("label", null, "Einladungen"), invitesHost),
    h("div", { class: "field", style: "margin-top:18px" }, h("label", null, "Lobby-Code"), h("div", { class: "row" }, codeIn, joinBtn)),
    h("div", { class: "mono mute", style: "font-size:11.5px;margin-top:8px" }, "TIPP: Code eines Freundes eingeben oder in der Freundesliste auf „Beitreten“ klicken."),
  ], { cls: "cyan" });

  return h("div", { class: "grid stagger" },
    h("div", { class: "c-4" }, create),
    h("div", { class: "c-4" }, join),
    h("div", { class: "c-4" }, friendsPanel(false, () => void doJoin("NL-7F3K-Q9ZD"))),
  );
}

// ------------------------------------------------------------------ Freundesliste
function friendsPanel(inviteMode: boolean, onJoin?: (f: Friend) => void): HTMLElement {
  const search = h("input", { class: "input", placeholder: "Freund suchen …" }) as HTMLInputElement;
  const listHost = h("div", { class: "friends" }, h("div", { class: "empty" }, "Lade Steam-Freunde …"));
  let friends: Friend[] = [];
  const order: Friend["status"][] = ["in-nl", "online", "ingame", "away", "offline"];
  const paint = () => {
    clear(listHost);
    const q = search.value.toLowerCase();
    const list = friends.filter((f) => f.name.toLowerCase().includes(q)).sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
    if (!list.length) { listHost.append(h("div", { class: "empty" }, "Keine Treffer")); return; }
    for (const f of list) {
      const inLobby = state.lobby?.players.some((p) => p.steamId === f.steamId);
      let action: HTMLElement | null = null;
      if (inviteMode && f.status !== "offline") {
        action = button(inLobby ? "Eingeladen" : "Einladen", { variant: inLobby ? "ghost sm" : "cyan sm", icon: inLobby ? "check" : "plus", disabled: inLobby, onClick: async () => { await bridge.invite(f.steamId); } });
      } else if (!inviteMode && f.status === "in-nl") {
        action = button("Beitreten", { variant: "cyan sm", icon: "link", onClick: () => onJoin?.(f) });
      }
      listHost.append(h("div", { class: `list-row friend st-${f.status}` },
        h("span", { class: "fav" }, avatar(f.name, f.hue, 32), h("i", { class: "fdot" })),
        h("div", { class: "grow" }, h("div", { class: "fname" }, f.name), h("div", { class: "fstat mono" }, f.game ?? STATUS_TXT[f.status])),
        action,
      ));
    }
  };
  search.addEventListener("input", paint);
  void bridge.getFriends().then((f) => { friends = f; paint(); });
  if (inviteMode) onLeave(subscribe(() => paint()));
  return panel("Steam-Freunde", `${inviteMode ? "EINLADEN" : "ONLINE"}`, [search, h("div", { style: "margin-top:12px" }, listHost)]);
}

// ------------------------------------------------------------------ Lobby aktiv
let slotsHost: HTMLElement | null = null;
let headerHost: HTMLElement | null = null;

function lobbyView(): HTMLElement {
  const l = state.lobby!;
  slotsHost = h("div", { class: "slots" });
  headerHost = h("div", { class: "lobby-head", "data-augmented-ui": "tl-clip br-clip border" });
  updateSlots();

  const leave = button("Lobby verlassen", { variant: "danger", icon: "exit", onClick: async () => {
    await bridge.leaveLobby();
    update({ lobby: null, netbridge: "off" });
    toast("Lobby", "Verlassen", "info");
  } });
  const start = button("Weiter zu JACK IN", { variant: "primary", icon: "bolt", onClick: () => navigate("start") });

  return h("div", { class: "grid stagger" },
    h("div", { class: "c-12" }, headerHost),
    h("div", { class: "c-8 stack" },
      panel("Spieler", `${l.isHost ? "DU BIST HOST" : "CLIENT"}`, [slotsHost], { barcode: true }),
      h("div", { class: "row" }, h("div", { class: "btn-wrap" }, start), leave),
    ),
    h("div", { class: "c-4" }, l.isHost ? friendsPanel(true) : panel("Rechte", "VOM HOST", [
      h("div", { class: "kv" },
        h("dt", null, "Menü an anderen"), h("dd", null, "Nur mit Freigabe"),
        h("dt", null, "Welt (Zeit/Wetter)"), h("dd", null, "Nur Host"),
        h("dt", null, "PvP"), h("dd", null, l.options.pvp ? "An" : "Aus"),
        h("dt", null, "Ultra-Gore"), h("dd", null, l.options.gore ? "An (vom Host)" : "Aus"),
        h("dt", null, "Versions-Mix"), h("dd", null, l.options.versionMix ? "Erlaubt" : "Nur gleiche Version")),
      h("div", { class: "stack", style: "gap:12px;margin-top:18px" },
        toggle("Spaß-Effekte anderer auf mich zulassen", true, () => {}),
        toggle("Ultra-Gore bei mir ausblenden", state.settings.goreOptOut, (v) => saveSettings({ goreOptOut: v }), "Nur für dich: Zerstückelung und Extra-Blut werden bei dir nicht angezeigt")),
    ])),
  );
}

function updateSlots() {
  const l = state.lobby;
  if (!l || !slotsHost || !headerHost) return;
  clear(headerHost);
  headerHost.append(
    h("div", { class: "lh-code" }, h("span", { class: "lbl-sm" }, "LOBBY-CODE"), h("div", { class: "code mono" }, l.code)),
    button("", { variant: "ghost sm", icon: "copy", tip: "Code kopieren", onClick: () => { void navigator.clipboard?.writeText(l.code).catch(() => {}); toast("Kopiert", l.code, "ok", 2500); } }),
    h("div", { class: "lh-sep" }),
    h("div", { class: "lh-item" }, h("span", { class: "lbl-sm" }, "MODUS"), h("b", null, l.options.mode === "freeroam" ? "FREE ROAM" : "STORY-KOOP")),
    h("div", { class: "lh-item" }, h("span", { class: "lbl-sm" }, "SPIELER"), h("b", { class: "num" }, `${l.players.filter((p) => p.state === "connected").length}/${l.options.maxPlayers}`)),
    ruleItem("PVP", l.options.pvp, l.isHost, () => bridge.updateLobby({ pvp: !l.options.pvp })),
    ruleItem("ULTRA-GORE", l.options.gore && !state.settings.goreOptOut, l.isHost, () => bridge.updateLobby({ gore: !l.options.gore }),
      l.options.gore && state.settings.goreOptOut ? "Host hat Ultra-Gore an, bei dir ausgeblendet (Einstellungen)" : undefined),
    ruleItem("VERSIONS-MIX", l.options.versionMix, l.isHost && l.options.mode === "freeroam", () => bridge.updateLobby({ versionMix: !l.options.versionMix }),
      l.options.mode === "story" ? "Story-Koop: immer gleiche Spielversion" : undefined, false),
    versionsItem(l.players),
    h("span", { class: "grow" }),
    chip("P2P · STEAM RELAY", "info"),
  );
  clear(slotsHost);
  for (let i = 0; i < l.options.maxPlayers; i++) {
    const p = l.players[i];
    slotsHost.append(p ? playerSlot(p, i, l.isHost) : h("div", { class: "slot empty-slot" },
      h("span", { class: "slot-idx mono" }, String(i + 1).padStart(2, "0")),
      h("span", { class: "mono mute" }, "FREIER SLOT"),
      l.isHost ? h("span", { class: "mono mute", style: "margin-left:auto;font-size:11px" }, "→ FREUND EINLADEN") : null));
  }
}

/** Zeigt die Spielversionen in der Lobby und den gemeinsamen Inhaltsstand (ältester Patch). */
function versionsItem(players: LobbyPlayer[]): HTMLElement {
  const patches = [...new Set(players.filter((p) => p.state === "connected" && p.patch).map((p) => p.patch!))].sort((a, b) => patchLevel(b) - patchLevel(a));
  const common = patches.length ? patches[patches.length - 1] : "?";
  return h("div", { class: "lh-item", "data-tip": patches.length > 1 ? `Gemeinsamer Inhaltsstand: Patch ${common}. Neuere Inhalte werden ausgeblendet bzw. ersetzt.` : "Alle auf derselben Spielversion" },
    h("span", { class: "lbl-sm" }, "SPIELVERSIONEN"),
    h("b", { class: "num" }, patches.map((p) => `P${p}`).join(" + ") || "—", patches.length > 1 ? h("span", { class: "mono", style: "font-size:11px;color:var(--nl-warn);margin-left:8px" }, `INHALT ${common}`) : null));
}

/** Regel im Lobby-Kopf. Für den Host klickbar (live umschalten), für Clients nur Anzeige. */
function ruleItem(label: string, on: boolean, isHost: boolean, onToggle: () => void, tip?: string, risky = true): HTMLElement {
  // PvP/Gore „AN“ = rot (Achtung), Versions-Mix „AN“ = neutral cyan
  const c = on ? chip("AN", risky ? "err" : "info") : chip("AUS", risky ? "ok" : "");
  const el = h(isHost ? "button" : "div", { class: `lh-item ${isHost ? "lh-toggle" : ""}`, type: isHost ? "button" : undefined,
    "data-tip": tip ?? (isHost ? `${label} für alle umschalten` : "Vom Host festgelegt") },
    h("span", { class: "lbl-sm" }, label), c);
  if (isHost) el.addEventListener("click", () => {
    onToggle();
    toast("Lobby-Regel geändert", `${label} ist jetzt ${on ? "AUS" : "AN"} für alle Spieler.`, on ? "info" : "warn", 3500);
  });
  return el;
}

const hostPatch = () => state.lobby?.players.find((x) => x.role === "HOST")?.patch;

function playerSlot(p: LobbyPlayer, i: number, isHost: boolean): HTMLElement {
  const stateChip =
    p.state === "connected" ? null :
    p.state === "invited" ? chip("EINLADUNG GESENDET", "info busy") : chip("VERBINDET …", "warn busy");
  return h("div", { class: `slot ${p.self ? "self" : ""} ${p.state}` },
    h("span", { class: "slot-idx mono" }, String(i + 1).padStart(2, "0")),
    avatar(p.name, p.hue, 38),
    h("div", { class: "grow" },
      h("div", { class: "pname" }, p.name, p.self ? h("span", { class: "mono mute", style: "font-size:11px;margin-left:8px" }, "(DU)") : null),
      h("div", { class: "row", style: "gap:8px;margin-top:2px" },
        h("span", { class: `role ${p.role === "HOST" ? "host" : ""}` }, p.role === "HOST" ? icon("crown") : null, p.role),
        p.patch ? h("span", { class: `patch-tag mono ${p.patch !== hostPatch() ? "diff" : ""}`, "data-tip": p.patch !== hostPatch() ? "Andere Spielversion als der Host (Versions-Mix)" : "Spielversion" }, `PATCH ${p.patch}`) : null,
        stateChip),
    ),
    p.state === "connected" && !p.self ? pingBars(p.ping) : p.self ? h("span", { class: "mono mute", style: "font-size:12px" }, "LOKAL") : null,
    isHost && !p.self ? button("", { variant: "ghost sm", icon: "kick", tip: "Spieler kicken", onClick: () => bridge.kick(p.steamId) }) : null,
  );
}
