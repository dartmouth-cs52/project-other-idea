// Writes the site file the local Haptic server reads for the canvas demo, data/sites/site_canvas.json, from
// haptic-notes.md. The canvas is one page with no help docs, so the notes are all the site knowledge there is.
//
//   node canvas/scripts/make-site.mjs [origin]      origin defaults to http://localhost:4300

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const origin = process.argv[2] ?? "http://localhost:4300";
const notes = readFileSync(join(here, "..", "haptic-notes.md"), "utf8").trim();
const now = new Date().toISOString();

const site = {
  version: 1,
  id: "site_canvas",
  name: "Harbor Library canvas",
  origin,
  allowedOrigins: [origin],
  appearance: { accent: "#3b6cf6", position: "bottom-right", launcherLabel: "Ask" },
  notes,
  docs: [],
  pages: [{ path: "/", title: "Harbor Library · Canvas", headings: [], links: [], buttons: ["Search files and notes", "Note", "Folder", "Add files", "Zoom to fit"], fields: [] }],
  source: { url: origin, maxPages: 1, docs: [], notesFile: "canvas/haptic-notes.md" },
  createdAt: now,
  updatedAt: now,
};

const out = join(root, "data", "sites", "site_canvas.json");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(site, null, 2)}\n`);
console.log(`Wrote ${out}`);
