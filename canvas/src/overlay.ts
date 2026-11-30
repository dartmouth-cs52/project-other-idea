// What is drawn over the canvas in screen pixels, so it stays crisp and the same size at any zoom: the outline of
// what is selected and its handles, the hover outline, the selection box, the folder a drag will land in, and the bar
// of actions over a selection.

import { onCamera, screenRect, view } from "./camera.ts";
import { h, icon, type IconName } from "./icons.ts";
import { bboxOf, type Id, type Rect, TINTS, worldRect } from "./model.ts";
import { on, store } from "./store.ts";

export type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

const ui = {
  root: null as unknown as HTMLElement,
  hover: h("div.hover-box"),
  boxes: h("div.sel-boxes"),
  frame: h("div.sel-frame"),
  handles: new Map<Handle, HTMLElement>(),
  marquee: h("div.marquee"),
  drop: h("div.drop-box", {}, h("span.drop-label")),
  badge: h("div.size-badge"),
  bar: h("div.actions", { role: "toolbar", "aria-label": "Selection actions" }),
};

const state = {
  hover: null as Id | null,
  marquee: null as Rect | null,
  drop: null as { id: Id | null; label: string } | null,
  busy: false,
  badge: null as string | null,
};

export interface Act {
  label: string;
  icon: IconName;
  run: (ev: MouseEvent) => void;
  text?: boolean;
  danger?: boolean;
  kbd?: string;
}
let actionsFor: (ids: Id[]) => Act[] = () => [];
export const setActions = (fn: (ids: Id[]) => Act[]) => (actionsFor = fn);

export function initOverlay(root: HTMLElement) {
  ui.root = root;
  for (const k of HANDLES) {
    const el = h("div.handle", { "data-handle": k, "aria-hidden": "true" });
    ui.handles.set(k, el);
    ui.frame.append(el);
  }
  root.append(ui.hover, ui.boxes, ui.frame, ui.drop, ui.marquee, ui.badge, ui.bar);
  onCamera(draw);
  on((what) => {
    if (what.has("sel") || what.has("doc") || what.has("edit")) buildBar();
    draw();
  });
}

export const setHover = (id: Id | null) => {
  if (state.hover === id) return;
  state.hover = id;
  draw();
};
export const setMarquee = (r: Rect | null) => {
  state.marquee = r;
  draw();
};
export const setDrop = (d: { id: Id | null; label: string } | null) => {
  state.drop = d;
  draw();
};
/** Hides the action bar and handles while something is moving. */
export const setBusy = (b: boolean) => {
  state.busy = b;
  draw();
};
export const setBadge = (text: string | null) => {
  state.badge = text;
  draw();
};

/** Which handles an item gets: a picture keeps its shape, so it gets corners only. */
function handlesFor(id: Id): Handle[] {
  const it = store.doc.items[id];
  if (it?.kind === "file") return ["nw", "ne", "se", "sw"];
  return HANDLES;
}

function put(el: HTMLElement, r: Rect) {
  el.style.transform = `translate(${Math.round(r.x)}px, ${Math.round(r.y)}px)`;
  el.style.width = `${Math.round(r.w)}px`;
  el.style.height = `${Math.round(r.h)}px`;
}

const show = (el: HTMLElement, on: boolean) => el.classList.toggle("on", on);

export function draw() {
  const { doc, sel } = store;
  const ids = [...sel].filter((id) => doc.items[id]);
  // Hover.
  const hv = state.hover && doc.items[state.hover] && !sel.has(state.hover) && !state.busy ? screenRect(worldRect(doc, state.hover)) : null;
  show(ui.hover, !!hv);
  if (hv) put(ui.hover, hv);
  // One outline per selected item, and one frame around them all.
  while (ui.boxes.children.length < ids.length) ui.boxes.append(h("div.sel-box"));
  while (ui.boxes.children.length > ids.length) ui.boxes.lastElementChild!.remove();
  const rects = ids.map((id) => screenRect(worldRect(doc, id)));
  rects.forEach((r, i) => put(ui.boxes.children[i] as HTMLElement, r));
  ui.boxes.classList.toggle("many", ids.length > 1);
  const all = bboxOf(rects);
  show(ui.frame, !!all);
  if (all) {
    put(ui.frame, all);
    const single = ids.length === 1 && store.editing !== ids[0] && !state.busy && Math.min(all.w, all.h) >= 18;
    const allowed = single ? handlesFor(ids[0]) : [];
    for (const [k, el] of ui.handles) show(el, allowed.includes(k));
    ui.frame.classList.toggle("multi", ids.length > 1);
  }
  // The selection box being dragged out.
  show(ui.marquee, !!state.marquee);
  if (state.marquee) put(ui.marquee, state.marquee);
  // Where a drag will land.
  const dropRect = state.drop?.id && doc.items[state.drop.id] ? screenRect(worldRect(doc, state.drop.id)) : null;
  show(ui.drop, !!dropRect);
  if (dropRect) {
    put(ui.drop, dropRect);
    (ui.drop.firstElementChild as HTMLElement).textContent = state.drop!.label;
  }
  show(ui.badge, !!(state.badge && all));
  if (state.badge && all) {
    ui.badge.textContent = state.badge;
    ui.badge.style.transform = `translate(${Math.round(all.x + all.w / 2)}px, ${Math.round(all.y + all.h + 10)}px) translateX(-50%)`;
  }
  // The action bar sits over the selection, or under it when there is no room above.
  const barOn = !!all && !state.busy && ui.bar.childElementCount > 0 && all.x < view.w && all.x + all.w > 0 && all.y < view.h && all.y + all.h > 0;
  show(ui.bar, barOn);
  if (barOn && all) {
    if (!barSize.w) barSize = { w: ui.bar.offsetWidth, h: ui.bar.offsetHeight };
    const bw = barSize.w, bh = barSize.h;
    let x = all.x + all.w / 2 - bw / 2;
    let y = all.y - bh - 12;
    if (y < 64) y = all.y + all.h + 12;
    if (y + bh > view.h - 72) y = Math.max(64, Math.min(all.y + 12, view.h - 72 - bh));
    x = Math.max(12, Math.min(view.w - bw - 12, x));
    ui.bar.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }
}

let barSize = { w: 0, h: 0 };

function buildBar() {
  barSize = { w: 0, h: 0 };
  const ids = [...store.sel].filter((id) => store.doc.items[id]);
  if (!ids.length || store.editing) {
    ui.bar.replaceChildren();
    return;
  }
  const acts = actionsFor(ids);
  const kids: HTMLElement[] = [];
  if (ids.length > 1) kids.push(h("span.count", {}, `${ids.length} selected`));
  for (const a of acts) {
    const b = h(`button.act${a.text ? ".text" : ""}${a.danger ? ".danger" : ""}`, { type: "button", "aria-label": a.label, title: a.kbd ? `${a.label} (${a.kbd})` : a.label }, icon(a.icon, 15), a.text ? h("span", {}, a.label) : null);
    b.addEventListener("click", (ev) => {
      ev.stopPropagation();
      a.run(ev);
    });
    kids.push(b);
  }
  ui.bar.replaceChildren(...kids);
}

/** A small popover of folder and note colours, under a button. */
export function tintPicker(anchor: HTMLElement, current: string | undefined, pick: (t: (typeof TINTS)[number]) => void) {
  document.querySelector(".tint-pop")?.remove();
  const r = anchor.getBoundingClientRect();
  const pop = h("div.tint-pop", { role: "menu", "aria-label": "Colour" });
  for (const t of TINTS) {
    const b = h("button.swatch", { type: "button", role: "menuitemradio", "aria-checked": String(t === current), "aria-label": t[0].toUpperCase() + t.slice(1), "data-tint": t });
    b.addEventListener("click", () => {
      pick(t);
      pop.remove();
    });
    pop.append(b);
  }
  pop.style.left = `${Math.round(r.left + r.width / 2)}px`;
  pop.style.top = `${Math.round(r.bottom + 8)}px`;
  document.body.append(pop);
  const close = (ev: PointerEvent) => {
    if (!pop.contains(ev.target as Node)) {
      pop.remove();
      removeEventListener("pointerdown", close, true);
    }
  };
  setTimeout(() => addEventListener("pointerdown", close, true));
}
