// The grid under everything: lines every 8 world units, and every 32, 128 and so on, each set fading in as the
// camera gets close enough for it to mean something. A line always takes the strength of the coarsest set it belongs
// to, so the grid never jumps as you zoom. It shows up stronger while something is being moved, as FileMap's does.

import { addTicker, eff, onCamera, view } from "./camera.ts";

export const BASE = 8;
const STEP = 4;

let canvas!: HTMLCanvasElement;
let ctx!: CanvasRenderingContext2D;
let emphasis = 0;
let emphasisGoal = 0;

export function initGrid(el: HTMLCanvasElement) {
  canvas = el;
  ctx = canvas.getContext("2d")!;
  onCamera(draw);
}

/** Shows the grid more strongly, while something is dragged or resized. */
export function emphasize(on: boolean) {
  emphasisGoal = on ? 1 : 0;
  addTicker(() => {
    emphasis += (emphasisGoal - emphasis) * 0.2;
    if (Math.abs(emphasisGoal - emphasis) < 0.01) emphasis = emphasisGoal;
    draw();
    return emphasis !== emphasisGoal;
  });
}

/** The finest grid step, in world units, that is at least `minPx` apart on screen. */
export function stepFor(scale: number, minPx = 6) {
  let s = BASE;
  while (s * scale < minPx) s *= STEP;
  while (s / STEP >= BASE && (s / STEP) * scale >= minPx) s /= STEP;
  return s;
}

const ramp = (px: number, a: number, b: number) => Math.min(1, Math.max(0, (px - a) / (b - a)));
/** How strong a set of lines is, from how far apart they are on screen. Wider sets read as the major lines. */
const strength = (px: number) => ramp(px, 7, 48) * (1 + 0.7 * ramp(px, 60, 360));

function draw() {
  const dpr = devicePixelRatio || 1;
  const W = Math.round(view.w * dpr), H = Math.round(view.h * dpr);
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }
  ctx.clearRect(0, 0, W, H);
  const { x, y, z } = eff();
  const first = stepFor(z, 7);
  const levels: number[] = [];
  for (let s = first; s * z < Math.max(view.w, view.h) * 2 && levels.length < 5; s *= STEP) levels.push(s);
  const alphaBase = 0.055 + emphasis * 0.05;
  // Coarsest first, so each finer pass can skip the lines a coarser one already drew.
  for (let i = levels.length - 1; i >= 0; i--) {
    const s = levels[i];
    const coarser = levels[i + 1];
    const px = s * z;
    const a = strength(px) * alphaBase;
    if (a < 0.004) continue;
    ctx.strokeStyle = `rgba(28, 39, 64, ${a})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const x0 = Math.floor(-x / z / s) * s;
    for (let wx = x0; wx * z + x < view.w; wx += s) {
      if (coarser && Math.abs(wx / coarser - Math.round(wx / coarser)) < 1e-6) continue;
      const sx = Math.round((wx * z + x) * dpr) + 0.5;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, H);
    }
    const y0 = Math.floor(-y / z / s) * s;
    for (let wy = y0; wy * z + y < view.h; wy += s) {
      if (coarser && Math.abs(wy / coarser - Math.round(wy / coarser)) < 1e-6) continue;
      const sy = Math.round((wy * z + y) * dpr) + 0.5;
      ctx.moveTo(0, sy);
      ctx.lineTo(W, sy);
    }
    ctx.stroke();
  }
}
