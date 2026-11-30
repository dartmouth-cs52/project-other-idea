// Files from the computer: reading what was dropped, folders and all, keeping the bytes, and making the small copy a
// card shows.

import { artUrl } from "./art.ts";
import { getBlob, putBlob } from "./db.ts";
import type { Node } from "./layout.ts";
import { cardHeight, extOf, type FileItem, type Folder, newId, type Note, type Src, TEXT, TINTS, typeOf } from "./model.ts";

const blobUrls = new Map<string, string>();
const loading = new Map<string, Promise<string | undefined>>();

/** A URL for a file's bytes when it is ready now, without waiting. */
export function urlNow(src: Src | undefined): string | undefined {
  if (!src) return undefined;
  if ("gen" in src) return artUrl(src.gen);
  return blobUrls.get(src.blob);
}

export function loadUrl(src: Src | undefined): Promise<string | undefined> {
  if (!src) return Promise.resolve(undefined);
  if ("gen" in src) return Promise.resolve(artUrl(src.gen));
  const have = blobUrls.get(src.blob);
  if (have) return Promise.resolve(have);
  let p = loading.get(src.blob);
  if (!p) {
    p = getBlob(src.blob).then((b) => {
      if (!b) return undefined;
      const u = URL.createObjectURL(b);
      blobUrls.set(src.blob, u);
      return u;
    });
    loading.set(src.blob, p);
  }
  return p;
}

export async function blobOf(src: Src | undefined): Promise<Blob | undefined> {
  if (!src) return undefined;
  if ("gen" in src) return (await fetch(artUrl(src.gen))).blob();
  return getBlob(src.blob);
}

/** What was dropped: a file, or a folder with what is in it. */
export interface Incoming {
  name: string;
  file?: File;
  kids?: Incoming[];
}

export async function readDrop(dt: DataTransfer): Promise<Incoming[]> {
  const entries = [...dt.items].map((i) => (i.kind === "file" ? i.webkitGetAsEntry?.() : null)).filter(Boolean) as FileSystemEntry[];
  if (!entries.length) return [...dt.files].map((f) => ({ name: f.name, file: f }));
  return (await Promise.all(entries.map(readEntry))).filter((x): x is Incoming => !!x);
}

async function readEntry(entry: FileSystemEntry): Promise<Incoming | null> {
  if (entry.name.startsWith(".")) return null;
  if (entry.isFile) {
    const file = await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej));
    return { name: file.name, file };
  }
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  const all: FileSystemEntry[] = [];
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
    if (!batch.length) break;
    all.push(...batch);
    if (all.length > 400) break;
  }
  const kids = (await Promise.all(all.map(readEntry))).filter((x): x is Incoming => !!x);
  kids.sort((a, b) => Number(!!b.kids) - Number(!!a.kids) || a.name.localeCompare(b.name, undefined, { numeric: true }));
  return { name: entry.name, kids };
}

/** Turns what was dropped into items to add, keeping the bytes on the way. */
export async function toNodes(incoming: Incoming[], depth = 0): Promise<Node[]> {
  const out: Node[] = [];
  for (const inc of incoming) {
    if (inc.kids) {
      const kids = await toNodes(inc.kids, depth + 1);
      const item: Folder = { id: newId(), parent: null, x: 0, y: 0, w: 0, h: 0, name: inc.name, at: Date.now(), kind: "folder", s: 1, tint: TINTS[(depth + out.length) % TINTS.length] };
      out.push({ item, kids, wrap: Math.max(700, Math.ceil(Math.sqrt(kids.length)) * 236) });
    } else if (inc.file) {
      const node = await fileNode(inc.file);
      if (node) out.push(node);
    }
  }
  return out;
}

async function fileNode(file: File): Promise<Node | null> {
  const ext = extOf(file.name);
  const base = { id: newId(), parent: null, x: 0, y: 0, name: file.name, at: file.lastModified || Date.now() };
  if ((TEXT.test(ext) || file.type.startsWith("text/")) && file.size < 400_000) {
    const text = await file.text();
    const lines = text.split("\n").length;
    const note: Note = { ...base, kind: "note", text, tint: "sand", w: 300, h: Math.min(420, Math.max(180, 70 + lines * 20)) };
    return { item: note };
  }
  const type = typeOf(file.name, file.type);
  const id = `b${base.id}`;
  await putBlob(id, file);
  const item: FileItem = { ...base, kind: "file", type, bytes: file.size, src: { blob: id }, w: 136, h: cardHeight(136, 1.15), ratio: 1.15 };
  try {
    const t = type === "image" ? await imageThumb(file) : type === "pdf" ? await pdfThumb(file) : type === "video" ? await videoThumb(file) : null;
    if (t) {
      item.ratio = t.ratio;
      item.w = type === "pdf" ? 180 : 240;
      item.h = cardHeight(item.w, t.ratio);
      if (t.pages) item.pages = t.pages;
      if (t.blob) {
        await putBlob(`${id}t`, t.blob);
        item.thumb = { blob: `${id}t` };
      } else item.thumb = item.src;
    }
  } catch {
    // No picture: the card shows the file's type instead.
  }
  return { item };
}

interface Thumb {
  ratio: number;
  /** A smaller copy, or none when the file is small enough to draw as it is. */
  blob?: Blob;
  pages?: number;
}

const MAX = 720;

async function imageThumb(file: File): Promise<Thumb> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth || 800, h = img.naturalHeight || 600;
    const ratio = w / h;
    if (file.type === "image/svg+xml" || (w <= MAX && h <= MAX && file.size < 400_000)) return { ratio };
    return { ratio, blob: await shrink(img, w, h) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function shrink(src: CanvasImageSource, w: number, h: number): Promise<Blob> {
  const k = MAX / Math.max(w, h);
  const c = document.createElement("canvas");
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("toBlob"))), "image/webp", 0.86));
}

async function videoThumb(file: File): Promise<Thumb> {
  const url = URL.createObjectURL(file);
  try {
    const v = document.createElement("video");
    v.muted = true;
    v.preload = "auto";
    v.src = url;
    await new Promise((res, rej) => {
      v.onloadeddata = res;
      v.onerror = rej;
    });
    v.currentTime = Math.min(1, (v.duration || 2) / 3);
    await new Promise((res) => (v.onseeked = res));
    return { ratio: v.videoWidth / v.videoHeight, blob: await shrink(v, v.videoWidth, v.videoHeight) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function pdfThumb(file: File): Promise<Thumb> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).href;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const pdf = await task.promise;
  const page = await pdf.getPage(1);
  const one = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: MAX / Math.max(one.width, one.height) });
  const c = document.createElement("canvas");
  c.width = Math.round(viewport.width);
  c.height = Math.round(viewport.height);
  await page.render({ canvas: c, viewport }).promise;
  const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("toBlob"))), "image/webp", 0.88));
  const pages = pdf.numPages;
  void task.destroy();
  return { ratio: one.width / one.height, blob, pages };
}
