/**
 * SCRATCH — delete once art stage 1 is signed off.
 *
 * Renders every sprite to preview-sprites.png so the art can be judged before it
 * ever reaches the browser, and so the two anchoring rules can be checked
 * visually rather than argued about:
 *
 *   - each landmark gets a cyan outline circle where the agent's body will sit
 *   - the plaza gets a magenta outline circle at each of the five council seats
 *
 * Run: npx tsx preview-sprites.ts
 *
 * Imports only node: built-ins plus the project's own sprite modules. Those
 * modules are pure data (no Phaser), and the markers are derived from the same
 * geometry constants the renderer will use, so this preview cannot drift from
 * what the game draws.
 */
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { PALETTE, PALETTE_ROLES } from "./client/render/sprites/palette";
import {
  FLOOR_TEXTURE_KEYS,
  MEETING_TEXTURE_KEY,
  SPRITES,
  stationTextureKey,
} from "./client/render/sprites";
import type { Sprite } from "./client/render/sprites";
import {
  AGENT_ART_RADIUS,
  LANDMARK_ANCHOR_ART,
  MEETING_SIZE,
  PIXEL_SCALE,
  seatArtPoint,
} from "./client/render/sprites/geometry";
import { Config } from "./shared/config";

/** Preview-only magnification. Not a game value. */
const SCALE = 8;
const MARGIN = 20;
const GAP = 28;
const SWATCH = 44;
const SWATCH_GAP = 4;

const STATION_IDS = Config.stations.map((s) => s.id);

/** Slot order for the swatch strip — the palette's own declaration order. */
const PALETTE_ORDER: readonly string[] = Object.keys(PALETTE);

type RGB = readonly [number, number, number];
const MARKER_LANDMARK: RGB = [0, 255, 255];
const MARKER_SEAT: RGB = [255, 0, 255];

// ---------------------------------------------------------------- PNG encoding

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = -1;
  for (let i = 0; i < buf.length; i++) crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ -1) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBytes = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])), 0);
  return Buffer.concat([length, typeBytes, data, crc]);
}

function encodePng(width: number, height: number, pixels: Uint8Array): Buffer {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type: RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter method
  ihdr[12] = 0; // no interlace

  // Each scanline is prefixed with its filter byte; 0 = none.
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    Buffer.from(pixels.buffer, pixels.byteOffset + y * width * 4, width * 4).copy(
      raw,
      y * stride + 1,
    );
  }

  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// -------------------------------------------------------------------- drawing

class Canvas {
  readonly pixels: Uint8Array;

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.pixels = new Uint8Array(width * height * 4);
  }

  put(x: number, y: number, [r, g, b]: RGB, a = 255): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = (y * this.width + x) * 4;
    this.pixels[i] = r;
    this.pixels[i + 1] = g;
    this.pixels[i + 2] = b;
    this.pixels[i + 3] = a;
  }

  fillRect(x0: number, y0: number, w: number, h: number, colour: RGB, a = 255): void {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) this.put(x, y, colour, a);
  }

  /** Transparency shown as a checkerboard, so holes are unmistakable. */
  checkerboard(square: number): void {
    const light: RGB = [44, 44, 60];
    const dark: RGB = [30, 30, 44];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const on = (Math.floor(x / square) + Math.floor(y / square)) % 2 === 0;
        this.put(x, y, on ? light : dark);
      }
    }
  }
}

function hexToRgb(hex: string): RGB {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

function drawSprite(canvas: Canvas, sprite: Sprite, ox: number, oy: number): void {
  sprite.data.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === "." || ch === " ") return;
      const hex = PALETTE[ch];
      if (!hex) {
        throw new Error(`sprite pixel ${JSON.stringify(ch)} at (${x}, ${y}) has no palette entry`);
      }
      canvas.fillRect(ox + x * SCALE, oy + y * SCALE, SCALE, SCALE, hexToRgb(hex));
    });
  });
}

/** Outline only, so the art underneath stays readable. */
function strokeCircle(canvas: Canvas, cx: number, cy: number, r: number, colour: RGB): void {
  const thickness = SCALE * 0.5;
  // Separate bounds per axis. Sharing one range for both only works when
  // cx === cy, which is never true here — it silently draws nothing.
  const x0 = Math.floor(cx - r - thickness);
  const x1 = Math.ceil(cx + r + thickness);
  const y0 = Math.floor(cy - r - thickness);
  const y1 = Math.ceil(cy + r + thickness);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (Math.abs(Math.hypot(x + 0.5 - cx, y + 0.5 - cy) - r) <= thickness) {
        canvas.put(x, y, colour);
      }
    }
  }
}

// --------------------------------------------------------------------- layout

const paletteRowWidth = PALETTE_ORDER.length * SWATCH + (PALETTE_ORDER.length - 1) * SWATCH_GAP;
const floorRowWidth = FLOOR_TEXTURE_KEYS.length * 16 * SCALE + (FLOOR_TEXTURE_KEYS.length - 1) * GAP;
const landmarkRowWidth = STATION_IDS.length * 24 * SCALE + (STATION_IDS.length - 1) * GAP;
const meetingRowWidth = MEETING_SIZE * SCALE;

const contentWidth = Math.max(paletteRowWidth, floorRowWidth, landmarkRowWidth, meetingRowWidth);

const paletteRowHeight = SWATCH;
const floorRowHeight = 16 * SCALE;
const landmarkRowHeight = 24 * SCALE;
const meetingRowHeight = MEETING_SIZE * SCALE;

const width = MARGIN * 2 + contentWidth;
const height =
  MARGIN * 2 +
  paletteRowHeight +
  GAP +
  floorRowHeight +
  GAP +
  landmarkRowHeight +
  GAP +
  meetingRowHeight;

const canvas = new Canvas(width, height);
canvas.checkerboard(8);

let y = MARGIN;

// Palette strip.
PALETTE_ORDER.forEach((slot, i) => {
  const x = MARGIN + i * (SWATCH + SWATCH_GAP);
  const hex = PALETTE[slot];
  canvas.fillRect(x, y, SWATCH, SWATCH, hexToRgb(hex));
  canvas.fillRect(x, y, SWATCH, 1, [255, 255, 255]);
});
const paletteRowY = y;
y += paletteRowHeight + GAP;

// Floor variants.
const floorRowY = y;
FLOOR_TEXTURE_KEYS.forEach((key, i) => {
  drawSprite(canvas, SPRITES[key], MARGIN + i * (16 * SCALE + GAP), y);
});
y += floorRowHeight + GAP;

// Landmarks, each with the agent circle drawn where the agent will stand.
const landmarkRowY = y;
STATION_IDS.forEach((id, i) => {
  const cellX = MARGIN + i * (24 * SCALE + GAP);
  drawSprite(canvas, SPRITES[stationTextureKey(id)], cellX, y);
  strokeCircle(
    canvas,
    cellX + LANDMARK_ANCHOR_ART.x * SCALE,
    y + LANDMARK_ANCHOR_ART.y * SCALE,
    AGENT_ART_RADIUS * SCALE,
    MARKER_LANDMARK,
  );
});
y += landmarkRowHeight + GAP;

// Plaza, with a circle at each council seat.
const meetingRowY = y;
drawSprite(canvas, SPRITES[MEETING_TEXTURE_KEY], MARGIN, y);
for (const id of STATION_IDS) {
  const seat = seatArtPoint(id);
  if (!seat) continue;
  strokeCircle(
    canvas,
    MARGIN + seat.x * SCALE,
    y + seat.y * SCALE,
    AGENT_ART_RADIUS * SCALE,
    MARKER_SEAT,
  );
}

// ---------------------------------------------------------------------- write

const outPath = fileURLToPath(new URL("./preview-sprites.png", import.meta.url));
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, encodePng(width, height, canvas.pixels));

// --------------------------------------------------------------------- legend

console.log(`preview-sprites.png  ${width}x${height}  (art pixels x${SCALE})`);
console.log(`PIXEL_SCALE = Config.tileSize / SOURCE_TILE = ${PIXEL_SCALE}`);
console.log(`agent body radius = ${AGENT_ART_RADIUS.toFixed(2)} art px\n`);

console.log("palette:");
for (const slot of PALETTE_ORDER) {
  console.log(`  ${slot}  ${PALETTE[slot]}  ${PALETTE_ROLES[slot] ?? ""}`);
}

console.log("\nrows, top to bottom:");
console.log(`  y=${paletteRowY}  palette strip (${PALETTE_ORDER.length} swatches)`);
console.log(`  y=${floorRowY}  floor variants (16x16): ${FLOOR_TEXTURE_KEYS.join(", ")}`);
console.log(`  y=${landmarkRowY}  landmarks (24x24), cyan = agent circle at the station point`);
for (const id of STATION_IDS) {
  const anchor = LANDMARK_ANCHOR_ART;
  console.log(
    `      ${id.padEnd(8)} ${stationTextureKey(id).padEnd(16)}` +
      ` anchor art px (${anchor.x.toFixed(1)}, ${anchor.y.toFixed(1)})`,
  );
}
console.log(`  y=${meetingRowY}  plaza (${MEETING_SIZE}x${MEETING_SIZE}), magenta = council seats`);
for (const id of STATION_IDS) {
  const seat = seatArtPoint(id);
  if (!seat) continue;
  console.log(
    `      ${id.padEnd(8)} seat art px (${seat.x.toFixed(2)}, ${seat.y.toFixed(2)})` +
      `  radius from centre ${Math.hypot(seat.x - MEETING_SIZE / 2, seat.y - MEETING_SIZE / 2).toFixed(2)}`,
  );
}

console.log(`\nwrote ${outPath}`);
