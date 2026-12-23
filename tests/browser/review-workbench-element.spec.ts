/**
 * Browser integration spec for the <survey-review-workbench> custom element.
 *
 * Tests cover the self-contained single-import boot contract: a page imports
 * only the compiled element module and the element renders a full workbench
 * with embedded CSS — no external stylesheet required.
 *
 * Playwright's CSS locators automatically pierce shadow DOM boundaries, so
 * page.locator() and page.getByTestId() work against shadow-root content.
 */

import { expect, test, type Page } from "@playwright/test";
import type { ExtractionEnvelopeImportResult } from "../../src/extraction-envelope.js";
import { readabilityFailures } from "./contrast.js";

const FIXTURE_PATH = "/tests/browser/fixtures/review-workbench-element.html";

// ---------------------------------------------------------------------------
// Minimal session fixture (ReviewQueueSessionState shape) inlined so the
// tests have no filesystem dependency.
// ---------------------------------------------------------------------------
const SESSION_FIXTURE = {
  items: [
    {
      apiVersion: "survey.kontourai.io/v1alpha1",
      kind: "ReviewItem",
      metadata: {
        name: "element-spec-hours",
        producer: { displayName: "Element Spec Program" },
      },
      spec: {
        target: "hours",
        candidateSetStatus: "needs-review",
        candidates: [
          {
            id: "element-spec-hours:current",
            role: "current",
            value: "Weekdays 9am-5pm",
            confidence: 0.91,
            source: {
              sourceRef: "https://example.test/element-spec",
              kind: "web-page",
              observedAt: "2026-06-04T00:00:00.000Z",
            },
            locator: {
              scheme: "html",
              locator: "html:field=hours",
              excerpt: "Hours for element spec.",
            },
            extraction: {
              target: "hours",
              confidence: 0.91,
              extractor: "element-spec-extractor",
              extractedAt: "2026-06-04T00:00:00.000Z",
            },
            claimTarget: {
              claimId: "element-spec.hours.current",
              subjectType: "test",
              subjectId: "test-entity",
              facet: "test",
              claimType: "test",
              fieldOrBehavior: "hours",
              impactLevel: "low",
            },
          },
          {
            id: "element-spec-hours:proposed",
            role: "proposed",
            value: "Weekdays 8am-6pm",
            confidence: 0.82,
            source: {
              sourceRef: "https://example.test/element-spec-proposed",
              kind: "web-page",
              observedAt: "2026-06-04T01:00:00.000Z",
            },
            locator: {
              scheme: "html",
              locator: "html:field=hours",
              excerpt: "Updated hours for element spec.",
            },
            extraction: {
              target: "hours",
              confidence: 0.82,
              extractor: "element-spec-crawler",
              extractedAt: "2026-06-04T01:00:00.000Z",
            },
            claimTarget: {
              claimId: "element-spec.hours.proposed",
              subjectType: "test",
              subjectId: "test-entity",
              facet: "test",
              claimType: "test",
              fieldOrBehavior: "hours",
              impactLevel: "low",
            },
          },
        ],
      },
      status: { observedCandidateCount: 2 },
    },
    {
      apiVersion: "survey.kontourai.io/v1alpha1",
      kind: "ReviewItem",
      metadata: {
        name: "element-spec-phone",
        producer: { displayName: "Element Spec Program" },
      },
      spec: {
        target: "phoneNumber",
        candidateSetStatus: "needs-review",
        candidates: [
          {
            id: "element-spec-phone:current",
            role: "current",
            value: "+1-555-0100",
            confidence: 0.9,
            source: {
              sourceRef: "https://example.test/element-spec",
              kind: "web-page",
              observedAt: "2026-06-04T00:00:00.000Z",
            },
            locator: { scheme: "html", locator: "html:field=phone", excerpt: "Phone for spec." },
            extraction: {
              target: "phoneNumber",
              confidence: 0.9,
              extractor: "element-spec-extractor",
              extractedAt: "2026-06-04T00:00:00.000Z",
            },
            claimTarget: {
              claimId: "element-spec.phone.current",
              subjectType: "test",
              subjectId: "test-entity",
              facet: "test",
              claimType: "test",
              fieldOrBehavior: "phoneNumber",
              impactLevel: "low",
            },
          },
          {
            id: "element-spec-phone:proposed",
            role: "proposed",
            value: "+1-555-0199",
            confidence: 0.8,
            source: {
              sourceRef: "https://example.test/element-spec-proposed",
              kind: "web-page",
              observedAt: "2026-06-04T01:00:00.000Z",
            },
            locator: { scheme: "html", locator: "html:field=phone", excerpt: "Updated phone." },
            extraction: {
              target: "phoneNumber",
              confidence: 0.8,
              extractor: "element-spec-crawler",
              extractedAt: "2026-06-04T01:00:00.000Z",
            },
            claimTarget: {
              claimId: "element-spec.phone.proposed",
              subjectType: "test",
              subjectId: "test-entity",
              facet: "test",
              claimType: "test",
              fieldOrBehavior: "phoneNumber",
              impactLevel: "low",
            },
          },
        ],
      },
      status: { observedCandidateCount: 2 },
    },
  ],
  activeItemName: "element-spec-hours",
  notesByItemName: {},
  decisionsByItemName: {},
  reviewedAt: "2026-06-04T00:00:00.000Z",
  actorId: "element-spec-operator",
};

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

interface ErrorCollectors {
  /** Browser console "error" messages (includes network "Failed to load resource" lines). */
  consoleErrors: string[];
  /** Uncaught JS exceptions — these must always be empty. */
  pageErrors: string[];
}

const INSPECTOR_DIGEST = "7de1200db09eaf5058bb3725390b544c7efab10c7380541be59b9c853497e4d7";
const INSPECTOR_RECORD = {
  apiVersion: "survey.kontourai.io/v1alpha1", kind: "ExtractionEnvelopeImport",
  metadata: { name: "browser-import", producerNamespace: "browser" },
  spec: {
    sourceKind: "api-record",
    claimTargets: [{ subjectType: "test", subjectId: "one", facet: "test", claimType: "test.field", fieldOrBehavior: "title", impactLevel: "low" }],
    envelope: {
      format: "traverse-extraction-result", version: 1, source: { ref: "fixture://browser" },
      result: {
        proposals: [{ fieldPath: "title", candidateValue: "Alpha", confidence: .8, extractor: "browser-extractor", inferenceType: "explicit", valueType: "string", provenance: { excerpt: "Alpha", locator: "chars:0-5", occurrence: { resolverVersion: "exact-occurrence-v1", count: 2, selected: { index: 0, start: 0, end: 5 }, selection: "source-order", hintUsed: false, ambiguous: true } } }],
        provider: "browser-provider", model: "browser-model", runId: "traverse-extraction-run:00000000-0000-4000-8000-000000000002", raw: {}, outcome: { status: "success" }, extractedAt: "2026-07-20T00:00:00.000Z", providerCalls: 1, totalTokensUsed: 10,
        preparedArtifact: { format: "traverse-prepared-artifact", version: 1, digest: INSPECTOR_DIGEST, ref: "traverse-prepared-artifact:v1:sha256:8d2ce0e554cd87f36177b6b024019dd7ecff30c202a50cfd5c5ceb07254ad428", preparationMode: "text", preparationVersion: "1", contentLength: 16 },
      },
    },
  },
  status: { state: "grounded", diagnostics: [] },
};

async function canonicalInspectorResult(page: Page): Promise<ExtractionEnvelopeImportResult> {
  return page.evaluate(async (record) => {
    // @ts-expect-error Browser fixture imports the built module served by Playwright.
    const module = await import("/dist/src/extraction-envelope.js");
    return module.importExtractionEnvelope(record.spec.envelope, {
      importName: "browser-import", producerNamespace: "browser", sourceKind: "api-record",
      claimTarget: (proposal: { fieldPath: string }) => ({ subjectType: "test", subjectId: "one", facet: "test", claimType: "test.field", fieldOrBehavior: proposal.fieldPath, impactLevel: "low" }),
    });
  }, INSPECTOR_RECORD) as Promise<ExtractionEnvelopeImportResult>;
}

/**
 * Navigate to the element fixture and wire error collectors.
 * consoleErrors contains all console.error / browser-network error lines.
 * pageErrors contains only uncaught JS exceptions — these must always be empty.
 */
async function loadFixture(page: Page): Promise<ErrorCollectors> {
  const collectors: ErrorCollectors = { consoleErrors: [], pageErrors: [] };
  page.on("console", (msg) => {
    if (msg.type() === "error") collectors.consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => {
    collectors.pageErrors.push(err.message);
  });
  await page.goto(FIXTURE_PATH);
  // Wait for the custom element class to be registered
  await page.waitForFunction(() =>
    typeof customElements !== "undefined" && customElements.get("survey-review-workbench") !== undefined,
  );
  return collectors;
}

/**
 * Assign a session to the element via the JS property and wait for the
 * workbench shell to appear in the shadow DOM.
 */
async function assignSession(page: Page, session: unknown): Promise<void> {
  await page.evaluate((s) => {
    const el = document.getElementById("wbe") as HTMLElement & { session: unknown };
    el.session = s;
  }, session);
  await page.locator(".workbench-shell").waitFor({ state: "visible" });
}

test("bounds, searches, and pages a thousand-field review queue", async ({ page }) => {
  await loadFixture(page);
  const template = SESSION_FIXTURE.items[0]!;
  const items = Array.from({ length: 1_005 }, (_, index) => ({
    ...structuredClone(template),
    metadata: {
      ...structuredClone(template.metadata),
      name: `large-field-${String(index).padStart(4, "0")}`,
    },
    spec: {
      ...structuredClone(template.spec),
      target: index === 1_004 ? "needle-field" : `large.field.${index}`,
    },
  }));
  await assignSession(page, { ...SESSION_FIXTURE, items });

  await expect(page.getByTestId("review-field")).toHaveCount(50);
  await expect(page.getByText("1–50 of 1005")).toBeVisible();
  await expect(page.getByTestId("queue-next")).toBeVisible();
  await page.getByTestId("queue-next").click();
  await expect(page.getByText("51–100 of 1005")).toBeVisible();
  await page.getByTestId("queue-search").fill("needle");
  await expect(page.getByTestId("review-field")).toHaveCount(1);
  await expect(page.getByText("1–1 of 1")).toBeVisible();
  await expect(page.locator('[data-field="needle-field"]')).toBeVisible();
});

test("source inspector supports candidate-to-highlight keyboard navigation and prominent fail-closed posture", async ({ page }) => {
  await loadFixture(page);
  const inspectorResult = await canonicalInspectorResult(page);
  await assignSession(page, { ...SESSION_FIXTURE, items: [...SESSION_FIXTURE.items, ...inspectorResult.reviewItems] });
  await page.evaluate(({ importResult, actualDigest }) => {
    const el = document.getElementById("wbe") as HTMLElement & { extractionInspector: unknown };
    el.extractionInspector = { importResult, artifact: { status: "available", text: "Alpha Beta Alpha", actualDigest } };
  }, { importResult: inspectorResult, actualDigest: INSPECTOR_DIGEST });
  await expect(page.locator(".extraction-inspector")).toBeVisible();
  await expect(page.getByTestId("queue-next")).toHaveCount(0);
  await expect(page.locator('.inspector-pager button[data-page="previous"]')).toBeHidden();
  await expect(page.locator('.inspector-pager button[data-page="next"]')).toBeHidden();
  const candidate = page.getByRole("button", { name: /title browser-provider/ });
  await candidate.focus();
  await candidate.press("Enter");
  // Activating a candidate focuses its painted highlight. The element resolves
  // that from the binding the activation event carries; it used to rebuild the
  // id from candidateId with a copy of Survey's private sanitizer, which is what
  // the consumer guide tells embedders not to do.
  const highlight = page.locator('mark[aria-label*="Highlighted for title"]');
  await expect(highlight).toBeFocused();
  await expect.poll(() => page.evaluate(() => (document.getElementById("wbe") as HTMLElement & { session: { activeItemName: string } }).session.activeItemName)).toBe(inspectorResult.reviewItems[0]!.metadata.name);

  // And back again — by pointer, on a target the width of the highlighted
  // phrase, and by keyboard on the same element.
  await highlight.click();
  await expect(candidate).toBeFocused();
  await highlight.focus();
  await page.keyboard.press("Enter");
  await expect(candidate).toBeFocused();
  await expect(page.getByLabel("Extraction filters").getByText("Field")).toBeVisible();

  await page.evaluate(() => { const element = document.getElementById("wbe")!; element.style.width = "600px"; (element.shadowRoot!.querySelector(".extraction-inspector") as HTMLElement).style.width = "600px"; });
  await expect.poll(() => page.locator(".inspector-layout").evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").length)).toBe(1);

  await page.evaluate((importResult) => {
    const malformed = structuredClone(importResult);
    malformed.record.spec.envelope.result.proposals[0].provenance.locator = "chars:0-999";
    (document.getElementById("wbe") as HTMLElement & { extractionInspector: unknown }).extractionInspector = { importResult: malformed, artifact: { status: "available", text: "Alpha Beta Alpha", actualDigest: "a".repeat(64) } };
  }, inspectorResult);
  await expect(page.locator(".workbench-error")).toContainText("invalid and was not rendered");

  await page.evaluate((importResult) => {
    const el = document.getElementById("wbe") as HTMLElement & { extractionInspector: unknown };
    el.extractionInspector = { importResult, artifact: { status: "digest-mismatch", actualDigest: "c".repeat(64) } };
  }, inspectorResult);
  const posture = page.getByRole("status");
  await expect(posture).toContainText("digest-mismatch");
  await expect(page.getByLabel(/Prepared source for browser-import/)).toContainText("not grounded");
});

test("source inspector renders overlapping spans once with distinct accessible targets", async ({ page }) => {
  await loadFixture(page);
  const inspectorResult = await canonicalInspectorResult(page);
  await assignSession(page, { ...SESSION_FIXTURE, items: [...SESSION_FIXTURE.items, ...inspectorResult.reviewItems] });
  await page.evaluate(async ({ base, actualDigest }) => {
    const envelope = structuredClone(base.record.spec.envelope);
    const proposal = structuredClone(envelope.result.proposals[0]);
    proposal.fieldPath = "alias"; proposal.provenance.excerpt = "pha Beta"; proposal.provenance.locator = "chars:2-10";
    proposal.provenance.occurrence = { resolverVersion: "exact-occurrence-v1", count: 1, selected: { index: 0, start: 2, end: 10 }, selection: "source-order", hintUsed: false, ambiguous: false };
    envelope.result.proposals.push(proposal);
    // @ts-expect-error Browser fixture imports the built module served by Playwright.
    const module = await import("/dist/src/extraction-envelope.js");
    const overlap = module.importExtractionEnvelope(envelope, { importName: "browser-overlap", producerNamespace: "browser", sourceKind: "api-record", claimTarget: (entry: { fieldPath: string }) => ({ subjectType: "test", subjectId: "one", facet: "test", claimType: "test.field", fieldOrBehavior: entry.fieldPath, impactLevel: "low" }) });
    const el = document.getElementById("wbe") as HTMLElement & { session: { items: unknown[] }; extractionInspector: unknown };
    el.session = { ...el.session, items: [...el.session.items, ...overlap.reviewItems] };
    el.extractionInspector = { importResult: overlap, artifact: { status: "available", text: "Alpha Beta Alpha", actualDigest } };
  }, { base: inspectorResult, actualDigest: INSPECTOR_DIGEST });
  await expect(page.locator(".inspector-source pre")).toHaveText("Alpha Beta Alpha");
  await expect(page.locator("[data-highlight-candidate-id]")).toHaveCount(2);
  await expect(page.locator(".inspector-source mark")).toHaveCount(3);
});

test("source inspector renders exact PDF page and region context accessibly", async ({ page }) => {
  await loadFixture(page);
  const base = await canonicalInspectorResult(page);
  const pdfResult = await page.evaluate(async (importResult) => {
    const envelope = structuredClone(importResult.record.spec.envelope);
    envelope.result.pdfPageOffsets = [0, 11];
    envelope.result.pdfLayout = {
      pages: [
        { pageNumber: 1, width: 612, height: 792, unit: "points" },
        { pageNumber: 2, width: 612, height: 792, unit: "points" },
      ],
      elements: [
        { kind: "heading", pageNumber: 1, range: { start: 0, end: 5 }, bounds: { x: 10, y: 20, width: 80, height: 12 } },
        { kind: "table-cell", pageNumber: 2, range: { start: 11, end: 16 }, bounds: { x: 30, y: 40, width: 90, height: 14 } },
      ],
      tables: [{ pageNumber: 2, cells: [{ rowIndex: 0, columnIndex: 0, range: { start: 11, end: 16 } }] }],
    };
    // @ts-expect-error Browser fixture imports the built module served by Playwright.
    const module = await import("/dist/src/extraction-envelope.js");
    return module.importExtractionEnvelope(envelope, {
      importName: "browser-pdf",
      producerNamespace: "browser",
      sourceKind: "uploaded-document",
      claimTarget: (proposal: { fieldPath: string }) => ({ subjectType: "test", subjectId: "one", facet: "test", claimType: "test.field", fieldOrBehavior: proposal.fieldPath, impactLevel: "low" }),
    });
  }, base);
  await assignSession(page, { ...SESSION_FIXTURE, items: [...SESSION_FIXTURE.items, ...pdfResult.reviewItems] });
  await page.evaluate(({ importResult, actualDigest }) => {
    const el = document.getElementById("wbe") as HTMLElement & { extractionInspector: unknown };
    el.extractionInspector = { importResult, artifact: { status: "available", text: "Alpha Beta Alpha", actualDigest } };
  }, { importResult: pdfResult, actualDigest: INSPECTOR_DIGEST });

  await expect(page.getByRole("button", { name: /title browser-provider.*PDF page 1.*1 layout element/ })).toBeVisible();
  await expect(page.locator(".inspector-format-context")).toHaveText("PDF page 1 · 1 layout element");
});

// ---------------------------------------------------------------------------
// TEST 1: SINGLE-IMPORT BOOT
// ---------------------------------------------------------------------------

test.describe("SINGLE-IMPORT BOOT: element self-contained module import", () => {
  test("shadow DOM renders queue and review content with styles applied", async ({ page }) => {
    const { consoleErrors, pageErrors } = await loadFixture(page);

    await assignSession(page, SESSION_FIXTURE);

    // Field cards render inside shadow DOM (Playwright pierces shadow boundary)
    await expect(page.locator("[data-testid='review-fields']")).toBeVisible();

    // The first field card renders its current/proposed candidate values
    const hoursField = page.locator("[data-testid='review-field'][data-item-name='element-spec-hours']");
    await expect(hoursField.getByTestId("current-value")).toContainText("Weekdays 9am-5pm");
    await expect(hoursField.getByTestId("proposed-value")).toContainText("Weekdays 8am-6pm");

    // Both fields render as field cards
    await expect(page.locator("[data-testid='review-field']")).toHaveCount(2);

    // The embedded CSS is applied — the .eyebrow selector gets `color: var(--k-faint)`.
    // If the CSS were not attached the element would be black (rgb(0,0,0)) — the default.
    const eyebrowColor: string = await page.evaluate(() => {
      const host = document.getElementById("wbe");
      if (!host?.shadowRoot) return "";
      const eyebrow = host.shadowRoot.querySelector<HTMLElement>(".eyebrow");
      return eyebrow ? window.getComputedStyle(eyebrow).color : "";
    });

    // A non-empty, non-black color proves the embedded CSS was attached and
    // CSS custom properties resolved through the shadow DOM.
    expect(eyebrowColor).not.toBe("");
    expect(eyebrowColor).not.toBe("rgb(0, 0, 0)");

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// TEST 2: SRC ATTRIBUTE
// ---------------------------------------------------------------------------

test.describe("SRC ATTRIBUTE: element loads session from URL", () => {
  test("src= loads session JSON and renders content", async ({ page }) => {
    const { consoleErrors, pageErrors } = await loadFixture(page);

    // Intercept the session JSON request and serve the fixture
    await page.route("**/element-spec-session.json", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(SESSION_FIXTURE),
      });
    });

    await page.evaluate(() => {
      const el = document.getElementById("wbe")!;
      el.setAttribute("src", "/element-spec-session.json");
    });

    await page.locator(".workbench-shell").waitFor({ state: "visible" });
    const hoursField = page.locator("[data-testid='review-field'][data-item-name='element-spec-hours']");
    await expect(hoursField.getByTestId("current-value")).toContainText("Weekdays 9am-5pm");
    await expect(page.locator("[data-testid='review-fields']")).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("src= pointing at 404 shows workbench-error state with no JS exceptions", async ({ page }) => {
    const { pageErrors } = await loadFixture(page);

    // Route the 404 explicitly
    await page.route("**/nonexistent-session.json", async (route) => {
      await route.fulfill({ status: 404, body: "Not Found" });
    });

    await page.evaluate(() => {
      const el = document.getElementById("wbe")!;
      el.setAttribute("src", "/nonexistent-session.json");
    });

    // The error div is inside the shadow DOM; Playwright CSS piercing finds it
    await page.locator(".workbench-error").waitFor({ state: "visible" });
    await expect(page.locator(".workbench-error")).toContainText("404");

    // The browser emits a "Failed to load resource" console message for failed
    // fetch requests — that is expected browser behavior, not a JS exception.
    // Assert no *uncaught JS exceptions* escaped the element's error handler.
    expect(pageErrors).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// TEST 3: EMPTY STATE
// ---------------------------------------------------------------------------

test.describe("EMPTY STATE: element with no session or src", () => {
  test("shows the empty state when no session or src is provided", async ({ page }) => {
    const { consoleErrors, pageErrors } = await loadFixture(page);

    // Without assigning a session or setting src the element shows empty state
    await page.locator(".workbench-empty").waitFor({ state: "visible" });
    await expect(page.locator(".workbench-empty")).toContainText("No review session loaded yet.");

    // No workbench content should be rendered
    await expect(page.locator(".workbench-shell")).not.toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// TEST 4: THEME PIERCING
// ---------------------------------------------------------------------------

test.describe("THEME PIERCING: host CSS custom properties reach shadow DOM", () => {
  test("overriding --k-brand and --k-positive on the host changes computed colors inside shadow DOM", async ({ page }) => {
    const { consoleErrors, pageErrors } = await loadFixture(page);

    await assignSession(page, SESSION_FIXTURE);

    // Capture the baseline "Needs review" dot — .chip.review::before paints
    // `--k-brand` directly (both fixture items are undecided).
    const baselineChipColor: string = await page.evaluate(() => {
      const host = document.getElementById("wbe");
      if (!host?.shadowRoot) return "";
      const el = host.shadowRoot.querySelector<HTMLElement>(".chip.review");
      return el ? window.getComputedStyle(el, "::before").backgroundColor : "";
    });
    expect(baselineChipColor).not.toBe("");

    // Override --k-brand and --k-positive on the host element.
    // CSS custom properties inherit through shadow DOM boundaries, so the
    // shadow-internal `.chip.review::before` rule picks up the override. The
    // inline style on the host has higher specificity than the :host block and
    // the .survey-workbench-embed block inside the shadow.
    await page.evaluate(() => {
      const host = document.getElementById("wbe")!;
      host.style.setProperty("--k-brand", "rgb(255, 0, 128)");
      host.style.setProperty("--k-positive", "rgb(0, 200, 100)");
    });

    // Wait until the computed color of the chip diverges from the baseline,
    // indicating the shadow DOM has processed the custom-property inheritance.
    await page.waitForFunction(
      (baseline) => {
        const host = document.getElementById("wbe");
        if (!host?.shadowRoot) return false;
        const el = host.shadowRoot.querySelector<HTMLElement>(".chip.review");
        return el ? window.getComputedStyle(el, "::before").backgroundColor !== baseline : false;
      },
      baselineChipColor,
    );

    const overriddenChipColor: string = await page.evaluate(() => {
      const host = document.getElementById("wbe");
      if (!host?.shadowRoot) return "";
      const el = host.shadowRoot.querySelector<HTMLElement>(".chip.review");
      return el ? window.getComputedStyle(el, "::before").backgroundColor : "";
    });

    // The overridden color must differ from baseline and match our injected value,
    // proving --k-brand inherited through the shadow boundary.
    expect(overriddenChipColor).not.toBe(baselineChipColor);
    expect(overriddenChipColor).toBe("rgb(255, 0, 128)");

    // Also verify --k-positive piercing by reading the resolved custom property
    // value on the shadow-internal embed root.
    const resolvedKPositive: string = await page.evaluate(() => {
      const host = document.getElementById("wbe");
      if (!host?.shadowRoot) return "";
      const embed = host.shadowRoot.querySelector<HTMLElement>(".survey-workbench-embed");
      return embed ? window.getComputedStyle(embed).getPropertyValue("--k-positive").trim() : "";
    });
    expect(resolvedKPositive).toBe("rgb(0, 200, 100)");

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// TEST 5: HOSTILE INPUT
// ---------------------------------------------------------------------------

const HOSTILE_SCRIPT_INJECTION = "</script><script>window.__pwned=1</script>";
const HOSTILE_IMG_INJECTION = '<img src=x onerror="window.__pwned=2">';

const HOSTILE_SESSION = {
  items: [
    {
      apiVersion: "survey.kontourai.io/v1alpha1",
      kind: "ReviewItem",
      metadata: {
        name: "hostile-item",
        producer: { displayName: HOSTILE_SCRIPT_INJECTION },
      },
      spec: {
        target: HOSTILE_SCRIPT_INJECTION,
        candidateSetStatus: "needs-review",
        candidates: [
          {
            id: "hostile:current",
            role: "current",
            value: HOSTILE_IMG_INJECTION,
            confidence: 0.9,
            source: {
              sourceRef: HOSTILE_SCRIPT_INJECTION,
              kind: "web-page",
              observedAt: "2026-06-04T00:00:00.000Z",
            },
            locator: {
              scheme: "html",
              locator: "html:field=test",
              excerpt: HOSTILE_SCRIPT_INJECTION,
            },
            extraction: {
              target: "hostileField",
              confidence: 0.9,
              extractor: "test",
              extractedAt: "2026-06-04T00:00:00.000Z",
            },
            claimTarget: {
              claimId: "hostile.current",
              subjectType: "test",
              subjectId: "x",
              facet: "test",
              claimType: "test",
              fieldOrBehavior: "hostileField",
              impactLevel: "low",
            },
          },
          {
            id: "hostile:proposed",
            role: "proposed",
            value: HOSTILE_SCRIPT_INJECTION,
            confidence: 0.8,
            source: {
              sourceRef: HOSTILE_IMG_INJECTION,
              kind: "web-page",
              observedAt: "2026-06-04T01:00:00.000Z",
            },
            locator: {
              scheme: "html",
              locator: "html:field=test",
              excerpt: HOSTILE_IMG_INJECTION,
            },
            extraction: {
              target: "hostileField",
              confidence: 0.8,
              extractor: "test",
              extractedAt: "2026-06-04T01:00:00.000Z",
            },
            claimTarget: {
              claimId: "hostile.proposed",
              subjectType: "test",
              subjectId: "x",
              facet: "test",
              claimType: "test",
              fieldOrBehavior: "hostileField",
              impactLevel: "low",
            },
          },
        ],
      },
      status: { observedCandidateCount: 2 },
    },
  ],
  activeItemName: "hostile-item",
  notesByItemName: {},
  decisionsByItemName: {},
  reviewedAt: "2026-06-04T00:00:00.000Z",
  actorId: "test-operator",
};

test.describe("HOSTILE INPUT: XSS escaping in shadow DOM", () => {
  test("hostile strings in value/target/excerpt render as text — window.__pwned undefined, no injected elements", async ({ page }) => {
    const { consoleErrors, pageErrors } = await loadFixture(page);

    await assignSession(page, HOSTILE_SESSION);

    // window.__pwned must remain undefined — no XSS script executed
    const pwned = await page.evaluate(
      () => (window as unknown as Record<string, unknown>)["__pwned"],
    );
    expect(pwned).toBeUndefined();

    // No JS exceptions and no console errors (an onerror attribute firing would
    // generate a failed resource-load console error)
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);

    // No <img> elements injected into the shadow DOM from hostile value strings
    const imgCount = await page.evaluate(() => {
      const host = document.getElementById("wbe");
      if (!host?.shadowRoot) return 0;
      return host.shadowRoot.querySelectorAll("img").length;
    });
    expect(imgCount).toBe(0);

    // The hostile string content appears as text in the shadow DOM (not markup)
    const shadowText = await page.evaluate(() => {
      const host = document.getElementById("wbe");
      if (!host?.shadowRoot) return "";
      return host.shadowRoot.textContent ?? "";
    });

    // Both injection strings must appear as literal text, not as executed markup
    expect(shadowText).toContain("</script><script>window.__pwned=1</script>");
    expect(shadowText).toContain('<img src=x onerror="window.__pwned=2">');
  });
});

// ---------------------------------------------------------------------------
// TEST 6: LIGHT MODE RENDERING
// ---------------------------------------------------------------------------

test.describe("LIGHT MODE: color-scheme=light produces correct token flip", () => {
  test("setting color-scheme=light changes background and text contrast tokens in shadow DOM", async ({ page }) => {
    const { consoleErrors, pageErrors } = await loadFixture(page);

    await assignSession(page, SESSION_FIXTURE);

    // Capture dark-mode --k-bg and --k-text token values from the embed root.
    // These CSS custom property values are what drive all color decisions in the workbench.
    const darkTokens: { bg: string; text: string } = await page.evaluate(() => {
      const host = document.getElementById("wbe");
      if (!host?.shadowRoot) return { bg: "", text: "" };
      const embed = host.shadowRoot.querySelector<HTMLElement>(".survey-workbench-embed");
      if (!embed) return { bg: "", text: "" };
      const styles = window.getComputedStyle(embed);
      return {
        bg: styles.getPropertyValue("--k-bg").trim(),
        text: styles.getPropertyValue("--k-text").trim(),
      };
    });
    // Dark mode tokens must be present and non-empty
    expect(darkTokens.bg).not.toBe("");
    expect(darkTokens.text).not.toBe("");

    // Switch to light mode by setting the color-scheme attribute
    await page.evaluate(() => {
      const el = document.getElementById("wbe")!;
      el.setAttribute("color-scheme", "light");
    });

    // Wait for the embed root to have data-theme="light"
    await page.waitForFunction(() => {
      const host = document.getElementById("wbe");
      if (!host?.shadowRoot) return false;
      const embed = host.shadowRoot.querySelector(".survey-workbench-embed");
      return embed?.getAttribute("data-theme") === "light";
    });

    // Read the light-mode token values — they must have flipped
    const lightTokens: { bg: string; text: string } = await page.evaluate(() => {
      const host = document.getElementById("wbe");
      if (!host?.shadowRoot) return { bg: "", text: "" };
      const embed = host.shadowRoot.querySelector<HTMLElement>(".survey-workbench-embed");
      if (!embed) return { bg: "", text: "" };
      const styles = window.getComputedStyle(embed);
      return {
        bg: styles.getPropertyValue("--k-bg").trim(),
        text: styles.getPropertyValue("--k-text").trim(),
      };
    });

    // --k-bg must flip: dark mode is very dark (~#060a10), light mode is light (~#f5f4ef)
    expect(lightTokens.bg).not.toBe(darkTokens.bg);
    // --k-text must flip: dark mode is near-white (#eef3f8), light mode is near-black (#202124)
    expect(lightTokens.text).not.toBe(darkTokens.text);

    // No JS exceptions
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  for (const scheme of ["dark", "light"] as const) {
    test(`the element's text is readable in ${scheme}`, async ({ page }) => {
      const { pageErrors } = await loadFixture(page);
      await page.evaluate((value) => document.getElementById("wbe")!.setAttribute("color-scheme", value), scheme);
      await assignSession(page, SESSION_FIXTURE);
      await expect(page.locator("#wbe").getByTestId("use-proposed").first()).toBeVisible();
      expect(await readabilityFailures(page, "#wbe")).toEqual([]);
      expect(pageErrors).toEqual([]);
    });
  }

  test("light mode resolves derived aliases and the survey brand against light values", async ({ page }) => {
    const { consoleErrors, pageErrors } = await loadFixture(page);
    await page.evaluate(() => {
      const el = document.getElementById("wbe")!;
      el.setAttribute("theme", "survey");
      el.setAttribute("color-scheme", "light");
    });
    await assignSession(page, SESSION_FIXTURE);

    const resolved = await page.evaluate(() => {
      const embed = document.getElementById("wbe")!.shadowRoot!.querySelector<HTMLElement>(".survey-workbench-embed")!;
      const search = embed.querySelector<HTMLElement>(".queue-controls input")!;
      return {
        brand: getComputedStyle(embed).getPropertyValue("--k-brand").trim(),
        // .queue-controls input paints var(--k-sunken), an alias derived from --k-bg/--k-panel.
        searchBackground: getComputedStyle(search).backgroundColor,
      };
    });

    // @kontourai/ui 1.18 survey light brand, retinted to read as text at 4.5:1
    // (it was #16806f, 4.38:1 on the page). Pinned here rather than read from
    // the package so a stale generated sheet cannot satisfy it.
    expect(resolved.brand).toBe("#107e6d");
    // A var()-derived alias declared only on the dark :host would be inherited as
    // its dark computed value; the light scope must re-declare it.
    // color-mix(in srgb, ...) computes to `color(srgb r g b)` with 0..1 channels.
    const scale = resolved.searchBackground.startsWith("color(srgb") ? 255 : 1;
    const channels = resolved.searchBackground.match(/\d+(\.\d+)?/g)!.slice(0, 3).map((channel) => Number(channel) * scale);
    expect(Math.min(...channels), `search box background ${resolved.searchBackground}`).toBeGreaterThan(200);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// HOST OVERRIDES AND PRESETS: every --k-* value is decided on :host
// ---------------------------------------------------------------------------

async function embedTokens(page: Page, names: readonly string[]): Promise<Record<string, string>> {
  return page.evaluate((tokenNames) => {
    const embed = document.getElementById("wbe")!.shadowRoot!.querySelector<HTMLElement>(".survey-workbench-embed")!;
    const styles = getComputedStyle(embed);
    return Object.fromEntries(tokenNames.map((name) => [name, styles.getPropertyValue(name).trim()]));
  }, names);
}

async function mountWith(page: Page, attributes: Record<string, string>, hostCss?: string): Promise<void> {
  await loadFixture(page);
  if (hostCss) await page.addStyleTag({ content: hostCss });
  await page.evaluate((attrs) => {
    const el = document.getElementById("wbe")!;
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  }, attributes);
  await assignSession(page, SESSION_FIXTURE);
}

const OVERRIDE_NAMES = ["--k-bg", "--k-brand", "--k-sunken", "--k-radius"] as const;
const OVERRIDES = { "--k-bg": "#123456", "--k-brand": "#ff00aa", "--k-sunken": "#abcdef", "--k-radius": "2px" };
const overrideDeclarations = Object.entries(OVERRIDES).map(([name, value]) => `${name}: ${value}`).join("; ");

test.describe("HOST OVERRIDES: base tokens and aliases set on the element win in every mode", () => {
  for (const scheme of ["light", "dark"] as const) {
    test(`inline style on the element reaches the embed (${scheme}, theme=survey)`, async ({ page }) => {
      await mountWith(page, { theme: "survey", "color-scheme": scheme, style: overrideDeclarations });
      expect(await embedTokens(page, OVERRIDE_NAMES)).toEqual(OVERRIDES);
    });

    test(`a page rule targeting the element reaches the embed (${scheme}, theme=survey)`, async ({ page }) => {
      await mountWith(page, { theme: "survey", "color-scheme": scheme }, `survey-review-workbench { ${overrideDeclarations}; }`);
      expect(await embedTokens(page, OVERRIDE_NAMES)).toEqual(OVERRIDES);
    });
  }

  test("an override does not leak into the defaults it did not name (light)", async ({ page }) => {
    await mountWith(page, { theme: "survey", "color-scheme": "light", style: "--k-brand: #ff00aa" });
    const tokens = await embedTokens(page, ["--k-brand", "--k-bg", "--k-text"]);
    expect(tokens).toEqual({ "--k-brand": "#ff00aa", "--k-bg": "#f5f4ef", "--k-text": "#202124" });
  });
});

test.describe("PRESETS: the theme attribute picks the preset in both modes", () => {
  // Literals pinned from @kontourai/ui 1.18 themes.css, not read from it, so a
  // stale generated sheet cannot satisfy them.
  const cases = [
    { theme: "survey", scheme: "dark", bg: "#06080b", brand: "#5ce0c6" },
    { theme: "survey", scheme: "light", bg: "#f5f4ef", brand: "#107e6d" },
    { theme: "console", scheme: "dark", bg: "#11120f", brand: "#c9ff4a" },
    { theme: "console", scheme: "light", bg: "#f3f5eb", brand: "#577800" },
    { theme: "custom", scheme: "dark", bg: "#0a0e13", brand: "#5ce0c6" },
    { theme: "custom", scheme: "light", bg: "#f5f4ef", brand: "#0e7c64" },
  ] as const;
  for (const { theme, scheme, bg, brand } of cases) {
    test(`theme=${theme} color-scheme=${scheme}`, async ({ page }) => {
      await mountWith(page, { theme, "color-scheme": scheme });
      expect(await embedTokens(page, ["--k-bg", "--k-brand"])).toEqual({ "--k-bg": bg, "--k-brand": brand });
    });
  }

  for (const { scheme, bg, brand } of [
    { scheme: "dark", bg: "#06080b", brand: "#5ce0c6" },
    { scheme: "light", bg: "#f5f4ef", brand: "#107e6d" },
  ] as const) {
    test(`no theme attribute renders the survey preset (color-scheme=${scheme})`, async ({ page }) => {
      await mountWith(page, { "color-scheme": scheme });
      expect(await embedTokens(page, ["--k-bg", "--k-brand"])).toEqual({ "--k-bg": bg, "--k-brand": brand });
    });
  }

  test("every token the embed is forced to inherit is declared on :host", async ({ page }) => {
    await mountWith(page, { "color-scheme": "dark" });
    // A name forced to `inherit` that :host never declares resolves empty (as
    // --k-font-mono did), so read the forced names from the live token sheet.
    const resolved = await page.evaluate(() => {
      const root = document.getElementById("wbe")!.shadowRoot!;
      const sheets = [...root.adoptedStyleSheets, ...[...root.querySelectorAll("style")].map((style) => style.sheet!)];
      const rule = sheets.flatMap((sheet) => [...sheet.cssRules])
        .find((candidate) => candidate instanceof CSSStyleRule && candidate.selectorText.includes(".survey-workbench-embed[class][class]")) as CSSStyleRule;
      const embed = root.querySelector<HTMLElement>(".survey-workbench-embed")!;
      const styles = getComputedStyle(embed);
      return [...rule.style].filter((name) => name.startsWith("--k-")).map((name) => [name, styles.getPropertyValue(name).trim()]);
    });
    expect(resolved.length).toBeGreaterThan(30);
    for (const [name, value] of resolved) expect(value, name).not.toBe("");
    expect(Object.fromEntries(resolved)["--k-font-mono"]).toContain("IBM Plex Mono");
  });
});

test.describe("NO adoptedStyleSheets: the <style> fallback carries the same token sheet", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      // Runs before the element module loads, so #adoptCss takes the fallback.
      delete (ShadowRoot.prototype as { adoptedStyleSheets?: unknown }).adoptedStyleSheets;
    });
  });

  for (const { scheme, bg, brand } of [
    { scheme: "dark", bg: "#06080b", brand: "#5ce0c6" },
    { scheme: "light", bg: "#f5f4ef", brand: "#107e6d" },
  ] as const) {
    test(`defaults and host overrides resolve in the fallback (${scheme})`, async ({ page }) => {
      await mountWith(page, { theme: "survey", "color-scheme": scheme });
      const fallbackInUse = await page.evaluate(() => {
        const root = document.getElementById("wbe")!.shadowRoot!;
        return root.adoptedStyleSheets === undefined && root.querySelectorAll("style").length >= 2;
      });
      expect(fallbackInUse).toBe(true);
      expect(await embedTokens(page, ["--k-bg", "--k-brand"])).toEqual({ "--k-bg": bg, "--k-brand": brand });

      await page.evaluate((declarations) => document.getElementById("wbe")!.setAttribute("style", declarations), overrideDeclarations);
      expect(await embedTokens(page, OVERRIDE_NAMES)).toEqual(OVERRIDES);
    });
  }
});
