// The workspace a visitor starts with: a made-up architecture studio, Hollis Reyes, in the middle of a library
// competition. Architects are who FileMap sells to, and a project like this has the mess a spatial file system is for:
// drawings, renders, site photos, references, admin, and an archive of older jobs shrunk down in a corner.

import { artBytes, artRatio } from "./art.ts";
import { mount, type Node } from "./layout.ts";
import { cardHeight, type Doc, emptyDoc, type FileItem, type Folder, newId, type Note, type Tint, typeOf } from "./model.ts";

const DAY = 86_400_000;
let clock = 0;
const at = () => Date.now() - (clock++ % 40) * DAY * 0.37;

function base(name: string) {
  return { id: newId(), parent: null, x: 0, y: 0, name, at: at() };
}

function art(name: string, gen: string, w: number): Node {
  const ratio = artRatio(gen);
  const seed = Number(gen.split("|")[1]) || 1;
  const item: FileItem = { ...base(name), kind: "file", type: typeOf(name), w, h: cardHeight(w, ratio), bytes: artBytes(gen, seed), src: { gen }, ratio };
  if (item.type === "pdf") item.pages = 2 + (seed % 9);
  return { item };
}

function plain(name: string, bytes: number, w = 136): Node {
  return { item: { ...base(name), kind: "file", type: typeOf(name), w, h: cardHeight(w, 1.15), bytes, ratio: 1.15 } };
}

function note(name: string, text: string, w: number, h: number, tint: Tint = "sand"): Node {
  const item: Note = { ...base(name), kind: "note", text, w, h, tint };
  return { item };
}

function folder(name: string, tint: Tint, kids: Node[], wrap = 900, s = 1): Node {
  const item: Folder = { ...base(name), kind: "folder", tint, s, w: 0, h: 0 };
  return { item, kids, wrap };
}

const PRINCIPLES = `# Design principles

1. The building faces the water, not the road.
2. One long reading room, lit from the north.
3. Timber inside, brick outside.
4. Every floor can see the harbor.
5. The ground floor stays open to everyone, with no gates.`;

const CLIENT = `Call with the Brennan Quay Trust, 24 Nov

- They want the café open before the library opens, 7am.
- Children's library on the ground floor, not upstairs.
- Budget is fixed at £14.2m. No room for a basement.
- Next review: boards due 12 Dec.`;

const TODO = `To do this week

- Redraw section B-B with the new stair
- Export renders at 4K for the boards
- Send fee proposal to Mara
- Chase the site survey for the quay wall
- Pick a brick, the Reference folder has three options`;

const PRECEDENTS = `# Precedents

Long reading rooms with clerestory light.
Brick bases with timber above.
Public ground floors that run straight through to the water.

Look at the Precedent images next to this note.`;

const CONTACTS = `Team

Mara Okafor, project lead
Jonah Reyes, director
Tess Lindqvist, landscape
Ravi Menon, structure (Arup)
Quay Trust office, Mon to Thu`;

export function seedDoc(): Doc {
  clock = 0;
  const doc = emptyDoc();

  const harbor = folder("Harbor Library", "slate", [
    folder("Brief", "sand", [
      art("Competition brief.pdf", "doc|1|Competition brief|Harbor Library, Brennan Quay", 150),
      art("Site survey.pdf", "doc|2|Site survey|Topography and services", 150),
      note("Client notes.txt", CLIENT, 280, 230),
    ], 640),
    folder("Site", "sage", [
      art("Site plan.pdf", "plan|9|Site plan|A-001", 320),
      art("Sun study.png", "sun|1", 200),
      ...[1, 2, 3, 4, 5, 6].map((n) => art(`Site photo 0${n}.jpg`, `photo|${n}`, 200)),
    ], 760),
    folder("Drawings", "sky", [
      art("Ground floor plan.pdf", "plan|1|Ground floor plan|A-101", 320),
      art("First floor plan.pdf", "plan|2|First floor plan|A-102", 320),
      art("Second floor plan.pdf", "plan|3|Second floor plan|A-103", 320),
      art("North elevation.pdf", "elev|4|North elevation|A-201", 320),
      art("South elevation.pdf", "elev|5|South elevation|A-202", 320),
      art("Section A-A.pdf", "sect|6|Section A-A|A-301", 320),
      art("Section B-B.pdf", "sect|7|Section B-B|A-302", 320),
    ], 1040),
    folder("Renders", "lilac", [
      art("Harbor view.jpg", "render|1", 360),
      art("Reading room.jpg", "render|2", 360),
      art("Evening view.jpg", "render|3", 360),
      art("Entrance.jpg", "render|4", 360),
      folder("Options", "slate", [
        art("Option A massing.png", "render|5", 220),
        art("Option B massing.png", "render|6", 220),
        art("Option C massing.png", "render|7", 220),
      ], 720),
      art("Concept diagram.png", "diagram|1", 300),
    ], 1140),
    folder("Models", "slate", [
      plain("Massing v3.3dm", 48e6),
      plain("Facade detail.skp", 21e6),
      plain("Site model.3dm", 96e6),
      plain("Library.ifc", 132e6),
    ], 620),
    note("Design principles.txt", PRINCIPLES, 300, 250),
  ], 2300);

  const reference = folder("Reference", "rose", [
    art("Timber.jpg", "swatch|1|timber", 160),
    art("Brick.jpg", "swatch|2|brick", 160),
    art("Concrete.jpg", "swatch|3|concrete", 160),
    art("Terrazzo.jpg", "swatch|4|terrazzo", 160),
    art("Corten.jpg", "swatch|5|corten", 160),
    art("Palette, harbor.png", "palette|1", 300),
    art("Palette, garden.png", "palette|2", 300),
    art("Precedent 01.jpg", "render|8", 300),
    art("Precedent 02.jpg", "render|9", 300),
    note("Precedents.md", PRECEDENTS, 260, 220, "rose"),
  ], 1000);

  const admin = folder("Admin", "sand", [
    art("Fee proposal.pdf", "doc|8|Fee proposal|Stages 1 to 4", 140),
    art("Invoice 0142.pdf", "invoice|9|Invoice 0142|Brennan Quay Trust", 140),
    art("Invoice 0143.pdf", "invoice|10|Invoice 0143|Brennan Quay Trust", 140),
    art("Programme.xlsx", "sheet|1", 260),
    note("Team contacts.txt", CONTACTS, 240, 200),
  ], 760);

  const inbox = folder("Inbox", "sky", [
    art("Screenshot 2026-11-28.png", "render|10", 220),
    art("IMG_4471.jpg", "photo|7", 220),
    plain("Boards export.zip", 312e6),
    plain("Site meeting.m4a", 18e6),
  ], 520);

  const archive = folder("Archive 2025", "slate", [
    folder("Quay Street Housing", "sky", [
      ...[11, 12, 13, 14].map((n, i) => art(`QS plan level ${i}.pdf`, `plan|${n}|Level ${i} plan|QS-10${i}`, 300)),
      ...[11, 12, 13].map((n, i) => art(`QS render ${i + 1}.jpg`, `render|${n}`, 300)),
      art("QS elevation.pdf", "elev|15|Street elevation|QS-201", 300),
    ], 1300),
    folder("Elm Court School", "sage", [
      ...[17, 18, 19].map((n, i) => art(`EC plan ${i + 1}.pdf`, `plan|${n}|Plan ${i + 1}|EC-10${i + 1}`, 300)),
      art("EC section.pdf", "sect|20|Hall section|EC-301", 300),
      ...[14, 15].map((n, i) => art(`EC render ${i + 1}.jpg`, `render|${n}`, 300)),
      ...[8, 9, 10, 11].map((n, i) => art(`EC site ${i + 1}.jpg`, `photo|${n}`, 200)),
    ], 1300),
    folder("Mill Lane Studio", "sand", [
      ...[16, 17, 18].map((n, i) => art(`ML render ${i + 1}.jpg`, `render|${n}`, 300)),
      art("ML plan.pdf", "plan|21|Studio plan|ML-101", 300),
      art("ML invoice.pdf", "invoice|22|Invoice 0098|Mill Lane Co-op", 140),
      note("Lessons.txt", "What we would do again:\n\n- North light in the studio\n- Cheap shell, good windows\n- Ask the neighbours early", 240, 200),
    ], 1300),
  ], 2800, 0.28);

  const h = mount(doc, harbor, null, 0, 0);
  const r = mount(doc, reference, null, 0, 0);
  r.x = Math.round(h.w + 160);
  r.y = 0;
  const a = mount(doc, admin, null, 0, 0);
  a.x = r.x;
  a.y = Math.round(r.h + 120);
  const todo = mount(doc, note("To do this week.txt", TODO, 300, 260, "sand"), null, 0, 0);
  todo.x = -460;
  todo.y = 0;
  const ib = mount(doc, inbox, null, 0, 0);
  ib.x = -460 - Math.max(0, ib.w - 300);
  ib.y = 340;
  const ar = mount(doc, archive, null, 0, 0);
  ar.x = r.x;
  ar.y = Math.round(a.y + a.h + 120);
  for (const it of Object.values(doc.items)) {
    it.x = Math.round(it.x);
    it.y = Math.round(it.y);
  }
  return doc;
}
