// The map: every folder, file and note, where each sits in its parent, and the geometry that turns a parent's
// coordinates into the world's.
//
// Each item's x, y, w and h are in its parent's content units. A folder also has a scale, s, for its own content: a
// folder drawn 300 wide with s = 0.5 has 600 units of room inside. Shrinking a folder by a corner changes s, so what is
// inside shrinks with it, the way a miniature does.

export type Id = string;

/** Where a file's bytes come from: drawn by the seed (`gen`), or a file someone dropped in, kept in IndexedDB (`blob`). */
export type Src = { gen: string } | { blob: string };

export type FileType = "image" | "pdf" | "video" | "audio" | "doc" | "sheet" | "model" | "archive" | "other";

export const TINTS = ["slate", "sky", "sage", "sand", "rose", "lilac"] as const;
export type Tint = (typeof TINTS)[number];

interface Base {
  id: Id;
  parent: Id | null;
  x: number;
  y: number;
  w: number;
  h: number;
  name: string;
  /** When it was added or last changed, in ms. */
  at: number;
}

export interface Folder extends Base {
  kind: "folder";
  s: number;
  tint: Tint;
}

export interface FileItem extends Base {
  kind: "file";
  type: FileType;
  bytes: number;
  src?: Src;
  /** A smaller copy for drawing, when the file has one. */
  thumb?: Src;
  /** Width over height of what the card shows. */
  ratio?: number;
  /** Pages, for a document. */
  pages?: number;
}

export interface Note extends Base {
  kind: "note";
  text: string;
  tint: Tint;
}

export type Item = Folder | FileItem | Note;

export interface Doc {
  items: Record<Id, Item>;
  /** Children of each folder in drawing order, last on top. The canvas itself is `ROOT`. */
  kids: Record<string, Id[]>;
}

export const ROOT = "root";

/** A folder's title bar, in its own content units. */
export const HEAD = 40;
/** Room kept between a folder's edge and what is in it, in its content units. */
export const PAD = 16;
/** The name under a file's picture, in the card's units. */
export const CAPTION = 30;
/** The frame around a file's picture. */
export const INSET = 6;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Frame {
  /** World position of the content's origin. */
  ox: number;
  oy: number;
  /** World units for one content unit. */
  s: number;
}

export function emptyDoc(): Doc {
  return { items: {}, kids: { [ROOT]: [] } };
}

export function kidsOf(doc: Doc, parent: Id | null): Id[] {
  const key = parent ?? ROOT;
  return (doc.kids[key] ??= []);
}

/** The world frame of a parent's content: the canvas itself for null. */
export function frameOf(doc: Doc, parent: Id | null): Frame {
  if (!parent) return { ox: 0, oy: 0, s: 1 };
  const f = doc.items[parent] as Folder | undefined;
  if (!f) return { ox: 0, oy: 0, s: 1 };
  const p = frameOf(doc, f.parent);
  return { ox: p.ox + f.x * p.s, oy: p.oy + f.y * p.s, s: p.s * f.s };
}

export function worldRect(doc: Doc, id: Id): Rect {
  const it = doc.items[id];
  const p = frameOf(doc, it.parent);
  return { x: p.ox + it.x * p.s, y: p.oy + it.y * p.s, w: it.w * p.s, h: it.h * p.s };
}

export function depthOf(doc: Doc, id: Id): number {
  let d = 0;
  for (let p = doc.items[id]?.parent; p; p = doc.items[p]?.parent) d++;
  return d;
}

/** Whether `a` is `b` or holds it, at any depth. */
export function holds(doc: Doc, a: Id, b: Id): boolean {
  for (let cur: Id | null = b; cur; cur = doc.items[cur]?.parent ?? null) if (cur === a) return true;
  return false;
}

/** The folders from the canvas down to an item's parent, outermost first. */
export function pathOf(doc: Doc, id: Id): Folder[] {
  const out: Folder[] = [];
  for (let p = doc.items[id]?.parent; p; p = doc.items[p]?.parent ?? null) out.unshift(doc.items[p] as Folder);
  return out;
}

export function descendants(doc: Doc, id: Id): Id[] {
  const out: Id[] = [];
  const walk = (p: Id) => {
    for (const k of doc.kids[p] ?? []) {
      out.push(k);
      walk(k);
    }
  };
  walk(id);
  return out;
}

export function bboxOf(rects: Rect[]): Rect | null {
  if (!rects.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rects) {
    x0 = Math.min(x0, r.x);
    y0 = Math.min(y0, r.y);
    x1 = Math.max(x1, r.x + r.w);
    y1 = Math.max(y1, r.y + r.h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** The box around a folder's children, in its content units. */
export function contentBox(doc: Doc, id: Id): Rect | null {
  return bboxOf((doc.kids[id] ?? []).map((k) => doc.items[k]));
}

/**
 * Grows a folder until everything in it sits inside, with room to spare, then its parents in turn. Never shrinks
 * one. A child that sticks out to the left or top moves the folder's edge out, and the children move the other way, so
 * nothing jumps on the screen.
 */
export function fitFolder(doc: Doc, id: Id | null) {
  for (let cur = id; cur; cur = doc.items[cur]?.parent ?? null) {
    const f = doc.items[cur];
    if (!f || f.kind !== "folder") return;
    const box = contentBox(doc, cur);
    if (!box) continue;
    const dx = Math.max(0, PAD - box.x);
    const dy = Math.max(0, HEAD + 4 - box.y);
    if (dx || dy) {
      for (const k of doc.kids[cur]) {
        doc.items[k].x += dx;
        doc.items[k].y += dy;
      }
      f.x -= dx * f.s;
      f.y -= dy * f.s;
      f.w += dx * f.s;
      f.h += dy * f.s;
    }
    const needW = (box.x + dx + box.w + PAD) * f.s;
    const needH = (box.y + dy + box.h + PAD) * f.s;
    if (needW > f.w) f.w = needW;
    if (needH > f.h) f.h = needH;
  }
}

/** The smallest a folder can be, in its own content units, without cutting off what is in it. */
export function minContent(doc: Doc, id: Id): { w: number; h: number; x0: number; y0: number } {
  const box = contentBox(doc, id);
  if (!box) return { w: 160, h: HEAD + 60, x0: Infinity, y0: Infinity };
  return { w: Math.max(160, box.x + box.w + PAD), h: Math.max(HEAD + 60, box.y + box.h + PAD), x0: box.x - PAD, y0: box.y - HEAD - 4 };
}

/** Moves an item to another parent, or to another place in the same one, keeping where it shows in the world. */
export function reparent(doc: Doc, id: Id, parent: Id | null, index?: number) {
  const it = doc.items[id];
  const r = worldRect(doc, id);
  const from = kidsOf(doc, it.parent);
  from.splice(from.indexOf(id), 1);
  const to = kidsOf(doc, parent);
  to.splice(index ?? to.length, 0, id);
  const f = frameOf(doc, parent);
  const old = frameOf(doc, it.parent);
  it.parent = parent;
  it.x = (r.x - f.ox) / f.s;
  it.y = (r.y - f.oy) / f.s;
  const k = old.s / f.s;
  it.w *= k;
  it.h *= k;
  if (it.kind === "folder") it.s *= k;
}

/**
 * Puts an item in a parent at a spot in that parent's units, at the same size in those units. A file dropped into a
 * folder drawn at half size comes out at half size, like everything else in there.
 */
export function moveInto(doc: Doc, id: Id, parent: Id | null, x: number, y: number) {
  const it = doc.items[id];
  const from = kidsOf(doc, it.parent);
  from.splice(from.indexOf(id), 1);
  kidsOf(doc, parent).push(id);
  it.parent = parent;
  it.x = x;
  it.y = y;
}

export function removeItem(doc: Doc, id: Id) {
  const it = doc.items[id];
  if (!it) return;
  for (const d of descendants(doc, id)) delete doc.items[d];
  for (const d of [id, ...descendants(doc, id)]) delete doc.kids[d];
  const list = kidsOf(doc, it.parent);
  const i = list.indexOf(id);
  if (i >= 0) list.splice(i, 1);
  delete doc.items[id];
}

export function addItem(doc: Doc, it: Item, index?: number) {
  doc.items[it.id] = it;
  if (it.kind === "folder") doc.kids[it.id] ??= [];
  const list = kidsOf(doc, it.parent);
  list.splice(index ?? list.length, 0, it.id);
}

let counter = 0;
export function newId(prefix = "i"): Id {
  counter = (counter + 1) % 1e6;
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** The card height for a file with a picture of this ratio, at this width. */
export function cardHeight(w: number, ratio: number) {
  return Math.round((w - INSET * 2) / ratio + INSET + CAPTION);
}

const IMAGE = /^(png|jpe?g|gif|webp|avif|bmp|svg|heic|tiff?)$/;
const VIDEO = /^(mp4|mov|webm|m4v|avi|mkv)$/;
const AUDIO = /^(mp3|wav|m4a|aac|flac|ogg)$/;
export const TEXT = /^(txt|md|markdown|csv|json|log|rtf|tsv|yml|yaml|xml|html|css|js|ts)$/;

export function extOf(name: string) {
  const m = /\.([a-z0-9]+)$/i.exec(name);
  return m ? m[1].toLowerCase() : "";
}

export function typeOf(name: string, mime = ""): FileType {
  const e = extOf(name);
  if (mime.startsWith("image/") || IMAGE.test(e)) return "image";
  if (mime === "application/pdf" || e === "pdf") return "pdf";
  if (mime.startsWith("video/") || VIDEO.test(e)) return "video";
  if (mime.startsWith("audio/") || AUDIO.test(e)) return "audio";
  if (/^(xlsx?|numbers|ods)$/.test(e)) return "sheet";
  if (/^(docx?|pages|odt|key|pptx?)$/.test(e)) return "doc";
  if (/^(3dm|skp|dwg|dxf|rvt|ifc|obj|fbx|blend|stl|glb|gltf|c4d|max)$/.test(e)) return "model";
  if (/^(zip|rar|7z|tar|gz)$/.test(e)) return "archive";
  return "other";
}

export function sizeLabel(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

export function kindLabel(it: Item) {
  if (it.kind === "folder") return "Folder";
  if (it.kind === "note") return "Note";
  const e = extOf(it.name).toUpperCase();
  return e || it.type[0].toUpperCase() + it.type.slice(1);
}
