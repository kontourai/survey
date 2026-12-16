/**
 * `@kontourai/survey/review-card`: the hosted review card a signed-in host
 * embeds for one unresolved item, and the strict parser for the decision
 * intent it posts. The card writes nothing; these tests hold the rendering
 * (escaped, blind, CSP-locked, intent-only) and the parser (exact shape,
 * bound, allowed decision, nothing trusted from the request).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  HOSTED_REVIEW_CARD_SANDBOX,
  HOSTED_REVIEW_REQUEST_TOOL,
  createHostedReviewReply,
  hostedReviewDecisionsFor,
  parseHostedReviewRequest,
  renderHostedReviewCard,
  type HostedReviewDecision,
} from "../src/review-card/hosted-review-card.js";
import type { ReviewItem } from "../src/review-resource.js";

const BINDING = "6f1c2a4e-8b3d-4f7a-9c21-0d5e6b7a8c9f";
const OTHER_BINDING = "0b8e7d6c-5a4f-4e3d-8c2b-1a0f9e8d7c6b";

async function exampleItem(): Promise<ReviewItem> {
  const file = JSON.parse(await readFile("example-data/mcp-review-session.json", "utf8")) as { snapshot: { items: ReviewItem[] } };
  return structuredClone(file.snapshot.items[0]!);
}

function withProposedRival(item: ReviewItem): ReviewItem {
  const proposed = item.spec.candidates.find((candidate) => candidate.role === "proposed")!;
  return { ...item, spec: { ...item.spec, candidateSetStatus: "conflict", candidates: [...item.spec.candidates, { ...proposed, id: `${proposed.id}:rival`, value: "Weekdays 7am-7pm" }] } };
}

function withoutCurrent(item: ReviewItem): ReviewItem {
  return { ...item, spec: { ...item.spec, candidates: item.spec.candidates.filter((candidate) => candidate.role !== "current") } };
}

function request(itemName: string, decision: string, binding = BINDING, id: unknown = 1): Record<string, unknown> {
  return { jsonrpc: "2.0", id, method: "tools/call", params: { name: HOSTED_REVIEW_REQUEST_TOOL, arguments: { binding, itemName, decision } } };
}

function cspHash(text: string): string {
  return `'sha256-${createHash("sha256").update(text, "utf8").digest("base64")}'`;
}

describe("hostedReviewDecisionsFor", () => {
  it("offers accept only for a single proposed value and hold only with a current value", async () => {
    const item = await exampleItem();
    assert.deepEqual(hostedReviewDecisionsFor(item), ["accept", "hold"]);
    assert.deepEqual(hostedReviewDecisionsFor(withProposedRival(item)), ["hold"]);
    assert.deepEqual(hostedReviewDecisionsFor(withoutCurrent(item)), ["accept"]);
    assert.deepEqual(hostedReviewDecisionsFor(withoutCurrent(withProposedRival(item))), []);
  });

  it("offers nothing for a resolved item", async () => {
    const item = await exampleItem();
    assert.deepEqual(hostedReviewDecisionsFor({ ...item, spec: { ...item.spec, candidateSetStatus: "resolved" } }), []);
    assert.deepEqual(hostedReviewDecisionsFor({ ...item, spec: { ...item.spec, candidateSetStatus: "rejected" } }), []);
    assert.deepEqual(hostedReviewDecisionsFor({ ...item, status: { reviewDecisionName: "decision-1" } }), []);
  });
});

describe("renderHostedReviewCard", () => {
  it("renders one item with intent-only accept and hold controls under a hash-locked CSP", async () => {
    const item = await exampleItem();
    const html = renderHostedReviewCard({ item, binding: BINDING, allowedDecisions: ["accept", "hold"] });

    assert.match(html, /^<!doctype html>/);
    assert.match(html, /Weekdays 9am-5pm/);
    assert.match(html, /Weekdays 8am-6pm/);
    assert.match(html, /<h1 id="survey-hosted-review-title">Review Hours<\/h1>/);
    assert.match(html, new RegExp(`data-binding="${BINDING}"`));
    assert.match(html, /data-item-name="public-directory-hours"/);
    assert.match(html, /<button type="button" class="btn btn-accept" data-decision="accept"[^>]*>Accept proposed value<\/button>/);
    assert.match(html, /<button type="button" class="btn btn-hold" data-decision="hold"[^>]*>Keep current value<\/button>/);
    assert.match(html, /role="status" aria-live="polite"/);
    assert.match(html, /Nothing is saved until you confirm there\./);
    assert.ok(html.includes(`"${HOSTED_REVIEW_REQUEST_TOOL}"`));
    // Intents only: the card never names the decision writer, and never takes a note.
    assert.doesNotMatch(html, /survey_review_decide/);
    assert.doesNotMatch(html, /<textarea|<form|<input/);
    assert.equal(HOSTED_REVIEW_CARD_SANDBOX, "allow-scripts");

    const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(html)?.[1];
    assert.ok(csp, "card declares a CSP");
    const script = /<script>([\s\S]*)<\/script>/.exec(html)![1]!;
    const style = /<style>([\s\S]*?)<\/style>/.exec(html)![1]!;
    const policy = csp.replaceAll("&#39;", "'");
    assert.match(policy, /default-src 'none'/);
    assert.match(policy, /connect-src 'none'/);
    assert.match(policy, /form-action 'none'/);
    assert.match(policy, /base-uri 'none'/);
    assert.ok(policy.includes(`script-src ${cspHash(script)}`), "script-src pins the card script's hash");
    assert.ok(policy.includes(`style-src ${cspHash(style)}`), "style-src pins the card stylesheet's hash");
    assert.doesNotMatch(policy, /unsafe-inline|unsafe-eval|\*/);
    // The script is a constant: no per-item data reaches a script context.
    const other = renderHostedReviewCard({ item: withoutCurrent(item), binding: OTHER_BINDING, title: "Other", allowedDecisions: ["accept"] });
    assert.equal(/<script>([\s\S]*)<\/script>/.exec(other)![1], script);
    assert.equal(/Content-Security-Policy" content="([^"]+)"/.exec(other)![1], csp);
  });

  it("fetches nothing and keeps a blind presentation", async () => {
    const item = await exampleItem();
    const html = renderHostedReviewCard({ item, binding: BINDING, allowedDecisions: ["accept", "hold"] });
    assert.doesNotMatch(html, /<link|<img|<iframe|<object|<embed|@import|url\(|\bsrc=|\bhref=/i);
    assert.doesNotMatch(html, /confidence|91%|\bverif/i);
    assert.doesNotMatch(html, new RegExp(item.spec.rationale!));
  });

  it("escapes hostile labels, values, quotes, and the title", async () => {
    const item = await exampleItem();
    const hostile = "</script><script>window.__pwned=1</script>\"'<img src=x onerror=alert(1)>";
    const hostileItem: ReviewItem = {
      ...item,
      metadata: { ...item.metadata, name: `item"'<>&` },
      spec: {
        ...item.spec,
        target: hostile,
        candidates: item.spec.candidates.map((candidate) => ({
          ...candidate,
          value: hostile,
          source: { ...candidate.source, sourceRef: hostile },
          locator: { ...candidate.locator!, excerpt: hostile },
        })),
      },
    };
    const html = renderHostedReviewCard({ item: hostileItem, binding: BINDING, title: hostile, allowedDecisions: ["accept", "hold"] });
    const body = html.slice(html.indexOf("<body>"), html.lastIndexOf("<script>"));
    assert.doesNotMatch(body, /<script|<img|onerror=alert\(1\)>/);
    assert.ok(body.includes("&lt;/script&gt;&lt;script&gt;window.__pwned=1&lt;/script&gt;&quot;&#39;&lt;img src=x onerror=alert(1)&gt;"));
    assert.match(body, /data-item-name="item&quot;&#39;&lt;&gt;&amp;"/);
    assert.equal(html.match(/<script>/g)?.length, 1);
  });

  it("drops control and bidi-formatting characters so a value cannot reorder what the reviewer reads", async () => {
    const item = await exampleItem();
    const spoof = "Weekdays \u202e6pm-8am\u202c\u200f\u0007";
    const html = renderHostedReviewCard({
      item: { ...item, spec: { ...item.spec, candidates: item.spec.candidates.map((candidate) => candidate.role === "proposed" ? { ...candidate, value: spoof } : candidate) } },
      binding: BINDING,
      allowedDecisions: ["accept"],
    });
    assert.ok(html.includes("Weekdays 6pm-8am"));
    assert.doesNotMatch(html, /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u0080-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u206f]/);
  });

  it("offers only the allowed decisions the item supports, in a fixed order", async () => {
    const item = await exampleItem();
    const holdOnly = renderHostedReviewCard({ item, binding: BINDING, allowedDecisions: ["hold"] });
    assert.doesNotMatch(holdOnly, /data-decision="accept"/);
    assert.match(holdOnly, /data-decision="hold"/);
    const reordered = renderHostedReviewCard({ item, binding: BINDING, allowedDecisions: ["hold", "accept"] });
    assert.ok(reordered.indexOf('data-decision="accept"') < reordered.indexOf('data-decision="hold"'));

    const conflict = renderHostedReviewCard({ item: withProposedRival(item), binding: BINDING, allowedDecisions: ["hold"] });
    assert.match(conflict, /Proposed value 1 of 2/);
    assert.match(conflict, /Proposed value 2 of 2/);
    assert.match(conflict, /This card can only keep the current value/);
    assert.doesNotMatch(conflict, /data-decision="accept"|data-candidate-id/);
  });

  it("refuses an unsafe binding, a resolved item, and decisions the item cannot support", async () => {
    const item = await exampleItem();
    const render = (overrides: Record<string, unknown>) => () => renderHostedReviewCard({ item, binding: BINDING, allowedDecisions: ["accept"], ...overrides } as never);
    for (const binding of ["", "not-a-uuid", BINDING.toUpperCase(), "00000000-0000-0000-0000-000000000000", "6f1c2a4e-8b3d-1f7a-9c21-0d5e6b7a8c9f", `${BINDING} `, "Bearer abc.def.ghi", 42]) {
      assert.throws(render({ binding }), TypeError, `binding ${String(binding)}`);
    }
    assert.throws(render({ allowedDecisions: [] }), /at least one/);
    assert.throws(render({ allowedDecisions: ["reject"] }), /Unknown hosted review decision/);
    assert.throws(render({ allowedDecisions: ["select"] }), /Unknown hosted review decision/);
    assert.throws(render({ allowedDecisions: ["accept", "accept"] }), /Duplicate/);
    assert.throws(render({ allowedDecisions: "accept" }), /at least one/);
    assert.throws(render({ item: withProposedRival(item) }), /accept needs exactly one proposed value/);
    assert.throws(render({ item: withoutCurrent(item), allowedDecisions: ["hold"] }), /hold needs exactly one current value/);
    assert.throws(render({ item: { ...item, spec: { ...item.spec, candidateSetStatus: "resolved" } } }), /already resolved/);
    assert.throws(render({ item: { ...item, status: { reviewDecisionName: "d" } } }), /already resolved/);
    assert.throws(render({ item: { kind: "ReviewDecision" } }), /requires a ReviewItem/);
    assert.throws(render({ title: 7 }), /title must be a string/);
  });
});

describe("parseHostedReviewRequest", () => {
  const allowed: readonly HostedReviewDecision[] = ["accept", "hold"];

  it("returns only the decision and item name for the exact card intent", async () => {
    const item = await exampleItem();
    const expected = { item, binding: BINDING, allowedDecisions: allowed };
    assert.deepEqual(parseHostedReviewRequest(request(item.metadata.name, "accept"), expected), { decision: "accept", itemName: item.metadata.name });
    assert.deepEqual(parseHostedReviewRequest(request(item.metadata.name, "hold", BINDING, 9007199254740991), expected), { decision: "hold", itemName: item.metadata.name });
    // A structured-clone copy (what postMessage delivers) parses the same.
    assert.deepEqual(parseHostedReviewRequest(structuredClone(request(item.metadata.name, "hold")), expected), { decision: "hold", itemName: item.metadata.name });
  });

  it("rejects malformed messages", async () => {
    const item = await exampleItem();
    const expected = { item, binding: BINDING, allowedDecisions: allowed };
    const name = item.metadata.name;
    const good = request(name, "accept");
    const params = good.params as Record<string, unknown>;
    const args = params.arguments as Record<string, unknown>;
    const malformed: unknown[] = [
      undefined, null, "accept", 1, true, [], [good], JSON.stringify(good),
      { ...good, jsonrpc: "1.0" },
      { ...good, jsonrpc: undefined },
      { ...good, method: "tools/list" },
      { ...good, method: "notifications/message" },
      ...[0, -1, 1.5, "1", null, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53].map((id) => ({ ...good, id })),
      (({ id: _id, ...rest }) => rest)(good),
      { ...good, params: null },
      { ...good, params: [] },
      { ...good, params: { ...params, arguments: null } },
      { ...good, params: { ...params, arguments: [name, "accept"] } },
      { ...good, params: { ...params, arguments: { ...args, decision: undefined } } },
      { ...good, params: { ...params, arguments: { binding: BINDING, itemName: name } } },
      { ...good, params: { ...params, arguments: { ...args, decision: ["accept"] } } },
      { ...good, params: { ...params, arguments: { ...args, decision: "ACCEPT" } } },
      { ...good, params: { ...params, arguments: { ...args, decision: " accept" } } },
    ];
    for (const data of malformed) assert.equal(parseHostedReviewRequest(data, expected), null, JSON.stringify(data) ?? String(data));
  });

  it("rejects spoofed and over-reaching intents: extra fields, identities, other tools, other cards", async () => {
    const item = await exampleItem();
    const expected = { item, binding: BINDING, allowedDecisions: allowed };
    const name = item.metadata.name;
    const good = request(name, "accept");
    const params = good.params as Record<string, unknown>;
    const args = params.arguments as Record<string, unknown>;
    const spoofed: unknown[] = [
      // Extra fields at every level, including identity, actor, URL, ids, and notes.
      { ...good, actor: "admin" },
      { ...good, _meta: { user: "admin" } },
      { ...good, params: { ...params, _meta: { "io.modelcontextprotocol/ui": {} } } },
      ...[
        { actorId: "admin" }, { actor: { id: "admin" } }, { reviewerKind: "human" }, { userId: "u-1" }, { email: "a@example.test" },
        { url: "https://evil.test" }, { origin: "https://app.example.test" }, { candidateId: "public-directory-hours:candidate:proposed" },
        { sessionId: "s" }, { version: 3 }, { note: "looks right" }, { reason: "x" }, { token: BINDING }, { editedValue: "x" },
      ].map((extra) => ({ ...good, params: { ...params, arguments: { ...args, ...extra } } })),
      // The decision writer's tool, any other tool, and the intent with a different tool name.
      { ...good, params: { ...params, name: "survey_review_decide" } },
      { ...good, params: { ...params, name: "survey_review_request_decision " } },
      { ...good, params: { ...params, name: "SURVEY_REVIEW_REQUEST_DECISION" } },
      // Another card's binding, another item, a decision the host did not allow or the card never offers.
      request(name, "accept", OTHER_BINDING),
      request(name, "accept", BINDING.toUpperCase()),
      request("public-directory-phone", "accept"),
      request(`${name} `, "accept"),
      request(name, "reject"),
      request(name, "select"),
      request(name, "could-not-confirm"),
      request(name, "keep-current"),
      request(name, "accept-proposed"),
    ];
    for (const data of spoofed) assert.equal(parseHostedReviewRequest(data, expected), null, JSON.stringify(data));

    assert.equal(parseHostedReviewRequest(request(name, "accept"), { ...expected, allowedDecisions: ["hold"] }), null);
    assert.equal(parseHostedReviewRequest(request(name, "accept"), { ...expected, item: withProposedRival(item), allowedDecisions: ["hold"] }), null);
  });

  it("rejects objects that are not plain data: prototypes, accessors, symbols, and smuggled __proto__", async () => {
    const item = await exampleItem();
    const expected = { item, binding: BINDING, allowedDecisions: allowed };
    const name = item.metadata.name;
    class Message { jsonrpc = "2.0"; id = 1; method = "tools/call"; params = request(name, "accept").params; }
    const withGetter = request(name, "accept");
    let reads = 0;
    Object.defineProperty(withGetter, "method", { enumerable: true, get: () => { reads += 1; return "tools/call"; } });
    const withSymbol = { ...request(name, "accept"), [Symbol("actor")]: "admin" };
    const hidden = request(name, "accept");
    Object.defineProperty(hidden, "actor", { enumerable: false, value: "admin" });
    const smuggled = JSON.parse(`{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"${HOSTED_REVIEW_REQUEST_TOOL}","arguments":{"binding":"${BINDING}","itemName":"${name}","decision":"accept","__proto__":{"actor":"admin"}}}}`);
    const inherited = Object.assign(Object.create({ actor: "admin" }), request(name, "accept"));

    for (const data of [new Message(), withGetter, withSymbol, hidden, smuggled, inherited]) {
      assert.equal(parseHostedReviewRequest(data, expected), null);
    }
    assert.equal(reads, 0, "the parser never invokes an accessor");
    // A null-prototype copy of the exact shape is plain data.
    const nullProto = Object.assign(Object.create(null), request(name, "hold"));
    nullProto.params = Object.assign(Object.create(null), nullProto.params);
    assert.deepEqual(parseHostedReviewRequest(nullProto, expected), { decision: "hold", itemName: name });
  });

  it("throws on an invalid expectation instead of silently accepting", async () => {
    const item = await exampleItem();
    assert.throws(() => parseHostedReviewRequest(request(item.metadata.name, "accept"), { item, binding: "nope", allowedDecisions: allowed }), TypeError);
    assert.throws(() => parseHostedReviewRequest(request(item.metadata.name, "accept"), { item: withProposedRival(item), binding: BINDING, allowedDecisions: ["accept"] }), TypeError);
    assert.throws(() => parseHostedReviewRequest(request(item.metadata.name, "accept"), undefined as never), TypeError);
  });
});

describe("createHostedReviewReply", () => {
  it("answers the accepted request's id; only a recorded outcome is not an error", async () => {
    const item = await exampleItem();
    const data = request(item.metadata.name, "accept", BINDING, 7);
    assert.deepEqual(createHostedReviewReply(data, { recorded: true, message: "Saved." }), {
      jsonrpc: "2.0", id: 7, result: { content: [{ type: "text", text: "Saved." }], isError: false },
    });
    assert.equal(createHostedReviewReply(data, { recorded: false, message: "Cancelled. Nothing was saved." }).result.isError, true);
    assert.equal(createHostedReviewReply(data, { recorded: false, message: "x".repeat(500) }).result.content[0].text.length, 280);
    assert.throws(() => createHostedReviewReply({ ...data, id: "7" }, { recorded: true, message: "Saved." }), TypeError);
    assert.throws(() => createHostedReviewReply(data, { recorded: "yes", message: "Saved." } as never), TypeError);
    assert.throws(() => createHostedReviewReply(data, { recorded: true, message: " " }), TypeError);
  });
});

describe("@kontourai/survey/review-card is browser-safe", () => {
  it("resolves through the package export map", async () => {
    // A variable specifier: resolved by Node's export map at run time, not by tsc before dist exists.
    const specifier = "@kontourai/survey/review-card";
    const viaPackage = await import(specifier) as Record<string, unknown>;
    assert.equal(viaPackage.HOSTED_REVIEW_REQUEST_TOOL, "survey_review_request_decision");
    for (const name of ["renderHostedReviewCard", "parseHostedReviewRequest", "hostedReviewDecisionsFor", "createHostedReviewReply"]) {
      assert.equal(typeof viaPackage[name], "function", name);
    }
  });

  it("imports no Node built-in, MCP runtime, or third-party package anywhere in its module graph", async () => {
    const entry = resolve(dirname(fileURLToPath(import.meta.url)), "../src/review-card/hosted-review-card.js");
    const seen = new Set<string>();
    const pending = [entry];
    while (pending.length > 0) {
      const file = pending.pop()!;
      if (seen.has(file)) continue;
      seen.add(file);
      const source = await readFile(file, "utf8");
      assert.doesNotMatch(source, /\brequire\(|\bprocess\.|\bBuffer\b|import\.meta\.url/, file);
      const specifiers = [
        ...source.matchAll(/^\s*(?:import|export)\s[^;]*?\bfrom\s*["']([^"']+)["']/gm),
        ...source.matchAll(/^\s*import\s*["']([^"']+)["']/gm),
      ].map((match) => match[1]!);
      for (const specifier of specifiers) {
        assert.ok(specifier.startsWith("./") || specifier.startsWith("../"), `${file} imports ${specifier}`);
        pending.push(resolve(dirname(file), specifier));
      }
      assert.doesNotMatch(source, /import\(/, `${file} has a dynamic import`);
    }
    assert.ok(seen.size >= 3, `walked ${seen.size} modules`);
  });
});
