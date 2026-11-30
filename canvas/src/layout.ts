// Lays out a tree of new items in rows, for the seed and for folders dropped in from the computer.

import { addItem, type Doc, HEAD, type Id, type Item, PAD } from "./model.ts";

export interface Node {
  item: Item;
  kids?: Node[];
  /** How wide a row of children can get before it wraps, in the folder's units. */
  wrap?: number;
}

export const GAP = 16;

/** Adds a node and what is in it, laying children out in rows. */
export function mount(doc: Doc, node: Node, parent: Id | null, x: number, y: number) {
  const it = node.item;
  it.parent = parent;
  it.x = x;
  it.y = y;
  addItem(doc, it);
  if (it.kind !== "folder") return it;
  let cx = PAD, cy = HEAD + 8, row = 0, maxX = 0;
  for (const k of node.kids ?? []) {
    const placed = mount(doc, k, it.id, 0, 0);
    if (cx > PAD && cx + placed.w > (node.wrap ?? 900)) {
      cx = PAD;
      cy += row + GAP;
      row = 0;
    }
    placed.x = cx;
    placed.y = cy;
    cx += placed.w + GAP;
    row = Math.max(row, placed.h);
    maxX = Math.max(maxX, placed.x + placed.w);
  }
  it.w = (Math.max(maxX, 200) + PAD) * it.s;
  it.h = (cy + row + PAD) * it.s;
  return it;
}
