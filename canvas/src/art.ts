// Pictures for the made-up studio's files, drawn as SVG from a seed. Being vectors, a floor plan stays sharp however
// far in someone zooms, the way FileMap shows a full-size image when you get close.
//
// A file made by the seed keeps a key like "plan|3|Ground floor plan|A-101", and `artUrl` turns it into a picture.

const FONT = `font-family="Helvetica Neue, Helvetica, Arial, sans-serif"`;
const INK = "#1d2330";

function rng(seed: number) {
  let a = seed * 2654435761 >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const r1 = (n: number) => Math.round(n * 10) / 10;
const svg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;

/** The sheet border and title block every drawing has. */
function sheet(W: number, H: number, title: string, code: string, scale: string) {
  const bx = W - 24 - 380, by = H - 24 - 112;
  return `<rect width="${W}" height="${H}" fill="#fff"/>
  <rect x="24" y="24" width="${W - 48}" height="${H - 48}" fill="none" stroke="${INK}" stroke-width="2"/>
  <rect x="${bx}" y="${by}" width="380" height="112" fill="#fff" stroke="${INK}" stroke-width="1.5"/>
  <line x1="${bx}" y1="${by + 34}" x2="${bx + 380}" y2="${by + 34}" stroke="${INK}" stroke-width=".8"/>
  <line x1="${bx + 270}" y1="${by + 34}" x2="${bx + 270}" y2="${by + 112}" stroke="${INK}" stroke-width=".8"/>
  <text x="${bx + 14}" y="${by + 22}" ${FONT} font-size="12" letter-spacing="2.4" fill="${INK}" font-weight="600">HARBOR LIBRARY</text>
  <text x="${bx + 366}" y="${by + 22}" ${FONT} font-size="10" letter-spacing="1.2" fill="#6b7280" text-anchor="end">HOLLIS REYES</text>
  <text x="${bx + 14}" y="${by + 66}" ${FONT} font-size="21" fill="${INK}">${esc(title)}</text>
  <text x="${bx + 14}" y="${by + 94}" ${FONT} font-size="11" fill="#6b7280">${esc(scale)}</text>
  <text x="${bx + 325}" y="${by + 84}" ${FONT} font-size="26" font-weight="600" fill="${INK}" text-anchor="middle">${esc(code)}</text>`;
}

const ROOMS = ["READING ROOM", "STACKS", "CAFE", "FOYER", "WORKSHOP", "STUDY", "OFFICE", "STORE", "WC", "PLANT", "CHILDREN", "GALLERY", "EVENTS", "LOUNGE", "ARCHIVE", "SEMINAR"];
const WASH = ["#eaf0fa", "#f6efe3", "#ecf4ec", "#f4ecf3", "#fdf6dc"];

function plan(seed: number, title: string, code: string) {
  const R = rng(seed);
  const W = 1414, H = 1000;
  const bx = 120, by = 130;
  const bw = 700 + R() * 160, bh = 480 + R() * 120;
  let walls = "", fills = "", labels = "", doors = "";
  let roomNo = 0;
  const split = (x: number, y: number, w: number, h: number, d: number) => {
    if (d === 0 || (w < 170 && h < 170)) {
      const name = ROOMS[(seed * 3 + roomNo++) % ROOMS.length];
      if (R() < 0.55) fills += `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" fill="${WASH[Math.floor(R() * WASH.length)]}"/>`;
      if (w > 90 && h > 60) {
        labels += `<text x="${r1(x + w / 2)}" y="${r1(y + h / 2)}" ${FONT} font-size="12" letter-spacing="1.4" fill="${INK}" text-anchor="middle">${name}</text>`;
        labels += `<text x="${r1(x + w / 2)}" y="${r1(y + h / 2 + 17)}" ${FONT} font-size="10" fill="#6b7280" text-anchor="middle">${Math.round((w * h) / 1200)} m²</text>`;
      }
      if (name === "STACKS" && w > 120) for (let i = 1; i < 6; i++) walls += `<line x1="${r1(x + 18)}" y1="${r1(y + (h * i) / 6)}" x2="${r1(x + w - 18)}" y2="${r1(y + (h * i) / 6)}" stroke="#9aa3b2" stroke-width="5"/>`;
      return;
    }
    const vertical = w > h ? R() < 0.8 : R() < 0.2;
    const t = 0.35 + R() * 0.3;
    if (vertical) {
      const sx = x + w * t;
      const g = y + 20 + R() * (h - 80);
      walls += `<path d="M${r1(sx)} ${r1(y)}V${r1(g)}M${r1(sx)} ${r1(g + 34)}V${r1(y + h)}" stroke="${INK}" stroke-width="4"/>`;
      doors += `<path d="M${r1(sx)} ${r1(g)}h28M${r1(sx)} ${r1(g)}a34 34 0 0 1 34 34" fill="none" stroke="${INK}" stroke-width=".8"/>`;
      split(x, y, w * t, h, d - 1);
      split(sx, y, w * (1 - t), h, d - 1);
    } else {
      const sy = y + h * t;
      const g = x + 20 + R() * (w - 80);
      walls += `<path d="M${r1(x)} ${r1(sy)}H${r1(g)}M${r1(g + 34)} ${r1(sy)}H${r1(x + w)}" stroke="${INK}" stroke-width="4"/>`;
      doors += `<path d="M${r1(g)} ${r1(sy)}v-28M${r1(g)} ${r1(sy)}a34 34 0 0 0 34 -34" fill="none" stroke="${INK}" stroke-width=".8"/>`;
      split(x, y, w, h * t, d - 1);
      split(x, sy, w, h * (1 - t), d - 1);
    }
  };
  split(bx, by, bw, bh, 3 + (seed % 2));
  let grid = "";
  const cols = 5, rows = 4;
  for (let i = 0; i <= cols; i++) {
    const x = r1(bx + (bw * i) / cols);
    grid += `<line x1="${x}" y1="${by - 48}" x2="${x}" y2="${r1(by + bh + 26)}" stroke="#9aa3b2" stroke-width=".8" stroke-dasharray="14 5 3 5"/>`;
    grid += `<circle cx="${x}" cy="${by - 64}" r="15" fill="#fff" stroke="${INK}" stroke-width="1.2"/><text x="${x}" y="${by - 59.5}" ${FONT} font-size="13" text-anchor="middle" fill="${INK}">${String.fromCharCode(65 + i)}</text>`;
  }
  for (let j = 0; j <= rows; j++) {
    const y = r1(by + (bh * j) / rows);
    grid += `<line x1="${bx - 48}" y1="${y}" x2="${r1(bx + bw + 26)}" y2="${y}" stroke="#9aa3b2" stroke-width=".8" stroke-dasharray="14 5 3 5"/>`;
    grid += `<circle cx="${bx - 64}" cy="${y}" r="15" fill="#fff" stroke="${INK}" stroke-width="1.2"/><text x="${bx - 64}" y="${y + 4.5}" ${FONT} font-size="13" text-anchor="middle" fill="${INK}">${j + 1}</text>`;
  }
  const nx = W - 180, ny = 120;
  const north = `<circle cx="${nx}" cy="${ny}" r="34" fill="none" stroke="${INK}" stroke-width="1.2"/><path d="M${nx} ${ny - 30}L${nx + 12} ${ny + 18}L${nx} ${ny + 8}L${nx - 12} ${ny + 18}Z" fill="${INK}"/><text x="${nx}" y="${ny + 56}" ${FONT} font-size="12" text-anchor="middle" fill="${INK}">N</text>`;
  let bar = "";
  for (let i = 0; i < 5; i++) bar += `<rect x="${120 + i * 40}" y="${H - 84}" width="40" height="8" fill="${i % 2 ? "#fff" : INK}" stroke="${INK}" stroke-width="1"/>`;
  bar += `<text x="120" y="${H - 58}" ${FONT} font-size="10" fill="#6b7280">0</text><text x="320" y="${H - 58}" ${FONT} font-size="10" fill="#6b7280" text-anchor="end">20 m</text>`;
  const dim = `<path d="M${bx} ${by - 100}H${r1(bx + bw)}M${bx} ${by - 108}v16M${r1(bx + bw)} ${by - 108}v16" stroke="${INK}" stroke-width=".8"/><text x="${r1(bx + bw / 2)}" y="${by - 106}" ${FONT} font-size="11" text-anchor="middle" fill="${INK}">${Math.round(bw * 48)}</text>`;
  return svg(W, H, `${sheet(W, H, title, code, "Scale 1:200 at A3")}${grid}<rect x="${bx}" y="${by}" width="${r1(bw)}" height="${r1(bh)}" fill="#fbfbf9"/>${fills}${walls}${doors}<rect x="${bx}" y="${by}" width="${r1(bw)}" height="${r1(bh)}" fill="none" stroke="${INK}" stroke-width="9"/>${labels}${north}${bar}${dim}`);
}

function elevation(seed: number, title: string, code: string, section: boolean) {
  const R = rng(seed);
  const W = 1414, H = 1000, gy = 700;
  let body = "";
  let x = 150;
  const levels = new Set<number>();
  const n = 2 + Math.floor(R() * 2);
  for (let i = 0; i < n; i++) {
    const w = 220 + R() * 200;
    const floors = 2 + Math.floor(R() * 3);
    const fh = 92;
    const h = floors * fh + 30;
    const top = gy - h;
    levels.add(top);
    const fins = R() < 0.5;
    body += `<rect x="${r1(x)}" y="${r1(top)}" width="${r1(w)}" height="${r1(h)}" fill="${section ? "#fff" : "#f7f5f1"}" stroke="${INK}" stroke-width="${section ? 7 : 2.2}"/>`;
    for (let f = 0; f < floors; f++) {
      const fy = gy - f * fh;
      levels.add(fy);
      if (section) {
        body += `<rect x="${r1(x)}" y="${r1(fy - 8)}" width="${r1(w)}" height="8" fill="${INK}"/>`;
        if (R() < 0.6) body += `<line x1="${r1(x + w * 0.5)}" y1="${r1(fy - 8)}" x2="${r1(x + w * 0.5)}" y2="${r1(fy - fh + 4)}" stroke="${INK}" stroke-width="5"/>`;
        body += `<rect x="${r1(x + 18)}" y="${r1(fy - fh + 30)}" width="${r1(w * 0.3)}" height="${fh - 50}" fill="#eaf0fa"/>`;
      } else {
        body += `<line x1="${r1(x)}" y1="${r1(fy)}" x2="${r1(x + w)}" y2="${r1(fy)}" stroke="${INK}" stroke-width=".8"/>`;
        const cols = Math.max(2, Math.floor(w / 46));
        for (let c = 0; c < cols; c++) {
          const wx = x + 12 + (c * (w - 24)) / cols;
          const ww = (w - 24) / cols - 8;
          if (fins) body += `<line x1="${r1(wx)}" y1="${r1(fy - fh + 6)}" x2="${r1(wx)}" y2="${r1(fy - 4)}" stroke="#8a6a4a" stroke-width="3"/>`;
          else body += `<rect x="${r1(wx + 4)}" y="${r1(fy - fh + 22)}" width="${r1(ww)}" height="${fh - 40}" fill="#dfe8f1" stroke="${INK}" stroke-width="1"/>`;
        }
      }
    }
    x += w;
  }
  const end = x;
  let ground = `<line x1="80" y1="${gy}" x2="${W - 450}" y2="${gy}" stroke="${INK}" stroke-width="3"/>`;
  if (section) for (let i = 80; i < W - 460; i += 14) ground += `<line x1="${i}" y1="${gy + 4}" x2="${i + 14}" y2="${gy + 26}" stroke="#9aa3b2" stroke-width=".8"/>`;
  let trees = "";
  for (const tx of [100, end + 60, end + 140]) {
    if (tx > W - 480) continue;
    const s = 0.8 + R() * 0.5;
    trees += `<line x1="${tx}" y1="${gy}" x2="${tx}" y2="${r1(gy - 70 * s)}" stroke="#6b7a5e" stroke-width="2"/>`;
    for (let k = 0; k < 5; k++) trees += `<circle cx="${r1(tx + (R() - 0.5) * 60 * s)}" cy="${r1(gy - 100 * s - R() * 50 * s)}" r="${r1(28 * s + R() * 14)}" fill="#e3ecdb" fill-opacity=".8" stroke="#7c9a6d" stroke-width="1"/>`;
  }
  let people = "";
  for (let i = 0; i < 4; i++) {
    const px = 170 + R() * (end - 220);
    people += `<circle cx="${r1(px)}" cy="${gy - 40}" r="5" fill="#6b7280"/><rect x="${r1(px - 5)}" y="${gy - 34}" width="10" height="34" rx="4" fill="#6b7280"/>`;
  }
  let marks = "";
  [...levels].sort((a, b) => b - a).forEach((ly, i) => {
    const lx = Math.min(W - 470, end + 200);
    marks += `<line x1="${lx - 40}" y1="${r1(ly)}" x2="${lx + 30}" y2="${r1(ly)}" stroke="#9aa3b2" stroke-width=".8" stroke-dasharray="6 4"/><path d="M${lx} ${r1(ly)}l-7 -10h14z" fill="${INK}"/><text x="${lx + 36}" y="${r1(ly + 4)}" ${FONT} font-size="11" fill="${INK}">+${(i * 4.2).toFixed(3)}</text>`;
  });
  return svg(W, H, `${sheet(W, H, title, code, section ? "Scale 1:100 at A3" : "Scale 1:200 at A3")}${trees}${body}${ground}${people}${marks}`);
}

const SKIES = [
  ["#c8daef", "#f6ead9", "#f2d2b8"],
  ["#8fb7df", "#cfe1f1", "#eef4f8"],
  ["#7d8fb5", "#e8b694", "#f6d7b8"],
  ["#a9b8c6", "#d9dfe4", "#eceeef"],
];
const FACADES = ["#b5654a", "#c89f72", "#e9e6df", "#8c8a86", "#d9cbb6"];

function render(seed: number) {
  const R = rng(seed);
  const W = 1600, H = 1000, hz = 610, quay = 760;
  const sky = SKIES[seed % SKIES.length];
  let defs = `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset=".7" stop-color="${sky[1]}"/><stop offset="1" stop-color="${sky[2]}"/></linearGradient>
  <linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7f97ad"/><stop offset="1" stop-color="#3f5266"/></linearGradient>
  <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e9f1f7"/><stop offset=".5" stop-color="#a9c0d3"/><stop offset="1" stop-color="#6f8aa3"/></linearGradient>
  <radialGradient id="sun"><stop offset="0" stop-color="#fff8e8" stop-opacity=".95"/><stop offset="1" stop-color="#fff8e8" stop-opacity="0"/></radialGradient>
  <clipPath id="below"><rect x="0" y="${quay + 26}" width="${W}" height="${H}"/></clipPath>`;
  let far = `<rect width="${W}" height="${H}" fill="url(#sky)"/><circle cx="${r1(300 + R() * 1000)}" cy="${r1(180 + R() * 160)}" r="170" fill="url(#sun)"/>`;
  let p = `M0 ${hz}`;
  for (let x = 0; x <= W; x += 80) p += `L${x} ${r1(hz - 20 - R() * 60)}`;
  far += `<path d="${p}L${W} ${hz + 40}L0 ${hz + 40}Z" fill="#9fb0c0" fill-opacity=".45"/>`;
  for (let x = 0; x < W; x += 30 + R() * 50) far += `<rect x="${r1(x)}" y="${r1(hz - 30 - R() * 90)}" width="${r1(18 + R() * 30)}" height="160" fill="#8d9fb2" fill-opacity="${r1(0.25 + R() * 0.2)}"/>`;
  // The building, in an oblique view: a front face, its side to the right, and its top.
  const facade = FACADES[(seed * 7) % FACADES.length];
  let bld = "";
  let bx = 380 + R() * 200;
  const blocks = 2 + Math.floor(R() * 2);
  for (let i = 0; i < blocks; i++) {
    const w = 260 + R() * 220, h = 180 + R() * 220, d = 120 + R() * 80;
    const top = quay - h, ox = d * 0.55, oy = -d * 0.32;
    bld += `<path d="M${r1(bx + w)} ${r1(top)}l${r1(ox)} ${r1(oy)}v${r1(h)}l${r1(-ox)} ${r1(-oy)}Z" fill="${facade}" style="filter:brightness(.78)"/>`;
    bld += `<path d="M${r1(bx)} ${r1(top)}l${r1(ox)} ${r1(oy)}h${r1(w)}l${r1(-ox)} ${r1(-oy)}Z" fill="#f2efe9"/>`;
    bld += `<rect x="${r1(bx)}" y="${r1(top)}" width="${r1(w)}" height="${r1(h)}" fill="${facade}"/>`;
    const bands = Math.max(1, Math.floor(h / 90));
    for (let b = 0; b < bands; b++) {
      const gy = top + 26 + b * 90;
      bld += `<rect x="${r1(bx + 18)}" y="${r1(gy)}" width="${r1(w - 36)}" height="54" fill="url(#glass)"/>`;
      for (let m = bx + 18; m < bx + w - 18; m += 34) bld += `<line x1="${r1(m)}" y1="${r1(gy)}" x2="${r1(m)}" y2="${r1(gy + 54)}" stroke="${facade}" stroke-width="3"/>`;
    }
    if (i === 0) bld += `<rect x="${r1(bx + w * 0.3)}" y="${quay - 70}" width="${r1(w * 0.4)}" height="70" fill="#2c3440" fill-opacity=".75"/>`;
    bx += w * (0.7 + R() * 0.25);
  }
  let trees = "";
  for (let i = 0; i < 6; i++) {
    const tx = R() < 0.5 ? 60 + R() * 260 : 1200 + R() * 360;
    const s = 0.7 + R() * 0.6;
    trees += `<rect x="${r1(tx - 3)}" y="${r1(quay - 90 * s)}" width="6" height="${r1(90 * s)}" fill="#4f4a3f"/>`;
    for (let k = 0; k < 6; k++) trees += `<circle cx="${r1(tx + (R() - 0.5) * 80 * s)}" cy="${r1(quay - 120 * s - R() * 70 * s)}" r="${r1(34 * s + R() * 16)}" fill="${["#7f9a62", "#93ad73", "#6c8754"][k % 3]}" fill-opacity=".92"/>`;
  }
  let people = "";
  for (let i = 0; i < 9; i++) {
    const px = 200 + R() * 1200, s = 0.8 + R() * 0.4;
    people += `<circle cx="${r1(px)}" cy="${r1(quay - 40 * s)}" r="${r1(5 * s)}" fill="#2b2f36"/><rect x="${r1(px - 5 * s)}" y="${r1(quay - 35 * s)}" width="${r1(10 * s)}" height="${r1(35 * s)}" rx="4" fill="${["#2b2f36", "#7a4b3a", "#3d5a80"][i % 3]}"/>`;
  }
  const scene = `${bld}${trees}`;
  let shimmer = "";
  for (let i = 0; i < 40; i++) shimmer += `<rect x="${r1(R() * W)}" y="${r1(quay + 40 + R() * 200)}" width="${r1(40 + R() * 120)}" height="2" fill="#fff" fill-opacity="${r1(0.1 + R() * 0.2)}"/>`;
  return svg(W, H, `<defs>${defs}</defs>${far}
    <rect x="0" y="${hz}" width="${W}" height="${quay - hz}" fill="#cfd6dc"/>
    ${scene}
    <rect x="0" y="${quay}" width="${W}" height="26" fill="#e4ddd0"/>
    <rect x="0" y="${quay + 26}" width="${W}" height="${H}" fill="url(#water)"/>
    <g clip-path="url(#below)" opacity=".28"><g transform="translate(0 ${2 * quay + 52}) scale(1 -1)">${scene}</g></g>
    ${shimmer}${people}`);
}

function photo(seed: number) {
  const R = rng(seed + 99);
  const W = 1500, H = 1000, hz = 520 + R() * 80;
  const sky = SKIES[(seed + 1) % SKIES.length];
  let s = `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[2]}"/></linearGradient>
  <linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8aa0b4"/><stop offset="1" stop-color="#4c6176"/></linearGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#s)"/>`;
  for (let i = 0; i < 7; i++) s += `<ellipse cx="${r1(R() * W)}" cy="${r1(80 + R() * 260)}" rx="${r1(120 + R() * 200)}" ry="${r1(22 + R() * 30)}" fill="#fff" fill-opacity="${r1(0.25 + R() * 0.35)}"/>`;
  for (let x = -20; x < W; x += 24 + R() * 40) {
    const h = 30 + R() * 170;
    s += `<rect x="${r1(x)}" y="${r1(hz - h)}" width="${r1(20 + R() * 40)}" height="${r1(h + 2)}" fill="#6f8296" fill-opacity="${r1(0.45 + R() * 0.3)}"/>`;
  }
  const cx = 200 + R() * 1000;
  s += `<path d="M${r1(cx)} ${r1(hz)}V${r1(hz - 300)}h220M${r1(cx)} ${r1(hz - 280)}l60 -20" stroke="#c4552b" stroke-width="5" fill="none"/>`;
  const lot = seed % 2 === 0;
  if (lot) {
    s += `<rect x="0" y="${r1(hz)}" width="${W}" height="${r1(H - hz)}" fill="#a39a7f"/>`;
    for (let i = 0; i < 60; i++) s += `<ellipse cx="${r1(R() * W)}" cy="${r1(hz + 20 + R() * (H - hz))}" rx="${r1(10 + R() * 50)}" ry="${r1(3 + R() * 8)}" fill="${R() < 0.5 ? "#8c8467" : "#7d8f5e"}" fill-opacity=".7"/>`;
    for (let x = 0; x < W; x += 60) s += `<line x1="${x}" y1="${r1(hz + 70)}" x2="${x}" y2="${r1(hz + 150)}" stroke="#5b5b5b" stroke-width="3"/>`;
    s += `<line x1="0" y1="${r1(hz + 84)}" x2="${W}" y2="${r1(hz + 84)}" stroke="#5b5b5b" stroke-width="2"/><line x1="0" y1="${r1(hz + 120)}" x2="${W}" y2="${r1(hz + 120)}" stroke="#5b5b5b" stroke-width="2"/>`;
  } else {
    s += `<rect x="0" y="${r1(hz)}" width="${W}" height="${r1(H - hz)}" fill="url(#w)"/>`;
    for (let i = 0; i < 70; i++) s += `<rect x="${r1(R() * W)}" y="${r1(hz + 10 + R() * (H - hz))}" width="${r1(30 + R() * 140)}" height="2.5" fill="#fff" fill-opacity="${r1(0.08 + R() * 0.22)}"/>`;
    const px = 300 + R() * 700;
    s += `<path d="M${r1(px)} ${r1(hz + 30)}L${r1(px + 80)} ${r1(hz + 30)}L${r1(px + 520)} ${H}L${r1(px - 340)} ${H}Z" fill="#7b6650"/>`;
    for (let k = 1; k < 12; k++) {
      const t = k / 12;
      s += `<line x1="${r1(px - 340 * t)}" y1="${r1(hz + 30 + (H - hz - 30) * t)}" x2="${r1(px + 80 + 440 * t)}" y2="${r1(hz + 30 + (H - hz - 30) * t)}" stroke="#5f4e3c" stroke-width="${r1(1 + t * 3)}"/>`;
    }
  }
  return svg(W, H, s);
}

function swatch(kind: string, seed: number) {
  const R = rng(seed + 7);
  const S = 800;
  let s = "";
  if (kind === "timber") {
    s += `<rect width="${S}" height="${S}" fill="#c99d6e"/>`;
    for (let i = 0; i < 70; i++) {
      const y = R() * S, a = 6 + R() * 18;
      s += `<path d="M0 ${r1(y)}C200 ${r1(y - a)} 400 ${r1(y + a)} 800 ${r1(y - a / 2)}" stroke="${R() < 0.5 ? "#a87b4f" : "#dcb489"}" stroke-width="${r1(1 + R() * 3)}" fill="none" opacity=".7"/>`;
    }
    for (let x = 0; x < S; x += 160) s += `<line x1="${x}" y1="0" x2="${x}" y2="${S}" stroke="#7c5a3a" stroke-width="2"/>`;
  } else if (kind === "brick") {
    s += `<rect width="${S}" height="${S}" fill="#d8cfc2"/>`;
    for (let row = 0; row * 52 < S; row++) for (let x = row % 2 ? -60 : 0; x < S; x += 124) {
      const c = ["#a8553b", "#b5654a", "#9c4b34", "#bf7258"][Math.floor(R() * 4)];
      s += `<rect x="${x + 4}" y="${row * 52 + 4}" width="116" height="44" fill="${c}"/>`;
    }
  } else if (kind === "concrete") {
    s += `<rect width="${S}" height="${S}" fill="#bdb9b2"/>`;
    for (let i = 0; i < 400; i++) s += `<circle cx="${r1(R() * S)}" cy="${r1(R() * S)}" r="${r1(0.8 + R() * 3)}" fill="${R() < 0.5 ? "#8f8b85" : "#d6d3cd"}" opacity=".8"/>`;
    s += `<path d="M0 400H800M400 0V800" stroke="#a29e97" stroke-width="2"/>`;
    for (const [x, y] of [[200, 200], [600, 200], [200, 600], [600, 600]]) s += `<circle cx="${x}" cy="${y}" r="14" fill="#a29e97"/><circle cx="${x}" cy="${y}" r="9" fill="#8f8b85"/>`;
  } else if (kind === "terrazzo") {
    s += `<rect width="${S}" height="${S}" fill="#efebe4"/>`;
    for (let i = 0; i < 260; i++) {
      const x = R() * S, y = R() * S, r = 4 + R() * 16;
      s += `<path d="M${r1(x)} ${r1(y)}l${r1(r)} ${r1(R() * r)}l${r1(-R() * r)} ${r1(r)}z" fill="${["#c86b4f", "#6d7f8f", "#d9a65b", "#9aa58a", "#3b3f46"][i % 5]}"/>`;
    }
  } else {
    s += `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5a3626"/><stop offset=".5" stop-color="#9b4f2a"/><stop offset="1" stop-color="#6a3a22"/></linearGradient></defs><rect width="${S}" height="${S}" fill="url(#g)"/>`;
    for (let i = 0; i < 80; i++) s += `<ellipse cx="${r1(R() * S)}" cy="${r1(R() * S)}" rx="${r1(10 + R() * 60)}" ry="${r1(6 + R() * 30)}" fill="${R() < 0.5 ? "#c06a35" : "#4a2a1c"}" opacity=".35"/>`;
  }
  return svg(S, S, s);
}

function palette(seed: number) {
  const sets = [
    [["#2f3a4a", "Harbor slate"], ["#b5654a", "Brick"], ["#c99d6e", "Larch"], ["#e9e6df", "Lime render"], ["#8aa39b", "Patina"]],
    [["#3c4b3f", "Moss"], ["#d9cbb6", "Sandstone"], ["#f3efe7", "Chalk"], ["#9b4f2a", "Corten"], ["#5f7f99", "Estuary"]],
  ];
  const set = sets[seed % sets.length];
  const W = 1200, H = 800;
  let s = `<rect width="${W}" height="${H}" fill="#fff"/>`;
  set.forEach(([c, n], i) => {
    const x = 40 + i * 226;
    s += `<rect x="${x}" y="40" width="210" height="600" rx="6" fill="${c}"/><text x="${x}" y="690" ${FONT} font-size="22" fill="${INK}">${n}</text><text x="${x}" y="724" ${FONT} font-size="16" fill="#6b7280">${c.toUpperCase()}</text>`;
  });
  return svg(W, H, s);
}

function bars(R: () => number, x: number, y: number, w: number, lines: number, gap = 22) {
  let s = "";
  for (let i = 0; i < lines; i++) {
    const lw = i === lines - 1 ? w * (0.3 + R() * 0.4) : w * (0.85 + R() * 0.15);
    s += `<rect x="${x}" y="${y + i * gap}" width="${r1(lw)}" height="9" rx="4.5" fill="#d5d9e0"/>`;
  }
  return s;
}

function docPage(seed: number, title: string, sub: string, kind: string) {
  const R = rng(seed + 31);
  const W = 850, H = 1100;
  const accent = ["#1f3a5f", "#7a3b2e", "#2f5d50", "#3b3f8f"][seed % 4];
  let s = `<rect width="${W}" height="${H}" fill="#fff"/><rect width="${W}" height="14" fill="${accent}"/>
  <rect x="70" y="70" width="34" height="34" rx="6" fill="${accent}"/><text x="118" y="93" ${FONT} font-size="15" letter-spacing="2" fill="${INK}" font-weight="600">HOLLIS REYES</text>
  <text x="70" y="210" ${FONT} font-size="44" fill="${INK}" font-weight="600">${esc(title)}</text>
  <text x="70" y="252" ${FONT} font-size="20" fill="#6b7280">${esc(sub)}</text>`;
  if (kind === "invoice") {
    s += `<line x1="70" y1="320" x2="780" y2="320" stroke="${INK}" stroke-width="1.5"/>`;
    const items = ["Concept design", "Site analysis", "Competition boards", "Model making", "Expenses"];
    let total = 0;
    items.forEach((it, i) => {
      const amt = Math.round(1200 + R() * 9000);
      total += amt;
      s += `<text x="70" y="${370 + i * 48}" ${FONT} font-size="18" fill="${INK}">${it}</text><text x="780" y="${370 + i * 48}" ${FONT} font-size="18" fill="${INK}" text-anchor="end">£${amt.toLocaleString("en-GB")}</text><line x1="70" y1="${386 + i * 48}" x2="780" y2="${386 + i * 48}" stroke="#e5e7eb"/>`;
    });
    s += `<text x="560" y="${400 + items.length * 48}" ${FONT} font-size="20" fill="#6b7280">Total</text><text x="780" y="${400 + items.length * 48}" ${FONT} font-size="26" fill="${INK}" font-weight="600" text-anchor="end">£${total.toLocaleString("en-GB")}</text>`;
    s += bars(R, 70, 780, 520, 5);
  } else {
    s += `<rect x="70" y="300" width="710" height="300" rx="4" fill="#eef1f5"/>`;
    s += `<path d="M70 600L260 430L400 520L560 380L780 560V600Z" fill="#c9d3de"/><circle cx="660" cy="380" r="36" fill="#f6dcb8"/>`;
    s += bars(R, 70, 650, 710, 6);
    s += bars(R, 70, 820, 340, 7);
    s += bars(R, 440, 820, 340, 7);
  }
  s += `<text x="780" y="1050" ${FONT} font-size="14" fill="#9ca3af" text-anchor="end">1</text>`;
  return svg(W, H, s);
}

function sheetPage(seed: number) {
  const R = rng(seed + 5);
  const W = 1100, H = 780;
  let s = `<rect width="${W}" height="${H}" fill="#fff"/><rect x="0" y="0" width="${W}" height="56" fill="#1f6b4a"/><text x="30" y="36" ${FONT} font-size="20" fill="#fff" font-weight="600">Programme · Harbor Library</text>`;
  const cols = 7, rows = 16, cw = W / cols, rh = (H - 100) / rows;
  for (let c = 0; c < cols; c++) s += `<rect x="${r1(c * cw)}" y="56" width="${r1(cw)}" height="44" fill="#e8f2ec" stroke="#cfe0d6"/><text x="${r1(c * cw + 14)}" y="84" ${FONT} font-size="15" fill="#1f6b4a" font-weight="600">${["Stage", "Owner", "Start", "End", "Weeks", "Status", "Fee"][c]}</text>`;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const y = 100 + r * rh;
    s += `<rect x="${r1(c * cw)}" y="${r1(y)}" width="${r1(cw)}" height="${r1(rh)}" fill="${r % 2 ? "#fafafa" : "#fff"}" stroke="#eceff1"/>`;
    if (c === 5) s += `<rect x="${r1(c * cw + 14)}" y="${r1(y + 10)}" width="${r1(60 + R() * 40)}" height="${r1(rh - 20)}" rx="9" fill="${["#dcfce7", "#fef3c7", "#e0e7ff"][Math.floor(R() * 3)]}"/>`;
    else s += `<rect x="${r1(c * cw + 14)}" y="${r1(y + rh / 2 - 4)}" width="${r1(30 + R() * (cw - 60))}" height="8" rx="4" fill="#d5d9e0"/>`;
  }
  return svg(W, H, s);
}

function sunStudy(seed: number) {
  const W = 1000;
  let s = `<rect width="${W}" height="${W}" fill="#fff"/>`;
  for (let i = 1; i <= 4; i++) s += `<circle cx="500" cy="500" r="${i * 100}" fill="none" stroke="#d5d9e0"/>`;
  s += `<path d="M100 500H900M500 100V900" stroke="#d5d9e0"/>`;
  s += `<path d="M160 640Q500 140 840 640" fill="none" stroke="#e0892f" stroke-width="4"/><path d="M260 610Q500 380 740 610" fill="none" stroke="#e0b02f" stroke-width="4" stroke-dasharray="10 8"/>`;
  s += `<path d="M430 450h140v100h-140z" fill="${INK}"/><path d="M430 550l-120 140h140l120 -140z" fill="#9aa3b2" fill-opacity=".5"/><path d="M570 450l130 -60v100l-130 60z" fill="#9aa3b2" fill-opacity=".35"/>`;
  s += `<text x="840" y="680" ${FONT} font-size="20" fill="#e0892f">21 JUN</text><text x="700" y="650" ${FONT} font-size="20" fill="#c7961d">21 DEC</text><text x="500" y="80" ${FONT} font-size="22" text-anchor="middle" fill="${INK}">N</text>`;
  s += `<text x="60" y="960" ${FONT} font-size="18" fill="#6b7280">Sun path, site ${seed % 3 + 1}</text>`;
  return svg(W, W, s);
}

function diagram(seed: number) {
  const R = rng(seed + 11);
  const W = 1200, H = 800;
  const nodes = [["Reading", "#3b6cf6"], ["Harbor", "#2f8f83"], ["Café", "#e0892f"], ["Stacks", "#7a5af8"], ["Events", "#d4537e"], ["Children", "#5aa35a"]];
  const pts = nodes.map((_, i) => ({ x: 600 + Math.cos((i / nodes.length) * Math.PI * 2) * (240 + R() * 60), y: 400 + Math.sin((i / nodes.length) * Math.PI * 2) * (200 + R() * 50) }));
  let s = `<rect width="${W}" height="${H}" fill="#fbfaf7"/>`;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (R() < 0.45) s += `<line x1="${r1(pts[i].x)}" y1="${r1(pts[i].y)}" x2="${r1(pts[j].x)}" y2="${r1(pts[j].y)}" stroke="#c9ced6" stroke-width="2"/>`;
  nodes.forEach(([n, c], i) => {
    const r = 54 + R() * 40;
    s += `<circle cx="${r1(pts[i].x)}" cy="${r1(pts[i].y)}" r="${r1(r)}" fill="${c}" fill-opacity=".16" stroke="${c}" stroke-width="2"/><text x="${r1(pts[i].x)}" y="${r1(pts[i].y + 7)}" ${FONT} font-size="21" text-anchor="middle" fill="${INK}">${n}</text>`;
  });
  return svg(W, H, s);
}

function build(key: string): string {
  const [kind, a, b, c] = key.split("|");
  const seed = Number(a) || 1;
  switch (kind) {
    case "plan": return plan(seed, b, c);
    case "elev": return elevation(seed, b, c, false);
    case "sect": return elevation(seed, b, c, true);
    case "render": return render(seed);
    case "photo": return photo(seed);
    case "swatch": return swatch(b, seed);
    case "palette": return palette(seed);
    case "doc": return docPage(seed, b, c, "report");
    case "invoice": return docPage(seed, b, c, "invoice");
    case "sheet": return sheetPage(seed);
    case "sun": return sunStudy(seed);
    case "diagram": return diagram(seed);
    default: return svg(10, 10, "");
  }
}

const urls = new Map<string, string>();
export function artUrl(key: string): string {
  let u = urls.get(key);
  if (!u) {
    u = URL.createObjectURL(new Blob([build(key)], { type: "image/svg+xml" }));
    urls.set(key, u);
  }
  return u;
}

/** Width over height of a picture the seed draws. */
export function artRatio(key: string): number {
  const kind = key.split("|")[0];
  if (kind === "plan" || kind === "elev" || kind === "sect") return 1414 / 1000;
  if (kind === "render") return 1.6;
  if (kind === "photo") return 1.5;
  if (kind === "swatch" || kind === "sun") return 1;
  if (kind === "palette" || kind === "diagram") return 1.5;
  if (kind === "doc" || kind === "invoice") return 850 / 1100;
  if (kind === "sheet") return 1100 / 780;
  return 1;
}

/** About how big the file would be, for the card. */
export function artBytes(key: string, seed = 1): number {
  const kind = key.split("|")[0];
  const base: Record<string, number> = { plan: 2.4e6, elev: 1.9e6, sect: 2.1e6, render: 8.6e6, photo: 4.2e6, swatch: 1.1e6, palette: 3e5, doc: 3.8e6, invoice: 2.2e5, sheet: 9e4, sun: 6e5, diagram: 4e5 };
  return Math.round((base[kind] ?? 1e6) * (0.7 + ((seed * 37) % 60) / 100));
}
