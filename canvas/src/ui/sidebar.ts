// The map as a list, down the left: every folder and file, nested. Clicking a row flies the canvas to it, which is
// also how a guide can reach something far off the screen.

import { reveal } from "../actions.ts";
import { insets } from "../camera.ts";
import { h, icon, iconFor } from "../icons.ts";
import { type Id, pathOf, ROOT } from "../model.ts";
import { on, store } from "../store.ts";

const KEY = "canvas.open";
let open: Set<Id>;
let list!: HTMLElement;
let count!: HTMLElement;
let panel!: HTMLElement;

export function initSidebar(): HTMLElement {
  try {
    open = new Set(JSON.parse(localStorage.getItem(KEY) ?? "null") ?? []);
  } catch {
    open = new Set();
  }
  list = h("div.tree", { role: "tree", "aria-label": "Files and folders" });
  count = h("span.side-count");
  panel = h("aside.sidebar", { "aria-label": "Map" }, h("div.side-head", {}, h("h2", {}, "Map"), count), list);
  on((what) => {
    if (what.has("doc")) build();
    if (what.has("sel")) markSelected(true);
  });
  return panel;
}

export function setSidebar(show: boolean) {
  document.body.classList.toggle("side-open", show);
  insets.left = show && innerWidth > 640 ? 288 : 0;
  try {
    localStorage.setItem("canvas.side", show ? "1" : "0");
  } catch {
    // Not kept, then.
  }
}

export const sidebarOpen = () => document.body.classList.contains("side-open");

function remember() {
  try {
    localStorage.setItem(KEY, JSON.stringify([...open]));
  } catch {
    // Private windows can refuse storage; the tree still works.
  }
}

function build() {
  const { doc } = store;
  if (!open.size && !localStorage.getItem(KEY)) {
    const first = (doc.kids[ROOT] ?? []).find((id) => doc.items[id]?.kind === "folder");
    if (first) open.add(first);
  }
  const rows: HTMLElement[] = [];
  const walk = (parent: Id | null, depth: number) => {
    const kids = [...(doc.kids[parent ?? ROOT] ?? [])].sort((a, b) => {
      const A = doc.items[a], B = doc.items[b];
      return Number(B.kind === "folder") - Number(A.kind === "folder") || A.name.localeCompare(B.name, undefined, { numeric: true });
    });
    for (const id of kids) {
      const it = doc.items[id];
      const isFolder = it.kind === "folder";
      const expanded = isFolder && open.has(id);
      const n = doc.kids[id]?.length ?? 0;
      const row = h("div.row", { role: "treeitem", "aria-level": depth + 1, "aria-expanded": isFolder ? String(expanded) : null, "data-row": id, style: `--depth:${depth}` });
      const twist = h("button.twist", { type: "button", tabindex: -1, "aria-label": `${expanded ? "Collapse" : "Expand"} ${it.name}`, hidden: !isFolder || !n }, icon("chevron", 13, 2));
      twist.addEventListener("click", (e) => {
        e.stopPropagation();
        if (open.has(id)) open.delete(id);
        else open.add(id);
        remember();
        build();
      });
      const main = h("button.row-main", { type: "button", title: it.name }, icon(isFolder && expanded ? "folderOpen" : iconFor(it), 15), h("span.nm", {}, it.name), isFolder ? h("span.n", {}, String(n)) : null);
      if (isFolder) row.dataset.tint = it.tint;
      main.addEventListener("click", () => reveal(id));
      row.append(twist, main);
      rows.push(row);
      if (expanded) walk(id, depth + 1);
    }
  };
  walk(null, 0);
  list.replaceChildren(...rows);
  const total = Object.keys(doc.items).length;
  count.textContent = `${total} item${total === 1 ? "" : "s"}`;
  markSelected(false);
}

function markSelected(scroll: boolean) {
  const sel = store.sel;
  // Open the folders around a selected item so its row shows.
  let opened = false;
  for (const id of sel) for (const f of pathOf(store.doc, id)) if (!open.has(f.id)) {
    open.add(f.id);
    opened = true;
  }
  if (opened) {
    remember();
    build();
    return;
  }
  let first: HTMLElement | null = null;
  for (const row of list.children as HTMLCollectionOf<HTMLElement>) {
    const on = sel.has(row.dataset.row!);
    row.classList.toggle("sel", on);
    row.setAttribute("aria-selected", String(on));
    if (on && !first) first = row;
  }
  if (scroll && first && sidebarOpen()) first.scrollIntoView({ block: "nearest" });
}
