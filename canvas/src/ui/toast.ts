import { h } from "../icons.ts";

let current: HTMLElement | null = null;
let timer = 0;

/** A short message at the bottom of the screen, with an Undo button when the change can be taken back. */
export function toast(text: string, undo?: () => void) {
  current?.remove();
  clearTimeout(timer);
  const el = h("div.toast", { role: "status" }, h("span", {}, text));
  if (undo) {
    const b = h("button", { type: "button" }, "Undo");
    b.addEventListener("click", () => {
      undo();
      el.remove();
    });
    el.append(b);
  }
  document.body.append(el);
  requestAnimationFrame(() => el.classList.add("on"));
  current = el;
  timer = window.setTimeout(() => {
    el.classList.remove("on");
    setTimeout(() => el.remove(), 250);
  }, undo ? 5000 : 2600);
}
