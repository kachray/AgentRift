import type Phaser from "phaser";
import { Config } from "../../shared/config";
import { DEPTH } from "./depth";
import { FLOOR_TEXTURE_KEYS, floorTextureKey } from "./sprites";
import { PIXEL_SCALE } from "./sprites/geometry";

/**
 * Deterministic floor variant for a grid cell.
 *
 * Pure function of the grid coordinates — never Math.random — so the map is
 * identical on every load. Math.imul keeps the mix in 32-bit integer space.
 */
export function floorVariantAt(gx: number, gy: number): number {
  const h = Math.imul(gx, 73856093) ^ Math.imul(gy, 19349663);
  const mixed = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((mixed ^ (mixed >>> 16)) >>> 0) % FLOOR_TEXTURE_KEYS.length;
}

export function createFloor(scene: Phaser.Scene): void {
  const size = Config.tileSize;

  for (let y = 0; y < Config.canvasHeight; y += size) {
    for (let x = 0; x < Config.canvasWidth; x += size) {
      scene.add
        .image(x, y, floorTextureKey(floorVariantAt(x / size, y / size)))
        .setOrigin(0, 0)
        .setScale(PIXEL_SCALE)
        .setDepth(DEPTH.FLOOR);
    }
  }
}