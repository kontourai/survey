/** Status text on the review cards sits on a tint of its own color, so both decide whether it can be read. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";

type Rgb = readonly number[];
const SOURCES = [
  "src/review-card/review-card-html.ts",
  "src/review-card/hosted-review-card.ts",
  "src/mcp/review-mcp.ts",
];

const rgb = (hex: string): Rgb => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
const luminance = (color: Rgb) => {
  const [r, g, b] = color.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: Rgb, b: Rgb) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
};

describe("review card status text", () => {
  it("keeps 4.5:1 on its own tint over every card surface, in light and dark", async () => {
    const css = (await Promise.all(SOURCES.map((file) => readFile(path.resolve(file), "utf8")))).join("\n");
    const blocks = [...css.matchAll(/:root\s*\{([^}]*)\}/g)].map(([, body]) =>
      new Map([...body!.matchAll(/(--k-[\w-]+):\s*(#[0-9a-f]{6});/g)].map(([, name, value]) => [name!, rgb(value!)])),
    );
    const tints = [
      ...css.matchAll(/background:color-mix\(in srgb,var\((--k-[a-z]+)\) (\d+)%,transparent\)[^}]*[;}]\s*color:var\(\1\)|color:var\((--k-[a-z]+)\);background:color-mix\(in srgb,var\(\3\) (\d+)%,transparent\)/g),
    ].map((match) => ({ token: (match[1] ?? match[3])!, percent: Number(match[2] ?? match[4]) }));
    assert.equal(blocks.length, 2, "expected the dark and light token blocks");
    assert.ok(tints.length >= 10, `expected the badge, button and notice tints, found ${tints.length}`);
    for (const [index, tokens] of blocks.entries()) {
      for (const { token, percent } of tints) {
        const text = tokens.get(token)!;
        for (const surface of ["--k-bg", "--k-panel", "--k-panel-raised"]) {
          const under = tokens.get(surface)!;
          const tint = text.map((channel, at) => (channel * percent + under[at]! * (100 - percent)) / 100);
          const ratio = contrast(text, tint);
          assert.ok(ratio >= 4.5, `${index ? "light" : "dark"} ${token} at ${percent}% on ${surface}: ${ratio.toFixed(2)}`);
        }
      }
    }
  });
});
