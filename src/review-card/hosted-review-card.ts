/**
 * `@kontourai/survey/review-card`: a review card a signed-in host (such as a
 * product's admin chat) embeds for one unresolved review item, and the strict
 * parser for the decision request the card posts back.
 *
 * The card is an intent surface only. Its buttons post an MCP Apps style
 * `tools/call` message naming {@link HOSTED_REVIEW_REQUEST_TOOL}; nothing in
 * this module writes, authorizes, authenticates, or forwards anything. The
 * host checks the message's frame, asks the signed-in person to confirm
 * outside the card, authorizes them, re-checks the item against its current
 * server version, and records the decision through its own writer.
 *
 * Browser-safe and framework-neutral: no Node, MCP, or network dependencies.
 */
import type { ReviewItem } from "../review-resource.js";
import { sha256Hex } from "../sha256.js";
import {
  buildReviewItemPresentation,
  excludedProposalsSentence,
  excludedProposalsUnreadableSentence,
} from "../review-workbench/review-presentation.js";
import {
  REVIEW_CARD_BASE_CSS,
  REVIEW_CARD_TOKENS_CSS,
  candidatePanelHtml,
  escapeHtml,
  stripUnsafeTextChars,
} from "./review-card-html.js";

/**
 * The tool name the card's `tools/call` intent carries. Deliberately distinct
 * from `survey_review_decide`: a host must never forward the intent to a
 * decision writer as-is, and the standalone `survey-review-mcp` server does not
 * register it.
 */
export const HOSTED_REVIEW_REQUEST_TOOL = "survey_review_request_decision";

/**
 * The iframe `sandbox` value a host should give the card: scripts run, but the
 * frame gets an opaque origin and cannot navigate, open windows, submit forms,
 * or reach the host's storage.
 */
export const HOSTED_REVIEW_CARD_SANDBOX = "allow-scripts";

/** The decisions a hosted card can request: `accept` → accept-proposed, `hold` → keep-current. */
export type HostedReviewDecision = "accept" | "hold";

const DECISION_ORDER: readonly HostedReviewDecision[] = ["accept", "hold"];

const DECISION_LABELS: Readonly<Record<HostedReviewDecision, string>> = {
  accept: "Accept proposed value",
  hold: "Keep current value",
};

export interface HostedReviewCardInput {
  /** The one unresolved item to show. */
  readonly item: ReviewItem;
  /**
   * A fresh, random, lowercase v4 UUID the host makes for this card instance
   * (for example `crypto.randomUUID()`). It ties a request to the card that
   * sent it. It is opaque and is never an auth credential.
   */
  readonly binding: string;
  /** Heading for the card. Defaults to "Review <target>". */
  readonly title?: string;
  /** The decisions the host will accept for this person and item. Each must be one the item supports. */
  readonly allowedDecisions: readonly HostedReviewDecision[];
}

export interface HostedReviewRequestExpectation {
  /** The item the host rendered the card for. */
  readonly item: ReviewItem;
  /** The binding the host rendered the card with. */
  readonly binding: string;
  /** The decisions the host rendered the card with. */
  readonly allowedDecisions: readonly HostedReviewDecision[];
}

/** A request the card made. It is an intent: the host still confirms, authorizes, and writes. */
export interface HostedReviewRequest {
  readonly decision: HostedReviewDecision;
  readonly itemName: string;
}

export interface HostedReviewReplyOutcome {
  /** True only when the host recorded the decision. False for a cancellation or any refusal. */
  readonly recorded: boolean;
  /** Short plain text shown in the card. Rendered as text, never as HTML. */
  readonly message: string;
}

/** The JSON-RPC response a host posts back into the card after it confirms, cancels, or refuses. */
export interface HostedReviewReply {
  readonly jsonrpc: "2.0";
  readonly id: number;
  readonly result: {
    readonly content: readonly [{ readonly type: "text"; readonly text: string }];
    readonly isError: boolean;
  };
}

const BINDING_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const REPLY_MESSAGE_LIMIT = 280;

/**
 * The decisions an item itself supports in a hosted card: `accept` only when it
 * has exactly one proposed value, `hold` only when it has exactly one current
 * value. Empty for an item that is already resolved.
 */
export function hostedReviewDecisionsFor(item: ReviewItem): readonly HostedReviewDecision[] {
  assertReviewItem(item);
  if (isResolved(item)) return [];
  const proposed = item.spec.candidates.filter((candidate) => candidate.role === "proposed").length;
  const current = item.spec.candidates.filter((candidate) => candidate.role === "current").length;
  return DECISION_ORDER.filter((decision) => (decision === "accept" ? proposed === 1 : current === 1));
}

/**
 * Renders a self-contained HTML document for one unresolved item. The card has
 * a restrictive Content-Security-Policy (no network, no forms, no navigation;
 * only its own hashed script and style run), shows no confidence or verifier
 * result, and offers only the allowed decisions. Throws a `TypeError` when the
 * binding is not a lowercase v4 UUID, the item is resolved, or a decision is not
 * one the item supports.
 */
export function renderHostedReviewCard(input: HostedReviewCardInput): string {
  if (input === null || typeof input !== "object") throw new TypeError("renderHostedReviewCard requires an input object");
  const decisions = checkedDecisions(input.item, input.binding, input.allowedDecisions);
  if (input.title !== undefined && typeof input.title !== "string") throw new TypeError("title must be a string when given");

  const item = input.item;
  const presentation = buildReviewItemPresentation(item);
  const title = input.title?.trim() || `Review ${presentation.targetLabel}`;
  const panels = presentation.candidates.filter(({ candidate }) => candidate.role === "current" || candidate.role === "proposed");
  const current = panels.filter(({ candidate }) => candidate.role === "current");
  const proposed = panels.filter(({ candidate }) => candidate.role === "proposed");
  const conflict = proposed.length > 1;
  const panelHtml = [
    ...current.map((entry) => candidatePanelHtml({
      label: "Current value",
      valueText: entry.valueText || "—",
      sourceText: entry.sourceText || "—",
      excerpt: entry.candidate.locator?.excerpt,
    })),
    ...proposed.map((entry, index) => candidatePanelHtml({
      label: conflict ? `Proposed value ${index + 1} of ${proposed.length}` : "Proposed value",
      valueText: entry.valueText || "—",
      sourceText: entry.sourceText || "—",
      excerpt: entry.candidate.locator?.excerpt,
      proposed: true,
    })),
  ].join("\n  ");

  const excluded = excludedProposalsSentence(presentation.excludedProposals);
  const unreadable = excludedProposalsUnreadableSentence(presentation.excludedProposalsUnreadable);
  const notes = [
    ...(conflict ? [`${proposed.length} different values were proposed. This card can only keep the current value; choose between the proposed values in the full review.`] : []),
    ...(excluded ? [`${excluded} Check the source before accepting.`] : []),
    ...(unreadable ? [`${unreadable} Check the source before accepting.`] : []),
    ...(presentation.excerptVerification === "unverified" ? ["Excerpts were not checked against the prepared source text at import."] : []),
  ];

  const buttons = decisions.map((decision) =>
    `<button type="button" class="btn btn-${decision}" data-decision="${decision}" aria-describedby="survey-hosted-review-hint">${escapeHtml(DECISION_LABELS[decision])}</button>`,
  ).join("\n    ");

  // Control and bidi-formatting characters are dropped from the whole document
  // so no value can reorder or hide what the reviewer reads.
  return stripUnsafeTextChars(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${escapeHtml(HOSTED_CARD_CSP)}">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${HOSTED_CARD_STYLE}</style>
</head>
<body>
<main id="survey-hosted-review" aria-labelledby="survey-hosted-review-title" data-binding="${escapeHtml(input.binding)}" data-item-name="${escapeHtml(item.metadata.name)}">
  <p class="eyebrow">Survey review</p>
  <h1 id="survey-hosted-review-title">${escapeHtml(title)}</h1>
  <div class="meta">
    <span>${escapeHtml(presentation.targetLabel)}</span>
    <span class="badge badge-pending">Needs review</span>
    ${conflict ? `<span class="badge badge-hold">Conflict: ${proposed.length} values</span>` : ""}
  </div>
  <div class="card-grid">
  ${panelHtml}
  </div>
  ${notes.map((note) => `<p class="notice">${escapeHtml(note)}</p>`).join("\n  ")}
  <div class="divider"></div>
  <p class="hint" id="survey-hosted-review-hint">Choosing an option asks the page around this card to confirm it. Nothing is saved until you confirm there.</p>
  <div class="btn-row" role="group" aria-label="Review decision">
    ${buttons}
  </div>
  <p class="feedback" id="survey-hosted-review-status" role="status" aria-live="polite"></p>
</main>
<script>${HOSTED_CARD_SCRIPT}</script>
</body>
</html>`);
}

/**
 * Parses a message the host received from the card's frame. Returns the
 * request only when the message has exactly the card's shape
 * (`{ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: { binding, itemName, decision } } }`,
 * no other properties at any level), names {@link HOSTED_REVIEW_REQUEST_TOOL},
 * carries the expected binding and item name, and asks for an allowed
 * decision. Anything else returns `null`. The request carries no actor,
 * identity, URL, or candidate id, and none is read: the host takes those from
 * its own session and records. Throws a `TypeError` only when `expected` itself
 * is invalid (a host bug), as {@link renderHostedReviewCard} would.
 */
export function parseHostedReviewRequest(data: unknown, expected: HostedReviewRequestExpectation): HostedReviewRequest | null {
  if (expected === null || typeof expected !== "object") throw new TypeError("parseHostedReviewRequest requires an expectation object");
  const decisions = checkedDecisions(expected.item, expected.binding, expected.allowedDecisions);

  const message = exactRecord(data, ["jsonrpc", "id", "method", "params"]);
  if (!message || message.jsonrpc !== "2.0" || message.method !== "tools/call" || !isRequestId(message.id)) return null;
  const params = exactRecord(message.params, ["name", "arguments"]);
  if (!params || params.name !== HOSTED_REVIEW_REQUEST_TOOL) return null;
  const args = exactRecord(params.arguments, ["binding", "itemName", "decision"]);
  if (!args || args.binding !== expected.binding || args.itemName !== expected.item.metadata.name) return null;
  const decision = decisions.find((allowed) => allowed === args.decision);
  if (decision === undefined) return null;
  return { decision, itemName: expected.item.metadata.name };
}

/**
 * Builds the response a host posts back into the card for a request
 * {@link parseHostedReviewRequest} accepted. Pass that same message. A
 * `recorded: false` reply (cancelled, refused, stale) re-enables the card's
 * buttons; a `recorded: true` reply leaves them disabled. Throws a `TypeError`
 * when the message has no valid request id or the outcome is malformed.
 */
export function createHostedReviewReply(acceptedRequest: unknown, outcome: HostedReviewReplyOutcome): HostedReviewReply {
  const message = exactRecord(acceptedRequest, ["jsonrpc", "id", "method", "params"]);
  if (!message || !isRequestId(message.id)) throw new TypeError("createHostedReviewReply requires the request message parseHostedReviewRequest accepted");
  if (outcome === null || typeof outcome !== "object" || typeof outcome.recorded !== "boolean" || typeof outcome.message !== "string" || !outcome.message.trim()) {
    throw new TypeError("createHostedReviewReply requires { recorded: boolean, message: non-empty string }");
  }
  return {
    jsonrpc: "2.0",
    id: message.id,
    result: {
      content: [{ type: "text", text: outcome.message.trim().slice(0, REPLY_MESSAGE_LIMIT) }],
      isError: !outcome.recorded,
    },
  };
}

// ---- Validation -----------------------------------------------------------

function assertReviewItem(item: ReviewItem): void {
  if (
    item === null
    || typeof item !== "object"
    || item.kind !== "ReviewItem"
    || item.metadata === null
    || typeof item.metadata !== "object"
    || item.spec === null
    || typeof item.spec !== "object"
    || typeof item.metadata.name !== "string"
    || item.metadata.name.length === 0
    || typeof item.spec.target !== "string"
    || !Array.isArray(item.spec.candidates)
  ) {
    throw new TypeError("A hosted review card requires a ReviewItem with a name, a target, and candidates");
  }
}

function isResolved(item: ReviewItem): boolean {
  const status = item.spec.candidateSetStatus;
  return status === "resolved" || status === "rejected" || Boolean(item.status?.reviewDecisionName);
}

function checkedDecisions(item: ReviewItem, binding: string, allowedDecisions: readonly HostedReviewDecision[]): readonly HostedReviewDecision[] {
  assertReviewItem(item);
  if (typeof binding !== "string" || !BINDING_RE.test(binding)) {
    throw new TypeError("binding must be a fresh lowercase v4 UUID the host made for this card, such as crypto.randomUUID()");
  }
  if (!Array.isArray(allowedDecisions) || allowedDecisions.length === 0) {
    throw new TypeError("allowedDecisions must list at least one of accept, hold");
  }
  if (isResolved(item)) throw new TypeError(`ReviewItem ${item.metadata.name} is already resolved`);
  const supported = hostedReviewDecisionsFor(item);
  const seen = new Set<string>();
  for (const decision of allowedDecisions as readonly unknown[]) {
    if (decision !== "accept" && decision !== "hold") throw new TypeError(`Unknown hosted review decision: ${String(decision)}`);
    if (seen.has(decision)) throw new TypeError(`Duplicate hosted review decision: ${decision}`);
    seen.add(decision);
    if (!supported.includes(decision)) {
      throw new TypeError(decision === "accept"
        ? `accept needs exactly one proposed value; ReviewItem ${item.metadata.name} does not have one`
        : `hold needs exactly one current value; ReviewItem ${item.metadata.name} does not have one`);
    }
  }
  return DECISION_ORDER.filter((decision) => seen.has(decision));
}

/** A plain data object with exactly these own enumerable string keys, read without invoking accessors. */
function exactRecord(value: unknown, keys: readonly string[]): Record<string, unknown> | undefined {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return undefined;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return undefined;
  const ownKeys = Reflect.ownKeys(value);
  if (ownKeys.length !== keys.length) return undefined;
  const record: Record<string, unknown> = {};
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !("value" in descriptor) || !descriptor.enumerable) return undefined;
    record[key] = descriptor.value;
  }
  return record;
}

function isRequestId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

// ---- Card assets ----------------------------------------------------------

const HOSTED_CARD_EXTRA_CSS = `.hint{font-size:11px;color:var(--k-text-muted);margin:0 0 8px}
.btn-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,130px),1fr));gap:8px}
.btn{min-height:40px;padding:9px 10px}
.btn:disabled{cursor:not-allowed;opacity:.6}
.btn:disabled:hover{background:var(--k-panel-raised);border-color:var(--k-line-strong);color:var(--k-text-muted)}
.btn.active,.btn.active:disabled{opacity:1}
.btn-accept.active,.btn-accept.active:hover{background:color-mix(in srgb,var(--k-positive) 16%,transparent);border-color:var(--k-positive);color:var(--k-positive)}
.btn-hold.active,.btn-hold.active:hover{background:color-mix(in srgb,var(--k-caution) 16%,transparent);border-color:var(--k-caution);color:var(--k-caution)}
.feedback{font-size:12px;color:var(--k-text)}
@media (max-width:320px){body{padding:10px}}`;

const HOSTED_CARD_STYLE = `${REVIEW_CARD_TOKENS_CSS}\n${REVIEW_CARD_BASE_CSS}\n${HOSTED_CARD_EXTRA_CSS}`;

// A constant script: per-card data comes from escaped data-* attributes, so its
// CSP hash is fixed and no inline data ever reaches a script context.
const HOSTED_CARD_SCRIPT = `(function () {
  "use strict";
  var TOOL = ${JSON.stringify(HOSTED_REVIEW_REQUEST_TOOL)};
  var LABELS = ${JSON.stringify(DECISION_LABELS)};
  var root = document.getElementById("survey-hosted-review");
  var status = document.getElementById("survey-hosted-review-status");
  if (!root || !status) return;
  var binding = root.getAttribute("data-binding");
  var itemName = root.getAttribute("data-item-name");
  var buttons = Array.prototype.slice.call(root.querySelectorAll("button[data-decision]"));
  if (window.parent === window) {
    buttons.forEach(function (button) { button.disabled = true; });
    status.textContent = "Open this card inside the page that hosts it to decide.";
    return;
  }
  var nextId = 1;
  var pendingId = null;
  var settled = false;
  function reset() {
    buttons.forEach(function (button) { button.disabled = false; button.classList.remove("active"); });
  }
  buttons.forEach(function (button) {
    button.addEventListener("click", function () {
      if (pendingId !== null || settled) return;
      var decision = button.getAttribute("data-decision");
      if (decision !== "accept" && decision !== "hold") return;
      pendingId = nextId++;
      buttons.forEach(function (other) { other.disabled = true; other.classList.toggle("active", other === button); });
      root.setAttribute("aria-busy", "true");
      status.textContent = "You chose " + LABELS[decision] + ". Confirm it outside this card; nothing is saved until you do.";
      window.parent.postMessage({ jsonrpc: "2.0", id: pendingId, method: "tools/call", params: { name: TOOL, arguments: { binding: binding, itemName: itemName, decision: decision } } }, "*");
    });
  });
  window.addEventListener("message", function (event) {
    if (event.source !== window.parent || pendingId === null) return;
    var data = event.data;
    if (!data || typeof data !== "object" || data.jsonrpc !== "2.0" || data.id !== pendingId || "method" in data) return;
    var result = data.result && typeof data.result === "object" ? data.result : null;
    var first = result && Array.isArray(result.content) ? result.content[0] : null;
    var text = first && typeof first.text === "string" ? first.text.slice(0, ${REPLY_MESSAGE_LIMIT}) : "";
    pendingId = null;
    root.setAttribute("aria-busy", "false");
    if (!result || result.isError !== false) {
      reset();
      status.textContent = "Not saved. " + (text || "The decision was not recorded.");
      return;
    }
    settled = true;
    status.textContent = text || "Saved.";
  });
}());`;

function cspHash(text: string): string {
  const hex = sha256Hex(text);
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const bytes: number[] = [];
  for (let index = 0; index < hex.length; index += 2) bytes.push(Number.parseInt(hex.slice(index, index + 2), 16));
  let base64 = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const [a = 0, b = 0, c = 0] = [bytes[index], bytes[index + 1], bytes[index + 2]];
    const triple = (a << 16) | (b << 8) | c;
    base64 += alphabet[(triple >> 18) & 63]! + alphabet[(triple >> 12) & 63]!;
    base64 += index + 1 < bytes.length ? alphabet[(triple >> 6) & 63]! : "=";
    base64 += index + 2 < bytes.length ? alphabet[triple & 63]! : "=";
  }
  return `'sha256-${base64}'`;
}

const HOSTED_CARD_CSP = [
  "default-src 'none'",
  `script-src ${cspHash(HOSTED_CARD_SCRIPT)}`,
  `style-src ${cspHash(HOSTED_CARD_STYLE)}`,
  "img-src 'none'",
  "font-src 'none'",
  "connect-src 'none'",
  "media-src 'none'",
  "object-src 'none'",
  "frame-src 'none'",
  "child-src 'none'",
  "worker-src 'none'",
  "manifest-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");
