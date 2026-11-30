// Pointer, wheel, keys, and files dropped in from the computer.
//
// A press turns into one session at a time: moving items, drawing a selection box, panning, pinching or resizing. A
// session follows the pointer until it lets go.

import {
  canvasMenu, createFolder, createNote, deleteSelection, duplicateSelection, folderAt, groupSelection, importAt,
  itemMenu, moveToPicker, openItem, selectAll, startRename, topSelected, ungroup, zoomStep, zoomTo100, zoomToFit, zoomToSelection,
} from "./actions.ts";
import { addTicker, cam, fling, local, panBy, screenRect, smoothZoomAt, stopFlight, toWorld, view, zoomAt } from "./camera.ts";
import { readDrop } from "./files.ts";
import { emphasize, stepFor } from "./grid.ts";
import { h } from "./icons.ts";
import { cardHeight, fitFolder, frameOf, HEAD, type Id, minContent, moveInto, PAD, type Rect, worldRect } from "./model.ts";
import { type Handle, setBadge, setBusy, setDrop, setHover, setMarquee } from "./overlay.ts";
import { emit, flush, redo, remember, select, setTool, snapshot, store, undo } from "./store.ts";
import { closeMenu, openMenu } from "./ui/menu.ts";
import { toast } from "./ui/toast.ts";
import { openViewer, viewerOpen } from "./ui/viewer.ts";
import { dragLayer, elOf, idOf, lifted, place, release } from "./view.ts";

/** What the rest of the app hands input, so keys can reach panels that input does not import. */
export const hooks = {
  search: () => {},
  toggleSidebar: () => {},
  toggleMinimap: () => {},
  help: () => {},
  pickFiles: (_at?: { x: number; y: number }) => {},
};

export type WheelMode = "auto" | "zoom" | "pan";
export const prefs = { wheel: "auto" as WheelMode };

interface Session {
  move(p: { x: number; y: number }, e: PointerEvent): void;
  up(p: { x: number; y: number }, e: PointerEvent): void;
  cancel(): void;
}

let vp!: HTMLElement;
let session: Session | null = null;
const touches = new Map<number, { x: number; y: number }>();
let space = { down: false, at: 0, used: false };
/** The pointer, in viewport pixels, for keys that act where it is. */
const pointer = { x: -1, y: -1, inside: false };
let lastClick = { id: "" as string, t: 0, x: 0, y: 0 };

export function initInput(viewport: HTMLElement, overlay: HTMLElement) {
  vp = viewport;
  vp.addEventListener("pointerdown", down);
  overlay.addEventListener("pointerdown", (e) => {
    const handle = (e.target as HTMLElement).closest(".handle") as HTMLElement | null;
    if (!handle || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const id = [...store.sel][0];
    if (!id) return;
    capture(e);
    session = resizeSession(id, handle.dataset.handle as Handle, local(e.clientX, e.clientY));
  });
  addEventListener("pointermove", movePointer);
  addEventListener("pointerup", upPointer);
  addEventListener("pointercancel", cancelPointer);
  vp.addEventListener("pointerleave", () => {
    pointer.inside = false;
    if (!session) setHover(null);
  });
  vp.addEventListener("wheel", wheel, { passive: false });
  vp.addEventListener("contextmenu", context);
  // Safari reports a trackpad pinch as gesture events, not as a wheel with ctrl held.
  let gs = 1;
  vp.addEventListener("gesturestart", ((e: Event) => {
    e.preventDefault();
    gs = 1;
  }) as EventListener);
  vp.addEventListener("gesturechange", ((e: Event & { scale: number; clientX: number; clientY: number }) => {
    e.preventDefault();
    const p = local(e.clientX, e.clientY);
    zoomAt(p.x, p.y, e.scale / gs);
    gs = e.scale;
  }) as EventListener);
  addEventListener("keydown", keydown);
  addEventListener("keyup", keyup);
  addEventListener("blur", () => {
    space.down = false;
    vp.classList.remove("grab");
  });
  initFileDrop();
  addEventListener("paste", paste);
}

function capture(e: PointerEvent) {
  try {
    vp.setPointerCapture(e.pointerId);
  } catch {
    // Some pointers cannot be captured; the window listeners still follow them.
  }
}

const typing = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
};

function down(e: PointerEvent) {
  if (e.button === 2) return;
  closeMenu();
  if (typing(e.target) && (e.target as HTMLElement).closest(".note-edit")) return;
  (document.activeElement as HTMLElement | null)?.blur?.();
  stopFlight();
  const p = local(e.clientX, e.clientY);
  if (e.pointerType === "touch") {
    touches.set(e.pointerId, p);
    if (touches.size === 2) {
      session?.cancel();
      session = pinchSession();
      return;
    }
  }
  e.preventDefault();
  capture(e);
  const id = idOf(e.target);
  if (e.button === 1 || store.tool === "hand" || space.down || (e.pointerType === "touch" && !id)) {
    space.used = true;
    session = panSession(p);
    return;
  }
  if (!id) {
    session = marqueeSession(null, p, e.shiftKey || e.metaKey);
    return;
  }
  const it = store.doc.items[id];
  const onHead = !!(e.target as HTMLElement).closest(".folder-head");
  if (it.kind === "folder" && !onHead && roomy(id)) {
    session = marqueeSession(id, p, e.shiftKey || e.metaKey);
    return;
  }
  const add = e.shiftKey || e.metaKey || e.ctrlKey;
  const was = store.sel.has(id);
  if (add) {
    const next = new Set(store.sel);
    if (was) next.delete(id);
    else next.add(id);
    select(next);
    if (was) return;
  } else if (!was) select([id]);
  session = moveSession(id, p, was && !add);
}

/** A folder big on the screen acts like canvas inside: dragging on its background draws a selection box. */
function roomy(id: Id) {
  const r = screenRect(worldRect(store.doc, id));
  return r.w > view.w * 0.55 || r.h > view.h * 0.55;
}

function movePointer(e: PointerEvent) {
  const p = local(e.clientX, e.clientY);
  if (e.pointerType === "touch" && touches.has(e.pointerId)) touches.set(e.pointerId, p);
  pointer.x = p.x;
  pointer.y = p.y;
  pointer.inside = e.target instanceof Node && vp.contains(e.target as Node);
  if (session) session.move(p, e);
  else if (pointer.inside && e.pointerType !== "touch") setHover(store.tool === "select" && !space.down ? idOf(e.target) : null);
}

function upPointer(e: PointerEvent) {
  touches.delete(e.pointerId);
  if (!session) return;
  const s = session;
  session = null;
  s.up(local(e.clientX, e.clientY), e);
}

function cancelPointer(e: PointerEvent) {
  touches.delete(e.pointerId);
  session?.cancel();
  session = null;
}

/** Whether this click is the second of a double click on the same thing. */
function isDouble(id: string, p: { x: number; y: number }) {
  const now = performance.now();
  const double = lastClick.id === id && now - lastClick.t < 380 && Math.hypot(p.x - lastClick.x, p.y - lastClick.y) < 8;
  lastClick = double ? { id: "", t: 0, x: 0, y: 0 } : { id, t: now, x: p.x, y: p.y };
  return double;
}

// Panning, with a fling when let go.

function panSession(p0: { x: number; y: number }): Session {
  let last = p0;
  const samples: { x: number; y: number; t: number }[] = [];
  vp.classList.add("panning");
  return {
    move(p) {
      panBy(p.x - last.x, p.y - last.y);
      last = p;
      const t = performance.now();
      samples.push({ ...p, t });
      while (samples.length && t - samples[0].t > 90) samples.shift();
    },
    up() {
      vp.classList.remove("panning");
      const t = performance.now();
      const a = samples[0];
      if (a && samples.length > 1 && t - samples[samples.length - 1].t < 50) {
        const dt = Math.max(16, t - a.t);
        fling((last.x - a.x) / dt, (last.y - a.y) / dt);
      }
    },
    cancel() {
      vp.classList.remove("panning");
    },
  };
}

function pinchSession(): Session {
  const pts = () => [...touches.values()];
  const measure = () => {
    const [a, b] = pts();
    return { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
  };
  let prev = measure();
  return {
    move() {
      if (touches.size < 2) return;
      const m = measure();
      panBy(m.cx - prev.cx, m.cy - prev.cy);
      zoomAt(m.cx, m.cy, m.d / prev.d);
      prev = m;
    },
    up() {},
    cancel() {},
  };
}

// The selection box.

function marqueeSession(scope: Id | null, p0: { x: number; y: number }, additive: boolean): Session {
  const base = additive ? new Set(store.sel) : new Set<Id>();
  let moved = false;
  return {
    move(p) {
      if (!moved && Math.hypot(p.x - p0.x, p.y - p0.y) < 4) return;
      moved = true;
      const r: Rect = { x: Math.min(p0.x, p.x), y: Math.min(p0.y, p.y), w: Math.abs(p.x - p0.x), h: Math.abs(p.y - p0.y) };
      setMarquee(r);
      const a = toWorld(r.x, r.y), b = toWorld(r.x + r.w, r.y + r.h);
      const hits = (store.doc.kids[scope ?? "root"] ?? []).filter((k) => {
        const w = worldRect(store.doc, k);
        return w.x < b.x && w.x + w.w > a.x && w.y < b.y && w.y + w.h > a.y;
      });
      select([...base, ...hits]);
    },
    up(p) {
      setMarquee(null);
      if (moved) return;
      if (isDouble(scope ?? "canvas", p)) {
        createNote(toWorld(p.x, p.y));
        return;
      }
      if (scope && !additive) select([scope]);
      else if (!additive) select([]);
    },
    cancel() {
      setMarquee(null);
    },
  };
}

// Moving items, and dropping them into folders.

interface Lift {
  id: Id;
  el: HTMLElement;
  wrap: HTMLElement;
  /** Where the pointer held it, in its own units from its top left. */
  off: { x: number; y: number };
  /** The scale it is drawn at, easing toward the scale of the folder under the pointer. */
  ds: number;
  parent: Id | null;
}

function moveSession(pressed: Id, p0: { x: number; y: number }, wasSelected: boolean): Session {
  let lifts: Lift[] = [];
  let moved = false;
  let last = p0;
  let alt = false;
  let target: Id | null = null;
  let stop: (() => void) | null = null;
  let before = "";
  const skip = new Set<Id>();

  const begin = () => {
    moved = true;
    before = snapshot();
    setBusy(true);
    emphasize(true);
    document.body.classList.add("dragging");
    const w0 = toWorld(p0.x, p0.y);
    const ids = topSelected();
    for (const id of ids) {
      skip.add(id);
      const it = store.doc.items[id];
      const f = frameOf(store.doc, it.parent);
      const r = worldRect(store.doc, id);
      const el = elOf(id)!;
      const wrap = h("div.lift");
      dragLayer.append(wrap);
      wrap.append(el);
      lifted.add(id);
      place(el, it, 0, 0);
      lifts.push({ id, el, wrap, off: { x: (w0.x - r.x) / f.s, y: (w0.y - r.y) / f.s }, ds: f.s, parent: it.parent });
    }
    lifts.sort((a, b) => Number(a.id === pressed) - Number(b.id === pressed));
    stop = addTicker(tick);
  };

  /** Where the dragged items go this frame, and the folder they would land in. */
  const layout = (settle: boolean) => {
    const pw = toWorld(last.x, last.y);
    target = folderAt(pw, skip);
    const F = frameOf(store.doc, target);
    for (const l of lifts) l.ds = settle || Math.abs(l.ds - F.s) < F.s * 0.004 ? F.s : l.ds + (F.s - l.ds) * 0.32;
    const lead = lifts[lifts.length - 1];
    let dx = 0, dy = 0;
    if (!alt) {
      const step = stepFor(cam.z * F.s, 5);
      const wx = pw.x - lead.off.x * lead.ds, wy = pw.y - lead.off.y * lead.ds;
      const lx = (wx - F.ox) / F.s, ly = (wy - F.oy) / F.s;
      dx = (Math.round(lx / step) * step - lx) * F.s;
      dy = (Math.round(ly / step) * step - ly) * F.s;
    }
    return lifts.map((l) => ({ l, x: pw.x - l.off.x * l.ds + dx, y: pw.y - l.off.y * l.ds + dy, F }));
  };

  const tick = () => {
    // Near an edge, the canvas moves under the drag.
    const edge = 36, speed = 16;
    const ax = pointer.x < edge ? (edge - pointer.x) / edge : pointer.x > view.w - edge ? -(pointer.x - (view.w - edge)) / edge : 0;
    const ay = pointer.y < edge + 48 ? (edge + 48 - pointer.y) / edge : pointer.y > view.h - edge ? -(pointer.y - (view.h - edge)) / edge : 0;
    if (ax || ay) panBy(Math.max(-1, Math.min(1, ax)) * speed, Math.max(-1, Math.min(1, ay)) * speed);
    for (const { l, x, y } of layout(false)) l.wrap.style.transform = `translate(${x}px, ${y}px) scale(${l.ds})`;
    const lead = lifts[lifts.length - 1];
    const leaving = target !== lead.parent;
    setDrop(target && leaving ? { id: target, label: `Move into ${store.doc.items[target].name}` } : null);
    document.body.classList.toggle("drop-out", !target && leaving);
  };

  const end = () => {
    stop?.();
    setBusy(false);
    setDrop(null);
    emphasize(false);
    document.body.classList.remove("dragging", "drop-out");
    for (const l of lifts) l.wrap.remove();
    release(lifts.map((l) => l.id));
  };

  return {
    move(p, e) {
      alt = e.altKey;
      last = p;
      if (!moved && Math.hypot(p.x - p0.x, p.y - p0.y) >= 4) begin();
    },
    up(p) {
      if (!moved) {
        if (isDouble(pressed, p)) openItem(pressed);
        else if (wasSelected && store.sel.size > 1) select([pressed]);
        return;
      }
      const placed = layout(true);
      const into = target;
      const from = lifts[lifts.length - 1].parent;
      const d = store.doc;
      for (const { l, x, y, F } of placed) moveInto(d, l.id, into, (x - F.ox) / F.s, (y - F.oy) / F.s);
      fitFolder(d, into);
      end();
      remember(before);
      emit("doc");
      flush();
      if (into !== from) {
        const where = into ? store.doc.items[into].name : "the canvas";
        toast(`Moved ${lifts.length === 1 ? store.doc.items[lifts[0].id].name : `${lifts.length} items`} to ${where}`, () => undo());
      }
    },
    cancel() {
      if (moved) {
        end();
        emit("doc");
        flush();
      }
    },
  };
}

// Resizing. A picture keeps its shape. A folder's corners scale it and everything in it, as a miniature, and its
// edges, or a corner with Alt held, change its frame and leave what is inside where it is.

function resizeSession(id: Id, handle: Handle, p0: { x: number; y: number }): Session {
  const before = snapshot();
  const it = store.doc.items[id];
  const F = frameOf(store.doc, it.parent);
  const start = { x: it.x, y: it.y, w: it.w, h: it.h, s: it.kind === "folder" ? it.s : 1 };
  const kids = (store.doc.kids[id] ?? []).map((k) => ({ k, x: store.doc.items[k].x, y: store.doc.items[k].y }));
  const sx = handle.includes("w") ? -1 : handle.includes("e") ? 1 : 0;
  const sy = handle.includes("n") ? -1 : handle.includes("s") ? 1 : 0;
  const corner = sx !== 0 && sy !== 0;
  const inner = it.kind === "folder" ? minContent(store.doc, id) : null;
  setBusy(true);
  emphasize(true);
  document.body.classList.add("resizing");
  document.body.dataset.cursor = handle;

  const apply = (p: { x: number; y: number }, e: PointerEvent) => {
    const scale = cam.z * F.s;
    const dx = (p.x - p0.x) / scale, dy = (p.y - p0.y) / scale;
    const step = e.metaKey || e.ctrlKey ? 0 : stepFor(scale, 5);
    const snap = (v: number) => (step ? Math.round(v / step) * step : v);
    let x = start.x, y = start.y, w = start.w, hgt = start.h, s = start.s;
    if (it.kind === "file" || (it.kind === "folder" && corner && !e.altKey)) {
      // Keep the shape: follow whichever way the pointer pulled further.
      const kx = (start.w + sx * dx) / start.w;
      const ky = (start.h + sy * dy) / start.h;
      let k = Math.abs(kx - 1) > Math.abs(ky - 1) ? kx : ky;
      if (it.kind === "file") {
        const ratio = it.ratio ?? 1;
        w = Math.max(72, snap(start.w * k));
        hgt = cardHeight(w, ratio);
      } else {
        k = Math.max(0.04 / start.s, Math.min(8 / start.s, k));
        w = Math.max(48, snap(start.w * k));
        k = w / start.w;
        hgt = start.h * k;
        s = start.s * k;
      }
      if (sx < 0) x = start.x + start.w - w;
      if (sy < 0) y = start.y + start.h - hgt;
      setBadge(it.kind === "folder" ? `${Math.round(s * 100)}%` : `${Math.round(w)} × ${Math.round(hgt)}`);
    } else {
      let l = start.x, t = start.y, r = start.x + start.w, b = start.y + start.h;
      if (sx < 0) l = snap(start.x + dx);
      if (sx > 0) r = snap(start.x + start.w + dx);
      if (sy < 0) t = snap(start.y + dy);
      if (sy > 0) b = snap(start.y + start.h + dy);
      const minW = it.kind === "note" ? 140 : 160 * s, minH = it.kind === "note" ? 90 : (HEAD + 60) * s;
      if (inner && inner.x0 !== Infinity) {
        // A folder's frame stops at what is inside it.
        l = Math.min(l, start.x + inner.x0 * s);
        t = Math.min(t, start.y + inner.y0 * s);
        r = Math.max(r, start.x + (kidsRight(kids) + PAD) * s);
        b = Math.max(b, start.y + (kidsBottom(kids) + PAD) * s);
      }
      if (r - l < minW) sx < 0 ? (l = r - minW) : (r = l + minW);
      if (b - t < minH) sy < 0 ? (t = b - minH) : (b = t + minH);
      x = l;
      y = t;
      w = r - l;
      hgt = b - t;
      setBadge(`${Math.round(w / s)} × ${Math.round(hgt / s)}`);
    }
    it.x = x;
    it.y = y;
    it.w = w;
    it.h = hgt;
    if (it.kind === "folder") {
      it.s = s;
      // Moving the frame's left or top edge moves the folder's inside with it; move the children back the other way.
      const ox = (x - start.x) / s, oy = (y - start.y) / s;
      const scaled = s !== start.s;
      for (const c of kids) {
        const ci = store.doc.items[c.k];
        ci.x = scaled ? c.x : c.x - ox;
        ci.y = scaled ? c.y : c.y - oy;
      }
    }
    emit("doc");
  };

  const kidsRight = (list: typeof kids) => Math.max(...list.map((c) => c.x + store.doc.items[c.k].w));
  const kidsBottom = (list: typeof kids) => Math.max(...list.map((c) => c.y + store.doc.items[c.k].h));

  const end = () => {
    setBusy(false);
    setBadge(null);
    emphasize(false);
    document.body.classList.remove("resizing");
    delete document.body.dataset.cursor;
  };
  return {
    move: apply,
    up() {
      end();
      fitFolder(store.doc, it.parent);
      remember(before);
      emit("doc");
    },
    cancel() {
      end();
      store.doc = JSON.parse(before);
      emit("doc");
    },
  };
}

// The wheel: a trackpad pans with two fingers and zooms with a pinch. A mouse wheel zooms.

let trackpadUntil = 0;
function looksLikeMouse(e: WheelEvent) {
  if (prefs.wheel !== "auto") return prefs.wheel === "zoom";
  const now = performance.now();
  if (e.deltaMode !== 0) return true;
  if (!Number.isInteger(e.deltaY) || e.deltaX !== 0) {
    trackpadUntil = now + 700;
    return false;
  }
  if (now < trackpadUntil) return false;
  return Math.abs(e.deltaY) >= 40;
}

function wheel(e: WheelEvent) {
  const t = e.target as HTMLElement;
  const ta = t.closest?.(".note-edit") as HTMLTextAreaElement | null;
  if (ta && !e.ctrlKey && ta.scrollHeight > ta.clientHeight) return;
  e.preventDefault();
  if (viewerOpen()) return;
  const p = local(e.clientX, e.clientY);
  let dx = e.deltaX, dy = e.deltaY;
  if (e.deltaMode === 1) {
    dx *= 18;
    dy *= 18;
  } else if (e.deltaMode === 2) {
    dx *= view.w;
    dy *= view.h;
  }
  const mouse = looksLikeMouse(e);
  if (e.ctrlKey || e.metaKey) {
    if (mouse || Math.abs(dy) > 30) smoothZoomAt(p.x, p.y, Math.exp(-dy * 0.0028));
    else zoomAt(p.x, p.y, Math.exp(-dy * 0.0105));
  } else if (mouse && !e.shiftKey) smoothZoomAt(p.x, p.y, Math.exp(-dy * 0.0024));
  else if (mouse && e.shiftKey) panBy(-dy, 0);
  else panBy(-dx, -dy);
}

function context(e: MouseEvent) {
  e.preventDefault();
  if (session) return;
  const id = idOf(e.target);
  const p = local(e.clientX, e.clientY);
  if (id) {
    if (!store.sel.has(id)) select([id]);
    openMenu(e.clientX, e.clientY, itemMenu(id), store.doc.items[id].name);
  } else {
    const w = toWorld(p.x, p.y);
    openMenu(e.clientX, e.clientY, canvasMenu(w, () => hooks.pickFiles(w)), "Canvas");
  }
}

// Keys.

const here = () => (pointer.inside ? toWorld(pointer.x, pointer.y) : undefined);

function keydown(e: KeyboardEvent) {
  if (typing(e.target) || viewerOpen()) return;
  if (document.querySelector(".menu, .search-backdrop, .help-backdrop")) return;
  const mod = e.metaKey || e.ctrlKey;
  const k = e.key.toLowerCase();
  const ids = topSelected();
  const one = ids.length === 1 ? ids[0] : null;
  const handled = () => e.preventDefault();

  if (e.key === " ") {
    handled();
    if (!e.repeat) {
      space = { down: true, at: performance.now(), used: false };
      vp.classList.add("grab");
      setHover(null);
    }
    return;
  }
  if (mod && k === "z") return handled(), e.shiftKey ? redo() : undo();
  if (mod && k === "y") return handled(), redo();
  if (mod && k === "d") return handled(), duplicateSelection();
  if (mod && k === "g") return handled(), e.shiftKey ? one && ungroup(one) : groupSelection();
  if (mod && k === "a") return handled(), selectAll();
  if (mod && k === "k") return handled(), hooks.search();
  if (mod && (k === "=" || k === "+")) return handled(), zoomStep(1);
  if (mod && k === "-") return handled(), zoomStep(-1);
  if (mod && k === "0") return handled(), zoomTo100();
  if (mod && k === "\\") return handled(), hooks.toggleSidebar();
  if (mod) return;
  if (e.shiftKey && (e.code === "Digit1" || k === "!")) return handled(), zoomToFit();
  if (e.shiftKey && (e.code === "Digit2" || k === "@")) return handled(), zoomToSelection();
  if (e.shiftKey && (e.code === "Digit0" || k === ")")) return handled(), zoomTo100();
  switch (k) {
    case "v": return setTool("select");
    case "h": return setTool("hand");
    case "n": return handled(), createNote(here());
    case "f": return handled(), createFolder(here());
    case "m": return ids.length ? (handled(), moveToPicker()) : hooks.toggleMinimap();
    case "/": return handled(), hooks.search();
    case "?": return hooks.help();
    case "=": case "+": return zoomStep(1);
    case "-": case "_": return zoomStep(-1);
    case "enter": return one && (handled(), openItem(one));
    case "f2": return one && (handled(), startRename(one));
    case "escape": return select([]);
    case "backspace": case "delete": return ids.length && (handled(), deleteSelection());
  }
  if (e.key.startsWith("Arrow")) {
    handled();
    const dx = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    const dy = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (!ids.length) return panBy(-dx * 120, -dy * 120);
    const before = snapshot();
    for (const id of ids) {
      const it = store.doc.items[id];
      const step = stepFor(cam.z * frameOf(store.doc, it.parent).s, 5) * (e.shiftKey ? 4 : 1);
      it.x += dx * step;
      it.y += dy * step;
      fitFolder(store.doc, it.parent);
    }
    remember(before);
    emit("doc");
  }
}

function keyup(e: KeyboardEvent) {
  if (e.key !== " " || !space.down) return;
  const tap = !space.used && performance.now() - space.at < 250;
  space.down = false;
  vp.classList.remove("grab");
  const ids = topSelected();
  if (tap && ids.length === 1 && store.doc.items[ids[0]]?.kind === "file") openViewer(ids[0]);
}

// Files from the computer.

function initFileDrop() {
  const hint = h("div.drop-hint", { "aria-hidden": "true" }, h("span", {}, "Drop to add"));
  document.body.append(hint);
  let depth = 0;
  const isFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes("Files");
  addEventListener("dragenter", (e) => {
    if (!isFiles(e)) return;
    depth++;
    hint.classList.add("on");
  });
  addEventListener("dragleave", (e) => {
    if (!isFiles(e)) return;
    if (--depth <= 0) {
      depth = 0;
      hint.classList.remove("on");
      setDrop(null);
    }
  });
  addEventListener("dragover", (e) => {
    if (!isFiles(e)) return;
    e.preventDefault();
    e.dataTransfer!.dropEffect = "copy";
    const p = local(e.clientX, e.clientY);
    const w = toWorld(p.x, p.y);
    const f = folderAt(w);
    setDrop(f ? { id: f, label: `Add to ${store.doc.items[f].name}` } : null);
    (hint.firstElementChild as HTMLElement).textContent = f ? `Drop to add to ${store.doc.items[f].name}` : "Drop to add to the canvas";
  });
  addEventListener("drop", (e) => {
    if (!isFiles(e)) return;
    e.preventDefault();
    depth = 0;
    hint.classList.remove("on");
    setDrop(null);
    const p = local(e.clientX, e.clientY);
    const at = toWorld(p.x, p.y);
    void readDrop(e.dataTransfer!).then((inc) => importAt(inc, at));
  });
}

function paste(e: ClipboardEvent) {
  if (typing(e.target)) return;
  const files = [...(e.clipboardData?.files ?? [])];
  if (files.length) {
    e.preventDefault();
    void importAt(files.map((f) => ({ name: f.name || "Pasted image.png", file: f })), here());
    return;
  }
  const text = e.clipboardData?.getData("text/plain")?.trim();
  if (text) {
    e.preventDefault();
    const file = new File([text], "Pasted text.txt", { type: "text/plain" });
    void importAt([{ name: file.name, file }], here());
  }
}
