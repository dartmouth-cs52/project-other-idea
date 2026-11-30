# Canvas

A spatial file system on an infinite canvas, built to try Haptic on the kind of product FileMap makes. Every file, folder and note sits on one canvas you pan and zoom. Folders are panels that nest, and shrinking a folder by its corner shrinks everything inside it, so an old project can sit in a corner as a miniature and still open up when you zoom in.

It starts with a made-up architecture studio, Hollis Reyes, partway through a library competition: drawings, renders, site photos, references, admin and an archive of older jobs. Architects are who FileMap sells to. Every picture is an SVG drawn from a seed in `src/art.ts`, so a floor plan stays sharp at any zoom and nothing has to be downloaded.

## Run it

```bash
cd canvas
npm install
npm run dev        # http://localhost:4300
npm run build      # typecheck, then build to dist/
```

`?reset` starts from the seed workspace again. `?haptic=0` leaves Haptic out. `?item=Section%20B-B.pdf` opens with the canvas on that file.

## With Haptic

The page adds the widget with one script tag, from `VITE_HAPTIC_SRC` (default `http://localhost:4000/widget.js`) for the site `VITE_HAPTIC_SITE` (default `site_canvas`).

```bash
node canvas/scripts/make-site.mjs   # writes data/sites/site_canvas.json from haptic-notes.md
npm run dev                          # from the repo root: the Haptic server on :4000
cd canvas && npm run dev             # the canvas on :4300
```

The server's model comes from `.env`. `HAPTIC_MODEL=mock` runs it with the stand-in model, which costs nothing but picks its target crudely.

Three things make the canvas easy for a guide to read and point into:

- **Every item is a DOM element with a name.** The widget skips `<canvas>` elements, so a canvas drawn with WebGL would look empty to it. Here a card is a `div` with `role="button"` and a label like `Section B-B.pdf, PDF`, and a folder is a `role="group"` with a title bar you can click.
- **Scrolling something into view moves the camera.** The viewport is a scroll box resting in the middle of a huge scroll area. When the widget calls `scrollIntoView` on a card that is off the screen, the box scrolls, the camera counts it as a pan, and once the scroll ends the box goes back to rest. Nothing in the widget had to change for this. See `src/camera.ts`.
- **Everything has a way in by clicking.** Moving a file into a folder works by dragging, and also through Move to… in the bar over a selection. The Map list on the left and Search both fly to anything, however far away it is.

`haptic-notes.md` is what the guide knows about the product.

## How it works

- `src/model.ts`: the map. Each item's position and size are in its parent's units, and a folder has a scale for what is inside it. `frameOf` turns a parent's units into the world's.
- `src/camera.ts`: pan, zoom, flights and the scroll box. The world is one element moved by one CSS transform. While it moves it has `will-change: transform`, and 140 ms after it stops that comes off so the browser paints text and drawings sharp at the new size.
- `src/view.ts`: one DOM element per item, nested the way folders nest. A redraw touches only items that changed.
- `src/input.ts`: one session per press, for moving, the selection box, panning, pinching and resizing. A drag lifts its items into a layer at the top of the world, eases them to the scale of the folder under the pointer, snaps them to the grid, and drops them in.
- `src/grid.ts`: lines every 8, 32, 128… world units. Each set fades in as it gets far enough apart to read, and a line takes the strength of the coarsest set it is in, so the grid never jumps while zooming.
- `src/overlay.ts`: selection outlines, handles, the drop target and the action bar, drawn in screen pixels so they stay the same size at any zoom.
- `src/files.ts`: files and folders dropped in from the computer. The bytes go to IndexedDB, with a small copy for photos, the first page of a PDF and a frame of a video.

The map and dropped files are kept in IndexedDB in the browser, so each visitor has their own copy.

## Controls

Two fingers pan and a pinch zooms. A mouse wheel zooms, and the settings menu can make it pan instead. Space and drag, or the middle button, pans. `?` lists every shortcut.
