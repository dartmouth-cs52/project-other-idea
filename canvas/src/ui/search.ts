// Search, on ⌘K or /: names first, then the words inside notes. Picking a result flies to it.

import { reveal } from "../actions.ts";
import { h, icon, iconFor } from "../icons.ts";
import { type Id, type Item, kindLabel, pathOf } from "../model.ts";
import { store } from "../store.ts";

/** How well a name matches: every letter of the query in order, better when they run together or start words. */
function score(name: string, q: string): number {
  const n = name.toLowerCase();
  const i = n.indexOf(q);
  if (i === 0) return 1000 - n.length;
  if (i > 0) return (/\W/.test(n[i - 1]) ? 800 : 600) - n.length;
  let at = 0, s = 0, run = 0;
  for (const ch of q) {
    const j = n.indexOf(ch, at);
    if (j < 0) return -1;
    run = j === at ? run + 1 : 0;
    s += 10 + run * 6 - (j - at);
    at = j + 1;
  }
  return Math.max(1, s);
}

export const CANVAS = "__canvas";

export interface SearchOptions {
  /** The dialog's name, for a picker. */
  title?: string;
  placeholder?: string;
  /** Which items can be picked. */
  only?: (it: Item) => boolean;
  /** What picking does. Searching flies to the item. */
  onPick?: (id: Id) => void;
  /** Offer the canvas itself as the first choice. */
  canvas?: boolean;
}

export function openSearch(opts: SearchOptions = {}) {
  if (document.querySelector(".search-backdrop")) return;
  const back = document.activeElement as HTMLElement | null;
  const title = opts.title ?? "Search";
  const input = h("input.search-input", { type: "search", placeholder: opts.placeholder ?? "Search files, folders and notes", "aria-label": title, autocomplete: "off", spellcheck: "false" });
  const results = h("div.results", { role: "listbox", "aria-label": "Results" });
  const box = h("div.search", { role: "dialog", "aria-modal": "true", "aria-label": title }, h("div.search-row", {}, icon(opts.onPick ? "folder" : "search", 18), input, h("kbd", {}, "Esc")), results);
  const root = h("div.search-backdrop", {}, box);
  document.body.append(root);
  requestAnimationFrame(() => root.classList.add("on"));
  input.focus();

  let found: Id[] = [];
  let active = 0;
  const close = () => {
    root.remove();
    back?.focus?.({ preventScroll: true });
  };
  const pick = (id: Id) => {
    root.remove();
    if (opts.onPick) opts.onPick(id);
    else reveal(id);
  };
  const where = (id: Id) => pathOf(store.doc, id).map((p) => p.name).join(" / ") || "Canvas";
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    const items = Object.values(store.doc.items).filter((it) => !opts.only || opts.only(it));
    let list: { it: Item; s: number; snippet?: string }[];
    const full = (it: Item) => [...pathOf(store.doc, it.id).map((p) => p.name), it.name].join("\u0000");
    if (!q && opts.only) list = items.sort((a, b) => full(a).localeCompare(full(b), undefined, { numeric: true })).map((it) => ({ it, s: 0 }));
    else if (!q) list = items.sort((a, b) => b.at - a.at).slice(0, 10).map((it) => ({ it, s: 0 }));
    else {
      list = [];
      for (const it of items) {
        const s = score(it.name, q);
        if (s > 0) list.push({ it, s });
        else if (it.kind === "note") {
          const i = it.text.toLowerCase().indexOf(q);
          if (i >= 0) list.push({ it, s: 0.5, snippet: `…${it.text.slice(Math.max(0, i - 24), i + q.length + 36).replace(/\s+/g, " ")}…` });
        }
      }
      list.sort((a, b) => b.s - a.s);
      list = list.slice(0, 40);
    }
    found = list.map((r) => r.it.id);
    active = Math.min(active, Math.max(0, found.length - 1));
    const canvasRow = opts.canvas && (!q || "canvas".includes(q));
    if (canvasRow) found.unshift(CANVAS);
    const rows: HTMLElement[] = list.map(({ it, snippet }, n) => {
      const i = n + (canvasRow ? 1 : 0);
      const b = h("button.result", { type: "button", role: "option", "aria-selected": String(i === active), id: `r-${it.id}` },
        icon(iconFor(it), 16),
        h("span.rt", {}, h("span.nm", {}, it.name), h("span.where", {}, snippet ?? `${kindLabel(it)} · ${where(it.id)}`)));
      b.addEventListener("click", () => pick(it.id));
      return b;
    });
    if (canvasRow) {
      const b = h("button.result", { type: "button", role: "option", "aria-selected": String(active === 0), id: `r-${CANVAS}` }, icon("grid", 16), h("span.rt", {}, h("span.nm", {}, "The canvas"), h("span.where", {}, "Out of every folder")));
      b.addEventListener("click", () => pick(CANVAS));
      rows.unshift(b);
    }
    if (!q && !opts.only) rows.unshift(h("div.rhead", {}, "Recent"));
    if (!q && opts.only) rows.unshift(h("div.rhead", {}, title));
    if (q && !rows.length) rows.push(h("div.empty", {}, `Nothing called "${input.value.trim()}"`));
    if (!q && opts.only && !rows.some((r) => r.classList.contains("result"))) rows.push(h("div.empty", {}, "No folders to move it to"));
    results.replaceChildren(...rows);
    mark();
  };
  const mark = () => {
    results.querySelectorAll<HTMLElement>(".result").forEach((r, i) => {
      if (!r.dataset.bound) {
        r.dataset.bound = "1";
        r.addEventListener("pointermove", () => {
          if (active === i) return;
          active = i;
          mark();
        });
      }
      r.setAttribute("aria-selected", String(i === active));
      if (i === active) r.scrollIntoView({ block: "nearest" });
    });
    input.setAttribute("aria-activedescendant", found[active] ? `r-${found[active]}` : "");
  };
  input.addEventListener("input", () => {
    active = 0;
    draw();
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") active = Math.min(found.length - 1, active + 1);
    else if (e.key === "ArrowUp") active = Math.max(0, active - 1);
    else if (e.key === "Enter") return found[active] && pick(found[active]);
    else if (e.key === "Escape") return close();
    else return;
    e.preventDefault();
    mark();
  });
  root.addEventListener("pointerdown", (e) => {
    if (e.target === root) close();
  });
  draw();
}
