// The camera: where the world is on the screen and how big. screen = world * z + (x, y), measured from the top left
// of the viewport.
//
// The viewport is a scroll box resting in the middle of a huge scroll area. People never scroll it, because the wheel
// pans and zooms the camera instead. But when code scrolls something into view, as a guide like Haptic does with
// scrollIntoView, the box scrolls, and the camera counts that scroll as a pan. When the scroll finishes, it becomes
// part of the camera again and the box goes back to rest, so the next one has room in every direction.

import type { Rect } from "./model.ts";

export const MIN_Z = 0.02;
export const MAX_Z = 64;
const REST = 400_000;

export const cam = { x: 0, y: 0, z: 1 };
/** How far the scroll box is from rest. */
const off = { x: 0, y: 0 };
export const view = { w: 1, h: 1, left: 0, top: 0 };
/** The parts of the viewport the floating controls cover, which framing something keeps clear of. */
export const insets = { left: 0, top: 64, right: 0, bottom: 76 };

let viewport!: HTMLElement;
let world!: HTMLElement;

type Fn = () => void;
const drawers: Fn[] = [];
const settlers: Fn[] = [];
const tickers = new Set<(now: number) => boolean | void>();

/** Calls a function once a frame after the camera moves, to draw what follows it. */
export const onCamera = (fn: Fn) => drawers.push(fn);
/** Calls a function when the camera has stopped for a moment, for work too slow to do every frame. */
export const onSettle = (fn: Fn) => settlers.push(fn);
/** Runs a function every frame until it returns false. */
export function addTicker(fn: (now: number) => boolean | void) {
  tickers.add(fn);
  request();
  return () => tickers.delete(fn);
}

export function initCamera(vp: HTMLElement, w: HTMLElement) {
  viewport = vp;
  world = w;
  world.style.left = `${REST}px`;
  world.style.top = `${REST}px`;
  const space = document.createElement("div");
  space.className = "scroll-space";
  space.style.width = space.style.height = `${REST * 2}px`;
  viewport.prepend(space);
  viewport.scrollLeft = REST;
  viewport.scrollTop = REST;
  measure();
  new ResizeObserver(() => {
    measure();
    changed();
  }).observe(viewport);
  viewport.addEventListener("scroll", onScroll, { passive: true });
  viewport.addEventListener("scrollend", fold);
}

function measure() {
  const r = viewport.getBoundingClientRect();
  view.w = r.width || 1;
  view.h = r.height || 1;
  view.left = r.left;
  view.top = r.top;
}

let foldTimer = 0;
function onScroll() {
  const nx = viewport.scrollLeft - REST;
  const ny = viewport.scrollTop - REST;
  if (nx === off.x && ny === off.y) return;
  off.x = nx;
  off.y = ny;
  changed();
  clearTimeout(foldTimer);
  foldTimer = window.setTimeout(fold, 220);
}

/** Folds a finished scroll into the camera and puts the scroll box back at rest, in one go so nothing moves. */
function fold() {
  clearTimeout(foldTimer);
  if (!off.x && !off.y) return;
  cam.x -= off.x;
  cam.y -= off.y;
  off.x = off.y = 0;
  viewport.scrollLeft = REST;
  viewport.scrollTop = REST;
  write();
}

/** The camera as it shows right now, scroll included. */
export function eff() {
  return { x: cam.x - off.x, y: cam.y - off.y, z: cam.z };
}

export function toWorld(sx: number, sy: number) {
  const e = eff();
  return { x: (sx - e.x) / e.z, y: (sy - e.y) / e.z };
}

export function toScreen(wx: number, wy: number) {
  const e = eff();
  return { x: wx * e.z + e.x, y: wy * e.z + e.y };
}

export function screenRect(r: Rect): Rect {
  const e = eff();
  return { x: r.x * e.z + e.x, y: r.y * e.z + e.y, w: r.w * e.z, h: r.h * e.z };
}

/** The part of the world on screen. */
export function visibleWorld(): Rect {
  const a = toWorld(0, 0);
  return { x: a.x, y: a.y, w: view.w / cam.z, h: view.h / cam.z };
}

/** Client coordinates to the viewport's. */
export function local(clientX: number, clientY: number) {
  return { x: clientX - view.left, y: clientY - view.top };
}

// The frame loop.

let frame = 0;
let dirty = false;
let movingTimer = 0;

function request() {
  if (!frame) frame = requestAnimationFrame(loop);
}

function changed() {
  dirty = true;
  request();
}

function loop(now: number) {
  frame = 0;
  for (const t of [...tickers]) if (t(now) === false) tickers.delete(t);
  if (dirty) write();
  if (tickers.size) request();
}

function write() {
  dirty = false;
  world.style.transform = `translate(${cam.x}px, ${cam.y}px) scale(${cam.z})`;
  if (!world.classList.contains("moving")) world.classList.add("moving");
  clearTimeout(movingTimer);
  movingTimer = window.setTimeout(settle, 140);
  for (const d of drawers) d();
}

function settle() {
  // Without will-change the browser paints the world again at the new size, so text and drawings come out sharp.
  world.classList.remove("moving");
  for (const s of settlers) s();
}

/** Redraws whatever follows the camera, without moving it. */
export function redraw() {
  for (const d of drawers) d();
}

export function setCam(x: number, y: number, z: number) {
  cam.x = x;
  cam.y = y;
  cam.z = clampZ(z);
  changed();
}

export const clampZ = (z: number) => Math.min(MAX_Z, Math.max(MIN_Z, z));

export function panBy(dx: number, dy: number) {
  cam.x += dx;
  cam.y += dy;
  changed();
}

export function zoomAt(sx: number, sy: number, factor: number) {
  const e = eff();
  const z = clampZ(cam.z * factor);
  const k = z / cam.z;
  cam.x = sx - (sx - e.x) * k + off.x;
  cam.y = sy - (sy - e.y) * k + off.y;
  cam.z = z;
  changed();
}

// Motion: a smooth wheel zoom, a fling after a drag, and flights to a place.

let wheelGoal = 0;
let wheelAt = { x: 0, y: 0 };
let stopWheel: (() => void) | null = null;

/** Eases toward a zoom over a few frames, for a mouse wheel that moves in big steps. */
export function smoothZoomAt(sx: number, sy: number, factor: number) {
  stopGlides();
  wheelGoal = clampZ((stopWheel ? wheelGoal : cam.z) * factor);
  wheelAt = { x: sx, y: sy };
  stopWheel ??= (() => {
    const remove = addTicker(() => {
      const ratio = wheelGoal / cam.z;
      if (Math.abs(Math.log(ratio)) < 0.002) {
        zoomAt(wheelAt.x, wheelAt.y, ratio);
        stopWheel = null;
        return false;
      }
      zoomAt(wheelAt.x, wheelAt.y, Math.pow(ratio, 0.28));
    });
    return () => {
      remove();
      stopWheel = null;
    };
  })();
}

let flingStop: (() => void) | null = null;
export function fling(vx: number, vy: number) {
  stopGlides();
  if (Math.hypot(vx, vy) < 0.08) return;
  let last = performance.now();
  flingStop = addTicker((now) => {
    const dt = Math.min(32, now - last);
    last = now;
    const decay = Math.exp(-dt / 260);
    vx *= decay;
    vy *= decay;
    panBy(vx * dt, vy * dt);
    if (Math.hypot(vx, vy) < 0.02) {
      flingStop = null;
      return false;
    }
  });
}

let flight: (() => void) | null = null;

function stopGlides() {
  flight?.();
  flight = null;
  flingStop?.();
  flingStop = null;
}

/** Stops any glide, fling or flight, as a person grabs the canvas. */
export function stopFlight() {
  stopGlides();
  stopWheel?.();
}

const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Flies the camera to show a part of the world, zooming out on the way when it is far, so the trip keeps its
 * bearings (van Wijk and Nuij's smooth zoom, the one d3 uses).
 */
export function flyTo(r: Rect, opts: { pad?: number; maxZ?: number; minZ?: number; instant?: boolean } = {}) {
  fold();
  stopFlight();
  const pad = opts.pad ?? 80;
  // Frame it in the part of the screen the controls leave open.
  const W = Math.max(80, view.w - insets.left - insets.right), H = Math.max(80, view.h - insets.top - insets.bottom);
  const cx = insets.left + W / 2, cy = insets.top + H / 2;
  const zFit = Math.min((W - pad * 2) / Math.max(r.w, 1e-6), (H - pad * 2) / Math.max(r.h, 1e-6));
  const z1 = clampZ(Math.max(opts.minZ ?? MIN_Z, Math.min(zFit, opts.maxZ ?? MAX_Z)));
  const c0 = toWorld(cx, cy);
  const p0: [number, number, number] = [c0.x, c0.y, W / cam.z];
  const p1: [number, number, number] = [r.x + r.w / 2, r.y + r.h / 2, W / z1];
  const place = ([ux, uy, w]: [number, number, number]) => {
    const z = W / w;
    setCam(cx - ux * z, cy - uy * z, z);
  };
  if (opts.instant || reduceMotion()) return place(p1);
  const path = interpolateZoom(p0, p1);
  const ms = Math.min(1100, Math.max(320, path.duration * 0.9));
  const t0 = performance.now();
  const remove = addTicker((now) => {
    const t = Math.min(1, (now - t0) / ms);
    place(path.at(easeInOut(t)));
    if (t >= 1) {
      flight = null;
      return false;
    }
  });
  flight = () => remove();
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function interpolateZoom(p0: [number, number, number], p1: [number, number, number]) {
  const rho = Math.SQRT2, rho2 = 2, rho4 = 4;
  const [ux0, uy0, w0] = p0;
  const [ux1, uy1, w1] = p1;
  const dx = ux1 - ux0, dy = uy1 - uy0, d2 = dx * dx + dy * dy;
  if (d2 < 1e-9) {
    const S = Math.log(w1 / w0) / rho;
    return {
      duration: Math.abs(S) * 1000,
      at: (t: number): [number, number, number] => [ux0 + t * dx, uy0 + t * dy, w0 * Math.exp(rho * t * S)],
    };
  }
  const d1 = Math.sqrt(d2);
  const b0 = (w1 * w1 - w0 * w0 + rho4 * d2) / (2 * w0 * rho2 * d1);
  const b1 = (w1 * w1 - w0 * w0 - rho4 * d2) / (2 * w1 * rho2 * d1);
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0);
  const r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
  const S = (r1 - r0) / rho;
  return {
    duration: S * 1000,
    at: (t: number): [number, number, number] => {
      const s = t * S;
      const coshr0 = Math.cosh(r0);
      const u = (w0 / (rho2 * d1)) * (coshr0 * Math.tanh(rho * s + r0) - Math.sinh(r0));
      return [ux0 + u * dx, uy0 + u * dy, (w0 * coshr0) / Math.cosh(rho * s + r0)];
    },
  };
}
