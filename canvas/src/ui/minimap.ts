// A small map of the whole canvas in the corner, with the part on screen outlined. Click or drag in it to go there.

import { cam, eff, onCamera, setCam, stopFlight, view, visibleWorld } from "../camera.ts";
import { h } from "../icons.ts";
import { bboxOf, type Rect, ROOT, worldRect } from "../model.ts";
import { on, store } from "../store.ts";

const TINT: Record<string, string> = { slate: "#94a3b8", sky: "#7aa7e6", sage: "#8fb39a", sand: "#d2b48c", rose: "#e3a1ae", lilac: "#b3a1e0" };
const W = 208, H = 136;

export function initMinimap(): HTMLElement {
  const canvas = h("canvas.minimap", { width: W * 2, height: H * 2, "aria-hidden": "true" });
  const wrap = h("div.minimap-wrap", { title: "Map of the canvas. Click to go there." }, canvas);
  const ctx = canvas.getContext("2d")!;
  let fit = { x: 0, y: 0, k: 1 };
  let frame = 0;

  const draw = () => {
    frame = 0;
    if (!document.body.classList.contains("map-open")) return;
    const { doc } = store;
    const rects: { r: Rect; fill: string; folder: boolean }[] = [];
    const walk = (parent: string | null, depth: number) => {
      for (const id of doc.kids[parent ?? ROOT] ?? []) {
        const it = doc.items[id];
        rects.push({ r: worldRect(doc, id), fill: it.kind === "folder" ? TINT[it.tint] : it.kind === "note" ? "#e8d9a8" : "#c4c9d2", folder: it.kind === "folder" });
        if (it.kind === "folder" && depth < 2) walk(id, depth + 1);
      }
    };
    walk(null, 0);
    const content = bboxOf(rects.map((r) => r.r)) ?? { x: 0, y: 0, w: 1, h: 1 };
    const pad = 0.06;
    const k = Math.min(W / (content.w * (1 + pad * 2)), H / (content.h * (1 + pad * 2)));
    fit = { x: content.x + content.w / 2 - W / 2 / k, y: content.y + content.h / 2 - H / 2 / k, k };
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, W, H);
    for (const { r, fill, folder } of rects) {
      ctx.fillStyle = fill;
      ctx.globalAlpha = folder ? 0.28 : 0.9;
      const x = (r.x - fit.x) * k, y = (r.y - fit.y) * k;
      ctx.fillRect(x, y, Math.max(1, r.w * k), Math.max(1, r.h * k));
      if (folder) {
        ctx.globalAlpha = 0.7;
        ctx.strokeStyle = fill;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, Math.max(1, r.w * k - 1), Math.max(1, r.h * k - 1));
      }
    }
    ctx.globalAlpha = 1;
    const v = visibleWorld();
    const vx = (v.x - fit.x) * k, vy = (v.y - fit.y) * k;
    ctx.fillStyle = "rgba(59, 108, 246, 0.08)";
    ctx.fillRect(vx, vy, v.w * k, v.h * k);
    ctx.strokeStyle = "#3b6cf6";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(vx, vy, v.w * k, v.h * k);
  };
  const later = () => {
    if (!frame) frame = requestAnimationFrame(draw);
  };
  onCamera(later);
  on((what) => what.has("doc") && later());

  const go = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    const wx = fit.x + (e.clientX - r.left) / fit.k;
    const wy = fit.y + (e.clientY - r.top) / fit.k;
    stopFlight();
    const e2 = eff();
    setCam(view.w / 2 - wx * cam.z + (cam.x - e2.x), view.h / 2 - wy * cam.z + (cam.y - e2.y), cam.z);
  };
  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    go(e);
    const move = (ev: PointerEvent) => go(ev);
    const up = () => {
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
    };
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
  });
  (wrap as HTMLElement & { redraw?: () => void }).redraw = later;
  return wrap;
}
