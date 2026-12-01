import { h } from "./dom";
import { play } from "./sound";

/** Benachrichtigung rechts unten (5 s). */
export function toast(title: string, msg: string, kind: "info" | "ok" | "err" | "warn" = "info", ms = 5000) {
  const host = document.getElementById("toasts");
  if (!host) return;
  const el = h("div", { class: `toast ${kind}`, role: "status" }, h("div", { class: "tt" }, title), h("div", { class: "tm" }, msg));
  host.appendChild(el);
  if (kind === "err") play("error"); else if (kind === "ok") play("confirm");
  const close = () => { el.classList.add("out"); setTimeout(() => el.remove(), 200); };
  el.addEventListener("click", close);
  setTimeout(close, ms);
}
