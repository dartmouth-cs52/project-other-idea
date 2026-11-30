import {
  ArrowUpToLine, Box, Check, ChevronRight, Cloud, CloudCheck, Copy, Download, Ellipsis, Expand, File, FileArchive, FileAudio,
  FileImage, FileSpreadsheet, FileText, FileVideo, Folder, FolderInput, FolderOpen, FolderPlus, Group, Hand, Keyboard, LayoutGrid,
  Locate, Map, Maximize, Minus, MousePointer2, Palette, PanelLeft, Pencil, Plus, RotateCcw, Search, StickyNote, Trash2,
  Ungroup, Upload, X, createElement, type IconNode,
} from "lucide";
import type { Item } from "./model.ts";

const ICONS = {
  select: MousePointer2, hand: Hand, note: StickyNote, folderPlus: FolderPlus, upload: Upload, search: Search,
  zoomFit: Maximize, minus: Minus, plus: Plus, sidebar: PanelLeft, minimap: Map, folder: Folder, folderOpen: FolderOpen,
  file: File, text: FileText, image: FileImage, video: FileVideo, audio: FileAudio, archive: FileArchive,
  sheet: FileSpreadsheet, model: Box, trash: Trash2, pencil: Pencil, open: Expand, chevron: ChevronRight, close: X,
  download: Download, locate: Locate, more: Ellipsis, copy: Copy, group: Group, ungroup: Ungroup, palette: Palette,
  front: ArrowUpToLine, keyboard: Keyboard, reset: RotateCcw, grid: LayoutGrid, check: Check, cloud: Cloud,
  saved: CloudCheck, moveTo: FolderInput,
} satisfies Record<string, IconNode>;

export type IconName = keyof typeof ICONS;

export function icon(name: IconName, size = 16, stroke = 1.75): SVGElement {
  const el = createElement(ICONS[name], { width: size, height: size, "stroke-width": stroke, "aria-hidden": "true" });
  el.classList.add("icon");
  return el;
}

export function iconFor(it: Item): IconName {
  if (it.kind === "folder") return "folder";
  if (it.kind === "note") return "text";
  switch (it.type) {
    case "image": return "image";
    case "pdf": case "doc": return "text";
    case "video": return "video";
    case "audio": return "audio";
    case "archive": return "archive";
    case "sheet": return "sheet";
    case "model": return "model";
    default: return "file";
  }
}

/** Builds an element: `h("button.tool", { title: "Undo" }, child, child)`. */
export function h<K extends keyof HTMLElementTagNameMap>(
  spec: K | `${K}.${string}`,
  attrs: Record<string, string | number | boolean | null | undefined> = {},
  ...kids: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const [tag, ...classes] = spec.split(".");
  const el = document.createElement(tag as K);
  if (classes.length) el.className = classes.join(" ");
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const k of kids) if (k) el.append(k);
  return el;
}
