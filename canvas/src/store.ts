// The app's state: the map, what is selected, the tool, and undo. Anything that changes it calls `emit`, and the
// views redraw once per frame for everything that changed in it.

import { type Doc, emptyDoc, type Id } from "./model.ts";
import { saveDoc } from "./db.ts";

export type Tool = "select" | "hand";
export type Change = "doc" | "sel" | "tool" | "edit";

export const store = {
  doc: emptyDoc() as Doc,
  sel: new Set<Id>(),
  tool: "select" as Tool,
  /** The note being typed in, if any. */
  editing: null as Id | null,
};

type Listener = (changed: Set<Change>) => void;
const listeners: Listener[] = [];
let pending: Set<Change> | null = null;

export function on(fn: Listener) {
  listeners.push(fn);
}

export function emit(...what: Change[]) {
  if (!pending) {
    pending = new Set();
    queueMicrotask(flush);
  }
  for (const w of what) pending.add(w);
  if (what.includes("doc")) scheduleSave();
}

/** Runs the listeners now, for code that needs the screen up to date before it goes on. */
export function flush() {
  const p = pending;
  pending = null;
  if (p) for (const l of listeners) l(p);
}

const past: string[] = [];
const future: string[] = [];

export const snapshot = () => JSON.stringify(store.doc);

/** Changes the map as one step of undo. */
export function commit(fn: (doc: Doc) => void) {
  const before = snapshot();
  fn(store.doc);
  remember(before);
  emit("doc");
}

/** Records a step of undo for a change already made, given the map from before it. */
export function remember(before: string) {
  if (before === snapshot()) return;
  past.push(before);
  if (past.length > 200) past.shift();
  future.length = 0;
}

export function undo() {
  const prev = past.pop();
  if (prev === undefined) return false;
  future.push(snapshot());
  store.doc = JSON.parse(prev);
  afterJump();
  return true;
}

export function redo() {
  const next = future.pop();
  if (next === undefined) return false;
  past.push(snapshot());
  store.doc = JSON.parse(next);
  afterJump();
  return true;
}

function afterJump() {
  for (const id of [...store.sel]) if (!store.doc.items[id]) store.sel.delete(id);
  store.editing = null;
  emit("doc", "sel", "edit");
}

export function replaceDoc(doc: Doc) {
  store.doc = doc;
  store.sel.clear();
  store.editing = null;
  past.length = 0;
  future.length = 0;
  emit("doc", "sel", "edit");
}

export function select(ids: Iterable<Id>) {
  const next = new Set(ids);
  if (next.size === store.sel.size && [...next].every((i) => store.sel.has(i))) return;
  store.sel = next;
  emit("sel");
}

export function setTool(t: Tool) {
  if (store.tool === t) return;
  store.tool = t;
  emit("tool");
}

export function setEditing(id: Id | null) {
  store.editing = id;
  emit("edit");
}

let saveTimer = 0;
let saved = true;
const savedListeners: ((saved: boolean) => void)[] = [];
export const onSaved = (fn: (saved: boolean) => void) => savedListeners.push(fn);

function scheduleSave() {
  if (saved) {
    saved = false;
    for (const l of savedListeners) l(false);
  }
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(async () => {
    await saveDoc(store.doc);
    saved = true;
    for (const l of savedListeners) l(true);
  }, 350);
}

/** Saves right away, before the page goes. */
export function saveNow() {
  clearTimeout(saveTimer);
  return saveDoc(store.doc);
}
