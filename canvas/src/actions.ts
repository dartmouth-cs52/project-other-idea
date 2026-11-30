// Everything a person can do to the map, as plain functions: the toolbar, the action bar, menus, keys and drops all
// call these.

import { cam, flyTo, onCamera, smoothZoomAt, toWorld, view, visibleWorld } from "./camera.ts";
import { type Incoming, toNodes } from "./files.ts";
import { stepFor } from "./grid.ts";
import { mount } from "./layout.ts";
import {
  addItem, bboxOf, type Doc, fitFolder, type Folder, frameOf, HEAD, holds, type Id, type Item, moveInto, newId, type Note, PAD,
  type Rect, removeItem, reparent, ROOT, type Tint, worldRect,
} from "./model.ts";
import { type Act, setActions, tintPicker } from "./overlay.ts";
import { commit, emit, redo, remember, select, setEditing, snapshot, store, undo } from "./store.ts";
import { closeMenu, type MenuItem, openMenu } from "./ui/menu.ts";
import { toast } from "./ui/toast.ts";
import { CANVAS, openSearch } from "./ui/search.ts";
import { openViewer } from "./ui/viewer.ts";
import { elOf } from "./view.ts";

const doc = () => store.doc;

/** The innermost folder under a point in the world, leaving out some items and what they hold. */
export function folderAt(p: { x: number; y: number }, skip: Set<Id> = new Set()): Id | null {
  let best: Id | null = null;
  let bestDepth = -1;
  const walk = (parent: Id | null, depth: number) => {
    for (const id of doc().kids[parent ?? ROOT] ?? []) {
      const it = doc().items[id];
      if (it.kind !== "folder" || skip.has(id)) continue;
      const r = worldRect(doc(), id);
      if (p.x < r.x || p.y < r.y || p.x > r.x + r.w || p.y > r.y + r.h) continue;
      if (depth >= bestDepth) {
        best = id;
        bestDepth = depth;
      }
      walk(id, depth + 1);
    }
  };
  walk(null, 0);
  return best;
}

/** The selection without anything inside another selected folder. */
export function topSelected(ids: Iterable<Id> = store.sel): Id[] {
  const list = [...ids].filter((id) => doc().items[id]);
  return list.filter((id) => !list.some((o) => o !== id && holds(doc(), o, id)));
}

const centre = () => toWorld(view.w / 2, view.h / 2);

/** A spot in a parent's units for a new item of this size centred on a world point, on the grid. */
function spotIn(parent: Id | null, p: { x: number; y: number }, w: number, h: number) {
  const f = frameOf(doc(), parent);
  const step = stepFor(cam.z * f.s, 6);
  const snap = (v: number) => Math.round(v / step) * step;
  return { x: snap((p.x - f.ox) / f.s - w / 2), y: snap((p.y - f.oy) / f.s - h / 2) };
}

function uniqueName(parent: Id | null, base: string) {
  const names = new Set((doc().kids[parent ?? ROOT] ?? []).map((k) => doc().items[k]?.name));
  if (!names.has(base)) return base;
  const m = /^(.*?)(\.[^.]+)?$/.exec(base)!;
  for (let i = 2; ; i++) {
    const n = `${m[1]} ${i}${m[2] ?? ""}`;
    if (!names.has(n)) return n;
  }
}

export function createNote(at?: { x: number; y: number }) {
  const p = at ?? centre();
  const parent = folderAt(p);
  const w = 280, h = 200;
  const spot = spotIn(parent, p, w, h);
  const note: Note = { id: newId(), parent, ...spot, w, h, name: uniqueName(parent, "Untitled.txt"), at: Date.now(), kind: "note", text: "", tint: "sand" };
  commit((d) => {
    addItem(d, note);
    fitFolder(d, parent);
  });
  select([note.id]);
  startEdit(note.id);
}

export function createFolder(at?: { x: number; y: number }) {
  const p = at ?? centre();
  const parent = folderAt(p);
  const w = 440, h = 300;
  const spot = spotIn(parent, p, w, h);
  const f: Folder = { id: newId(), parent, ...spot, w, h, name: uniqueName(parent, "New folder"), at: Date.now(), kind: "folder", s: 1, tint: "sky" };
  commit((d) => {
    addItem(d, f);
    fitFolder(d, parent);
  });
  select([f.id]);
  startRename(f.id);
}

/** Puts the selected items in a new folder drawn around them. */
export function groupSelection() {
  const ids = topSelected();
  if (!ids.length) return;
  const parent = doc().items[ids[0]].parent;
  const id = newId();
  commit((d) => {
    for (const i of ids) if (d.items[i].parent !== parent) reparent(d, i, parent);
    const box = bboxOf(ids.map((i) => d.items[i]))!;
    const list = d.kids[parent ?? ROOT];
    const at = Math.min(...ids.map((i) => list.indexOf(i)));
    const f: Folder = { id, parent, x: box.x - PAD, y: box.y - HEAD - 8, w: box.w + PAD * 2, h: box.h + HEAD + 8 + PAD, name: uniqueName(parent, "New folder"), at: Date.now(), kind: "folder", s: 1, tint: "sky" };
    addItem(d, f, at);
    for (const i of ids) reparent(d, i, id);
    fitFolder(d, id);
  });
  select([id]);
  startRename(id);
}

/** Takes everything out of a folder, where it is, and removes the folder. */
export function ungroup(id: Id) {
  const f = doc().items[id];
  if (f?.kind !== "folder") return;
  const kids = [...(doc().kids[id] ?? [])];
  commit((d) => {
    const at = d.kids[f.parent ?? ROOT].indexOf(id);
    kids.forEach((k, n) => reparent(d, k, f.parent, at + 1 + n));
    removeItem(d, id);
    fitFolder(d, f.parent);
  });
  select(kids);
}

export function deleteSelection() {
  const ids = topSelected();
  if (!ids.length) return;
  const name = ids.length === 1 ? doc().items[ids[0]].name : `${ids.length} items`;
  commit((d) => ids.forEach((i) => removeItem(d, i)));
  select([]);
  toast(`Deleted ${name}`, () => undo());
}

function cloneInto(d: Doc, id: Id, parent: Id | null, dx: number, dy: number, index?: number): Id {
  const src = d.items[id];
  const copy = { ...structuredClone(src), id: newId(), parent, x: src.x + dx, y: src.y + dy, at: Date.now() } as Item;
  addItem(d, copy, index);
  for (const k of d.kids[id] ?? []) cloneInto(d, k, copy.id, 0, 0);
  return copy.id;
}

export function duplicateSelection() {
  const ids = topSelected();
  if (!ids.length) return;
  const made: Id[] = [];
  commit((d) => {
    for (const i of ids) {
      const it = d.items[i];
      const list = d.kids[it.parent ?? ROOT];
      const c = cloneInto(d, i, it.parent, 24, 24, list.indexOf(i) + 1);
      d.items[c].name = uniqueName(it.parent, it.name);
      made.push(c);
      fitFolder(d, it.parent);
    }
  });
  select(made);
}

export function bringToFront(ids: Id[]) {
  commit((d) => {
    for (const i of ids) {
      const list = d.kids[d.items[i].parent ?? ROOT];
      list.splice(list.indexOf(i), 1);
      list.push(i);
    }
  });
}

export function setTint(ids: Id[], tint: Tint) {
  commit((d) => {
    for (const i of ids) {
      const it = d.items[i];
      if (it.kind !== "file") it.tint = tint;
    }
  });
}

/** Moves an item out of its folder, to just beside it. */
export function moveOut(id: Id) {
  const it = doc().items[id];
  const p = it?.parent ? (doc().items[it.parent] as Folder) : null;
  if (!p) return;
  commit((d) => {
    reparent(d, id, p.parent);
    it.x = p.x + p.w + 32;
    fitFolder(d, p.parent);
  });
  select([id]);
}

/** Asks which folder to move the selection into, for people and guides who would rather click than drag. */
export function moveToPicker() {
  const ids = topSelected();
  if (!ids.length) return;
  const name = ids.length === 1 ? doc().items[ids[0]].name : `${ids.length} items`;
  const here = new Set(ids.map((i) => doc().items[i].parent));
  openSearch({
    title: `Move ${name} to`,
    placeholder: "Find a folder",
    canvas: !here.has(null) || here.size > 1,
    only: (it) => it.kind === "folder" && !ids.some((i) => holds(doc(), i, it.id)) && !(here.size === 1 && here.has(it.id)),
    onPick: (target) => moveTo(ids, target === CANVAS ? null : target),
  });
}

/** Moves items into a folder, in rows under what is already there, at that folder's size of things as a drop does. */
export function moveTo(ids: Id[], target: Id | null) {
  commit((d) => {
    const box = bboxOf((d.kids[target ?? ROOT] ?? []).filter((k) => !ids.includes(k)).map((k) => d.items[k]));
    const left = box ? box.x : PAD;
    let x = left, y = box ? box.y + box.h + 24 : HEAD + 8, row = 0;
    for (const id of ids) {
      const it = d.items[id];
      if (x > left && x + it.w > left + 1200) {
        x = left;
        y += row + 24;
        row = 0;
      }
      moveInto(d, id, target, x, y);
      x += it.w + 24;
      row = Math.max(row, it.h);
    }
    fitFolder(d, target);
  });
  select(ids);
  const where = target ? doc().items[target].name : "the canvas";
  toast(`Moved ${ids.length === 1 ? doc().items[ids[0]].name : `${ids.length} items`} to ${where}`, () => undo());
  flyTo(target ? worldRect(doc(), target) : bboxOf(ids.map((k) => worldRect(doc(), k)))!, { pad: 80 });
}

export function selectAll() {
  const first = topSelected()[0];
  const parent = first ? doc().items[first].parent : null;
  select(doc().kids[parent ?? ROOT] ?? []);
}

export function openItem(id: Id) {
  const it = doc().items[id];
  if (!it) return;
  if (it.kind === "folder") zoomTo(id);
  else if (it.kind === "note") startEdit(id);
  else openViewer(id);
}

/** Flies to an item, and selects it. */
export function reveal(id: Id) {
  if (!doc().items[id]) return;
  select([id]);
  zoomTo(id);
}

export function zoomTo(id: Id) {
  const it = doc().items[id];
  if (!it) return;
  flyTo(worldRect(doc(), id), { pad: it.kind === "folder" ? 56 : 96 });
}

export function zoomToFit() {
  const box = bboxOf((doc().kids[ROOT] ?? []).map((k) => worldRect(doc(), k)));
  if (box) flyTo(box, { pad: 72, maxZ: 1 });
}

export function zoomToSelection() {
  const box = bboxOf(topSelected().map((k) => worldRect(doc(), k)));
  if (box) flyTo(box, { pad: 96 });
  else zoomToFit();
}

export function zoomTo100() {
  const c = centre();
  flyTo({ x: c.x - view.w / 2, y: c.y - view.h / 2, w: view.w, h: view.h }, { pad: 0 });
}

export function zoomStep(dir: 1 | -1) {
  smoothZoomAt(view.w / 2, view.h / 2, dir > 0 ? 1.6 : 1 / 1.6);
}

/** Adds files from the computer at a point, into the folder under it. */
export async function importAt(incoming: Incoming[], p = centre()) {
  if (!incoming.length) return;
  toast(`Adding ${count(incoming)}…`);
  const nodes = await toNodes(incoming);
  if (!nodes.length) return;
  const parent = folderAt(p);
  const start = spotIn(parent, p, 0, 0);
  const made: Id[] = [];
  commit((d) => {
    let x = start.x, y = start.y, row = 0;
    const wrap = Math.max(1, Math.ceil(Math.sqrt(nodes.length))) * 260;
    for (const n of nodes) {
      const it = mount(d, n, parent, 0, 0);
      if (x > start.x && x + it.w > start.x + wrap) {
        x = start.x;
        y += row + 24;
        row = 0;
      }
      it.x = x;
      it.y = y;
      x += it.w + 24;
      row = Math.max(row, it.h);
      made.push(it.id);
    }
    fitFolder(d, parent);
  });
  select(made);
  toast(`Added ${count(incoming)}`);
  // If they landed somewhere hard to see, go to them.
  const box = bboxOf(made.map((k) => worldRect(doc(), k)))!;
  const v = visibleWorld();
  if (box.w * cam.z < 60 || box.x > v.x + v.w || box.y > v.y + v.h || box.x + box.w < v.x || box.y + box.h < v.y) flyTo(box, { pad: 120, maxZ: 1.5 });
}

function count(inc: Incoming[]) {
  let files = 0, folders = 0;
  const walk = (l: Incoming[]) => l.forEach((i) => (i.kids ? (folders++, walk(i.kids)) : files++));
  walk(inc);
  const parts = [];
  if (files) parts.push(`${files} file${files === 1 ? "" : "s"}`);
  if (folders) parts.push(`${folders} folder${folders === 1 ? "" : "s"}`);
  return parts.join(" and ");
}

// Typing in a note, in place on the canvas.

/** How many screen pixels one of an item's units takes. */
const screenScale = (id: Id) => cam.z * frameOf(doc(), doc().items[id].parent).s;

function onScreen(r: Rect) {
  const v = visibleWorld();
  return r.x >= v.x && r.y >= v.y + 56 / cam.z && r.x + r.w <= v.x + v.w && r.y + r.h <= v.y + v.h - 80 / cam.z;
}

/** Flies to an item first when it is too small or off the screen to work on, then runs `then`. */
function bringClose(id: Id, minScale: number, then: () => void) {
  const r = worldRect(doc(), id);
  if (screenScale(id) >= minScale && onScreen(r)) return then();
  const k = frameOf(doc(), doc().items[id].parent).s;
  flyTo(r, { pad: 140, maxZ: 1.15 / k, minZ: minScale / k });
  setTimeout(then, 560);
}

export function startEdit(id: Id) {
  const n = doc().items[id];
  if (n?.kind !== "note") return;
  bringClose(id, 0.85, () => {
    const el = elOf(id);
    if (!el || !doc().items[id]) return;
    select([id]);
    setEditing(id);
    const body = el.querySelector(".note-body") as HTMLElement;
    const ta = document.createElement("textarea");
    ta.className = "note-edit";
    ta.value = n.text;
    ta.spellcheck = true;
    ta.setAttribute("aria-label", `Text of ${n.name}`);
    body.replaceChildren(ta);
    ta.focus({ preventScroll: true });
    ta.setSelectionRange(ta.value.length, ta.value.length);
    const before = snapshot();
    ta.addEventListener("input", () => {
      n.text = ta.value;
      n.at = Date.now();
      emit("doc");
    });
    const finish = () => {
      if (store.editing !== id) return;
      setEditing(null);
      remember(before);
      emit("doc");
    };
    ta.addEventListener("blur", finish);
    ta.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape" || (e.key === "Enter" && (e.metaKey || e.ctrlKey))) {
        e.preventDefault();
        ta.blur();
      }
    });
  });
}

// Renaming, in a box over the name.

let renaming: { input: HTMLInputElement; id: Id } | null = null;
onCamera(() => renaming && placeRename());

function nameEl(id: Id) {
  const el = elOf(id);
  const it = doc().items[id];
  if (!el || !it) return null;
  return el.querySelector(it.kind === "folder" ? ":scope > .folder-head .nm" : it.kind === "note" ? ".note-head .nm" : ".cap .nm") as HTMLElement | null;
}

function placeRename() {
  if (!renaming) return;
  const target = nameEl(renaming.id);
  if (!target) return;
  const r = target.getBoundingClientRect();
  const inp = renaming.input;
  inp.style.left = `${Math.round(r.left - 8)}px`;
  inp.style.top = `${Math.round(r.top + r.height / 2 - 16)}px`;
  inp.style.width = `${Math.round(Math.max(220, r.width + 48))}px`;
}

export function startRename(id: Id) {
  if (!doc().items[id]) return;
  bringClose(id, 0.5, () => {
    const it = doc().items[id];
    if (!it) return;
    renaming?.input.blur();
    select([id]);
    const input = document.createElement("input");
    input.className = "rename";
    input.value = it.name;
    input.setAttribute("aria-label", `Rename ${it.name}`);
    document.body.append(input);
    renaming = { input, id };
    placeRename();
    input.focus({ preventScroll: true });
    const dot = it.kind === "folder" ? -1 : it.name.lastIndexOf(".");
    input.setSelectionRange(0, dot > 0 ? dot : it.name.length);
    let done = false;
    const end = (save: boolean) => {
      if (done) return;
      done = true;
      const name = input.value.trim();
      input.remove();
      renaming = null;
      if (save && name && name !== it.name) commit((d) => {
        const cur = d.items[id];
        if (cur) cur.name = name;
      });
    };
    input.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") end(true);
      else if (e.key === "Escape") end(false);
    });
    input.addEventListener("blur", () => end(true));
  });
}

// What the action bar offers for a selection.

setActions((ids): Act[] => {
  if (ids.length > 1) {
    return [
      { label: "Group into folder", icon: "group", text: true, kbd: "⌘G", run: groupSelection },
      { label: "Move to…", icon: "moveTo", kbd: "M", run: moveToPicker },
      { label: "Zoom to selection", icon: "zoomFit", kbd: "⇧2", run: zoomToSelection },
      { label: "Duplicate", icon: "copy", kbd: "⌘D", run: duplicateSelection },
      { label: "Delete", icon: "trash", danger: true, kbd: "⌫", run: deleteSelection },
    ];
  }
  const id = ids[0];
  const it = doc().items[id];
  const color: Act = { label: "Colour", icon: "palette", run: (e) => tintPicker(e.currentTarget as HTMLElement, it.kind !== "file" ? it.tint : undefined, (t) => setTint([id], t)) };
  const more: Act = { label: "More actions", icon: "more", run: (e) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    openMenu(r.left, r.bottom + 6, itemMenu(id));
  } };
  if (it.kind === "folder") return [
    { label: "Zoom in", icon: "open", text: true, kbd: "Enter", run: () => zoomTo(id) },
    { label: "Rename", icon: "pencil", kbd: "F2", run: () => startRename(id) },
    { label: "Move to…", icon: "moveTo", kbd: "M", run: moveToPicker },
    color,
    { label: "Delete", icon: "trash", danger: true, kbd: "⌫", run: deleteSelection },
    more,
  ];
  if (it.kind === "note") return [
    { label: "Edit", icon: "pencil", text: true, kbd: "Enter", run: () => startEdit(id) },
    { label: "Move to…", icon: "moveTo", kbd: "M", run: moveToPicker },
    { label: "Zoom to", icon: "locate", kbd: "⇧2", run: () => zoomTo(id) },
    color,
    { label: "Delete", icon: "trash", danger: true, kbd: "⌫", run: deleteSelection },
    more,
  ];
  return [
    { label: "Open", icon: "open", text: true, kbd: "Space", run: () => openViewer(id) },
    { label: "Move to…", icon: "moveTo", kbd: "M", run: moveToPicker },
    { label: "Zoom to", icon: "locate", kbd: "⇧2", run: () => zoomTo(id) },
    { label: "Rename", icon: "pencil", kbd: "F2", run: () => startRename(id) },
    { label: "Delete", icon: "trash", danger: true, kbd: "⌫", run: deleteSelection },
    more,
  ];
});

export function itemMenu(id: Id): MenuItem[] {
  const it = doc().items[id];
  if (!it) return [];
  const many = store.sel.size > 1 && store.sel.has(id);
  if (many) return [
    { label: "Group into folder", icon: "group", kbd: "⌘G", run: groupSelection },
    { label: "Move to…", icon: "moveTo", kbd: "M", run: moveToPicker },
    { label: "Duplicate", icon: "copy", kbd: "⌘D", run: duplicateSelection },
    { label: "Bring to front", icon: "front", run: () => bringToFront(topSelected()) },
    "-",
    { label: "Delete", icon: "trash", kbd: "⌫", danger: true, run: deleteSelection },
  ];
  return [
    { label: it.kind === "folder" ? "Zoom in" : it.kind === "note" ? "Edit" : "Open", icon: "open", kbd: it.kind === "file" ? "Space" : "Enter", run: () => openItem(id) },
    { label: "Zoom to", icon: "locate", kbd: "⇧2", run: () => zoomTo(id) },
    { label: "Rename", icon: "pencil", kbd: "F2", run: () => startRename(id) },
    { label: "Move to…", icon: "moveTo", kbd: "M", run: () => (select([id]), moveToPicker()) },
    { label: "Duplicate", icon: "copy", kbd: "⌘D", run: () => (select([id]), duplicateSelection()) },
    "-",
    ...(it.kind === "folder" ? [{ label: "Ungroup", icon: "ungroup" as const, kbd: "⇧⌘G", run: () => ungroup(id), disabled: !doc().kids[id]?.length }] : []),
    ...(it.parent ? [{ label: `Move out of ${doc().items[it.parent].name}`, icon: "front" as const, run: () => moveOut(id) }] : []),
    { label: "Bring to front", icon: "front", run: () => bringToFront([id]) },
    "-",
    { label: "Delete", icon: "trash", kbd: "⌫", danger: true, run: () => (select([id]), deleteSelection()) },
  ];
}

export function canvasMenu(p: { x: number; y: number }, pick: () => void): MenuItem[] {
  return [
    { label: "New note here", icon: "note", kbd: "N", run: () => createNote(p) },
    { label: "New folder here", icon: "folderPlus", kbd: "F", run: () => createFolder(p) },
    { label: "Add files here…", icon: "upload", run: pick },
    "-",
    { label: "Select all", icon: "grid", kbd: "⌘A", run: selectAll },
    { label: "Zoom to fit", icon: "zoomFit", kbd: "⇧1", run: zoomToFit },
    "-",
    { label: "Undo", icon: "reset", kbd: "⌘Z", run: () => undo() },
    { label: "Redo", icon: "reset", kbd: "⇧⌘Z", run: () => redo() },
  ];
}

export { closeMenu };
