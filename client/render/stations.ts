import type Phaser from "phaser";
import { Config } from "../../shared/config";
import { DEPTH } from "./depth";
import { MEETING_TEXTURE_KEY, stationTextureKey } from "./sprites";
import {
  LANDMARK_LABEL_OFFSET,
  LANDMARK_ORIGIN,
  MEETING_LABEL_OFFSET,
  MEETING_ORIGIN,
  PIXEL_SCALE,
} from "./sprites/geometry";

export const STATION_COLORS: Record<string, number> = {
  lab: 0x4f8ef7,
  forge: 0xf78f4f,
  garden: 0x5fd07a,
  library: 0xb06ff5,
  commons: 0xf5d24f,
};
export const FALLBACK_COLOR = 0x9aa4b8;
// Mirror palette slots F and 0. No longer drawn, kept so the colour identity and
// the palette comment in sprites/palette.ts still point at one source.
const MEETING_COLOR = 0xf75f8f;
const STROKE_COLOR = 0x101828;

export function createStations(scene: Phaser.Scene): void {
  for (const station of Config.stations) {
    scene.add
      .image(station.x, station.y, stationTextureKey(station.id))
      .setOrigin(LANDMARK_ORIGIN.x, LANDMARK_ORIGIN.y)
      .setScale(PIXEL_SCALE)
      .setDepth(DEPTH.LANDMARK);
    addLabel(scene, station.x, station.y - LANDMARK_LABEL_OFFSET, station.id);
  }

  const { x, y } = Config.meetingPoint;
  scene.add
    .image(x, y, MEETING_TEXTURE_KEY)
    .setOrigin(MEETING_ORIGIN.x, MEETING_ORIGIN.y)
    .setScale(PIXEL_SCALE)
    .setDepth(DEPTH.LANDMARK);
  // Below the plaza: the seats occupy the space above its centre.
  addLabel(scene, x, y + MEETING_LABEL_OFFSET, "Meeting Point", 0);
}

function addLabel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  originY = 1,
): void {
  scene.add
    .text(x, y, label, {
      fontFamily: "monospace",
      fontSize: "14px",
      color: "#ffffff",
      backgroundColor: "#00000088",
      padding: { x: 4, y: 2 },
    })
    .setOrigin(0.5, originY)
    .setDepth(DEPTH.LANDMARK_LABEL);
}