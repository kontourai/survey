/**
 * Browser cover for the EMBEDDED workbench: the packaged
 * `@kontourai/survey/review-workbench.css` linked by a host page that loads no
 * token layer of its own, mounted over an envelope-imported review queue.
 *
 * This is the surface the three downstream defects were found on, and none of
 * them were visible from the node suite: dead design tokens (kontourai/survey#202),
 * typed non-editable items that could never be decided (#201), and a "Leave unset"
 * control that threw and left the whole queue unrenderable (#203).
 */
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

import { importExtractionEnvelope, type PortableExtractionResultEnvelope } from "../../src/extraction-envelope.js";

import { initialReviewQueueSessionState } from "../../src/review-workbench/review-queue-session.js";
import { sha256Hex } from "../../src/sha256.js";
import { readabilityFailures } from "./contrast.js";
import {
  buildEnvelopeImportFixture,
  envelopeArtifactText,
  envelopeInspectorEntry,
  envelopeQueueSeeds,
  envelopeReviewQueueSession,
  paginatingEnvelopeSeeds,
  type EnvelopeProposalSeed,
} from "../envelope-review-fixture.js";

const fixturePath = "/tests/browser/fixtures/review-workbench-embed.html";

interface LoadedEmbed {
  readonly pageErrors: string[];
  readonly consoleErrors: string[];
}

interface EmbedOptions {
  /** Seed count and page size, to mount a queue that actually paginates. */
  readonly candidates?: number;
  /** Explicit proposal seeds; overrides `candidates`. */
  readonly seeds?: readonly EnvelopeProposalSeed[];
  /** Replaces the queue session (for items from a different import). */
  readonly session?: unknown;
  /** Replaces the inspector entry (import result plus resolved artifact). */
  readonly inspectorEntry?: unknown;
  readonly pageSize?: number;
  /** Overrides the resolved artifact, to mount a non-grounded posture. */
  readonly artifact?: unknown;
  /** Mounts the pre-2.3.0 authoring shape: a model carrying no DOM bindings. */
  readonly stripPublishedHighlightIds?: boolean;
  /** Mounts a published id and a derived one that would collide with it. */
  readonly collidingHighlightIds?: boolean;
  /** Mounts a hand-authored model whose candidate ids are not unique. */
  readonly duplicateCandidateIds?: boolean;
  /** Duplicate ids with the fragment under test published by the SECOND candidate. */
  readonly duplicateCandidateIdsOnPageTwo?: boolean;
  /** Marks the first inspector source as an extraction that stopped short. */
  readonly markSourceIncomplete?: boolean;
  /** Two distinct candidates over the exact same span, in either order. */
  readonly sharedSpanCandidates?: "as-is" | "reversed";
  /** The extraction import record stored beside the queue, passed to the mount. */
  readonly extractionImport?: unknown;
  /** Set false for a queue the workbench refuses to show. */
  readonly expectFields?: boolean;
}

async function loadEmbed(page: Page, options: EmbedOptions = {}): Promise<LoadedEmbed> {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  const seeds = options.seeds ?? (options.candidates ? paginatingEnvelopeSeeds(options.candidates) : undefined);
  const inspectorEntry = seeds ? envelopeInspectorEntry(seeds) : envelopeInspectorEntry();
  const fixture = {
    session: JSON.parse(JSON.stringify(options.session ?? (seeds ? envelopeReviewQueueSession(seeds) : envelopeReviewQueueSession()))),
    inspectorEntry: JSON.parse(JSON.stringify(options.inspectorEntry ?? (options.artifact ? { ...inspectorEntry, artifact: options.artifact } : inspectorEntry))),
    ...(options.pageSize ? { inspectorPageSize: options.pageSize } : {}),
    ...(options.stripPublishedHighlightIds ? { stripPublishedHighlightIds: true } : {}),
    ...(options.collidingHighlightIds ? { collidingHighlightIds: true } : {}),
    ...(options.duplicateCandidateIds ? { duplicateCandidateIds: true } : {}),
    ...(options.duplicateCandidateIdsOnPageTwo ? { duplicateCandidateIdsOnPageTwo: true } : {}),
    ...(options.sharedSpanCandidates ? { sharedSpanCandidates: options.sharedSpanCandidates } : {}),
    ...(options.markSourceIncomplete ? { markSourceIncomplete: true } : {}),
    ...(options.extractionImport ? { extractionImport: JSON.parse(JSON.stringify(options.extractionImport)) } : {}),
  };
  await page.addInitScript((value) => {
    (window as unknown as Record<string, unknown>).__surveyEmbedFixture = value;
  }, fixture);

  await page.goto(fixturePath);
  await expect(options.expectFields === false ? page.getByTestId("review-workbench-shell") : page.getByTestId("review-fields")).toBeVisible();
  return { pageErrors, consoleErrors };
}

function fieldByTarget(page: Page, target: string) {
  return page.locator(`[data-testid="review-field"][data-field="${target}"]`);
}

test.describe("embedded workbench: design tokens", () => {
  test("every --k-* token resolves inside the embed, and the source highlight is actually painted", async ({ page }) => {
    const { pageErrors } = await loadEmbed(page);

    // kontourai/survey#202: the bundled CSS declared each token against itself
    // (`--k-brand: var(--k-brand, #5ce0c6)`), a custom-property cycle. Every
    // token computed to the empty string and the highlight painted nothing.
    const tokens = await page.evaluate(() => {
      const embed = document.querySelector<HTMLElement>(".survey-workbench-embed")!;
      const computed = window.getComputedStyle(embed);
      return Object.fromEntries(
        ["--k-brand", "--k-bg", "--k-panel", "--k-text", "--k-brand-wash", "--k-radius"]
          .map((name) => [name, computed.getPropertyValue(name).trim()]),
      );
    });
    for (const [name, value] of Object.entries(tokens)) {
      expect(value, `${name} must resolve inside .survey-workbench-embed`).not.toBe("");
    }

    const highlight = page.locator(".inspector-source mark").first();
    await expect(highlight).toBeVisible();
    const painted = await highlight.evaluate((node) => {
      const computed = window.getComputedStyle(node);
      return {
        backgroundColor: computed.backgroundColor,
        outlineStyle: computed.outlineStyle,
        outlineWidth: computed.outlineWidth,
      };
    });
    // Transparent fill AND no outline is exactly how the highlight shipped.
    expect(painted.backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
    expect(painted.backgroundColor).not.toBe("transparent");
    expect(painted.outlineStyle).toBe("solid");
    expect(painted.outlineWidth).not.toBe("0px");

    expect(pageErrors).toEqual([]);
  });
});

test.describe("embedded workbench: source-highlight references", () => {
  /** Reads every published id and how many elements it resolves to, right now. */
  const resolvePublishedIds = (page: Page) => page.evaluate(() => {
    const model = (window as unknown as {
      __surveyInspectorModel: { candidates: Array<{ id: string; highlightElementId: string }> };
    }).__surveyInspectorModel;

    return model.candidates.map((candidate) => {
      const matches = document.querySelectorAll(`[id="${candidate.highlightElementId}"]`);
      const anchor = matches[0] as HTMLElement | undefined;
      return {
        candidateId: candidate.id,
        highlightElementId: candidate.highlightElementId,
        matchCount: matches.length,
        boundTo: anchor?.dataset.highlightCandidateId ?? null,
        isHighlightAnchor: anchor?.classList.contains("highlight-anchor") ?? false,
      };
    });
  });

  const expectAllResolve = (
    resolution: Awaited<ReturnType<typeof resolvePublishedIds>>,
    expectedCount: number,
  ) => {
    expect(resolution).toHaveLength(expectedCount);
    for (const entry of resolution) {
      expect(entry.matchCount, `${entry.highlightElementId} must resolve to exactly one element`).toBe(1);
      expect(entry.isHighlightAnchor).toBe(true);
      // Resolving is not enough: it has to be THIS candidate's sentence.
      expect(entry.boundTo).toBe(entry.candidateId);
    }
  };

  test("every candidate's published highlightElementId resolves to its own highlight anchor", async ({ page }) => {
    const { pageErrors } = await loadEmbed(page);

    // The supported way for a host to link a fact to the sentence it came from.
    // A consumer that had to reconstruct these ids from Survey's private id
    // sanitizer shipped a copy of it and a test to catch it drifting
    // (kontourai/fieldwork#58); the id is published on the model instead, and
    // the renderer reads the same field, so the two cannot disagree.
    expectAllResolve(await resolvePublishedIds(page), 4);

    expect(pageErrors).toEqual([]);
  });

  test("published ids still resolve for candidates that are off the mounted page or filtered out", async ({ page }) => {
    // 12 candidates over pages of 5. Two thirds of the model is off-page on
    // arrival, which is the condition a 204-candidate model reaches against the
    // default page size of 100 — a host's href would have pointed at nothing.
    const { pageErrors } = await loadEmbed(page, { candidates: 12, pageSize: 5 });

    const rows = page.locator(".inspector-candidate");
    await expect(rows).toHaveCount(5);
    expectAllResolve(await resolvePublishedIds(page), 12);

    // Paging does not take the other pages' anchors away with it.
    await page.locator('[data-page="next"]').click();
    await expect(rows).toHaveCount(5);
    expectAllResolve(await resolvePublishedIds(page), 12);

    // Neither does filtering the list down to one row.
    await page.locator('input[data-filter="query"]').fill("LineItem07");
    await expect(rows).toHaveCount(1);
    expectAllResolve(await resolvePublishedIds(page), 12);

    expect(pageErrors).toEqual([]);
  });

  // The postures where there is no prepared text to highlight. The model still
  // publishes an id for every candidate, so the anchor has to exist or the
  // host's href lands nowhere — the same defect as paging them away, in the one
  // place a reviewer most needs to be told WHY there is nothing to see. Node
  // cover for these postures existed at model level only, which is how the
  // mounted case survived.
  const NON_GROUNDED = [
    { name: "an unavailable prepared artifact", artifact: { status: "unavailable", code: "storage-error" } },
    { name: "a digest-mismatched prepared artifact", artifact: { status: "digest-mismatch", actualDigest: "0".repeat(64) } },
    { name: "a tampered prepared artifact", artifact: { status: "available", text: "tampered beyond recognition", actualDigest: "0".repeat(64) } },
  ];

  for (const posture of NON_GROUNDED) {
    test(`published ids still resolve with ${posture.name}`, async ({ page }) => {
      const { pageErrors } = await loadEmbed(page, { artifact: posture.artifact });

      // The posture itself must actually be non-grounded, or this proves nothing.
      await expect(page.locator(".source-unavailable")).toHaveCount(1);
      await expect(page.locator(".inspector-source mark")).toHaveCount(0);

      expectAllResolve(await resolvePublishedIds(page), 4);

      // Nothing is painted to return from, so nothing claims to be a control.
      await expect(page.locator(".inspector-source [role='button']")).toHaveCount(0);

      expect(pageErrors).toEqual([]);
    });
  }

  test("only the anchors scale with the model; rows and painted highlights stay bounded by pageSize", async ({ page }) => {
    // Mounting an anchor per candidate is what makes the published id resolve
    // unconditionally, so the cost of that decision needs a guard. 600
    // candidates against the default page size of 100: every id resolves, and
    // the two expensive things — candidate rows and <mark> painting — stay at
    // one page. Measured alongside this: ~1 extra element per off-page
    // candidate and no mount-time regression (193ms at 600 vs 197ms at 100).
    const { pageErrors } = await loadEmbed(page, { candidates: 600 });

    await expect(page.locator(".highlight-anchor")).toHaveCount(600);
    await expect(page.locator(".inspector-candidate")).toHaveCount(100);
    await expect(page.locator(".inspector-source mark")).toHaveCount(100);
    expectAllResolve(await resolvePublishedIds(page), 600);

    expect(pageErrors).toEqual([]);
  });

  test("link targets are inert: no tab stops, no pointer target, nothing painted", async ({ page }) => {
    // There is one of these per candidate in the model, which is what makes the
    // published id resolve unconditionally — so it has to cost a keyboard or
    // screen-reader user nothing. As a <button> it did: 600 candidates put 600
    // invisible tab stops in sequence, several stacked together here.
    const { pageErrors } = await loadEmbed(page, { artifact: { status: "unavailable", code: "storage-error" } });

    const anchors = page.locator(".highlight-anchor");
    await expect(anchors).toHaveCount(4);

    const shape = await anchors.first().evaluate((node) => {
      const box = node.getBoundingClientRect();
      const computed = window.getComputedStyle(node);
      return {
        tag: node.tagName,
        tabIndex: (node as HTMLElement).tabIndex,
        role: node.getAttribute("role"),
        width: box.width,
        borderTopWidth: computed.borderTopWidth,
        backgroundImage: computed.backgroundImage,
        text: node.textContent,
      };
    });
    expect(shape.tag).toBe("SPAN");
    expect(shape.tabIndex).toBe(-1);
    expect(shape.role).toBeNull();
    expect(shape.width).toBe(0);
    expect(shape.borderTopWidth).toBe("0px");
    expect(shape.backgroundImage).toBe("none");
    expect(shape.text).toBe("");

    expect(pageErrors).toEqual([]);
  });

  test("the painted highlight is the return control, and tab stops stay bounded by the page", async ({ page }) => {
    // 600 candidates, page size 100. Link targets scale with the model; the
    // thing a reader can see and aim at does not.
    const { pageErrors } = await loadEmbed(page, { candidates: 600 });

    await expect(page.locator(".highlight-anchor")).toHaveCount(600);
    const marks = page.locator(".inspector-source mark");
    await expect(marks).toHaveCount(100);

    // One tab stop per painted highlight. The source <pre> is itself focusable
    // so the prepared text is reachable; nothing else in here is.
    const focusable = await page.evaluate(() =>
      [...document.querySelectorAll(".inspector-source [tabindex='0'], .inspector-source button, .inspector-source a[href]")]
        .map((node) => node.tagName.toLowerCase()),
    );
    expect(focusable.filter((tag) => tag === "mark")).toHaveLength(100);
    expect(focusable.filter((tag) => tag !== "mark")).toEqual(["pre"]);

    // Full phrase width, not a sliver, and visibly marked already. Every target
    // clears 24x24 (WCAG 2.5.8) on its own rather than leaning on the inline
    // exception, and none of them overlap — the vertical padding that buys the
    // height is inside the line box the prepared text's line-height provides.
    const targets = await marks.evaluateAll((nodes) => nodes.map((node) => {
      const box = node.getBoundingClientRect();
      return { top: box.top, bottom: box.bottom, left: box.left, right: box.right, width: box.width, height: box.height };
    }));
    expect(Math.min(...targets.map((t) => t.height))).toBeGreaterThanOrEqual(24);
    expect(Math.min(...targets.map((t) => t.width))).toBeGreaterThanOrEqual(24);
    let overlaps = 0;
    for (let i = 0; i < targets.length; i += 1) {
      for (let j = i + 1; j < targets.length; j += 1) {
        const a = targets[i]!, b = targets[j]!;
        if (a.top < b.bottom && b.top < a.bottom && a.left < b.right && b.left < a.right) overlaps += 1;
      }
    }
    expect(overlaps).toBe(0);

    const first = marks.first();
    await expect(first).toHaveAttribute("role", "button");
    await expect(first).toHaveAttribute("aria-label", /activate to return to candidate/i);

    expect(pageErrors).toEqual([]);
  });

  test("activating a painted highlight returns focus to its candidate row", async ({ page }) => {
    const { pageErrors } = await loadEmbed(page);

    const mark = page.locator(".inspector-source mark").first();
    // The binding is the highlight element id — unique by construction — not
    // candidate.id, which a caller-authored model may repeat.
    const binding = (await mark.getAttribute("data-highlight-return-to"))!.split(" ")[0];
    await mark.click();

    const focused = await page.evaluate(() => {
      const active = document.activeElement as HTMLElement | null;
      return { binding: active?.dataset.highlightElementId ?? null, isCandidateRow: active?.classList.contains("inspector-candidate") ?? false };
    });
    expect(focused.isCandidateRow).toBe(true);
    expect(focused.binding).toBe(binding);

    expect(pageErrors).toEqual([]);
  });

  test("a derived id never collides with one a host is already linking to", async ({ page }) => {
    // The uniqueness check compared the bare token against a set of finished
    // element ids, so a published `highlight-beta-two` did not stop a candidate
    // whose id sanitizes to `beta-two` from deriving the same element id. Both
    // mounted under it and a host's href resolved to whichever came first —
    // collision-freedom being the whole argument for publishing a resolved value.
    const { pageErrors } = await loadEmbed(page, { collidingHighlightIds: true });

    const ids = await page.locator(".highlight-anchor").evaluateAll((nodes) => nodes.map((node) => node.id));
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);

    // The published id still resolves, to exactly one element, and it is the
    // candidate that published it — a published id is used verbatim.
    await expect(page.locator('[id="highlight-beta-two"]')).toHaveCount(1);
    expect(ids).toContain("highlight-beta-two");
    const publishedOwner = await page.locator('[id="highlight-beta-two"]').getAttribute("data-highlight-candidate-id");
    expect(publishedOwner).toBe("alpha-one");

    expect(pageErrors).toEqual([]);
  });

  test("a published fragment reaches the candidate that published it, not another sharing its id", async ({ page }) => {
    // Generating unique ids was not enough: every navigation path threw that
    // identity away again and looked the candidate back up by `candidate.id`,
    // which a caller-authored model may repeat. Following the second
    // candidate's fragment displayed the FIRST one's field, on page 1 — a
    // confidently wrong answer on the surface whose whole job is showing an
    // auditor which span a value came from.
    const { pageErrors } = await loadEmbed(page, { duplicateCandidateIdsOnPageTwo: true, pageSize: 1 });

    const expected = await page.evaluate(() => {
      const model = (window as unknown as {
        __surveyInspectorModel: { candidates: Array<{ id: string; highlightElementId: string; field: string }> };
      }).__surveyInspectorModel;
      const candidate = model.candidates.find((entry) => entry.highlightElementId === "highlight-published-second")!;
      return { field: candidate.field, first: model.candidates[0]!.field };
    });
    expect(expected.field).not.toBe(expected.first);

    await page.evaluate(() => { window.location.hash = "#highlight-published-second"; });

    // The row it paged to is the publisher's, and the painted highlight is its own.
    const rows = page.locator(".inspector-candidate");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(expected.field);
    const mark = page.locator('[data-highlight-return-to~="highlight-published-second"]');
    await expect(mark).toBeVisible();
    await expect(mark).toBeFocused();

    // And activating it returns to that same candidate, not to the id-sharing one.
    await page.keyboard.press("Enter");
    const focusedRow = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.highlightElementId ?? null);
    expect(focusedRow).toBe("highlight-published-second");

    expect(pageErrors).toEqual([]);
  });

  for (const order of ["as-is", "reversed"] as const) {
    test(`both candidates over an identical span keep a return control (${order} order)`, async ({ page }) => {
      // The renderer merges candidates over one segment into a single <mark>.
      // Binding only the first left the second with a highlight that could not
      // be navigated to or returned from, while the accessible label named both.
      const { pageErrors } = await loadEmbed(page, { sharedSpanCandidates: order });

      const shared = await page.evaluate(() => {
        const model = (window as unknown as {
          __surveyInspectorModel: { candidates: Array<{ highlightElementId: string; field: string; start: number; end: number }> };
        }).__surveyInspectorModel;
        const [first, second] = model.candidates;
        return { first: first!, second: second!, sameSpan: first!.start === second!.start && first!.end === second!.end };
      });
      expect(shared.sameSpan).toBe(true);

      // One painted mark over the span, bound to BOTH candidates.
      const mark = page.locator(`[data-highlight-return-to~="${shared.second.highlightElementId}"]`);
      await expect(mark).toHaveCount(1);
      await expect(page.locator(`[data-highlight-return-to~="${shared.first.highlightElementId}"]`)).toHaveCount(1);
      await expect(mark).toHaveAttribute("aria-label", new RegExp(shared.second.field.replace(".", "\\.")));

      // Following the second candidate's fragment focuses that mark and returns
      // to the second candidate — not to whichever the mark lists first.
      await page.evaluate((id) => { window.location.hash = `#${id}`; }, shared.second.highlightElementId);
      await expect(mark).toBeFocused();
      await page.keyboard.press("Enter");
      const focusedRow = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.highlightElementId ?? null);
      expect(focusedRow).toBe(shared.second.highlightElementId);

      expect(pageErrors).toEqual([]);
    });
  }

  test("a published id survives a hand-authored model whose candidate ids are not unique", async ({ page }) => {
    // Resolution used to be keyed on candidate.id. The builder's ids are
    // structurally unique so that looked safe, but this function exists FOR
    // models a caller assembled, where nothing enforces it — and two candidates
    // sharing an id collapsed into one entry, handing the second's derived id to
    // the first and discarding the published id a host was already linking to.
    const { pageErrors } = await loadEmbed(page, { duplicateCandidateIds: true });

    const ids = await page.locator(".highlight-anchor").evaluateAll((nodes) => nodes.map((node) => node.id));
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);
    // The host's link still works, and still points at the candidate that published it.
    await expect(page.locator('[id="highlight-published-first"]')).toHaveCount(1);

    expect(pageErrors).toEqual([]);
  });

  test("a hand-authored model with no published ids still mounts, with anchors resolved for it", async ({ page }) => {
    // `ExtractionInspectorModel` is also the shape a caller may assemble and
    // pass to mount, which is why the binding is optional there and required
    // only on what the builder returns. Mount fills in what is missing instead
    // of refusing to render — the alternative was type-breaking that authoring
    // path on a minor release.
    const { pageErrors } = await loadEmbed(page, { stripPublishedHighlightIds: true });

    const anchors = page.locator(".highlight-anchor");
    await expect(anchors).toHaveCount(4);
    const ids = await anchors.evaluateAll((nodes) => nodes.map((node) => node.id));
    expect(ids.filter(Boolean)).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);

    expect(pageErrors).toEqual([]);
  });

  test("following a host's href to an off-page candidate pages to it and paints its highlight", async ({ page }) => {
    // This is what `href="#<highlightElementId>"` does. The anchor always
    // resolves, but a candidate off the page or excluded by a filter has no
    // painted highlight, so the link alone would drop the reader on an invisible
    // marker in the middle of the source text.
    const { pageErrors } = await loadEmbed(page, { candidates: 12, pageSize: 5 });

    await page.locator('input[data-filter="query"]').fill("LineItem00");
    await expect(page.locator(".inspector-candidate")).toHaveCount(1);

    const offPage = await page.evaluate(() => {
      const model = (window as unknown as {
        __surveyInspectorModel: { candidates: Array<{ id: string; highlightElementId: string; field: string }> };
      }).__surveyInspectorModel;
      return model.candidates.find((candidate) => candidate.field === "line.item09")!;
    });

    await page.evaluate((id) => { window.location.hash = `#${id}`; }, offPage.highlightElementId);

    const mark = page.locator(`[data-highlight-return-to~="${offPage.highlightElementId}"]`);
    await expect(mark).toBeVisible();
    await expect(mark).toBeFocused();

    // And from there the highlight returns to its candidate row.
    await page.keyboard.press("Enter");
    const focused = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.highlightElementId ?? null);
    expect(focused).toBe(offPage.highlightElementId);

    expect(pageErrors).toEqual([]);
  });

});

test.describe("embedded workbench: host theming", () => {
  test("a host re-brands the embed by declaring tokens on the embed element", async ({ page }) => {
    const { pageErrors } = await loadEmbed(page);

    // The documented light-DOM override path (docs/consumer-integration-guide.md,
    // "Where the override has to go"). The embed carries .theme-survey here, so the
    // host rule has to clear the preset selectors' specificity.
    await page.addStyleTag({
      content: ".survey-workbench-embed[class][class][class] { --k-brand: rgb(255, 0, 128); }",
    });
    const chip = await page.locator(".chip.review").first().evaluate((node) => ({
      dot: window.getComputedStyle(node, "::before").backgroundColor,
      text: window.getComputedStyle(node).color,
      body: window.getComputedStyle(node.closest(".survey-workbench-embed")!).color,
    }));
    expect(chip.dot).toBe("rgb(255, 0, 128)");
    // A host may pick any brand, so it never colors the words.
    expect(chip.text).toBe(chip.body);

    // Brands that would vanish as text in one theme or the other.
    for (const brand of ["#fff3b0", "#0b0b12"]) {
      await page.addStyleTag({ content: `.survey-workbench-embed[class][class][class] { --k-brand: ${brand}; }` });
      for (const theme of ["dark", "light"]) {
        await page.getByTestId("embed").evaluate((embed, value) => embed.setAttribute("data-theme", value), theme);
        expect(await readabilityFailures(page, ".chip.review")).toEqual([]);
      }
    }

    expect(pageErrors).toEqual([]);
  });
});

test.describe("embedded workbench: envelope-imported decisions", () => {
  test("Use proposed decides a string, number, date, and enum item alike", async ({ page }) => {
    const { pageErrors, consoleErrors } = await loadEmbed(page);

    // kontourai/survey#201: number and date items were permanently inert because
    // the handler validated an editor a non-editable item never renders — and the
    // error slot it wrote into lives inside that suppressed editor, so the
    // reviewer saw no reason either.
    for (const target of ["vendor.name", "commercial.annualFeeUsd", "renewal.date", "renewal.posture"]) {
      const field = fieldByTarget(page, target);
      await expect(field.getByTestId("edit-proposed-value")).toHaveCount(0);
      await field.getByTestId("use-proposed").click();
      await expect(field).toHaveAttribute("data-decision", "accept-proposed");
      await expect(field.getByTestId("decided-chip")).toHaveText("Accepted");
    }

    await expect(page.getByTestId("decided-count")).toHaveText("4");
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("Leave unset records a decision instead of throwing, and the queue keeps updating", async ({ page }) => {
    const { pageErrors, consoleErrors } = await loadEmbed(page);
    const unset = fieldByTarget(page, "commercial.annualFeeUsd");

    // kontourai/survey#203: this control is labelled "Leave unset" for an item
    // with no current value, but was routed at keep-current — a candidate role
    // the item does not carry. It threw after the session had already been
    // mutated, so every later render of the queue threw too.
    await expect(unset.getByTestId("keep-current")).toHaveText("Leave unset");
    await unset.getByTestId("keep-current").click();

    await expect(unset).toHaveAttribute("data-decision", "reject-proposed");
    await expect(unset.getByTestId("decided-chip")).toHaveText("Left unset");

    // A different card must still respond — the poisoned session used to freeze
    // the whole queue after one click.
    const other = fieldByTarget(page, "renewal.date");
    await other.getByTestId("use-proposed").click();
    await expect(other.getByTestId("decided-chip")).toHaveText("Accepted");
    await expect(page.getByTestId("decided-count")).toHaveText("2");

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("Could not confirm records a reasoned non-answer on an envelope-imported item", async ({ page }) => {
    const { pageErrors, consoleErrors } = await loadEmbed(page);
    const field = fieldByTarget(page, "renewal.posture");

    await field.getByTestId("audit-details").locator("summary").first().click();
    await field.getByTestId("reviewer-note").fill("Source page was unreadable.");
    await field.getByTestId("could-not-confirm").click();

    await expect(field).toHaveAttribute("data-decision", "could-not-confirm");
    await expect(field.getByTestId("decided-chip")).toHaveText("Could not confirm");

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("a field with conflicting proposed values lists them and offers only decisions that trust none", async ({ page }) => {
    const seeds: EnvelopeProposalSeed[] = [
      ...envelopeQueueSeeds,
      { fieldPath: "commercial.annualFeeUsd", candidateValue: 52000, excerpt: "52000", valueType: "number" },
    ];
    const { pageErrors, consoleErrors } = await loadEmbed(page, { seeds });

    const conflict = fieldByTarget(page, "commercial.annualFeeUsd");
    await expect(conflict.getByTestId("conflicting-proposals")).toBeVisible();
    await expect(conflict.getByTestId("conflicting-value")).toHaveCount(2);
    await expect(conflict.getByTestId("field-chip")).toHaveText("Conflict: 2 values");
    await expect(conflict.getByTestId("use-proposed")).toHaveCount(0);
    await expect(conflict.getByTestId("could-not-confirm")).toBeVisible();
    await expect(conflict.getByTestId("keep-current")).toHaveText("Reject all values");
    await expect(conflict.getByTestId("select-value")).toHaveCount(2);

    await conflict.getByTestId("keep-current").click();
    await expect(conflict).toHaveAttribute("data-decision", "reject-proposed");
    await expect(conflict.getByTestId("decided-chip")).toHaveText("All values rejected");

    // The rest of the queue still decides.
    const other = fieldByTarget(page, "renewal.date");
    await other.getByTestId("use-proposed").click();
    await expect(other.getByTestId("decided-chip")).toHaveText("Accepted");
    await expect(page.getByTestId("decided-count")).toHaveText("2");

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("choosing one conflicting value records it by id and marks every value chosen or not chosen", async ({ page }, testInfo) => {
    const seeds: EnvelopeProposalSeed[] = [
      ...envelopeQueueSeeds,
      { fieldPath: "commercial.annualFeeUsd", candidateValue: 52000, excerpt: "52000", valueType: "number" },
    ];
    const { pageErrors, consoleErrors } = await loadEmbed(page, { seeds, extractionImport: buildEnvelopeImportFixture(seeds).record });
    const conflict = fieldByTarget(page, "commercial.annualFeeUsd");
    const values = conflict.getByTestId("conflicting-value");
    await expect(values).toHaveCount(2);
    const [firstId, secondId] = await values.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-candidate-id")));
    const screenshots = process.env.SURVEY_SCREENSHOT_DIR;
    if (screenshots) await conflict.screenshot({ path: `${screenshots}/conflict-selection-${testInfo.project.name}-undecided.png` });

    // Choose the SECOND value: a fallback to the first candidate would show here.
    await values.nth(1).getByTestId("select-value").click();
    await expect(conflict).toHaveAttribute("data-decision", "select-proposed");
    await expect(conflict.getByTestId("decided-chip")).toHaveText("Chose 1 of 2 values");
    await expect(values.nth(0)).toHaveAttribute("data-chosen", "false");
    await expect(values.nth(0).getByTestId("choice-tag")).toHaveText("Not chosen");
    await expect(values.nth(1)).toHaveAttribute("data-chosen", "true");
    await expect(values.nth(1).getByTestId("choice-tag")).toHaveText("Chosen");
    await expect(conflict.getByTestId("select-value")).toHaveCount(0);

    // The saved record names the chosen candidate and the one passed over.
    await conflict.getByTestId("audit-details").locator("summary").first().click();
    const payload = JSON.parse(await conflict.getByTestId("decision-payload").textContent() ?? "{}") as { spec: Record<string, unknown> };
    expect(payload.spec.candidateId).toBe(secondId);
    expect(payload.spec.unselectedCandidateIds).toEqual([firstId]);
    expect(String((payload.spec.authorizing as { renderedPrompt?: string }).renderedPrompt)).toContain("Selected decision: Use this value: 52000 (not chosen: 48000).");
    if (screenshots) {
      await conflict.getByTestId("audit-details").locator("summary").first().click();
      await conflict.screenshot({ path: `${screenshots}/conflict-selection-${testInfo.project.name}-chosen.png` });
    }

    // Change clears the choice and offers it again.
    await conflict.getByTestId("undo-decision").click();
    await expect(conflict.getByTestId("select-value")).toHaveCount(2);
    await expect(page.getByTestId("queue-attestation")).toHaveCount(0);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("a queue checked against its stored import is attested; a diverging one is refused; an unchecked one is marked", async ({ page }) => {
    const record = buildEnvelopeImportFixture().record;
    const attested = await loadEmbed(page, { extractionImport: record });
    await expect(page.getByTestId("review-workbench-shell")).toHaveAttribute("data-queue-attestation", "attested");
    await expect(page.getByTestId("queue-attestation")).toHaveCount(0);
    expect(attested.pageErrors).toEqual([]);

    const session = envelopeReviewQueueSession();
    const [first, ...rest] = session.items;
    const tampered = { ...session, items: [{ ...first!, spec: { ...first!.spec, candidates: first!.spec.candidates.map((candidate) => ({ ...candidate, value: "edited" })) } }, ...rest] };
    await loadEmbed(page, { session: tampered, extractionImport: record, expectFields: false });
    await expect(page.getByTestId("queue-attestation")).toHaveAttribute("data-state", "diverges");
    await expect(page.getByTestId("queue-attestation")).toContainText("does not match the extraction import stored with it");
    await expect(page.getByTestId("review-field")).toHaveCount(0);

    await loadEmbed(page);
    await expect(page.getByTestId("queue-attestation")).toHaveAttribute("data-state", "unverified");
    await expect(page.getByTestId("queue-attestation")).toContainText("Unverified queue:");
  });

  test("a failed extraction renders a failure posture, not the aligned one", async ({ page }) => {
    const envelope = JSON.parse(readFileSync("tests/fixtures/traverse-envelopes/failure-no-usable-answer.v1.json", "utf8")) as PortableExtractionResultEnvelope;
    const importResult = importExtractionEnvelope(envelope, {
      sourceKind: "uploaded-document",
      claimTarget: (proposal) => ({ subjectType: "vendor", subjectId: "vendor-1", facet: "vendor.contract", claimType: "vendor.field", fieldOrBehavior: proposal.fieldPath, impactLevel: "medium" }),
    });
    const { pageErrors } = await loadEmbed(page, {
      inspectorEntry: { importResult, artifact: { status: "available", text: "Fee: 5.", actualDigest: envelope.result.preparedArtifact!.digest } },
    });
    const posture = page.locator(".inspector-posture").first();
    await expect(posture).toHaveAttribute("data-posture", "extraction-failed");
    await expect(posture).toHaveClass(/\bextraction-failed\b/);
    await expect(posture).toContainText("Extraction failed (provider/no-usable-answer)");
    await expect(posture).not.toContainText("Exact source spans are available");
    // Painted as a failure (the negative wash), not the aligned (positive) one.
    const colors = await posture.evaluate((node) => {
      const probe = document.createElement("div");
      probe.className = "inspector-posture aligned";
      node.parentElement!.appendChild(probe);
      const aligned = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return { failed: getComputedStyle(node).backgroundColor, aligned };
    });
    expect(colors.failed).not.toBe(colors.aligned);
    expect(pageErrors).toEqual([]);
  });

  for (const artifact of [
    { status: "unavailable", code: "not-found" },
    { status: "digest-mismatch", actualDigest: "0".repeat(64) },
  ] as const) {
    test(`an incomplete extraction over a prepared artifact in ${artifact.status} keeps the negative posture colour`, async ({ page }) => {
      const envelope = JSON.parse(readFileSync("tests/fixtures/traverse-envelopes/partial-max-chunks-empty.v1.json", "utf8")) as PortableExtractionResultEnvelope;
      const importResult = importExtractionEnvelope(envelope, {
        sourceKind: "uploaded-document",
        claimTarget: (proposal) => ({ subjectType: "vendor", subjectId: "vendor-1", facet: "vendor.contract", claimType: "vendor.field", fieldOrBehavior: proposal.fieldPath, impactLevel: "medium" }),
      });
      const { pageErrors } = await loadEmbed(page, { inspectorEntry: { importResult, artifact } });
      const posture = page.locator(".inspector-posture").first();
      const failureClass = artifact.status === "unavailable" ? "artifact-unavailable" : "digest-mismatch";
      // Both classes are present, so the two rules tie on specificity.
      await expect(posture).toHaveClass(new RegExp(`\\b${failureClass}\\b`));
      await expect(posture).toHaveClass(/\bextraction-incomplete\b/);
      const paint = await posture.evaluate((node, classes) => {
        const probe = (className: string) => {
          const element = document.createElement("div");
          element.className = className;
          node.parentElement!.appendChild(element);
          const style = getComputedStyle(element);
          const result = { background: style.backgroundColor, color: style.color };
          element.remove();
          return result;
        };
        const style = getComputedStyle(node);
        return {
          actual: { background: style.backgroundColor, color: style.color },
          negative: probe(`inspector-posture ${classes.failureClass}`),
          caution: probe("inspector-posture extraction-incomplete"),
        };
      }, { failureClass });
      expect(paint.negative.background).not.toBe(paint.caution.background);
      expect(paint.actual).toEqual(paint.negative);
      expect(pageErrors).toEqual([]);
    });
  }

  /** A rival fee and an enum proposal whose spans do not hold their excerpts, imported with verification. */
  function importWithExcludedProposals() {
    const seeds: EnvelopeProposalSeed[] = [
      ...envelopeQueueSeeds,
      { fieldPath: "commercial.annualFeeUsd", candidateValue: 52000, excerpt: "52000", valueType: "number" },
    ];
    const envelope = JSON.parse(JSON.stringify(buildEnvelopeImportFixture(seeds).record.spec.envelope)) as PortableExtractionResultEnvelope;
    const rival = envelope.result.proposals[4]!;
    rival.candidateValue = 99999; rival.provenance.excerpt = "99999";
    const posture = envelope.result.proposals[3]!;
    posture.candidateValue = "manual"; posture.provenance.excerpt = "manualxxxx";
    const text = envelopeArtifactText(seeds);
    const artifact = { status: "available" as const, text, actualDigest: sha256Hex(text) };
    const importResult = importExtractionEnvelope(envelope, {
      sourceKind: "uploaded-document", artifact,
      claimTarget: (proposal) => ({ subjectType: "vendor.entity", subjectId: "vendor-1", facet: "vendor.contract", claimType: "vendor.field-candidate", fieldOrBehavior: proposal.fieldPath, impactLevel: "medium" }),
    });
    expect(importResult.record.status.state).toBe("grounded");
    return { importResult, artifact };
  }

  test("an import that excluded proposals says so in the inspector and on the card, and is not painted as complete", async ({ page }, testInfo) => {
    const { importResult, artifact } = importWithExcludedProposals();
    const { pageErrors } = await loadEmbed(page, { session: initialReviewQueueSessionState(importResult.reviewItems), inspectorEntry: { importResult, artifact } });

    const sourcePosture = page.locator(".inspector-posture").first();
    await expect(sourcePosture).toHaveAttribute("data-posture", "proposals-excluded");
    await expect(sourcePosture).toContainText("2 proposals were excluded at import");
    await expect(sourcePosture).toContainText("#3 renewal.posture");
    await expect(sourcePosture).toContainText("#4 commercial.annualFeeUsd");
    await expect(sourcePosture).toContainText("Excerpts were checked against the prepared artifact at import.");
    await expect(sourcePosture).not.toContainText("Exact source spans are available");
    const paint = await sourcePosture.evaluate((node) => {
      const probe = document.createElement("div");
      probe.className = "inspector-posture aligned";
      node.parentElement!.appendChild(probe);
      const aligned = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return { actual: getComputedStyle(node).backgroundColor, aligned };
    });
    expect(paint.actual).not.toBe(paint.aligned);

    // The fee card keeps its verified value and shows the rival that was left out.
    const fee = fieldByTarget(page, "commercial.annualFeeUsd");
    await expect(fee.getByTestId("excluded-proposals")).toContainText("99999");
    await expect(fee.getByTestId("excluded-proposal")).toHaveAttribute("data-proposal-index", "4");
    await expect(fee.getByTestId("excerpt-verification")).toHaveAttribute("data-verified", "true");
    await expect(fieldByTarget(page, "vendor.name").getByTestId("excluded-proposals")).toHaveCount(0);
    await fee.getByTestId("audit-details").locator("summary").first().click();
    await expect(fee.locator('[data-audit-row="excluded-proposal"]')).toContainText("99999 at chars:45-50");

    await sourcePosture.screenshot({ path: testInfo.outputPath("excluded-posture.png") });
    await fee.screenshot({ path: testInfo.outputPath("excluded-fee-card.png") });
    expect(pageErrors).toEqual([]);
  });

  test("exclusions keep the negative posture over an extraction that stopped short", async ({ page }) => {
    const { importResult, artifact } = importWithExcludedProposals();
    const { pageErrors } = await loadEmbed(page, { inspectorEntry: { importResult, artifact }, markSourceIncomplete: true });
    const sourcePosture = page.locator(".inspector-posture").first();
    await expect(sourcePosture).toHaveAttribute("data-posture", "proposals-excluded");
    await expect(sourcePosture).toHaveClass(/\bproposals-excluded\b/);
    await expect(sourcePosture).toHaveClass(/\bextraction-incomplete\b/);
    const paint = await sourcePosture.evaluate((node) => {
      const probe = (className: string) => {
        const element = document.createElement("div");
        element.className = className;
        node.parentElement!.appendChild(element);
        const color = getComputedStyle(element).backgroundColor;
        element.remove();
        return color;
      };
      return { actual: getComputedStyle(node).backgroundColor, negative: probe("inspector-posture proposals-excluded"), caution: probe("inspector-posture extraction-incomplete") };
    });
    expect(paint.negative).not.toBe(paint.caution);
    expect(paint.actual).toBe(paint.negative);
    expect(pageErrors).toEqual([]);
  });

  test("an unverified envelope import says its excerpts were not checked", async ({ page }) => {
    const { pageErrors } = await loadEmbed(page);
    await expect(fieldByTarget(page, "vendor.name").getByTestId("excerpt-verification")).toHaveAttribute("data-verified", "false");
    await expect(page.locator(".inspector-posture").first()).toContainText("Excerpts were not checked against the prepared artifact at import.");
    expect(pageErrors).toEqual([]);
  });

  test("the decided count is not painted over by a host's generic .progress styles", async ({ page }) => {
    const { pageErrors } = await loadEmbed(page);

    // @kontourai/ui ships an unscoped `.progress span { background: linear-gradient(...) }`.
    // The embed's decided count is a <span> inside .progress, and the embed styled
    // no rule for it, so a host that loads the kit painted a gradient over the text.
    await page.addStyleTag({
      content: ".progress { height: 8px; border: 1px solid; background: #0a0e13; } .progress span { display: block; height: 100%; background: linear-gradient(90deg, #5ce0c6, #7aa2ff); }",
    });
    const ptext = page.locator(".progress .ptext");
    const painted = await ptext.evaluate((node) => window.getComputedStyle(node).backgroundImage);
    expect(painted).toBe("none");
    await expect(page.getByTestId("decided-count")).toBeVisible();

    // The same rule fixed the row at 8px, so Apply hung over the filters below it.
    const row = await page.locator(".progress").boundingBox();
    const apply = await page.getByTestId("apply-button").boundingBox();
    expect(row && apply).toBeTruthy();
    expect(apply!.y + apply!.height).toBeLessThanOrEqual(row!.y + row!.height + 1);

    expect(pageErrors).toEqual([]);
  });
});

test.describe("embedded workbench: readable in both themes", () => {
  for (const theme of ["dark", "light"] as const) {
    test(`every decision state has readable text and names in ${theme}`, async ({ page }) => {
      const { pageErrors } = await loadEmbed(page);
      await page.getByTestId("embed").evaluate((embed, value) => embed.setAttribute("data-theme", value), theme);
      await expect(page.locator("mark.source-highlight").first()).toBeVisible();
      await expect(page.getByTestId("use-proposed").first()).toBeVisible();
      expect(await readabilityFailures(page, "#embed")).toEqual([]);

      const field = page.getByTestId("review-field").first();
      await field.getByTestId("use-proposed").click();
      await expect(field.getByTestId("decided-chip")).toBeVisible();
      expect(await readabilityFailures(page, "#embed")).toEqual([]);

      // Chips the fixture does not reach, rated on the same card.
      await field.getByTestId("decided-chip").evaluate((chip) => {
        for (const state of ["review", "accepted", "kept", "rejected", "could-not-confirm", "state-lifecycle pending"]) {
          const copy = chip.cloneNode(true) as HTMLElement;
          copy.className = `chip ${state}`;
          copy.textContent = state;
          chip.after(copy);
        }
      });
      expect(await readabilityFailures(page, "#embed")).toEqual([]);
      expect(pageErrors).toEqual([]);
    });
  }
});
