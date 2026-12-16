/**
 * The hosted review card (`@kontourai/survey/review-card`) in a real browser:
 * framed the way a signed-in host must frame it (srcdoc, sandbox
 * "allow-scripts", so the frame's origin is opaque), at a 280px width. The
 * card's own hashed script runs under its CSP, injected script does not, a
 * click posts an intent the host-side parser accepts, and the card shows
 * feedback before and after the host's confirmation reply.
 */
import { expect, test, type Frame, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  HOSTED_REVIEW_CARD_SANDBOX,
  createHostedReviewReply,
  parseHostedReviewRequest,
  renderHostedReviewCard,
} from "../../src/review-card/hosted-review-card.js";
import type { ReviewItem } from "../../src/review-resource.js";

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const BINDING = "6f1c2a4e-8b3d-4f7a-9c21-0d5e6b7a8c9f";

function exampleItem(): ReviewItem {
  const file = JSON.parse(readFileSync(`${REPO_ROOT}/example-data/mcp-review-session.json`, "utf8")) as { snapshot: { items: ReviewItem[] } };
  return file.snapshot.items[0]!;
}

interface Received { readonly data: unknown; readonly origin: string; readonly fromCard: boolean }

/** A minimal host page: frames the card and records every message with its origin and source. */
async function hostCard(page: Page, html: string): Promise<Frame> {
  await page.setContent(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}iframe{border:0;width:100%;height:640px;display:block}</style></head><body></body></html>`);
  await page.evaluate(({ srcdoc, sandbox }) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", sandbox);
    frame.setAttribute("title", "Survey review card");
    frame.srcdoc = srcdoc;
    const received: Array<{ data: unknown; origin: string; fromCard: boolean }> = [];
    (window as unknown as { __received: typeof received }).__received = received;
    window.addEventListener("message", (event) => {
      received.push({ data: event.data, origin: event.origin, fromCard: event.source === frame.contentWindow });
    });
    document.body.appendChild(frame);
  }, { srcdoc: html, sandbox: HOSTED_REVIEW_CARD_SANDBOX });
  const handle = await page.waitForSelector("iframe");
  const frame = (await handle.contentFrame())!;
  await frame.waitForSelector("#survey-hosted-review");
  return frame;
}

const received = (page: Page) => page.evaluate(() => (window as unknown as { __received: Received[] }).__received);

/** Posts a host reply into the card, as the host page would. */
async function reply(page: Page, message: unknown): Promise<void> {
  await page.evaluate((data) => document.querySelector("iframe")!.contentWindow!.postMessage(data, "*"), message);
}

test.describe("hosted review card", () => {
  test.use({ viewport: { width: 280, height: 720 } });

  test("posts a parseable intent from a sandboxed frame and shows feedback before and after confirmation", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
    page.on("pageerror", (error) => errors.push(error.message));

    const item = exampleItem();
    const allowedDecisions = ["accept", "hold"] as const;
    const card = await hostCard(page, renderHostedReviewCard({ item, binding: BINDING, allowedDecisions }));

    const accept = card.getByRole("button", { name: "Accept proposed value" });
    const hold = card.getByRole("button", { name: "Keep current value" });
    await expect(card.getByRole("heading", { level: 1 })).toHaveText("Review Hours");
    await expect(accept).toBeVisible();
    await expect(hold).toBeVisible();
    await expect(card.locator(".card-grid")).toContainText("Weekdays 9am-5pm");
    await expect(card.locator(".card-grid")).toContainText("Weekdays 8am-6pm");
    await expect(card.locator("body")).not.toContainText(/confidence|%/);
    // 280px: no horizontal scroll, and the buttons are comfortably tappable.
    expect(await card.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect((await accept.boundingBox())!.height).toBeGreaterThanOrEqual(40);

    // The CSP lets the card's own hashed stylesheet apply.
    expect(await card.evaluate(() => getComputedStyle(document.querySelector(".card")!).borderTopLeftRadius)).toBe("9px");
    // The CSP lets the card's own script run (the buttons are live) but no injected script.
    expect(await card.evaluate(() => {
      const script = document.createElement("script");
      script.textContent = "window.__injected = 1";
      document.body.appendChild(script);
      return (window as unknown as { __injected?: number }).__injected;
    })).toBeUndefined();

    await accept.click();
    await expect(card.getByRole("status")).toHaveText(/You chose Accept proposed value\. Confirm it outside this card; nothing is saved until you do\./);
    await expect(accept).toBeDisabled();
    await expect(hold).toBeDisabled();
    await expect.poll(async () => (await received(page)).length).toBe(1);
    const [first] = await received(page);
    expect(first!.fromCard).toBe(true);
    expect(first!.origin).toBe("null");
    expect(parseHostedReviewRequest(first!.data, { item, binding: BINDING, allowedDecisions })).toEqual({ decision: "accept", itemName: item.metadata.name });

    // A reply for some other request id is ignored.
    await reply(page, { jsonrpc: "2.0", id: 999, result: { content: [{ type: "text", text: "Saved." }], isError: false } });
    await expect(card.getByRole("status")).toHaveText(/Confirm it outside this card/);

    // The person cancels in the host: the card says so and re-enables.
    await reply(page, createHostedReviewReply(first!.data, { recorded: false, message: "You cancelled." }));
    await expect(card.getByRole("status")).toHaveText("Not saved. You cancelled.");
    await expect(accept).toBeEnabled();
    await expect(hold).toBeEnabled();

    await hold.click();
    await expect.poll(async () => (await received(page)).length).toBe(2);
    const second = (await received(page))[1]!;
    expect(parseHostedReviewRequest(second.data, { item, binding: BINDING, allowedDecisions })).toEqual({ decision: "hold", itemName: item.metadata.name });
    expect((second.data as { id: number }).id).toBe(2);
    await reply(page, createHostedReviewReply(second.data, { recorded: true, message: "Saved: the current value stays." }));
    await expect(card.getByRole("status")).toHaveText("Saved: the current value stays.");
    await expect(accept).toBeDisabled();
    await expect(hold).toBeDisabled();

    expect(errors.filter((text) => !/Content Security Policy|Content-Security-Policy/.test(text))).toEqual([]);
  });

  test("is inert when opened outside a host frame", async ({ page }) => {
    await page.setContent(renderHostedReviewCard({ item: exampleItem(), binding: BINDING, allowedDecisions: ["accept"] }));
    await expect(page.getByRole("button", { name: "Accept proposed value" })).toBeDisabled();
    await expect(page.getByRole("status")).toHaveText("Open this card inside the page that hosts it to decide.");
  });
});
