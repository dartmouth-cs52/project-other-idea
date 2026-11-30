// Draws the map as DOM: one element per item, nested the way the folders nest, all inside one world element the
// camera moves. Real elements, not a <canvas>, so a guide like Haptic can read every file and folder by its name.

import { cam, onSettle, visibleWorld } from "./camera.ts";
import { loadUrl, urlNow } from "./files.ts";
import { h, icon, iconFor } from "./icons.ts";
import { CAPTION, extOf, type FileItem, type Folder, type Id, INSET, type Item, kindLabel, type Note, ROOT, sizeLabel, worldRect } from "./model.ts";
import { store } from "./store.ts";

const els = new Map<Id, HTMLElement>();
/** What each element was last drawn with, so a redraw touches only what changed. */
const drawn = new WeakMap<HTMLElement, string>();
/** Items being dragged: they live in the drag layer until they land. */
export const lifted = new Set<Id>();

let rootKids!: HTMLElement;
export let dragLayer!: HTMLElement;

export function initView(world: HTMLElement) {
  rootKids = h("div.root-kids");
  dragLayer = h("div.drag-layer");
  world.append(rootKids, dragLayer);
  onSettle(refreshDetail);
}

export const elOf = (id: Id) => els.get(id);

export function idOf(target: EventTarget | null): Id | null {
  const el = (target as Element | null)?.closest?.("[data-id]");
  return el ? (el as HTMLElement).dataset.id ?? null : null;
}

/** The element a folder's children go in. */
export function kidsBox(id: Id | null): HTMLElement {
  if (!id) return rootKids;
  return els.get(id)!.querySelector(":scope > .folder-kids") as HTMLElement;
}

/** Hands dragged items back to the view, to be put in their folders on the next sync. */
export function release(ids: Id[]) {
  for (const id of ids) {
    lifted.delete(id);
    const el = els.get(id);
    if (el) drawn.delete(el);
  }
}

export function sync() {
  const { doc } = store;
  for (const [id, el] of els) {
    if (!doc.items[id]) {
      el.remove();
      els.delete(id);
    }
  }
  for (const it of Object.values(doc.items)) {
    let el = els.get(it.id);
    if (!el || el.dataset.kind !== it.kind) {
      el?.remove();
      el = create(it);
      els.set(it.id, el);
    }
    update(el, it);
  }
  order(null);
  refreshDetail();
}

function order(parent: Id | null) {
  const box = kidsBox(parent);
  const want = store.doc.kids[parent ?? ROOT] ?? [];
  let i = 0;
  let cur = box.firstElementChild;
  for (const id of want) {
    if (lifted.has(id)) continue;
    const el = els.get(id)!;
    if (cur !== el) box.insertBefore(el, cur);
    else cur = cur.nextElementSibling;
    i++;
  }
  // Whatever is left after the wanted ones moved to another folder. That folder's pass puts it back in.
  while (box.children.length > i) box.children[i].remove();
  for (const id of want) if (store.doc.items[id]?.kind === "folder") order(id);
}

function create(it: Item): HTMLElement {
  const el = h("div.item", { "data-id": it.id, "data-kind": it.kind });
  if (it.kind === "folder") {
    el.setAttribute("role", "group");
    el.append(
      h("div.folder-bg"),
      h("div.folder-head", { role: "button", tabindex: -1 }, icon("folder", 15), h("span.nm"), h("span.count")),
      h("div.folder-kids"),
    );
  } else if (it.kind === "note") {
    el.setAttribute("role", "button");
    el.tabIndex = -1;
    el.append(h("div.note-head", {}, icon("text", 13), h("span.nm")), h("div.note-body"));
  } else {
    el.setAttribute("role", "button");
    el.tabIndex = -1;
    el.append(h("div.pic"), h("div.cap", {}, h("span.nm"), h("span.meta")));
  }
  return el;
}

function update(el: HTMLElement, it: Item) {
  const sel = store.sel.has(it.id);
  const key = JSON.stringify(it) + (sel ? "s" : "") + (store.editing === it.id ? "e" : "");
  if (drawn.get(el) === key) return;
  drawn.set(el, key);
  el.classList.toggle("sel", sel);
  if (!lifted.has(it.id)) place(el, it);
  if (it.kind === "folder") drawFolder(el, it);
  else if (it.kind === "note") drawNote(el, it);
  else drawFile(el, it);
}

/** Puts an element where its item is, in its parent's units. */
export function place(el: HTMLElement, it: Item, x = it.x, y = it.y) {
  if (it.kind === "folder") {
    el.style.transform = `translate(${x}px, ${y}px) scale(${it.s})`;
    el.style.width = `${it.w / it.s}px`;
    el.style.height = `${it.h / it.s}px`;
  } else {
    el.style.transform = `translate(${x}px, ${y}px)`;
    el.style.width = `${it.w}px`;
    el.style.height = `${it.h}px`;
  }
}

function drawFolder(el: HTMLElement, f: Folder) {
  el.dataset.tint = f.tint;
  el.setAttribute("aria-label", `${f.name}, folder`);
  const head = el.querySelector(":scope > .folder-head") as HTMLElement;
  head.setAttribute("aria-label", `${f.name} folder`);
  (head.querySelector(".nm") as HTMLElement).textContent = f.name;
  const n = store.doc.kids[f.id]?.length ?? 0;
  (head.querySelector(".count") as HTMLElement).textContent = n ? String(n) : "Empty";
  el.classList.toggle("empty", !n);
}

function drawNote(el: HTMLElement, n: Note) {
  el.dataset.tint = n.tint;
  el.setAttribute("aria-label", `${n.name}, note`);
  (el.querySelector(".note-head .nm") as HTMLElement).textContent = n.name;
  const body = el.querySelector(".note-body") as HTMLElement;
  if (store.editing === n.id) return;
  body.replaceChildren(...renderText(n.text));
}

/** A light reading of Markdown: headings, bullets and numbered lines. Built from text nodes, never HTML. */
export function renderText(text: string): Node[] {
  const out: Node[] = [];
  for (const line of text.split("\n")) {
    const t = line.trimEnd();
    if (!t) out.push(h("div.gap"));
    else if (/^#{1,3} /.test(t)) out.push(h("div.h", {}, t.replace(/^#+ /, "")));
    else if (/^[-*] /.test(t)) out.push(h("div.li", {}, t.slice(2)));
    else if (/^\d+\. /.test(t)) out.push(h("div.li.num", { "data-n": t.split(".")[0] }, t.replace(/^\d+\. /, "")));
    else out.push(h("div.p", {}, t));
  }
  return out;
}

function drawFile(el: HTMLElement, f: FileItem) {
  el.dataset.type = f.type;
  el.setAttribute("aria-label", `${f.name}, ${kindLabel(f)}`);
  (el.querySelector(".cap .nm") as HTMLElement).textContent = f.name;
  (el.querySelector(".cap .meta") as HTMLElement).textContent = f.type === "pdf" && f.pages ? `${f.pages} pages · ${sizeLabel(f.bytes)}` : sizeLabel(f.bytes);
  const pic = el.querySelector(".pic") as HTMLElement;
  pic.style.height = `${f.h - INSET - CAPTION}px`;
  // A picture the seed drew is its own preview, whatever kind of file it stands for.
  const shows = f.thumb ?? (f.src && (f.type === "image" || "gen" in f.src) ? f.src : undefined);
  if (shows) {
    let img = pic.querySelector("img");
    if (!img) {
      pic.replaceChildren((img = h("img", { draggable: "false", alt: "", decoding: "async" })));
      pic.classList.remove("generic");
      if (f.type === "video") pic.append(h("div.play"));
    }
    setImg(img, shows);
  } else if (!pic.classList.contains("generic")) {
    pic.classList.add("generic");
    pic.replaceChildren(icon(iconFor(f), 30, 1.4), h("span.ext", {}, extOf(f.name).toUpperCase() || "FILE"));
  }
}

function setImg(img: HTMLImageElement, src: FileItem["src"]) {
  const now = urlNow(src);
  if (now) {
    if (img.getAttribute("src") !== now) img.src = now;
    return;
  }
  void loadUrl(src).then((u) => {
    if (u && img.getAttribute("src") !== u) img.src = u;
  });
}

/**
 * Once the camera stops: a photo dropped in from the computer is drawn from its small copy until it is big on the
 * screen, then from the original, so zooming into one shows it at full size.
 */
export function refreshDetail() {
  const v = visibleWorld();
  const dpr = devicePixelRatio || 1;
  for (const it of Object.values(store.doc.items)) {
    if (it.kind !== "file" || it.type !== "image" || !it.thumb || !it.src || "gen" in it.src) continue;
    const el = els.get(it.id);
    const img = el?.querySelector(".pic img") as HTMLImageElement | null;
    if (!img) continue;
    const r = worldRect(store.doc, it.id);
    const on = r.x < v.x + v.w && r.x + r.w > v.x && r.y < v.y + v.h && r.y + r.h > v.y;
    const big = r.w * cam.z * dpr > 700;
    setImg(img, on && big ? it.src : it.thumb);
  }
}
