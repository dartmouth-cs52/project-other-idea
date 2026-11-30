import "./styles.css";
import { reveal } from "./actions.ts";
import { flyTo, initCamera, redraw, setCam, view } from "./camera.ts";
import { clearAll, deleteBlob, listBlobs, loadDoc } from "./db.ts";
import { initGrid } from "./grid.ts";
import { h } from "./icons.ts";
import { initInput } from "./input.ts";
import { bboxOf, type Doc, ROOT, worldRect } from "./model.ts";
import { initOverlay } from "./overlay.ts";
import { seedDoc } from "./seed.ts";
import { on, replaceDoc, saveNow, store } from "./store.ts";
import { initChrome, loadPrefs } from "./ui/chrome.ts";
import { onShowOnCanvas } from "./ui/viewer.ts";
import { initView, sync } from "./view.ts";

const stage = h("main.stage", { "aria-label": "Canvas" });
const grid = h("canvas.grid", { "aria-hidden": "true" });
const viewport = h("div.viewport");
const world = h("div.world");
const overlay = h("div.overlay");
viewport.append(world);
stage.append(grid, viewport, overlay);
document.getElementById("app")!.append(stage);

initCamera(viewport, world);
initGrid(grid);
initView(world);
initOverlay(overlay);
initInput(viewport, overlay);
loadPrefs();
initChrome(stage, () => void reset());
onShowOnCanvas(reveal);
on((what) => what.has("doc") && sync());

function isDoc(x: unknown): x is Doc {
  return !!x && typeof x === "object" && "items" in x && "kids" in x && Array.isArray((x as Doc).kids[ROOT]);
}

/** Shows the whole map when the page opens, or on a phone, the biggest folder, so the cards are big enough to read. */
function frameStart() {
  const ids = store.doc.kids[ROOT] ?? [];
  const area = (id: string) => store.doc.items[id].w * store.doc.items[id].h;
  const main = innerWidth < 700 ? [...ids].sort((a, b) => area(b) - area(a)).slice(0, 1) : ids;
  const box = bboxOf(main.map((id) => worldRect(store.doc, id)));
  if (box) flyTo(box, { pad: 56, maxZ: 1, instant: true });
  else setCam(view.w / 2, view.h / 2, 1);
}

async function start() {
  const params = new URLSearchParams(location.search);
  if (params.has("reset")) await clearAll();
  const saved = await loadDoc();
  replaceDoc(isDoc(saved) ? saved : seedDoc());
  sync();
  frameStart();
  redraw();
  requestAnimationFrame(() => document.body.classList.add("ready"));
  void collect();
  const go = params.get("item");
  if (go) {
    const hit = Object.values(store.doc.items).find((it) => it.name.toLowerCase() === go.toLowerCase());
    if (hit) setTimeout(() => reveal(hit.id), 300);
  }
}

/** Deletes kept files nothing on the map uses any more, as a page opens. */
async function collect() {
  const used = new Set<string>();
  for (const it of Object.values(store.doc.items)) {
    if (it.kind !== "file") continue;
    for (const s of [it.src, it.thumb]) if (s && "blob" in s) used.add(s.blob);
  }
  for (const k of await listBlobs()) if (!used.has(String(k))) void deleteBlob(String(k));
}

async function reset() {
  if (!confirm("Put the demo workspace back the way it started? Files you added are removed.")) return;
  await clearAll();
  replaceDoc(seedDoc());
  sync();
  const box = bboxOf((store.doc.kids[ROOT] ?? []).map((id) => worldRect(store.doc, id)));
  if (box) flyTo(box, { pad: 80, maxZ: 1 });
}

addEventListener("pagehide", () => void saveNow());
document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && void saveNow());

// Haptic goes in the way a customer adds it: one script tag. ?haptic=0 leaves it out.
const params = new URLSearchParams(location.search);
const src = import.meta.env.VITE_HAPTIC_SRC ?? "http://localhost:4000/widget.js";
const site = params.get("haptic.site") ?? import.meta.env.VITE_HAPTIC_SITE ?? "site_canvas";
if (params.get("haptic") !== "0" && src && site) {
  const tag = document.createElement("script");
  tag.src = src;
  tag.async = true;
  tag.dataset.site = site;
  document.body.appendChild(tag);
}

void start();
