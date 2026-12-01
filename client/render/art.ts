import type Phaser from "phaser";
import { DEPTH } from "./depth";
import { SPRITES } from "./sprites";
import { PALETTE } from "./sprites/palette";

/**
 * Rasterise every sprite in the registry to a Phaser texture.
 *
 * Textures live on the Game, not the Scene, so a scene restart finds the keys
 * already present — hence the exists() guard.
 */
export function prepareArt(scene: Phaser.Scene): void {
  for (const [key, sprite] of Object.entries(SPRITES)) {
    if (scene.textures.exists(key)) continue;
    // The cast lives here and only here: Phaser's Palette type is a closed
    // 16-key object, and PALETTE is exactly that shape (see sprites/palette.ts).
    scene.textures.generate(key, {
      data: [...sprite.data],
      palette: PALETTE as unknown as Phaser.Types.Create.Palette,
    });
  }
}

/**
 * Fail loudly if any texture did not generate. Returns false so the caller can
 * skip the world render rather than showing an empty field.
 */
export function assertArtLoaded(scene: Phaser.Scene): boolean {
  const missing = Object.keys(SPRITES).filter((key) => !scene.textures.exists(key));
  if (missing.length === 0) return true;

  for (const key of missing) console.error(`[art] missing texture: ${key}`);
  scene.add
    .text(12, 44, `Missing art: ${missing.join(", ")}`, {
      fontFamily: "monospace",
      fontSize: "16px",
      color: "#ff5555",
      backgroundColor: "#00000088",
      padding: { x: 4, y: 2 },
    })
    .setDepth(DEPTH.HUD);
  return false;
}