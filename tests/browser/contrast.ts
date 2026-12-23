import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

/**
 * Text contrast (WCAG 1.4.3) and label-in-name (2.5.3) failures inside
 * `include`, as axe measures them on the rendered colors, one line per element.
 */
export async function readabilityFailures(page: Page, include: string): Promise<string[]> {
  // Controls fade between themes and states; a color read mid-fade belongs to neither.
  await page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const fades = document.getAnimations().filter((animation) => animation.effect?.getTiming().iterations !== Infinity);
    await Promise.all(fades.map((animation) => animation.finished.catch(() => undefined)));
  });
  const { violations } = await new AxeBuilder({ page })
    .include(include)
    .withRules(["color-contrast", "label-content-name-mismatch"])
    .analyze();
  return violations.flatMap(({ id, nodes }) =>
    nodes.map((node) => {
      const contrast = node.any.find((check) => check.id === "color-contrast")?.data as
        | { fgColor?: string; bgColor?: string; contrastRatio?: number }
        | undefined;
      const measured = contrast ? ` ${contrast.fgColor} on ${contrast.bgColor} = ${contrast.contrastRatio}:1` : "";
      return `${id}: ${node.target.flat().join(" ")}${measured}`;
    }),
  );
}
