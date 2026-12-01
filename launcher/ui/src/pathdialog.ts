// Dialog „Spielpfad angeben“: Texteingabe (Einfügen erlaubt), Ordner-Auswahl, Drag & Drop der Exe.
import { h, clear } from "./dom";
import { bridge } from "./state";
import { button } from "./ui";
import { burst } from "./fx";
import { play } from "./sound";
import { adoptInstall, startScan } from "./scan";

let open = false;

export function closePathDialog() {
  open = false;
  const host = document.getElementById("modal");
  if (host) { host.classList.add("hidden"); clear(host); }
}

export function openPathDialog(reason: string) {
  if (open) return;
  open = true;
  const host = document.getElementById("modal")!;
  clear(host);
  const err = h("div", { class: "note err hidden", style: "margin-top:12px" });
  const input = h("input", { class: "input path-input", placeholder: "z. B. D:\\Games\\Cyberpunk 2077", spellcheck: "false", autocomplete: "off" }) as HTMLInputElement;
  const okBtn = button("Übernehmen", { variant: "primary", icon: "check" });

  const close = () => { open = false; host.classList.add("hidden"); clear(host); };
  const showErr = (msg: string) => {
    clear(err); err.append(h("b", null, "Nicht gefunden"), h("span", null, msg)); err.classList.remove("hidden");
    burst(dialog);
  };
  const tryPath = async (p: string) => {
    okBtn.disabled = true;
    err.classList.add("hidden");
    try {
      const inst = await bridge.validatePath(p);
      if (!inst.supported) {
        adoptInstall(inst, "Manuell");
        showErr(inst.reason ?? "Diese Version wird nicht unterstützt.");
        return;
      }
      adoptInstall(inst, "Manuell");
      close();
    } catch (e) {
      showErr((e as Error).message);
    } finally { okBtn.disabled = false; }
  };
  okBtn.addEventListener("click", () => void tryPath(input.value));
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") void tryPath(input.value); if (e.key === "Escape") close(); });

  const dialog = h("div", { class: "dialog", "data-augmented-ui": "tl-clip br-clip border", role: "dialog", "aria-modal": "true" },
    h("div", { class: "panel-title" }, h("h2", null, "Spielpfad angeben"), h("span", { class: "lbl" }, "MANUELL"), h("span", { class: "ln" })),
    h("p", { class: "dlg-reason" }, reason),
    h("div", { class: "field" }, h("label", null, "Ordner von Cyberpunk 2077"),
      h("div", { class: "row" }, h("div", { class: "grow" }, input),
        button("Durchsuchen …", { variant: "cyan", icon: "folder", onClick: async () => { const i = await bridge.pickFolder(); if (i) { input.value = i.path; void tryPath(i.path); } } }))),
    h("div", { class: "dlg-hints mono" },
      h("div", null, "AKZEPTIERT:"),
      h("div", null, "› den Spielordner …\\Cyberpunk 2077"),
      h("div", null, "› den Ordner …\\Cyberpunk 2077\\bin\\x64"),
      h("div", null, "› die Datei …\\bin\\x64\\Cyberpunk2077.exe"),
      h("div", null, "TIPP: Pfad im Explorer kopieren (Strg+Umschalt+C) und hier einfügen, oder die Exe auf dieses Fenster ziehen.")),
    err,
    h("div", { class: "row", style: "margin-top:18px" },
      h("div", { class: "btn-wrap" }, okBtn),
      button("Erneut suchen", { variant: "", icon: "scan", onClick: () => { close(); startScan(true); } }),
      h("span", { class: "grow" }),
      button("Später", { variant: "ghost", onClick: close })),
  );
  // Exe direkt auf den Dialog ziehen
  dialog.addEventListener("dragover", (e) => { e.preventDefault(); dialog.classList.add("over"); });
  dialog.addEventListener("dragleave", () => dialog.classList.remove("over"));
  dialog.addEventListener("drop", async (e) => {
    e.preventDefault(); dialog.classList.remove("over");
    const f = e.dataTransfer?.files?.[0];
    if (!f) return;
    try { const inst = await bridge.validateDropped(f.name, ""); adoptInstall(inst, "Drag & Drop"); if (inst.supported) close(); }
    catch (er) { showErr((er as Error).message); }
  });
  host.append(h("div", { class: "modal-back", onclick: close }), dialog);
  host.classList.remove("hidden");
  play("modal");
  setTimeout(() => input.focus(), 50);
}
