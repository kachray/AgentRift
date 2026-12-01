import { describe, expect, it, vi } from "vitest";
import type Phaser from "phaser";
import { floorVariantAt } from "../client/render/tiles";
import { assertArtLoaded } from "../client/render/art";
import { FLOOR_TEXTURE_KEYS } from "../client/render/sprites";

/**
 * Both modules under test use `import type Phaser`, so they carry no Phaser
 * runtime dependency and load under plain Node. The stub scene covers the two
 * calls assertArtLoaded makes.
 */
function stubScene(missing: ReadonlySet<string>): Phaser.Scene {
  return {
    textures: { exists: (key: string) => !missing.has(key) },
    add: { text: () => ({ setDepth: () => undefined }) },
  } as unknown as Phaser.Scene;
}

describe("floorVariantAt", () => {
  it("is deterministic for the same grid coordinates", () => {
    for (let gx = 0; gx < 40; gx++) {
      for (let gy = 0; gy < 24; gy++) {
        expect(floorVariantAt(gx, gy)).toBe(floorVariantAt(gx, gy));
      }
    }
  });

  it("always returns an index into the floor textures", () => {
    for (let gx = -60; gx < 200; gx += 3) {
      for (let gy = -60; gy < 200; gy += 7) {
        const variant = floorVariantAt(gx, gy);
        expect(Number.isInteger(variant)).toBe(true);
        expect(variant).toBeGreaterThanOrEqual(0);
        expect(variant).toBeLessThan(FLOOR_TEXTURE_KEYS.length);
      }
    }
  });
});

describe("assertArtLoaded", () => {
  it("passes when every texture exists", () => {
    expect(assertArtLoaded(stubScene(new Set()))).toBe(true);
  });

  it("names the missing key and reports failure", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      expect(assertArtLoaded(stubScene(new Set(["floor-0"])))).toBe(false);
      expect(error.mock.calls.some((call) => String(call[0]).includes("floor-0"))).toBe(true);
    } finally {
      error.mockRestore();
    }
  });
});