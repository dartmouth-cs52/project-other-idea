// Opening a file: a large view over the canvas, like Quick Look. Left and right step through the files next to it.

import { blobOf, loadUrl } from "../files.ts";
import { h, icon, iconFor } from "../icons.ts";
import { extOf, type FileItem, type Id, kindLabel, pathOf, sizeLabel } from "../model.ts";
import { store } from "../store.ts";

let root: HTMLElement | null = null;
let showOnCanvas: (id: Id) => void = () => {};
export const onShowOnCanvas = (fn: (id: Id) => void) => (showOnCanvas = fn);

export const viewerOpen = () => !!root;

export function closeViewer() {
  root?.remove();
  root = null;
}

function siblings(id: Id): Id[] {
  const it = store.doc.items[id];
  return (store.doc.kids[it.parent ?? "root"] ?? []).filter((k) => store.doc.items[k]?.kind === "file");
}

export function openViewer(id: Id) {
  const it = store.doc.items[id];
  if (!it || it.kind !== "file") return;
  const back = document.activeElement as HTMLElement | null;
  closeViewer();
  const f = it as FileItem;
  const where = pathOf(store.doc, id).map((p) => p.name).join(" / ") || "Canvas";
  const close = h("button.vbtn", { type: "button", "aria-label": "Close", title: "Close (Esc)" }, icon("close", 18));
  const locate = h("button.vbtn.text", { type: "button" }, icon("locate", 16), h("span", {}, "Show on canvas"));
  const download = h("button.vbtn", { type: "button", "aria-label": "Download", title: "Download" }, icon("download", 17));
  const stage = h("div.vstage");
  const sibs = siblings(id);
  const i = sibs.indexOf(id);
  const prev = h("button.vnav.prev", { type: "button", "aria-label": "Previous file", disabled: i <= 0 }, icon("chevron", 22));
  const next = h("button.vnav.next", { type: "button", "aria-label": "Next file", disabled: i >= sibs.length - 1 }, icon("chevron", 22));
  const dialog = h("div.viewer", { role: "dialog", "aria-modal": "true", "aria-label": f.name },
    h("header.vhead", {},
      h("div.vtitle", {}, icon(iconFor(f), 18), h("div", {}, h("h2", {}, f.name), h("p", {}, `${kindLabel(f)} · ${sizeLabel(f.bytes)}${f.pages ? ` · ${f.pages} pages` : ""} · ${where}`))),
      h("div.vtools", {}, locate, download, close)),
    stage, prev, next);
  root = h("div.viewer-backdrop", {}, dialog);
  document.body.append(root);
  requestAnimationFrame(() => root?.classList.add("on"));
  void fill(stage, f);

  const done = () => {
    closeViewer();
    back?.focus?.({ preventScroll: true });
  };
  close.addEventListener("click", done);
  root.addEventListener("pointerdown", (e) => {
    if (e.target === root) done();
  });
  locate.addEventListener("click", () => {
    closeViewer();
    showOnCanvas(id);
  });
  download.addEventListener("click", () => void save(f));
  prev.addEventListener("click", () => openViewer(sibs[i - 1]));
  next.addEventListener("click", () => openViewer(sibs[i + 1]));
  dialog.addEventListener("keydown", (e) => {
    if (e.key === "Escape" || e.key === " ") done();
    else if (e.key === "ArrowLeft" && i > 0) openViewer(sibs[i - 1]);
    else if (e.key === "ArrowRight" && i < sibs.length - 1) openViewer(sibs[i + 1]);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  dialog.tabIndex = -1;
  dialog.focus({ preventScroll: true });
}

async function fill(stage: HTMLElement, f: FileItem) {
  const src = f.src;
  const generated = !!src && "gen" in src;
  if (f.type === "image" || (generated && (f.type === "pdf" || f.type === "sheet"))) {
    const url = await loadUrl(src);
    if (url) stage.append(h(`img.vimg${f.type !== "image" ? ".page" : ""}`, { src: url, alt: f.name }));
  } else if (f.type === "pdf" && src) {
    const url = await loadUrl(src);
    if (url) stage.append(h("iframe.vpdf", { src: url, title: f.name }));
  } else if (f.type === "video" && src) {
    const url = await loadUrl(src);
    if (url) stage.append(h("video.vvideo", { src: url, controls: true, autoplay: true }));
  } else if (f.type === "audio" && src) {
    const url = await loadUrl(src);
    stage.append(h("div.vnone", {}, icon("audio", 44, 1.2), h("p", {}, f.name), url ? h("audio", { src: url, controls: true }) : null));
  } else {
    stage.append(h("div.vnone", {}, icon(iconFor(f), 48, 1.1), h("p", {}, `No preview for .${extOf(f.name) || "file"} files`), h("span", {}, "Download it to open it in its own app.")));
  }
}

async function save(f: FileItem) {
  const blob = await blobOf(f.src);
  if (!blob) return;
  const a = h("a", { href: URL.createObjectURL(blob), download: f.src && "gen" in f.src ? `${f.name.replace(/\.[^.]+$/, "")}.svg` : f.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
