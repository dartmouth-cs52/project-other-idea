// The controls that float over the canvas: the bar at the top, the tools at the bottom, zoom, and the shortcut sheet.

import { createFolder, createNote, importAt, zoomStep, zoomTo100, zoomToFit, zoomToSelection } from "../actions.ts";
import { cam, onCamera, toWorld } from "../camera.ts";
import { h, icon, type IconName } from "../icons.ts";
import { hooks, prefs, type WheelMode } from "../input.ts";
import { on, onSaved, setTool, store } from "../store.ts";
import { openMenu } from "./menu.ts";
import { initMinimap } from "./minimap.ts";
import { openSearch } from "./search.ts";
import { initSidebar, setSidebar, sidebarOpen } from "./sidebar.ts";

function button(label: string, ic: IconName, run: (e: MouseEvent) => void, opts: { kbd?: string; text?: string; cls?: string } = {}) {
  const b = h(`button.btn${opts.cls ? `.${opts.cls}` : ""}`, { type: "button", "aria-label": label, title: opts.kbd ? `${label}  ${opts.kbd}` : label }, icon(ic, 17), opts.text ? h("span", {}, opts.text) : null);
  b.addEventListener("click", run);
  return b;
}

export function initChrome(stage: HTMLElement, resetDemo: () => void) {
  const file = h("input", { type: "file", multiple: true, hidden: true, "aria-hidden": "true", tabindex: -1 });
  let pickAt: { x: number; y: number } | undefined;
  file.addEventListener("change", () => {
    const files = [...(file.files ?? [])];
    file.value = "";
    void importAt(files.map((f) => ({ name: f.name, file: f })), pickAt);
  });
  hooks.pickFiles = (at) => {
    pickAt = at;
    file.click();
  };
  hooks.search = () => openSearch();
  hooks.toggleSidebar = () => setSidebar(!sidebarOpen());
  hooks.toggleMinimap = () => {
    document.body.classList.toggle("map-open");
    (minimap as HTMLElement & { redraw?: () => void }).redraw?.();
  };
  hooks.help = openHelp;

  // Top left: the workspace.
  const saved = h("span.saved", { role: "status", title: "Saved in this browser" }, icon("saved", 15), h("span", {}, "Saved"));
  onSaved((ok) => {
    saved.classList.toggle("saving", !ok);
    saved.replaceChildren(icon(ok ? "saved" : "cloud", 15), h("span", {}, ok ? "Saved" : "Saving"));
  });
  const brand = h("div.island.brand", {},
    button("Show the map list", "sidebar", () => hooks.toggleSidebar(), { kbd: "⌘\\", cls: "side-toggle" }),
    h("div.mark", { "aria-hidden": "true" }, h("i"), h("i"), h("i"), h("i")),
    h("div.ws", {}, h("strong", {}, "Harbor Library"), h("span", {}, "Hollis Reyes Architects")),
    saved);

  // Top middle: search.
  const search = h("button.island.search-btn", { type: "button", "aria-label": "Search files and notes" }, icon("search", 16), h("span", {}, "Search files and notes"), h("kbd", {}, "⌘K"));
  search.addEventListener("click", () => openSearch());

  // Top right: help and the demo's settings.
  const more = button("Settings", "more", (e) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const wheel = (m: WheelMode, label: string) => ({ label: `${prefs.wheel === m ? "✓ " : ""}${label}`, run: () => setWheel(m) });
    openMenu(r.right - 240, r.bottom + 8, [
      wheel("auto", "Scroll wheel: decide for me"),
      wheel("zoom", "Scroll wheel zooms"),
      wheel("pan", "Scroll wheel pans"),
      "-",
      { label: "Keyboard shortcuts", icon: "keyboard", kbd: "?", run: openHelp },
      { label: "Reset the demo workspace", icon: "reset", danger: true, run: resetDemo },
    ], "Settings");
  });
  const right = h("div.island.right", {}, button("Keyboard shortcuts", "keyboard", openHelp, { kbd: "?" }), more);

  // Bottom middle: tools.
  const select = button("Select", "select", () => setTool("select"), { kbd: "V" });
  const hand = button("Hand, to pan", "hand", () => setTool("hand"), { kbd: "H or hold Space" });
  const tools = h("div.island.tools", { role: "toolbar", "aria-label": "Tools" },
    select, hand, h("span.div"),
    button("New note", "note", () => createNote(), { kbd: "N", text: "Note" }),
    button("New folder", "folderPlus", () => createFolder(), { kbd: "F", text: "Folder" }),
    button("Add files", "upload", () => hooks.pickFiles(), { text: "Add files" }));
  const markTool = () => {
    select.setAttribute("aria-pressed", String(store.tool === "select"));
    hand.setAttribute("aria-pressed", String(store.tool === "hand"));
    stage.classList.toggle("hand-tool", store.tool === "hand");
  };
  on((what) => what.has("tool") && markTool());
  markTool();

  // Bottom right: zoom and the minimap.
  const pct = h("button.btn.pct", { type: "button", "aria-label": "Zoom options", title: "Zoom options" }, "100%");
  pct.addEventListener("click", () => {
    const r = pct.getBoundingClientRect();
    openMenu(r.left - 60, r.top - 196, [
      { label: "Zoom to fit", icon: "zoomFit", kbd: "⇧1", run: zoomToFit },
      { label: "Zoom to selection", icon: "locate", kbd: "⇧2", run: zoomToSelection },
      { label: "Zoom to 100%", icon: "grid", kbd: "⇧0", run: zoomTo100 },
      "-",
      { label: "Show minimap", icon: "minimap", kbd: "M", run: () => hooks.toggleMinimap() },
    ], "Zoom");
  });
  onCamera(() => {
    const z = cam.z;
    pct.textContent = z >= 10 ? `${Math.round(z * 100)}%` : `${Math.round(z * 100)}%`;
  });
  const minimap = initMinimap();
  const zoom = h("div.island.zoom", {},
    button("Zoom out", "minus", () => zoomStep(-1), { kbd: "−" }), pct, button("Zoom in", "plus", () => zoomStep(1), { kbd: "+" }), h("span.div"),
    button("Zoom to fit", "zoomFit", zoomToFit, { kbd: "⇧1" }), button("Minimap", "minimap", () => hooks.toggleMinimap(), { kbd: "M", cls: "map-toggle" }));

  stage.append(
    h("div.chrome.top", {}, brand, search, right),
    h("div.chrome.bottom", {}, tools),
    h("div.chrome.corner", {}, minimap, zoom),
    initSidebar(),
    file,
  );
  let side = innerWidth > 1180;
  try {
    const kept = localStorage.getItem("canvas.side");
    if (kept) side = kept === "1";
  } catch {
    // Use the default.
  }
  setSidebar(side);
  void toWorld;
}

function setWheel(m: WheelMode) {
  prefs.wheel = m;
  try {
    localStorage.setItem("canvas.wheel", m);
  } catch {
    // Only for this visit, then.
  }
}

export function loadPrefs() {
  try {
    const w = localStorage.getItem("canvas.wheel") as WheelMode | null;
    if (w === "auto" || w === "zoom" || w === "pan") prefs.wheel = w;
  } catch {
    // Defaults.
  }
}

const KEYS: [string, string][] = [
  ["Pan", "Scroll with two fingers, drag with Space held, or the middle button"],
  ["Zoom", "Pinch, or ⌘ and scroll. A mouse wheel zooms"],
  ["Zoom to fit / to selection / 100%", "⇧1 / ⇧2 / ⇧0"],
  ["Open a file, or zoom into a folder", "Double click, Enter, or Space for a file"],
  ["Move into a folder", "Drag it there"],
  ["Shrink a folder and its contents", "Drag a corner. Alt and a corner resizes only its frame"],
  ["Turn off grid snapping", "Hold Alt while dragging, ⌘ while resizing"],
  ["New note / new folder", "N / F, or double click the canvas"],
  ["Group into a folder / ungroup", "⌘G / ⇧⌘G"],
  ["Rename", "F2"],
  ["Duplicate / delete", "⌘D / Delete"],
  ["Nudge", "Arrow keys, with ⇧ for bigger steps"],
  ["Search", "⌘K or /"],
  ["Undo / redo", "⌘Z / ⇧⌘Z"],
  ["Move to a folder without dragging", "M with something selected"],
  ["Map list / minimap", "⌘\\ / M with nothing selected"],
];

function openHelp() {
  if (document.querySelector(".help-backdrop")) return;
  const close = button("Close", "close", () => root.remove());
  const root = h("div.help-backdrop", {}, h("div.help", { role: "dialog", "aria-modal": "true", "aria-label": "Keyboard shortcuts", tabindex: -1 },
    h("header", {}, h("h2", {}, "Moving around"), close),
    h("dl", {}, ...KEYS.flatMap(([a, b]) => [h("dt", {}, a), h("dd", {}, b)]))));
  document.body.append(root);
  requestAnimationFrame(() => root.classList.add("on"));
  root.addEventListener("pointerdown", (e) => e.target === root && root.remove());
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape" || e.key === "?") {
      e.stopPropagation();
      root.remove();
    }
  });
  (root.firstElementChild as HTMLElement).focus();
}
